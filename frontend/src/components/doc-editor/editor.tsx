'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DocBlock, DocFull, ImageBlock, PageSize, TextBlock } from '@/lib/documents';
import { documentsApi, downloadLavio, importFromLavio } from '@/lib/documents';
import Toolbar from './toolbar';
import PageCanvas from './page-canvas';
import PrintPreview from './print-preview';

function uid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }

interface Props {
  initial: DocFull;
  isNew?: boolean;
}

export default function DocEditor({ initial, isNew }: Props) {
  const router = useRouter();
  const [doc, setDoc] = useState<DocFull>(initial);
  const [selected, setSelected] = useState<string | null>(null);
  const [hasUnsaved, setHasUnsaved] = useState(isNew ?? false);
  const [isSaving, setIsSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [savedId, setSavedId] = useState<string | null>(isNew ? null : initial.id);
  const importRef = useRef<HTMLInputElement>(null);

  // Auto-guardado en nube cada 30s si hay cambios
  useEffect(() => {
    if (!hasUnsaved) return;
    const t = setTimeout(() => handleSaveCloud(), 30_000);
    return () => clearTimeout(t);
  });

  const patch = useCallback((update: Partial<DocFull>) => {
    setDoc((d) => ({ ...d, ...update }));
    setHasUnsaved(true);
  }, []);

  const updateBlock = useCallback((id: string, blockPatch: Partial<DocBlock>) => {
    setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === id ? { ...b, ...blockPatch } as DocBlock : b) }));
    setHasUnsaved(true);
  }, []);

  const deleteBlock = useCallback((id: string) => {
    setDoc((d) => ({ ...d, content: d.content.filter((b) => b.id !== id) }));
    setSelected(null);
    setHasUnsaved(true);
  }, []);

  const addText = useCallback(() => {
    const block: TextBlock = {
      id: uid(), type: 'text',
      x: 20, y: 20, w: 80, h: 20,
      content: '', fontSize: 12, align: 'left',
      bold: false, italic: false, underline: false,
      fontFamily: 'Arial', color: '#000000', lineHeight: 1.4,
    };
    setDoc((d) => ({ ...d, content: [...d.content, block] }));
    setSelected(block.id);
    setHasUnsaved(true);
  }, []);

  // Crear bloque de texto en coordenadas mm específicas (clic en canvas)
  const addTextAt = useCallback((xMm: number, yMm: number): string => {
    const block: TextBlock = {
      id: uid(), type: 'text',
      x: xMm, y: yMm, w: 80, h: 20,
      content: '', fontSize: 12, align: 'left',
      bold: false, italic: false, underline: false,
      fontFamily: 'Arial', color: '#000000', lineHeight: 1.4,
    };
    setDoc((d) => ({ ...d, content: [...d.content, block] }));
    setHasUnsaved(true);
    return block.id;
  }, []);

  const addImage = useCallback((src: string) => {
    const block: ImageBlock = { id: uid(), type: 'image', x: 20, y: 20, w: 60, h: 40, src, locked: false };
    setDoc((d) => ({ ...d, content: [...d.content, block] }));
    setSelected(block.id);
    setHasUnsaved(true);
  }, []);

  // Insertar varias imágenes distribuyéndolas en el área imprimible
  const addImages = useCallback((files: FileList) => {
    const pageSize = doc.pageSize;
    // Márgenes internos en mm
    const MARGIN = 10;
    const GAP    = 5;
    // Dimensiones del área imprimible
    const areaW = (pageSize === 'CARTA' || pageSize === 'OFICIO' ? 215.9 : 210) - MARGIN * 2;
    const areaH = (pageSize === 'CARTA' ? 279.4 : pageSize === 'OFICIO' ? 355.6 : 297) - MARGIN * 2;

    const count = files.length;
    // Calcular columnas y filas para distribución uniforme
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const imgW = (areaW - GAP * (cols - 1)) / cols;
    const imgH = (areaH - GAP * (rows - 1)) / rows;

    const newBlocks: ImageBlock[] = [];
    Array.from(files).forEach((file, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const reader = new FileReader();
      reader.onload = (ev) => {
        if (!ev.target?.result) return;
        const block: ImageBlock = {
          id: uid(), type: 'image',
          x: MARGIN + col * (imgW + GAP),
          y: MARGIN + row * (imgH + GAP),
          w: imgW, h: imgH,
          src: ev.target.result as string,
          locked: false,
        };
        setDoc((d) => ({ ...d, content: [...d.content, block] }));
        setHasUnsaved(true);
      };
      reader.readAsDataURL(file);
    });
  }, [doc.pageSize]);

  const formatText = useCallback((key: keyof Pick<TextBlock, 'bold' | 'italic' | 'underline'>) => {
    if (!selected) return;
    setDoc((d) => ({
      ...d,
      content: d.content.map((b) => b.id === selected && b.type === 'text' ? { ...b, [key]: !(b as TextBlock)[key] } : b),
    }));
    setHasUnsaved(true);
  }, [selected]);

  const alignText = useCallback((align: TextBlock['align']) => {
    if (!selected) return;
    setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === selected && b.type === 'text' ? { ...b, align } : b) }));
    setHasUnsaved(true);
  }, [selected]);

  const changeFontSize = useCallback((delta: number) => {
    if (!selected) return;
    setDoc((d) => ({
      ...d,
      content: d.content.map((b) => b.id === selected && b.type === 'text'
        ? { ...b, fontSize: Math.max(6, Math.min(72, (b as TextBlock).fontSize + delta)) }
        : b
      ),
    }));
    setHasUnsaved(true);
  }, [selected]);

  const setFontSize = useCallback((size: number) => {
    if (!selected) return;
    setDoc((d) => ({
      ...d,
      content: d.content.map((b) => b.id === selected && b.type === 'text'
        ? { ...b, fontSize: Math.max(6, Math.min(72, size)) }
        : b
      ),
    }));
    setHasUnsaved(true);
  }, [selected]);

  const setFontFamily = useCallback((family: string) => {
    if (!selected) return;
    setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === selected && b.type === 'text' ? { ...b, fontFamily: family } : b) }));
    setHasUnsaved(true);
  }, [selected]);

  const setColor = useCallback((color: string) => {
    if (!selected) return;
    setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === selected && b.type === 'text' ? { ...b, color } : b) }));
    setHasUnsaved(true);
  }, [selected]);

  const setLineHeight = useCallback((lineHeight: number) => {
    if (!selected) return;
    setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === selected && b.type === 'text' ? { ...b, lineHeight } : b) }));
    setHasUnsaved(true);
  }, [selected]);

  const handleSaveCloud = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (savedId) {
        await documentsApi.update(savedId, { title: doc.title, content: doc.content, pageSize: doc.pageSize, zoom: doc.zoom, isTemplate: doc.isTemplate, templateName: doc.templateName });
      } else {
        const created = await documentsApi.create({ title: doc.title, content: doc.content, pageSize: doc.pageSize, zoom: doc.zoom, isTemplate: doc.isTemplate, templateName: doc.templateName });
        setSavedId(created.id);
        router.replace(`/documents/${created.id}`);
      }
      setHasUnsaved(false);
    } catch { /* silencioso, el indicador * seguirá */ }
    finally { setIsSaving(false); }
  }, [doc, savedId, isSaving, router]);

  const handleSaveLocal = useCallback(() => {
    downloadLavio(doc);
  }, [doc]);

  const handleImport = useCallback(() => {
    importRef.current?.click();
  }, []);

  const handleImportFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = importFromLavio(ev.target?.result as string);
        setDoc((d) => ({ ...d, title: data.title, pageSize: data.pageSize, zoom: data.zoom, content: data.content }));
        setHasUnsaved(true);
      } catch { alert('El archivo no es un documento Lavio válido.'); }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, []);

  const selectedBlock = doc.content.find((b) => b.id === selected) ?? null;

  return (
    <div className="flex flex-col h-full min-h-screen bg-slate-100">
      <Toolbar
        title={doc.title}
        pageSize={doc.pageSize}
        zoom={doc.zoom}
        selectedBlock={selectedBlock}
        hasUnsaved={hasUnsaved}
        isSaving={isSaving}
        onTitleChange={(t) => patch({ title: t })}
        onPageSizeChange={(ps) => patch({ pageSize: ps })}
        onZoomChange={(z) => patch({ zoom: z })}
        onAddText={addText}
        onAddImage={addImage}
        onAddImages={addImages}
        onFormatText={formatText}
        onAlignText={alignText}
        onFontSize={changeFontSize}
        onSetFontSize={setFontSize}
        onSetFontFamily={setFontFamily}
        onSetColor={setColor}
        onSetLineHeight={setLineHeight}
        onSaveCloud={handleSaveCloud}
        onSaveLocal={handleSaveLocal}
        onImport={handleImport}
        onPrint={() => setShowPreview(true)}
        onDeleteSelected={() => selected && deleteBlock(selected)}
        isTemplate={doc.isTemplate}
        templateName={doc.templateName ?? ''}
        onToggleTemplate={(val) => patch({ isTemplate: val, expiresAt: val ? null : new Date(Date.now() + 30*24*60*60*1000).toISOString() })}
        onTemplateNameChange={(name) => patch({ templateName: name })}
      />

      {/* Área del documento con scroll */}
      <div className="flex-1 overflow-auto p-6 md:p-10">
        <PageCanvas
          blocks={doc.content}
          pageSize={doc.pageSize}
          zoom={doc.zoom}
          selected={selected}
          onSelect={setSelected}
          onChange={updateBlock}
          onDelete={deleteBlock}
          onAddTextAt={addTextAt}
          onAddImages={addImages}
          onFormatText={(id, key) => {
            setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === id && b.type === 'text' ? { ...b, [key]: !(b as TextBlock)[key] } : b) }));
            setHasUnsaved(true);
          }}
          onAlignText={(id, align) => {
            setDoc((d) => ({ ...d, content: d.content.map((b) => b.id === id && b.type === 'text' ? { ...b, align } : b) }));
            setHasUnsaved(true);
          }}
        />
      </div>

      {/* Input oculto para importar */}
      <input ref={importRef} type="file" accept=".lavio,.json" className="hidden" onChange={handleImportFile} />

      {/* Preview / print */}
      {showPreview && <PrintPreview doc={doc} onClose={() => setShowPreview(false)} />}
    </div>
  );
}
