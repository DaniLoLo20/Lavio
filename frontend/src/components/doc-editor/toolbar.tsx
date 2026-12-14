'use client';
import { useCallback, useRef } from 'react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight,
  Bold, BookMarked, Download, FileText, Image as ImageIcon,
  Italic, Minus, Plus, Printer, Save, Trash2,
  Type, Underline, Upload,
} from 'lucide-react';
import type { DocBlock, PageSize, TextBlock } from '@/lib/documents';
import { cn } from '@/lib/utils';

interface Props {
  title: string;
  pageSize: PageSize;
  zoom: number;
  selectedBlock: DocBlock | null;
  hasUnsaved: boolean;
  isSaving: boolean;
  onTitleChange: (t: string) => void;
  onPageSizeChange: (ps: PageSize) => void;
  onZoomChange: (z: number) => void;
  isTemplate: boolean;
  templateName: string;
  onToggleTemplate: (val: boolean) => void;
  onTemplateNameChange: (name: string) => void;
  onAddText: () => void;
  onAddImage: (src: string) => void;
  onAddImages: (files: FileList) => void;
  onFormatText: (key: keyof Pick<TextBlock, 'bold' | 'italic' | 'underline'>) => void;
  onAlignText: (align: TextBlock['align']) => void;
  onFontSize: (delta: number) => void;
  onSetFontSize: (size: number) => void;
  onSetFontFamily: (family: string) => void;
  onSetColor: (color: string) => void;
  onSetLineHeight: (lh: number) => void;
  onSaveCloud: () => void;
  onSaveLocal: () => void;
  onImport: () => void;
  onPrint: () => void;
  onDeleteSelected: () => void;
}

const ZOOM_LEVELS = [50, 75, 100, 125, 150, 175, 200];
const PAGE_SIZES: PageSize[] = ['CARTA', 'OFICIO', 'A4'];
export const FONT_SIZES = [6, 7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 42, 48, 60, 72];
export const FONTS = [
  'Arial', 'Arial Black', 'Comic Sans MS', 'Courier New',
  'Georgia', 'Impact', 'Tahoma', 'Times New Roman',
  'Trebuchet MS', 'Verdana',
];
export const LINE_HEIGHTS = [
  { label: 'Sencillo', value: 1 },
  { label: '1.15',     value: 1.15 },
  { label: '1.5',      value: 1.5 },
  { label: 'Doble',    value: 2 },
];

function Btn({ onClick, active, title, disabled, children, className }: {
  onClick: () => void; active?: boolean; title?: string;
  disabled?: boolean; children: React.ReactNode; className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center rounded px-2 py-1.5 text-sm transition-colors',
        'disabled:opacity-30 disabled:cursor-not-allowed',
        active ? 'bg-blue-100 text-blue-700' : 'text-slate-700 hover:bg-slate-100',
        className,
      )}
    >
      {children}
    </button>
  );
}

function Sep() { return <div className="mx-0.5 h-6 w-px shrink-0 bg-slate-200" />; }

export default function Toolbar({
  title, pageSize, zoom, selectedBlock, hasUnsaved, isSaving,
  onTitleChange, onPageSizeChange, onZoomChange,
  onAddText, onAddImage, onAddImages,
  onFormatText, onAlignText, onFontSize, onSetFontSize, onSetFontFamily, onSetColor, onSetLineHeight,
  onSaveCloud, onSaveLocal, onImport, onPrint, onDeleteSelected,
  isTemplate, templateName, onToggleTemplate, onTemplateNameChange,
}: Props) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef  = useRef<HTMLInputElement>(null);

  const tb = selectedBlock?.type === 'text' ? (selectedBlock as TextBlock) : null;
  const noText = !tb;

  const handleImageFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    if (e.target.files.length === 1) {
      const reader = new FileReader();
      reader.onload = (ev) => { if (ev.target?.result) onAddImage(ev.target.result as string); };
      reader.readAsDataURL(e.target.files[0]);
    } else {
      onAddImages(e.target.files);
    }
    e.target.value = '';
  }, [onAddImage, onAddImages]);

  const handlePaste = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        for (const type of item.types) {
          if (type.startsWith('image/')) {
            const blob = await item.getType(type);
            const reader = new FileReader();
            reader.onload = (ev) => { if (ev.target?.result) onAddImage(ev.target.result as string); };
            reader.readAsDataURL(blob);
            return;
          }
        }
      }
    } catch { /* clipboard no disponible */ }
  }, [onAddImage]);

  const handleImportFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onImport();
    reader.readAsText(file);
    e.target.value = '';
  }, [onImport]);

  return (
    /* Fondo SIEMPRE blanco, texto SIEMPRE oscuro — no hereda el tema oscuro del app */
    <div className="sticky top-0 z-10 border-b border-slate-200 shadow-sm" style={{ background: '#ffffff', color: '#1e293b' }}>

      {/* ── Fila 1: título · hoja · zoom · insertar · guardar ─── */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-3 py-2">
        <input
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          className="w-44 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-sm font-medium text-slate-800
                     placeholder-slate-400 focus:border-blue-400 focus:outline-none"
          placeholder="Sin titulo"
          style={{ background: '#f8fafc', color: '#1e293b' }}
        />

        <Sep />

        <select
          value={pageSize}
          onChange={(e) => onPageSizeChange(e.target.value as PageSize)}
          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700 focus:outline-none"
          style={{ background: '#f8fafc', color: '#374151' }}
          title="Tamano de hoja"
        >
          {PAGE_SIZES.map((ps) => <option key={ps}>{ps}</option>)}
        </select>

        <div className="flex items-center">
          <Btn onClick={() => onZoomChange(Math.max(50, zoom - 25))} title="Alejar"><Minus className="h-3.5 w-3.5" /></Btn>
          <select
            value={zoom}
            onChange={(e) => onZoomChange(Number(e.target.value))}
            className="w-16 rounded border border-slate-200 bg-slate-50 px-1 py-1 text-xs text-slate-700 focus:outline-none"
            style={{ background: '#f8fafc', color: '#374151' }}
          >
            {ZOOM_LEVELS.map((z) => <option key={z} value={z}>{z}%</option>)}
          </select>
          <Btn onClick={() => onZoomChange(Math.min(200, zoom + 25))} title="Acercar"><Plus className="h-3.5 w-3.5" /></Btn>
        </div>

        <Sep />

        <Btn onClick={onAddText} title="Agregar caja de texto">
          <Type className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">Texto</span>
        </Btn>
        <Btn onClick={() => imageInputRef.current?.click()} title="Insertar imagen desde archivo">
          <ImageIcon className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">Imagen</span>
        </Btn>
        <Btn onClick={handlePaste} title="Pegar imagen del portapapeles">
          <Upload className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">Pegar img</span>
        </Btn>
        <input ref={imageInputRef} type="file" accept="image/*" multiple className="hidden" onChange={handleImageFile} />

        <div className="flex-1" />

        <Btn
          onClick={onSaveCloud}
          title="Guardar en la nube"
          className={cn('text-blue-700', hasUnsaved && !isSaving && 'ring-1 ring-blue-400')}
        >
          {isSaving
            ? <span className="text-xs">Guardando...</span>
            : <><Save className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">{hasUnsaved ? 'Guardar*' : 'Guardado'}</span></>
          }
        </Btn>
        <Btn onClick={onSaveLocal} title="Descargar como .lavio">
          <Download className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">.lavio</span>
        </Btn>
        <Btn onClick={() => fileInputRef.current?.click()} title="Importar archivo .lavio">
          <FileText className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">Importar</span>
        </Btn>
        <input ref={fileInputRef} type="file" accept=".lavio,.json" className="hidden" onChange={handleImportFile} />
        <Btn onClick={onPrint} title="Vista previa / Imprimir / PDF">
          <Printer className="h-4 w-4" /><span className="ml-1 hidden text-xs sm:inline">PDF</span>
        </Btn>

        <Sep />

        {/* ── Toggle plantilla ── */}
        <label
          className="inline-flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 text-xs font-medium transition-colors select-none"
          style={{
            borderColor: isTemplate ? '#7c3aed' : '#e2e8f0',
            background:  isTemplate ? '#ede9fe' : '#f8fafc',
            color:       isTemplate ? '#6d28d9' : '#64748b',
          }}
          title="Guardar como plantilla reutilizable"
        >
          <input
            type="checkbox"
            checked={isTemplate}
            onChange={(e) => onToggleTemplate(e.target.checked)}
            className="hidden"
          />
          <BookMarked className="h-3.5 w-3.5" />
          Plantilla
        </label>

        {isTemplate && (
          <input
            value={templateName}
            onChange={(e) => onTemplateNameChange(e.target.value)}
            placeholder="Nombre de la plantilla"
            className="w-44 rounded border px-2 py-1 text-xs focus:outline-none"
            style={{ borderColor: '#7c3aed', background: '#faf5ff', color: '#4c1d95' }}
          />
        )}

        {selectedBlock && (
          <>
            <Sep />
            <Btn onClick={onDeleteSelected} title="Eliminar bloque" className="text-red-500 hover:bg-red-50">
              <Trash2 className="h-4 w-4" />
            </Btn>
          </>
        )}
      </div>

      {/* ── Fila 2: formato de texto ─────────────────────────── */}
      <div className="flex flex-wrap items-center gap-0.5 px-3 py-1.5" style={{ background: '#ffffff' }}>
        {/* Fuente */}
        <select
          value={tb?.fontFamily ?? 'Arial'}
          disabled={noText}
          onChange={(e) => onSetFontFamily(e.target.value)}
          className="w-32 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700
                     focus:outline-none disabled:opacity-30"
          style={{ background: '#f8fafc', color: '#374151' }}
          title="Fuente"
        >
          {FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
        </select>

        {/* Tamaño */}
        <div className="flex items-center">
          <Btn onClick={() => onFontSize(-1)} disabled={noText} title="Reducir"><Minus className="h-3 w-3" /></Btn>
          <input
            type="number" min={6} max={72}
            value={tb?.fontSize ?? 12}
            disabled={noText}
            onChange={(e) => onSetFontSize(Number(e.target.value))}
            className="w-10 rounded border border-slate-200 bg-slate-50 px-1 py-1 text-center text-xs
                       text-slate-700 focus:outline-none disabled:opacity-30"
            style={{ background: '#f8fafc', color: '#374151' }}
            title="Tamano"
          />
          <Btn onClick={() => onFontSize(1)} disabled={noText} title="Aumentar"><Plus className="h-3 w-3" /></Btn>
        </div>

        <Sep />

        <Btn onClick={() => onFormatText('bold')}      active={!!tb?.bold}      disabled={noText} title="Negrita"><Bold      className="h-4 w-4" /></Btn>
        <Btn onClick={() => onFormatText('italic')}    active={!!tb?.italic}    disabled={noText} title="Cursiva"><Italic    className="h-4 w-4" /></Btn>
        <Btn onClick={() => onFormatText('underline')} active={!!tb?.underline} disabled={noText} title="Subrayado"><Underline className="h-4 w-4" /></Btn>

        <Sep />

        <Btn onClick={() => onAlignText('left')}    active={tb?.align === 'left'}    disabled={noText} title="Izquierda"><AlignLeft    className="h-4 w-4" /></Btn>
        <Btn onClick={() => onAlignText('center')}  active={tb?.align === 'center'}  disabled={noText} title="Centrar"><AlignCenter  className="h-4 w-4" /></Btn>
        <Btn onClick={() => onAlignText('right')}   active={tb?.align === 'right'}   disabled={noText} title="Derecha"><AlignRight   className="h-4 w-4" /></Btn>
        <Btn onClick={() => onAlignText('justify')} active={tb?.align === 'justify'} disabled={noText} title="Justificar"><AlignJustify className="h-4 w-4" /></Btn>

        <Sep />

        {/* Interlineado */}
        <select
          value={tb?.lineHeight ?? 1.4}
          disabled={noText}
          onChange={(e) => onSetLineHeight(Number(e.target.value))}
          className="rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700
                     focus:outline-none disabled:opacity-30"
          style={{ background: '#f8fafc', color: '#374151' }}
          title="Interlineado"
        >
          <option value={1}>Sencillo</option>
          <option value={1.15}>1.15</option>
          <option value={1.4}>1.4</option>
          <option value={1.5}>1.5</option>
          <option value={2}>Doble</option>
        </select>

        <Sep />

        {/* Color de texto */}
        <label
          className={cn('inline-flex cursor-pointer items-center gap-1', noText && 'pointer-events-none opacity-30')}
          title="Color de texto"
        >
          <span className="text-xs font-bold text-slate-700" style={{ color: tb?.color ?? '#000000' }}>A</span>
          <div className="relative h-5 w-5 overflow-hidden rounded border border-slate-300">
            <div className="absolute inset-0" style={{ background: tb?.color ?? '#000000' }} />
            <input
              type="color"
              value={tb?.color ?? '#000000'}
              disabled={noText}
              onChange={(e) => onSetColor(e.target.value)}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
          </div>
        </label>

        {!selectedBlock && (
          <span className="ml-2 text-xs italic text-slate-400">
            Haz clic en un bloque para editar
          </span>
        )}
        {selectedBlock?.type === 'image' && (
          <span className="ml-2 text-xs italic text-slate-400">
            Imagen seleccionada — clic derecho para opciones
          </span>
        )}
      </div>
    </div>
  );
}
