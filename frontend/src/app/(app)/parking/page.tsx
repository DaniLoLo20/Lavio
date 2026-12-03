'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Car, History, LogIn, LogOut, Plus, Printer, QrCode, ScanLine, Search, SquareParking } from 'lucide-react';
import { ApiError, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useOnline } from '@/lib/net';
import { printTicket } from '@/lib/ticket';
import { METHODS, cn, dateTime, money } from '@/lib/utils';
import { rateOf, stayMinutes, stayText, timeFee } from '@/lib/parking';
import { Modal } from '@/components/modal';
import { Button, Empty, ErrorText, Input } from '@/components/ui';
import { Glass, GlassPage, Mini, Section, Segmented } from '@/components/glass';
import { ParkingTicketActions, ParkingTicketView, rateText } from '@/components/parking-ticket';
import { QrScanner, codeFromScan } from '@/components/qr-scanner';
import { VoiceFab } from '@/components/voice-mode';

type Tab = 'in' | 'out' | 'inside' | 'history';
const hour = (d: string | Date) => new Date(d).toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' });
const plateClean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
const isOut = (o: any) => ['FINALIZADO', 'ENTREGADO'].includes(o.status);
const AUTOPRINT = 'al_park_autoprint';
const PAGE = 30;
const startOfDay = (daysBack = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - daysBack); return d; };
const trackUrlOf = (o: any) => `${location.origin}/track/${o.code}`;

/** Lavio Park: entradas con ticket (QR), salida escaneando el ticket o por placa, vehiculos dentro e historial. */
export default function ParkingPage() {
  const { user, can } = useAuth();
  const qc = useQueryClient();
  const online = useOnline();
  const cur = user?.tenant.currency;
  const tax = Number(user?.tenant.taxRate ?? 0);
  const [tab, setTab] = useState<Tab>('in');
  const [now, setNow] = useState(() => Date.now());
  const [ticket, setTicket] = useState<{ order: any; fresh?: boolean } | null>(null);
  const [exit, setExit] = useState<any>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const services = useQuery({ queryKey: ['services', 'active'], queryFn: () => api<any[]>('/services?active=true') });
  const allServices = useQuery({ queryKey: ['services'], queryFn: () => api<any[]>('/services'), enabled: can('services:view') });
  const rates = useMemo(() => (services.data ?? []).filter((s) => s.billing === 'TIME'), [services.data]);
  const rateFor = (o: any) => [...(allServices.data ?? []), ...(services.data ?? [])].find((s) => s.billing === 'TIME' && o.items?.some((i: any) => i.serviceId === s.id));
  const feeOf = (o: any) => {
    const r = rateFor(o);
    const base = r ? timeFee(stayMinutes(o.receivedAt, new Date(now)), rateOf(r)) : 0;
    return Math.round(base * (1 + tax / 100) * 100) / 100; // igual que el servidor: tarifa + IVA
  };

  const inside = useQuery({ queryKey: ['orders', 'parking', 'inside'], queryFn: () => api<any[]>('/orders?timed=true&status=RECIBIDO&limit=200'), refetchInterval: 30_000 });
  const today = useQuery({ queryKey: ['orders', 'parking', 'today'], queryFn: () => api<any[]>(`/orders?timed=true&status=FINALIZADO&from=${startOfDay(3).toISOString()}&limit=200`), refetchInterval: 60_000 });
  const outToday = (today.data ?? []).filter((o) => new Date(o.exitAt ?? o.finishedAt ?? o.receivedAt) >= startOfDay());
  const cashedToday = outToday.reduce((s, o) => s + (o.payments ?? []).reduce((a: number, p: any) => a + Number(p.amount), 0), 0);
  const refresh = () => qc.invalidateQueries({ queryKey: ['orders'] });

  const checkout = useMutation({ mutationFn: (id: string) => api<any>(`/orders/${id}/checkout`, { body: {} }), onSuccess: (o) => setExit(o) });
  const canExit = can('orders:collect') || can('orders:status');

  return (
    <GlassPage>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Estacionamiento</h1>
          <p className="text-sm text-muted-foreground">Entradas con ticket, salida por QR o placa</p>
        </div>
        <SquareParking className="h-10 w-10 text-primary" />
      </div>
      {!online && <p className="rounded-xl bg-sky-500/10 px-3 py-2 text-sm text-sky-800 dark:text-sky-300">Sin conexión: las entradas y salidas necesitan internet (el tiempo lo calcula el servidor).</p>}

      <div className="grid grid-cols-3 gap-2">
        <Mini label="Dentro" value={<span data-testid="inside-count">{inside.data?.length ?? 0}</span>} />
        <Mini label="Salidas hoy" value={<span data-testid="out-count">{outToday.length}</span>} />
        <Mini label="Cobrado hoy" value={money(cashedToday, cur)} />
      </div>

      <Segmented<Tab> label="Sección" value={tab} onChange={setTab} items={[
        { k: 'in', label: 'Entrada', icon: LogIn },
        { k: 'out', label: 'Salida', icon: LogOut },
        { k: 'inside', label: 'Dentro', icon: Car, badge: inside.data?.length },
        { k: 'history', label: 'Historial', icon: History },
      ]} />

      {tab === 'in' && (can('orders:create')
        ? <EntryForm rates={rates} cur={cur} online={online} loaded={services.isSuccess}
            onCreated={(o) => { setTicket({ order: o, fresh: true }); refresh(); }}
            onInside={async (plate) => { setTab('out'); const r = await api<any[]>(`/orders?timed=true&status=RECIBIDO&search=${encodeURIComponent(plate)}&limit=5`); const hit = r.find((x) => x.vehicle?.plate === plate); if (hit) checkout.mutate(hit.id); }} />
        : <Empty text="Tu rol no puede registrar entradas" />)}

      {tab === 'out' && <ExitFinder online={online} canExit={canExit} busy={checkout.isPending} error={checkout.error} onPick={(id) => checkout.mutate(id)} feeOf={feeOf} now={now} />}

      {tab === 'inside' && (
        <InsideList rows={inside.data ?? []} loading={inside.isLoading} now={now} cur={cur} feeOf={feeOf} canExit={canExit && online} busy={checkout.isPending}
          error={checkout.error} onExit={(id) => checkout.mutate(id)} onTicket={(o) => setTicket({ order: o })} />
      )}

      {tab === 'history' && <HistoryList cur={cur} now={now} feeOf={feeOf} onTicket={(o) => setTicket({ order: o })} />}

      {ticket && user && <TicketModal order={ticket.order} fresh={ticket.fresh} rate={rateFor(ticket.order)} onClose={() => setTicket(null)} />}
      {exit && <ExitModal order={exit} cur={cur} rate={rateFor(exit)} onClose={() => { setExit(null); refresh(); }} />}

      {/* Modo voz: solo para quien tenga el permiso */}
      {can('voice:use') && <VoiceFab ctx="pos" onClick={() => window.dispatchEvent(new CustomEvent('lavio:voice:parking'))} />}
    </GlassPage>
  );
}

function EntryForm({ rates, cur, online, loaded, onCreated, onInside }: { rates: any[]; cur?: string; online: boolean; loaded: boolean; onCreated: (o: any) => void; onInside: (plate: string) => void }) {
  const [plate, setPlate] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [rateId, setRateId] = useState('');
  const [dup, setDup] = useState<string | null>(null);
  const [autoPrint, setAutoPrint] = useState(false);
  useEffect(() => { setAutoPrint(localStorage.getItem(AUTOPRINT) === '1'); }, []);
  const rate = rates.find((r) => r.id === rateId) ?? rates[0];
  const p = plateClean(plate);
  const canEnter = !!rate && (p.length >= 3 || name.trim().length >= 2) && online;

  const enter = useMutation({
    mutationFn: () => api<any>('/orders', {
      body: {
        ...(p ? { vehicle: { plate: p } } : {}),
        ...(name.trim() || phone.trim() ? { client: { ...(name.trim() ? { name: name.trim() } : {}), ...(phone.replace(/\D/g, '') ? { phone: phone.replace(/\D/g, '') } : {}) } } : {}),
        items: [{ serviceId: rate.id, quantity: 1 }],
      },
    }),
    onMutate: () => setDup(null),
    onSuccess: (o) => { setPlate(''); setName(''); setPhone(''); onCreated(o); },
    onError: (e) => { if (e instanceof ApiError && e.code === 'ALREADY_INSIDE') setDup(p); },
  });

  return (
    <Section title="Registrar entrada">
      {loaded && !rates.length && <p className="mb-2 text-sm text-amber-700">No hay tarifas por tiempo. Crea un servicio con «Forma de cobro: Por tiempo» en Servicios.</p>}
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (canEnter) enter.mutate(); }}>
        <Input aria-label="Placa" placeholder="PLACA" autoCapitalize="characters" autoComplete="off" value={plate} onChange={(e) => { setPlate(plateClean(e.target.value)); setDup(null); }}
          className="h-16 text-center font-mono text-3xl font-bold tracking-widest" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Input aria-label="Nombre (opcional)" placeholder="Nombre (opcional)" value={name} onChange={(e) => setName(e.target.value)} />
          <Input aria-label="Teléfono (opcional)" type="tel" inputMode="tel" placeholder="WhatsApp (opcional)" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {rates.length > 1 && (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tarifa">
            {rates.map((r) => (
              <button key={r.id} type="button" role="radio" aria-checked={rate?.id === r.id} onClick={() => setRateId(r.id)}
                className={cn('rounded-full border px-3 py-1.5 text-sm', rate?.id === r.id ? 'border-primary bg-primary/10 font-medium text-primary' : 'bg-background/60')}>
                {r.name} · {money(r.price, cur)}/h
              </button>
            ))}
          </div>
        )}
        {rate && <p className="text-xs text-muted-foreground">{rate.name}: {rateText(rate, cur)}</p>}
        {dup ? (
          <div className="rounded-xl bg-amber-500/15 p-3 text-sm text-amber-900 dark:text-amber-200" data-testid="dup">
            <p>{(enter.error as Error)?.message}</p>
            <Button type="button" size="sm" className="mt-2" onClick={() => onInside(dup)}><LogOut className="mr-1 h-4 w-4" />Dar salida a esa placa</Button>
          </div>
        ) : <ErrorText error={enter.error} />}
        <Button className="h-14 w-full text-lg" disabled={!canEnter || enter.isPending}><LogIn className="mr-2 h-5 w-5" />Registrar entrada</Button>
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" className="h-4 w-4" checked={autoPrint} onChange={(e) => { setAutoPrint(e.target.checked); localStorage.setItem(AUTOPRINT, e.target.checked ? '1' : '0'); }} />
          Imprimir el ticket automáticamente al registrar
        </label>
      </form>
    </Section>
  );
}

/** Salida: lector de QR (cámara o lector USB que escribe como teclado) o búsqueda por placa, código o folio. */
function ExitFinder({ online, canExit, busy, error, onPick, feeOf, now }: { online: boolean; canExit: boolean; busy: boolean; error: unknown; onPick: (id: string) => void; feeOf: (o: any) => number; now: number }) {
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [scan, setScan] = useState(false);
  const [found, setFound] = useState<any[] | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); }, []);

  async function find(raw: string) {
    // la URL del QR trae el código; 6 caracteres sueltos pueden ser código o placa: la búsqueda cubre ambos
    const code = /\/track\//i.test(raw) ? codeFromScan(raw) : null;
    const q = code ?? raw.trim().toUpperCase();
    if (q.length < 2) return;
    setNote(null);
    const rows = await api<any[]>(`/orders?timed=true&status=RECIBIDO&search=${encodeURIComponent(code ?? (plateClean(q) || q))}&limit=50`).catch((e) => { setNote((e as Error).message); return []; });
    // coincidencia exacta primero (código del QR, placa completa o folio); si hay una sola se cobra directo
    const exact = rows.filter((o) => o.code === q || o.vehicle?.plate === plateClean(q) || o.folio?.toUpperCase() === q);
    const list = exact.length ? exact : rows;
    if (list.length === 1 && canExit) { setFound(null); setText(''); onPick(list[0].id); return; }
    setFound(list);
    if (!list.length) setNote(code ? `El ticket ${code} no está dentro (ya salió o no existe).` : `No hay vehículos dentro con "${q}".`);
  }

  return (
    <Section title="Dar salida">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void find(text); }}>
        <Input ref={input} aria-label="Buscar salida" placeholder="Escanea el ticket o escribe placa / código / folio" value={text} onChange={(e) => setText(e.target.value)}
          className="h-14 flex-1 text-lg" autoComplete="off" />
        <Button className="h-14 px-4" disabled={!online || busy} aria-label="Buscar"><Search className="h-5 w-5" /></Button>
      </form>
      <Button type="button" variant="outline" className="mt-2 h-12 w-full" onClick={() => setScan(true)} disabled={!online}><ScanLine className="mr-2 h-5 w-5" />Escanear QR con la cámara</Button>
      <p className="mt-2 text-xs text-muted-foreground">Con un lector de códigos USB o Bluetooth solo escanea el ticket: escribe el código aquí y busca solo.</p>
      {note && <p className="mt-3 rounded-xl bg-amber-500/15 px-3 py-2 text-sm text-amber-900 dark:text-amber-200" data-testid="exit-note">{note}</p>}
      <ErrorText error={error} />
      {found && found.length > 1 && (
        <div className="mt-3 space-y-2">
          <p className="text-sm text-muted-foreground">{found.length} coincidencias, elige una:</p>
          {found.map((o) => (
            <button key={o.id} onClick={() => onPick(o.id)} disabled={!canExit || busy} className="flex w-full items-center justify-between gap-2 rounded-2xl border bg-background/70 p-3 text-left" data-testid="match">
              <span className="min-w-0"><span className="font-mono font-bold">{o.vehicle?.plate || o.client?.name || o.folio}</span>
                <span className="block truncate text-xs text-muted-foreground">{o.folio} · entró {dateTime(o.receivedAt)} · {stayText(stayMinutes(o.receivedAt, new Date(now)))}</span></span>
              <span className="shrink-0 font-semibold">{money(feeOf(o), user?.tenant.currency)}</span>
            </button>
          ))}
        </div>
      )}
      {scan && <QrScanner onClose={() => setScan(false)} onResult={(t) => { setScan(false); setText(codeFromScan(t) ?? t); void find(t); }} />}
    </Section>
  );
}

function InsideList({ rows, loading, now, cur, feeOf, canExit, busy, error, onExit, onTicket }: { rows: any[]; loading: boolean; now: number; cur?: string; feeOf: (o: any) => number; canExit: boolean; busy: boolean; error: unknown; onExit: (id: string) => void; onTicket: (o: any) => void }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'old' | 'new'>('old');
  const [shown, setShown] = useState(PAGE);
  const list = useMemo(() => {
    const s = search.trim().toUpperCase();
    return rows
      .filter((o) => !s || o.vehicle?.plate?.includes(plateClean(s) || s) || o.client?.name?.toUpperCase().includes(s) || o.folio?.includes(s) || o.code === s)
      .sort((a, b) => (sort === 'old' ? 1 : -1) * (+new Date(a.receivedAt) - +new Date(b.receivedAt)));
  }, [rows, search, sort]);
  const estimate = list.reduce((s, o) => s + feeOf(o), 0);

  return (
    <Section title={`Dentro ahora (${list.length})`} right={<span className="text-xs text-muted-foreground">por cobrar ≈ {money(estimate, cur)}</span>}>
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar dentro" placeholder="Placa, nombre o folio" value={search} onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }} className="pl-9" />
        </div>
        <select aria-label="Orden" value={sort} onChange={(e) => setSort(e.target.value as 'old' | 'new')} className="rounded-md border bg-card px-2 text-sm">
          <option value="old">Más tiempo</option><option value="new">Recientes</option>
        </select>
      </div>
      <ErrorText error={error} />
      {list.length === 0 && <Empty text={loading ? 'Cargando…' : 'No hay vehículos dentro'} />}
      <div className="space-y-2">
        {list.slice(0, shown).map((o) => {
          const min = stayMinutes(o.receivedAt, new Date(now));
          return (
            <Glass key={o.id} className="flex items-center gap-3 p-3" data-testid="parked">
              <Car className={cn('h-8 w-8 shrink-0', min >= 720 ? 'text-amber-500' : 'text-primary')} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate">
                  {o.client?.name && <span className="truncate font-bold">{o.client.name}</span>}
                  {o.vehicle?.plate ? <span className={cn('shrink-0 font-mono font-bold', o.client?.name && 'rounded-md bg-muted px-1.5 text-sm')}>{o.vehicle.plate}</span> : !o.client?.name && <span className="font-bold">{o.folio}</span>}
                </p>
                <p className="truncate text-xs text-muted-foreground">{o.folio} · entró {min >= 1440 ? dateTime(o.receivedAt) : hour(o.receivedAt)} · <span data-testid="stay">{stayText(min)}</span></p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold tabular-nums" data-testid="fee">{money(feeOf(o), cur)}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" aria-label={`Ticket ${o.folio}`} onClick={() => onTicket(o)}><QrCode className="h-4 w-4" /></Button>
                  {canExit && <Button size="sm" disabled={busy} onClick={() => onExit(o.id)}><LogOut className="mr-1 h-4 w-4" />Salida</Button>}
                </div>
              </div>
            </Glass>
          );
        })}
      </div>
      {list.length > shown && <Button variant="outline" className="mt-3 w-full" onClick={() => setShown((n) => n + PAGE)}>Ver más ({list.length - shown})</Button>}
    </Section>
  );
}

function HistoryList({ cur, now, feeOf, onTicket }: { cur?: string; now: number; feeOf: (o: any) => number; onTicket: (o: any) => void }) {
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [days, setDays] = useState(0);
  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  const from = days < 0 ? null : startOfDay(days);
  const h = useQuery({
    queryKey: ['orders', 'parking', 'history', q, days],
    queryFn: () => api<any[]>(`/orders?timed=true&limit=200${from ? `&from=${from.toISOString()}` : ''}${q ? `&search=${encodeURIComponent(q)}` : ''}`),
  });
  const rows = h.data ?? [];
  const cashed = rows.reduce((s, o) => s + (o.payments ?? []).reduce((a: number, p: any) => a + Number(p.amount), 0), 0);
  return (
    <Section title="Historial" right={<span className="text-xs text-muted-foreground">{rows.length}{rows.length === 200 ? '+' : ''} registros · cobrado {money(cashed, cur)}</span>}>
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Buscar en historial" placeholder="Placa, nombre, folio o código" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <select aria-label="Periodo" value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-md border bg-card px-2 text-sm">
          <option value={0}>Hoy</option><option value={6}>7 días</option><option value={29}>30 días</option><option value={-1}>Todo</option>
        </select>
      </div>
      {rows.length === 0 && <Empty text={h.isLoading ? 'Cargando…' : 'Sin registros'} />}
      <div className="divide-y rounded-2xl border bg-background/60">
        {rows.map((o) => {
          const out = isOut(o);
          const end = out ? o.exitAt ?? o.finishedAt : new Date(now);
          return (
            <button key={o.id} onClick={() => onTicket(o)} className="flex w-full items-center gap-3 p-3 text-left" data-testid="hist">
              <div className="min-w-0 flex-1">
                <p className="truncate"><span className="font-mono font-bold">{o.vehicle?.plate || o.client?.name || o.folio}</span>{o.vehicle?.plate && o.client?.name && <span className="text-muted-foreground"> · {o.client.name}</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{o.folio} · {dateTime(o.receivedAt)}{out ? ` → ${hour(end)}` : ''} · {stayText(stayMinutes(o.receivedAt, end))}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-semibold tabular-nums">{money(out ? o.total : feeOf(o), cur)}</p>
                <p className={cn('text-xs', out ? 'text-emerald-600' : 'text-sky-600')}>{out ? 'Salió' : 'Dentro'}</p>
              </div>
            </button>
          );
        })}
      </div>
    </Section>
  );
}

function TicketModal({ order, fresh, rate, onClose }: { order: any; fresh?: boolean; rate?: any; onClose: () => void }) {
  const { user } = useAuth();
  const ref = useRef<HTMLDivElement>(null);
  // el listado trae datos resumidos: el ticket usa la orden completa
  const full = useQuery({ queryKey: ['order', order.id], queryFn: () => api<any>(`/orders/${order.id}`), initialData: fresh ? order : undefined });
  const o = full.data ?? order;
  const printed = useRef(false);
  useEffect(() => {
    if (fresh && !printed.current && localStorage.getItem(AUTOPRINT) === '1' && ref.current) { printed.current = true; printTicket(ref.current); }
  }, [fresh]);
  if (!user) return null;
  return (
    <Modal title={fresh ? 'Entrada registrada' : `Ticket ${o.folio}`} onClose={onClose}>
      <div className="space-y-4 p-4">
        {fresh && <Button size="lg" className="h-14 w-full rounded-2xl text-lg shadow-lg" onClick={onClose}><Plus className="h-5 w-5" />Nueva entrada</Button>}
        <div className="grid gap-4 sm:grid-cols-2">
          <ParkingTicketView ref={ref} order={o} tenant={user.tenant} trackUrl={trackUrlOf(o)} rate={rate} />
          <ParkingTicketActions order={o} tenant={user.tenant} trackUrl={trackUrlOf(o)} rate={rate} ticketEl={() => ref.current} />
        </div>
      </div>
    </Modal>
  );
}

function ExitModal({ order, cur, rate, onClose }: { order: any; cur?: string; rate?: any; onClose: () => void }) {
  const { user, can } = useAuth();
  const [method, setMethod] = useState('CASH');
  const [received, setReceived] = useState('');
  const [err, setErr] = useState<Error | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<any>(null);
  const ref = useRef<HTMLDivElement>(null);
  const paid = (order.payments ?? []).reduce((s: number, p: any) => s + Number(p.amount), 0);
  const due = Math.max(0, Math.round((Number(order.total) - paid) * 100) / 100);
  const change = method === 'CASH' && Number(received) > due ? Number(received) - due : 0;

  async function finish() {
    setBusy(true); setErr(null);
    try {
      if (due > 0) {
        if (!can('orders:collect')) throw new Error('No tienes permiso para cobrar');
        await api(`/orders/${order.id}/payments`, { body: { method } });
      }
      if (can('orders:status')) await api(`/orders/${order.id}/status`, { method: 'PATCH', body: { status: 'FINALIZADO' } });
      setDone(await api<any>(`/orders/${order.id}`));
    } catch (e) { setErr(e as Error); }
    setBusy(false);
  }

  return (
    <Modal title={`Salida ${order.folio}`} onClose={busy ? undefined : onClose}>
      <div className="space-y-4 p-4">
        {done ? (
          <>
            <p className="rounded-xl bg-emerald-500/15 px-3 py-2 text-center font-semibold text-emerald-800 dark:text-emerald-300" data-testid="exit-done">Salida registrada{due > 0 ? ` · cobrado ${money(due, cur)}` : ''}{change > 0 ? ` · cambio ${money(change, cur)}` : ''}</p>
            <Button className="h-14 w-full rounded-2xl text-lg" onClick={onClose}>Listo</Button>
            {user && (
              <details className="rounded-xl border p-3">
                <summary className="cursor-pointer text-sm font-medium"><Printer className="mr-1 inline h-4 w-4" />Comprobante (imprimir o WhatsApp)</summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <ParkingTicketView ref={ref} order={done} tenant={user.tenant} trackUrl={trackUrlOf(done)} rate={rate} />
                  <ParkingTicketActions order={done} tenant={user.tenant} trackUrl={trackUrlOf(done)} rate={rate} ticketEl={() => ref.current} />
                </div>
              </details>
            )}
          </>
        ) : (
          <>
            <div className="rounded-xl bg-muted p-3 text-sm">
              <p className="text-xl font-bold">{order.client?.name && <span className="mr-2">{order.client.name}</span>}{order.vehicle?.plate && <span className="font-mono">{order.vehicle.plate}</span>}</p>
              <div className="mt-2 grid grid-cols-2 gap-y-1">
                <span className="text-muted-foreground">Entrada</span><span className="text-right">{dateTime(order.receivedAt)}</span>
                <span className="text-muted-foreground">Salida</span><span className="text-right">{dateTime(order.exitAt)}</span>
                <span className="text-muted-foreground">Tiempo</span><span className="text-right font-medium" data-testid="exit-stay">{stayText(order.stayMinutes ?? 0)}</span>
                {rate && <><span className="text-muted-foreground">Tarifa</span><span className="text-right text-xs">{rateText(rate, cur)}</span></>}
              </div>
            </div>
            <p className="flex items-baseline justify-between text-3xl font-bold"><span>Total</span><span data-testid="exit-total">{money(due, cur)}</span></p>
            {due === 0 && <p className="text-sm text-emerald-700">Dentro de la tolerancia: sin cobro.</p>}
            {due > 0 && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {Object.entries(METHODS).map(([k, l]) => (
                    <button key={k} type="button" onClick={() => setMethod(k)} className={cn('rounded-lg border p-3 text-sm font-medium', method === k && 'border-primary bg-primary/10 text-primary')}>{l}</button>
                  ))}
                </div>
                {method === 'CASH' && (
                  <div className="flex items-center gap-2">
                    <Input type="number" min="0" step="0.01" inputMode="decimal" aria-label="Recibido" placeholder="Recibido" value={received} onChange={(e) => setReceived(e.target.value)} />
                    <span className="shrink-0 text-sm">Cambio <b>{money(change, cur)}</b></span>
                  </div>
                )}
              </>
            )}
            <ErrorText error={err} />
            <Button className="h-14 w-full text-lg" disabled={busy} onClick={finish}>{due > 0 ? `Cobrar ${money(due, cur)} y dar salida` : 'Dar salida sin cobro'}</Button>
          </>
        )}
      </div>
    </Modal>
  );
}
