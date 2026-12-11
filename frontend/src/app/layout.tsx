import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';

const TITLE = 'Lavio Platform – Control inteligente para todo tu negocio';
const DESCRIPTION =
  'Software en la nube para autolavados, estacionamientos, talleres mecánicos y tiendas. Gestiona órdenes, caja, inventario, finanzas y reportes desde cualquier dispositivo. Prueba gratis.';
const CANONICAL = 'https://lavio.app';

export const metadata: Metadata = {
  // ── Título y descripción ──────────────────────────────────────────────
  title: {
    default: TITLE,
    template: '%s · Lavio Platform',
  },
  description: DESCRIPTION,

  // ── Indexación ────────────────────────────────────────────────────────
  metadataBase: new URL(CANONICAL),
  alternates: { canonical: '/' },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-snippet': -1, 'max-image-preview': 'large' },
  },

  // ── PWA / App ─────────────────────────────────────────────────────────
  applicationName: 'Lavio Platform',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Lavio',
    statusBarStyle: 'default',
  },

  // ── Open Graph ────────────────────────────────────────────────────────
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    url: CANONICAL,
    siteName: 'Lavio Platform',
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: '/brand/platform-light.png',
        width: 1200,
        height: 630,
        alt: 'Lavio Platform – Control inteligente para todo tu negocio',
      },
    ],
  },

  // ── Twitter / X ───────────────────────────────────────────────────────
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: ['/brand/platform-light.png'],
  },

  // ── Palabras clave ────────────────────────────────────────────────────
  keywords: [
    'software autolavado',
    'sistema autolavado',
    'control autolavado',
    'software estacionamiento',
    'sistema estacionamiento',
    'punto de venta papelería',
    'software taller mecánico',
    'gestión renta por tiempo',
    'Lavio Platform',
    'Lavio Park',
    'Lavio Taller',
    'Lavio Shop',
    'caja registradora',
    'inventario negocios',
    'sistema punto de venta México',
  ],

  // ── Autores / Copyright ───────────────────────────────────────────────
  authors: [{ name: 'Lavio Platform' }],
  creator: 'Lavio Platform',
  publisher: 'Lavio Platform',
};

export const viewport: Viewport = {
  themeColor: '#1d7df0',
  width: 'device-width',
  initialScale: 1,
};

// Aplica el tema oscuro/claro antes de que React hidrate para evitar el flash
const themeScript = `try{var t=localStorage.getItem('al_theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
