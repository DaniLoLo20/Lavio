'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, BarChart3, Boxes, Building2, Car, Check, CreditCard,
  Gauge, LayoutDashboard, Menu, MessageCircle, Play, ShieldCheck,
  Smartphone, Sparkles, Star, Store, Timer, TrendingUp, Users,
  Wrench, X, Zap,
} from 'lucide-react';
import { BrandLogo } from '@/components/brand';
import { cn } from '@/lib/utils';

// ─── Constantes ───────────────────────────────────────────────────────────────

const WA_NUMBER = '5215652686713';
const WA_MSG    = encodeURIComponent('Hola, me interesa conocer más sobre Lavio Platform para mi negocio.');
const WA_URL    = `https://wa.me/${WA_NUMBER}?text=${WA_MSG}`;

const NAV_LINKS = [
  { label: 'Módulos',    href: '#modulos' },
  { label: 'Beneficios', href: '#beneficios' },
  { label: 'Precios',    href: '#precios' },
  { label: 'Contacto',   href: '#contacto' },
];

const MODULES = [
  {
    badge: 'MÓDULO AUTOLAVADO',
    icon: Car,
    brand: 'Lavio Autolavados',
    tagline: 'Control inteligente para tu autolavado.',
    features: ['Órdenes y estatus en tiempo real', 'Caja, turnos y propinas', 'Fotos del vehículo', 'QR para el cliente'],
    color: 'from-blue-500/10 to-sky-400/5',
    iconColor: 'text-blue-500',
    ring: 'ring-blue-200',
  },
  {
    badge: 'MÓDULO ESTACIONAMIENTO',
    icon: Building2,
    brand: 'Lavio Park',
    tagline: 'Control inteligente para tu estacionamiento.',
    features: ['Tarifas por hora automáticas', 'Tolerancia y topes diarios', 'Accesos y salidas', 'Reporte de ocupación'],
    color: 'from-indigo-500/10 to-blue-400/5',
    iconColor: 'text-indigo-500',
    ring: 'ring-indigo-200',
  },
  {
    badge: 'MÓDULO TIENDA',
    icon: Store,
    brand: 'Lavio Shop',
    tagline: 'Punto de venta para tu tienda o abarrotes.',
    features: ['Venta sin vehículo', 'Inventarios y proveedores', 'Cortes de caja', 'Modo voz por IA'],
    color: 'from-cyan-500/10 to-teal-400/5',
    iconColor: 'text-cyan-600',
    ring: 'ring-cyan-200',
  },
  {
    badge: 'MÓDULO TALLER',
    icon: Wrench,
    brand: 'Lavio Taller',
    tagline: 'Control inteligente para tu taller mecánico.',
    features: ['Órdenes de servicio', 'Refacciones e inventario', 'Mecánicos y asignaciones', 'Historial por vehículo'],
    color: 'from-sky-500/10 to-blue-300/5',
    iconColor: 'text-sky-600',
    ring: 'ring-sky-200',
  },
];

const BENEFITS = [
  { icon: Smartphone,   title: 'Cualquier dispositivo',      desc: 'Celular, tablet o PC. Sin instalar nada, todo en la nube.' },
  { icon: BarChart3,    title: 'Dashboard en tiempo real',    desc: 'Ventas, operaciones activas y finanzas al instante.' },
  { icon: ShieldCheck,  title: 'Roles y permisos',            desc: 'Cada empleado ve exactamente lo que necesita.' },
  { icon: Boxes,        title: 'Inventario integrado',        desc: 'Productos, compras y proveedores sin hojas de cálculo.' },
  { icon: CreditCard,   title: 'Caja y cortes digitales',     desc: 'Apertura, movimientos, propinas y foto fija del turno.' },
  { icon: TrendingUp,   title: 'Reportes exportables',        desc: 'CSV de órdenes, pagos e inventario con un clic.' },
  { icon: Zap,          title: 'Modo voz por IA',             desc: 'Dicta una orden con el micrófono, sin tocar la pantalla.' },
  { icon: Timer,        title: 'Lavio Time',                  desc: 'Gestiona recursos por tiempo: canchas, cuartos, equipos.' },
];

const PRICING = [
  {
    name: 'Starter',
    price: 'Gratis',
    sub: 'para empezar',
    highlight: false,
    features: ['1 módulo incluido', '1 usuario', 'Órdenes y caja básica', 'Sin soporte incluido'],
    cta: 'Comenzar gratis',
    href: '/login',
  },
  {
    name: 'Pro',
    price: 'A la medida',
    sub: 'según tu negocio',
    highlight: true,
    features: ['1 módulo especializado', 'Hasta 5 usuarios', 'Inventario completo', 'Finanzas y reportes', 'Modo voz por IA', 'Soporte prioritario'],
    cta: 'Hablar con ventas',
    href: WA_URL,
  },
  {
    name: 'Enterprise',
    price: 'Personalizado',
    sub: 'para múltiples sucursales',
    highlight: false,
    features: ['Multi-empresa', 'Panel superadmin', 'Configuración de roles', 'API y integraciones', 'SLA garantizado'],
    cta: 'Contactar',
    href: WA_URL,
  },
];

const TESTIMONIALS = [
  { name: 'Carlos M.', role: 'Autolavado El Rápido', text: 'Antes llevábamos todo en papel. Ahora veo las órdenes del día desde mi celular sin moverme de casa.', stars: 5 },
  { name: 'Ana R.',    role: 'Estacionamiento Centro', text: 'Lavio Park me cobra automático por fracción de hora. Ya no tengo que estar calculando a mano.', stars: 5 },
  { name: 'Luis T.',   role: 'Taller mecánico LT',    text: 'El inventario de refacciones conectado con las órdenes me ahorró horas a la semana.', stars: 5 },
];

const STATS = [
  { value: 1500, suffix: '+', label: 'negocios activos' },
  { value: 99,   suffix: '.9%', label: 'uptime garantizado' },
  { value: 4,    suffix: '',    label: 'módulos especializados' },
  { value: 24,   suffix: '/7',  label: 'acceso en la nube' },
];

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'SoftwareApplication',
      name: 'Lavio Platform',
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Web, iOS, Android',
      url: 'https://lavio.site',
      description: 'Plataforma SaaS para gestión de autolavados, estacionamientos, talleres mecánicos y tiendas. Órdenes, caja, inventario, finanzas y reportes.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'MXN', description: 'Plan gratuito disponible' },
      featureList: ['Gestión de órdenes en tiempo real','Punto de venta y caja','Inventario y proveedores','Finanzas y reportes CSV','Roles y permisos granulares','Modo voz por IA','Lavio Time'],
      aggregateRating: { '@type': 'AggregateRating', ratingValue: '5', reviewCount: '3' },
    },
    {
      '@type': 'Organization',
      name: 'Lavio Platform',
      url: 'https://lavio.site',
      logo: 'https://lavio.site/brand/platform-light.png',
      contactPoint: { '@type': 'ContactPoint', telephone: '+52-565-268-6713', contactType: 'sales', availableLanguage: 'Spanish' },
      sameAs: [],
    },
    {
      '@type': 'FAQPage',
      mainEntity: [
        { '@type': 'Question', name: '¿Lavio Platform sirve solo para autolavados?', acceptedAnswer: { '@type': 'Answer', text: 'No. Incluye módulos para autolavados, estacionamientos, talleres y tiendas, todos bajo la misma cuenta.' } },
        { '@type': 'Question', name: '¿Necesito instalar algo?', acceptedAnswer: { '@type': 'Answer', text: 'No. Es 100% en la nube. Funciona en cualquier navegador y también como PWA.' } },
        { '@type': 'Question', name: '¿Puedo gestionar varios negocios?', acceptedAnswer: { '@type': 'Answer', text: 'Sí. La plataforma es multi-empresa: gestiona todos tus negocios desde un solo panel.' } },
        { '@type': 'Question', name: '¿Tiene costo?', acceptedAnswer: { '@type': 'Answer', text: 'Hay un plan gratuito para empezar. Los planes Pro y Enterprise son a la medida según el tamaño de tu negocio.' } },
      ],
    },
  ],
};

// ─── Hook: detectar cuando el elemento es visible ─────────────────────────────

function useInView(threshold = 0.15) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVisible(true); obs.disconnect(); } }, { threshold });
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

// ─── Contador animado ─────────────────────────────────────────────────────────

function AnimatedCounter({ target, suffix, active }: { target: number; suffix: string; active: boolean }) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!active) return;
    let start: number | null = null;
    const duration = 1800;
    const step = (ts: number) => {
      if (!start) start = ts;
      const pct = Math.min((ts - start) / duration, 1);
      const eased = 1 - Math.pow(1 - pct, 3);
      setVal(Math.round(eased * target));
      if (pct < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [active, target]);
  return <>{val}{suffix}</>;
}

// ─── Mock del dashboard con tabs animados ────────────────────────────────────

const TABS = [
  { key: 'dash',  label: 'Dashboard' },
  { key: 'caja',  label: 'Caja' },
  { key: 'inv',   label: 'Inventario' },
];

function DashboardMock() {
  const [tab, setTab] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTab((t) => (t + 1) % TABS.length), 3200);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative w-full max-w-[600px] select-none">
      {/* Ventana principal */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-blue-900/20 ring-1 ring-black/5">
        {/* Barra de título */}
        <div className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50 px-4 py-2.5">
          <span className="h-3 w-3 rounded-full bg-red-400" />
          <span className="h-3 w-3 rounded-full bg-amber-400" />
          <span className="h-3 w-3 rounded-full bg-emerald-400" />
          <BrandLogo isPlatform forceLight className="ml-3 h-4" />
        </div>

        {/* Tabs */}
        <div className="flex gap-0.5 border-b border-slate-100 bg-slate-50/60 px-3 pt-2">
          {TABS.map((t, i) => (
            <button
              key={t.key}
              onClick={() => setTab(i)}
              className={cn(
                'rounded-t-lg px-3 py-1.5 text-[11px] font-medium transition-all',
                tab === i ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400 hover:text-slate-600',
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {/* TAB: Dashboard */}
          {tab === 0 && (
            <div className="grid grid-cols-3 gap-2.5 animate-in fade-in duration-300">
              <div className="col-span-2 rounded-xl bg-gradient-to-br from-blue-50 to-sky-50 p-3 ring-1 ring-blue-100">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Ingresos del día</p>
                <p className="mt-0.5 text-xl font-bold text-slate-800">$34,820 <span className="text-xs font-normal text-slate-400">MXN</span></p>
                <div className="mt-2 flex items-end gap-0.5">
                  {[18,30,22,40,35,55,48,62,50,72,65,80].map((h, i) => (
                    <div key={i} className="flex-1 rounded-sm bg-blue-400/60 transition-all" style={{ height: h * 0.72 }} />
                  ))}
                </div>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-100">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Operaciones</p>
                <p className="text-2xl font-bold text-blue-600">142</p>
                <p className="mt-1 flex items-center gap-0.5 text-[9px] text-emerald-600"><TrendingUp className="h-2.5 w-2.5" />+12% vs ayer</p>
              </div>
              <div className="rounded-xl bg-blue-600 p-3 text-white">
                <div className="flex items-center gap-1"><Car className="h-3.5 w-3.5 opacity-80" /><p className="text-[9px] font-semibold uppercase opacity-80">En servicio</p></div>
                <p className="mt-0.5 text-2xl font-bold">8</p>
                <div className="mt-1.5 h-1 w-full rounded-full bg-white/20"><div className="h-1 w-2/3 rounded-full bg-white" /></div>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-100">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Ocupación</p>
                <div className="flex items-center justify-center pt-1">
                  <div className="relative h-12 w-12">
                    <svg viewBox="0 0 36 36" className="h-12 w-12 -rotate-90">
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#e2e8f0" strokeWidth="3.5" />
                      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#3b82f6" strokeWidth="3.5" strokeDasharray="74 100" strokeLinecap="round" />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-slate-700">74%</span>
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-white p-3 ring-1 ring-slate-100">
                <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Ventas semana</p>
                <p className="mt-0.5 text-base font-bold text-slate-800">$118,450</p>
                <div className="mt-1.5 flex items-end gap-0.5">
                  {[40,55,35,65,50,80,60].map((h, i) => (
                    <div key={i} className="flex-1 rounded-sm bg-sky-400" style={{ height: h * 0.38 }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: Caja */}
          {tab === 1 && (
            <div className="space-y-2.5 animate-in fade-in duration-300">
              <div className="flex items-center justify-between rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-100">
                <div>
                  <p className="text-[9px] font-semibold uppercase text-emerald-600">Caja abierta</p>
                  <p className="text-lg font-bold text-slate-800">$12,340 <span className="text-xs font-normal text-slate-400">esperado</span></p>
                </div>
                <div className="text-right">
                  <p className="text-[9px] text-slate-400">Abrió: 08:15</p>
                  <p className="text-[9px] text-slate-400">por Carlos R.</p>
                </div>
              </div>
              {[
                { label: 'Cobros de órdenes', amount: '$9,820', method: 'Efectivo + Tarjeta', color: 'text-emerald-600' },
                { label: 'Propinas del turno', amount: '$340', method: 'Efectivo', color: 'text-emerald-600' },
                { label: 'Compra insumos', amount: '-$1,200', method: 'Efectivo', color: 'text-red-500' },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
                  <div>
                    <p className="text-[10px] font-medium text-slate-700">{row.label}</p>
                    <p className="text-[9px] text-slate-400">{row.method}</p>
                  </div>
                  <p className={cn('text-sm font-bold', row.color)}>{row.amount}</p>
                </div>
              ))}
            </div>
          )}

          {/* TAB: Inventario */}
          {tab === 2 && (
            <div className="space-y-2 animate-in fade-in duration-300">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">Productos en existencia</p>
                <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-semibold text-blue-600 ring-1 ring-blue-100">48 productos</span>
              </div>
              {[
                { name: 'Shampoo concentrado', sku: 'SH-001', stock: 12, min: 5, ok: true },
                { name: 'Cera de carnauba',    sku: 'CE-004', stock: 2,  min: 5, ok: false },
                { name: 'Desengrasante 5L',    sku: 'DE-010', stock: 8,  min: 3, ok: true },
                { name: 'Microfibra 40x40',    sku: 'MF-002', stock: 1,  min: 10, ok: false },
              ].map((p) => (
                <div key={p.sku} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
                  <div className="flex items-center gap-2">
                    <div className={cn('h-2 w-2 rounded-full', p.ok ? 'bg-emerald-400' : 'bg-amber-400')} />
                    <div>
                      <p className="text-[10px] font-medium text-slate-700">{p.name}</p>
                      <p className="text-[9px] text-slate-400">{p.sku}</p>
                    </div>
                  </div>
                  <p className={cn('text-xs font-bold', p.ok ? 'text-slate-600' : 'text-amber-600')}>
                    {p.stock} <span className="font-normal text-slate-400">/ mín {p.min}</span>
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tarjeta flotante */}
      <div className="absolute -right-8 top-6 w-44 rounded-2xl border border-slate-100 bg-white p-3.5 shadow-xl shadow-blue-900/15 ring-1 ring-black/5">
        <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wide text-slate-500">
          <Wrench className="h-3 w-3 text-blue-500" /> Órdenes activas
        </div>
        <p className="mt-1 text-2xl font-bold text-slate-800">12</p>
        <div className="mt-2 space-y-1.5">
          {[
            { label: 'Lavado premium', status: 'En proceso', dot: 'bg-blue-400' },
            { label: 'Aspirado',       status: 'Finalizado',  dot: 'bg-emerald-400' },
            { label: 'Pensión 24h',    status: 'Recibido',    dot: 'bg-slate-300' },
          ].map((o) => (
            <div key={o.label} className="flex items-center gap-1.5">
              <div className={cn('h-1.5 w-1.5 rounded-full', o.dot)} />
              <div>
                <p className="text-[9px] font-medium leading-none text-slate-700">{o.label}</p>
                <p className="text-[8px] text-slate-400">{o.status}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Segunda tarjeta flotante — notificación */}
      <div className="absolute -left-6 bottom-6 flex items-center gap-2.5 rounded-2xl border border-slate-100 bg-white px-3.5 py-2.5 shadow-lg shadow-blue-900/10 ring-1 ring-black/5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white">
          <Zap className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[10px] font-bold text-slate-800">Cobro registrado</p>
          <p className="text-[9px] text-slate-500">$220 · Efectivo</p>
        </div>
      </div>

      {/* Destellos */}
      <div className="pointer-events-none absolute -left-6 -top-6 h-28 w-28 rounded-full bg-blue-400/15 blur-2xl" />
      <div className="pointer-events-none absolute -bottom-8 left-1/3 h-20 w-20 rounded-full bg-sky-300/25 blur-xl" />
    </div>
  );
}

// ─── Navbar ───────────────────────────────────────────────────────────────────

function Navbar({ scrolled }: { scrolled: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <header className={cn(
      'fixed inset-x-0 top-0 z-50 transition-all duration-300',
      scrolled ? 'bg-white/95 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-white/80' : 'bg-transparent',
    )}>
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="shrink-0"><BrandLogo isPlatform forceLight className="h-8" /></Link>

        <nav className="hidden items-center gap-8 md:flex">
          {NAV_LINKS.map((l) => (
            <a key={l.label} href={l.href}
              className="relative text-sm font-medium text-slate-600 transition-colors hover:text-blue-600 after:absolute after:-bottom-1 after:left-0 after:h-0.5 after:w-0 after:rounded-full after:bg-blue-500 after:transition-all hover:after:w-full">
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <a href={WA_URL} target="_blank" rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-green-600">
            <MessageCircle className="h-4 w-4" /> WhatsApp
          </a>
          <Link href="/login"
            className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-md shadow-blue-500/30 transition-all hover:bg-blue-700 hover:shadow-lg active:scale-95">
            Iniciar sesión
          </Link>
        </div>

        <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden" onClick={() => setOpen(!open)} aria-label="Menú">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t bg-white px-4 pb-5 shadow-lg md:hidden">
          {NAV_LINKS.map((l) => (
            <a key={l.label} href={l.href} onClick={() => setOpen(false)}
              className="block py-3 text-sm font-medium text-slate-700 hover:text-blue-600">{l.label}</a>
          ))}
          <div className="mt-3 flex flex-col gap-2">
            <a href={WA_URL} target="_blank" rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 rounded-full border border-green-200 bg-green-50 py-2.5 text-sm font-semibold text-green-700">
              <MessageCircle className="h-4 w-4" /> Escríbenos por WhatsApp
            </a>
            <Link href="/login" onClick={() => setOpen(false)}
              className="rounded-full bg-blue-600 py-2.5 text-center text-sm font-semibold text-white">
              Iniciar sesión
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

// ─── Sección wrapper con animación de entrada ─────────────────────────────────

function FadeIn({ children, className, delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  const { ref, visible } = useInView();
  return (
    <div ref={ref} className={cn('transition-all duration-700', visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-8', className)}
      style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

// ─── Landing page ─────────────────────────────────────────────────────────────

export default function LandingPage() {
  const [scrolled, setScrolled] = useState(false);
  const { ref: statsRef, visible: statsVisible } = useInView(0.3);

  useEffect(() => {
    const fn = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', fn, { passive: true });
    return () => window.removeEventListener('scroll', fn);
  }, []);

  return (
    <div className="min-h-screen overflow-x-hidden bg-white text-slate-900">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      <Navbar scrolled={scrolled} />

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-16">
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#e2e8f018_1px,transparent_1px),linear-gradient(to_bottom,#e2e8f018_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-gradient-to-b from-sky-50/90 via-blue-50/50 to-transparent" />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-4 py-20 lg:grid-cols-2 lg:py-28">
          <div className="max-w-xl">
            <div className="mb-5 inline-flex animate-in fade-in slide-in-from-bottom-4 items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-4 py-1.5 text-xs font-semibold uppercase tracking-widest text-blue-700">
              <Sparkles className="h-3.5 w-3.5" />Ecosistema todo en uno · Cloud 2.0
            </div>
            <h1 className="animate-in fade-in slide-in-from-bottom-6 text-5xl font-extrabold leading-[1.08] tracking-tight text-slate-900 lg:text-6xl" style={{ animationDelay: '100ms' }}>
              Control inteligente<br />
              para{' '}
              <span className="bg-gradient-to-r from-blue-600 to-sky-500 bg-clip-text text-transparent">todo</span>{' '}
              tu negocio.
            </h1>
            <p className="mt-5 animate-in fade-in slide-in-from-bottom-6 text-lg leading-relaxed text-slate-500" style={{ animationDelay: '200ms' }}>
              Un solo ecosistema en la nube para operar tu autolavado, estacionamiento, tienda o taller sin complicaciones.
            </p>
            <div className="mt-8 flex animate-in fade-in slide-in-from-bottom-6 flex-wrap gap-3" style={{ animationDelay: '300ms' }}>
              <Link href="/login"
                className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-500/30 transition-all hover:bg-blue-700 hover:shadow-xl hover:-translate-y-0.5 active:scale-95">
                Comenzar ahora <ArrowRight className="h-4 w-4" />
              </Link>
              <a href={WA_URL} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50 px-7 py-3.5 text-sm font-semibold text-green-700 shadow-sm transition-all hover:bg-green-100 hover:-translate-y-0.5">
                <MessageCircle className="h-4 w-4" /> Hablar por WhatsApp
              </a>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500" style={{ animationDelay: '400ms' }}>
              <span className="flex items-center gap-1.5"><Zap className="h-3.5 w-3.5 text-amber-500" />+1,500 negocios activos</span>
              <span className="flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />99.9% uptime garantizado</span>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <DashboardMock />
          </div>
        </div>
      </section>

      {/* ── STATS ANIMADOS ────────────────────────────────────────────────── */}
      <section className="border-y border-slate-100 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-700 py-14">
        <div ref={statsRef} className="mx-auto grid max-w-4xl grid-cols-2 gap-8 px-4 text-center text-white lg:grid-cols-4">
          {STATS.map((s) => (
            <div key={s.label}>
              <p className="text-4xl font-extrabold tracking-tight tabular-nums">
                <AnimatedCounter target={s.value} suffix={s.suffix} active={statsVisible} />
              </p>
              <p className="mt-1 text-sm font-medium text-blue-200">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── MÓDULOS ───────────────────────────────────────────────────────── */}
      <section id="modulos" className="relative bg-slate-50/50 py-24">
        <div className="mx-auto max-w-6xl px-4">
          <FadeIn className="mb-14 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">Plataforma modular</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-slate-900">Un sistema, cuatro especialidades</h2>
            <p className="mx-auto mt-3 max-w-xl text-slate-500">Elige el módulo que se adapta a tu negocio — o combínalos todos bajo la misma cuenta.</p>
          </FadeIn>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {MODULES.map((m, i) => (
              <FadeIn key={m.brand} delay={i * 80}>
                <div className={cn('group relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br p-6 shadow-sm transition-all duration-300 hover:-translate-y-1.5 hover:shadow-xl cursor-default', m.color)}>
                  <div className={cn('mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-white shadow-sm ring-2', m.ring, m.iconColor)}>
                    <m.icon className="h-6 w-6" />
                  </div>
                  <span className="mb-3 inline-block rounded-full bg-white/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-slate-500 ring-1 ring-black/5">
                    {m.badge}
                  </span>
                  <h3 className="text-lg font-bold text-slate-900">{m.brand}</h3>
                  <p className="mt-1 text-sm text-slate-500">{m.tagline}</p>
                  <ul className="mt-4 space-y-2">
                    {m.features.map((f) => (
                      <li key={f} className="flex items-center gap-2 text-xs text-slate-600">
                        <Check className={cn('h-3.5 w-3.5 shrink-0', m.iconColor)} />{f}
                      </li>
                    ))}
                  </ul>
                  <div className={cn('mt-5 inline-flex items-center gap-1 text-xs font-semibold transition-all group-hover:gap-2', m.iconColor)}>
                    Saber más <ArrowRight className="h-3 w-3" />
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── BENEFICIOS ────────────────────────────────────────────────────── */}
      <section id="beneficios" className="py-24">
        <div className="mx-auto max-w-6xl px-4">
          <FadeIn className="mb-14 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">¿Por qué Lavio Platform?</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-slate-900">Todo lo que necesitas, nada que no necesitas</h2>
            <p className="mx-auto mt-3 max-w-lg text-slate-500">Diseñado para el día a día de negocios de servicio en México.</p>
          </FadeIn>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {BENEFITS.map((b, i) => (
              <FadeIn key={b.title} delay={i * 60}>
                <div className="group h-full rounded-2xl border border-slate-100 bg-white p-5 shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-100 hover:shadow-lg">
                  <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-100 transition-colors duration-300 group-hover:bg-blue-600 group-hover:text-white group-hover:ring-blue-600">
                    <b.icon className="h-5 w-5" />
                  </div>
                  <h3 className="font-semibold text-slate-900">{b.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{b.desc}</p>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── TESTIMONIOS ───────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-b from-slate-50 to-white py-20">
        <div className="mx-auto max-w-6xl px-4">
          <FadeIn className="mb-12 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">Lo que dicen nuestros clientes</p>
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">Negocios que ya operan con inteligencia</h2>
          </FadeIn>
          <div className="grid gap-5 sm:grid-cols-3">
            {TESTIMONIALS.map((t, i) => (
              <FadeIn key={t.name} delay={i * 100}>
                <div className="relative h-full rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
                  <div className="mb-3 flex gap-0.5">
                    {Array.from({ length: t.stars }).map((_, j) => (
                      <Star key={j} className="h-4 w-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed text-slate-600">"{t.text}"</p>
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 to-sky-400 text-sm font-bold text-white">
                      {t.name[0]}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{t.name}</p>
                      <p className="text-xs text-slate-500">{t.role}</p>
                    </div>
                  </div>
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── PRECIOS ───────────────────────────────────────────────────────── */}
      <section id="precios" className="py-24">
        <div className="mx-auto max-w-6xl px-4">
          <FadeIn className="mb-14 text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">Precios</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-slate-900">Simple y transparente</h2>
            <p className="mx-auto mt-3 max-w-md text-slate-500">Sin contratos largos. Sin sorpresas. Cancela cuando quieras.</p>
          </FadeIn>
          <div className="grid gap-6 sm:grid-cols-3">
            {PRICING.map((p, i) => (
              <FadeIn key={p.name} delay={i * 80}>
                <div className={cn(
                  'relative flex h-full flex-col rounded-2xl border p-7 shadow-sm transition-all duration-300 hover:-translate-y-1',
                  p.highlight
                    ? 'border-blue-500 bg-blue-600 text-white shadow-xl shadow-blue-500/25'
                    : 'border-slate-200 bg-white hover:shadow-lg',
                )}>
                  {p.highlight && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-amber-400 to-orange-400 px-4 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-md">
                      Más popular
                    </div>
                  )}
                  <p className={cn('text-sm font-semibold uppercase tracking-wide', p.highlight ? 'text-blue-200' : 'text-blue-600')}>{p.name}</p>
                  <p className={cn('mt-2 text-3xl font-extrabold tracking-tight', p.highlight ? 'text-white' : 'text-slate-900')}>{p.price}</p>
                  <p className={cn('text-xs', p.highlight ? 'text-blue-200' : 'text-slate-400')}>{p.sub}</p>
                  <ul className="mt-6 flex-1 space-y-3">
                    {p.features.map((f) => (
                      <li key={f} className="flex items-center gap-2.5 text-sm">
                        <Check className={cn('h-4 w-4 shrink-0', p.highlight ? 'text-sky-300' : 'text-blue-500')} />
                        <span className={p.highlight ? 'text-blue-100' : 'text-slate-600'}>{f}</span>
                      </li>
                    ))}
                  </ul>
                  {p.href === WA_URL ? (
                    <a href={p.href} target="_blank" rel="noopener noreferrer"
                      className={cn('mt-7 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-bold transition-all active:scale-95',
                        p.highlight ? 'bg-white text-blue-700 hover:bg-blue-50' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-500/30')}>
                      <MessageCircle className="h-4 w-4" /> {p.cta}
                    </a>
                  ) : (
                    <Link href={p.href}
                      className={cn('mt-7 flex items-center justify-center gap-2 rounded-full py-3 text-sm font-bold transition-all active:scale-95',
                        p.highlight ? 'bg-white text-blue-700 hover:bg-blue-50' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-500/30')}>
                      {p.cta} <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              </FadeIn>
            ))}
          </div>
        </div>
      </section>

      {/* ── CONTACTO / WHATSAPP ───────────────────────────────────────────── */}
      <section id="contacto" className="bg-slate-50 py-24">
        <div className="mx-auto max-w-4xl px-4">
          <FadeIn className="text-center">
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-blue-600">Contacto</p>
            <h2 className="text-4xl font-extrabold tracking-tight text-slate-900">¿Tienes dudas? Escríbenos</h2>
            <p className="mx-auto mt-3 max-w-md text-slate-500">Nuestro equipo responde por WhatsApp. Cuéntanos de tu negocio y te ayudamos a elegir el módulo ideal.</p>
          </FadeIn>

          <FadeIn delay={100} className="mt-10">
            <div className="overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-xl">
              <div className="grid md:grid-cols-2">
                {/* Panel izquierdo */}
                <div className="brand-gradient p-10 text-white">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 ring-2 ring-white/25">
                    <MessageCircle className="h-7 w-7" />
                  </div>
                  <h3 className="mt-5 text-2xl font-extrabold">Respuesta en minutos</h3>
                  <p className="mt-2 text-sm text-blue-100">Resolvemos tus dudas y te hacemos una demo de la plataforma adaptada a tu giro.</p>
                  <ul className="mt-6 space-y-3 text-sm text-blue-100">
                    {['Asesoría sin compromiso', 'Demo personalizada para tu giro', 'Configuración inicial incluida', 'Soporte continuo por WhatsApp'].map((item) => (
                      <li key={item} className="flex items-center gap-2.5">
                        <Check className="h-4 w-4 shrink-0 text-sky-300" />{item}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-8 flex items-center gap-3">
                    <div className="flex -space-x-2">
                      {['C','A','L'].map((l) => (
                        <div key={l} className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-blue-500 text-xs font-bold text-white">{l}</div>
                      ))}
                    </div>
                    <p className="text-xs text-blue-200">Equipo disponible ahora</p>
                  </div>
                </div>

                {/* Panel derecho */}
                <div className="flex flex-col items-center justify-center p-10 text-center">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-green-100 ring-4 ring-green-200">
                    <MessageCircle className="h-10 w-10 text-green-600" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold text-slate-900">WhatsApp directo</h3>
                  <p className="mt-2 text-sm text-slate-500">Un clic y abres el chat. Sin formularios, sin esperas.</p>
                  <a href={WA_URL} target="_blank" rel="noopener noreferrer"
                    className="mt-6 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-green-500 py-4 text-base font-bold text-white shadow-lg shadow-green-500/30 transition-all hover:bg-green-600 hover:-translate-y-0.5 hover:shadow-xl active:scale-95">
                    <MessageCircle className="h-5 w-5" />
                    Enviar mensaje ahora
                  </a>
                  <p className="mt-4 text-xs text-slate-400">+52 565 268 6713 · Lunes a sábado</p>
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {['Autolavado', 'Estacionamiento', 'Tienda', 'Taller'].map((tag) => (
                      <span key={tag} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{tag}</span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </FadeIn>
        </div>
      </section>

      {/* ── CTA FINAL ─────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden py-28">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800" />
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-indigo-400/20 blur-3xl" />
        <FadeIn className="relative mx-auto max-w-2xl px-4 text-center text-white">
          <h2 className="text-5xl font-extrabold tracking-tight">Empieza hoy mismo</h2>
          <p className="mx-auto mt-4 max-w-md text-lg text-blue-100">
            Únete a los +1,500 negocios que ya operan con inteligencia. Sin tarjeta de crédito para comenzar.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/login"
              className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-base font-bold text-blue-700 shadow-xl transition-all hover:bg-blue-50 hover:-translate-y-0.5 active:scale-95">
              Comenzar ahora <ArrowRight className="h-5 w-5" />
            </Link>
            <a href={WA_URL} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border-2 border-white/30 bg-white/10 px-8 py-4 text-base font-bold text-white backdrop-blur transition-all hover:bg-white/20 hover:-translate-y-0.5">
              <MessageCircle className="h-5 w-5" /> Hablar por WhatsApp
            </a>
          </div>
        </FadeIn>
      </section>

      {/* ── FOOTER ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-slate-100 bg-white py-12">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-8 grid gap-8 sm:grid-cols-3">
            <div>
              <BrandLogo isPlatform forceLight className="h-7" />
              <p className="mt-3 text-sm text-slate-500">Control inteligente para todo tu negocio.</p>
              <a href={WA_URL} target="_blank" rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-2 rounded-full bg-green-50 px-4 py-2 text-xs font-semibold text-green-700 ring-1 ring-green-200 hover:bg-green-100">
                <MessageCircle className="h-3.5 w-3.5" /> +52 565 268 6713
              </a>
            </div>
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Módulos</p>
              <ul className="space-y-2 text-sm text-slate-500">
                {['Lavio Autolavados', 'Lavio Park', 'Lavio Shop', 'Lavio Taller'].map((m) => (
                  <li key={m}><a href="#modulos" className="hover:text-blue-600">{m}</a></li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-widest text-slate-400">Acceso</p>
              <ul className="space-y-2 text-sm text-slate-500">
                <li><Link href="/login" className="hover:text-blue-600">Iniciar sesión</Link></li>
                <li><Link href="/track" className="hover:text-blue-600">Consultar orden</Link></li>
                <li><a href={WA_URL} target="_blank" rel="noopener noreferrer" className="hover:text-blue-600">Soporte WhatsApp</a></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-6 text-center text-xs text-slate-400">
            © {new Date().getFullYear()} Lavio Platform · Todos los derechos reservados.
          </div>
        </div>
      </footer>
    </div>
  );
}
