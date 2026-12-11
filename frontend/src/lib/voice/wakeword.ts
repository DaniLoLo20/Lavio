/**
 * Motor de palabra de activación "Lavio" — tipo Alexa / Hey Google.
 *
 * Cambios respecto a la versión anterior:
 *
 *  1. MODO CONTINUO: usa continuous=true para escuchar sin gaps entre sesiones.
 *     El reconocedor nunca se cierra mientras el motor esté corriendo; solo se reinicia
 *     cuando el navegador lo cierra inesperadamente.
 *
 *  2. DETECCIÓN EN INTERIM + FINAL: "Lavio" se detecta en cuanto aparece en cualquier
 *     fragmento (interim o final), no solo al final. Esto elimina el caso donde el
 *     reconocedor cierra antes de emitir el texto como "final".
 *
 *  3. TOKENS AMPLIADOS: se añaden variaciones de pronunciación real que el reconocedor
 *     devuelve ("flavio", "clavio", "claudio" a veces) y se quita "radio"/"rubio"
 *     (eran falsos positivos frecuentes).
 *
 *  4. DEBOUNCE: una vez detectado el wake word se ignoran duplicados por 2 s para
 *     evitar doble activación.
 *
 *  5. RECONEXIÓN ROBUSTA: si el reconocedor cierra inesperadamente (error de red,
 *     interrupción del sistema) se reinicia con backoff exponencial hasta 8 s.
 */

import { getSR, speak, type SpeakOpts } from './speech';
import { norm } from './parsers';

// ─── Tipos públicos ───────────────────────────────────────────────────────────

export type WakeState = 'idle' | 'listening' | 'activated' | 'paused';

export interface WakeCommand {
  keywords: string[];
  path:     string;
  reply:    string;
  giros?:   string[];
  perm?:    string;
}

export interface WakeWordEngineOptions {
  lang:               string;
  speakOpts:          SpeakOpts;
  commandTimeoutSec?: number;
  onStateChange:      (s: WakeState) => void;
  onInterim:          (t: string) => void;
  onCommand:          (cmd: WakeCommand) => void;
  onError:            (msg: string) => void;
  commands:           WakeCommand[];
}

// ─── Tabla de comandos ────────────────────────────────────────────────────────

export const BASE_COMMANDS: WakeCommand[] = [
  { keywords: ['nueva orden', 'crear orden', 'nueva venta', 'nueva compra'],           path: '/pos',                reply: 'Abriendo nueva orden.',       giros: ['AUTOLAVADO', 'TALLER'] },
  { keywords: ['nueva venta', 'nueva orden', 'punto de venta', 'vender'],              path: '/shop',               reply: 'Abriendo punto de venta.',    giros: ['PAPELERIA'] },
  { keywords: ['estacionamiento', 'parking', 'entradas', 'entrada'],                   path: '/parking',            reply: 'Abriendo estacionamiento.',   giros: ['ESTACIONAMIENTO'] },
  { keywords: ['ordenes', 'órdenes', 'ver ordenes', 'lista de ordenes'],               path: '/orders',             reply: 'Abriendo órdenes.',           perm: 'orders:view' },
  { keywords: ['lavadores', 'trabajo', 'mis ordenes'],                                 path: '/washer',             reply: 'Abriendo vista de trabajo.',  perm: 'washer:view' },
  { keywords: ['caja', 'abrir caja', 'turno'],                                         path: '/cash',               reply: 'Abriendo caja.',              perm: 'cash:view' },
  { keywords: ['finanzas', 'reportes', 'estado de cuenta'],                            path: '/finance',            reply: 'Abriendo finanzas.',          perm: 'finance:view' },
  { keywords: ['servicios', 'precios', 'catalogo'],                                    path: '/services',           reply: 'Abriendo servicios.',         perm: 'services:view' },
  { keywords: ['clientes', 'buscar cliente'],                                          path: '/clients',            reply: 'Abriendo clientes.',          perm: 'clients:view' },
  { keywords: ['inventario', 'productos', 'existencias'],                              path: '/inventory/products', reply: 'Abriendo inventario.',        perm: 'inventory:view' },
  { keywords: ['compras', 'registrar compra'],                                         path: '/purchases',          reply: 'Abriendo compras.',           perm: 'purchases:view' },
  { keywords: ['proveedores'],                                                          path: '/suppliers',          reply: 'Abriendo proveedores.',       perm: 'suppliers:view' },
  { keywords: ['dashboard', 'inicio', 'resumen'],                                      path: '/dashboard',          reply: 'Abriendo dashboard.',         perm: 'dashboard:view' },
  { keywords: ['usuarios', 'empleados'],                                                path: '/users',              reply: 'Abriendo usuarios.',          perm: 'users:view' },
  { keywords: ['configuracion', 'ajustes'],                                             path: '/settings',           reply: 'Abriendo configuración.',     perm: 'settings:view' },
];

// ─── Detección del wake word ──────────────────────────────────────────────────

/**
 * Variaciones que el reconocedor español (Chrome/Edge) devuelve para "Lavio":
 *  - "lavio"  → transcripción correcta
 *  - "labio"  → muy frecuente (b/v se confunden)
 *  - "flavio" → con ruido delante
 *  - "clavio" → con consonante inicial equivocada
 *  - "lavío"  → con tilde
 *  - "labío"  → idem
 *
 * Se excluyen "radio", "rubio", "claudio" que eran falsos positivos frecuentes.
 */
const WAKE_TOKENS = new Set([
  'lavio', 'labio', 'flavio', 'clavio',
  'lavío', 'labío', 'lavo',
]);

/** true si el texto normalizado contiene la palabra de activación */
export function detectWakeWord(text: string): boolean {
  if (!text) return false;
  const t = norm(text);
  if (WAKE_TOKENS.has(t)) return true;
  // Busca como palabra entera (no "octavio", "fabio" accidentalmente)
  const words = t.split(/\s+/);
  // Primera o segunda palabra — el wake word suele estar al inicio
  const candidates = words.slice(0, 3);
  return candidates.some((w) => WAKE_TOKENS.has(w));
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

// ─── Motor principal ──────────────────────────────────────────────────────────

export function createWakeWordEngine(opts: WakeWordEngineOptions) {
  const SR = getSR();

  let state:        WakeState = 'idle';
  let rec:          any       = null;
  let running:      boolean   = false;
  let paused:       boolean   = false;
  let inCommand:    boolean   = false;      // true mientras espera el comando tras activarse
  let commandTimer: ReturnType<typeof setTimeout> | null = null;
  let restartTimer: ReturnType<typeof setTimeout> | null = null;
  let wakeDebounce: number    = 0;          // timestamp del último wake word detectado
  let retryDelay:   number    = 500;        // backoff para reconexión

  function setState(s: WakeState) {
    state = s;
    opts.onStateChange(s);
  }

  function clearTimers() {
    if (commandTimer) { clearTimeout(commandTimer); commandTimer = null; }
    if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; }
  }

  function abortRec() {
    try { rec?.abort(); } catch { /* ok */ }
    rec = null;
  }

  // ── Escucha continua (un solo reconocedor para todo) ──────────────────────

  function startContinuousListen() {
    if (!running || paused || !SR || rec) return;

    setState('listening');
    rec = new SR();
    rec.lang              = opts.lang;
    rec.interimResults    = true;
    rec.continuous        = true;   // ← clave: sin gaps entre sesiones
    rec.maxAlternatives   = 3;

    let accumFinal = '';            // texto final acumulado en esta sesión
    let lastInterim = '';

    rec.onresult = (e: any) => {
      if (!running || paused) return;

      let newFinal = '';
      let newInterim = '';

      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        // Junta todas las alternativas para maximizar chance de detectar "Lavio"
        const allAlts = Array.from(
          { length: result.length },
          (_, j) => result[j]?.transcript ?? '',
        ).join(' ');

        if (result.isFinal) newFinal += allAlts + ' ';
        else newInterim = allAlts;
      }

      if (newFinal) accumFinal = (accumFinal + ' ' + newFinal).trim();
      lastInterim = newInterim;

      const toCheck = (accumFinal + ' ' + lastInterim).trim();

      // ── Fase 1: buscar wake word ──────────────────────────────────────────
      if (!inCommand) {
        opts.onInterim(toCheck);
        if (detectWakeWord(toCheck)) {
          const now = Date.now();
          if (now - wakeDebounce < 2000) return; // debounce 2 s
          wakeDebounce = now;
          inCommand = true;
          accumFinal = '';
          lastInterim = '';
          opts.onInterim('');
          handleActivation();
        }
        return;
      }

      // ── Fase 2: ya activado, esperar el comando ───────────────────────────
      opts.onInterim(toCheck);

      // Si hay texto final, intenta matchear comando
      if (newFinal.trim()) {
        const cmd = matchCommand(accumFinal + ' ' + lastInterim, opts.commands);
        if (cmd) {
          clearTimers();
          inCommand = false;
          accumFinal = '';
          opts.onInterim('');
          setState('listening');
          opts.onCommand(cmd);
        }
      }
    };

    rec.onerror = (e: any) => {
      const c = e?.error;
      if (c === 'not-allowed' || c === 'service-not-allowed') {
        opts.onError('El navegador bloqueó el micrófono. Permite el acceso para usar "Lavio".');
        stop();
        return;
      }
      if (c === 'aborted' || !running || paused) return;
      // Backoff exponencial: 500ms → 1s → 2s → 4s → 8s
      scheduleRestart();
    };

    rec.onend = () => {
      rec = null;
      if (!running || paused) return;
      // El reconocedor continuo solo debe cerrar si hay error o si lo abortamos
      // En uso normal esto no debería pasar, pero si pasa reiniciamos
      scheduleRestart();
    };

    try {
      rec.start();
      retryDelay = 500; // reset backoff al arrancar bien
    } catch {
      rec = null;
      scheduleRestart();
    }
  }

  function scheduleRestart() {
    if (!running || paused || restartTimer) return;
    restartTimer = setTimeout(() => {
      restartTimer = null;
      retryDelay = Math.min(retryDelay * 2, 8000);
      if (running && !paused) startContinuousListen();
    }, retryDelay);
  }

  // ── Activación ────────────────────────────────────────────────────────────

  async function handleActivation() {
    setState('activated');

    // Pausa el reconocedor durante el speak para no captarse a sí mismo
    abortRec();
    await speak('Te escucho', opts.speakOpts);

    if (!running || paused) return;

    // Reinicia el reconocedor continuo (ahora en fase de comando)
    inCommand = true;
    startContinuousListen();

    // Timeout: si no dice nada en N segundos, vuelve a wake word
    const timeoutSec = opts.commandTimeoutSec ?? 8;
    commandTimer = setTimeout(async () => {
      commandTimer = null;
      if (!running || paused) return;
      inCommand = false;
      abortRec();
      await speak('No escuché ningún comando.', opts.speakOpts);
      if (running && !paused) startContinuousListen();
    }, timeoutSec * 1000);
  }

  // ── API pública ───────────────────────────────────────────────────────────

  function start() {
    if (!SR || running) return;
    running = true;
    paused  = false;
    retryDelay = 500;
    startContinuousListen();
  }

  function stop() {
    running = false;
    paused  = false;
    inCommand = false;
    clearTimers();
    abortRec();
    setState('idle');
  }

  /** Pausa temporal (p. ej. mientras el Modo Voz guiado está abierto). */
  function pause() {
    if (!running || paused) return;
    paused = true;
    inCommand = false;
    clearTimers();
    abortRec();
    setState('paused');
  }

  /** Reanuda después de una pausa. */
  function resume() {
    if (!running || !paused) return;
    paused = false;
    retryDelay = 500;
    startContinuousListen();
  }

  function getState() { return state; }

  return { start, stop, pause, resume, getState };
}
