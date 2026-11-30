/**
 * Cobro por tiempo (Lavio Park). Funcion pura: el frontend usa la misma formula para mostrar el importe en vivo.
 *  - price: tarifa por hora.
 *  - fractionMinutes: se cobra por fracciones completas de N minutos (15 = cuartos de hora); cada una vale price * N / 60.
 *  - toleranceMinutes: cortesia; si la estancia no la pasa, no se cobra nada.
 *  - maxDaily: tope por cada 24 h (null = sin tope).
 */
export interface TimeRate {
  price: number;
  fractionMinutes: number;
  toleranceMinutes: number;
  maxDaily: number | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const DAY_MIN = 1440;

/** Minutos completos entre la entrada y la salida (nunca negativos). */
export const stayMinutes = (entry: Date, exit: Date) => Math.max(0, Math.floor((exit.getTime() - entry.getTime()) / 60_000));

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
