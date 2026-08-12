'use client';

import { useRef, useState } from 'react';
import { FileUp, Loader2, Palette, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandDnaPanel } from '@/components/generation/brand-dna-panel';
import { COURSE_MATERIAL_ACCEPT } from '@/lib/document/mime';
import type { BrandProfile } from '@/lib/types/brand';
import { useSettingsStore } from '@/lib/store/settings';
import { getCurrentModelConfig } from '@/lib/utils/model-config';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

async function parseBrandDocument(file: File): Promise<string> {
  const settings = useSettingsStore.getState();
  const providerId = settings.pdfProviderId;
  const providerCfg = settings.pdfProvidersConfig?.[providerId];

  const formData = new FormData();
  formData.append('file', file);
  if (providerId) formData.append('providerId', providerId);
  if (providerCfg?.apiKey?.trim()) formData.append('apiKey', providerCfg.apiKey);
  if (providerCfg?.baseUrl?.trim()) formData.append('baseUrl', providerCfg.baseUrl);
  if (providerCfg?.accessKeyId?.trim()) formData.append('accessKeyId', providerCfg.accessKeyId);
  if (providerCfg?.accessKeySecret?.trim()) {
    formData.append('accessKeySecret', providerCfg.accessKeySecret);
  }

  const parseResponse = await fetch('/api/extract-document', {
    method: 'POST',
    body: formData,
    credentials: 'same-origin',
  });

  if (!parseResponse.ok) {
    const errorData = await parseResponse.json().catch(() => ({}));
    throw new Error(errorData.error || 'No se pudo analizar el documento');
  }

  const parseResult = await parseResponse.json();
  if (!parseResult.success || !parseResult.data) {
    throw new Error('No se pudo analizar el documento');
  }

  const text = typeof parseResult.data.text === 'string' ? parseResult.data.text : '';
  if (!text.trim()) {
    throw new Error(
      'El documento no devolvió texto. Prueba un extractor online (MinerU Cloud / AliDocMind) en Ajustes.',
    );
  }
  return text;
}

async function extractBrandFromText(text: string, force: boolean): Promise<BrandProfile | null> {
  const modelConfig = getCurrentModelConfig();
  const body: Record<string, unknown> = { text, force };
  if (modelConfig.thinkingConfig) body.thinkingConfig = modelConfig.thinkingConfig;

  const res = await fetch('/api/document/extract-brand', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-model': modelConfig.modelString,
      'x-api-key': modelConfig.apiKey,
      'x-base-url': modelConfig.baseUrl,
      'x-provider-type': modelConfig.providerType || '',
    },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    throw new Error(data.error || 'Error al extraer ADN de marca');
  }

  return data.brandProfile?.detected ? (data.brandProfile as BrandProfile) : null;
}

export function BrandDnaAuthoring(props: {
  value: BrandProfile | null;
  onChange: (next: BrandProfile | null) => void;
  className?: string;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [lastText, setLastText] = useState<string>('');
  const [extracting, setExtracting] = useState(false);
  const [expanded, setExpanded] = useState(Boolean(props.value?.detected));

  const pdfProviderId = useSettingsStore((s) => s.pdfProviderId);

  const runAnalyze = async (sourceFile?: File | null, force = true) => {
    const target = sourceFile ?? file;
    setExtracting(true);
    try {
      let text = lastText;
      if (target) {
        text = await parseBrandDocument(target);
        setLastText(text);
      }
      if (!text.trim()) {
        toast.error('Sube un manual de marca (PDF/Office) para analizar.');
        return;
      }
      const profile = await extractBrandFromText(text, force);
      if (!profile) {
        toast.message('No se detectó identidad visual usable en el documento.');
        return;
      }
      props.onChange(profile);
      setExpanded(true);
      toast.success('ADN de marca extraído');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al analizar marca');
    } finally {
      setExtracting(false);
    }
  };

  const onFilePicked = (list: FileList | null) => {
    const next = list?.[0] ?? null;
    if (!next) return;
    setFile(next);
    setFileName(next.name);
    void runAnalyze(next, true);
  };

  return (
    <div
      className={cn(
        'rounded-lg border border-border/60 bg-muted/15 px-3 py-2.5 space-y-2',
        props.className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Palette className="size-3.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-foreground">ADN de marca</div>
            <div className="text-[10px] text-muted-foreground truncate">
              {props.value?.detected
                ? `${props.value.primaryColor || '—'} · ${props.value.fontHeading || props.value.fontBody || 'tipografías'}`
                : `Manual PDF/Office · extractor: ${pdfProviderId || 'default'}`}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <input
            ref={fileInputRef}
            type="file"
            accept={COURSE_MATERIAL_ACCEPT}
            className="hidden"
            onChange={(e) => {
              onFilePicked(e.target.files);
              e.target.value = '';
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
          >
            {extracting ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <FileUp className="size-3" />
            )}
            <span className="ml-1.5">{fileName ? 'Cambiar' : 'Analizar manual'}</span>
          </Button>
          {props.value?.detected && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 text-xs"
                disabled={extracting}
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? 'Ocultar' : 'Editar'}
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                disabled={extracting}
                title="Quitar ADN"
                onClick={() => {
                  props.onChange(null);
                  setFile(null);
                  setFileName(null);
                  setLastText('');
                  setExpanded(false);
                }}
              >
                <X className="size-3.5" />
              </Button>
            </>
          )}
        </div>
      </div>

      {fileName && !props.value?.detected && !extracting && (
        <p className="text-[10px] text-muted-foreground">Archivo: {fileName}</p>
      )}

      {expanded && props.value?.detected && (
        <BrandDnaPanel
          value={props.value}
          onChange={(next) => props.onChange(next)}
          onConfirm={(next) => {
            props.onChange(next);
            toast.success('ADN listo para la ruta');
          }}
          onSkip={() => {
            props.onChange(null);
            setExpanded(false);
          }}
          onReExtract={() => void runAnalyze(null, true)}
          isExtracting={extracting}
          className="max-w-none border-border/40 bg-background/60 p-4 shadow-none md:p-4"
          title="Identidad visual"
          description="Se aplicará a la portada y a los slides al generar."
        />
      )}
    </div>
  );
}
