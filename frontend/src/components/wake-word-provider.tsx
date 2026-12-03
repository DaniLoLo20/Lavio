'use client';
/**
 * WakeWordProvider — monta el motor de wake word "Lavio" para toda la app.
 *
 * - Se activa solo cuando voice:use está permitido y wakeWordEnabled === true.
 * - Se pausa automáticamente al abrir el Modo Voz guiado (escucha en la misma instancia).
 * - Se detiene al hacer logout o cambiar de empresa.
 * - Muestra un badge flotante minimalista (ícono de micrófono) con el estado actual.
 * - El badge no interfiere con el DraggableFab existente (z-index y posición distintos).
 */

import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { Mic, MicOff, Radio } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { speechOpts, useVoiceSettings } from '@/lib/voice/settings';
import { speechSupported, speak } from '@/lib/voice/speech';
import {
  createWakeWordEngine,
  BASE_COMMANDS,
  type WakeState,
  type WakeCommand,
} from '@/lib/voice/wakeword';

/* ─── contexto (para que el Modo Voz guiado pueda pausar/reanudar) ── */

interface WakeCtx {
  pause:  () => void;
  resume: () => void;
  state:  WakeState;
}

const Ctx = createContext<WakeCtx>({ pause: () => {}, resume: () => {}, state: 'idle' });
export const useWakeWord = () => useContext(Ctx);

/* ─── badge de estado ────────────────────────────────────── */

function WakeBadge({ state, interim }: { state: WakeState; interim: string }) {
  if (state === 'idle') return null;

  const cfg: Record<Exclude<WakeState, 'idle'>, { icon: React.ReactNode; label: string; cls: string }> = {
    listening: {
      icon: <Radio className="h-3.5 w-3.5 animate-pulse" />,
      label: 'Escuchando "Lavio"…',
      cls: 'bg-black/60 text-white dark:bg-white/15',
    },
    activated: {
      icon: <Mic className="h-3.5 w-3.5" />,
      label: interim || 'Te escucho…',
      cls: 'bg-primary text-primary-foreground shadow-lg shadow-primary/40',
    },
    paused: {
      icon: <MicOff className="h-3.5 w-3.5" />,
      label: 'Wake word en pausa',
      cls: 'bg-black/40 text-white/70 dark:bg-white/10',
    },
  };

  const { icon, label, cls } = cfg[state];

  return (
    <div
      aria-live="polite"
      aria-label={label}
      className={cn(
        'fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] left-1/2 z-[45] flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-300 md:bottom-4 print:hidden',
        cls,
        state === 'activated' && 'scale-105',
      )}
    >
      {icon}
      <span className="max-w-[200px] truncate">{label}</span>
    </div>
  );
}

/* ─── provider principal ─────────────────────────────────── */

export function WakeWordProvider({ children }: { children: React.ReactNode }) {
  const { user, can } = useAuth();
  const router   = useRouter();
  const path     = usePathname();
  const settings = useVoiceSettings();

  const [wakeState, setWakeState] = useState<WakeState>('idle');
  const [interim,   setInterim]   = useState('');

  const engineRef = useRef<ReturnType<typeof createWakeWordEngine> | null>(null);
  // usamos ref para que los callbacks del engine no capturen valores stale
  const userRef     = useRef(user);     userRef.current = user;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const pathRef     = useRef(path);     pathRef.current = path;
  const canRef      = useRef(can);      canRef.current = can;

  /* Comandos filtrados por permisos y giro del usuario */
  const buildCommands = useCallback((): WakeCommand[] => {
    const u = userRef.current;
    if (!u) return [];
    const giro = u.tenant.businessType ?? 'AUTOLAVADO';
    return BASE_COMMANDS.filter((cmd) => {
      if (cmd.perm && !canRef.current(cmd.perm)) return false;
      if (cmd.giros && !cmd.giros.includes(giro)) return false;
      return true;
    });
  }, []);

  /* Callback: el engine detectó un comando */
  const onCommand = useCallback((cmd: WakeCommand) => {
    const s = settingsRef.current;
    speak(cmd.reply, speechOpts(s)).then(() => {
      router.push(cmd.path);
    });
  }, [router]);

  /* Arranca / para el engine según condiciones */
  useEffect(() => {
    const u = user;
    const enabled  = settings.wakeWordEnabled;
    const hasVoice = can('voice:use');
    const supported = speechSupported();

    // No correr en server-side render
    if (typeof window === 'undefined') return;

    // Condiciones para correr
    const shouldRun = !!u && enabled && hasVoice && supported && u.role !== 'SUPERADMIN';

    if (!shouldRun) {
      engineRef.current?.stop();
      engineRef.current = null;
      return;
    }

    // Si ya hay un engine corriendo, solo actualiza los comandos dinámicamente (sin reiniciar)
    if (engineRef.current) return;

    engineRef.current = createWakeWordEngine({
      lang: settings.lang,
      speakOpts: speechOpts(settings),
      commandTimeoutSec: 8,
      commands: buildCommands(),
      onStateChange: setWakeState,
      onInterim: setInterim,
      onCommand,
      onError: (msg) => {
        console.warn('[WakeWord]', msg);
        // No mostramos toast para no interrumpir; el badge desaparece (state=idle)
      },
    });

    engineRef.current.start();

    return () => {
      engineRef.current?.stop();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, settings.wakeWordEnabled, settings.lang, can]);

  /* Cuando abre el modo voz guiado (URL /pos, /shop, /parking) → pausa; al salir → reanuda */
  const VOICE_PATHS = ['/pos', '/shop', '/parking'];
  const inVoicePage = VOICE_PATHS.some((p) => path.startsWith(p));
  useEffect(() => {
    if (!engineRef.current) return;
    if (inVoicePage || wakeState === 'activated') {
      engineRef.current.pause();
    } else if (wakeState === 'paused') {
      engineRef.current.resume();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inVoicePage]);

  const pause  = useCallback(() => engineRef.current?.pause(),  []);
  const resume = useCallback(() => engineRef.current?.resume(), []);

  return (
    <Ctx.Provider value={{ pause, resume, state: wakeState }}>
      {children}
      <WakeBadge state={wakeState} interim={interim} />
    </Ctx.Provider>
  );
}
