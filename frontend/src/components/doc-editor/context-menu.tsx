'use client';
import { useEffect, useRef } from 'react';
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight,
  Bold, Crop, Italic, Maximize2, Ruler, Trash2, Underline,
} from 'lucide-react';
import type { DocBlock, ImageBlock, TextBlock } from '@/lib/documents';
import { cn } from '@/lib/utils';

// Tamaños de imagen predefinidos (en mm)
export const IMAGE_PRESETS = [
  { label: 'Tamaño infantil (5×5 cm)',   w: 50,    h: 50 },
  { label: 'Foto carnet (3.5×4.5 cm)',   w: 35,    h: 45 },
  { label: 'Cuadro pequeño (6×6 cm)',    w: 60,    h: 60 },
  { label: 'Media hoja (8×10 cm)',       w: 80,    h: 100 },
  { label: 'Hoja completa (15×20 cm)',   w: 150,   h: 200 },
];

interface Pos { x: number; y: number }

interface Props {
  pos: Pos;
  block: DocBlock;
  onClose: () => void;
  // texto
  onFormatText?: (key: 'bold' | 'italic' | 'underline') => void;
  onAlignText?: (align: TextBlock['align']) => void;
  onDelete: () => void;
  // imagen
  onResizeImage?: (w: number, h: number) => void;
  onCropImage?: () => void;
}

function Item({ icon, label, onClick, active, danger }: {
  icon: React.ReactNode; label: string; onClick: () => void; active?: boolean; danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm transition-colors',
        danger  ? 'text-red-600 hover:bg-red-50'
                : active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-100',
      )}
    >
      {icon}<span>{label}</span>
    </button>
  );
}

function Sep() { return <div className="my-1 h-px bg-slate-100" />; }

export default function ContextMenu({ pos, block, onClose, onFormatText, onAlignText, onDelete, onResizeImage, onCropImage }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const tb  = block.type === 'text' ? (block as TextBlock) : null;
  const img = block.type === 'image' ? (block as ImageBlock) : null;

  // Cerrar al hacer clic fuera
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    // pequeño delay para que no se cierre con el mismo clic que lo abrió
    const t = setTimeout(() => document.addEventListener('mousedown', handler), 10);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', handler); };
  }, [onClose]);

  // Ajustar posición para que no se salga de la pantalla
  const style: React.CSSProperties = {
    position: 'fixed',
    top: Math.min(pos.y, window.innerHeight - 400),
    left: Math.min(pos.x, window.innerWidth - 240),
    zIndex: 9999,
    minWidth: 220,
    background: '#ffffff',
    color: '#1e293b',
    borderRadius: 8,
    boxShadow: '0 8px 32px rgba(0,0,0,.18), 0 2px 8px rgba(0,0,0,.12)',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
  };

  return (
    <div ref={ref} style={style} onContextMenu={(e) => e.preventDefault()}>
      {/* ── Opciones de TEXTO ─────────────────────────────── */}
      {tb && (
        <>
          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Formato de texto
          </div>
          <Item icon={<Bold      className="h-4 w-4" />} label="Negrita"    onClick={() => { onFormatText?.('bold');      onClose(); }} active={tb.bold} />
          <Item icon={<Italic    className="h-4 w-4" />} label="Cursiva"    onClick={() => { onFormatText?.('italic');    onClose(); }} active={tb.italic} />
          <Item icon={<Underline className="h-4 w-4" />} label="Subrayado"  onClick={() => { onFormatText?.('underline'); onClose(); }} active={tb.underline} />
          <Sep />
          <Item icon={<AlignLeft    className="h-4 w-4" />} label="Alinear izquierda" onClick={() => { onAlignText?.('left');    onClose(); }} active={tb.align === 'left'} />
          <Item icon={<AlignCenter  className="h-4 w-4" />} label="Centrar"           onClick={() => { onAlignText?.('center');  onClose(); }} active={tb.align === 'center'} />
          <Item icon={<AlignRight   className="h-4 w-4" />} label="Alinear derecha"   onClick={() => { onAlignText?.('right');   onClose(); }} active={tb.align === 'right'} />
          <Item icon={<AlignJustify className="h-4 w-4" />} label="Justificar"        onClick={() => { onAlignText?.('justify'); onClose(); }} active={tb.align === 'justify'} />
        </>
      )}

      {/* ── Opciones de IMAGEN ────────────────────────────── */}
      {img && (
        <>
          <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Imagen
          </div>
          <Item icon={<Crop className="h-4 w-4" />} label="Recortar imagen" onClick={() => { onCropImage?.(); onClose(); }} />
          <Sep />
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            Tamano predefinido
          </div>
          {IMAGE_PRESETS.map((p) => (
            <Item
              key={p.label}
              icon={<Maximize2 className="h-4 w-4" />}
              label={p.label}
              onClick={() => { onResizeImage?.(p.w, p.h); onClose(); }}
            />
          ))}
          <Sep />
          {/* Dimensiones manuales en cm */}
          <ImageSizeInputs img={img} onResizeImage={onResizeImage} onClose={onClose} />
        </>
      )}

      <Sep />
      <Item icon={<Trash2 className="h-4 w-4" />} label="Eliminar" onClick={() => { onDelete(); onClose(); }} danger />
    </div>
  );
}

// ── Sub-componente: inputs de dimensiones en cm ───────────────────────────────
function ImageSizeInputs({ img, onResizeImage, onClose }: {
  img: ImageBlock;
  onResizeImage?: (w: number, h: number) => void;
  onClose: () => void;
}) {
  const wRef = useRef<HTMLInputElement>(null);
  const hRef = useRef<HTMLInputElement>(null);

  const apply = () => {
    const w = parseFloat(wRef.current?.value ?? '0') * 10; // cm -> mm
    const h = parseFloat(hRef.current?.value ?? '0') * 10;
    if (w > 0 && h > 0) { onResizeImage?.(w, h); onClose(); }
  };

  return (
    <div className="px-3 py-2">
      <p className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        <Ruler className="h-3 w-3" /> Dimensiones manuales (cm)
      </p>
      <div className="flex items-center gap-2">
        <div className="flex flex-col gap-0.5">
          <label className="text-[10px] text-slate-500">Ancho</label>
          <input
            ref={wRef}
            type="number" min={0.5} max={30} step={0.1}
            defaultValue={+(img.w / 10).toFixed(1)}
            className="w-16 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700 focus:outline-none"
            style={{ background: '#f8fafc', color: '#374151' }}
          />
        </div>
        <span className="mt-4 text-slate-400">×</span>
        <div className="flex flex-col gap-0.5">
          <label className="text-[10px] text-slate-500">Alto</label>
          <input
            ref={hRef}
            type="number" min={0.5} max={30} step={0.1}
            defaultValue={+(img.h / 10).toFixed(1)}
            className="w-16 rounded border border-slate-200 bg-slate-50 px-1.5 py-1 text-xs text-slate-700 focus:outline-none"
            style={{ background: '#f8fafc', color: '#374151' }}
          />
        </div>
        <button
          type="button"
          onClick={apply}
          className="mt-4 rounded bg-blue-600 px-2 py-1 text-xs font-semibold text-white hover:bg-blue-700"
        >
          OK
        </button>
      </div>
    </div>
  );
}
