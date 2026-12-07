import { createHash, randomBytes, randomInt } from 'crypto';
import { computeTotals } from '../orders/domain/order-rules';

export interface LockScreenConfig {
  title: string;
  subtitle: string;
  bgColor: string;
  accentColor: string;
  showLogo: boolean;
  showClock: boolean;
}

export interface TimeConfig {
  rounding: 'EXACT' | 'CEIL_MINUTE' | 'FRACTION_15';
  toleranceMinutes: number;
  warningMinutes: number;
  autoLockOnExpire: boolean;
  releaseOnFinish: boolean;
  lockScreen: LockScreenConfig;
}

export const DEFAULT_LOCK_SCREEN: LockScreenConfig = {
  title: '',
  subtitle: 'Solicita tiempo en mostrador para comenzar tu sesión.',
  bgColor: '#090d16',
  accentColor: '#0284c7',
  showLogo: true,
  showClock: true,
};

export const DEFAULT_TIME_CONFIG: TimeConfig = {
  rounding: 'CEIL_MINUTE',
  toleranceMinutes: 0,
  warningMinutes: 5,
  autoLockOnExpire: true,
  releaseOnFinish: true,
  lockScreen: DEFAULT_LOCK_SCREEN,
};

export function parseTimeConfig(raw: unknown): TimeConfig {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>;
  const ls = (r.lockScreen && typeof r.lockScreen === 'object' ? r.lockScreen : {}) as Record<string, any>;
  return {
    rounding: ['EXACT', 'CEIL_MINUTE', 'FRACTION_15'].includes(r.rounding) ? r.rounding : DEFAULT_TIME_CONFIG.rounding,
    toleranceMinutes: Math.max(0, Number(r.toleranceMinutes ?? DEFAULT_TIME_CONFIG.toleranceMinutes) || 0),
    warningMinutes: Math.max(0, Number(r.warningMinutes ?? DEFAULT_TIME_CONFIG.warningMinutes) || 0),
    autoLockOnExpire: r.autoLockOnExpire !== undefined ? !!r.autoLockOnExpire : DEFAULT_TIME_CONFIG.autoLockOnExpire,
    releaseOnFinish: r.releaseOnFinish !== undefined ? !!r.releaseOnFinish : DEFAULT_TIME_CONFIG.releaseOnFinish,
    lockScreen: {
      title: typeof ls.title === 'string' ? ls.title.slice(0, 80) : DEFAULT_LOCK_SCREEN.title,
      subtitle: typeof ls.subtitle === 'string' && ls.subtitle.trim() ? ls.subtitle.slice(0, 180) : DEFAULT_LOCK_SCREEN.subtitle,
      bgColor: typeof ls.bgColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(ls.bgColor) ? ls.bgColor : DEFAULT_LOCK_SCREEN.bgColor,
      accentColor: typeof ls.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(ls.accentColor) ? ls.accentColor : DEFAULT_LOCK_SCREEN.accentColor,
      showLogo: ls.showLogo !== undefined ? !!ls.showLogo : DEFAULT_LOCK_SCREEN.showLogo,
      showClock: ls.showClock !== undefined ? !!ls.showClock : DEFAULT_LOCK_SCREEN.showClock,
    },
  };
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Segundos efectivos de uso descontando pausas acumuladas y pausa en curso. */
export function effectiveSeconds(
  s: { startedAt: Date; pausedSeconds: number; pausedAt: Date | null; finishedAt?: Date | null },
  now = new Date(),
): number {
  const end = s.finishedAt ?? s.pausedAt ?? now;
  const raw = Math.floor((end.getTime() - s.startedAt.getTime()) / 1000) - s.pausedSeconds;
  return Math.max(0, raw);
}

/** Calcula el subtotal (sin IVA) de una sesión según tipo de tarifa y reglas de redondeo. */
export function calculateTimeCharge(params: {
  rateType: 'HOURLY' | 'HALF_HOUR' | 'PER_MINUTE' | 'OPEN' | 'CUSTOM';
  unitRate: number;
  billableSeconds: number;
  plannedMinutes?: number | null;
  minCharge?: number;
  config: TimeConfig;
}): number {
  const { rateType, unitRate, billableSeconds, plannedMinutes, minCharge = 0, config } = params;
  if (rateType === 'CUSTOM') return r2(Math.max(unitRate, minCharge));
  if (rateType === 'HOURLY' && plannedMinutes) {
    return r2(Math.max((unitRate * plannedMinutes) / 60, minCharge));
  }
  if (rateType === 'HALF_HOUR' && plannedMinutes) {
    return r2(Math.max((unitRate * plannedMinutes) / 30, minCharge));
  }
  // OPEN o PER_MINUTE: cálculo por tiempo transcurrido
  const rawMinutes = billableSeconds / 60;
  if (rawMinutes <= config.toleranceMinutes && config.toleranceMinutes > 0) return 0;

  let minutes = rawMinutes;
  if (config.rounding === 'CEIL_MINUTE') minutes = Math.ceil(rawMinutes);
  else if (config.rounding === 'FRACTION_15') minutes = Math.ceil(rawMinutes / 15) * 15;

  const perMin = rateType === 'HOURLY' ? unitRate / 60 : rateType === 'HALF_HOUR' ? unitRate / 30 : unitRate;
  return r2(Math.max(perMin * minutes, minCharge));
}

export function computeOrderTotals(amount: number, discount: number, taxRate: number) {
  return computeTotals([{ unitPrice: amount, quantity: 1 }], discount, taxRate);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(rem).padStart(2, '0')}s`;
  return `${rem}s`;
}

export function generatePairingCode(): string {
  return String(randomInt(100000, 999999));
}

export function generateDeviceToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashDeviceToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
