'use client';
import { useEffect, useRef } from 'react';
import type { DocBlock, DocFull } from '@/lib/documents';
import { PAGE_DIMENSIONS } from '@/lib/documents';
import { X } from 'lucide-react';

interface Props {
  doc: Pick<DocFull, 'title' | 'pageSize' | 'content' | 'zoom'>;
  onClose: () => void;
}

const MM = 3.5; // misma escala que page-canvas

/** Cuántas páginas necesita el contenido (mínimo 1) */
function pageCount(blocks: DocBlock[], pageH: number): number {
  if (!blocks.length) return 1;
  const maxY = Math.max(...blocks.map((b) => b.y + b.h));
  return Math.max(1, Math.ceil(maxY / pageH));
}

/** Convierte un bloque a HTML posicionado relativo a su página */
function blockToHtml(b: DocBlock, pageOffset: number): string {
  const relY = b.y - pageOffset;
  if (b.type === 'text') {
    return `<div style="position:absolute;left:${b.x * MM}px;top:${relY * MM}px;width:${b.w * MM}px;height:${b.h * MM}px;font-size:${b.fontSize}px;font-family:${b.fontFamily};text-align:${b.align};font-weight:${b.bold ? 'bold' : 'normal'};font-style:${b.italic ? 'italic' : 'normal'};text-decoration:${b.underline ? 'underline' : 'none'};white-space:pre-wrap;word-break:break-word;overflow:hidden;line-height:${b.lineHeight ?? 1.4};color:${b.color ?? '#000'};padding:2px;box-sizing:border-box;">${b.content}</div>`;
  }
  return `<img src="${b.src}" style="position:absolute;left:${b.x * MM}px;top:${relY * MM}px;width:${b.w * MM}px;height:${b.h * MM}px;object-fit:fill;display:block;" />`;
}

export default function PrintPreview({ doc, onClose }: Props) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const dim    = PAGE_DIMENSIONS[doc.pageSize];
  const pageW  = dim.w * MM;
  const pageH  = dim.h * MM;
  const scale  = doc.zoom / 100;
  const pages  = pageCount(doc.content, dim.h);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;

    // Genera una <div class="page"> por cada página con sus bloques relativos
    const pagesHtml = Array.from({ length: pages }, (_, pageIdx) => {
      const pageTop    = pageIdx * dim.h;
      const pageBottom = (pageIdx + 1) * dim.h;
      const pageBlocks = doc.content.filter(
        (b) => b.y < pageBottom && b.y + b.h > pageTop,
      );
      return `<div class="page"><div class="inner">${pageBlocks.map((b) => blockToHtml(b, pageTop)).join('')}</div></div>`;
    }).join('');

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${doc.title}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    background: #f1f5f9;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 24px;
    padding: 24px;
  }
  .page {
    position: relative;
    flex-shrink: 0;
    width: ${pageW * scale}px;
    height: ${pageH * scale}px;
    background: white;
    box-shadow: 0 4px 24px rgba(0,0,0,.18);
    overflow: hidden;
  }
  .inner {
    position: absolute; top: 0; left: 0;
    width: ${pageW}px; height: ${pageH}px;
    transform: scale(${scale});
    transform-origin: top left;
  }
  @media print {
    body { background: white; padding: 0; gap: 0; }
    .page {
      box-shadow: none;
      width: ${dim.w}mm;
      height: ${dim.h}mm;
      overflow: hidden;
      page-break-after: always;
    }
    .page:last-child { page-break-after: avoid; }
    .inner { transform: scale(1); width: ${dim.w}mm; height: ${dim.h}mm; }
  }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
    iframe.srcdoc = html;
  }, [doc, pageW, pageH, scale, dim, pages]);

  const handlePrint = () => {
    iframeRef.current?.contentWindow?.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/60">
      <div className="flex items-center justify-between bg-slate-900 px-4 py-3 text-white">
        <span className="font-semibold">
          Vista previa — {doc.title}
          {pages > 1 && <span className="ml-2 text-xs text-slate-400">{pages} páginas</span>}
        </span>
        <div className="flex items-center gap-3">
          <button
            onClick={handlePrint}
            className="rounded-full bg-blue-600 px-5 py-2 text-sm font-semibold hover:bg-blue-700"
          >
            Imprimir / Guardar como PDF
          </button>
          <button onClick={onClose} className="rounded p-1 hover:bg-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>
      <iframe ref={iframeRef} className="flex-1 w-full" title="Vista previa" />
    </div>
  );
}
