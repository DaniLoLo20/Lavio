'use client';
/**
 * ShopVoiceMode — Modo Voz para el giro PAPELERÍA / ABARROTES.
 *
 * Patrón idéntico al GuidedVoiceMode de voice-mode.tsx:
 *  - runId controla qué "sesión" de escucha está viva; cualquier efecto obsoleto muere solo.
 *  - El primer autoListen siempre viene del clic del usuario (apertura del modal).
 *  - Los pasos siguientes usan el mismo runId para que el navegador los vea como continuación.
 *
 * Flujo: Productos → ¿Algo más? → Nombre → Pago → Resumen
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Mic, MicOff, Settings } from 'lucide-react';
import { cn, money } from '@/lib/utils';
import { createListener, cancelSpeech, speak, speechSupported, type ListenFail } from '@/lib/voice/speech';
import { norm, parseServices } from '@/lib/voice/parsers';
import { speechOpts, useVoiceSettings } from '@/lib/voice/settings';
import { Button } from './ui';
import { VoiceSettingsForm } from './voice-settings';
import { GlassBlobs } from './glass';
import { Portal } from './portal';

/* ─── tipos ─────────────────────────────────────────────── */

export interface ShopVoiceDraft {
  items:  Record<string, number>;
  name:   string;
  phone:  string;
  method: string;
}
export const emptyShopDraft: ShopVoiceDraft = { items: {}, name: '', phone: '', method: 'LATER' };

type Svc = { id: string; name: string; price: number | string; requiresVehicle?: boolean };

interface Props {
  open:          boolean;
  onClose:       () => void;
  products:      Svc[];
  taxRate:       number;
  currency?:     string;
  online:        boolean;
  allowLater?:   boolean;
  defaultMethod?: string;
  onChange?:     (d: ShopVoiceDraft) => void;
  onSave:        (d: ShopVoiceDraft, o?: { silent?: boolean }) => Promise<void>;
}

/* ─── constantes ─────────────────────────────────────────── */

const PAY_SPOKEN: Record<string, string> = {
  CASH:     'en efectivo',
  CARD:     'con tarjeta',
  TRANSFER: 'por transferencia',
  LATER:    'se cobra después',
};

const SKIP_WORDS  = new Set(['saltar', 'skip', 'siguiente', 'ninguno', 'ninguna', 'nada', 'no', 'omitir']);
const SAVE_RE     = /guardar|confirmar|^s[ií]$|^ok$|^listo$|^dale$/;
const CORRECT_RE  = /corregir|cambiar|modificar|editar|volver|regresar/;
const CANCEL_RE   = /cancelar|borrar|descartar/;

const FAIL: Record<ListenFail, (online: boolean) => string | null> = {
  'no-speech': () => 'No te escuché. Toca el micrófono para intentar de nuevo o escribe la respuesta.',
  denied:      () => 'El navegador bloqueó el micrófono. Permite el acceso en la barra de dirección y recarga.',
  network:     (o) => o
    ? 'El servicio de voz no respondió. Intenta de nuevo o escribe la respuesta.'
    : 'Sin internet: escribe la respuesta; la venta se guardará en el dispositivo.',
  mic:         () => 'No se detectó un micrófono.',
  aborted:     () => null,
  unsupported: () => null,
  error:       () => 'Error con el reconocimiento de voz. Escribe la respuesta.',
};

const sleep   = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const listJoin = (a: string[]) =>
  a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}`;

/* ─── pasos ──────────────────────────────────────────────── */

const STEPS = [
  { key: 'product' as const, title: 'Productos',      optional: false },
  { key: 'more'    as const, title: '¿Algo más?',     optional: true  },
  { key: 'name'    as const, title: 'Cliente',        optional: true  },
  { key: 'payment' as const, title: 'Forma de pago',  optional: false },
] as const;
type StepKey = (typeof STEPS)[number]['key'] | 'summary';

const SUMMARY_IDX = STEPS.length;   // índice del resumen (igual que en voice-mode.tsx)

function detectPayment(text: string): string | null {
  const t = norm(text);
  if (/efectivo|cash|contado|billetes|monedas/.test(t))         return 'CASH';
  if (/tarjeta|card|credito|debito|terminal/.test(t))           return 'CARD';
  if (/transferencia|transfer|deposito|spei|transf/.test(t))    return 'TRANSFER';
  if (/despues|fiado|nota|anotar|cobrar despues/.test(t))       return 'LATER';
  return null;
}

/* ─── componente ─────────────────────────────────────────── */

export function ShopVoiceMode({
  open, onClose, products, taxRate, currency, online,
  allowLater = true, defaultMethod, onChange, onSave,
}: Props) {
  const settings   = useVoiceSettings();
  const sRef       = useRef(settings); sRef.current = settings;
  const supported  = useMemo(() => speechSupported(), []);
  const listener   = useRef(createListener()).current;
  const runId      = useRef(0);                     // igual que voice-mode.tsx
  const adv        = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [idx,          setIdx]          = useState(0);           // 0..STEPS.length-1 + resumen
  const [draft,        setDraft]        = useState<ShopVoiceDraft>({ ...emptyShopDraft, method: defaultMethod ?? 'LATER' });
  const draftRef = useRef(draft); draftRef.current = draft;
  const [status,       setStatus]       = useState<'idle' | 'speaking' | 'listening'>('idle');
  const [heard,        setHeard]        = useState('');
  const [msg,          setMsg]          = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [advancing,    setAdvancing]    = useState(false);
  const [dictating,    setDictating]    = useState('');
  const [saving,       setSaving]       = useState(false);
  const [saveErr,      setSaveErr]      = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [nonce,        setNonce]        = useState(0);           // fuerza re-escucha en el mismo paso

  const voice = () => speechOpts(sRef.current);
  const cur   = !currency || currency === 'MXN' ? 'pesos' : currency;

  /* ── totales ── */
  const calcTotals = useCallback((d: ShopVoiceDraft) => {
    const lines    = products.filter((s) => (d.items[s.id] ?? 0) > 0);
    const subtotal = lines.reduce((a, l) => a + Number(l.price) * d.items[l.id], 0);
    const total    = Math.round((subtotal + (subtotal * taxRate) / 100) * 100) / 100;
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
      `Total estimado: ${whole} ${cur}${cents ? ` con ${cents} centavos` : ''}.`,
      `Pago: ${PAY_SPOKEN[d.method] ?? d.method}.`,
      d.name ? `Cliente: ${d.name}.` : '',
      lines.length
        ? '¿Guardo la venta? Di guardar, corregir o cancelar.'
        : 'Falta indicar al menos un producto.',
    ].filter(Boolean).join(' ');
  }, [calcTotals, cur]);

  /* ── helpers de navegación (mismo patrón que voice-mode.tsx) ── */
  const clearAdv = () => { if (adv.current) clearTimeout(adv.current); adv.current = null; setAdvancing(false); };
  const stopAll  = () => { runId.current++; clearAdv(); listener.stop(); cancelSpeech(); setStatus('idle'); };
  const goTo     = (n: number) => { stopAll(); setMsg(null); setHeard(''); setDictating(''); setAdvancing(false); setIdx(n); };
  const goNext   = (i: number) => goTo(i + 1 >= STEPS.length ? SUMMARY_IDX : i + 1);

  /* ── reiniciar al abrir ── */
  useEffect(() => {
    if (open) {
      setDraft({ ...emptyShopDraft, method: defaultMethod ?? 'LATER' });
      setIdx(0); setMsg(null); setHeard(''); setSaveErr('');
      setDictating(''); setShowSettings(false); setNonce(0);
    } else {
      runId.current++;
      listener.stop(); cancelSpeech();
    }
  }, [open, listener, defaultMethod]);

  /* ── notificar cambios al padre ── */
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) { firstRender.current = false; return; }
    if (open) onChange?.(draft);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  /* ── núcleo: leer pregunta + escuchar (patrón idéntico a voice-mode.tsx) ── */
  useEffect(() => {
    if (!open || showSettings || idx > SUMMARY_IDX) return;
    let alive = true;
    const my = ++runId.current;

    const prompts: Record<number, string> = {
      0: '¿Qué producto o productos llevas? Di el nombre y la cantidad.',
      1: '¿Algo más? Di sí para seguir agregando o no para continuar.',
      2: '¿Cuál es el nombre del cliente? Di saltar si no es necesario.',
      3: allowLater
        ? '¿Cómo va a pagar? Efectivo, tarjeta, transferencia o cobrar después.'
        : '¿Cómo va a pagar? Efectivo, tarjeta o transferencia.',
      [SUMMARY_IDX]: summaryText(draftRef.current),
    };

    (async () => {
      const s = sRef.current;
      if (s.speakPrompts && prompts[idx]) {
        setStatus('speaking');
        await speak(prompts[idx], voice());
      }
      if (!alive || my !== runId.current) return;
      setStatus('idle');
      if (s.pauseSec > 0) await sleep(s.pauseSec * 1000);
      if (!alive || my !== runId.current) return;
      if (!supported || !s.autoListen) return;
      listenNow(my);
    })();

    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, open, nonce, showSettings]);

  /* ── escuchar (igual que listenNow en voice-mode.tsx) ── */
  function listenNow(my: number) {
    setHeard(''); setMsg(null); setStatus('listening');
    listener.listen({
      lang: sRef.current.lang,
      maxMs: sRef.current.listenSec * 1000,
      onInterim: (t) => { if (my === runId.current) setDictating(t); },
    }).then((r) => {
      if (my !== runId.current) return;
      setDictating('');
      setStatus('idle');
      handleResult(r, my);
    });
  }

  function startListeningManual() {
    const my = ++runId.current;
    clearAdv();
    listenNow(my);
  }

  /* ── procesar respuesta ── */
  function handleResult(r: Awaited<ReturnType<typeof listener.listen>>, my: number) {
    if (!r.ok) {
      const m = FAIL[r.reason]?.(online);
      if (m) setMsg({ tone: 'error', text: m });
      return;
    }
    const text = r.text.trim();
    setHeard(text);

    // Comandos globales (igual que voice-mode.tsx)
    const t = norm(text);
    if (/^cancelar$|^salir$/.test(t)) { onClose(); return; }
    if (/^repetir$|^repite$/.test(t)) { setNonce((n) => n + 1); return; }
    if (/^atras$|^volver$|^regresar$/.test(t) && idx > 0) { goTo(idx - 1); return; }

    if (idx === SUMMARY_IDX) {
      handleSummary(text);
      return;
    }

    const step = STEPS[idx];
    switch (step.key) {

      case 'product': {
        const { items: parsed } = parseServices(text, products);
        if (parsed.length === 0) {
          setMsg({ tone: 'error', text: 'No reconocí el producto. Di el nombre exacto o escríbelo abajo.' });
          return;
        }
        const newItems = { ...draftRef.current.items };
        for (const p of parsed) newItems[p.id] = (newItems[p.id] ?? 0) + p.qty;
        setDraft((d) => ({ ...d, items: newItems }));
        setMsg({ tone: 'info', text: `✓ ${parsed.map((p) => `${p.qty}× ${products.find((x) => x.id === p.id)?.name ?? ''}`).join(', ')}` });
        schedule(my);
        break;
      }

      case 'more': {
        const yes = /^s[ií]$|^otro$|^otra$|^mas$|^más$|^también$|^tambien$|^agregar/.test(t);
        const no  = /^no$|^nada$|^listo$|^ya$|^terminar$|^eso$/.test(t) || SKIP_WORDS.has(t);
        if (yes) { goTo(0); return; }
        if (no || !yes) {
          if (Object.keys(draftRef.current.items).length === 0) {
            setMsg({ tone: 'error', text: 'Debes agregar al menos un producto.' });
            return;
          }
          goNext(idx);
        }
        break;
      }

      case 'name': {
        if (!SKIP_WORDS.has(t)) setDraft((d) => ({ ...d, name: text }));
        schedule(my);
        break;
      }

      case 'payment': {
        const pay = detectPayment(text);
        if (!pay || (!allowLater && pay === 'LATER')) {
          setMsg({ tone: 'error', text: 'No entendí. Di: "efectivo", "tarjeta" o "transferencia".' });
          return;
        }
        setDraft((d) => ({ ...d, method: pay }));
        schedule(my);
        break;
      }
    }
  }

  /* ── avance automático con delay configurable ── */
  function schedule(my: number) {
    clearAdv();
    const ms = sRef.current.advanceSec * 1000;
    if (ms <= 0) { goNext(idx); return; }
    setAdvancing(true);
    adv.current = setTimeout(() => { if (my === runId.current) goNext(idx); }, ms);
  }

  /* ── resumen ── */
  function handleSummary(text: string) {
    const t = norm(text);
    if (SAVE_RE.test(t))    { doSave(); return; }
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

  /* ── entrada manual ── */
  function handleManual(text: string) {
    if (!text.trim()) return;
    setHeard(text);
    // la respuesta manual no tiene runId fresco del usuario, así que procesamos directo sin escucha
    handleResult({ ok: true, text }, runId.current);
  }

  /* ── render ── */
  const { lines, total } = useMemo(() => calcTotals(draft), [draft, calcTotals]);

  if (!open) return null;

  const isSummary = idx === SUMMARY_IDX;
  const stepInfo = isSummary
    ? { title: 'Resumen', prompt: '¿Guardamos la venta?', example: 'Di "guardar", "corregir" o "cancelar"' }
    : {
        product: { title: 'Productos',     prompt: '¿Qué vas a llevar?',               example: 'Di el nombre y la cantidad, ej. "dos cuadernos y una pluma"' },
        more:    { title: '¿Algo más?',    prompt: '¿Deseas agregar otro producto?',    example: 'Di "sí" para seguir, "no" para continuar' },
        name:    { title: 'Cliente',       prompt: '¿Nombre del cliente?',             example: 'Di el nombre o "saltar"' },
        payment: { title: 'Forma de pago', prompt: '¿Cómo paga?',                     example: allowLater ? '"efectivo", "tarjeta", "transferencia" o "cobrar después"' : '"efectivo", "tarjeta" o "transferencia"' },
      }[STEPS[idx].key];

  const PROGRESS_STEPS = ['product', 'name', 'payment', 'summary'] as const;
  const progIdx = isSummary ? 3 : Math.min(idx, 2);  // more → mismo nivel que product

  return (
    <Portal>
      <div className="fixed inset-0 z-[70] overflow-hidden print:hidden">
        <GlassBlobs />
        <div className="relative flex h-full flex-col">

          {/* ── barra superior ── */}
          <div className="flex items-center justify-between border-b border-white/30 bg-white/60 px-4 py-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/60">
            <button onClick={onClose} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ChevronLeft className="h-4 w-4" /> Cerrar
            </button>
            <span className="font-semibold">Modo Voz · Punto de venta</span>
            <button onClick={() => { stopAll(); setShowSettings((s) => !s); }} aria-label="Ajustes de voz" className="rounded-full p-1.5 hover:bg-black/10 dark:hover:bg-white/10">
              <Settings className="h-4 w-4" />
            </button>
          </div>

          {/* ── ajustes desplegables ── */}
          {showSettings && (
            <div className="absolute inset-x-0 top-14 z-10 mx-auto max-w-lg overflow-y-auto rounded-b-2xl border border-t-0 bg-white/90 p-4 shadow-xl backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/90">
              <VoiceSettingsForm />
              <Button className="mt-3 w-full" variant="outline" size="sm" onClick={() => setShowSettings(false)}>Cerrar ajustes</Button>
            </div>
          )}

          {/* ── indicador de progreso ── */}
          <div className="flex justify-center gap-1.5 py-3">
            {PROGRESS_STEPS.map((_, i) => (
              <div key={i} className={cn('h-1.5 rounded-full transition-all', i <= progIdx ? 'w-6 bg-primary' : 'w-3 bg-black/15 dark:bg-white/20')} />
            ))}
          </div>

          {/* ── cuerpo central ── */}
          <div className="flex flex-1 flex-col items-center justify-center gap-5 overflow-y-auto px-6 py-4">

            {/* paso actual */}
            <div className="w-full max-w-sm space-y-1 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{stepInfo?.title}</p>
              <p className="text-2xl font-bold leading-snug">{stepInfo?.prompt}</p>
              <p className="text-sm text-muted-foreground">{stepInfo?.example}</p>
            </div>

            {/* carrito actual */}
            {lines.length > 0 && (
              <div className="w-full max-w-sm rounded-2xl border border-white/60 bg-white/50 p-3 backdrop-blur dark:border-white/10 dark:bg-white/5">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Carrito</p>
                <div className="space-y-0.5">
                  {lines.map((l) => (
                    <div key={l.id} className="flex justify-between text-sm">
                      <span>{draft.items[l.id]}× {l.name}</span>
                      <span className="tabular-nums text-muted-foreground">{money(Number(l.price) * draft.items[l.id], currency)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between border-t border-black/10 pt-2 font-semibold dark:border-white/10">
                  <span>Total</span>
                  <span className="tabular-nums">{money(total, currency)}</span>
                </div>
              </div>
            )}

            {/* lo que se escucha en tiempo real */}
            {(heard || dictating) && (
              <div className="w-full max-w-sm rounded-2xl bg-primary/10 px-4 py-2 text-center text-sm font-medium text-primary">
                {dictating || heard}
              </div>
            )}

            {/* avance automático */}
            {advancing && (
              <p className="text-xs text-muted-foreground animate-pulse">Avanzando…</p>
            )}

            {/* mensaje info / error */}
            {msg && (
              <div className={cn('w-full max-w-sm rounded-2xl px-4 py-2 text-center text-sm', msg.tone === 'error' ? 'bg-destructive/10 text-destructive' : 'bg-sky-500/10 text-sky-700 dark:text-sky-300')}>
                {msg.text}
              </div>
            )}

            {/* entrada manual */}
            <ManualInput
              placeholder={
                isSummary           ? '"guardar", "corregir" o "cancelar"…'
                : STEPS[idx]?.key === 'product'  ? 'Escribe el nombre del producto…'
                : STEPS[idx]?.key === 'more'     ? '"sí" o "no"'
                : STEPS[idx]?.key === 'name'     ? 'Nombre del cliente (o "saltar")…'
                                                 : '"efectivo", "tarjeta", "transferencia"…'
              }
              onSubmit={handleManual}
            />

            {saveErr && <p className="max-w-sm text-center text-sm text-destructive">{saveErr}</p>}
          </div>

          {/* ── botón de micrófono o botones del resumen ── */}
          <div className="flex flex-col items-center gap-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3">
            {isSummary ? (
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="outline" onClick={() => goTo(0)}>Corregir</Button>
                <Button onClick={doSave} disabled={saving}>
                  {saving ? 'Guardando…' : `Guardar · ${money(total, currency)}`}
                </Button>
                <Button variant="ghost" onClick={onClose}>Cancelar</Button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!supported}
                onClick={() => {
                  if (status === 'listening') { listener.stop(); setStatus('idle'); }
                  else startListeningManual();
                }}
                className={cn(
                  'grid h-20 w-20 place-items-center rounded-full shadow-xl transition-transform active:scale-95 disabled:opacity-40',
                  status === 'listening' ? 'animate-pulse bg-red-500 text-white'
                  : status === 'speaking' ? 'bg-primary/20 text-primary'
                  : 'bg-primary text-primary-foreground',
                )}
                aria-label={status === 'listening' ? 'Detener' : 'Escuchar'}
              >
                {status === 'listening' ? <MicOff className="h-9 w-9" /> : <Mic className="h-9 w-9" />}
              </button>
            )}

            {!isSummary && (
              <div className="flex gap-4 text-xs text-muted-foreground">
                <button onClick={() => setNonce((n) => n + 1)} className="hover:text-foreground">Repetir pregunta</button>
                <span>·</span>
                {idx > 0 && <><button onClick={() => goTo(idx - 1)} className="hover:text-foreground">Atrás</button><span>·</span></>}
                <button onClick={onClose} className="hover:text-foreground">Salir</button>
              </div>
            )}
          </div>

        </div>
      </div>
    </Portal>
  );
}

/* ── campo de texto de respaldo ── */
function ManualInput({ placeholder, onSubmit }: { placeholder: string; onSubmit: (t: string) => void }) {
  const [val, setVal] = useState('');
  return (
    <form
      className="flex w-full max-w-sm gap-2"
      onSubmit={(e) => { e.preventDefault(); if (val.trim()) { onSubmit(val.trim()); setVal(''); } }}
    >
      <input
        className="flex-1 rounded-2xl border border-black/10 bg-white/80 px-4 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary dark:border-white/10 dark:bg-white/10"
        placeholder={placeholder}
        value={val}
        onChange={(e) => setVal(e.target.value)}
      />
      <button
        type="submit"
        disabled={!val.trim()}
        className="rounded-2xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
      >
        OK
      </button>
    </form>
  );
}
