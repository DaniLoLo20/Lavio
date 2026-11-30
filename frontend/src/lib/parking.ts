/**
 * Cobro por tiempo (Lavio Park). Misma formula que el backend (backend/src/modules/orders/domain/parking.ts):
 * aqui solo sirve para mostrar el importe en vivo; el cobro real lo calcula el servidor al dar salida.
 */
export interface TimeRate { price: number; fractionMinutes: number; toleranceMinutes: number; maxDaily: number | null }

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY_MIN = 1440;

export const stayMinutes = (entry: Date | string, exit: Date | string = new Date()) =>
  Math.max(0, Math.floor((new Date(exit).getTime() - new Date(entry).getTime()) / 60_000));

export function timeFee(minutes: number, r: TimeRate): number {
  const m = Math.max(0, Math.floor(minutes));
  if (m === 0 || m <= Math.max(0, r.toleranceMinutes)) return 0;
  const frac = Math.min(Math.max(1, Math.floor(r.fractionMinutes || 60)), DAY_MIN);
  const perFrac = (r.price * frac) / 60;
  const cap = r.maxDaily != null && r.maxDaily > 0 ? r.maxDaily : Infinity;
  const days = Math.floor(m / DAY_MIN);
  const rest = m - days * DAY_MIN;
  const fullDay = Math.min(cap, Math.ceil(DAY_MIN / frac) * perFrac);
  const restFee = rest > 0 ? Math.min(cap, Math.ceil(rest / frac) * perFrac) : 0;
  return round2(days * fullDay + restFee);
}

export const rateOf = (s: any): TimeRate => ({
  price: Number(s.price), fractionMinutes: Number(s.fractionMinutes) || 60, toleranceMinutes: Number(s.toleranceMinutes) || 0,
  maxDaily: s.maxDaily == null ? null : Number(s.maxDaily),
});

/** "2 h 05 min" */
export function stayText(minutes: number) {
  const d = Math.floor(minutes / DAY_MIN), h = Math.floor((minutes % DAY_MIN) / 60), m = minutes % 60;
  return [d ? `${d} d` : '', d || h ? `${h} h` : '', `${String(m).padStart(d || h ? 2 : 1, '0')} min`].filter(Boolean).join(' ');
}
