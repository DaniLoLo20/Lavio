import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.module';
import { AuthUser } from '../../common/guards';
import { LoginDto, RegisterTenantDto } from './dto';
import { defaultServicesFor } from '../../common/business';
import { RESTRICTIONS } from '../../common/permissions';

// Hash fijo para igualar el tiempo de respuesta cuando el correo no existe
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

@Injectable()
export class AuthService {
  constructor(private prisma: PrismaService, private jwt: JwtService) {}

  private profile(user: { id: string; fullName: string; email: string }, role: { name: string; label: string | null; permissions: string[] }, t: any, support = false, actingBy: string | null = null) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: role.name,
      roleLabel: role.label ?? role.name,
      permissions: role.permissions,
      support,
      /** Nombre de quien entro como este usuario (null = sesion normal) */
      actingBy,
      tenant: {
        id: t.id, name: t.name, slug: t.slug, businessType: t.businessType,
        timeEnabled: !!(t.timeEnabled || t.businessType === 'TIME'),
        timeConfig: t.timeConfig ?? null,
        taxRate: Number(t.taxRate), currency: t.currency,
        phone: t.phone, address: t.address, taxId: t.taxId, plan: t.plan, countryCode: t.countryCode,
        logoUrl: t.logoPath ? `/api/uploads/${t.logoPath}` : null,
      },
    };
  }

  /**
   * Si el mismo correo+contrasena existe en varias empresas devuelve la lista para que el usuario elija
   * (y reenvie con tenantSlug). Con una sola coincidencia inicia sesion.
   */
  async login(dto: LoginDto) {
    const candidates = await this.prisma.user.findMany({
      where: {
        email: dto.email.toLowerCase().trim(),
        deletedAt: null,
        isActive: true,
        tenant: { isActive: true, deletedAt: null, ...(dto.tenantSlug ? { slug: dto.tenantSlug } : {}) },
      },
      include: { role: true, tenant: true },
    });
    if (!candidates.length) await bcrypt.compare(dto.password, DUMMY_HASH);
    const matches: typeof candidates = [];
    for (const u of candidates) if (await bcrypt.compare(dto.password, u.passwordHash)) matches.push(u);
    if (!matches.length) throw new UnauthorizedException('Credenciales inválidas');

    if (matches.length > 1) {
      return { needTenant: true as const, companies: matches.map((m) => ({ slug: m.tenant.slug, name: m.tenant.name })) };
    }
    const user = matches[0];
    const payload: AuthUser = { sub: user.id, tenantId: user.tenantId, role: user.role.name as AuthUser['role'], name: user.fullName };
    return { accessToken: await this.jwt.signAsync(payload), user: this.profile(user, user.role, user.tenant) };
  }

  async me(auth: AuthUser) {
    const [user, tenant] = await Promise.all([
      this.prisma.user.findFirst({ where: { id: auth.sub, deletedAt: null, isActive: true }, include: { role: true } }),
      this.prisma.tenant.findFirst({ where: { id: auth.tenantId, deletedAt: null, isActive: true } }),
    ]);
    if (!user || !tenant) throw new UnauthorizedException();
    const role = auth.impersonating ? await this.prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } }) : user.role;
    return this.profile(user, role, tenant, !!auth.impersonating, auth.actorId ? auth.actorName ?? 'Administrador' : null);
  }

  /** Superadmin entra a una empresa como ADMIN (token de 2 h, marcado como soporte y auditado en esa empresa). */
  async impersonate(auth: AuthUser, tenantId: string) {
    const tenant = await this.prisma.tenant.findFirst({ where: { id: tenantId, isActive: true, deletedAt: null, slug: { not: 'platform' } } });
    if (!tenant) throw new NotFoundException('Empresa no encontrada o suspendida');
    const user = await this.prisma.user.findFirstOrThrow({ where: { id: auth.sub } });
    const adminRole = await this.prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
    const payload: AuthUser = { sub: auth.sub, tenantId, role: 'ADMIN', name: `Soporte (${user.fullName})`, impersonating: true };
    await this.prisma.auditLog.create({
      data: { tenantId, userId: auth.sub, method: 'SUPPORT', path: '/auth/impersonate', statusCode: 200 },
    });
    return { accessToken: await this.jwt.signAsync(payload, { expiresIn: '2h' }), user: this.profile(user, adminRole, tenant, true) };
  }

  /**
   * Entrar como otro usuario para probar lo que ve, sin cerrar la sesion propia (token de 2 h, auditado).
   *  - SUPERADMIN: cualquier usuario activo de cualquier empresa activa.
   *  - Con `users:impersonate`: usuarios de su misma empresa, nunca con mas permisos que los propios.
   * No se encadena: desde una sesion "como otro" no se puede volver a entrar como un tercero.
   */
  async impersonateUser(auth: AuthUser, userId: string) {
    if (auth.actorId) throw new ForbiddenException('Vuelve a tu sesión antes de entrar como otro usuario');
    const actor = await this.prisma.user.findFirstOrThrow({ where: { id: auth.sub }, include: { role: true } });
    const isSuper = actor.role.name === 'SUPERADMIN';
    if (!isSuper && !auth.perms?.includes('users:impersonate')) throw new ForbiddenException();
    const target = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, isActive: true, tenant: { isActive: true, deletedAt: null, slug: { not: 'platform' } }, ...(isSuper ? {} : { tenantId: auth.tenantId }) },
      include: { role: true, tenant: true },
    });
    if (!target || target.role.name === 'SUPERADMIN') throw new NotFoundException('Usuario no encontrado o inactivo');
    if (target.id === actor.id) throw new BadRequestException('Ya eres ese usuario');
    if (!isSuper) {
      const mine = new Set(auth.perms ?? []);
      // las restricciones (p. ej. orders:own_only) quitan acceso, no lo dan: no cuentan como permisos de mas
      if (!target.role.permissions.every((p) => mine.has(p) || RESTRICTIONS.includes(p))) throw new ForbiddenException('No puedes entrar como alguien con más permisos que tú');
    }
    const payload: AuthUser = { sub: target.id, tenantId: target.tenantId, role: target.role.name, name: target.fullName, actorId: actor.id, actorName: actor.fullName };
    await this.prisma.auditLog.create({ data: { tenantId: target.tenantId, userId: actor.id, method: 'IMPERSONATE', path: `/auth/impersonate-user/${target.id}`, statusCode: 200 } });
    return { accessToken: await this.jwt.signAsync(payload, { expiresIn: '2h' }), user: this.profile(target, target.role, target.tenant, false, actor.fullName) };
  }

  async registerTenant(dto: RegisterTenantDto) {
    if (process.env.ALLOW_TENANT_REGISTRATION !== 'true') {
      throw new ForbiddenException('El registro de negocios está deshabilitado');
    }
    if (dto.slug === 'platform' || (await this.prisma.tenant.findUnique({ where: { slug: dto.slug } }))) {
      throw new ConflictException('El identificador del negocio ya existe');
    }
    const role = await this.prisma.role.findUniqueOrThrow({ where: { name: 'ADMIN' } });
    await this.prisma.tenant.create({
      data: {
        name: dto.tenantName,
        slug: dto.slug,
        businessType: dto.businessType ?? 'AUTOLAVADO',
        timeEnabled: dto.businessType === 'TIME',
        services: { create: defaultServicesFor(dto.businessType ?? 'AUTOLAVADO') },
        users: {
          create: {
            roleId: role.id,
            email: dto.email.toLowerCase().trim(),
            fullName: dto.fullName,
            passwordHash: await bcrypt.hash(dto.password, 10),
          },
        },
      },
    });
    return this.login({ email: dto.email, password: dto.password, tenantSlug: dto.slug });
  }
}
