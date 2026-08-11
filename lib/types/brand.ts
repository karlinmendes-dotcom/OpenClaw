/**
 * Brand / visual identity profile extracted from uploaded brand manuals.
 */

export interface BrandProfile {
  /** True when a brand manual / style guide was detected in the corpus. */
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
  doDont?: string[];
  /** Tone of voice for copy (formal, close, etc.). */
  tone?: string;
  /** Short free-text constraints for prompts. */
  promptSummary?: string;
}

export function formatBrandProfileForPrompt(brand?: BrandProfile | null): string {
  if (!brand?.detected) return '';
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
  if (brand.doDont?.length) {
    lines.push('- Do / Don’t:');
    for (const item of brand.doDont.slice(0, 8)) lines.push(`  - ${item}`);
  }
  if (brand.promptSummary) lines.push(`- Summary: ${brand.promptSummary}`);
  lines.push(
    'Use these colors and tone in slide backgrounds, shapes, accents, and copy. Do not invent competing brand colors.',
  );
  return `${lines.join('\n')}\n`;
}
