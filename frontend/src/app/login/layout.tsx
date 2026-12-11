import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Iniciar sesión',
  description:
    'Accede a Lavio Platform: control inteligente para autolavados, estacionamientos, talleres, papelerías y negocios de renta por tiempo.',
  openGraph: {
    title: 'Iniciar sesión · Lavio Platform',
    description:
      'Accede a Lavio Platform: control inteligente para todo tu negocio.',
  },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
