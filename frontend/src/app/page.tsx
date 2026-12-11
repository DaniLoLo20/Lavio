'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { homeFor, useAuth } from '@/lib/auth';
import { Splash } from '@/components/brand';
import LandingPage from '@/components/landing';

/**
 * Raíz del sitio:
 * - Si ya hay sesión activa → redirige directo al app (no ve la landing)
 * - Si no hay sesión → muestra la landing pública
 */
export default function Home() {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (ready && user) router.replace(homeFor(user));
  }, [ready, user, router]);

  // Mientras carga el estado de auth muestra splash; si hay usuario redirige
  if (!ready || user) return <Splash />;

  return <LandingPage />;
}
