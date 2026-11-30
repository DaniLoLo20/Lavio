'use client';
import { useEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { Portal } from './portal';
import { Button } from './ui';

/**
 * Lector de QR en el dispositivo (sin servicios externos):
 *  - con camara en vivo cuando el navegador lo permite (HTTPS o localhost): BarcodeDetector si existe, si no jsQR;
 *  - si no hay camara en vivo (p. ej. http en la red local), toma una foto y la lee con jsQR.
 * Los lectores USB/Bluetooth no necesitan esto: escriben el codigo en el campo de busqueda como un teclado.
 */
export function QrScanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [mode, setMode] = useState<'live' | 'photo'>('live');
  const [note, setNote] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    const live = typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
    if (!live) { setMode('photo'); return; }
    let stream: MediaStream | null = null;
    let raf = 0;
    let stop = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (stop || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const Detector = (window as any).BarcodeDetector;
        const detector = Detector ? new Detector({ formats: ['qr_code'] }) : null;
        const jsQR = detector ? null : (await import('jsqr')).default;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        const tick = async () => {
          if (stop || done.current || !video.current) return;
          const v = video.current;
          try {
            if (v.readyState >= 2) {
              let text: string | null = null;
              if (detector) {
                const r = await detector.detect(v);
                text = r?.[0]?.rawValue ?? null;
              } else if (ctx && jsQR) {
                canvas.width = v.videoWidth; canvas.height = v.videoHeight;
                ctx.drawImage(v, 0, 0);
                text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)?.data ?? null;
              }
              if (text) { done.current = true; onResult(text); return; }
            }
          } catch { /* cuadro ilegible: se intenta con el siguiente */ }
          raf = requestAnimationFrame(() => void tick());
        };
        void tick();
      } catch {
        setMode('photo');
        setNote('No se pudo abrir la cámara en vivo. Toma una foto del código QR.');
      }
    })();
    return () => { stop = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [onResult]);

  async function fromPhoto(file?: File) {
    if (!file) return;
    setNote('Leyendo…');
    try {
      const img = await createImageBitmap(file);
      const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const jsQR = (await import('jsqr')).default;
      const r = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      if (r?.data) { onResult(r.data); return; }
      setNote('No se encontró un código QR. Acércate más y vuelve a intentar, o escribe la placa.');
    } catch { setNote('No se pudo leer la foto.'); }
  }

  return (
    <Portal>
      <div className="fixed inset-0 z-[70] flex flex-col bg-black/90 p-4 text-white" role="dialog" aria-label="Escanear ticket">
        <div className="flex items-center justify-between">
          <p className="font-semibold">Escanea el QR del ticket</p>
          <button onClick={onClose} aria-label="Cerrar escáner" className="rounded-full bg-white/15 p-2"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          {mode === 'live' ? (
            <div className="relative w-full max-w-sm overflow-hidden rounded-3xl">
              <video ref={video} playsInline muted className="aspect-square w-full object-cover" />
              <div className="pointer-events-none absolute inset-10 rounded-2xl border-4 border-white/80" />
            </div>
          ) : (
            <label className="flex w-full max-w-sm cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-white/40 p-8 text-center">
              <Camera className="h-12 w-12" />
              <span className="font-medium">Tomar foto del QR</span>
              <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Foto del QR" onChange={(e) => void fromPhoto(e.target.files?.[0])} />
            </label>
          )}
          {note && <p className="max-w-sm text-center text-sm text-white/80">{note}</p>}
          <Button variant="outline" className="bg-white/10 text-white" onClick={onClose}>Escribir la placa</Button>
        </div>
      </div>
    </Portal>
  );
}

/** Del texto leído (URL del ticket o el código solo) saca el código de consulta de 6 caracteres. */
export function codeFromScan(text: string): string | null {
  const t = text.trim();
  const m = t.match(/\/track\/([A-Za-z0-9]{6})(?:[/?#]|$)/) ?? t.match(/^([A-Za-z0-9]{6})$/);
  return m ? m[1].toUpperCase() : null;
}
