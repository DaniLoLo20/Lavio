import LandingPage from '@/components/landing';
import AuthRedirect from '@/components/auth-redirect';

/**
 * Pagina raiz - Server Component.
 *
 * La landing se renderiza en el servidor: los motores de busqueda ven el HTML
 * completo sin ejecutar JavaScript.
 *
 * AuthRedirect es un Client Component minimo que, si detecta una sesion activa
 * en localStorage, redirige silenciosamente al app. No bloquea ni reemplaza el
 * HTML visible durante la carga inicial.
 */
export default function Home() {
  return (
    <>
      <AuthRedirect />
      <LandingPage />
    </>
  );
}
