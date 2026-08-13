/**
 * Brand / visual identity profile extracted from uploaded brand manuals.
 * Package-local copy of lib/types/brand.ts — this package can't reach `@/lib/*`,
 * keep the two in sync by hand when the brand shape changes.
 */

/** Default palette shown in the inline editor before the user or extract fills values. */
export const DEFAULT_BRAND_PROFILE: BrandProfile = {
  detected: false,
  primaryColor: '#5B9BD5',
  secondaryColor: '#ED7D31',
  accentColor: '#FFC000',
  backgroundColor: '#FFFFFF',
  fontColor: '#333333',
};

/** True when the user or extract has set a brand worth applying to generation. */
export function isBrandProfileConfigured(brand?: BrandProfile | null): boolean {
  if (!brand) return false;
  if (brand.detected) return true;

  const d = DEFAULT_BRAND_PROFILE;
  const norm = (c?: string) => normalizeHexColor(c)?.toUpperCase();
  return Boolean(
    brand.logoUrl?.trim() ||
      brand.logoNotes?.trim() ||
      brand.fontHeading?.trim() ||
      brand.fontBody?.trim() ||
      brand.tone?.trim() ||
      brand.promptSummary?.trim() ||
      (brand.doDont?.length ?? 0) > 0 ||
      (brand.primaryColor && norm(brand.primaryColor) !== norm(d.primaryColor)) ||
      (brand.secondaryColor && norm(brand.secondaryColor) !== norm(d.secondaryColor)) ||
      (brand.accentColor && norm(brand.accentColor) !== norm(d.accentColor)) ||
      (brand.backgroundColor && norm(brand.backgroundColor) !== norm(d.backgroundColor)) ||
      (brand.fontColor && norm(brand.fontColor) !== norm(d.fontColor)),
  );
}

export interface BrandProfile {
  /** True when a brand manual / style guide was detected (or user-confirmed). */
  detected: boolean;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  backgroundColor?: string;
  fontColor?: string;
  /** Preferred heading font; mapped to a web-safe stack when applied. */
  fontHeading?: string;
  fontBody?: string;
  logoNotes?: string;
  /** Optional logo URL if present in docs. */
  logoUrl?: string;
  doDont?: string[];
  /** Tone of voice for copy (formal, close, etc.). */
  tone?: string;
  /** Short free-text constraints for prompts. */
  promptSummary?: string;
  /** Extra hexes found in the corpus (for UI / fallbacks). */
  sampleHexes?: string[];
}

/** Normalize color strings to `#RRGGBB` uppercase, or undefined if invalid. */
export function normalizeHexColor(value?: string | null): string | undefined {
  if (!value || typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;

  const hex3 = /^#([0-9a-fA-F]{3})$/.exec(raw);
  if (hex3) {
    return `#${hex3[1]
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase()}`;
  }

  const hex6 = /^#([0-9a-fA-F]{6})$/.exec(raw);
  if (hex6) return `#${hex6[1].toUpperCase()}`;

  const hexBare = /^([0-9a-fA-F]{6})$/.exec(raw);
  if (hexBare) return `#${hexBare[1].toUpperCase()}`;

  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(raw);
  if (rgb) {
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, Number(n)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
    return `#${toHex(rgb[1])}${toHex(rgb[2])}${toHex(rgb[3])}`;
  }

  return undefined;
}

export function formatBrandProfileForPrompt(brand?: BrandProfile | null): string {
  if (!brand || !isBrandProfileConfigured(brand)) return '';
  const lines: string[] = ['## Brand & visual identity (must follow)'];
  if (brand.primaryColor) lines.push(`- Primary color: ${brand.primaryColor}`);
  if (brand.secondaryColor) lines.push(`- Secondary color: ${brand.secondaryColor}`);
  if (brand.accentColor) lines.push(`- Accent color: ${brand.accentColor}`);
  if (brand.backgroundColor) lines.push(`- Background: ${brand.backgroundColor}`);
  if (brand.fontColor) lines.push(`- Text color: ${brand.fontColor}`);
  if (brand.fontHeading) lines.push(`- Heading font: ${brand.fontHeading}`);
  if (brand.fontBody) lines.push(`- Body font: ${brand.fontBody}`);
  if (brand.tone) lines.push(`- Tone of voice: ${brand.tone}`);
  if (brand.logoNotes) lines.push(`- Logo usage: ${brand.logoNotes}`);
  if (brand.logoUrl) lines.push(`- Logo URL: ${brand.logoUrl}`);
  if (brand.doDont?.length) {
    lines.push('- Do / Don’t:');
    for (const item of brand.doDont.slice(0, 8)) lines.push(`  - ${item}`);
  }
  if (brand.promptSummary) lines.push(`- Summary: ${brand.promptSummary}`);
  if (brand.logoUrl) {
    lines.push(
      '- On the orientation cover (scene 00), place the brand logo prominently (top area). Use the provided logo asset; do not substitute a generic icon.',
    );
  }
  lines.push(
    'Use these colors and tone in slide backgrounds, shapes, accents, and copy. Do not invent competing brand colors.',
  );
  return `${lines.join('\n')}\n`;
}

/** Hex tokens for prompt templates (fall back to Office defaults). */
export function brandPromptColorVars(brand?: BrandProfile | null): {
  brandPrimary: string;
  brandSecondary: string;
  brandAccent: string;
  brandBackground: string;
  brandFontColor: string;
} {
  const active = brand && isBrandProfileConfigured(brand);
  return {
    brandPrimary: active && brand?.primaryColor ? brand.primaryColor : '#5B9BD5',
    brandSecondary: active && brand?.secondaryColor ? brand.secondaryColor : '#ED7D31',
    brandAccent: active && brand?.accentColor ? brand.accentColor : '#FFC000',
    brandBackground: active && brand?.backgroundColor ? brand.backgroundColor : '#FFFFFF',
    brandFontColor: active && brand?.fontColor ? brand.fontColor : '#333333',
  };
}
