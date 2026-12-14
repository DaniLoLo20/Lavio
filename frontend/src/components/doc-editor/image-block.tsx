'use client';
import { useRef, useCallback } from 'react';
import type { ImageBlock } from '@/lib/documents';

interface Props {
  block: ImageBlock;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<ImageBlock>) => void;
  onDelete: () => void;
  onContextMenu: (e: React.MouseEvent) => void;
  onCrop: () => void;
  readOnly?: boolean;
  scale: number;
}

const MM = 3.5;

export default function ImageBlockComponent({
  block, selected, onSelect, onChange, onDelete, onContextMenu, onCrop, readOnly, scale,
}: Props) {
  // ── Drag para mover ──────────────────────────────────────────────────────────
  const dragRef = useRef<{
    startX: number; startY: number; bx: number; by: number;
  } | null>(null);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (readOnly) return;
    if ((e.target as HTMLElement).closest('[data-resize]')) return;
    if ((e.target as HTMLElement).closest('[data-action]')) return;
    e.preventDefault();
    onSelect();

    dragRef.current = { startX: e.clientX, startY: e.clientY, bx: block.x, by: block.y };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      onChange({
        x: Math.max(0, dragRef.current.bx + (ev.clientX - dragRef.current.startX) / scale / MM),
        y: Math.max(0, dragRef.current.by + (ev.clientY - dragRef.current.startY) / scale / MM),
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
      onChange({
        w: Math.max(5, resizeDragRef.current.bw + (ev.clientX - resizeDragRef.current.startX) / scale / MM),
        h: Math.max(5, resizeDragRef.current.bh + (ev.clientY - resizeDragRef.current.startY) / scale / MM),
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
        outline: selected ? '2px solid #3b82f6' : '1px dashed #cbd5e1',
        outlineOffset: '1px',
        cursor: readOnly ? 'default' : 'move',
        boxSizing: 'border-box',
        overflow: 'visible',
      }}
      onMouseDown={handleMouseDown}
      onContextMenu={onContextMenu}
    >
      {/* ── Imagen ── */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={block.src}
        alt=""
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'fill',
          display: 'block',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
        draggable={false}
      />

      {selected && !readOnly && (
        <>
          {/* ── Botón recortar ── */}
          <button
            data-action="crop"
            onClick={(e) => { e.stopPropagation(); onCrop(); }}
            style={{
              position: 'absolute', top: -12, left: -12,
              width: 22, height: 22,
              background: '#3b82f6', color: 'white',
              border: '2px solid white',
              borderRadius: '50%',
              fontSize: 11, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 20,
            }}
            title="Recortar"
          >✂</button>

          {/* ── Botón eliminar ── */}
          <button
            data-action="delete"
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            style={{
              position: 'absolute', top: -12, right: -12,
              width: 22, height: 22,
              background: '#ef4444', color: 'white',
              border: '2px solid white',
              borderRadius: '50%',
              fontSize: 13, lineHeight: '18px',
              cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              zIndex: 20,
            }}
          >×</button>

          {/* ── Handle resize esquina inferior derecha ── */}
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
              zIndex: 20,
            }}
          />

          {/* ── Handle resize esquina inferior izquierda ── */}
          <div
            data-resize="true"
            onMouseDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              const start = { x: e.clientX, y: e.clientY, bx: block.x, bw: block.w };
              const onMove = (ev: MouseEvent) => {
                const dx = (ev.clientX - start.x) / scale / MM;
                onChange({ x: Math.max(0, start.bx + dx), w: Math.max(5, start.bw - dx) });
              };
              const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            style={{
              position: 'absolute', left: -6, bottom: -6,
              width: 12, height: 12,
              background: '#3b82f6',
              border: '2px solid white',
              borderRadius: 3,
              cursor: 'sw-resize',
              zIndex: 20,
            }}
          />

          {/* ── Handle resize esquina superior derecha ── */}
          <div
            data-resize="true"
            onMouseDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              const start = { x: e.clientX, y: e.clientY, by: block.y, bh: block.h };
              const onMove = (ev: MouseEvent) => {
                const dy = (ev.clientY - start.y) / scale / MM;
                onChange({ y: Math.max(0, start.by + dy), h: Math.max(5, start.bh - dy) });
              };
              const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
              window.addEventListener('mousemove', onMove);
              window.addEventListener('mouseup', onUp);
            }}
            style={{
              position: 'absolute', right: -6, top: -6,
              width: 12, height: 12,
              background: '#3b82f6',
              border: '2px solid white',
              borderRadius: 3,
              cursor: 'ne-resize',
              zIndex: 20,
            }}
          />

          {/* ── Dimensiones en vivo ── */}
          <div style={{
            position: 'absolute', bottom: -22, left: 0,
            background: '#1e293b', color: 'white',
            fontSize: 9, padding: '1px 5px', borderRadius: 3,
            pointerEvents: 'none', whiteSpace: 'nowrap',
          }}>
            {Math.round(block.w)} × {Math.round(block.h)} mm
          </div>
        </>
      )}
    </div>
  );
}
