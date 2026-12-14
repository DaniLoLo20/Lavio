'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';

interface CropRect { x: number; y: number; w: number; h: number }

interface Props {
  src: string;
  initialCrop?: CropRect; // en fracción 0-1
  onConfirm: (cropped: string, cropFrac: CropRect) => void;
  onCancel: () => void;
}

/**
 * Recortador al estilo Word:
 * - La imagen se muestra completa al 100%
 * - Un overlay semitransparente oscurece lo que se va a recortar
 * - Se ven 8 handles para ajustar el rectángulo de recorte
 * - Preview en vivo de la zona que quedará
 * - Confirmar → genera un canvas con el recorte y llama onConfirm
 * - Clic fuera del canvas → cancela
 */
export default function ImageCrop({ src, initialCrop, onConfirm, onCancel }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef       = useRef<HTMLImageElement>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  // Rectángulo de recorte en fracción (0-1) relativa a la imagen
  const [crop, setCrop] = useState<CropRect>(
    initialCrop ?? { x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
  );

  // ── Renderizar recorte en canvas y llamar onConfirm ───────────────────────
  const handleConfirm = useCallback(() => {
    const img = imgRef.current;
    if (!img) return;
    const nw = img.naturalWidth;
    const nh = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width  = Math.round(crop.w * nw);
    canvas.height = Math.round(crop.h * nh);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      img,
      crop.x * nw, crop.y * nh, crop.w * nw, crop.h * nh,
      0, 0, canvas.width, canvas.height,
    );
    onConfirm(canvas.toDataURL('image/png'), crop);
  }, [crop, onConfirm]);

  // ── Drag de handle ────────────────────────────────────────────────────────
  const startDrag = useCallback((
    e: React.MouseEvent,
    type: 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w',
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const img = imgRef.current;
    if (!img) return;
    const rect = img.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const snap = { ...crop };

    const toFrac = (px: number, dim: number) => px / dim;

    const onMove = (ev: MouseEvent) => {
      const dx = toFrac(ev.clientX - startX, rect.width);
      const dy = toFrac(ev.clientY - startY, rect.height);
      setCrop((c) => {
        let { x, y, w, h } = snap;
        const MIN = 0.05;

        if (type === 'move') {
          x = Math.max(0, Math.min(1 - w, snap.x + dx));
          y = Math.max(0, Math.min(1 - h, snap.y + dy));
        }
        if (type === 'e'  || type === 'ne' || type === 'se') w = Math.max(MIN, Math.min(1 - x, snap.w + dx));
        if (type === 'w'  || type === 'nw' || type === 'sw') { const nw = Math.max(MIN, snap.w - dx); x = snap.x + snap.w - nw; w = nw; }
        if (type === 's'  || type === 'se' || type === 'sw') h = Math.max(MIN, Math.min(1 - y, snap.h + dy));
        if (type === 'n'  || type === 'ne' || type === 'nw') { const nh = Math.max(MIN, snap.h - dy); y = snap.y + snap.h - nh; h = nh; }

        // Mantener dentro de [0,1]
        x = Math.max(0, Math.min(1 - w, x));
        y = Math.max(0, Math.min(1 - h, y));
        return { x, y, w, h };
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, [crop]);

  // ── Handle helper ─────────────────────────────────────────────────────────
  const Handle = ({ pos, type, style }: {
    pos: string;
    type: Parameters<typeof startDrag>[1];
    style: React.CSSProperties;
  }) => (
    <div
      onMouseDown={(e) => startDrag(e, type)}
      style={{
        position: 'absolute',
        width: 10, height: 10,
        background: 'white',
        border: '2px solid #3b82f6',
        borderRadius: 2,
        zIndex: 20,
        cursor: pos,
        transform: 'translate(-50%, -50%)',
        ...style,
      }}
    />
  );

  const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

  return (
    /* Overlay de fondo — clic fuera cancela */
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.65)' }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div
        ref={containerRef}
        className="relative flex flex-col items-center gap-3"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* ── Instrucción ── */}
        <div className="rounded-full bg-black/60 px-4 py-1.5 text-sm text-white backdrop-blur">
          Arrastra los handles para ajustar el recorte · Clic fuera para cancelar
        </div>

        {/* ── Contenedor de imagen + overlay ── */}
        <div className="relative select-none" style={{ maxWidth: '80vw', maxHeight: '70vh' }}>
          {/* Imagen base */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={imgRef}
            src={src}
            alt="Recortar"
            onLoad={() => setImgLoaded(true)}
            style={{
              display: 'block',
              maxWidth: '80vw',
              maxHeight: '70vh',
              userSelect: 'none',
            }}
            draggable={false}
          />

          {imgLoaded && (
            <>
              {/* ── Overlay oscuro en las 4 zonas fuera del recorte ── */}
              {/* Arriba */}
              <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: pct(crop.y), background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
              {/* Abajo */}
              <div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: pct(1 - crop.y - crop.h), background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
              {/* Izquierda */}
              <div style={{ position: 'absolute', top: pct(crop.y), left: 0, width: pct(crop.x), height: pct(crop.h), background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />
              {/* Derecha */}
              <div style={{ position: 'absolute', top: pct(crop.y), right: 0, width: pct(1 - crop.x - crop.w), height: pct(crop.h), background: 'rgba(0,0,0,0.5)', pointerEvents: 'none' }} />

              {/* ── Rectángulo de recorte (zona clara) ── */}
              <div
                style={{
                  position: 'absolute',
                  left: pct(crop.x), top: pct(crop.y),
                  width: pct(crop.w), height: pct(crop.h),
                  border: '2px solid #3b82f6',
                  boxSizing: 'border-box',
                  cursor: 'move',
                }}
                onMouseDown={(e) => startDrag(e, 'move')}
              >
                {/* Líneas guía tercios (como Word) */}
                <div style={{ position: 'absolute', top: '33.3%',  left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', top: '66.6%',  left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', left: '33.3%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />
                <div style={{ position: 'absolute', left: '66.6%', top: 0, bottom: 0, width: 1, background: 'rgba(255,255,255,0.3)', pointerEvents: 'none' }} />

                {/* ── 8 handles ── */}
                <Handle pos="nw-resize" type="nw" style={{ top: 0,   left: 0 }} />
                <Handle pos="n-resize"  type="n"  style={{ top: 0,   left: '50%' }} />
                <Handle pos="ne-resize" type="ne" style={{ top: 0,   left: '100%' }} />
                <Handle pos="e-resize"  type="e"  style={{ top: '50%', left: '100%' }} />
                <Handle pos="se-resize" type="se" style={{ top: '100%', left: '100%' }} />
                <Handle pos="s-resize"  type="s"  style={{ top: '100%', left: '50%' }} />
                <Handle pos="sw-resize" type="sw" style={{ top: '100%', left: 0 }} />
                <Handle pos="w-resize"  type="w"  style={{ top: '50%', left: 0 }} />
              </div>
            </>
          )}
        </div>

        {/* ── Botones ── */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleConfirm}
            className="flex items-center gap-2 rounded-full bg-blue-600 px-6 py-2 text-sm font-semibold text-white shadow-lg hover:bg-blue-700"
          >
            <Check className="h-4 w-4" /> Aplicar recorte
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-2 rounded-full border border-slate-300 bg-white px-6 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <X className="h-4 w-4" /> Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
