'use client';
import { useRef, useEffect, useCallback } from 'react';
import type { TextBlock } from '@/lib/documents';

interface Props {
  block: TextBlock;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<TextBlock>) => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  readOnly?: boolean;
  scale: number;
}

// mm -> px base (misma constante que page-canvas)
const MM = 3.5;

export default function TextBlockComponent({
  block, selected, onSelect, onChange, onDelete, onContextMenu, readOnly, scale,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Sincronizar contenido externo -> DOM solo cuando no tiene el foco
  useEffect(() => {
    if (ref.current && ref.current !== document.activeElement) {
      ref.current.innerHTML = block.content;
    }
  }, [block.content]);

  const handleBlur = useCallback(() => {
    if (ref.current) onChange({ content: ref.current.innerHTML });
  }, [onChange]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    // Ctrl+Delete elimina el bloque
    if (e.key === 'Delete' && e.ctrlKey) { e.preventDefault(); onDelete(); }
    // Evitar que flechas y Enter propaguen al canvas y muevan el bloque
    e.stopPropagation();
  }, [onDelete]);

  // ── Drag para mover ──────────────────────────────────────────────────────────
  const dragRef = useRef<{
    startX: number; startY: number; bx: number; by: number; moved: boolean;
  } | null>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (readOnly) return;
    if ((e.target as HTMLElement).closest('[data-resize]')) return;
    // Clic en el contenteditable: solo seleccionar, no iniciar drag
    if ((e.target as HTMLElement) === ref.current || ref.current?.contains(e.target as Node)) {
      onSelect();
      return;
    }
    e.preventDefault();
    onSelect();
    dragRef.current = { startX: e.clientX, startY: e.clientY, bx: block.x, by: block.y, moved: false };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = (ev.clientX - dragRef.current.startX) / scale / MM;
      const dy = (ev.clientY - dragRef.current.startY) / scale / MM;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) dragRef.current.moved = true;
      onChange({
        x: Math.max(0, dragRef.current.bx + dx),
        y: Math.max(0, dragRef.current.by + dy),
      });
    };
    const onUp = () => {
      dragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [block.x, block.y, onSelect, onChange, readOnly, scale]);

  // ── Resize handle ────────────────────────────────────────────────────────────
  const resizeDragRef = useRef<{
    startX: number; startY: number; bw: number; bh: number;
  } | null>(null);

  const handleResizeDown = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    resizeDragRef.current = { startX: e.clientX, startY: e.clientY, bw: block.w, bh: block.h };

    const onMove = (ev: MouseEvent) => {
      if (!resizeDragRef.current) return;
      const dx = (ev.clientX - resizeDragRef.current.startX) / scale / MM;
      const dy = (ev.clientY - resizeDragRef.current.startY) / scale / MM;
      onChange({
        w: Math.max(10, resizeDragRef.current.bw + dx),
        h: Math.max(6, resizeDragRef.current.bh + dy),
      });
    };
    const onUp = () => {
      resizeDragRef.current = null;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [block.w, block.h, onChange, scale]);

  return (
    <div
      style={{
        position: 'absolute',
        left: block.x * MM,
        top: block.y * MM,
        width: block.w * MM,
        height: block.h * MM,
        // Solo mostrar cursor move en el borde/fondo, no sobre el texto
        cursor: readOnly ? 'default' : 'move',
        outline: selected ? '2px solid #3b82f6' : '1px dashed #cbd5e1',
        outlineOffset: '1px',
        boxSizing: 'border-box',
      }}
      onMouseDown={handleMouseDown}
      onContextMenu={onContextMenu}
    >
      {/* ── Texto editable ── */}
      <div
        ref={ref}
        contentEditable={!readOnly}
        suppressContentEditableWarning
        onFocus={onSelect}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        // Cursor de texto dentro del bloque
        style={{
          width: '100%',
          height: '100%',
          fontSize: block.fontSize,
          fontFamily: block.fontFamily,
          textAlign: block.align,
          fontWeight: block.bold ? 'bold' : 'normal',
          fontStyle: block.italic ? 'italic' : 'normal',
          textDecoration: block.underline ? 'underline' : 'none',
          lineHeight: (block as any).lineHeight ?? 1.4,
          color: (block as any).color ?? '#000000',
          outline: 'none',
          overflow: 'hidden',
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
          padding: '2px 4px',
          boxSizing: 'border-box',
          cursor: readOnly ? 'default' : 'text',
          // Fondo siempre blanco para que el texto sea visible
          background: 'transparent',
        }}
        dangerouslySetInnerHTML={{ __html: block.content }}
      />

      {/* ── Handle de resize (esquina inferior derecha) ── */}
      {selected && !readOnly && (
        <div
          data-resize="true"
          onMouseDown={handleResizeDown}
          style={{
            position: 'absolute', right: -6, bottom: -6,
            width: 12, height: 12,
            background: '#3b82f6',
            border: '2px solid white',
            borderRadius: 3,
            cursor: 'se-resize',
            zIndex: 10,
          }}
        />
      )}

      {/* ── Handle de arrastre visible (borde superior) ── */}
      {selected && !readOnly && (
        <div
          style={{
            position: 'absolute', top: -14, left: 0, right: 0,
            height: 14,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            cursor: 'move',
            background: '#3b82f6',
            borderRadius: '3px 3px 0 0',
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const start = { x: e.clientX, y: e.clientY, bx: block.x, by: block.y };
            const onMove = (ev: MouseEvent) => {
              onChange({
                x: Math.max(0, start.bx + (ev.clientX - start.x) / scale / MM),
                y: Math.max(0, start.by + (ev.clientY - start.y) / scale / MM),
              });
            };
            const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
            window.addEventListener('mousemove', onMove);
            window.addEventListener('mouseup', onUp);
          }}
        >
          <div style={{ display: 'flex', gap: 3 }}>
            {[0,1,2].map(i => <div key={i} style={{ width: 16, height: 2, background: 'rgba(255,255,255,0.7)', borderRadius: 1 }} />)}
          </div>
        </div>
      )}
    </div>
  );
}
