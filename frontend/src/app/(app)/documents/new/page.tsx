'use client';
import DocEditor from '@/components/doc-editor/editor';
import type { DocFull } from '@/lib/documents';

const EMPTY_DOC: DocFull = {
  id: '',
  title: 'Nuevo documento',
  pageSize: 'CARTA',
  zoom: 100,
  isTemplate: false,
  templateName: null,
  createdById: '',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  expiresAt: null,
  content: [],
};

export default function NewDocumentPage() {
  return <DocEditor initial={EMPTY_DOC} isNew />;
}
