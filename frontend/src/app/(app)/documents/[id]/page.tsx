'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { documentsApi, type DocFull } from '@/lib/documents';
import DocEditor from '@/components/doc-editor/editor';
import { Splash } from '@/components/brand';

export default function EditDocumentPage() {
  const { id } = useParams<{ id: string }>();
  const [doc, setDoc] = useState<DocFull | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    documentsApi.get(id)
      .then(setDoc)
      .catch(() => setError('No se encontró el documento.'));
  }, [id]);

  if (error) return <div className="p-10 text-center text-red-500">{error}</div>;
  if (!doc) return <Splash text="Cargando documento…" />;
  return <DocEditor initial={doc} />;
}
