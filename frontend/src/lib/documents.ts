import { api } from './api';

export type PageSize = 'CARTA' | 'OFICIO' | 'A4';

// Dimensiones en mm de cada tamaño
export const PAGE_DIMENSIONS: Record<PageSize, { w: number; h: number }> = {
  CARTA: { w: 215.9, h: 279.4 },
  OFICIO: { w: 215.9, h: 355.6 },
  A4: { w: 210, h: 297 },
};

// ── Tipos de bloques del editor ──────────────────────────────────────────────

export interface TextBlock {
  id: string;
  type: 'text';
  x: number; y: number; w: number; h: number;
  content: string; // HTML interno
  fontSize: number;
  align: 'left' | 'center' | 'right' | 'justify';
  bold: boolean;
  italic: boolean;
  underline: boolean;
  fontFamily: string;
  color: string;       // color de texto, ej. '#000000'
  lineHeight: number;  // interlineado, ej. 1.4
}

export interface ImageBlock {
  id: string;
  type: 'image';
  x: number; y: number; w: number; h: number;
  src: string; // base64 data URL
  crop?: { x: number; y: number; w: number; h: number };
  locked: boolean;
}

export type DocBlock = TextBlock | ImageBlock;

export interface DocMeta {
  id: string;
  title: string;
  pageSize: PageSize;
  zoom: number;
  isTemplate: boolean;
  templateName?: string | null;
  createdById: string;
  createdAt: string;
  updatedAt: string;
  expiresAt?: string | null;
}

export interface DocFull extends DocMeta {
  content: DocBlock[];
}

// ── Formato de archivo local (.lavio) ───────────────────────────────────────

export interface LavioFile {
  version: 1;
  title: string;
  pageSize: PageSize;
  zoom: number;
  content: DocBlock[];
  exportedAt: string;
}

export function exportToLavio(doc: DocFull): string {
  const data: LavioFile = {
    version: 1,
    title: doc.title,
    pageSize: doc.pageSize,
    zoom: doc.zoom,
    content: doc.content,
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(data, null, 2);
}

export function importFromLavio(json: string): LavioFile {
  const data = JSON.parse(json);
  if (data.version !== 1) throw new Error('Formato de archivo no compatible');
  return data as LavioFile;
}

export function downloadLavio(doc: DocFull) {
  const blob = new Blob([exportToLavio(doc)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${doc.title.replace(/[^a-z0-9]/gi, '_')}.lavio`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── API calls ────────────────────────────────────────────────────────────────

export const documentsApi = {
  list: (templates = false) =>
    api<DocMeta[]>(`/documents?templates=${templates}`),
  get: (id: string) => api<DocFull>(`/documents/${id}`),
  create: (data: Partial<DocFull>) => api<DocFull>('/documents', { method: 'POST', body: data }),
  update: (id: string, data: Partial<DocFull>) =>
    api<DocFull>(`/documents/${id}`, { method: 'PATCH', body: data }),
  remove: (id: string) => api<{ ok: boolean }>(`/documents/${id}`, { method: 'DELETE' }),
};
