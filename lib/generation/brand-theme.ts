/**
 * Map BrandProfile → OpenMAIC SlideTheme (and font stack helpers).
 */

import type { SlideTheme } from '@openmaic/dsl';
import type { BrandProfile } from '@/lib/types/brand';

const OFFICE_DEFAULT_THEME: SlideTheme = {
  backgroundColor: '#ffffff',
  themeColors: ['#5b9bd5', '#ed7d31', '#a5a5a5', '#ffc000', '#4472c4'],
  fontColor: '#333333',
  fontName: 'Microsoft YaHei',
  outline: { color: '#d14424', width: 2, style: 'solid' },
  shadow: { h: 0, v: 0, blur: 10, color: '#000000' },
};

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
  if (!brand?.detected) return { ...OFFICE_DEFAULT_THEME, themeColors: [...OFFICE_DEFAULT_THEME.themeColors] };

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

export { OFFICE_DEFAULT_THEME };
