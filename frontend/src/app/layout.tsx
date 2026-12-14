import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';

const TITLE = 'Lavio – Software para autolavado, estacionamiento y taller';
// 150 caracteres max recomendado (esta tiene 149)
const DESCRIPTION =
  'Software en la nube para autolavados, estacionamientos y talleres. Ordenes, caja, inventario y reportes desde cualquier dispositivo. Prueba gratis.';
const CANONICAL = 'https://lavio.site';

export const metadata: Metadata = {
  // ── Título y descripción ──────────────────────────────────────────────
  title: {
    default: TITLE,
    template: '%s · Lavio Platform',
  },
  description: DESCRIPTION,

  // ── Indexacion ────────────────────────────────────────────────────────
  metadataBase: new URL(CANONICAL),
  alternates: {
    canonical: '/',
    languages: {
      'es-MX': '/',
      'es':    '/',
    },
  },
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
        alt: 'Lavio – Software para autolavado, estacionamiento y taller',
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
    // Terminos principales con intencion de busqueda
    'software autolavado',
    'sistema autolavado Mexico',
    'programa para autolavado',
    'control de autolavado',
    'software estacionamiento',
    'sistema de estacionamiento',
    'programa para estacionamiento',
    'software taller mecanico',
    'sistema taller mecanico Mexico',
    // Producto
    'Lavio',
    'Lavio Platform',
    'Lavio Park',
    'Lavio Taller',
    // Funciones clave que busca el usuario
    'punto de venta autolavado',
    'caja registradora autolavado',
    'inventario negocios',
    'reportes ventas negocio',
    'gestion ordenes servicio',
    // Geo / nicho
    'sistema punto de venta Mexico',
    'software negocio Mexico',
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
