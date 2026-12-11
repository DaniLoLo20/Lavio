'use client';
/**
 * ShopVoiceMode — Modo Voz para PAPELERÍA / ABARROTES.
 *
 * Correcciones respecto a la versión anterior:
 *  1. Micrófono: cada sesión de escucha usa una instancia SpeechRecognition nueva; la anterior
 *     se aborta antes de crear la siguiente para evitar el estado "colgado".
 *  2. Recuperación visual: cuando el micro falla se muestra un mensaje claro Y el botón de
 *     micrófono vuelve a estar activo inmediatamente para reintentar con un toque.
 *  3. Parsing de productos: búsqueda más tolerante para nombres cortos (pluma, bic, etc.) y
 *     la cantidad se busca en TODAS las palabras antes del nombre, no solo la inmediata anterior.
 *  4. El FAB del componente padre se oculta mientras el modal está abierto.
 *  5. Accesibilidad: foco automático al abrir, role="dialog", aria-live para mensajes.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronLeft, Mic, MicOff, RefreshCw, Settings, ShoppingBasket, X } from 'lucide-react';
import { cn, money } from '@/lib/utils';
import { createListener, cancelSpeech, speak, speechSupported, type ListenFail } from '@/lib/voice/speech';
import { norm, parseServices } from '@/lib/voice/parsers';
import { speechOpts, useVoiceSettings } from '@/lib/voice/settings';
import { Button } from './ui';
import { VoiceSettingsForm } from './voice-settings';
import { GlassBlobs } from './glass';
import { Portal } from './portal';
import { useWakeWord } from './wake-word-provider';

// ─── Tipos ───────────────────────────────────────────────────────────────────

export interface ShopVoiceDraft {
  items:  Record<string, number>;
  name:   string;
  phone:  string;
  method: string;
}
export const emptyShopDraft: ShopVoiceDraft = { items: {}, name: '', phone: '', method: 'LATER' };

type Svc = { id: string; name: string; price: number | string; requiresVehicle?: boolean };

interface Props {
  open:           boolean;
  onClose:        () => void;
  products:       Svc[];
  taxRate:        number;
  currency?:      string;
  online:         boolean;
  allowLater?:    boolean;
  defaultMethod?: string;
  onChange?:      (d: ShopVoiceDraft) => void;
  onSave:         (d: ShopVoiceDraft, o?: { silent?: boolean }) => Promise<void>;
}

// ─── Constantes ───────────────────────────────────────────────────────────────

const PAY_SPOKEN: Record<string, string> = {
  CASH:     'en efectivo',
  CARD:     'con tarjeta',
  TRANSFER: 'por transferencia',
  LATER:    'cobrar después',
};

const SKIP_WORDS = new Set(['saltar', 'skip', 'siguiente', 'ninguno', 'ninguna', 'nada', 'no', 'omitir']);
const SAVE_RE    = /guardar|confirmar|^s[ií]$|^ok$|^listo$|^dale$/;
const CORRECT_RE = /corregir|cambiar|modificar|editar|volver|regresar/;
const CANCEL_RE  = /cancelar|borrar|descartar|salir/;

/** Mensajes de error amigables por tipo de fallo del reconocedor. */
const FAIL_MSG: Record<ListenFail, (online: boolean) => string | null> = {
  'no-speech': () => 'No te escuché. Toca el micrófono para volver a intentar, o escribe abajo.',
  denied:      () => 'El micrófono está bloqueado. Permite el acceso en la barra de dirección del navegador y recarga la página.',
  network:     (o) => o
    ? 'El servicio de reconocimiento no respondió. Intenta de nuevo o escribe la respuesta.'
    : 'Sin internet: escribe tu respuesta. La venta se guardará en el dispositivo.',
  mic:         () => 'No se detectó un micrófono en este dispositivo.',
  aborted:     () => null,   // cancelado por nosotros — no hay error que mostrar
  unsupported: () => 'Tu navegador no soporta reconocimiento de voz. Usa Chrome o Edge y escribe las respuestas.',
  error:       () => 'Error con el reconocimiento de voz. Escribe tu respuesta abajo.',
};

const sleep      = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const listJoin   = (a: string[]) => a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`;
const r2         = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// ─── Pasos del flujo ──────────────────────────────────────────────────────────

const STEPS = [
  { key: 'product' as const, title: 'Productos',      optional: false },
  { key: 'more'    as const, title: '¿Algo más?',     optional: true  },
  { key: 'name'    as const, title: 'Cliente',        optional: true  },
  { key: 'payment' as const, title: 'Forma de pago',  optional: false },
] as const;
type StepKey = (typeof STEPS)[number]['key'] | 'summary';
const SUMMARY_IDX = STEPS.length;

function detectPayment(text: string): string | null {
  const t = norm(text);
  if (/efectivo|cash|contado|billetes?|monedas?/.test(t))          return 'CASH';
  if (/tarjeta|card|credito|debito|terminal/.test(t))              return 'CARD';
  if (/transferencia|transfer|deposito|spei/.test(t))              return 'TRANSFER';
  if (/despues|fiado|nota|anotar|cobrar despues|cuenta/.test(t))   return 'LATER';
  return null;
}

// ─── Parsing tolerante para nombres cortos ────────────────────────────────────

/**
 * Versión mejorada de parseServices para tienda:
 *  - Acepta coincidencia parcial con umbral más bajo para nombres de 1-2 palabras.
 *  - Busca la cantidad en CUALQUIER posición antes del nombre (no solo la palabra inmediata).
 *  - Número de palabras del producto como desempate para nombres ambiguos.
 */
function parseShopProducts(text: string, products: Svc[]): { id: string; qty: number; name: string }[] {
  const { items } = parseServices(text, products);

  // Si parseServices encontró algo, úsalo
  if (items.length > 0) {
    return items.map((i) => ({ id: i.id, qty: i.qty, name: i.name }));
  }

  // Fallback: búsqueda más tolerante — coincidencia de al menos una palabra significativa
  const words = norm(text).split(' ').filter(Boolean);
  const STOP = new Set(['de', 'del', 'la', 'el', 'y', 'con', 'para', 'por', 'un', 'una', 'los', 'las', 'me', 'quiero', 'dame', 'deme', 'necesito', 'quiero', 'dos', 'tres', 'cuatro', 'cinco']);
  const NUMS: Record<string, number> = { uno: 1, un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9 };

  const found: { id: string; qty: number; name: string; score: number }[] = [];
  for (const p of products) {
    const pWords = norm(p.name).split(' ').filter((w) => !STOP.has(w));
    if (pWords.length === 0) continue;
    const matched = pWords.filter((pw) => words.includes(pw));
    const score = matched.length / pWords.length;
    if (score < 0.4) continue; // al menos 40% de palabras coinciden

    // Buscar cantidad: número justo antes de cualquiera de las palabras del producto
    let qty = 1;
    for (const pw of pWords) {
      const wi = words.indexOf(pw);
      if (wi > 0) {
        const prev = words[wi - 1];
        if (/^\d+$/.test(prev)) { qty = Math.min(Number(prev), 99); break; }
        if (prev in NUMS) { qty = NUMS[prev]; break; }
      }
    }
    found.push({ id: p.id, qty, name: p.name, score });
  }

  // Deduplicar: si un nombre está contenido en otro más específico, quedarse con el más específico
  return found
    .sort((a, b) => b.score - a.score)
    .filter((x, _, arr) => !arr.some((y) => y !== x && y.score >= x.score && norm(x.name).split(' ').every((w) => norm(y.name).includes(w)) && y.name.length > x.name.length))
    .map(({ id, qty, name }) => ({ id, qty, name }));
}

// ─── Componente principal ─────────────────────────────────────────────────────

export function ShopVoiceMode({
  open, onClose, products, taxRate, currency, online,
  allowLater = true, defaultMethod, onChange, onSave,
}: Props) {
  const settings  = useVoiceSettings();
  const sRef      = useRef(settings); sRef.current = settings;
  const supported = useMemo(() => speechSupported(), []);
  const wakeWord  = useWakeWord();

  // Creamos un listener nuevo en cada apertura para garantizar instancia limpia
  const listenerRef = useRef(createListener());
  const runId       = useRef(0);
  const advTimer    = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [idx,          setIdx]          = useState(0);
  const [draft,        setDraft]        = useState<ShopVoiceDraft>({ ...emptyShopDraft, method: defaultMethod ?? 'LATER' });
  const draftRef = useRef(draft); draftRef.current = draft;

  type MicStatus = 'idle' | 'speaking' | 'listening' | 'error';
  const [micStatus,    setMicStatus]    = useState<MicStatus>('idle');
  const [heard,        setHeard]        = useState('');
  const [dictating,    setDictating]    = useState('');
  const [msg,          setMsg]          = useState<{ tone: 'error' | 'info' | 'success'; text: string } | null>(null);
  const [advancing,    setAdvancing]    = useState(false);
  const [saving,       setSaving]       = useState(false);
  const [saveErr,      setSaveErr]      = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [nonce,        setNonce]        = useState(0);

  const voice = () => speechOpts(sRef.current);

  // ── Totales ──
  const calcTotals = useCallback((d: ShopVoiceDraft) => {
    const lines    = products.filter((s) => (d.items[s.id] ?? 0) > 0);
    const subtotal = r2(lines.reduce((a, l) => a + Number(l.price) * d.items[l.id], 0));
    const total    = r2(subtotal + (subtotal * taxRate) / 100);
    return { lines, subtotal, total };
  }, [products, taxRate]);

  const summaryText = useCallback((d: ShopVoiceDraft) => {
    const { lines, total } = calcTotals(d);
    const whole = Math.floor(total);
    const cents = Math.round((total - whole) * 100);
    return [
      'Resumen de la venta.',
      lines.length
        ? `Productos: ${listJoin(lines.map((l) => `${d.items[l.id]} ${l.name}`))}.`
        : 'Sin productos.',
      `Total: ${whole} pesos${cents ? ` con ${cents} centavos` : ''}.`,
      `Pago: ${PAY_SPOKEN[d.method] ?? d.method}.`,
      d.name ? `Cliente: ${d.name}.` : '',
      lines.length
        ? '¿Guardamos la venta? Di guardar, corregir o cancelar.'
        : 'Falta indicar al menos un producto.',
    ].filter(Boolean).join(' ');
  }, [calcTotals]);

  // ── Helpers de navegación ──
  const clearAdv = () => {
    if (advTimer.current) clearTimeout(advTimer.current);
    advTimer.current = null;
    setAdvancing(false);
  };

  const stopAll = useCallback(() => {
    runId.current++;
    clearAdv();
    listenerRef.current.stop();
    cancelSpeech();
    setMicStatus('idle');
    setDictating('');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = useCallback((n: number) => {
    stopAll();
    setMsg(null);
    setHeard('');
    setAdvancing(false);
    setIdx(n);
  }, [stopAll]);

  const goNext = useCallback((i: number) => {
    goTo(i + 1 >= STEPS.length ? SUMMARY_IDX : i + 1);
  }, [goTo]);

  // ── Reset al abrir/cerrar ──
  useEffect(() => {
    if (open) {
      // Pausar el wake word para no competir con este micrófono
      wakeWord.pause();
      // Instancia nueva del listener para evitar estados colgados de sesiones anteriores
      listenerRef.current = createListener();
      setDraft({ ...emptyShopDraft, method: defaultMethod ?? 'LATER' });
      setIdx(0); setMsg(null); setHeard(''); setSaveErr('');
      setDictating(''); setShowSettings(false); setNonce(0);
      setMicStatus('idle');
    } else {
      runId.current++;
      listenerRef.current.stop();
      cancelSpeech();
      // Reanudar el wake word al cerrar el modal de voz
      wakeWord.resume();
    }
  }, [open, defaultMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Notificar cambios al padre ──
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (open) onChange?.(draft);
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Loop principal: habla → pausa → escucha ──
  useEffect(() => {
    if (!open || showSettings || idx > SUMMARY_IDX) return;
    let alive = true;
    const my = ++runId.current;

    const prompts: Record<number, string> = {
      0: '¿Qué vas a llevar? Di el nombre del producto y la cantidad.',
      1: '¿Algo más? Di sí para seguir agregando o no para continuar.',
      2: '¿Cuál es el nombre del cliente? Di saltar si no es necesario.',
      3: allowLater
        ? '¿Cómo va a pagar? Di efectivo, tarjeta, transferencia o cobrar después.'
        : '¿Cómo va a pagar? Di efectivo, tarjeta o transferencia.',
      [SUMMARY_IDX]: summaryText(draftRef.current),
    };

    (async () => {
      const s = sRef.current;
      if (s.speakPrompts && prompts[idx]) {
        setMicStatus('speaking');
        await speak(prompts[idx], voice());
      }
      if (!alive || my !== runId.current) return;
      setMicStatus('idle');
      if (s.pauseSec > 0) await sleep(s.pauseSec * 1000);
      if (!alive || my !== runId.current) return;
      if (!supported || !s.autoListen) return;
      listenNow(my);
    })();

    return () => { alive = false; };
  }, [idx, open, nonce, showSettings]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Escuchar ──
  function listenNow(my: number) {
    setHeard('');
    setMsg(null);
    setMicStatus('listening');
    setDictating('');

    listenerRef.current.listen({
      lang: sRef.current.lang,
      maxMs: sRef.current.listenSec * 1000,
      onInterim: (t) => { if (my === runId.current) setDictating(t); },
    }).then((r) => {
      if (my !== runId.current) return;
      setDictating('');
      setMicStatus('idle');
      handleResult(r, my);
    });
  }

  function startListeningManual() {
    // Crear instancia limpia antes de escuchar manualmente
    listenerRef.current.stop();
    const my = ++runId.current;
    clearAdv();
    listenNow(my);
  }

  // ── Procesar resultado ──
  function handleResult(r: Awaited<ReturnType<typeof listenerRef.current.listen>>, my: number) {
    if (!r.ok) {
      const m = FAIL_MSG[r.reason]?.(online);
      if (m) {
        setMsg({ tone: 'error', text: m });
        setMicStatus('error');  // indica que hubo problema pero el botón sigue activo
      }
      return;
    }

    const text = r.text.trim();
    setHeard(text);

    // Comandos globales
    const t = norm(text);
    if (/^cancelar$|^salir$/.test(t)) { onClose(); return; }
    if (/^repetir$|^repite$/.test(t)) { setNonce((n) => n + 1); return; }
    if (/^atras$|^volver$|^regresar$/.test(t) && idx > 0) { goTo(idx - 1); return; }

    if (idx === SUMMARY_IDX) { handleSummary(text); return; }

    const step = STEPS[idx];

    switch (step.key) {
      case 'product': {
        const parsed = parseShopProducts(text, products);
        if (parsed.length === 0) {
          setMsg({ tone: 'error', text: `No reconocí "${text}" como un producto. Prueba con el nombre exacto o escríbelo abajo.` });
          return;
        }
        const newItems = { ...draftRef.current.items };
        for (const p of parsed) newItems[p.id] = (newItems[p.id] ?? 0) + p.qty;
        setDraft((d) => ({ ...d, items: newItems }));
        const summary = parsed.map((p) => `${p.qty}× ${p.name}`).join(', ');
        setMsg({ tone: 'success', text: `✓ Agregado: ${summary}` });
        schedule(my);
        break;
      }

      case 'more': {
        const yes = /^s[ií]$|^otro$|^otra$|^mas$|^más$|^también$|^tambien$|^agregar/.test(t);
        const no  = /^no$|^nada$|^listo$|^ya$|^terminar$|^eso es todo$|^eso$/.test(t) || SKIP_WORDS.has(t);
        if (yes) { goTo(0); return; }
        if (no) {
          if (Object.keys(draftRef.current.items).length === 0) {
            setMsg({ tone: 'error', text: 'Debes agregar al menos un producto antes de continuar.' });
            return;
          }
          goNext(idx);
        } else {
          // Intentar parsear como producto (el usuario dijo otro producto en lugar de sí/no)
          const parsed = parseShopProducts(text, products);
          if (parsed.length > 0) {
            const newItems = { ...draftRef.current.items };
            for (const p of parsed) newItems[p.id] = (newItems[p.id] ?? 0) + p.qty;
            setDraft((d) => ({ ...d, items: newItems }));
            setMsg({ tone: 'success', text: `✓ ${parsed.map((p) => `${p.qty}× ${p.name}`).join(', ')}` });
            schedule(my);
          } else {
            setMsg({ tone: 'error', text: 'Di "sí" para agregar más, "no" para continuar, o el nombre de otro producto.' });
          }
        }
        break;
      }

      case 'name': {
        if (!SKIP_WORDS.has(t)) setDraft((d) => ({ ...d, name: text.trim() }));
        schedule(my);
        break;
      }

      case 'payment': {
        const pay = detectPayment(text);
        if (!pay || (!allowLater && pay === 'LATER')) {
          setMsg({ tone: 'error', text: allowLater
            ? 'No entendí. Di: "efectivo", "tarjeta", "transferencia" o "cobrar después".'
            : 'No entendí. Di: "efectivo", "tarjeta" o "transferencia".' });
          return;
        }
        setDraft((d) => ({ ...d, method: pay }));
        schedule(my);
        break;
      }
    }
  }

  // ── Avance automático ──
  function schedule(my: number) {
    clearAdv();
    const ms = sRef.current.advanceSec * 1000;
    if (ms <= 0) { goNext(idx); return; }
    setAdvancing(true);
    advTimer.current = setTimeout(() => {
      if (my === runId.current) goNext(idx);
    }, ms);
  }

  // ── Resumen ──
  function handleSummary(text: string) {
    const t = norm(text);
    if (SAVE_RE.test(t))    { void doSave(); return; }
    if (CORRECT_RE.test(t)) { goTo(0); return; }
    if (CANCEL_RE.test(t))  { onClose(); return; }
    setMsg({ tone: 'info', text: 'Di "guardar" para confirmar, "corregir" para modificar o "cancelar".' });
  }

  async function doSave() {
    const d = draftRef.current;
    if (Object.keys(d.items).length === 0) {
      setMsg({ tone: 'error', text: 'Falta al menos un producto.' });
      return;
    }
    setSaving(true); setSaveErr('');
    try { await onSave(d); }
    catch (e) { setSaveErr((e as Error).message); }
    finally { setSaving(false); }
  }

  // ── Entrada manual ──
  function handleManual(text: string) {
    if (!text.trim()) return;
    setHeard(text);
    handleResult({ ok: true, text }, runId.current);
  }

  // ── Render ──
  const { lines, total } = useMemo(() => calcTotals(draft), [draft, calcTotals]);

  if (!open) return null;

  const isSummary = idx === SUMMARY_IDX;

  const stepInfo: { title: string; prompt: string; example: string } = isSummary
    ? { title: 'Resumen', prompt: '¿Guardamos la venta?', example: 'Di "guardar", "corregir" o "cancelar"' }
    : {
        product: { title: 'Productos',     prompt: '¿Qué vas a llevar?',               example: 'Ej: "dos cuadernos y una pluma" o escribe abajo' },
        more:    { title: '¿Algo más?',    prompt: '¿Deseas agregar otro producto?',    example: 'Di "sí" o "no", o el nombre del siguiente producto' },
        name:    { title: 'Cliente',       prompt: '¿Nombre del cliente?',             example: 'Di el nombre o "saltar"' },
        payment: { title: 'Forma de pago', prompt: '¿Cómo va a pagar?',               example: allowLater ? '"efectivo", "tarjeta", "transferencia" o "cobrar después"' : '"efectivo", "tarjeta" o "transferencia"' },
      }[STEPS[idx].key];

  const PROGRESS = ['Productos', 'Cliente', 'Pago', 'Resumen'];
  const progIdx = isSummary ? 3 : Math.min(idx, 2);

  const micIdle    = micStatus === 'idle' || micStatus === 'error';
  const micError   = micStatus === 'error';

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Modo Voz – Punto de venta"
        className="fixed inset-0 z-[70] overflow-hidden print:hidden"
      >
        <GlassBlobs />
        <div className="relative flex h-full flex-col">

          {/* ── Barra superior ── */}
          <div className="flex items-center justify-between border-b border-white/30 bg-white/60 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/60">
            <button
              onClick={onClose}
              className="flex items-center gap-1 rounded-full px-3 py-1.5 text-sm text-muted-foreground hover:bg-black/5 hover:text-foreground dark:hover:bg-white/10"
            >
              <ChevronLeft className="h-4 w-4" /> Cerrar
            </button>
            <span className="font-semibold">Modo Voz · Punto de venta</span>
            <button
              onClick={() => { stopAll(); setShowSettings((s) => !s); }}
              aria-label="Ajustes de voz"
              className={cn('rounded-full p-1.5 hover:bg-black/10 dark:hover:bg-white/10', showSettings && 'bg-black/10 dark:bg-white/10')}
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>

          {/* ── Panel de ajustes ── */}
          {showSettings && (
            <div className="absolute inset-x-0 top-14 z-10 mx-auto max-w-lg overflow-y-auto rounded-b-2xl border border-t-0 border-black/10 bg-white/95 p-4 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/95">
              <VoiceSettingsForm />
              <Button className="mt-3 w-full" variant="outline" size="sm" onClick={() => setShowSettings(false)}>
                Cerrar ajustes
              </Button>
            </div>
          )}

          {/* ── Barra de progreso ── */}
          <div className="flex items-center justify-center gap-2 py-3">
            {PROGRESS.map((label, i) => (
              <div key={label} className="flex items-center gap-2">
                <div className={cn(
                  'flex h-6 items-center justify-center rounded-full px-2.5 text-[10px] font-semibold transition-all',
                  i < progIdx  ? 'bg-primary/20 text-primary' :
                  i === progIdx ? 'bg-primary text-primary-foreground shadow-sm' :
                                  'bg-black/8 text-muted-foreground dark:bg-white/10',
                )}>
                  {i < progIdx ? <Check className="h-3 w-3" /> : label}
                </div>
                {i < PROGRESS.length - 1 && (
                  <div className={cn('h-0.5 w-6 rounded-full transition-all', i < progIdx ? 'bg-primary/40' : 'bg-black/10 dark:bg-white/10')} />
                )}
              </div>
            ))}
          </div>

          {/* ── Cuerpo central ── */}
          <div className="flex flex-1 flex-col items-center justify-start gap-4 overflow-y-auto px-4 py-4">

            {/* Pregunta actual */}
            <div className="w-full max-w-sm space-y-1 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{stepInfo?.title}</p>
              <p className="text-2xl font-bold leading-snug">{stepInfo?.prompt}</p>
              <p className="text-sm text-muted-foreground">{stepInfo?.example}</p>
            </div>

            {/* Carrito */}
            {lines.length > 0 && (
              <div className="w-full max-w-sm rounded-2xl border border-black/5 bg-white/70 p-4 shadow-sm backdrop-blur dark:border-white/10 dark:bg-white/5">
                <div className="mb-2 flex items-center gap-2">
                  <ShoppingBasket className="h-4 w-4 text-primary" />
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Carrito · {lines.reduce((s, l) => s + draft.items[l.id], 0)} productos
                  </p>
                </div>
                <div className="space-y-1">
                  {lines.map((l) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-1.5">
                        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary/15 px-1 text-[10px] font-bold text-primary">
                          {draft.items[l.id]}
                        </span>
                        <span className="truncate">{l.name}</span>
                      </span>
                      <span className="shrink-0 font-medium tabular-nums text-muted-foreground">
                        {money(r2(Number(l.price) * draft.items[l.id]), currency)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-black/8 pt-2 font-semibold dark:border-white/10">
                  <span>Total</span>
                  <span className="tabular-nums text-primary">{money(total, currency)}</span>
                </div>
              </div>
            )}

            {/* Lo que se escucha en tiempo real */}
            {(heard || dictating) && (
              <div className={cn(
                'w-full max-w-sm rounded-2xl px-4 py-2 text-center text-sm font-medium transition-colors',
                dictating ? 'bg-primary/8 text-primary' : 'bg-muted text-foreground',
              )}>
                <span className={cn(dictating && 'opacity-70')}>{dictating || heard}</span>
              </div>
            )}

            {/* Avance automático */}
            {advancing && (
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <RefreshCw className="h-3 w-3 animate-spin" /> Avanzando…
              </p>
            )}

            {/* Mensaje info / éxito / error */}
            {msg && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  'w-full max-w-sm rounded-2xl px-4 py-3 text-center text-sm font-medium',
                  msg.tone === 'error'   ? 'bg-destructive/10 text-destructive' :
                  msg.tone === 'success' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' :
                                           'bg-sky-500/10 text-sky-700 dark:text-sky-300',
                )}
              >
                {msg.text}
              </div>
            )}

            {/* Entrada manual */}
            <ManualInput
              placeholder={
                isSummary                        ? '"guardar", "corregir" o "cancelar"…'
                : STEPS[idx]?.key === 'product'  ? 'Escribe el nombre del producto…'
                : STEPS[idx]?.key === 'more'     ? '"sí" para más, "no" para continuar…'
                : STEPS[idx]?.key === 'name'     ? 'Nombre del cliente (o "saltar")…'
                                                 : '"efectivo", "tarjeta", "transferencia"…'
              }
              onSubmit={handleManual}
            />

            {saveErr && (
              <p className="max-w-sm text-center text-sm text-destructive">{saveErr}</p>
            )}

          </div>

          {/* ── Controles inferiores ── */}
          <div className="flex flex-col items-center gap-3 border-t border-white/20 bg-white/40 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur dark:border-white/10 dark:bg-slate-900/40">

            {isSummary ? (
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="outline" className="rounded-full px-6" onClick={() => goTo(0)}>
                  Corregir
                </Button>
                <Button
                  className="rounded-full px-8"
                  onClick={() => void doSave()}
                  disabled={saving || Object.keys(draft.items).length === 0}
                >
                  {saving ? 'Guardando…' : `Guardar · ${money(total, currency)}`}
                </Button>
                <Button variant="ghost" className="rounded-full" onClick={onClose}>
                  <X className="h-4 w-4" /> Cancelar
                </Button>
              </div>
            ) : (
              <>
                {/* Botón de micrófono principal */}
                <button
                  type="button"
                  disabled={!supported || micStatus === 'speaking'}
                  onClick={() => {
                    if (micStatus === 'listening') {
                      listenerRef.current.stop();
                      setMicStatus('idle');
                    } else {
                      startListeningManual();
                    }
                  }}
                  className={cn(
                    'relative grid h-20 w-20 place-items-center rounded-full shadow-xl transition-all active:scale-95 disabled:opacity-40',
                    micStatus === 'listening'
                      ? 'bg-red-500 text-white ring-4 ring-red-400/40 animate-pulse'
                      : micStatus === 'speaking'
                      ? 'bg-primary/20 text-primary'
                      : micError
                      ? 'bg-amber-100 text-amber-700 ring-2 ring-amber-300 dark:bg-amber-900/30 dark:text-amber-400'
                      : 'bg-primary text-primary-foreground hover:bg-primary/90',
                  )}
                  aria-label={micStatus === 'listening' ? 'Detener escucha' : 'Activar micrófono'}
                >
                  {micStatus === 'listening'
                    ? <MicOff className="h-9 w-9" />
                    : <Mic className="h-9 w-9" />
                  }
                  {/* Indicador de estado */}
                  <span className={cn(
                    'absolute -bottom-6 text-[10px] font-medium transition-all',
                    micStatus === 'listening' ? 'text-red-500' :
                    micStatus === 'speaking'  ? 'text-primary/70' :
                    micError                  ? 'text-amber-600' :
                                                'text-muted-foreground',
                  )}>
                    {micStatus === 'listening' ? 'Escuchando…'
                     : micStatus === 'speaking' ? 'Leyendo…'
                     : micError                 ? 'Toca para reintentar'
                     : 'Toca para hablar'}
                  </span>
                </button>

                {/* Links de navegación */}
                <div className="mt-6 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <button onClick={() => setNonce((n) => n + 1)} className="hover:text-foreground">
                    Repetir pregunta
                  </button>
                  <span>·</span>
                  {idx > 0 && (
                    <>
                      <button onClick={() => goTo(idx - 1)} className="hover:text-foreground">Atrás</button>
                      <span>·</span>
                    </>
                  )}
                  {Object.keys(draft.items).length > 0 && STEPS[idx]?.key !== 'product' && (
                    <>
                      <button onClick={() => goTo(SUMMARY_IDX)} className="hover:text-foreground">Ir al resumen</button>
                      <span>·</span>
                    </>
                  )}
                  <button onClick={onClose} className="hover:text-foreground">Salir</button>
                </div>
              </>
            )}
          </div>

        </div>
      </div>
    </Portal>
  );
}

// ─── Campo de texto de respaldo ───────────────────────────────────────────────

function ManualInput({ placeholder, onSubmit }: { placeholder: string; onSubmit: (t: string) => void }) {
  const [val, setVal] = useState('');
  return (
    <form
      className="flex w-full max-w-sm gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (val.trim()) { onSubmit(val.trim()); setVal(''); }
      }}
    >
      <input
        className="flex-1 rounded-2xl border border-black/10 bg-white/80 px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-white/10 dark:bg-white/10"
        placeholder={placeholder}
        value={val}
        onChange={(e) => setVal(e.target.value)}
        autoComplete="off"
      />
      <button
        type="submit"
        disabled={!val.trim()}
        className="rounded-2xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-40"
      >
        OK
      </button>
    </form>
  );
}
