'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { LEARNING_CONTEXT_MAX_CHARS } from '@/lib/firebase/types';
import { toast } from 'sonner';

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function PathIntakeModal({
  pathId,
  pathTitle,
  open,
  onClose,
  onComplete,
}: {
  pathId: string;
  pathTitle: string;
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
}) {
  const [contextText, setContextText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const submit = async (skip = false) => {
    setBusy(true);
    try {
      if (!skip) {
        const payloadFiles = [];
        for (const file of files.slice(0, 5)) {
          payloadFiles.push({
            name: file.name,
            contentType: file.type || 'application/octet-stream',
            base64: await fileToBase64(file),
          });
        }
        const res = await fetch('/api/path-intake', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pathId,
            contextText,
            files: payloadFiles,
          }),
        });
        const data = await res.json();
        if (!res.ok || data.success === false) {
          throw new Error(data.error || 'No se pudo guardar el contexto');
        }
        toast.success('Contexto guardado para esta ruta');
      }
      onComplete();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al guardar contexto');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-lg rounded-xl border border-border bg-background p-5 shadow-lg space-y-4">
        <div>
          <h2 className="text-base font-semibold">Contexto para esta ruta</h2>
          <p className="text-xs text-muted-foreground mt-1">
            {pathTitle}. Añade contexto operativo y documentos; se combina con tu perfil y la
            fuente de conocimiento del cliente.
          </p>
        </div>
        <Textarea
          value={contextText}
          onChange={(e) => setContextText(e.target.value.slice(0, LEARNING_CONTEXT_MAX_CHARS))}
          rows={8}
          maxLength={LEARNING_CONTEXT_MAX_CHARS}
          placeholder="Roles, procesos, riesgos, objetivos de transferencia, excepciones…"
          className="text-sm"
        />
        <div className="text-[10px] text-muted-foreground text-right">
          {contextText.length}/{LEARNING_CONTEXT_MAX_CHARS}
        </div>
        <input
          type="file"
          multiple
          accept=".pdf,.txt,.md,.doc,.docx,.ppt,.pptx"
          onChange={(e) => setFiles(Array.from(e.target.files || []))}
          className="block w-full text-xs"
        />
        {files.length > 0 && (
          <ul className="text-xs text-muted-foreground space-y-0.5">
            {files.slice(0, 5).map((f) => (
              <li key={f.name}>{f.name}</li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => void submit(true)}>
            Omitir
          </Button>
          <Button disabled={busy} onClick={() => void submit(false)}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : 'Continuar'}
          </Button>
        </div>
      </div>
    </div>
  );
}
