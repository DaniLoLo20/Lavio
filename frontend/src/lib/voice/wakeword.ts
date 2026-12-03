/**
 * Motor de palabra de activación "Lavio" — tipo Alexa / Hey Google.
 *
 * Máquina de estados:
 *
 *   IDLE ──(start)──► LISTENING_WAKE
 *   LISTENING_WAKE ──(detecta "lavio")──► ACTIVATED   ──(comando detectado)──► IDLE (y vuelve a LISTENING_WAKE)
 *   LISTENING_WAKE ──(no hay micrófono / no soportado)──► IDLE
 *   Cualquier estado ──(stop)──► IDLE
 *
 * Solo usa Web Speech API. Sin servicios externos.
 * Diseñado para coexistir con el sistema de órdenes por voz ya existente:
 *  - Se pausa automáticamente mientras el Modo Voz guiado está abierto (el llamador llama a pause/resume).
 *  - Nunca abre dos SpeechRecognition en paralelo.
 */

import { getSR, speak, type SpeakOpts } from './speech';
import { norm } from './parsers';

/* ─── Tipos públicos ──────────────────────────────────────── */

export type WakeState = 'idle' | 'listening' | 'activated' | 'paused';

export interface WakeCommand {
  /** Palabras clave que activan el comando (en español normalizado, sin tildes) */
  keywords: string[];
  /** Ruta a la que navegar */
  path: string;
  /** Texto que se lee antes de navegar ('' = silencio) */
  reply: string;
  /** Solo visible para estos giros (vacío = todos) */
  giros?: string[];
  /** Permiso necesario (vacío = ninguno) */
  perm?: string;
}

export interface WakeWordEngineOptions {
  lang: string;
  speakOpts: SpeakOpts;
  /** Segundos que espera el comando tras activarse (default 8) */
  commandTimeoutSec?: number;
  /** Cb cuando cambia el estado */
  onStateChange: (s: WakeState) => void;
  /** Cb cuando llega texto interim (para mostrarlo en el badge) */
  onInterim: (t: string) => void;
  /** Cb cuando se detecta un comando; devuelve true si el navegador ha navegado */
  onCommand: (cmd: WakeCommand) => void;
  /** Cb de error (mensaje de usuario) */
  onError: (msg: string) => void;
  /** Lista de comandos disponibles para este usuario */
  commands: WakeCommand[];
}

/* ─── Tabla de comandos base ─────────────────────────────── */
// Se exporta para que el provider la enriquezca con comandos dinámicos (buscar orden, buscar vehículo…)

export const BASE_COMMANDS: WakeCommand[] = [
  // Operación
  { keywords: ['nueva orden', 'nueva venta', 'crear orden', 'nueva compra'],           path: '/pos',                   reply: 'Abriendo nueva orden.',          giros: ['AUTOLAVADO', 'TALLER'] },
  { keywords: ['nueva venta', 'nueva orden', 'punto de venta', 'vender'],               path: '/shop',                  reply: 'Abriendo punto de venta.',       giros: ['PAPELERIA'] },
  { keywords: ['estacionamiento', 'parking', 'entradas', 'entrada'],                    path: '/parking',               reply: 'Abriendo estacionamiento.',      giros: ['ESTACIONAMIENTO'] },
  { keywords: ['ordenes', 'órdenes', 'ver ordenes', 'lista de ordenes', 'mis ordenes'], path: '/orders',                reply: 'Abriendo órdenes.',              perm: 'orders:view' },
  { keywords: ['lavadores', 'trabajo', 'mis ordenes', 'mis órdenes'],                   path: '/washer',                reply: 'Abriendo vista de trabajo.',     perm: 'washer:view' },
  // Caja y finanzas
  { keywords: ['caja', 'consultar caja', 'abrir caja', 'turno'],                        path: '/cash',                  reply: 'Abriendo caja.',                 perm: 'cash:view' },
  { keywords: ['finanzas', 'reportes', 'estado de cuenta'],                             path: '/finance',               reply: 'Abriendo finanzas.',             perm: 'finance:view' },
  // Catálogo
  { keywords: ['servicios', 'precios', 'catalogo', 'catálogo'],                        path: '/services',              reply: 'Abriendo servicios.',            perm: 'services:view' },
  { keywords: ['clientes', 'buscar cliente'],                                            path: '/clients',               reply: 'Abriendo clientes.',             perm: 'clients:view' },
  // Inventario
  { keywords: ['inventario', 'productos', 'existencias'],                               path: '/inventory/products',    reply: 'Abriendo inventario.',           perm: 'inventory:view' },
  { keywords: ['compras', 'abrir compras', 'registrar compra'],                         path: '/purchases',             reply: 'Abriendo compras.',              perm: 'purchases:view' },
  { keywords: ['proveedores'],                                                           path: '/suppliers',             reply: 'Abriendo proveedores.',          perm: 'suppliers:view' },
  // Dashboard
  { keywords: ['dashboard', 'inicio', 'resumen', 'inicio'],                             path: '/dashboard',             reply: 'Abriendo dashboard.',            perm: 'dashboard:view' },
  // Usuarios
  { keywords: ['usuarios', 'empleados'],                                                 path: '/users',                 reply: 'Abriendo usuarios.',             perm: 'users:view' },
  // Configuración
  { keywords: ['configuracion', 'ajustes', 'configuración'],                            path: '/settings',              reply: 'Abriendo configuración.',        perm: 'settings:view' },
];

/* Tokens que indican la palabra de activación */
const WAKE_TOKENS = new Set(['lavio', 'labio', 'lavío', 'labío', 'radio', 'rubio']); // variaciones de reconocimiento frecuentes

/** Detecta si el texto contiene la palabra de activación. */
export function detectWakeWord(text: string): boolean {
  const t = norm(text);
  // coincidencia exacta o como primera/única palabra
  if (WAKE_TOKENS.has(t)) return true;
  const words = t.split(/\s+/);
  return words.some((w) => WAKE_TOKENS.has(w));
}

/** Detecta qué comando se dijo. Devuelve el primero que coincide o null. */
export function matchCommand(text: string, commands: WakeCommand[]): WakeCommand | null {
  const t = norm(text);
  for (const cmd of commands) {
    if (cmd.keywords.some((kw) => {
      const k = norm(kw);
      return t === k || t.startsWith(k) || t.includes(k);
    })) return cmd;
  }
  return null;
}

/* ─── Motor ──────────────────────────────────────────────── */

export function createWakeWordEngine(opts: WakeWordEngineOptions) {
  const SR = getSR();
  let state: WakeState = 'idle';
  let rec: any = null;
  let commandTimer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let pausedByUser = false;

  function setState(s: WakeState) {
    state = s;
    opts.onStateChange(s);
  }

  function stopRec() {
    if (commandTimer) { clearTimeout(commandTimer); commandTimer = null; }
    try { rec?.abort(); } catch { /* ok */ }
    rec = null;
  }

  /* ── ciclo de escucha de wake word ── */
  function listenForWake() {
    if (!running || pausedByUser || !SR) return;
    setState('listening');
    rec = new SR();
    rec.lang = opts.lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 3;

    rec.onresult = (e: any) => {
      let final = '', interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        // revisamos todas las alternativas para mayor tolerancia al wake word
        const best = Array.from({ length: r.length }, (_, j) => r[j]?.transcript ?? '').join(' ');
        if (r.isFinal) final += best; else interim += best;
      }
      const heard = (final || interim).trim();
      if (heard) opts.onInterim(heard);
      if (final && detectWakeWord(final)) {
        stopRec();
        activateCommandMode();
      }
    };

    rec.onerror = (e: any) => {
      const c = e?.error;
      if (c === 'not-allowed' || c === 'service-not-allowed') {
        opts.onError('El navegador bloqueó el micrófono. Permite el acceso para usar la palabra de activación.');
        stop();
        return;
      }
      if (c === 'aborted' || !running || pausedByUser) return;
      // cualquier otro error: reintentar tras 1 s
      setTimeout(() => { if (running && !pausedByUser) listenForWake(); }, 1000);
    };

    rec.onend = () => {
      if (!running || pausedByUser) return;
      // cuando termina sin detectar wake word: reiniciar el ciclo
      if (state === 'listening') setTimeout(() => { if (running && !pausedByUser) listenForWake(); }, 300);
    };

    try { rec.start(); } catch { setTimeout(() => { if (running && !pausedByUser) listenForWake(); }, 2000); }
  }

  /* ── activación: responde y escucha el comando ── */
  async function activateCommandMode() {
    setState('activated');
    opts.onInterim('');
    await speak('Te escucho', opts.speakOpts);
    if (!running || pausedByUser) return;
    listenForCommand();
  }

   function listenForCommand() {
    if (!running || pausedByUser || !SR) return;

    rec = new SR();
    rec.lang = opts.lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 2;

    // timeout: si no dice nada en N segundos, vuelve a escuchar el wake word
    const timeoutSec = opts.commandTimeoutSec ?? 8;
    commandTimer = setTimeout(async () => {
      stopRec();
      if (!running || pausedByUser) return;
      await speak('No escuché ningún comando.', opts.speakOpts);
      if (running && !pausedByUser) listenForWake();
    }, timeoutSec * 1000);

    rec.onresult = (e: any) => {
      let final = '', interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const best = Array.from({ length: r.length }, (_, j) => r[j]?.transcript ?? '').join(' ');
        if (r.isFinal) final += best; else interim += best;
      }
      if (interim) opts.onInterim(interim);
      if (!final) return;
      stopRec();
      opts.onInterim('');
      const cmd = matchCommand(final, opts.commands);
      if (cmd) {
        opts.onCommand(cmd);
        // vuelve a escuchar el wake word tras un breve delay (el reply lo dice el provider vía router)
        setTimeout(() => { if (running && !pausedByUser) { setState('listening'); listenForWake(); } }, 1500);
      } else {
        // no entendió: informa y vuelve
        speak(`No reconocí el comando "${final}". Intenta de nuevo.`, opts.speakOpts).then(() => {
          if (running && !pausedByUser) listenForWake();
        });
      }
    };

    rec.onerror = (e: any) => {
      if (e?.error === 'aborted' || !running || pausedByUser) return;
      clearTimeout(commandTimer!); commandTimer = null;
      setTimeout(() => { if (running && !pausedByUser) listenForWake(); }, 500);
    };

    rec.onend = () => {
      // si no llegó resultado final, el timeout ya lo maneja
    };

    try { rec.start(); } catch {
      clearTimeout(commandTimer!); commandTimer = null;
      setTimeout(() => { if (running && !pausedByUser) listenForWake(); }, 2000);
    }
  }

  /* ─── API pública ─────────────────────────────────────── */

  function start() {
    if (!SR || running) return;
    running = true;
    pausedByUser = false;
    listenForWake();
  }

  function stop() {
    running = false;
    stopRec();
    setState('idle');
  }

  /** Pausa temporal mientras el modo voz guiado está activo (no cierra el engine). */
  function pause() {
    if (!running) return;
    pausedByUser = true;
    stopRec();
    setState('paused');
  }

  /** Reanuda después de una pausa. */
  function resume() {
    if (!running || !pausedByUser) return;
    pausedByUser = false;
    listenForWake();
  }

  function getState() { return state; }

  return { start, stop, pause, resume, getState };
}
