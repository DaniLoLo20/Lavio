'use client';
import { useRouter } from 'next/navigation';
import { FileText } from 'lucide-react';
import TEMPLATES from '@/lib/doc-templates';
import { documentsApi } from '@/lib/documents';

export default function TemplatesPage() {
  const router = useRouter();

  const handleUse = async (idx: number) => {
    const tpl = TEMPLATES[idx];
    const doc = await documentsApi.create({
      title: tpl.name,
      content: tpl.blocks,
      pageSize: tpl.pageSize,
      zoom: 100,
      isTemplate: false,
    });
    router.push(`/documents/${doc.id}`);
  };

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold text-slate-900 mb-2">Plantillas</h1>
      <p className="text-sm text-slate-500 mb-6">Elige una plantilla para empezar. Se creará una copia editable en tus documentos.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {TEMPLATES.map((tpl, i) => (
          <button
            key={tpl.templateName}
            onClick={() => handleUse(i)}
            className="group rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all"
          >
            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50">
              <FileText className="h-5 w-5 text-blue-600" />
            </div>
            <p className="font-semibold text-slate-800">{tpl.name}</p>
            <p className="mt-1 text-xs text-slate-400">{tpl.pageSize} · {tpl.blocks.length} bloques</p>
            <span className="mt-3 inline-block text-xs font-semibold text-blue-600 group-hover:underline">Usar plantilla →</span>
          </button>
        ))}
      </div>
    </div>
  );
}
