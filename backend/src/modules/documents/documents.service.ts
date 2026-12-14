import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.module';
import { AuthUser } from '../../common/guards';
import { CreateDocumentDto, UpdateDocumentDto } from './dto';

@Injectable()
export class DocumentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DocumentsService.name);
  private purgeTimer: NodeJS.Timeout | null = null;

  constructor(private prisma: PrismaService) {}

  onModuleInit() {
    // Purga inicial al arrancar, luego cada 24 h
    this.runPurge();
    this.purgeTimer = setInterval(() => this.runPurge(), 24 * 60 * 60 * 1000);
  }

  onModuleDestroy() {
    if (this.purgeTimer) clearInterval(this.purgeTimer);
  }

  private async runPurge() {
    try {
      const { count } = await this.prisma.document.updateMany({
        where: {
          isTemplate: false,
          expiresAt: { lt: new Date() },
          deletedAt: null,
        },
        data: { deletedAt: new Date() },
      });
      if (count > 0) this.logger.log(`Purga de documentos: ${count} expirados eliminados`);
    } catch (err) {
      this.logger.error('Error en purga de documentos', err);
    }
  }

  /** Lista documentos. Admin ve todos; el resto solo los suyos. */
  list(u: AuthUser, templates = false) {
    const isAdmin = u.role === 'ADMIN' || u.role === 'SUPERADMIN';
    return this.prisma.document.findMany({
      where: {
        tenantId: u.tenantId,
        isTemplate: templates,
        deletedAt: null,
        ...(isAdmin ? {} : { createdById: u.sub }),
      },
      select: {
        id: true,
        title: true,
        pageSize: true,
        zoom: true,
        isTemplate: true,
        templateName: true,
        createdById: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async findOne(u: AuthUser, id: string) {
    const doc = await this.prisma.document.findFirst({
      where: { id, tenantId: u.tenantId, deletedAt: null },
    });
    if (!doc) throw new NotFoundException('Documento no encontrado');
    const isAdmin = u.role === 'ADMIN' || u.role === 'SUPERADMIN';
    if (!isAdmin && doc.createdById !== u.sub) {
      throw new ForbiddenException('No tienes acceso a este documento');
    }
    return doc;
  }

  create(u: AuthUser, dto: CreateDocumentDto) {
    const expiresAt = dto.isTemplate
      ? null
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 días
    return this.prisma.document.create({
      data: {
        tenantId: u.tenantId,
        createdById: u.sub,
        title: dto.title ?? 'Sin título',
        content: dto.content ?? [],
        pageSize: dto.pageSize ?? 'CARTA',
        zoom: dto.zoom ?? 100,
        isTemplate: dto.isTemplate ?? false,
        templateName: dto.templateName ?? null,
        expiresAt,
      },
    });
  }

  async update(u: AuthUser, id: string, dto: UpdateDocumentDto) {
    const doc = await this.findOne(u, id);
    let expiresAt: Date | null | undefined = undefined;
    if (typeof dto.isTemplate === 'boolean') {
      expiresAt = dto.isTemplate
        ? null
        : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }
    return this.prisma.document.update({
      where: { id: doc.id },
      data: {
        ...(dto.title     !== undefined ? { title: dto.title }             : {}),
        ...(dto.content   !== undefined ? { content: dto.content }         : {}),
        ...(dto.pageSize  !== undefined ? { pageSize: dto.pageSize }       : {}),
        ...(dto.zoom      !== undefined ? { zoom: dto.zoom }               : {}),
        ...(dto.isTemplate  !== undefined ? { isTemplate: dto.isTemplate } : {}),
        ...(dto.templateName !== undefined ? { templateName: dto.templateName } : {}),
        ...(expiresAt !== undefined ? { expiresAt }                        : {}),
      },
    });
  }

  async remove(u: AuthUser, id: string) {
    const doc = await this.findOne(u, id);
    await this.prisma.document.update({
      where: { id: doc.id },
      data: { deletedAt: new Date() },
    });
    return { ok: true };
  }
}
