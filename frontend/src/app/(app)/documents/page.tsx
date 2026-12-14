'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookMarked, ExternalLink, FilePlus, FileText, Trash2 } from 'lucide-react';
import { documentsApi, type DocMeta } from '@/lib/documents';
import { useAuth } from '@/lib/auth';

export default function DocumentsPage() {
  const { user, can } = useAuth();
  const router = useRouter();
  const [docs, setDocs] = useState<DocMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'docs' | 'templates'>('docs');

  useEffect(() => {
    setLoading(true);
    documentsApi.list(tab === 'templates')
      .then(setDocs)
      .finally(() => setLoading(false));
  }, [tab]);

  const handleDelete = async (id: string) => {
    if (!confirm('Eliminar este documento?')) return;
    await documentsApi.remove(id);
    setDocs((d) => d.filter((x) => x.id !== id));
  };

  // Usar plantilla: crea una copia editable normal
  const handleUseTemplate = async (tpl: DocMeta) => {
    const full = await documentsApi.get(tpl.id);
    const copy = await documentsApi.create({
      title: `Copia de ${tpl.title}`,
      content: full.content,
      pageSize: full.pageSize,
      zoom: full.zoom,
      isTemplate: false,
    });
    router.push(`/documents/${copy.id}`);
  };

  const isAdmin = user?.role === 'ADMIN' || user?.role === 'SUPERADMIN';

  return (
    <div className="mx-auto max-w-5xl p-4 md:p-6">
      {/* ── Cabecera ─────────────────────────────────────────── */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Documentos y tramites</h1>
          <p className="mt-1 text-sm text-slate-500">
            Crea, edita e imprime documentos. Guardalos en la nube o en tu equipo.
          </p>
        </div>
        {can('documents:create') && (
          <Link
            href="/documents/new"
            className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-blue-700"
          >
            <FilePlus className="h-4 w-4" /> Nuevo documento
          </Link>
        )}
      </div>

      {/* ── Accesos rápidos ───────────────────────────────────── */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { label: 'Tramite de CURP',          url: 'https://www.gob.mx/curp/',                   color: 'bg-green-50 border-green-200 text-green-700' },
          { label: 'No Derechohabiencia IMSS',  url: 'https://serviciosdigitales.imss.gob.mx',    color: 'bg-red-50 border-red-200 text-red-700' },
          { label: 'No Derechohabiencia ISSSTE', url: 'https://www.gob.mx/issste',                 color: 'bg-blue-50 border-blue-200 text-blue-700' },
        ].map((t) => (
          <a
            key={t.label}
            href={t.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-between rounded-xl border p-4 transition hover:-translate-y-0.5 hover:shadow-md ${t.color}`}
          >
            <span className="text-sm font-semibold">{t.label}</span>
            <ExternalLink className="h-4 w-4 opacity-60" />
          </a>
        ))}
      </div>

      {/* ── Tabs ─────────────────────────────────────────────── */}
      <div className="mb-4 flex w-fit gap-1 rounded-xl bg-slate-100 p-1">
        {(['docs', 'templates'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium transition-all ${
              tab === t ? 'bg-white shadow text-blue-700' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            {t === 'templates' && <BookMarked className="h-3.5 w-3.5" />}
            {t === 'docs' ? 'Mis documentos' : 'Plantillas'}
          </button>
        ))}
      </div>

      {/* ── Lista ─────────────────────────────────────────────── */}
      {loading ? (
        <div className="py-16 text-center text-slate-400">Cargando...</div>
      ) : docs.length === 0 ? (
        <div className="py-16 text-center text-slate-400">
          <FileText className="mx-auto mb-3 h-10 w-10 opacity-30" />
          <p>{tab === 'docs' ? 'No hay documentos aun.' : 'No hay plantillas aun.'}</p>
          {tab === 'docs' && can('documents:create') && (
            <Link href="/documents/new" className="mt-3 inline-block text-sm text-blue-600 hover:underline">
              Crear el primero
            </Link>
          )}
          {tab === 'templates' && (
            <p className="mt-2 text-xs text-slate-400">
              Abre cualquier documento y activa el toggle <strong>Plantilla</strong> en la barra de herramientas.
            </p>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {docs.map((d) => (
            <div
              key={d.id}
              className="group relative rounded-xl border bg-white p-4 shadow-sm transition-all hover:shadow-md"
              style={{ borderColor: d.isTemplate ? '#ddd6fe' : '#e2e8f0' }}
            >
              <Link href={`/documents/${d.id}`} className="block">
                <div className="flex items-start gap-3">
                  {/* Icono */}
                  <div
                    className="rounded-lg p-2"
                    style={{ background: d.isTemplate ? '#ede9fe' : '#eff6ff' }}
                  >
                    {d.isTemplate
                      ? <BookMarked className="h-5 w-5 text-violet-600" />
                      : <FileText   className="h-5 w-5 text-blue-600" />
                    }
                  </div>

                  <div className="min-w-0">
                    {/* Insignia plantilla */}
                    {d.isTemplate && (
                      <span className="mb-1 inline-block rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700">
                        Plantilla
                      </span>
                    )}
                    <p className="truncate font-semibold text-slate-800">{d.title || 'Sin titulo'}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {d.pageSize} · {d.zoom}% · {new Date(d.updatedAt).toLocaleDateString('es-MX')}
                    </p>
                    {/* Nombre de plantilla */}
                    {d.isTemplate && d.templateName && (
                      <p className="mt-0.5 text-xs text-violet-500">{d.templateName}</p>
                    )}
                    {/* Vencimiento */}
                    {!d.isTemplate && d.expiresAt && (
                      <p className="mt-0.5 text-xs text-amber-500">
                        Expira {new Date(d.expiresAt).toLocaleDateString('es-MX')}
                      </p>
                    )}
                  </div>
                </div>
              </Link>

              {/* ── Acciones ── */}
              <div className="absolute right-3 top-3 flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                {/* Usar plantilla → crea copia */}
                {d.isTemplate && can('documents:create') && (
                  <button
                    onClick={() => handleUseTemplate(d)}
                    className="rounded px-2 py-1 text-xs font-semibold text-violet-600 hover:bg-violet-50"
                    title="Crear documento a partir de esta plantilla"
                  >
                    Usar
                  </button>
                )}
                {/* Eliminar */}
                {can('documents:delete') && (isAdmin || d.createdById === user?.id) && (
                  <button
                    onClick={() => handleDelete(d.id)}
                    className="rounded p-1 text-slate-300 hover:bg-red-50 hover:text-red-500"
                    title="Eliminar"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
