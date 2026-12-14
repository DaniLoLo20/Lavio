'use client';
import { useCallback, useRef, useState } from 'react';
import type { DocBlock, ImageBlock, PageSize, TextBlock } from '@/lib/documents';
import { PAGE_DIMENSIONS } from '@/lib/documents';
import ImageBlockComponent from './image-block';
import TextBlockComponent from './text-block';
import ContextMenu from './context-menu';
import CanvasContextMenu from './canvas-context-menu';
import ImageCrop from './image-crop';

interface Props {
  blocks: DocBlock[];
  pageSize: PageSize;
  zoom: number;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onChange: (id: string, patch: Partial<DocBlock>) => void;
  onDelete: (id: string) => void;
  onFormatText: (id: string, key: 'bold' | 'italic' | 'underline') => void;
  onAlignText: (id: string, align: TextBlock['align']) => void;
  onAddTextAt: (xMm: number, yMm: number) => string;
  onAddImages: (files: FileList) => void;
  readOnly?: boolean;
}

const MM = 3.5;

/** Cuántas páginas necesita el contenido (mínimo 1) */
function pageCount(blocks: DocBlock[], pageH: number): number {
  if (!blocks.length) return 1;
  const maxY = Math.max(...blocks.map((b) => b.y + b.h));
  return Math.max(1, Math.ceil(maxY / pageH));
}

export default function PageCanvas({
  blocks, pageSize, zoom, selected, onSelect, onChange, onDelete,
  onFormatText, onAlignText, onAddTextAt, onAddImages, readOnly,
}: Props) {
  const dim   = PAGE_DIMENSIONS[pageSize];
  const baseW = dim.w * MM;
  const baseH = dim.h * MM;
  const scale = zoom / 100;
  const pages = pageCount(blocks, dim.h);

  const innerRefs = useRef<(HTMLDivElement | null)[]>([]);

  const [ctxMenu,     setCtxMenu]     = useState<{ x: number; y: number; blockId: string } | null>(null);
  const [bgCtx,       setBgCtx]       = useState<{ x: number; y: number; xMm: number; yMm: number } | null>(null);
  const [cropBlockId, setCropBlockId] = useState<string | null>(null);

  // viewport coords → mm absolutos (a través del ref de la página correcta)
  const viewportToMm = useCallback((clientX: number, clientY: number, pageIdx: number) => {
    const rect = innerRefs.current[pageIdx]?.getBoundingClientRect();
    if (!rect) return { xMm: 20, yMm: pageIdx * dim.h + 20 };
    const xMm = (clientX - rect.left) / scale / MM;
    const yMm = (clientY - rect.top)  / scale / MM + pageIdx * dim.h;
    return {
      xMm: Math.max(0, Math.min(dim.w - 10, xMm)),
      yMm: Math.max(0, yMm),
    };
  }, [scale, dim]);

  const handleBgClick = useCallback((e: React.MouseEvent, pageIdx: number) => {
    if (readOnly) return;
    if (e.target !== e.currentTarget) return;
    setCtxMenu(null); setBgCtx(null);
    const { xMm, yMm } = viewportToMm(e.clientX, e.clientY, pageIdx);
    const id = onAddTextAt(xMm, yMm);
    onSelect(id);
  }, [readOnly, viewportToMm, onAddTextAt, onSelect]);

  const handleBgContextMenu = useCallback((e: React.MouseEvent, pageIdx: number) => {
    e.preventDefault();
    if (readOnly) return;
    setCtxMenu(null);
    const { xMm, yMm } = viewportToMm(e.clientX, e.clientY, pageIdx);
    setBgCtx({ x: e.clientX, y: e.clientY, xMm, yMm });
  }, [readOnly, viewportToMm]);

  const handleBlockCtx = useCallback((e: React.MouseEvent, blockId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setBgCtx(null);
    setCtxMenu({ x: e.clientX, y: e.clientY, blockId });
    onSelect(blockId);
  }, [onSelect]);

  const ctxBlock  = ctxMenu    ? blocks.find((b) => b.id === ctxMenu.blockId) ?? null : null;
  const cropBlock = cropBlockId ? blocks.find((b) => b.id === cropBlockId) as ImageBlock | undefined : undefined;

  return (
    <>
      {/* ── Páginas ─────────────────────────────────────────────────────── */}
      <div className="flex flex-col items-center gap-6">
        {Array.from({ length: pages }, (_, pageIdx) => {
          // Bloques que pertenecen a esta página (su y está dentro de [pageIdx*h, (pageIdx+1)*h])
          const pageBlocks = blocks.filter((b) => {
            const pageTop    = pageIdx * dim.h;
            const pageBottom = (pageIdx + 1) * dim.h;
            // incluir si el bloque tiene alguna parte en esta página
            return b.y < pageBottom && b.y + b.h > pageTop;
          });

          return (
            <div key={pageIdx}>
              {/* Número de página */}
              {pages > 1 && (
                <div className="mb-1 text-center text-xs text-slate-400 select-none">
                  Página {pageIdx + 1} de {pages}
                </div>
              )}

              {/* Hoja */}
              <div
                className="relative mx-auto"
                style={{
                  width:  baseW * scale,
                  height: baseH * scale,
                  background: '#ffffff',
                  boxShadow: '0 4px 32px rgba(0,0,0,.18)',
                  outline: '1px solid #e2e8f0',
                  cursor: readOnly ? 'default' : 'text',
                }}
                onClick={(e) => handleBgClick(e, pageIdx)}
                onContextMenu={(e) => handleBgContextMenu(e, pageIdx)}
              >
                {/* Contenido escalado */}
                <div
                  ref={(el) => { innerRefs.current[pageIdx] = el; }}
                  style={{
                    width: baseW,
                    height: baseH,
                    transform: `scale(${scale})`,
                    transformOrigin: 'top left',
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    overflow: 'hidden',
                  }}
                >
                  {pageBlocks.map((block) => {
                    // Ajustar y relativo a la página
                    const pageOffset = pageIdx * dim.h;
                    const relBlock = { ...block, y: block.y - pageOffset };

                    return block.type === 'text' ? (
                      <TextBlockComponent
                        key={block.id}
                        block={relBlock as TextBlock}
                        selected={selected === block.id}
                        onSelect={() => onSelect(block.id)}
                        onChange={(patch) => {
                          // re-absolutizar y si viene en el patch
                          const abs = patch.y !== undefined
                            ? { ...patch, y: patch.y + pageOffset }
                            : patch;
                          onChange(block.id, abs);
                        }}
                        onDelete={() => onDelete(block.id)}
                        onContextMenu={(e) => handleBlockCtx(e, block.id)}
                        readOnly={readOnly}
                        scale={scale}
                      />
                    ) : (
                      <ImageBlockComponent
                        key={block.id}
                        block={relBlock as ImageBlock}
                        selected={selected === block.id}
                        onSelect={() => onSelect(block.id)}
                        onChange={(patch) => {
                          const abs = patch.y !== undefined
                            ? { ...patch, y: patch.y + pageOffset }
                            : patch;
                          onChange(block.id, abs);
                        }}
                        onDelete={() => onDelete(block.id)}
                        onContextMenu={(e) => handleBlockCtx(e, block.id)}
                        onCrop={() => { setCropBlockId(block.id); setCtxMenu(null); }}
                        readOnly={readOnly}
                        scale={scale}
                      />
                    );
                  })}
                </div>

                {/* Línea divisoria de página (solo si no es la última) */}
                {pageIdx < pages - 1 && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: 2,
                      background: 'repeating-linear-gradient(90deg,#94a3b8 0,#94a3b8 6px,transparent 6px,transparent 12px)',
                      pointerEvents: 'none',
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}

        {/* Botón añadir página */}
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              // Agrega un bloque invisible en la siguiente página para forzar su creación
              const id = onAddTextAt(20, pages * dim.h + 20);
              onSelect(id);
            }}
            className="flex items-center gap-2 rounded-full border border-dashed border-slate-300 bg-white px-5 py-2 text-sm text-slate-500 transition hover:border-blue-400 hover:text-blue-600"
          >
            + Agregar página
          </button>
        )}
      </div>

      {/* ── Menú contextual sobre BLOQUE ───────────────────────────────── */}
      {ctxMenu && ctxBlock && (
        <ContextMenu
          pos={{ x: ctxMenu.x, y: ctxMenu.y }}
          block={ctxBlock}
          onClose={() => setCtxMenu(null)}
          onFormatText={(key) => onFormatText(ctxBlock.id, key)}
          onAlignText={(align) => onAlignText(ctxBlock.id, align)}
          onDelete={() => { onDelete(ctxBlock.id); setCtxMenu(null); }}
          onResizeImage={(w, h) => onChange(ctxBlock.id, { w, h })}
          onCropImage={() => { setCropBlockId(ctxBlock.id); setCtxMenu(null); }}
        />
      )}

      {/* ── Menú contextual sobre CANVAS VACÍO ─────────────────────────── */}
      {bgCtx && (
        <CanvasContextMenu
          pos={{ x: bgCtx.x, y: bgCtx.y }}
          onClose={() => setBgCtx(null)}
          onInsertText={() => {
            const id = onAddTextAt(bgCtx.xMm, bgCtx.yMm);
            onSelect(id);
            setBgCtx(null);
          }}
          onInsertImages={onAddImages}
        />
      )}

      {/* ── Recortador ─────────────────────────────────────────────────── */}
      {cropBlock && (
        <ImageCrop
          src={cropBlock.src}
          initialCrop={cropBlock.crop}
          onConfirm={(croppedSrc, cropFrac) => {
            onChange(cropBlock.id, { src: croppedSrc, crop: cropFrac });
            setCropBlockId(null);
          }}
          onCancel={() => setCropBlockId(null)}
        />
      )}
    </>
  );
}
