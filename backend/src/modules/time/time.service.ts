import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, ResourceStatus, TimeRateType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.module';
import { AuthUser } from '../../common/guards';
import { formatFolio, generateCode } from '../orders/domain/order-rules';
import {
  calculateTimeCharge,
  computeOrderTotals,
  effectiveSeconds,
  formatDuration,
  generateDeviceToken,
  generatePairingCode,
  hashDeviceToken,
  parseTimeConfig,
} from './time-rules';
import {
  CategoryDto,
  ExtendSessionDto,
  FinishSessionDto,
  PairDeviceDto,
  RemoteCommandDto,
  ResourceDto,
  ResourceStatusDto,
  StartSessionDto,
  UpdateResourceDto,
} from './dto';
import { TimeGateway } from './time.gateway';

const TIME_SERVICE_NAME = 'Renta por tiempo (Lavio Time)';
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

@Injectable()
export class TimeService implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private warned = new Set<string>();
  private expired = new Set<string>();

  constructor(private prisma: PrismaService, private gateway: TimeGateway) {}

  onModuleInit() {
    this.timer = setInterval(() => {
      this.tick().catch(() => undefined);
    }, 10_000);
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async ensureTimeEnabled(tenantId: string) {
    const t = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    if (!t.timeEnabled && t.businessType !== 'TIME') {
      throw new BadRequestException('Lavio Time no está habilitado en la configuración de esta empresa');
    }
    return t;
  }

  /** Garantiza un servicio interno para ligar WashOrderItem sin ensuciar el catálogo activo del POS. */
  private async ensureTimeService(tx: Prisma.TransactionClient, tenantId: string) {
    const found = await tx.service.findFirst({ where: { tenantId, name: TIME_SERVICE_NAME, deletedAt: null } });
    if (found) return found;
    return tx.service.create({
      data: {
        tenantId,
        name: TIME_SERVICE_NAME,
        description: 'Generado automáticamente por Lavio Time',
        price: 0,
        isActive: false,
        requiresVehicle: false,
      },
    });
  }

  private async nextOrderMeta(tx: Prisma.TransactionClient, tenantId: string) {
    const tenant = await tx.tenant.update({
      where: { id: tenantId },
      data: { orderSeq: { increment: 1 } },
      select: { orderSeq: true, taxRate: true },
    });
    const folio = formatFolio(tenant.orderSeq);
    let code = generateCode();
    while (await tx.washOrder.findUnique({ where: { code } })) code = generateCode();
    return { folio, code, taxRate: Number(tenant.taxRate) };
  }

  private async loadResourceForGateway(resourceId: string) {
    return this.prisma.resource.findUnique({
      where: { id: resourceId },
      include: {
        tenant: { select: { name: true, logoPath: true, currency: true, timeConfig: true } },
        sessions: { where: { status: { in: ['ACTIVE', 'PAUSED'] } }, orderBy: { startedAt: 'desc' }, take: 1 },
      },
    });
  }

  private async broadcastResource(resourceId: string) {
    const res = await this.loadResourceForGateway(resourceId);
    if (res) this.gateway.emitResourceState(res);
  }

  // ─────────────── Categorías ───────────────

  categories(tenantId: string) {
    return this.prisma.resourceCategory.findMany({
      where: { tenantId, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  createCategory(u: AuthUser, dto: CategoryDto) {
    return this.prisma.resourceCategory.create({
      data: { ...dto, tenantId: u.tenantId },
    });
  }

  async updateCategory(u: AuthUser, id: string, dto: Partial<CategoryDto>) {
    const r = await this.prisma.resourceCategory.updateMany({
      where: { id, tenantId: u.tenantId, deletedAt: null },
      data: dto,
    });
    if (!r.count) throw new NotFoundException('Categoría no encontrada');
    return this.prisma.resourceCategory.findUnique({ where: { id } });
  }

  async removeCategory(u: AuthUser, id: string) {
    const r = await this.prisma.resourceCategory.updateMany({
      where: { id, tenantId: u.tenantId, deletedAt: null },
      data: { deletedAt: new Date(), isActive: false },
    });
    if (!r.count) throw new NotFoundException('Categoría no encontrada');
    return { ok: true };
  }

  // ─────────────── Recursos ───────────────

  async resources(tenantId: string) {
    const [tenant, rows] = await Promise.all([
      this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { timeConfig: true, taxRate: true } }),
      this.prisma.resource.findMany({
        where: { tenantId, deletedAt: null },
        include: {
          category: { select: { id: true, name: true, icon: true } },
          sessions: {
            where: { status: { in: ['ACTIVE', 'PAUSED'] } },
            include: {
              client: { select: { id: true, name: true, phone: true } },
              order: { select: { id: true, folio: true, total: true, payments: { where: { deletedAt: null }, select: { amount: true } } } },
            },
            orderBy: { startedAt: 'desc' },
            take: 1,
          },
        },
        orderBy: [{ code: 'asc' }, { name: 'asc' }],
      }),
    ]);

    const config = parseTimeConfig(tenant.timeConfig);
    const now = new Date();
    const taxRate = Number(tenant.taxRate);

    return rows.map((r) => {
      const s = r.sessions[0] ?? null;
      let live: any = null;
      if (s) {
        const secs = effectiveSeconds(s, now);
        const subtotal = calculateTimeCharge({
          rateType: s.rateType,
          unitRate: Number(s.unitRate),
          billableSeconds: secs,
          plannedMinutes: s.plannedMinutes,
          minCharge: Number(r.minCharge),
          config,
        });
        const totals = computeOrderTotals(subtotal, 0, taxRate);
        const paid = s.order ? r2(s.order.payments.reduce((acc, p) => acc + Number(p.amount), 0)) : 0;
        live = {
          ...s,
          unitRate: Number(s.unitRate),
          calculatedAmount: Number(s.calculatedAmount),
          elapsedSeconds: secs,
          remainingSeconds: s.endsAt ? Math.max(0, Math.floor((s.endsAt.getTime() - (s.pausedAt?.getTime() ?? now.getTime())) / 1000)) : null,
          estimatedSubtotal: totals.subtotal,
          estimatedTotal: totals.total,
          paid,
        };
      }
      const { deviceTokenHash, pairingCode, pairingExpiresAt, sessions, ...rest } = r;
      return {
        ...rest,
        pricePerHour: Number(r.pricePerHour),
        pricePerHalfHour: Number(r.pricePerHalfHour),
        pricePerMinute: Number(r.pricePerMinute),
        minCharge: Number(r.minCharge),
        paired: !!deviceTokenHash,
        online: !!r.lastSeenAt && now.getTime() - r.lastSeenAt.getTime() < 90_000,
        activeSession: live,
      };
    });
  }

  async createResource(u: AuthUser, dto: ResourceDto) {
    const code = dto.code.trim().toUpperCase();
    if (await this.prisma.resource.findFirst({ where: { tenantId: u.tenantId, code, deletedAt: null } })) {
      throw new ConflictException(`Ya existe un recurso con el código ${code}`);
    }
    return this.prisma.resource.create({
      data: {
        ...dto,
        code,
        tenantId: u.tenantId,
        createdById: u.sub,
      },
    });
  }

  async updateResource(u: AuthUser, id: string, dto: UpdateResourceDto) {
    const current = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!current) throw new NotFoundException('Recurso no encontrado');
    const code = dto.code ? dto.code.trim().toUpperCase() : undefined;
    if (code && code !== current.code) {
      if (await this.prisma.resource.findFirst({ where: { tenantId: u.tenantId, code, id: { not: id }, deletedAt: null } })) {
        throw new ConflictException(`Ya existe un recurso con el código ${code}`);
      }
    }
    const upd = await this.prisma.resource.update({
      where: { id },
      data: { ...dto, ...(code ? { code } : {}), updatedById: u.sub },
    });
    await this.broadcastResource(id);
    return upd;
  }

  async removeResource(u: AuthUser, id: string) {
    const r = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!r) throw new NotFoundException('Recurso no encontrado');
    if (r.status === 'OCCUPIED' || r.status === 'PAUSED') {
      throw new ConflictException('No se puede eliminar un recurso con una sesión activa');
    }
    await this.prisma.resource.update({ where: { id }, data: { deletedAt: new Date(), isActive: false, updatedById: u.sub } });
    return { ok: true };
  }

  async setResourceStatus(u: AuthUser, id: string, dto: ResourceStatusDto) {
    const r = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!r) throw new NotFoundException('Recurso no encontrado');
    if (r.status === 'OCCUPIED' || r.status === 'PAUSED') {
      throw new ConflictException('Finaliza la sesión activa antes de cambiar el estado manualmente');
    }
    if (!['AVAILABLE', 'OUT_OF_SERVICE'].includes(dto.status)) {
      throw new BadRequestException('Solo puedes cambiar manualmente a Disponible o Fuera de servicio');
    }
    const upd = await this.prisma.resource.update({ where: { id }, data: { status: dto.status, updatedById: u.sub } });
    await this.broadcastResource(id);
    return upd;
  }

  async sendCommand(u: AuthUser, id: string, dto: RemoteCommandDto) {
    const r = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!r) throw new NotFoundException('Recurso no encontrado');
    if (dto.command === 'MESSAGE' && !dto.message?.trim()) {
      throw new BadRequestException('Escribe el mensaje a enviar');
    }
    this.gateway.emitCommand(r.id, dto.command, dto.message?.trim());
    return { ok: true };
  }

  async unpairDevice(u: AuthUser, id: string) {
    const r = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!r) throw new NotFoundException('Recurso no encontrado');
    await this.prisma.resource.update({
      where: { id },
      data: { deviceTokenHash: null, pairingCode: null, pairingExpiresAt: null, lastSeenAt: null, updatedById: u.sub },
    });
    return { ok: true };
  }

  async broadcastAll(tenantId: string) {
    const rows = await this.prisma.resource.findMany({
      where: { tenantId, deletedAt: null },
      include: {
        tenant: { select: { name: true, logoPath: true, currency: true, timeConfig: true } },
        sessions: { where: { status: { in: ['ACTIVE', 'PAUSED'] } }, orderBy: { startedAt: 'desc' }, take: 1 },
      },
    });
    for (const r of rows) this.gateway.emitResourceState(r);
    return { ok: true, count: rows.length };
  }

  // ─────────────── Vinculación Electron ───────────────

  async generatePairingCode(u: AuthUser, id: string) {
    const r = await this.prisma.resource.findFirst({ where: { id, tenantId: u.tenantId, deletedAt: null } });
    if (!r) throw new NotFoundException('Recurso no encontrado');
    const code = generatePairingCode();
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    await this.prisma.resource.update({
      where: { id },
      data: { pairingCode: code, pairingExpiresAt: expiresAt, updatedById: u.sub },
    });
    return { resourceId: r.id, resourceCode: r.code, pairingCode: code, expiresAt };
  }

  async pairDevice(dto: PairDeviceDto) {
    const tenant = await this.prisma.tenant.findFirst({
      where: { slug: dto.tenantSlug.trim().toLowerCase(), isActive: true, deletedAt: null },
    });
    if (!tenant) throw new NotFoundException('Negocio no encontrado');
    const res = await this.prisma.resource.findFirst({
      where: { tenantId: tenant.id, code: dto.resourceCode.trim().toUpperCase(), deletedAt: null, isActive: true },
    });
    if (!res || !res.pairingCode || res.pairingCode !== dto.pairingCode.trim()) {
      throw new BadRequestException('Código de vinculación inválido');
    }
    if (res.pairingExpiresAt && res.pairingExpiresAt < new Date()) {
      throw new BadRequestException('El código de vinculación expiró, genera uno nuevo');
    }
    const deviceToken = generateDeviceToken();
    await this.prisma.resource.update({
      where: { id: res.id },
      data: {
        deviceTokenHash: hashDeviceToken(deviceToken),
        pairingCode: null,
        pairingExpiresAt: null,
        lastSeenAt: new Date(),
      },
    });
    return {
      deviceToken,
      resource: { id: res.id, name: res.name, code: res.code },
      tenant: { name: tenant.name, slug: tenant.slug, currency: tenant.currency },
    };
  }

  // ─────────────── Sesiones ───────────────

  private resolveRate(r: any, rateType: TimeRateType, customRate?: number): number {
    if (rateType === 'CUSTOM') {
      if (customRate == null || customRate < 0) throw new BadRequestException('Indica el monto personalizado');
      return customRate;
    }
    if (rateType === 'HOURLY') return Number(r.pricePerHour);
    if (rateType === 'HALF_HOUR') return Number(r.pricePerHalfHour) || r2(Number(r.pricePerHour) / 2);
    if (rateType === 'PER_MINUTE') return Number(r.pricePerMinute) || Number(r.pricePerHour) / 60;
    // OPEN
    return Number(r.pricePerMinute) > 0 ? Number(r.pricePerMinute) : Number(r.pricePerHour) / 60;
  }

  async startSession(u: AuthUser, dto: StartSessionDto) {
    const tenant = await this.ensureTimeEnabled(u.tenantId);
    const config = parseTimeConfig(tenant.timeConfig);
    const res = await this.prisma.resource.findFirst({
      where: { id: dto.resourceId, tenantId: u.tenantId, deletedAt: null, isActive: true },
    });
    if (!res) throw new NotFoundException('Recurso no encontrado');
    if (res.status !== 'AVAILABLE') {
      throw new ConflictException(`El recurso ${res.name} no está disponible (${res.status})`);
    }
    const unitRate = this.resolveRate(res, dto.rateType, dto.customRate);
    const plannedMinutes = dto.rateType === 'OPEN' ? null : (dto.plannedMinutes ?? (dto.rateType === 'HALF_HOUR' ? 30 : dto.rateType === 'HOURLY' ? 60 : null));
    const now = new Date();
    const endsAt = plannedMinutes ? new Date(now.getTime() + plannedMinutes * 60_000) : null;
    const isPrepaid = !!dto.isPrepaid && !!plannedMinutes;

    const session = await this.prisma.$transaction(async (tx) => {
      let orderId: string | null = null;
      let prepaidAmount = 0;

      if (isPrepaid) {
        prepaidAmount = calculateTimeCharge({
          rateType: dto.rateType,
          unitRate,
          billableSeconds: plannedMinutes! * 60,
          plannedMinutes,
          minCharge: Number(res.minCharge),
          config,
        });
        const meta = await this.nextOrderMeta(tx, u.tenantId);
        const svc = await this.ensureTimeService(tx, u.tenantId);
        const totals = computeOrderTotals(prepaidAmount, dto.discount ?? 0, meta.taxRate);
        const order = await tx.washOrder.create({
          data: {
            tenantId: u.tenantId,
            folio: meta.folio,
            code: meta.code,
            clientId: dto.clientId ?? null,
            status: 'FINALIZADO',
            notes: dto.notes ?? `Lavio Time · ${res.name}`,
            receivedAt: now,
            finishedAt: now,
            totalSeconds: plannedMinutes! * 60,
            ...totals,
            createdById: u.sub,
            items: {
              create: {
                tenantId: u.tenantId,
                serviceId: svc.id,
                name: `${res.name} (${plannedMinutes} min)`,
                unitPrice: prepaidAmount,
                quantity: 1,
                total: prepaidAmount,
              },
            },
            statusHistory: { create: { tenantId: u.tenantId, toStatus: 'FINALIZADO', changedById: u.sub, createdAt: now } },
            ...(dto.paymentMethod && totals.total > 0
              ? {
                  payments: {
                    create: { tenantId: u.tenantId, method: dto.paymentMethod, amount: totals.total, paidAt: now, createdById: u.sub },
                  },
                }
              : {}),
          },
        });
        orderId = order.id;
      }

      const created = await tx.resourceSession.create({
        data: {
          tenantId: u.tenantId,
          resourceId: res.id,
          orderId,
          clientId: dto.clientId ?? null,
          status: 'ACTIVE',
          rateType: dto.rateType,
          unitRate,
          isPrepaid,
          startedAt: now,
          plannedMinutes,
          endsAt,
          calculatedAmount: prepaidAmount,
          notes: dto.notes,
          startedById: u.sub,
          events: { create: { tenantId: u.tenantId, type: 'START', addedMinutes: plannedMinutes, amountDelta: prepaidAmount || null, actorId: u.sub } },
        },
        include: { order: { select: { id: true, folio: true, code: true, total: true } } },
      });

      await tx.resource.update({ where: { id: res.id }, data: { status: 'OCCUPIED', updatedById: u.sub } });
      return created;
    });

    await this.broadcastResource(res.id);
    return session;
  }

  async pauseSession(u: AuthUser, sessionId: string) {
    const s = await this.prisma.resourceSession.findFirst({ where: { id: sessionId, tenantId: u.tenantId } });
    if (!s) throw new NotFoundException('Sesión no encontrada');
    if (s.status !== 'ACTIVE') throw new ConflictException('La sesión no está activa');
    const now = new Date();
    const upd = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.resourceSession.update({
        where: { id: s.id },
        data: { status: 'PAUSED', pausedAt: now },
      });
      await tx.resource.update({ where: { id: s.resourceId }, data: { status: 'PAUSED', updatedById: u.sub } });
      await tx.resourceSessionEvent.create({ data: { tenantId: u.tenantId, sessionId: s.id, type: 'PAUSE', actorId: u.sub } });
      return updated;
    });
    await this.broadcastResource(s.resourceId);
    return upd;
  }

  async resumeSession(u: AuthUser, sessionId: string) {
    const s = await this.prisma.resourceSession.findFirst({ where: { id: sessionId, tenantId: u.tenantId } });
    if (!s) throw new NotFoundException('Sesión no encontrada');
    if (s.status !== 'PAUSED' || !s.pausedAt) throw new ConflictException('La sesión no está pausada');
    const now = new Date();
    const pauseDeltaSec = Math.max(0, Math.floor((now.getTime() - s.pausedAt.getTime()) / 1000));
    const newEndsAt = s.endsAt ? new Date(s.endsAt.getTime() + pauseDeltaSec * 1000) : null;

    const upd = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.resourceSession.update({
        where: { id: s.id },
        data: {
          status: 'ACTIVE',
          pausedAt: null,
          pausedSeconds: s.pausedSeconds + pauseDeltaSec,
          endsAt: newEndsAt,
        },
      });
      await tx.resource.update({ where: { id: s.resourceId }, data: { status: 'OCCUPIED', updatedById: u.sub } });
      await tx.resourceSessionEvent.create({ data: { tenantId: u.tenantId, sessionId: s.id, type: 'RESUME', actorId: u.sub } });
      return updated;
    });
    this.warned.delete(s.id);
    this.expired.delete(s.id);
    await this.broadcastResource(s.resourceId);
    return upd;
  }

  async extendSession(u: AuthUser, sessionId: string, dto: ExtendSessionDto) {
    const s = await this.prisma.resourceSession.findFirst({
      where: { id: sessionId, tenantId: u.tenantId },
      include: { resource: true, tenant: { select: { taxRate: true, timeConfig: true } }, order: true },
    });
    if (!s) throw new NotFoundException('Sesión no encontrada');
    if (!['ACTIVE', 'PAUSED'].includes(s.status)) throw new ConflictException('La sesión ya terminó');

    const now = new Date();
    const baseEnd = s.endsAt && s.endsAt > now ? s.endsAt : now;
    const newEndsAt = new Date(baseEnd.getTime() + dto.addedMinutes * 60_000);
    const newPlanned = (s.plannedMinutes ?? 0) + dto.addedMinutes;
    const config = parseTimeConfig(s.tenant.timeConfig);
    const deltaSubtotal =
      dto.customAmount !== undefined
        ? r2(dto.customAmount)
        : calculateTimeCharge({
            rateType: s.rateType === 'OPEN' ? 'PER_MINUTE' : s.rateType,
            unitRate: Number(s.unitRate),
            billableSeconds: dto.addedMinutes * 60,
            plannedMinutes: dto.addedMinutes,
            config,
          });

    const upd = await this.prisma.$transaction(async (tx) => {
      if (s.orderId && s.order) {
        const svc = await this.ensureTimeService(tx, u.tenantId);
        await tx.washOrderItem.create({
          data: {
            tenantId: u.tenantId,
            orderId: s.orderId,
            serviceId: svc.id,
            name: `${s.resource.name} (+${dto.addedMinutes} min)`,
            unitPrice: deltaSubtotal,
            quantity: 1,
            total: deltaSubtotal,
          },
        });
        const items = await tx.washOrderItem.findMany({ where: { orderId: s.orderId } });
        const sumSub = r2(items.reduce((acc, it) => acc + Number(it.total), 0));
        const totals = computeOrderTotals(sumSub, Number(s.order.discount), Number(s.order.taxRate));
        await tx.washOrder.update({ where: { id: s.orderId }, data: { ...totals, totalSeconds: newPlanned * 60, updatedById: u.sub } });
        if (dto.paymentMethod && deltaSubtotal > 0) {
          const taxDelta = r2((deltaSubtotal * Number(s.order.taxRate)) / 100);
          await tx.payment.create({
            data: { tenantId: u.tenantId, orderId: s.orderId, method: dto.paymentMethod, amount: r2(deltaSubtotal + taxDelta), paidAt: now, createdById: u.sub },
          });
        }
      }

      const updated = await tx.resourceSession.update({
        where: { id: s.id },
        data: {
          plannedMinutes: newPlanned,
          endsAt: newEndsAt,
          calculatedAmount: r2(Number(s.calculatedAmount) + (s.isPrepaid ? deltaSubtotal : 0)),
          events: { create: { tenantId: u.tenantId, type: 'EXTEND', addedMinutes: dto.addedMinutes, amountDelta: deltaSubtotal, actorId: u.sub } },
        },
      });
      return updated;
    });

    this.warned.delete(s.id);
    this.expired.delete(s.id);
    await this.broadcastResource(s.resourceId);
    return upd;
  }

  async finishSession(u: AuthUser, sessionId: string, dto: FinishSessionDto) {
    const s = await this.prisma.resourceSession.findFirst({
      where: { id: sessionId, tenantId: u.tenantId },
      include: { resource: true, tenant: true, order: { include: { payments: { where: { deletedAt: null } } } } },
    });
    if (!s) throw new NotFoundException('Sesión no encontrada');
    if (!['ACTIVE', 'PAUSED'].includes(s.status)) throw new ConflictException('La sesión ya fue finalizada');

    const now = new Date();
    const config = parseTimeConfig(s.tenant.timeConfig);
    const secs = effectiveSeconds(s, now);

    const subtotal =
      dto.overrideAmount !== undefined
        ? r2(dto.overrideAmount)
        : s.isPrepaid && s.order
        ? r2(Number(s.order.subtotal))
        : calculateTimeCharge({
            rateType: s.rateType,
            unitRate: Number(s.unitRate),
            billableSeconds: secs,
            plannedMinutes: s.plannedMinutes,
            minCharge: Number(s.resource.minCharge),
            config,
          });

    const result = await this.prisma.$transaction(async (tx) => {
      let orderId = s.orderId;
      let order: any = s.order;

      if (!orderId) {
        const meta = await this.nextOrderMeta(tx, u.tenantId);
        const svc = await this.ensureTimeService(tx, u.tenantId);
        const totals = computeOrderTotals(subtotal, dto.discount ?? 0, meta.taxRate);
        order = await tx.washOrder.create({
          data: {
            tenantId: u.tenantId,
            folio: meta.folio,
            code: meta.code,
            clientId: s.clientId,
            status: 'FINALIZADO',
            notes: dto.notes ?? s.notes ?? `Lavio Time · ${s.resource.name}`,
            receivedAt: s.startedAt,
            finishedAt: now,
            totalSeconds: secs,
            ...totals,
            createdById: u.sub,
            items: {
              create: {
                tenantId: u.tenantId,
                serviceId: svc.id,
                name: `${s.resource.name} (${formatDuration(secs)})`,
                unitPrice: subtotal,
                quantity: 1,
                total: subtotal,
              },
            },
            statusHistory: { create: { tenantId: u.tenantId, toStatus: 'FINALIZADO', changedById: u.sub, createdAt: now } },
            ...(dto.paymentMethod && totals.total > 0
              ? {
                  payments: {
                    create: { tenantId: u.tenantId, method: dto.paymentMethod, amount: totals.total, paidAt: now, createdById: u.sub },
                  },
                }
              : {}),
          },
          include: { items: true, payments: true },
        });
        orderId = order.id;
      } else if (dto.paymentMethod && order) {
        const paid = r2((order.payments ?? []).reduce((acc: number, p: any) => acc + Number(p.amount), 0));
        const due = r2(Number(order.total) - paid);
        if (due > 0.004) {
          await tx.payment.create({
            data: { tenantId: u.tenantId, orderId, method: dto.paymentMethod, amount: due, paidAt: now, createdById: u.sub },
          });
        }
      }

      const finished = await tx.resourceSession.update({
        where: { id: s.id },
        data: {
          status: 'FINISHED',
          orderId,
          finishedAt: now,
          pausedAt: null,
          billableSeconds: secs,
          calculatedAmount: subtotal,
          finishedById: u.sub,
          events: { create: { tenantId: u.tenantId, type: 'FINISH', amountDelta: subtotal, actorId: u.sub } },
        },
        include: {
          order: {
            include: {
              items: true,
              payments: { where: { deletedAt: null } },
              client: true,
            },
          },
        },
      });

      const nextResStatus: ResourceStatus = config.releaseOnFinish ? 'AVAILABLE' : 'FINISHED';
      await tx.resource.update({ where: { id: s.resourceId }, data: { status: nextResStatus, updatedById: u.sub } });
      return finished;
    });

    this.warned.delete(s.id);
    this.expired.delete(s.id);
    await this.broadcastResource(s.resourceId);
    return result;
  }

  async sessionsHistory(tenantId: string, limit = 50) {
    return this.prisma.resourceSession.findMany({
      where: { tenantId },
      include: {
        resource: { select: { id: true, name: true, code: true } },
        client: { select: { id: true, name: true } },
        order: { select: { id: true, folio: true, code: true, total: true, payments: { where: { deletedAt: null }, select: { amount: true, method: true } } } },
      },
      orderBy: { startedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }

  /** Revisa sesiones con tiempo límite para emitir advertencias y vencimientos en tiempo real. */
  async tick() {
    const now = new Date();
    const active = await this.prisma.resourceSession.findMany({
      where: { status: 'ACTIVE', endsAt: { not: null } },
      include: { tenant: { select: { timeConfig: true } } },
    });

    for (const s of active) {
      if (!s.endsAt) continue;
      const cfg = parseTimeConfig(s.tenant.timeConfig);
      const remSec = Math.floor((s.endsAt.getTime() - now.getTime()) / 1000);
      if (remSec <= 0) {
        if (!this.expired.has(s.id)) {
          this.expired.add(s.id);
          this.gateway.emitExpired(s.tenantId, s.resourceId, s.id);
        }
      } else if (cfg.warningMinutes > 0 && remSec <= cfg.warningMinutes * 60) {
        if (!this.warned.has(s.id)) {
          this.warned.add(s.id);
          this.gateway.emitWarning(s.tenantId, s.resourceId, remSec);
        }
      }
    }
  }
}
