'use client';

import { useRef, useState } from 'react';
import { ChevronDown, ChevronUp, FileUp, Loader2, Palette, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { BrandDnaPanel } from '@/components/generation/brand-dna-panel';
import { COURSE_MATERIAL_ACCEPT } from '@/lib/document/mime';
import type { BrandProfile } from '@/lib/types/brand';
import { DEFAULT_BRAND_PROFILE, isBrandProfileConfigured } from '@/lib/types/brand';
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

  const profile = data.brandProfile as BrandProfile | undefined;
  if (!profile) return null;
  if (profile.detected || isBrandProfileConfigured(profile)) {
    return { ...profile, detected: true };
  }
  return null;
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
  const [expanded, setExpanded] = useState(true);

  const pdfProviderId = useSettingsStore((s) => s.pdfProviderId);
  const configured = isBrandProfileConfigured(props.value);
  const editorValue = props.value ?? DEFAULT_BRAND_PROFILE;

  const runAnalyze = async (sourceFile?: File | null, force = true) => {
    const target = sourceFile ?? file;
    setExtracting(true);
    setExpanded(true);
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
        toast.message(
          'No se detectó identidad visual en el manual. Puedes definir colores y logo manualmente abajo.',
        );
        return;
      }
      props.onChange(profile);
      toast.success('ADN de marca extraído — revisa y ajusta antes de generar');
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
    setExpanded(true);
    void runAnalyze(next, true);
  };

  const summaryLine = configured
    ? `${props.value?.primaryColor || '—'} · ${props.value?.fontHeading || props.value?.fontBody || 'tipografías'}${props.value?.logoUrl ? ' · logo' : ''}`
    : 'Define colores y logo aquí, o sube un manual para autocompletar';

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
            <div className="text-[10px] text-muted-foreground truncate">{summaryLine}</div>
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
            <span className="ml-1.5">
              {extracting ? 'Analizando…' : fileName ? 'Cambiar manual' : 'Subir manual'}
            </span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 text-xs"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />}
            <span className="ml-1">{expanded ? 'Ocultar' : 'Editar'}</span>
          </Button>
          {configured && (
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
              }}
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {fileName && (
        <p className="text-[10px] text-muted-foreground">
          {extracting ? `Analizando ${fileName}…` : `Manual: ${fileName}`}
          {!extracting && !pdfProviderId && ' · extractor: default'}
          {!extracting && pdfProviderId && ` · extractor: ${pdfProviderId}`}
        </p>
      )}

      {expanded && (
        <BrandDnaPanel
          variant="inline"
          value={editorValue}
          onChange={(next) => props.onChange(next)}
          onReExtract={file || lastText ? () => void runAnalyze(null, true) : undefined}
          isExtracting={extracting}
          className="max-w-none shadow-none"
          description="Colores, tipografías y logo se aplican a la portada y a los slides al generar la ruta."
        />
      )}
    </div>
  );
}
