'use client';
/**
 * WakeWordProvider — monta el motor de wake word "Lavio" para toda la app.
 *
 * Cambios respecto a la versión anterior:
 *  1. pause/resume ahora se exponen correctamente via contexto para que el Modo Voz
 *     guiado (shop-voice-mode, voice-mode) los llame al abrir/cerrar.
 *  2. Se elimina la pausa automática por ruta (/pos, /shop) — esa lógica causaba que
 *     el engine quedara pausado permanentemente si el usuario navegaba a esas rutas.
 *     Ahora la pausa la controla quien abre el modal de voz.
 *  3. Badge mejorado: en estado "listening" muestra solo el ícono (no texto largo)
 *     para no tapar contenido; en "activated" muestra lo que está escuchando.
 *  4. El engine se recrea cuando cambia el idioma o los ajustes de voz.
 */

import {
  createContext, useCallback, useContext, useEffect, useRef, useState,
} from 'react';
import { useRouter } from 'next/navigation';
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

// ─── Contexto ─────────────────────────────────────────────────────────────────

interface WakeCtx {
  pause:  () => void;
  resume: () => void;
  state:  WakeState;
}

const Ctx = createContext<WakeCtx>({ pause: () => {}, resume: () => {}, state: 'idle' });
export const useWakeWord = () => useContext(Ctx);

// ─── Badge de estado ──────────────────────────────────────────────────────────

function WakeBadge({ state, interim }: { state: WakeState; interim: string }) {
  if (state === 'idle') return null;

  return (
    <div
      aria-live="polite"
      className={cn(
        'fixed bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] left-1/2 z-[45] flex -translate-x-1/2 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-all duration-300 md:bottom-5 print:hidden',
        state === 'listening' && 'bg-black/50 text-white dark:bg-white/15',
        state === 'activated' && 'scale-105 bg-primary text-primary-foreground shadow-lg shadow-primary/40',
        state === 'paused'    && 'bg-black/30 text-white/60 dark:bg-white/8',
      )}
    >
      {state === 'listening' && <Radio className="h-3.5 w-3.5 animate-pulse" />}
      {state === 'activated' && <Mic  className="h-3.5 w-3.5" />}
      {state === 'paused'    && <MicOff className="h-3.5 w-3.5" />}

      <span className="max-w-[220px] truncate">
        {state === 'listening' && 'Di «Lavio» para activar'}
        {state === 'activated' && (interim || 'Te escucho… di tu comando')}
        {state === 'paused'    && 'Lavio en pausa'}
      </span>
    </div>
  );
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export function WakeWordProvider({ children }: { children: React.ReactNode }) {
  const { user, can }  = useAuth();
  const router         = useRouter();
  const settings       = useVoiceSettings();

  const [wakeState, setWakeState] = useState<WakeState>('idle');
  const [interim,   setInterim]   = useState('');

  const engineRef   = useRef<ReturnType<typeof createWakeWordEngine> | null>(null);
  const userRef     = useRef(user);     userRef.current = user;
  const settingsRef = useRef(settings); settingsRef.current = settings;
  const canRef      = useRef(can);      canRef.current = can;

  // ── Construye la lista de comandos filtrada por permisos y giro ──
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

  // ── Callback cuando el engine detecta un comando ──
  const onCommand = useCallback((cmd: WakeCommand) => {
    const s = settingsRef.current;
    speak(cmd.reply, speechOpts(s)).then(() => {
      router.push(cmd.path);
    });
  }, [router]);

  // ── Crear / destruir engine ──
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const u         = user;
    const enabled   = settings.wakeWordEnabled;
    const hasVoice  = can('voice:use');
    const supported = speechSupported();
    const shouldRun = !!u && enabled && hasVoice && supported && u.role !== 'SUPERADMIN';

    // Destruir engine previo siempre que las condiciones cambien
    engineRef.current?.stop();
    engineRef.current = null;

    if (!shouldRun) return;

    const engine = createWakeWordEngine({
      lang:               settings.lang,
      speakOpts:          speechOpts(settings),
      commandTimeoutSec:  8,
      commands:           buildCommands(),
      onStateChange:      setWakeState,
      onInterim:          setInterim,
      onCommand,
      onError: (msg) => {
        // Solo logueamos — no interrumpimos la UI con toasts
        console.warn('[WakeWord]', msg);
      },
    });

    engineRef.current = engine;
    engine.start();

    return () => {
      engine.stop();
      engineRef.current = null;
    };
  // Se recrea cuando cambia usuario, idioma o si se activa/desactiva el wake word
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, settings.wakeWordEnabled, settings.lang]);

  // ── API de pausa/resume expuesta al contexto ──
  const pause  = useCallback(() => { engineRef.current?.pause();  }, []);
  const resume = useCallback(() => { engineRef.current?.resume(); }, []);

  return (
    <Ctx.Provider value={{ pause, resume, state: wakeState }}>
      {children}
      <WakeBadge state={wakeState} interim={interim} />
    </Ctx.Provider>
  );
}
