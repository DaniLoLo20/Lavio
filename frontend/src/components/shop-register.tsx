'use client';
/**
 * ShopRegister — Punto de venta para el giro PAPELERIA / ABARROTES.
 *
 * Diferencias clave respecto a PosRegister:
 *  • No pide vehículo ni placa.
 *  • El nombre del cliente es opcional.
 *  • Soporta múltiples productos con cantidades.
 *  • Modo Voz adaptado: pregunta "¿qué productos?" y deja agregar varios seguidos.
 *  • Mismo sistema offline-first (IndexedDB + cola de sincronización).
 *  • Estilo glass iOS igual al resto de la app.
 */

import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CreditCard, Landmark, Mic, Minus, Plus, Search, ShoppingBasket, Trash2, X, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import { useOnline } from '@/lib/net';
import { getDb } from '@/lib/offline/db';
import { createOrderOffline, discardOp, waitForOp } from '@/lib/offline/sync';
import { useAuth } from '@/lib/auth';
import { cn, money } from '@/lib/utils';
import { Button, ErrorText, Input, Label } from '@/components/ui';
import { Glass, GlassPage } from '@/components/glass';
import { Portal } from '@/components/portal';
import { ProductArt } from '@/components/car-art';
import { TicketActions, TicketView } from '@/components/ticket';
import { ShopVoiceMode, type ShopVoiceDraft } from '@/components/shop-voice-mode';
import { DraggableFab } from '@/components/draggable-fab';

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const PAY_OPTIONS = [
  { value: 'CASH',     label: 'Efectivo',       icon: Banknote },
  { value: 'CARD',     label: 'Tarjeta',         icon: CreditCard },
  { value: 'TRANSFER', label: 'Transferencia',   icon: Landmark },
  { value: 'LATER',    label: 'Cobrar después',  icon: Clock },
];

/** Sección agrupada tipo iOS dentro del modal. */
const Group = ({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) => (
  <section>
    <div className="mb-1.5 flex items-center justify-between px-1">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      {right}
    </div>
    <div className="rounded-3xl border border-black/5 bg-white/75 p-3 shadow-sm dark:border-white/10 dark:bg-white/5">
      {children}
    </div>
  </section>
);

/** Modal de vidrio: sube desde abajo en móvil, centrado en escritorio. */
function Modal({ title, onClose, children, footer }: { title: string; onClose?: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <Portal>
      <div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/30 p-0 backdrop-blur-sm sm:items-center sm:p-4 print:hidden">
        <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/60 bg-card/90 shadow-2xl backdrop-blur-2xl sm:rounded-3xl dark:border-white/10">
          <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-black/15 sm:hidden dark:bg-white/20" />
          <div className="flex items-center justify-between border-b border-black/5 px-4 py-3">
            <h2 className="font-semibold">{title}</h2>
            {onClose && (
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Cerrar">
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
          {footer && (
            <div className="shrink-0 border-t border-black/5 bg-white/80 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl dark:border-white/10 dark:bg-slate-900/80">
              {footer}
            </div>
          )}
        </div>
      </div>
    </Portal>
  );
}

export function ShopRegister({ cashMode = false }: { cashMode?: boolean }) {
  const { user, can } = useAuth();
  const canPrice = can('orders:edit_price');
  const qc = useQueryClient();
  const cur = user?.tenant.currency;
  const taxRate = user?.tenant.taxRate ?? 0;
  const online = useOnline();

  /* ── catálogo ── */
  const servicesQ = useQuery({ queryKey: ['services', 'active'], queryFn: () => api<any[]>('/services?active=true') });
  // Solo productos/servicios que NO piden vehículo (o todos si no hay ninguno sin vehículo configurado)
  const allProducts = useMemo(() => {
    const data = (servicesQ.data ?? []).filter((s) => s.billing !== 'TIME');
    const noVeh = data.filter((s) => s.requiresVehicle === false);
    return noVeh.length > 0 ? noVeh : data;
  }, [servicesQ.data]);

  /* ── carrito ── */
  const [search, setSearch] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const [ov, setOv] = useState<Record<string, number>>({});
  const [discount, setDiscount] = useState('');

  /* ── cliente (opcional) ── */
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');

  /* ── pago ── */
  const [method, setMethod] = useState(cashMode ? 'CASH' : 'LATER');

  /* ── UI ── */
  const [open, setOpen] = useState(false);         // modal de checkout
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [done, setDone] = useState<any>(null);     // ticket tras guardar

  const shown = useMemo(
    () => allProducts.filter((s) => s.name.toLowerCase().includes(search.toLowerCase())),
    [allProducts, search],
  );

  const lines = allProducts
    .filter((s) => qty[s.id] > 0)
    .map((s) => ({ ...s, price: ov[s.id] !== undefined ? ov[s.id] : Number(s.price) }));

  const count  = lines.reduce((n, l) => n + qty[l.id], 0);
  const subtotal = r2(lines.reduce((s, l) => s + l.price * qty[l.id], 0));
  const disc   = Math.min(Math.max(Number(discount) || 0, 0), subtotal);
  const tax    = r2(((subtotal - disc) * taxRate) / 100);
  const total  = r2(subtotal - disc + tax);

  const add = (id: string, d = 1) =>
    setQty((q) => {
      const n = Math.max((q[id] || 0) + d, 0);
      const { [id]: _, ...rest } = q;
      return n ? { ...rest, [id]: n } : rest;
    });

  const reset = () => {
    setQty({});
    setOv({});
    setDiscount('');
    setClientName('');
    setClientPhone('');
    setMethod(cashMode ? 'CASH' : 'LATER');
    setSearch('');
    setOpen(false);
    setSaveError('');
  };

  /* ── persist (igual al de PosRegister) ── */
  async function persist(
    p: {
      items:    { id: string; qty: number }[];
      discount: number;
      method:   string;
      client?:  { name?: string; phone?: string };
    },
    opts: { silent?: boolean } = {},
  ) {
    const { id, code, opId } = await createOrderOffline({
      vehicle: null,   // papelería: nunca pide vehículo
      client:  { name: p.client?.name || undefined, phone: p.client?.phone || undefined },
      items: p.items.map((i) => {
        const s = allProducts.find((x) => x.id === i.id)!;
        const price = ov[s.id] !== undefined ? ov[s.id] : Number(s.price);
        return { serviceId: s.id, name: s.name, price, quantity: i.qty, priceEdited: price !== Number(s.price) };
      }),
      discount: p.discount,
      taxRate,
      payment: p.method === 'LATER' ? null : { method: p.method },
    });

    const r = await waitForOp(opId, online ? 5000 : 0);
    if (r.state === 'failed') {
      const op = await getDb().outbox.where('opId').equals(opId).first();
      if (op?.seq) await discardOp(op.seq);
      throw new Error(r.error || 'El servidor rechazó la venta');
    }

    const server = qc.getQueryData<any>(['order', id]);
    const order  = server ?? (await getDb().orders.get(id))?.data;

    if (!opts.silent) {
      setDone({ id, code, folio: server?.folio ?? null, pending: r.state !== 'synced', order });
      reset();
    }
    qc.invalidateQueries({ queryKey: ['orders'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
    qc.invalidateQueries({ queryKey: ['cash'] });
    qc.invalidateQueries({ queryKey: ['finance'] });
  }

  async function submitSale() {
    if (!lines.length) return;
    setSaving(true);
    setSaveError('');
    try {
      await persist({
        items:    lines.map((l) => ({ id: l.id, qty: qty[l.id] })),
        discount: disc,
        method,
        client:   { name: clientName.trim() || undefined, phone: clientPhone.trim() || undefined },
      });
      setOpen(false);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  /* ── Modo Voz ── */
  async function saveVoice(d: ShopVoiceDraft, o?: { silent?: boolean }) {
    await persist({
      items:    Object.entries(d.items).filter(([, q]) => q > 0).map(([id, q]) => ({ id, qty: q })),
      discount: 0,
      method:   cashMode && d.method === 'LATER' ? 'CASH' : d.method,
      client:   { name: d.name || undefined, phone: d.phone || undefined },
    }, o);
  }

  function applyVoiceDraft(d: ShopVoiceDraft) {
    setQty(d.items);
    setClientName(d.name);
    setClientPhone(d.phone);
    if (d.method !== 'LATER' || method === 'LATER') setMethod(d.method);
  }

  /* ── deep link /shop?voice=1 ── */
  useEffect(() => {
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('voice') === '1') {
      if (can('voice:use')) setVoiceOpen(true);
      history.replaceState(null, '', '/shop');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── ticket post-venta ── */
  if (done) {
    const tenant: import('@/lib/ticket').TicketTenant = {
      name: user?.tenant.name ?? '',
      currency: cur ?? 'MXN',
      phone: user?.tenant.phone,
      address: user?.tenant.address,
      taxId: user?.tenant.taxId,
      countryCode: user?.tenant.countryCode,
      logoUrl: user?.tenant.logoUrl,
    };
    const trackUrl = `${typeof location !== 'undefined' ? location.origin : ''}/track/${done.code}`;
    const ticketRef = { current: null as HTMLDivElement | null };
    return (
      <GlassPage>
        <div className="mx-auto max-w-md space-y-4">
          <div className="text-center">
            <p className="text-lg font-semibold text-emerald-600">¡Venta registrada!</p>
            {done.pending && (
              <p className="mt-1 text-xs text-amber-600">Guardada en el dispositivo · se sincroniza al conectarse</p>
            )}
          </div>
          {done.order && (
            <TicketView
              ref={(el) => { ticketRef.current = el; }}
              order={done.order}
              tenant={tenant}
              trackUrl={trackUrl}
            />
          )}
          {done.order && (
            <TicketActions
              order={done.order}
              tenant={tenant}
              trackUrl={trackUrl}
              ticketEl={() => ticketRef.current}
            />
          )}
          <Button className="w-full" onClick={() => setDone(null)}>Nueva venta</Button>
        </div>
      </GlassPage>
    );
  }

  return (
    <GlassPage>
      {/* ── Encabezado ── */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Punto de venta</h1>
          <p className="text-xs text-muted-foreground">Papelería / Abarrotes</p>
        </div>
        {count > 0 && (
          <Button onClick={() => setOpen(true)} className="gap-2">
            <ShoppingBasket className="h-4 w-4" />
            Cobrar · {count} {count === 1 ? 'producto' : 'productos'}
            <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-bold">{money(total, cur)}</span>
          </Button>
        )}
      </div>

      {/* ── Búsqueda ── */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar producto…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* ── Cuadrícula de productos ── */}
      {servicesQ.isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Cargando productos…</p>}
      {!servicesQ.isLoading && shown.length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">No hay productos activos{search ? ' con ese nombre' : ''}.</p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((s) => {
          const q = qty[s.id] || 0;
          return (
            <Glass
              key={s.id}
              className={cn(
                'flex flex-col overflow-hidden transition-shadow',
                q > 0 && 'ring-2 ring-primary shadow-lg',
              )}
            >
              {/* arte del producto */}
              <div className="flex items-center justify-center bg-gradient-to-b from-sky-50/60 to-violet-50/40 py-4 dark:from-slate-800/40 dark:to-violet-900/20">
                <ProductArt name={s.name} className="h-14 w-20" />
              </div>

              <div className="flex flex-1 flex-col gap-2 p-3">
                <div>
                  <p className="line-clamp-2 text-sm font-medium leading-tight">{s.name}</p>
                  <p className="mt-0.5 text-sm font-semibold text-primary">{money(s.price, cur)}</p>
                </div>

                {/* precio editable por orden */}
                {canPrice && q > 0 && (
                  <div>
                    <Label className="text-[10px]">Precio</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      inputMode="decimal"
                      className="h-7 text-xs"
                      value={ov[s.id] !== undefined ? ov[s.id] : Number(s.price)}
                      onChange={(e) => setOv((o) => ({ ...o, [s.id]: Number(e.target.value) }))}
                    />
                  </div>
                )}

                {/* stepper cantidad */}
                {q === 0 ? (
                  <Button size="sm" className="mt-auto w-full" onClick={() => add(s.id, 1)}>
                    <Plus className="h-4 w-4" /> Agregar
                  </Button>
                ) : (
                  <div className="mt-auto flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => add(s.id, -1)}
                      className="grid h-8 w-8 place-items-center rounded-xl bg-black/5 active:scale-90 dark:bg-white/10"
                      aria-label="Quitar uno"
                    >
                      {q === 1 ? <Trash2 className="h-4 w-4 text-destructive" /> : <Minus className="h-4 w-4" />}
                    </button>
                    <span className="min-w-[2ch] text-center text-sm font-semibold tabular-nums">{q}</span>
                    <button
                      type="button"
                      onClick={() => add(s.id, 1)}
                      className="grid h-8 w-8 place-items-center rounded-xl bg-primary/15 text-primary active:scale-90"
                      aria-label="Agregar uno"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </Glass>
          );
        })}
      </div>

      {/* ── Resumen flotante en la parte inferior si hay productos ── */}
      {count > 0 && (
        <div className="fixed inset-x-0 bottom-[env(safe-area-inset-bottom,0)] z-30 mx-auto max-w-2xl px-4 pb-4 md:bottom-4 print:hidden">
          <Glass className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="text-sm">
              <span className="font-medium">{count} {count === 1 ? 'producto' : 'productos'}</span>
              <span className="ml-2 text-muted-foreground">subtotal</span>
              <span className="ml-1 font-semibold tabular-nums">{money(subtotal, cur)}</span>
            </div>
            <Button onClick={() => setOpen(true)} className="shrink-0">
              <ShoppingBasket className="h-4 w-4" /> Cobrar {money(total, cur)}
            </Button>
          </Glass>
        </div>
      )}

      {/* ── Modal de checkout ── */}
      {open && (
        <Modal
          title="Cobrar venta"
          onClose={() => setOpen(false)}
          footer={
            <div className="space-y-2">
              <ErrorText error={saveError} />
              <Button className="w-full" onClick={submitSale} disabled={saving || !lines.length}>
                {saving ? 'Guardando…' : `Confirmar venta · ${money(total, cur)}`}
              </Button>
            </div>
          }
        >
          <div className="space-y-4 p-4">
            {/* resumen de productos */}
            <Group title="Productos">
              <div className="divide-y divide-black/5 dark:divide-white/10">
                {lines.map((l) => (
                  <div key={l.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{l.name}</p>
                      <p className="text-xs text-muted-foreground">{money(l.price, cur)} × {qty[l.id]}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold tabular-nums">{money(r2(l.price * qty[l.id]), cur)}</span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => { const { [l.id]: _, ...rest } = q; return rest; })}
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Quitar ${l.name}`}
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Group>

            {/* totales */}
            <Group title="Total">
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{money(subtotal, cur)}</span>
                </div>
                {taxRate > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">IVA ({taxRate}%)</span>
                    <span className="tabular-nums">{money(tax, cur)}</span>
                  </div>
                )}
                {disc > 0 && (
                  <div className="flex justify-between text-sm text-emerald-600">
                    <span>Descuento</span>
                    <span className="tabular-nums">−{money(disc, cur)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 text-base font-semibold">
                  <span>Total</span>
                  <span className="tabular-nums">{money(total, cur)}</span>
                </div>
              </div>
              <div className="mt-3">
                <Label>Descuento (opcional)</Label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  placeholder="0.00"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </div>
            </Group>

            {/* cliente (opcional) */}
            <Group title="Cliente (opcional)">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label>Nombre</Label>
                  <Input
                    placeholder="Nombre del cliente"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                  />
                </div>
                <div>
                  <Label>Teléfono</Label>
                  <Input
                    type="tel"
                    inputMode="tel"
                    placeholder="10 dígitos"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                  />
                </div>
              </div>
            </Group>

            {/* método de pago */}
            <Group title="Método de pago">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PAY_OPTIONS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setMethod(value)}
                    className={cn(
                      'flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-medium transition',
                      method === value
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-transparent bg-black/5 text-muted-foreground hover:bg-black/10 dark:bg-white/5 dark:hover:bg-white/10',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {label}
                  </button>
                ))}
              </div>
            </Group>
          </div>
        </Modal>
      )}

      {/* ── Modo Voz ── */}
      <ShopVoiceMode
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        products={allProducts}
        taxRate={taxRate}
        currency={cur}
        online={online}
        allowLater={!cashMode}
        defaultMethod={cashMode ? 'CASH' : 'LATER'}
        onChange={applyVoiceDraft}
        onSave={saveVoice}
      />

      {/* FAB de voz */}
      {can('voice:use') && (
        <DraggableFab
          label="Activar Modo Voz"
          onActivate={() => setVoiceOpen(true)}
          storageKey="al_fab_shop"
          defaultPos={(vw, vh, w, h) => (vw >= 768 ? { x: vw - w - 24, y: vh - h - 24 } : { x: vw - w - 16, y: vh - h - 80 })}
          className="flex h-14 items-center gap-2 rounded-full bg-primary px-4 text-primary-foreground shadow-lg shadow-primary/30"
        >
          <Mic className="h-6 w-6" />
          <span className="hidden text-sm font-semibold sm:inline">Activar Modo Voz</span>
        </DraggableFab>
      )}
    </GlassPage>
  );
}
