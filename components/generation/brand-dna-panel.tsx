'use client';

import { useEffect, useState } from 'react';
import { Loader2, Palette, RefreshCw } from 'lucide-react';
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

export function BrandDnaPanel(props: {
  value: BrandProfile;
  onChange: (next: BrandProfile) => void;
  onConfirm: (next: BrandProfile) => void;
  onSkip: () => void;
  onReExtract?: () => void;
  isExtracting?: boolean;
  isSaving?: boolean;
  className?: string;
  title?: string;
  description?: string;
}) {
  const [draft, setDraft] = useState<BrandProfile>(props.value);

  useEffect(() => {
    setDraft(props.value);
  }, [props.value]);

  const update = (patch: Partial<BrandProfile>) => {
    const next = { ...draft, ...patch, detected: true };
    setDraft(next);
    props.onChange(next);
  };

  const doDontText = (draft.doDont || []).join('\n');

  return (
    <div
      className={cn(
        'mx-auto w-full max-w-2xl space-y-5 rounded-3xl border border-border/50 bg-card/90 p-6 text-left shadow-lg backdrop-blur-xl md:p-8',
        props.className,
      )}
    >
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

      <div className="grid gap-4 sm:grid-cols-2">
        <ColorField
          label="Primario"
          value={draft.primaryColor || '#5B9BD5'}
          disabled={props.isSaving}
          onChange={(primaryColor) => update({ primaryColor })}
        />
        <ColorField
          label="Secundario"
          value={draft.secondaryColor || '#ED7D31'}
          disabled={props.isSaving}
          onChange={(secondaryColor) => update({ secondaryColor })}
        />
        <ColorField
          label="Acento"
          value={draft.accentColor || '#FFC000'}
          disabled={props.isSaving}
          onChange={(accentColor) => update({ accentColor })}
        />
        <ColorField
          label="Fondo"
          value={draft.backgroundColor || '#FFFFFF'}
          disabled={props.isSaving}
          onChange={(backgroundColor) => update({ backgroundColor })}
        />
        <ColorField
          label="Texto"
          value={draft.fontColor || '#333333'}
          disabled={props.isSaving}
          onChange={(fontColor) => update({ fontColor })}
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
            disabled={props.isSaving}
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
            disabled={props.isSaving}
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
          disabled={props.isSaving}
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
          disabled={props.isSaving}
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
          disabled={props.isSaving}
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
          onClick={() =>
            props.onConfirm({
              ...draft,
              detected: true,
              primaryColor: normalizeHexColor(draft.primaryColor) || draft.primaryColor,
              secondaryColor: normalizeHexColor(draft.secondaryColor) || draft.secondaryColor,
              accentColor: normalizeHexColor(draft.accentColor) || draft.accentColor,
              backgroundColor: normalizeHexColor(draft.backgroundColor) || draft.backgroundColor,
              fontColor: normalizeHexColor(draft.fontColor) || draft.fontColor,
            })
          }
        >
          {props.isSaving ? <Loader2 className="size-4 animate-spin" /> : null}
          <span className={props.isSaving ? 'ml-2' : ''}>Confirmar ADN</span>
        </Button>
      </div>
    </div>
  );
}
