import { cn } from '@/lib/utils';

// ─── Identidad de plataforma ───────────────────────────────────────────────
export const BRAND = {
  name: 'Lavio Platform',
  tagline: 'Control inteligente para todo tu negocio.',
};

// ─── Giros de negocio ──────────────────────────────────────────────────────
export type BusinessType = 'AUTOLAVADO' | 'ESTACIONAMIENTO' | 'TALLER' | 'PAPELERIA' | 'TIME';

/**
 * Cada giro tiene su marca, eslogan y par de logos (claro/oscuro).
 * Los archivos viven en /brand/ dentro de public/.
 */
export const BUSINESS_TYPES: {
  value: BusinessType;
  label: string;
  brand: string;
  tagline: string;
  logo: { light: string; dark: string };
}[] = [
  {
    value: 'AUTOLAVADO',
    label: 'Autolavado',
    brand: 'Lavio',
    tagline: 'Control inteligente para tu autolavado.',
    logo: { light: '/brand/autolavado-light.png', dark: '/brand/autolavado-dark.jpg' },
  },
  {
    value: 'ESTACIONAMIENTO',
    label: 'Estacionamiento',
    brand: 'Lavio Park',
    tagline: 'Control inteligente para tu estacionamiento.',
    logo: { light: '/brand/park-light.png', dark: '/brand/park-dark.png' },
  },
  {
    value: 'TALLER',
    label: 'Taller',
    brand: 'Lavio Taller',
    tagline: 'Control inteligente para tu taller.',
    logo: { light: '/brand/taller-light.png', dark: '/brand/taller-dark.png' },
  },
  {
    value: 'PAPELERIA',
    label: 'Papelería / Abarrotes',
    brand: 'Lavio Shop',
    tagline: 'Punto de venta inteligente para tu negocio.',
    logo: { light: '/brand/shop-light.png', dark: '/brand/shop-dark.png' },
  },
  {
    value: 'TIME',
    label: 'Recursos por tiempo',
    brand: 'Lavio Time',
    tagline: 'Control inteligente de recursos por tiempo.',
    // TIME no tiene logo propio todavía: reutiliza el de la plataforma
    logo: { light: '/brand/platform-light.png', dark: '/brand/platform-dark.png' },
  },
];

export const brandFor = (t?: string | null) =>
  BUSINESS_TYPES.find((b) => b.value === t) ?? BUSINESS_TYPES[0];

// ─── Logo de la plataforma (superadmin) ────────────────────────────────────
const PLATFORM_LOGO = {
  light: '/brand/platform-light.png',
  dark: '/brand/platform-dark.png',
};

// ─── Componentes ──────────────────────────────────────────────────────────

/**
 * Logo completo sensible al tema.
 * - Por defecto muestra la versión light en modo claro y la dark en modo oscuro.
 * - `forceLight` fuerza siempre la versión light (usar dentro de contenedores bg-white fijos,
 *   p. ej. el panel del login, donde el fondo es blanco independientemente del tema del SO).
 * - `businessType` elige el logo del giro; sin él (o con `isPlatform`) usa el de la plataforma.
 */
export function BrandLogo({
  businessType,
  className,
  isPlatform = false,
  forceLight = false,
}: {
  businessType?: string | null;
  className?: string;
  isPlatform?: boolean;
  /** Fuerza la variante clara: úsala dentro de contenedores siempre blancos. */
  forceLight?: boolean;
}) {
  const b = isPlatform
    ? { brand: BRAND.name, tagline: BRAND.tagline, logo: PLATFORM_LOGO }
    : brandFor(businessType);

  if (forceLight) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={b.logo.light}
        alt={`${b.brand} – ${b.tagline}`}
        className={cn('h-auto select-none', className)}
        draggable={false}
      />
    );
  }

  return (
    <>
      {/* Modo claro */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={b.logo.light}
        alt={`${b.brand} – ${b.tagline}`}
        className={cn('block dark:hidden h-auto select-none', className)}
        draggable={false}
      />
      {/* Modo oscuro */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={b.logo.dark}
        alt={`${b.brand} – ${b.tagline}`}
        className={cn('hidden dark:block h-auto select-none', className)}
        draggable={false}
      />
    </>
  );
}

/** Icono cuadrado (marca sin texto) para el sidebar y la splash screen. */
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-black/5',
        className,
      )}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/lavio-mark.png"
        alt="Lavio"
        className="h-full w-full object-contain"
        draggable={false}
      />
    </span>
  );
}

/** Logo del tenant: si subió uno propio lo usa; si no, el logo del giro. */
export function TenantMark({
  url,
  businessType,
  size = 36,
  className,
}: {
  url?: string | null;
  businessType?: string | null;
  size?: number;
  className?: string;
}) {
  const wrap = cn(
    'inline-grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-black/5',
    className,
  );

  if (url) {
    return (
      <span className={wrap} style={{ width: size, height: size }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="Logo del negocio" className="h-full w-full object-contain p-0.5" draggable={false} />
      </span>
    );
  }

  // Sin logo propio → logo del giro siempre en versión light (el contenedor es bg-white fijo)
  const b = brandFor(businessType);
  return (
    <span className={wrap} style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b.logo.light} alt={b.brand} className="h-full w-full object-contain p-1" draggable={false} />
    </span>
  );
}

/**
 * Logo completo heredado (usado en el panel de login y en LogoFull).
 * Ahora delega a BrandLogo con el giro o plataforma correspondiente.
 * Se mantiene por compatibilidad con el código existente.
 */
export function LogoFull({ className }: { className?: string }) {
  return <BrandLogo isPlatform className={className} />;
}

/** Pantalla de carga con la marca Lavio. */
export function Splash({ text = 'Cargando…' }: { text?: string }) {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark size={92} className="animate-float rounded-3xl shadow-xl" />
        <p className="brand-text text-lg font-semibold tracking-tight">{BRAND.name}</p>
        <p className="text-xs text-muted-foreground">{text}</p>
      </div>
    </div>
  );
}
