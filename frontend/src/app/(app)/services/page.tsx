'use client';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { money } from '@/lib/utils';
import { DownloadButton } from '@/components/download-button';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, ErrorText, Input, Label, PageHeader } from '@/components/ui';

const empty = { name: '', description: '', price: '', requiresVehicle: true, billing: 'FIXED', fractionMinutes: '15', toleranceMinutes: '10', maxDaily: '' };

export default function ServicesPage() {
  const { user, can } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['services'], queryFn: () => api<any[]>('/services') });
  const [f, setF] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const done = () => { setF(empty); setEditing(null); qc.invalidateQueries({ queryKey: ['services'] }); };

  const save = useMutation({
    mutationFn: () => {
      const time = f.billing === 'TIME';
      const body = { name: f.name, description: f.description || undefined, price: Number(f.price), requiresVehicle: f.requiresVehicle, billing: f.billing,
        ...(time ? { fractionMinutes: Number(f.fractionMinutes) || 60, toleranceMinutes: Number(f.toleranceMinutes) || 0, maxDaily: f.maxDaily ? Number(f.maxDaily) : null } : {}) };
      return editing ? api(`/services/${editing}`, { method: 'PATCH', body }) : api('/services', { body });
    },
    onSuccess: done,
  });
  const toggle = useMutation({ mutationFn: (s: any) => api(`/services/${s.id}`, { method: 'PATCH', body: { isActive: !s.isActive } }), onSuccess: done });
  const del = useMutation({ mutationFn: (id: string) => api(`/services/${id}`, { method: 'DELETE' }), onSuccess: done });

  return (
    <>
      <PageHeader title="Servicios y precios"><DownloadButton type="services" /></PageHeader>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2 divide-y">
          {q.data?.map((s) => (
            <div key={s.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-sm font-medium">{s.name} {!s.isActive && <Badge className="bg-muted text-muted-foreground">Inactivo</Badge>} {s.requiresVehicle === false && <Badge className="bg-violet-500/15 text-violet-700 dark:text-violet-300">Sin vehículo</Badge>}</p>
                <p className="truncate text-xs text-muted-foreground">{s.billing === 'TIME' ? `Por tiempo · fracción ${s.fractionMinutes} min · tolerancia ${s.toleranceMinutes} min${s.maxDaily != null ? ` · tope ${money(s.maxDaily, user?.tenant.currency)}/día` : ''}` : s.description}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="text-sm font-medium">{money(s.price, user?.tenant.currency)}{s.billing === 'TIME' && <span className="text-xs text-muted-foreground"> /hora</span>}</span>
                {can('services:edit') && <Button size="sm" variant="outline" onClick={() => { setEditing(s.id); setF({ name: s.name, description: s.description ?? '', price: String(Number(s.price)), requiresVehicle: s.requiresVehicle !== false, billing: s.billing ?? 'FIXED', fractionMinutes: String(s.fractionMinutes ?? 15), toleranceMinutes: String(s.toleranceMinutes ?? 0), maxDaily: s.maxDaily != null ? String(Number(s.maxDaily)) : '' }); }}>Editar</Button>}
                {can('services:edit') && <Button size="sm" variant="ghost" onClick={() => toggle.mutate(s)}>{s.isActive ? 'Desactivar' : 'Activar'}</Button>}
                {can('services:delete') && <Button size="sm" variant="ghost" onClick={() => confirm('¿Eliminar servicio?') && del.mutate(s.id)}>Eliminar</Button>}
              </div>
            </div>
          ))}
        </Card>
        <Card className={can('services:create') || editing ? 'h-fit' : 'hidden'}>
          <CardHeader><CardTitle>{editing ? 'Editar servicio' : 'Nuevo servicio'}</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
              <div><Label>Nombre</Label><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
              <div><Label>Descripción</Label><Input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
              <div>
                <Label>Forma de cobro</Label>
                <div className="mt-1 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="Forma de cobro">
                  {[['FIXED', 'Precio fijo'], ['TIME', 'Por tiempo']].map(([v, l]) => (
                    <button key={v} type="button" role="radio" aria-checked={f.billing === v} onClick={() => setF({ ...f, billing: v })}
                      className={`rounded-lg border px-2 py-2 text-sm ${f.billing === v ? 'border-primary bg-primary/10 font-medium text-primary' : 'hover:bg-muted'}`}>{l}</button>
                  ))}
                </div>
              </div>
              {f.billing === 'TIME' && (
                <div className="grid grid-cols-3 gap-2 rounded-xl border p-3">
                  <div><Label>Fracción (min)</Label><Input type="number" min="1" max="1440" aria-label="Fracción en minutos" value={f.fractionMinutes} onChange={(e) => setF({ ...f, fractionMinutes: e.target.value })} /></div>
                  <div><Label>Tolerancia (min)</Label><Input type="number" min="0" max="240" aria-label="Tolerancia en minutos" value={f.toleranceMinutes} onChange={(e) => setF({ ...f, toleranceMinutes: e.target.value })} /></div>
                  <div><Label>Tope por día</Label><Input type="number" min="0" step="0.01" placeholder="Sin tope" aria-label="Tope por día" value={f.maxDaily} onChange={(e) => setF({ ...f, maxDaily: e.target.value })} /></div>
                  <p className="col-span-3 text-xs text-muted-foreground">El precio es por hora. Se cobra cada fracción iniciada (15 min = cuartos de hora). Si la estancia no pasa la tolerancia no se cobra.</p>
                </div>
              )}
              <div><Label>{f.billing === 'TIME' ? 'Precio por hora' : 'Precio'}</Label><Input required type="number" min="0" step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></div>
              <label className="flex items-start gap-3 rounded-xl border p-3 text-sm">
                <input type="checkbox" className="mt-0.5 h-4 w-4" aria-label="Pide vehículo" checked={f.requiresVehicle} onChange={(e) => setF({ ...f, requiresVehicle: e.target.checked })} />
                <span><span className="block font-medium">Pide vehículo (placa, marca, modelo y color)</span><span className="block text-xs text-muted-foreground">Desmárcalo para productos o servicios que se venden solo con nombre y teléfono del cliente (aromatizante, lavado de tapetes…).</span></span>
              </label>
              <ErrorText error={save.error ?? del.error} />
              <div className="flex gap-2"><Button disabled={save.isPending}>Guardar</Button>{editing && <Button type="button" variant="ghost" onClick={done}>Cancelar</Button>}</div>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
