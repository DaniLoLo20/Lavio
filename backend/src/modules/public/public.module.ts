import { Controller, Get, Module, NotFoundException, Param } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../../common/guards';
import { OrdersModule } from '../orders/orders.module';
import { WashOrderRepository } from '../orders/domain/order.repository';
import { ORDER_STATUSES, computeTotals, normalizeStatus } from '../orders/domain/order-rules';
import { stayMinutes, timeFee } from '../orders/domain/parking';

@ApiTags('public')
@Controller('public')
export class PublicController {
  constructor(private repo: WashOrderRepository) {}

  /**
   * Estacionamiento: quien tiene el ticket ve su tiempo y cuanto lleva (estimado con la tarifa e IVA vigentes);
   * tras la salida, el total cobrado. Es lo mismo que veria en la caseta.
   */
  private async parking(o: any) {
    const inside = !['FINALIZADO'].includes(normalizeStatus(o.status));
    const end = o.exitAt && !inside ? new Date(o.exitAt) : new Date();
    const minutes = stayMinutes(new Date(o.receivedAt), end);
    const rates = await this.repo.timeRates(o.tenantId, o.items.map((i: any) => i.serviceId));
    const rate = [...rates.values()][0] ?? null;
    let amount = Number(o.total);
    if (inside) {
      const lines = o.items.map((i: any) => ({ unitPrice: rates.has(i.serviceId) ? timeFee(minutes, rates.get(i.serviceId)!) : Number(i.unitPrice), quantity: i.quantity }));
      amount = computeTotals(lines, Number(o.discount), Number(o.taxRate)).total;
    }
    const paid = o.payments.reduce((s: number, p: any) => s + Number(p.amount), 0);
    return { inside, entryAt: o.receivedAt, exitAt: inside ? null : o.exitAt ?? o.finishedAt, minutes, amount, paid, currency: o.tenant.currency, taxRate: Number(o.taxRate), rate };
  }

  /** Consulta sin login por QR o codigo. Sin datos de cliente; montos solo en estacionamiento (ver parking()). */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Get('track/:code')
  async track(@Param('code') raw: string) {
    const code = raw.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new NotFoundException('Código no encontrado');
    const o = await this.repo.findByCode(code);
    if (!o) throw new NotFoundException('Código no encontrado');
    const step = ORDER_STATUSES.indexOf(o.status);
    const plate: string = o.vehicle?.plate ?? '';
    return {
      business: o.tenant.name,
      logoUrl: o.tenant.logoPath ? `/api/uploads/${o.tenant.logoPath}` : null,
      folio: o.folio,
      code: o.code,
      status: o.status,
      steps: ORDER_STATUSES,
      progress: Math.round((step / (ORDER_STATUSES.length - 1)) * 100),
      vehicle: {
        brand: o.vehicle?.brand ?? '', model: o.vehicle?.model ?? '', color: o.vehicle?.color ?? '',
        plate: plate.length > 3 ? plate.slice(0, 3) + '*'.repeat(plate.length - 3) : plate,
      },
      services: o.items.map((i: any) => ({ name: i.name, quantity: i.quantity })),
      receivedAt: o.receivedAt,
      startedAt: o.startedAt,
      finishedAt: o.finishedAt,
      totalSeconds: o.totalSeconds,
      history: o.statusHistory.map((h: any) => ({ status: h.toStatus, at: h.createdAt })),
      photos: o.photos.map((p: any) => ({ type: p.type, url: `/api/uploads/${p.path}` })),
      parking: o.timed ? await this.parking(o) : null,
    };
  }
}

@Module({ imports: [OrdersModule], controllers: [PublicController] })
export class PublicModule {}
