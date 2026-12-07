'use client';
import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import {
  Ban,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  MessageSquare,
  Monitor,
  Pause,
  Play,
  Plus,
  Power,
  RotateCcw,
  Settings2,
  Square,
  Timer,
  Trash2,
  Unlock,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api, tokenStore } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { cn, money } from '@/lib/utils';
import { Badge, Button, Empty, ErrorText, Input, Label, Select, Textarea } from '@/components/ui';
import { Glass, GlassPage, Mini, Segmented } from '@/components/glass';
import { Modal } from '@/components/modal';
import { DownloadButton } from '@/components/download-button';

type ResourceStatus = 'AVAILABLE' | 'OCCUPIED' | 'PAUSED' | 'FINISHED' | 'OUT_OF_SERVICE';

const STATUS_UI: Record<ResourceStatus, { label: string; cls: string }> = {
  AVAILABLE: { label: 'Disponible', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  OCCUPIED: { label: 'Ocupado', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' },
  PAUSED: { label: 'Pausado', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  FINISHED: { label: 'Finalizado', cls: 'bg-violet-500/15 text-violet-700 dark:text-violet-300' },
  OUT_OF_SERVICE: { label: 'Fuera de servicio', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
};

const fmtClock = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

function wsUrl() {
  if (typeof window === 'undefined') return '';
  if (process.env.NEXT_PUBLIC_WS_URL) return process.env.NEXT_PUBLIC_WS_URL;
  const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
  // En localhost o LAN conecta al puerto 3001 del backend; en VPS con proxy HTTPS usa mismo origen
  if (window.location.port === '3000') return `${proto}//${window.location.hostname}:3001`;
  return window.location.origin;
}

export default function TimePage() {
  const { user, can } = useAuth();
  const qc = useQueryClient();
  const cur = user?.tenant.currency ?? 'MXN';
  const [now, setNow] = useState(() => Date.now());
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterCat, setFilterCat] = useState<string>('ALL');
  const [alertMsg, setAlertMsg] = useState<string | null>(null);

  // Modales
  const [startTarget, setStartTarget] = useState<any>(null);
  const [extendTarget, setExtendTarget] = useState<any>(null);
  const [finishTarget, setFinishTarget] = useState<any>(null);
  const [pairTarget, setPairTarget] = useState<any>(null);
  const [manageOpen, setManageOpen] = useState(false);

  const resourcesQ = useQuery({
    queryKey: ['time', 'resources'],
    queryFn: () => api<any[]>('/time/resources'),
    refetchInterval: 15_000,
  });
  const categoriesQ = useQuery({
    queryKey: ['time', 'categories'],
    queryFn: () => api<any[]>('/time/categories'),
  });

  // Reloj local cada segundo para cronómetros fluidos
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Conexión Socket.io en tiempo real
  useEffect(() => {
    const token = tokenStore.get();
    const base = wsUrl();
    if (!token || !base) return;
    const socket = io(`${base}/time`, { auth: { token }, transports: ['websocket', 'polling'] });
    const refresh = () => qc.invalidateQueries({ queryKey: ['time', 'resources'] });
    socket.on('tenant:resources_updated', refresh);
    socket.on('resource:warning', () => {
      setAlertMsg('Un recurso está por agotar su tiempo.');
      refresh();
    });
    socket.on('resource:expired', () => {
      setAlertMsg('¡Tiempo agotado en un recurso!');
      refresh();
    });
    return () => {
      socket.disconnect();
    };
  }, [qc]);

  const refresh = () => qc.invalidateQueries({ queryKey: ['time'] });

  const pauseMut = useMutation({
    mutationFn: (sessionId: string) => api(`/time/sessions/${sessionId}/pause`, { method: 'PATCH' }),
    onSuccess: refresh,
  });
  const resumeMut = useMutation({
    mutationFn: (sessionId: string) => api(`/time/sessions/${sessionId}/resume`, { method: 'PATCH' }),
    onSuccess: refresh,
  });
  const statusMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: ResourceStatus }) =>
      api(`/time/resources/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: refresh,
  });
  const cmdMut = useMutation({
    mutationFn: ({ id, command, message }: { id: string; command: 'SHUTDOWN' | 'RESTART' | 'LOCK' | 'UNLOCK' | 'MESSAGE'; message?: string }) =>
      api(`/time/resources/${id}/command`, { body: { command, ...(message ? { message } : {}) } }),
  });

  const rows = resourcesQ.data ?? [];
  const counts = useMemo(() => {
    const c = { AVAILABLE: 0, OCCUPIED: 0, PAUSED: 0, FINISHED: 0, OUT_OF_SERVICE: 0 };
    for (const r of rows) if (r.status in c) c[r.status as ResourceStatus]++;
    return c;
  }, [rows]);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (filterStatus !== 'ALL' && r.status !== filterStatus) return false;
        if (filterCat !== 'ALL' && r.categoryId !== filterCat) return false;
        return true;
      }),
    [rows, filterStatus, filterCat],
  );

  const liveSeconds = (r: any) => {
    const s = r.activeSession;
    if (!s) return { elapsed: 0, remaining: null as number | null };
    const refMs = s.pausedAt ? new Date(s.pausedAt).getTime() : now;
    const elapsed = Math.max(0, Math.floor((refMs - new Date(s.startedAt).getTime()) / 1000) - (s.pausedSeconds ?? 0));
    const remaining = s.endsAt ? Math.max(0, Math.floor((new Date(s.endsAt).getTime() - refMs) / 1000)) : null;
    return { elapsed, remaining };
  };

  return (
    <GlassPage>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Timer className="h-5 w-5 text-primary" /> Lavio Time
          </h1>
          <p className="text-xs text-muted-foreground">Control de recursos por tiempo conectado con Caja y Reportes</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can('time:export') && <DownloadButton type="time-sessions" label="Exportar CSV" />}
          {can('time:manage') && (
            <Button size="sm" variant="outline" onClick={() => setManageOpen(true)}>
              <Settings2 className="h-4 w-4" /> Recursos y tarifas
            </Button>
          )}
        </div>
      </div>

      {alertMsg && (
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-amber-500/30 bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-800 dark:text-amber-200">
          <span>{alertMsg}</span>
          <button onClick={() => setAlertMsg(null)} className="text-xs underline">Ocultar</button>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Mini label="Disponibles" value={String(counts.AVAILABLE)} tone="green" />
        <Mini label="Ocupados" value={String(counts.OCCUPIED)} />
        <Mini label="Pausados" value={String(counts.PAUSED)} />
        <Mini label="Fuera de servicio" value={String(counts.OUT_OF_SERVICE)} tone="red" />
      </div>

      <Glass className="mb-4 flex flex-wrap items-center justify-between gap-3 p-3">
        <Segmented
          label="Filtrar por estado"
          value={filterStatus}
          onChange={setFilterStatus}
          items={[
            { k: 'ALL', label: 'Todos' },
            { k: 'AVAILABLE', label: 'Disponibles' },
            { k: 'OCCUPIED', label: 'Ocupados' },
            { k: 'PAUSED', label: 'Pausados' },
            { k: 'FINISHED', label: 'Finalizados' },
          ]}
        />
        <div className="w-full sm:w-52">
          <Select value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
            <option value="ALL">Todas las categorías</option>
            {(categoriesQ.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
      </Glass>

      <ErrorText error={pauseMut.error ?? resumeMut.error ?? statusMut.error ?? cmdMut.error} />

      {filtered.length === 0 ? (
        <Glass className="p-8">
          <Empty text={rows.length === 0 ? 'Aún no hay recursos registrados. Créalos en "Recursos y tarifas".' : 'No hay recursos con ese filtro.'} />
        </Glass>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((r) => {
            const st = STATUS_UI[r.status as ResourceStatus] ?? STATUS_UI.AVAILABLE;
            const s = r.activeSession;
            const { elapsed, remaining } = liveSeconds(r);
            const expired = remaining !== null && remaining <= 0 && r.status === 'OCCUPIED';

            return (
              <Glass key={r.id} className={cn('flex flex-col justify-between p-4 transition-all', expired && 'ring-2 ring-rose-500')}>
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Monitor className="h-4 w-4 shrink-0 text-primary" />
                        <h3 className="truncate font-semibold">{r.name}</h3>
                        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">{r.code}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{r.category?.name ?? 'Sin categoría'}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {r.paired && (
                        <span title={r.online ? 'Cliente Electron conectado' : 'Cliente Electron sin señal'}>
                          {r.online ? <Wifi className="h-3.5 w-3.5 text-emerald-500" /> : <WifiOff className="h-3.5 w-3.5 text-muted-foreground" />}
                        </span>
                      )}
                      <Badge className={st.cls}>{st.label}</Badge>
                    </div>
                  </div>

                  {s ? (
                    <div className="mt-4 rounded-2xl bg-black/5 p-3 dark:bg-white/5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-muted-foreground">
                          {remaining !== null ? (expired ? 'Tiempo agotado' : 'Restante') : 'Transcurrido'}
                        </span>
                        <span className={cn('font-mono text-2xl font-bold tracking-tight', expired && 'text-rose-600 animate-pulse')}>
                          {remaining !== null ? fmtClock(remaining) : fmtClock(elapsed)}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                        <span>{s.isPrepaid ? 'Prepago' : 'Tiempo abierto'} · {s.rateType}</span>
                        <span className="font-semibold text-foreground">{money(s.estimatedTotal ?? s.calculatedAmount, cur)}</span>
                      </div>
                      {s.client?.name && <p className="mt-1 truncate text-xs text-muted-foreground">Cliente: {s.client.name}</p>}
                    </div>
                  ) : (
                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-black/[0.03] p-2.5 text-center text-xs dark:bg-white/[0.03]">
                      <div>
                        <p className="text-muted-foreground">Hora</p>
                        <p className="font-semibold">{money(r.pricePerHour, cur)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">30 min</p>
                        <p className="font-semibold">{money(r.pricePerHalfHour || r.pricePerHour / 2, cur)}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Minuto</p>
                        <p className="font-semibold">{money(r.pricePerMinute || r.pricePerHour / 60, cur)}</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {r.status === 'AVAILABLE' && can('time:operate') && (
                    <Button size="sm" className="flex-1" onClick={() => setStartTarget(r)}>
                      <Play className="h-3.5 w-3.5" /> Iniciar
                    </Button>
                  )}
                  {(r.status === 'OCCUPIED' || r.status === 'PAUSED') && s && can('time:operate') && (
                    <>
                      {r.status === 'OCCUPIED' ? (
                        <Button size="sm" variant="outline" onClick={() => pauseMut.mutate(s.id)} disabled={pauseMut.isPending}>
                          <Pause className="h-3.5 w-3.5" /> Pausar
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => resumeMut.mutate(s.id)} disabled={resumeMut.isPending}>
                          <Play className="h-3.5 w-3.5" /> Reanudar
                        </Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setExtendTarget(r)}>
                        <Clock className="h-3.5 w-3.5" /> +Tiempo
                      </Button>
                      <Button size="sm" variant="success" className="flex-1" onClick={() => setFinishTarget(r)}>
                        <Square className="h-3.5 w-3.5" /> Finalizar
                      </Button>
                    </>
                  )}
                  {r.status === 'FINISHED' && can('time:operate') && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => statusMut.mutate({ id: r.id, status: 'AVAILABLE' })}>
                      <CheckCircle2 className="h-3.5 w-3.5" /> Marcar disponible
                    </Button>
                  )}
                  {(r.status === 'AVAILABLE' || r.status === 'OUT_OF_SERVICE') && can('time:operate') && (
                    <Button
                      size="sm"
                      variant="ghost"
                      title={r.status === 'AVAILABLE' ? 'Poner fuera de servicio' : 'Habilitar'}
                      onClick={() => statusMut.mutate({ id: r.id, status: r.status === 'AVAILABLE' ? 'OUT_OF_SERVICE' : 'AVAILABLE' })}
                    >
                      <Ban className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  {can('time:manage') && (
                    <Button size="sm" variant="ghost" title="Vincular cliente Electron" onClick={() => setPairTarget(r)}>
                      <KeyRound className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                {r.paired && can('time:operate') && (
                  <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-black/5 pt-2 dark:border-white/10">
                    <span className="mr-auto text-[11px] font-medium text-muted-foreground">Control PC:</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      title="Enviar mensaje en pantalla"
                      onClick={() => {
                        const msg = window.prompt(`Mensaje para ${r.name}:`);
                        if (msg?.trim()) cmdMut.mutate({ id: r.id, command: 'MESSAGE', message: msg.trim() });
                      }}
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      title="Desbloquear equipo (mantenimiento sin sesión)"
                      onClick={() => cmdMut.mutate({ id: r.id, command: 'UNLOCK' })}
                    >
                      <Unlock className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      title="Bloquear pantalla ahora"
                      onClick={() => cmdMut.mutate({ id: r.id, command: 'LOCK' })}
                    >
                      <Lock className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-amber-600 hover:text-amber-700"
                      title="Reiniciar PC"
                      onClick={() => confirm(`¿Reiniciar ${r.name}?`) && cmdMut.mutate({ id: r.id, command: 'RESTART' })}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700"
                      title="Apagar PC"
                      onClick={() => confirm(`¿Apagar ${r.name}?`) && cmdMut.mutate({ id: r.id, command: 'SHUTDOWN' })}
                    >
                      <Power className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </Glass>
            );
          })}
        </div>
      )}

      {startTarget && <StartModal resource={startTarget} cur={cur} onClose={() => setStartTarget(null)} onDone={() => { setStartTarget(null); refresh(); }} />}
      {extendTarget && <ExtendModal resource={extendTarget} cur={cur} onClose={() => setExtendTarget(null)} onDone={() => { setExtendTarget(null); refresh(); }} />}
      {finishTarget && <FinishModal resource={finishTarget} cur={cur} onClose={() => setFinishTarget(null)} onDone={() => { setFinishTarget(null); refresh(); }} />}
      {pairTarget && <PairModal resource={pairTarget} slug={user?.tenant.slug ?? ''} onClose={() => setPairTarget(null)} />}
      {manageOpen && <ManageResourcesModal resources={rows} categories={categoriesQ.data ?? []} cur={cur} onClose={() => setManageOpen(false)} onChanged={refresh} />}
    </GlassPage>
  );
}

/* ───────────────────────── Modales operativos ───────────────────────── */

function StartModal({ resource, cur, onClose, onDone }: { resource: any; cur: string; onClose: () => void; onDone: () => void }) {
  const [rateType, setRateType] = useState<'HOURLY' | 'HALF_HOUR' | 'PER_MINUTE' | 'OPEN' | 'CUSTOM'>('HOURLY');
  const [minutes, setMinutes] = useState('60');
  const [customRate, setCustomRate] = useState('');
  const [isPrepaid, setIsPrepaid] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'TRANSFER'>('CASH');
  const [notes, setNotes] = useState('');

  const mut = useMutation({
    mutationFn: () =>
      api('/time/sessions/start', {
        body: {
          resourceId: resource.id,
          rateType,
          ...(rateType !== 'OPEN' && rateType !== 'CUSTOM' ? { plannedMinutes: Number(minutes) || 60 } : {}),
          ...(rateType === 'CUSTOM' ? { customRate: Number(customRate) || 0, plannedMinutes: Number(minutes) || 60 } : {}),
          isPrepaid: rateType !== 'OPEN' && isPrepaid,
          ...(rateType !== 'OPEN' && isPrepaid ? { paymentMethod } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        },
      }),
    onSuccess: onDone,
  });

  return (
    <Modal title={`Iniciar ${resource.name}`} onClose={onClose}>
      <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        <div>
          <Label>Tarifa</Label>
          <Select value={rateType} onChange={(e) => {
            const v = e.target.value as any;
            setRateType(v);
            if (v === 'HALF_HOUR') setMinutes('30');
            else if (v === 'HOURLY') setMinutes('60');
          }}>
            <option value="HOURLY">Por hora ({money(resource.pricePerHour, cur)}/h)</option>
            <option value="HALF_HOUR">Media hora ({money(resource.pricePerHalfHour || resource.pricePerHour / 2, cur)}/30m)</option>
            <option value="PER_MINUTE">Por minuto ({money(resource.pricePerMinute || resource.pricePerHour / 60, cur)}/min)</option>
            <option value="OPEN">Tiempo libre (se cobra al finalizar)</option>
            <option value="CUSTOM">Tarifa personalizada</option>
          </Select>
        </div>
        {rateType !== 'OPEN' && (
          <div>
            <Label>Duración (minutos)</Label>
            <Input type="number" min="1" max="1440" value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
          </div>
        )}
        {rateType === 'CUSTOM' && (
          <div>
            <Label>Monto personalizado ({cur})</Label>
            <Input type="number" step="0.01" min="0" value={customRate} onChange={(e) => setCustomRate(e.target.value)} required />
          </div>
        )}
        {rateType !== 'OPEN' && (
          <div className="space-y-2 rounded-2xl border p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4" checked={isPrepaid} onChange={(e) => setIsPrepaid(e.target.checked)} />
              Cobrar por adelantado (registra en caja ahora)
            </label>
            {isPrepaid && (
              <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)}>
                <option value="CASH">Efectivo</option>
                <option value="CARD">Tarjeta</option>
                <option value="TRANSFER">Transferencia</option>
              </Select>
            )}
          </div>
        )}
        <div>
          <Label>Notas (opcional)</Label>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. Cliente en mostrador" />
        </div>
        <ErrorText error={mut.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={mut.isPending}>Iniciar sesión</Button>
        </div>
      </form>
    </Modal>
  );
}

function ExtendModal({ resource, cur, onClose, onDone }: { resource: any; cur: string; onClose: () => void; onDone: () => void }) {
  const s = resource.activeSession;
  const [minutes, setMinutes] = useState('30');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'TRANSFER' | 'NONE'>(s?.isPrepaid ? 'CASH' : 'NONE');
  const mut = useMutation({
    mutationFn: () =>
      api(`/time/sessions/${s.id}/extend`, {
        method: 'PATCH',
        body: {
          addedMinutes: Number(minutes) || 30,
          ...(paymentMethod !== 'NONE' ? { paymentMethod } : {}),
        },
      }),
    onSuccess: onDone,
  });

  return (
    <Modal title={`Extender tiempo · ${resource.name}`} onClose={onClose}>
      <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        <div className="flex gap-2">
          {[15, 30, 60].map((m) => (
            <Button key={m} type="button" size="sm" variant={minutes === String(m) ? 'default' : 'outline'} onClick={() => setMinutes(String(m))}>
              +{m} min
            </Button>
          ))}
        </div>
        <div>
          <Label>Minutos adicionales</Label>
          <Input type="number" min="1" max="1440" value={minutes} onChange={(e) => setMinutes(e.target.value)} required />
        </div>
        {s?.isPrepaid && (
          <div>
            <Label>Cobro de la extensión ({cur})</Label>
            <Select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as any)}>
              <option value="CASH">Efectivo</option>
              <option value="CARD">Tarjeta</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="NONE">Dejar pendiente (Por cobrar)</option>
            </Select>
          </div>
        )}
        <ErrorText error={mut.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={mut.isPending}>Agregar tiempo</Button>
        </div>
      </form>
    </Modal>
  );
}

function FinishModal({ resource, cur, onClose, onDone }: { resource: any; cur: string; onClose: () => void; onDone: () => void }) {
  const s = resource.activeSession;
  const due = Math.max(0, Number(s?.estimatedTotal ?? 0) - Number(s?.paid ?? 0));
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'TRANSFER' | 'LATER'>('CASH');
  const [discount, setDiscount] = useState('0');
  const [overrideAmount, setOverrideAmount] = useState('');

  const mut = useMutation({
    mutationFn: () =>
      api(`/time/sessions/${s.id}/finish`, {
        body: {
          ...(method !== 'LATER' && due > 0 ? { paymentMethod: method } : {}),
          ...(Number(discount) > 0 ? { discount: Number(discount) } : {}),
          ...(overrideAmount !== '' ? { overrideAmount: Number(overrideAmount) } : {}),
        },
      }),
    onSuccess: onDone,
  });

  return (
    <Modal title={`Finalizar · ${resource.name}`} onClose={onClose}>
      <form className="space-y-3 p-4" onSubmit={(e) => { e.preventDefault(); mut.mutate(); }}>
        <div className="rounded-2xl bg-muted/50 p-3 text-sm">
          <div className="flex justify-between"><span>Tiempo efectivo:</span><b>{fmtClock(s?.elapsedSeconds ?? 0)}</b></div>
          <div className="mt-1 flex justify-between"><span>Estimado actual:</span><b>{money(s?.estimatedTotal ?? 0, cur)}</b></div>
          {Number(s?.paid ?? 0) > 0 && <div className="mt-1 flex justify-between text-emerald-600"><span>Ya pagado:</span><b>{money(s.paid, cur)}</b></div>}
        </div>
        {due > 0 && (
          <>
            <div>
              <Label>Método de pago</Label>
              <Select value={method} onChange={(e) => setMethod(e.target.value as any)}>
                <option value="CASH">Efectivo</option>
                <option value="CARD">Tarjeta</option>
                <option value="TRANSFER">Transferencia</option>
                <option value="LATER">Cobrar después (enviar a Por cobrar)</option>
              </Select>
            </div>
            {!s?.isPrepaid && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Descuento ({cur})</Label>
                  <Input type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} />
                </div>
                <div>
                  <Label>Ajustar subtotal (opcional)</Label>
                  <Input type="number" min="0" step="0.01" value={overrideAmount} onChange={(e) => setOverrideAmount(e.target.value)} placeholder="Automático" />
                </div>
              </div>
            )}
          </>
        )}
        <ErrorText error={mut.error} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="success" disabled={mut.isPending}>Finalizar y registrar</Button>
        </div>
      </form>
    </Modal>
  );
}

function PairModal({ resource, slug, onClose }: { resource: any; slug: string; onClose: () => void }) {
  const gen = useMutation({ mutationFn: () => api<any>(`/time/resources/${resource.id}/pair-code`, { body: {} }) });
  const server = typeof window !== 'undefined' ? wsUrl() : '';
  return (
    <Modal title={`Vincular cliente Electron · ${resource.name}`} onClose={onClose}>
      <div className="space-y-3 p-4 text-sm">
        <p className="text-muted-foreground">
          En la computadora o equipo destino, abre el cliente <b>Lavio Time</b> e ingresa estos datos para vincularlo sin compartir contraseñas de usuario:
        </p>
        <div className="space-y-1 rounded-2xl bg-muted/60 p-3 font-mono text-xs">
          <p>Servidor: <b>{server}</b></p>
          <p>Negocio (slug): <b>{slug}</b></p>
          <p>Código de recurso: <b>{resource.code}</b></p>
        </div>
        {gen.data ? (
          <div className="rounded-2xl border border-primary/30 bg-primary/10 p-4 text-center">
            <p className="text-xs text-muted-foreground">PIN de vinculación (válido 10 minutos)</p>
            <p className="mt-1 font-mono text-3xl font-bold tracking-widest text-primary">{gen.data.pairingCode}</p>
          </div>
        ) : (
          <Button onClick={() => gen.mutate()} disabled={gen.isPending}>Generar PIN de vinculación</Button>
        )}
        <ErrorText error={gen.error} />
      </div>
    </Modal>
  );
}

function ManageResourcesModal({ resources, categories, cur, onClose, onChanged }: { resources: any[]; categories: any[]; cur: string; onClose: () => void; onChanged: () => void }) {
  const [catName, setCatName] = useState('');
  const [resForm, setResForm] = useState({ name: '', code: '', categoryId: '', pricePerHour: '20', pricePerHalfHour: '10', pricePerMinute: '0.50', minCharge: '0' });

  const addCat = useMutation({ mutationFn: () => api('/time/categories', { body: { name: catName } }), onSuccess: () => { setCatName(''); onChanged(); } });
  const addRes = useMutation({
    mutationFn: () =>
      api('/time/resources', {
        body: {
          name: resForm.name,
          code: resForm.code,
          ...(resForm.categoryId ? { categoryId: resForm.categoryId } : {}),
          pricePerHour: Number(resForm.pricePerHour) || 0,
          pricePerHalfHour: Number(resForm.pricePerHalfHour) || 0,
          pricePerMinute: Number(resForm.pricePerMinute) || 0,
          minCharge: Number(resForm.minCharge) || 0,
        },
      }),
    onSuccess: () => { setResForm({ name: '', code: '', categoryId: '', pricePerHour: '20', pricePerHalfHour: '10', pricePerMinute: '0.50', minCharge: '0' }); onChanged(); },
  });
  const delRes = useMutation({ mutationFn: (id: string) => api(`/time/resources/${id}`, { method: 'DELETE' }), onSuccess: onChanged });

  return (
    <Modal title="Recursos y categorías" onClose={onClose} wide>
      <div className="space-y-5 p-4">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (catName.trim()) addCat.mutate(); }}>
          <Input placeholder="Nueva categoría (ej. PC Gamer, Xbox, Mesa de billar)" value={catName} onChange={(e) => setCatName(e.target.value)} />
          <Button size="sm" disabled={addCat.isPending}><Plus className="h-4 w-4" />Categoría</Button>
        </form>

        <form className="grid gap-3 rounded-2xl border p-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); addRes.mutate(); }}>
          <div><Label>Nombre del recurso</Label><Input required placeholder="PC-01" value={resForm.name} onChange={(e) => setResForm({ ...resForm, name: e.target.value })} /></div>
          <div><Label>Código</Label><Input required placeholder="PC01" value={resForm.code} onChange={(e) => setResForm({ ...resForm, code: e.target.value.toUpperCase() })} /></div>
          <div>
            <Label>Categoría</Label>
            <Select value={resForm.categoryId} onChange={(e) => setResForm({ ...resForm, categoryId: e.target.value })}>
              <option value="">Sin categoría</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </div>
          <div><Label>Costo / hora ({cur})</Label><Input type="number" step="0.01" min="0" value={resForm.pricePerHour} onChange={(e) => setResForm({ ...resForm, pricePerHour: e.target.value })} /></div>
          <div><Label>Costo / 30 min</Label><Input type="number" step="0.01" min="0" value={resForm.pricePerHalfHour} onChange={(e) => setResForm({ ...resForm, pricePerHalfHour: e.target.value })} /></div>
          <div><Label>Costo / minuto</Label><Input type="number" step="0.0001" min="0" value={resForm.pricePerMinute} onChange={(e) => setResForm({ ...resForm, pricePerMinute: e.target.value })} /></div>
          <div className="sm:col-span-3 flex items-center justify-between">
            <ErrorText error={addRes.error ?? addCat.error ?? delRes.error} />
            <Button size="sm" disabled={addRes.isPending}><Plus className="h-4 w-4" />Agregar recurso</Button>
          </div>
        </form>

        <div className="divide-y rounded-2xl border">
          {resources.length === 0 ? (
            <Empty text="Sin recursos" />
          ) : (
            resources.map((r) => (
              <div key={r.id} className="flex items-center justify-between px-3 py-2 text-sm">
                <div>
                  <span className="font-medium">{r.name}</span>{' '}
                  <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{r.code}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{money(r.pricePerHour, cur)}/h</span>
                </div>
                <Button size="icon" variant="ghost" onClick={() => confirm(`¿Eliminar ${r.name}?`) && delRes.mutate(r.id)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
