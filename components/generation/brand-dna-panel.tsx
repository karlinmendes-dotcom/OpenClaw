'use client';

import { useEffect, useRef, useState } from 'react';
import { ImageIcon, Loader2, Palette, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { BrandProfile } from '@/lib/types/brand';
import { normalizeHexColor } from '@/lib/types/brand';
import { cn } from '@/lib/utils';

function ColorField(props: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  disabled?: boolean;
}) {
  const hex = normalizeHexColor(props.value) || '#000000';
  return (
    <div className="space-y-1.5">
      <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {props.label}
      </Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex}
          disabled={props.disabled}
          onChange={(e) => props.onChange(e.target.value.toUpperCase())}
          className="size-9 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
          aria-label={props.label}
        />
        <Input
          className="h-9 font-mono text-xs"
          value={props.value}
          disabled={props.disabled}
          placeholder="#RRGGBB"
          onChange={(e) => props.onChange(e.target.value)}
          onBlur={() => {
            const n = normalizeHexColor(props.value);
            if (n) props.onChange(n);
          }}
        />
      </div>
    </div>
  );
}

function normalizeDraft(draft: BrandProfile): BrandProfile {
  return {
    ...draft,
    detected: true,
    primaryColor: normalizeHexColor(draft.primaryColor) || draft.primaryColor,
    secondaryColor: normalizeHexColor(draft.secondaryColor) || draft.secondaryColor,
    accentColor: normalizeHexColor(draft.accentColor) || draft.accentColor,
    backgroundColor: normalizeHexColor(draft.backgroundColor) || draft.backgroundColor,
    fontColor: normalizeHexColor(draft.fontColor) || draft.fontColor,
  };
}

export function BrandDnaPanel(props: {
  value: BrandProfile;
  onChange: (next: BrandProfile) => void;
  onConfirm?: (next: BrandProfile) => void;
  onSkip?: () => void;
  onReExtract?: () => void;
  isExtracting?: boolean;
  isSaving?: boolean;
  className?: string;
  title?: string;
  description?: string;
  /** inline: live edits, no confirm footer; full: review step with confirm/omit */
  variant?: 'inline' | 'full';
}) {
  const variant = props.variant ?? 'full';
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<BrandProfile>(props.value);

  useEffect(() => {
    setDraft(props.value);
  }, [props.value]);

  const update = (patch: Partial<BrandProfile>) => {
    const next = normalizeDraft({ ...draft, ...patch, detected: true });
    setDraft(next);
    props.onChange(next);
  };

  const onLogoFile = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (dataUrl) update({ logoUrl: dataUrl });
    };
    reader.readAsDataURL(file);
  };

  const doDontText = (draft.doDont || []).join('\n');
  const compactHeader = variant === 'inline';

  return (
    <div
      className={cn(
        compactHeader
          ? 'w-full space-y-4 rounded-lg border border-border/40 bg-background/60 p-4 text-left'
          : 'mx-auto w-full max-w-2xl space-y-5 rounded-3xl border border-border/50 bg-card/90 p-6 text-left shadow-lg backdrop-blur-xl md:p-8',
        props.className,
      )}
    >
      {!compactHeader && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            <Palette className="size-3.5" />
            ADN de marca
          </div>
          <h2 className="text-xl font-semibold tracking-tight md:text-2xl">
            {props.title || 'Confirma la identidad visual'}
          </h2>
          <p className="text-sm text-muted-foreground">
            {props.description ||
              'Revisa colores, tipografías y tono antes de generar. Se aplicarán a portada y slides.'}
          </p>
        </div>
      )}

      {compactHeader && props.description && (
        <p className="text-[11px] text-muted-foreground">{props.description}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <ColorField
          label="Primario"
          value={draft.primaryColor || '#5B9BD5'}
          disabled={props.isSaving || props.isExtracting}
          onChange={(primaryColor) => update({ primaryColor })}
        />
        <ColorField
          label="Secundario"
          value={draft.secondaryColor || '#ED7D31'}
          disabled={props.isSaving || props.isExtracting}
          onChange={(secondaryColor) => update({ secondaryColor })}
        />
        <ColorField
          label="Acento"
          value={draft.accentColor || '#FFC000'}
          disabled={props.isSaving || props.isExtracting}
          onChange={(accentColor) => update({ accentColor })}
        />
        <ColorField
          label="Fondo"
          value={draft.backgroundColor || '#FFFFFF'}
          disabled={props.isSaving || props.isExtracting}
          onChange={(backgroundColor) => update({ backgroundColor })}
        />
        <ColorField
          label="Texto"
          value={draft.fontColor || '#333333'}
          disabled={props.isSaving || props.isExtracting}
          onChange={(fontColor) => update({ fontColor })}
        />
      </div>

      <div className="space-y-2 rounded-md border border-border/50 bg-muted/20 p-3">
        <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
          Logotipo
        </Label>
        <div className="flex flex-wrap items-start gap-3">
          {draft.logoUrl ? (
            <div className="relative shrink-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={draft.logoUrl}
                alt="Logo de marca"
                className="h-14 max-w-[180px] rounded border border-border/60 bg-white object-contain p-1"
              />
              <Button
                type="button"
                size="icon"
                variant="secondary"
                className="absolute -right-2 -top-2 size-6"
                disabled={props.isSaving || props.isExtracting}
                onClick={() => update({ logoUrl: undefined })}
              >
                <X className="size-3" />
              </Button>
            </div>
          ) : (
            <div className="flex h-14 w-28 items-center justify-center rounded border border-dashed border-border/60 bg-muted/30 text-muted-foreground">
              <ImageIcon className="size-5 opacity-50" />
            </div>
          )}
          <div className="min-w-[200px] flex-1 space-y-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                onLogoFile(e.target.files?.[0] ?? null);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              disabled={props.isSaving || props.isExtracting}
              onClick={() => logoInputRef.current?.click()}
            >
              Subir logo
            </Button>
            <Input
              className="h-8 text-xs"
              value={draft.logoUrl?.startsWith('data:') ? '' : draft.logoUrl || ''}
              disabled={props.isSaving || props.isExtracting}
              placeholder="URL del logo (opcional)"
              onChange={(e) => update({ logoUrl: e.target.value.trim() || undefined })}
            />
          </div>
        </div>
        <Input
          className="h-8 text-xs"
          value={draft.logoNotes || ''}
          disabled={props.isSaving || props.isExtracting}
          placeholder="Uso del logo (tamaño mínimo, fondos permitidos…)"
          onChange={(e) => update({ logoNotes: e.target.value })}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Tipografía títulos
          </Label>
          <Input
            className="h-9 text-sm"
            value={draft.fontHeading || ''}
            disabled={props.isSaving || props.isExtracting}
            placeholder="Montserrat, Arial…"
            onChange={(e) => update({ fontHeading: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
            Tipografía cuerpo
          </Label>
          <Input
            className="h-9 text-sm"
            value={draft.fontBody || ''}
            disabled={props.isSaving || props.isExtracting}
            placeholder="Open Sans, Georgia…"
            onChange={(e) => update({ fontBody: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">Tono</Label>
        <Input
          className="h-9 text-sm"
          value={draft.tone || ''}
          disabled={props.isSaving || props.isExtracting}
          placeholder="Formal, cercano, técnico…"
          onChange={(e) => update({ tone: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
          Resumen / brief
        </Label>
        <Textarea
          className="min-h-[72px] text-sm"
          value={draft.promptSummary || ''}
          disabled={props.isSaving || props.isExtracting}
          placeholder="Restricciones visuales y de copy para el generador…"
          onChange={(e) => update({ promptSummary: e.target.value })}
        />
      </div>

      <div className="space-y-1.5">
        <Label className="text-[10px] uppercase tracking-wide text-muted-foreground">
          Do / Don’t (una por línea)
        </Label>
        <Textarea
          className="min-h-[72px] text-sm"
          value={doDontText}
          disabled={props.isSaving || props.isExtracting}
          placeholder={'Usar logo solo sobre fondo claro\nNo deformar tipografías'}
          onChange={(e) =>
            update({
              doDont: e.target.value
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }
        />
      </div>

      {variant === 'full' && props.onConfirm && props.onSkip && (
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-2">
            <Button
              type="button"
              variant="ghost"
              disabled={props.isSaving || props.isExtracting}
              onClick={props.onSkip}
            >
              Omitir
            </Button>
            {props.onReExtract && (
              <Button
                type="button"
                variant="outline"
                disabled={props.isSaving || props.isExtracting}
                onClick={props.onReExtract}
              >
                {props.isExtracting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                <span className="ml-2">Re-extraer</span>
              </Button>
            )}
          </div>
          <Button
            type="button"
            disabled={props.isSaving || props.isExtracting}
            onClick={() => props.onConfirm!(normalizeDraft(draft))}
          >
            {props.isSaving ? <Loader2 className="size-4 animate-spin" /> : null}
            <span className={props.isSaving ? 'ml-2' : ''}>Confirmar ADN</span>
          </Button>
        </div>
      )}

      {variant === 'inline' && props.onReExtract && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            disabled={props.isSaving || props.isExtracting}
            onClick={props.onReExtract}
          >
            {props.isExtracting ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <RefreshCw className="size-3" />
            )}
            <span className="ml-1.5">Re-analizar manual</span>
          </Button>
        </div>
      )}
    </div>
  );
}
