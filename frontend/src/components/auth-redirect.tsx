'use client';
/**
 * AuthRedirect - componente minimo de cliente.
 *
 * Se monta despues de que el HTML de la landing ya llego al navegador.
 * Si hay una sesion guardada en localStorage redirige al app del usuario
 * sin mostrar nada en pantalla (el usuario autenticado nunca ve la landing).
 *
 * No bloquea el renderizado del servidor: la landing llega completa a los
 * motores de busqueda independientemente del estado de autenticacion.
 */
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { readCachedUser } from '@/lib/session';
import { firstAllowedPath } from '@/lib/menu';
import type { SessionUser } from '@/lib/auth';

export default function AuthRedirect() {
  const router = useRouter();

  useEffect(() => {
    const user = readCachedUser<SessionUser>();
    if (user?.id) {
      router.replace(firstAllowedPath(user));
    }
  }, [router]);

  return null;
}
