import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../../prisma/prisma.module';
import { hashDeviceToken, parseTimeConfig, type LockScreenConfig } from './time-rules';

export interface ResourceStatePayload {
  resourceId: string;
  name: string;
  code: string;
  status: string;
  businessName: string;
  logoUrl: string | null;
  currency: string;
  autoLockOnExpire: boolean;
  lockScreen: LockScreenConfig;
  serverNow: string;
  session: {
    id: string;
    rateType: string;
    isPrepaid: boolean;
    startedAt: string;
    endsAt: string | null;
    pausedAt: string | null;
    pausedSeconds: number;
    plannedMinutes: number | null;
  } | null;
}

@Injectable()
@WebSocketGateway({ namespace: '/time', cors: { origin: true, credentials: true } })
export class TimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer() server!: Server;
  private logger = new Logger(TimeGateway.name);

  constructor(private jwt: JwtService, private prisma: PrismaService) {}

  async handleConnection(client: Socket) {
    try {
      const auth = client.handshake.auth || {};
      const token = (auth.token as string | undefined) || (client.handshake.headers.authorization?.replace(/^Bearer\s+/i, ''));
      const deviceToken = auth.deviceToken as string | undefined;

      if (deviceToken) {
        const hash = hashDeviceToken(deviceToken);
        const res = await this.prisma.resource.findFirst({
          where: { deviceTokenHash: hash, deletedAt: null, isActive: true, tenant: { isActive: true, deletedAt: null } },
          include: {
            tenant: { select: { name: true, logoPath: true, currency: true, timeConfig: true } },
            sessions: { where: { status: { in: ['ACTIVE', 'PAUSED'] } }, orderBy: { startedAt: 'desc' }, take: 1 },
          },
        });
        if (!res) return client.disconnect(true);
        client.data = { kind: 'device', resourceId: res.id, tenantId: res.tenantId };
        await client.join(`resource:${res.id}`);
        await this.prisma.resource.update({ where: { id: res.id }, data: { lastSeenAt: new Date() } });
        client.emit('resource:state', this.buildResourcePayload(res));
        return;
      }

      if (token) {
        const payload = await this.jwt.verifyAsync(token, { secret: process.env.JWT_SECRET! });
        if (!payload?.tenantId) return client.disconnect(true);
        client.data = { kind: 'staff', userId: payload.sub, tenantId: payload.tenantId };
        await client.join(`tenant:${payload.tenantId}:staff`);
        return;
      }

      client.disconnect(true);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    if (client.data?.kind === 'device') {
      this.logger.debug(`Dispositivo desconectado: ${client.data.resourceId}`);
    }
  }

  @SubscribeMessage('device:heartbeat')
  async heartbeat(@ConnectedSocket() client: Socket, @MessageBody() _body?: unknown) {
    if (client.data?.kind !== 'device' || !client.data.resourceId) return;
    await this.prisma.resource.update({
      where: { id: client.data.resourceId },
      data: { lastSeenAt: new Date() },
    }).catch(() => undefined);
    return { ok: true, serverNow: new Date().toISOString() };
  }

  buildResourcePayload(res: any): ResourceStatePayload {
    const s = res.sessions?.[0] ?? null;
    const cfg = parseTimeConfig(res.tenant?.timeConfig);
    return {
      resourceId: res.id,
      name: res.name,
      code: res.code,
      status: res.status,
      businessName: res.tenant?.name ?? 'Lavio',
      logoUrl: res.tenant?.logoPath ? `/api/uploads/${res.tenant.logoPath}` : null,
      currency: res.tenant?.currency ?? 'MXN',
      autoLockOnExpire: cfg.autoLockOnExpire,
      lockScreen: cfg.lockScreen,
      serverNow: new Date().toISOString(),
      session: s
        ? {
            id: s.id,
            rateType: s.rateType,
            isPrepaid: !!s.isPrepaid,
            startedAt: s.startedAt.toISOString(),
            endsAt: s.endsAt ? s.endsAt.toISOString() : null,
            pausedAt: s.pausedAt ? s.pausedAt.toISOString() : null,
            pausedSeconds: s.pausedSeconds,
            plannedMinutes: s.plannedMinutes,
          }
        : null,
    };
  }

  emitResourceState(res: any) {
    if (!this.server) return;
    const payload = this.buildResourcePayload(res);
    this.server.to(`resource:${res.id}`).emit('resource:state', payload);
    this.server.to(`tenant:${res.tenantId}:staff`).emit('tenant:resources_updated', { resourceId: res.id, status: res.status, serverNow: payload.serverNow });
  }

  emitWarning(tenantId: string, resourceId: string, remainingSeconds: number) {
    if (!this.server) return;
    this.server.to(`resource:${resourceId}`).emit('resource:warning', { resourceId, remainingSeconds });
    this.server.to(`tenant:${tenantId}:staff`).emit('resource:warning', { resourceId, remainingSeconds });
  }

  emitExpired(tenantId: string, resourceId: string, sessionId: string) {
    if (!this.server) return;
    this.server.to(`resource:${resourceId}`).emit('resource:expired', { resourceId, sessionId });
    this.server.to(`tenant:${tenantId}:staff`).emit('resource:expired', { resourceId, sessionId });
  }

  emitCommand(resourceId: string, command: 'SHUTDOWN' | 'RESTART' | 'LOCK' | 'UNLOCK' | 'MESSAGE', message?: string) {
    if (!this.server) return;
    this.server.to(`resource:${resourceId}`).emit('resource:command', { resourceId, command, message });
  }
}
