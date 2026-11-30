'use client';
import { forwardRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { MessageCircle, Printer } from 'lucide-react';
import { METHODS } from '@/lib/utils';
import { orderPaid, printTicket, waLink, type TicketTenant } from '@/lib/ticket';
import { stayMinutes, stayText } from '@/lib/parking';
import { buttonClass, Button, Input, Label } from './ui';

const money = (n: number | string, cur = 'MXN') => new Intl.NumberFormat('es-MX', { style: 'currency', currency: cur }).format(Number(n ?? 0));
const when = (d?: string | Date | null) => (d ? new Date(d).toLocaleString('es-MX', { dateStyle: 'short', timeStyle: 'short' }) : '');

/** Texto de la tarifa: "$20.00/h · fracción 15 min · tolerancia 10 min · tope $180.00 por día" */
export function rateText(r: any, cur?: string) {
  if (!r) return '';
  return [`${money(r.price, cur)}/h`, `fracción ${r.fractionMinutes} min`, r.toleranceMinutes ? `tolerancia ${r.toleranceMinutes} min` : '', r.maxDaily != null ? `tope ${money(r.maxDaily, cur)} por día` : ''].filter(Boolean).join(' · ');
}

const isOut = (o: any) => ['FINALIZADO', 'ENTREGADO'].includes(o.status);

/** Ticket de estacionamiento: de entrada (con QR para consultar y para la salida) o comprobante de salida. */
export const ParkingTicketView = forwardRef<HTMLDivElement, { order: any; tenant: TicketTenant; trackUrl: string; rate?: any }>(function ParkingTicketView({ order: o, tenant: t, trackUrl, rate }, ref) {
  const cur = t.currency;
  const out = isOut(o);
  const paid = orderPaid(o);
  return (
    <div ref={ref} className="mx-auto w-full max-w-[300px] rounded-md border border-gray-300 bg-white p-4 font-mono text-[12px] leading-snug text-black" data-testid="parking-ticket">
      <div className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={t.logoUrl || '/brand/lavio-mark.png'} alt="" className="mx-auto mb-1 h-12 w-auto max-w-[130px] object-contain" />
        <p className="text-sm font-bold">{t.name}</p>
        {t.address && <p>{t.address}</p>}
        {t.phone && <p>Tel. {t.phone}</p>}
      </div>
      <div className="my-2 border-t border-dashed border-gray-500" />
      <p className="text-center font-bold">{out ? 'COMPROBANTE DE SALIDA' : 'TICKET DE ESTACIONAMIENTO'}</p>
      {o.vehicle?.plate && <p className="my-1 text-center text-2xl font-bold tracking-widest">{o.vehicle.plate}</p>}
      <div className="space-y-0.5">
        <p>Folio: <b>{o.folio}</b></p>
        {o.client?.name && <p>Cliente: {o.client.name}</p>}
        <p>Entrada: <b>{when(o.receivedAt)}</b></p>
        {out && <p>Salida: <b>{when(o.exitAt ?? o.finishedAt)}</b></p>}
        {out && <p>Tiempo: {stayText(stayMinutes(o.receivedAt, o.exitAt ?? o.finishedAt))}</p>}
        {!out && rate && <p>Tarifa: {rateText(rate, cur)}</p>}
      </div>
      {out && (
        <>
          <div className="my-2 border-t border-dashed border-gray-500" />
          <div className="flex justify-between"><span>Subtotal</span><span>{money(o.subtotal, cur)}</span></div>
          <div className="flex justify-between"><span>IVA ({Number(o.taxRate)}%)</span><span>{money(o.taxAmount, cur)}</span></div>
          <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{money(o.total, cur)}</span></div>
          {(o.payments ?? []).map((p: any, n: number) => <div key={p.id ?? n} className="flex justify-between"><span>Pago {METHODS[p.method] ?? p.method}</span><span>{money(p.amount, cur)}</span></div>)}
          <p className="mt-1 text-center font-bold">{Number(o.total) - paid > 0.004 ? `PENDIENTE ${money(Number(o.total) - paid, cur)}` : Number(o.total) > 0 ? 'PAGADO' : 'SIN COBRO'}</p>
        </>
      )}
      <div className="my-2 border-t border-dashed border-gray-500" />
      <div className="flex flex-col items-center gap-1 text-center">
        <QRCodeSVG value={trackUrl} size={110} bgColor="#ffffff" fgColor="#000000" />
        <p className="text-base font-bold tracking-widest">{o.code}</p>
        {!out ? <p>Presente este ticket a la salida.<br />Escanee el QR para ver su tiempo y cuánto lleva.</p> : <p>¡Gracias por su visita!</p>}
      </div>
    </div>
  );
});

/** Texto para WhatsApp (con *negritas*). */
export function parkingTicketText(o: any, t: TicketTenant, trackUrl: string, rate?: any) {
  const cur = t.currency;
  const out = isOut(o);
  return [
    `*${t.name}*`,
    out ? 'Comprobante de salida' : 'Ticket de estacionamiento',
    o.vehicle?.plate ? `Placa: *${o.vehicle.plate}*` : '',
    `Folio: ${o.folio}`,
    `Entrada: ${when(o.receivedAt)}`,
    ...(out
      ? [`Salida: ${when(o.exitAt ?? o.finishedAt)}`, `Tiempo: ${stayText(stayMinutes(o.receivedAt, o.exitAt ?? o.finishedAt))}`, `*Total: ${money(o.total, cur)}*`]
      : [rate ? `Tarifa: ${rateText(rate, cur)}` : '', '', 'Consulta tu tiempo y cuánto llevas:', trackUrl, `Código: ${o.code}`, '', 'Presenta este código a la salida.']),
  ].filter((l, i, a) => l !== '' || (a[i - 1] !== '' && i > 0)).join('\n');
}

export function ParkingTicketActions({ order: o, tenant: t, trackUrl, rate, ticketEl }: { order: any; tenant: TicketTenant; trackUrl: string; rate?: any; ticketEl: () => HTMLElement | null }) {
  const [phone, setPhone] = useState<string>(o.client?.phone ?? '');
  const text = parkingTicketText(o, t, trackUrl, rate);
  return (
    <div className="space-y-2">
      <Button type="button" className="w-full" variant="outline" onClick={() => { const el = ticketEl(); if (el) printTicket(el); }}><Printer className="h-4 w-4" />Imprimir ticket</Button>
      <div>
        <Label>WhatsApp del cliente (opcional)</Label>
        <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="10 dígitos" aria-label="WhatsApp del cliente" />
      </div>
      <a href={waLink(phone, t.countryCode, text)} target="_blank" rel="noreferrer" className={buttonClass('success') + ' w-full'} data-testid="wa-link">
        <MessageCircle className="h-4 w-4" />{phone.replace(/\D/g, '').length >= 10 ? 'Enviar por WhatsApp' : 'Enviar por WhatsApp (elegir contacto)'}
      </a>
    </div>
  );
}
