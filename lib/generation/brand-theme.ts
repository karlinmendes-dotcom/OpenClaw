/**
 * Map BrandProfile → OpenMAIC SlideTheme (and font stack helpers).
 */

import type { PPTElement, SlideTheme } from '@openmaic/dsl';
import type { BrandProfile } from '@/lib/types/brand';
import { isBrandProfileConfigured, normalizeHexColor } from '@/lib/types/brand';
import { nanoid } from 'nanoid';

const OFFICE_DEFAULT_THEME: SlideTheme = {
  backgroundColor: '#ffffff',
  themeColors: ['#5b9bd5', '#ed7d31', '#a5a5a5', '#ffc000', '#4472c4'],
  fontColor: '#333333',
  fontName: 'Microsoft YaHei',
  outline: { color: '#d14424', width: 2, style: 'solid' },
  shadow: { h: 0, v: 0, blur: 10, color: '#000000' },
};

/** Generic Office / prompt-example fills the LLM tends to copy. */
const GENERIC_ACCENT_HEX = new Set(
  ['#5B9BD5', '#4472C4', '#ED7D31', '#FFC000', '#A5A5A5', '#D14424'].map((c) => c.toUpperCase()),
);

const GENERIC_TEXT_HEX = new Set(['#333333', '#333', '#000000', '#000'].map((c) => c.toUpperCase()));

const GENERIC_BG_HEX = new Set(['#FFFFFF', '#FFF', '#FFFFFF'].map((c) => c.toUpperCase()));

function canonHex(value?: string): string | undefined {
  return normalizeHexColor(value)?.toUpperCase();
}

function rewriteInlineColors(html: string, from: Set<string>, to: string): string {
  return html.replace(/#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g, (match) => {
    const n = canonHex(match);
    return n && from.has(n) ? to : match;
  });
}

/** Map named brand fonts to CSS stacks that render reliably in the canvas. */
const FONT_STACKS: Record<string, string> = {
  arial: 'Arial, Helvetica, sans-serif',
  helvetica: 'Helvetica, Arial, sans-serif',
  'helvetica neue': 'Helvetica Neue, Helvetica, Arial, sans-serif',
  roboto: 'Roboto, Helvetica, Arial, sans-serif',
  montserrat: 'Montserrat, Helvetica, Arial, sans-serif',
  'open sans': '"Open Sans", Helvetica, Arial, sans-serif',
  lato: 'Lato, Helvetica, Arial, sans-serif',
  poppins: 'Poppins, Helvetica, Arial, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif',
  'times new roman': '"Times New Roman", Times, serif',
  'microsoft yahei': 'Microsoft YaHei, "PingFang SC", sans-serif',
  inter: 'Inter, Helvetica, Arial, sans-serif',
};

function resolveFontStack(name?: string): string | undefined {
  if (!name?.trim()) return undefined;
  const key = name.trim().toLowerCase();
  if (FONT_STACKS[key]) return FONT_STACKS[key];
  // Keep the requested name first; fall back to system sans.
  return `"${name.trim()}", Helvetica, Arial, sans-serif`;
}

function isHexColor(value?: string): value is string {
  return !!value && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value.trim());
}

export function slideThemeFromBrand(brand?: BrandProfile | null): SlideTheme {
  if (!brand || !isBrandProfileConfigured(brand)) {
    return { ...OFFICE_DEFAULT_THEME, themeColors: [...OFFICE_DEFAULT_THEME.themeColors] };
  }

  const primary = isHexColor(brand.primaryColor) ? brand.primaryColor : OFFICE_DEFAULT_THEME.themeColors[0];
  const secondary = isHexColor(brand.secondaryColor)
    ? brand.secondaryColor
    : OFFICE_DEFAULT_THEME.themeColors[1];
  const accent = isHexColor(brand.accentColor) ? brand.accentColor : OFFICE_DEFAULT_THEME.themeColors[3];
  const background = isHexColor(brand.backgroundColor)
    ? brand.backgroundColor
    : OFFICE_DEFAULT_THEME.backgroundColor;
  const fontColor = isHexColor(brand.fontColor) ? brand.fontColor : OFFICE_DEFAULT_THEME.fontColor;
  const fontName =
    resolveFontStack(brand.fontHeading) ||
    resolveFontStack(brand.fontBody) ||
    OFFICE_DEFAULT_THEME.fontName;

  return {
    backgroundColor: background,
    themeColors: [primary, secondary, accent, '#a5a5a5', primary],
    fontColor,
    fontName,
    outline: { color: primary, width: 2, style: 'solid' },
    shadow: { h: 0, v: 0, blur: 10, color: '#000000' },
  };
}

/**
 * When the LLM ignores the brand brief and paints Office-blue / gray defaults,
 * rewrite those generic fills and text colors to the confirmed brand palette.
 */
export function applyBrandColorsToElements(
  elements: PPTElement[],
  brand?: BrandProfile | null,
): PPTElement[] {
  if (!brand || !isBrandProfileConfigured(brand)) return elements;

  const primary = canonHex(brand.primaryColor);
  const secondary = canonHex(brand.secondaryColor) || primary;
  const accent = canonHex(brand.accentColor) || secondary;
  const fontColor = canonHex(brand.fontColor);
  const background = canonHex(brand.backgroundColor);

  if (!primary && !fontColor && !background) return elements;

  return elements.map((el) => {
    const next = { ...el } as PPTElement & Record<string, unknown>;

    if ('fill' in next && typeof next.fill === 'string') {
      const fill = canonHex(next.fill);
      if (fill && GENERIC_ACCENT_HEX.has(fill) && primary) {
        next.fill = primary;
      } else if (fill && GENERIC_BG_HEX.has(fill) && background) {
        next.fill = background;
      }
    }

    if ('color' in next && typeof next.color === 'string') {
      const color = canonHex(next.color);
      if (color && GENERIC_ACCENT_HEX.has(color) && (accent || primary)) {
        next.color = accent || primary;
      } else if (color && GENERIC_TEXT_HEX.has(color) && fontColor) {
        next.color = fontColor;
      }
    }

    if ('defaultColor' in next && typeof next.defaultColor === 'string') {
      const dc = canonHex(next.defaultColor);
      if (dc && GENERIC_TEXT_HEX.has(dc) && fontColor) {
        next.defaultColor = fontColor;
      }
    }

    if ('content' in next && typeof next.content === 'string' && (primary || fontColor)) {
      let html = next.content as string;
      if (primary) html = rewriteInlineColors(html, GENERIC_ACCENT_HEX, primary);
      if (fontColor) html = rewriteInlineColors(html, GENERIC_TEXT_HEX, fontColor);
      next.content = html;
    }

    if ('themeColors' in next && Array.isArray(next.themeColors) && primary) {
      next.themeColors = [
        primary,
        secondary || primary,
        accent || primary,
        '#A5A5A5',
        primary,
      ];
    }

    return next as PPTElement;
  });
}

/** Image id the LLM uses when a brand logo is listed in assigned resources. */
export const BRAND_LOGO_IMAGE_ID = 'img_brand_logo';

/** Prepends the brand logo on orientation cover slides when a logo URL is stored. */
export function ensureBrandLogoOnIntro(
  elements: PPTElement[],
  brand?: BrandProfile | null,
  isIntro?: boolean,
): PPTElement[] {
  const logoUrl = brand?.logoUrl?.trim();
  if (!isIntro || !logoUrl || !isBrandProfileConfigured(brand)) return elements;

  const logoEl = {
    id: `image_${nanoid(8)}`,
    type: 'image',
    left: 60,
    top: 36,
    width: 160,
    height: 64,
    src: logoUrl,
    rotate: 0,
  } as PPTElement;

  const normalized = elements.map((el) => {
    if (el.type !== 'image') return el;
    const src = (el as { src?: string }).src;
    if (src !== logoUrl && src !== BRAND_LOGO_IMAGE_ID) return el;
    return {
      ...el,
      src: logoUrl,
      left: 60,
      top: 36,
      width: 160,
      height: 64,
      rotate: 0,
    } as PPTElement;
  });

  const hasBrandLogo = normalized.some(
    (el) => el.type === 'image' && (el as { src?: string }).src === logoUrl,
  );
  if (hasBrandLogo) return normalized;

  return [logoEl, ...normalized];
}

export { OFFICE_DEFAULT_THEME };
