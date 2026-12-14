'use client';
import { useEffect, useRef } from 'react';
import { Image as ImageIcon, Images, Type } from 'lucide-react';

interface Props {
  pos: { x: number; y: number };
  onClose: () => void;
  onInsertText: () => void;
  onInsertImages: (files: FileList) => void;
}

function Item({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100"
    >
      {icon}<span>{label}</span>
    </button>
  );
}

export default function CanvasContextMenu({ pos, onClose, onInsertText, onInsertImages }: Props) {
  const ref       = useRef<HTMLDivElement>(null);
  const fileRef   = useRef<HTMLInputElement>(null);
  const multiRef  = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const t = setTimeout(() => document.addEventListener('mousedown', handler), 10);
    return () => { clearTimeout(t); document.removeEventListener('mousedown', handler); };
  }, [onClose]);

  const style: React.CSSProperties = {
    position: 'fixed',
    top:  Math.min(pos.y, window.innerHeight - 160),
    left: Math.min(pos.x, window.innerWidth  - 220),
    zIndex: 9999,
    minWidth: 210,
    background: '#ffffff',
    color: '#1e293b',
    borderRadius: 8,
    boxShadow: '0 8px 32px rgba(0,0,0,.18)',
    border: '1px solid #e2e8f0',
    overflow: 'hidden',
  };

  return (
    <div ref={ref} style={style} onContextMenu={(e) => e.preventDefault()}>
      <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        Insertar
      </div>

      <Item
        icon={<Type className="h-4 w-4 text-blue-500" />}
        label="Texto aqui"
        onClick={onInsertText}
      />

      <Item
        icon={<ImageIcon className="h-4 w-4 text-emerald-500" />}
        label="Insertar imagen"
        onClick={() => fileRef.current?.click()}
      />

      <Item
        icon={<Images className="h-4 w-4 text-indigo-500" />}
        label="Insertar varias imagenes"
        onClick={() => multiRef.current?.click()}
      />

      {/* Inputs ocultos */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) { onInsertImages(e.target.files); onClose(); }
          e.target.value = '';
        }}
      />
      <input
        ref={multiRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) { onInsertImages(e.target.files); onClose(); }
          e.target.value = '';
        }}
      />
    </div>
  );
}
