/**
 * Semantic theme token system, WCAG contrast engine, and Lime Grove theme definition.
 *
 * Single authoritative helper shared across the studio runtime, Visual Builder,
 * declarative components, and standalone HTML exports.
 *
 * Backward compatibility:
 * - Legacy themes carrying only `{ cream, black, orange, border, radius, shadow, pattern }`
 *   automatically normalize into the full 16-token semantic model via derived defaults.
 * - Legacy elements without explicit color roles continue to work; elements stamped with
 *   role `'fixed'` always preserve user-defined manual colors across theme switches.
 */

import { normalizeCustomPattern, normalizeLayoutGrid, type CustomPatternConfig, type LayoutGridConfig } from './patterns.ts';
import type {
  CanvasBackgroundConfig,
  DecorationLayerConfig,
  GeometryConfig,
  MotionConfig,
  TypographyConfig,
} from './themeStudio.ts';

export type PatternName =
  | 'dots'
  | 'lines'
  | 'cross'
  | 'diag'
  | 'iso'
  | 'checker'
  | 'ruled'
  | 'halo'
  | 'solid'
  | 'custom';

export const ALLOWED_PATTERNS: readonly PatternName[] = [
  'dots',
  'lines',
  'cross',
  'diag',
  'iso',
  'checker',
  'ruled',
  'halo',
  'solid',
  'custom',
];

export interface SemanticThemeTokens {
  background: string;
  surface: string;
  surfaceSoft: string;
  surfaceElevated: string;
  ink: string;
  muted: string;
  accent: string;
  accentHover: string;
  onAccent: string;
  border: string;
  borderStrong: string;
  success: string;
  warning: string;
  danger: string;
  selection: string;
  focusRing: string;
}

export type SemanticTokenKey = keyof SemanticThemeTokens;

export const SEMANTIC_TOKEN_KEYS: readonly SemanticTokenKey[] = [
  'background',
  'surface',
  'surfaceSoft',
  'surfaceElevated',
  'ink',
  'muted',
  'accent',
  'accentHover',
  'onAccent',
  'border',
  'borderStrong',
  'success',
  'warning',
  'danger',
  'selection',
  'focusRing',
];

export type ColorLinkRole =
  | 'background'
  | 'surface'
  | 'surface-soft'
  | 'surface-elevated'
  | 'ink'
  | 'muted'
  | 'accent'
  | 'accent-hover'
  | 'on-accent'
  | 'border'
  | 'border-strong'
  | 'success'
  | 'warning'
  | 'danger'
  | 'selection'
  | 'focus-ring'
  | 'transparent'
  | 'fixed'
  | '';

export type PaletteStyleId =
  | 'minimal'
  | 'professional'
  | 'vibrant'
  | 'pastel'
  | 'dark'
  | 'monochrome'
  | 'editorial';

export const ALLOWED_PALETTE_STYLES: readonly PaletteStyleId[] = [
  'minimal',
  'professional',
  'vibrant',
  'pastel',
  'dark',
  'monochrome',
  'editorial',
];

export interface PaletteGenerationConfig {
  primaryColor: string;
  style: PaletteStyleId;
  mode: 'light' | 'dark';
  seed: number;
}

export interface ThemeConfig {
  id?: string;
  name?: string;
  use?: string;
  /** Legacy core properties kept authoritative for existing decks & exports. */
  cream: string;
  black: string;
  orange: string;
  border: string;
  radius: number;
  shadow: number;
  pattern: PatternName;
  customPattern?: CustomPatternConfig;
  fx?: string;
  /** Extended semantic token overrides (partial on input; fully populated after normalize). */
  tokens: SemanticThemeTokens;
  /** Optional curated 6-color data-visualization palette for this theme. */
  vizPalette?: string[];
  /** Optional Theme Studio extensions (all safely validated, zero executable code). */
  lockedTokens?: SemanticTokenKey[];
  manualOverrides?: SemanticTokenKey[];
  paletteConfig?: PaletteGenerationConfig;
  canvas?: CanvasBackgroundConfig;
  layoutGrid?: LayoutGridConfig;
  decorations?: DecorationLayerConfig[];
  motion?: MotionConfig;
  typography?: TypographyConfig;
  geometry?: GeometryConfig;
  /** Marks a presentation-scoped Theme Studio theme (keeps editor workspace isolated). */
  themeStudio?: boolean;
}

export function normalizePaletteConfig(raw: unknown): PaletteGenerationConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const p = raw as Record<string, unknown>;
  if (!isValidHex(p.primaryColor)) return undefined;
  const style = ALLOWED_PALETTE_STYLES.includes(p.style as PaletteStyleId)
    ? (p.style as PaletteStyleId)
    : 'professional';
  const mode: 'light' | 'dark' = p.mode === 'dark' ? 'dark' : 'light';
  const rawSeed = Number(p.seed);
  const seed = Number.isFinite(rawSeed) ? Math.max(0, Math.min(999999, Math.round(rawSeed))) : 1;
  return {
    primaryColor: normalizeHex(p.primaryColor),
    style,
    mode,
    seed,
  };
}

export type PartialThemeInput = Partial<Omit<ThemeConfig, 'tokens' | 'pattern'>> & {
  pattern?: string;
  tokens?: Partial<Record<SemanticTokenKey, string>>;
};

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

const HEX3_RE = /^#([0-9a-f]{3})$/i;
const HEX6_RE = /^#([0-9a-f]{6})$/i;

export function normalizeHex(value: unknown, fallback = '#121212'): string {
  const s = String(value ?? '').trim();
  const m6 = s.match(HEX6_RE);
  if (m6) return `#${m6[1].toUpperCase()}`;
  const m3 = s.match(HEX3_RE);
  if (m3) {
    const [r, g, b] = m3[1].toUpperCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const fm6 = fallback.match(HEX6_RE);
  if (fm6) return `#${fm6[1].toUpperCase()}`;
  return '#121212';
}

export function isValidHex(value: unknown): value is string {
  const s = String(value ?? '').trim();
  return HEX6_RE.test(s) || HEX3_RE.test(s);
}

export function hexToRgb(hex: string): RgbColor {
  const norm = normalizeHex(hex, '#000000');
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clampByte = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map(v => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

export function contrastRatio(colorA: string, colorB: string): number {
  const lA = relativeLuminance(colorA);
  const lB = relativeLuminance(colorB);
  const light = Math.max(lA, lB);
  const dark = Math.min(lA, lB);
  return (light + 0.05) / (dark + 0.05);
}

export function mixHex(hexA: string, hexB: string, weightA: number): string {
  const w = Math.max(0, Math.min(1, weightA));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r * w + b.r * (1 - w),
    g: a.g * w + b.g * (1 - w),
    b: a.b * w + b.b * (1 - w),
  });
}

export function colorDistance(hexA: string, hexB: string): number {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
}

/**
 * Selects the highest-contrast readable foreground color from preferred theme inks,
 * falling back to pure dark or white if neither meets WCAG AA.
 */
export function pickAccessibleForeground(
  bgHex: string,
  candidates: string[] = [],
  minRatio = 4.5,
): string {
  const bg = normalizeHex(bgHex, '#F6FAF2');
  const pool = candidates.filter(isValidHex).map(c => normalizeHex(c));
  const defaults = ['#121212', '#000000', '#FFFFFF'];

  // Prefer the first theme-native candidate that cleanly passes minRatio.
  for (const cand of pool) {
    if (contrastRatio(cand, bg) >= minRatio) return cand;
  }

  let best = defaults[0];
  let bestRatio = -1;
  for (const cand of [...pool, ...defaults]) {
    const r = contrastRatio(cand, bg);
    if (r > bestRatio) {
      bestRatio = r;
      best = cand;
    }
  }
  return best;
}

export function ensureContrast(
  colorHex: string,
  bgHex: string,
  minRatio = 4.5,
  fallback = '#121212',
): string {
  const cur = normalizeHex(colorHex, fallback);
  const bg = normalizeHex(bgHex, '#FFFFFF');
  if (contrastRatio(cur, bg) >= minRatio) return cur;
  const target = relativeLuminance(bg) < 0.25 ? '#FFFFFF' : '#0F172A';
  for (const step of [0.85, 0.72, 0.58, 0.44, 0.3, 0.16]) {
    const cand = mixHex(cur, target, step);
    if (contrastRatio(cand, bg) >= minRatio) return cand;
  }
  return contrastRatio(target, bg) >= contrastRatio(fallback, bg) ? target : normalizeHex(fallback, target);
}

export function deriveMutedInk(inkHex: string, surfaceHex: string): string {
  const candidate = mixHex(inkHex, surfaceHex, 0.74);
  if (contrastRatio(candidate, surfaceHex) >= 4.5) return candidate;
  const stronger = mixHex(inkHex, surfaceHex, 0.86);
  if (contrastRatio(stronger, surfaceHex) >= 4.5) return stronger;
  return ensureContrast(inkHex, surfaceHex, 4.5, inkHex);
}

export function deriveHoverAccent(accentHex: string, surfaceHex: string): string {
  const darkSurface = relativeLuminance(surfaceHex) < 0.2;
  const lum = relativeLuminance(accentHex);
  // Light/bright accents darken subtly on hover; deep accents lift subtly.
  if (lum > 0.45) return mixHex(accentHex, '#182411', 0.88);
  return mixHex(accentHex, darkSurface ? '#FFFFFF' : '#000000', 0.86);
}

export function deriveAccentInk(accentHex: string, inkHex: string, surfaceHex: string): string {
  // Small text colored with the accent needs >= 4.5:1 against the surface.
  if (contrastRatio(accentHex, surfaceHex) >= 4.8) return normalizeHex(accentHex);
  const mixed = mixHex(accentHex, inkHex, 0.38);
  if (contrastRatio(mixed, surfaceHex) >= 4.8) return mixed;
  const deeper = mixHex(accentHex, inkHex, 0.2);
  if (contrastRatio(deeper, surfaceHex) >= 4.8) return deeper;
  return pickAccessibleForeground(surfaceHex, [inkHex], 4.8);
}

/**
 * Computes derived semantic tokens for any legacy or customized 4-color theme.
 */
export function deriveSemanticTokens(
  cream: string,
  black: string,
  orange: string,
  border: string,
  overrides?: Partial<Record<SemanticTokenKey, string>>,
): SemanticThemeTokens {
  const surface = normalizeHex(cream, '#FBF7F0');
  const ink = normalizeHex(black, '#121212');
  const accent = normalizeHex(orange, '#FF5500');
  const brd = normalizeHex(border, '#EAE3D5');
  const isDark = relativeLuminance(surface) < 0.2;

  const derived: SemanticThemeTokens = {
    background: mixHex(brd, surface, isDark ? 0.52 : 0.58),
    surface,
    surfaceSoft: mixHex(brd, surface, isDark ? 0.42 : 0.48),
    surfaceElevated: isDark ? mixHex('#FFFFFF', surface, 0.08) : mixHex('#FFFFFF', surface, 0.65),
    ink,
    muted: deriveMutedInk(ink, surface),
    accent,
    accentHover: deriveHoverAccent(accent, surface),
    onAccent: pickAccessibleForeground(accent, [ink, surface], 4.5),
    border: brd,
    borderStrong: mixHex(ink, brd, isDark ? 0.48 : 0.36),
    success: ensureContrast(isDark ? '#6EE7B7' : '#166534', surface, 4.5, isDark ? '#6EE7B7' : '#15803D'),
    warning: ensureContrast(isDark ? '#FCD34D' : '#92400E', surface, 4.5, isDark ? '#FBBF24' : '#92400E'),
    danger: ensureContrast(isDark ? '#FCA5A5' : '#B42318', surface, 4.5, isDark ? '#FCA5A5' : '#B91C1C'),
    selection: accent,
    focusRing: ensureContrast(
      contrastRatio(accent, surface) >= 3.2 ? accent : ink,
      surface,
      3.0,
      ink,
    ),
  };

  if (!overrides || typeof overrides !== 'object') return derived;

  const out: SemanticThemeTokens = { ...derived };
  for (const key of SEMANTIC_TOKEN_KEYS) {
    const val = overrides[key];
    if (isValidHex(val)) out[key] = normalizeHex(val);
  }
  return out;
}

/**
 * First-class Lime Grove theme definition matching the exact brand palette:
 * - Electric Lime:  #C7ED21 (primary accent)
 * - Forest Green:   #1E5B31 (primary text & dark structural elements)
 * - Deep Sage:      #316E52 (secondary text & accents)
 * - Soft Ivory:     #F6FAF2 (main surfaces)
 * - Pale Lime Mist: #EDF6DE (background & soft surfaces)
 * - Muted Sage:     #D4E2D2 (borders & separators)
 */
export const LIME_GROVE_THEME: ThemeConfig = Object.freeze({
  id: 'lime-grove',
  name: 'Lime Grove',
  use: 'Fresh editorial lime, forest green & ivory',
  cream: '#F6FAF2',
  black: '#1E5B31',
  orange: '#C7ED21',
  border: '#D4E2D2',
  radius: 14,
  shadow: 2,
  pattern: 'dots' as PatternName,
  tokens: Object.freeze({
    background: '#EDF6DE',
    surface: '#F6FAF2',
    surfaceSoft: '#EDF6DE',
    surfaceElevated: '#FBFDF8',
    ink: '#1E5B31',
    muted: '#316E52',
    accent: '#C7ED21',
    accentHover: '#B6DC16',
    onAccent: '#1E5B31',
    border: '#D4E2D2',
    borderStrong: '#8EAF8F',
    success: '#1E5B31',
    warning: '#7A5400',
    danger: '#A62D24',
    selection: '#C7ED21',
    focusRing: '#1E5B31',
  }),
  vizPalette: ['#5D8200', '#1E5B31', '#316E52', '#7BA018', '#4A6E3B', '#806614'],
}) as ThemeConfig;

export const SWISS_BRUTALIST_THEME: ThemeConfig = Object.freeze({
  id: 'swiss-brutalist',
  name: 'Swiss Brutalist',
  use: 'Bold workshop style',
  cream: '#FBF7F0',
  black: '#121212',
  orange: '#FF5500',
  border: '#EAE3D5',
  radius: 12,
  shadow: 4,
  pattern: 'dots' as PatternName,
  tokens: deriveSemanticTokens('#FBF7F0', '#121212', '#FF5500', '#EAE3D5', { onAccent: '#FFFFFF' }),
}) as ThemeConfig;

export const BUILTIN_THEME_PRESETS: readonly ThemeConfig[] = [
  SWISS_BRUTALIST_THEME,
  LIME_GROVE_THEME,
  resolveThemeConfig({
    id: 'academic-clean',
    name: 'Academic Clean',
    use: 'Lectures and research',
    cream: '#FFFFFF',
    black: '#1E293B',
    orange: '#2563EB',
    border: '#E2E8F0',
    radius: 10,
    shadow: 0,
    pattern: 'solid',
  }),
  resolveThemeConfig({
    id: 'editorial-warm',
    name: 'Editorial Warm',
    use: 'Stories and essays',
    cream: '#FAF6EF',
    black: '#292524',
    orange: '#B45309',
    border: '#E7DFD3',
    radius: 8,
    shadow: 2,
    pattern: 'solid',
  }),
  resolveThemeConfig({
    id: 'midnight-pitch',
    name: 'Midnight Pitch',
    use: 'Evening talks and demos',
    cream: '#0F172A',
    black: '#F8FAFC',
    orange: '#38BDF8',
    border: '#1E293B',
    radius: 14,
    shadow: 0,
    pattern: 'lines',
  }),
  resolveThemeConfig({
    id: 'sage-studio',
    name: 'Sage Studio',
    use: 'Wellbeing and nature',
    cream: '#F3F7F4',
    black: '#14261C',
    orange: '#15803D',
    border: '#D7E4DB',
    radius: 14,
    shadow: 3,
    pattern: 'dots',
  }),
];

/**
 * Normalizes any legacy or semantic theme input into a single authoritative ThemeConfig.
 */
export function resolveThemeConfig(
  raw: PartialThemeInput | null | undefined,
  fallback: PartialThemeInput = SWISS_BRUTALIST_THEME,
): ThemeConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const fb = fallback && typeof fallback === 'object' ? fallback : SWISS_BRUTALIST_THEME;

  // Allow matching preset ID when only partial data is supplied.
  const matchedPreset =
    src.id === LIME_GROVE_THEME.id || String(src.name || '').toLowerCase() === 'lime grove'
      ? LIME_GROVE_THEME
      : undefined;

  const baseCream = isValidHex(fb.cream) ? normalizeHex(fb.cream) : '#FBF7F0';
  const baseBlack = isValidHex(fb.black) ? normalizeHex(fb.black) : '#121212';
  const baseOrange = isValidHex(fb.orange) ? normalizeHex(fb.orange) : '#FF5500';
  const baseBorder = isValidHex(fb.border) ? normalizeHex(fb.border) : '#EAE3D5';

  const rawTokens = src.tokens && typeof src.tokens === 'object' ? src.tokens : undefined;
  const cream = isValidHex(src.cream)
    ? normalizeHex(src.cream)
    : isValidHex(rawTokens?.surface)
      ? normalizeHex(rawTokens!.surface)
      : matchedPreset?.cream ?? baseCream;
  const black = isValidHex(src.black)
    ? normalizeHex(src.black)
    : isValidHex(rawTokens?.ink)
      ? normalizeHex(rawTokens!.ink)
      : matchedPreset?.black ?? baseBlack;
  const orange = isValidHex(src.orange)
    ? normalizeHex(src.orange)
    : isValidHex(rawTokens?.accent)
      ? normalizeHex(rawTokens!.accent)
      : matchedPreset?.orange ?? baseOrange;
  const border = isValidHex(src.border)
    ? normalizeHex(src.border)
    : isValidHex(rawTokens?.border)
      ? normalizeHex(rawTokens!.border)
      : matchedPreset?.border ?? baseBorder;

  const matchesLimePalette =
    cream === LIME_GROVE_THEME.cream &&
    black === LIME_GROVE_THEME.black &&
    orange === LIME_GROVE_THEME.orange &&
    border === LIME_GROVE_THEME.border;

  const matchesOrangeAccent = orange === '#FF5500';
  const staleDarkOnOrange =
    matchesOrangeAccent &&
    !src.themeStudio &&
    (!rawTokens?.onAccent || (isValidHex(rawTokens.onAccent) && normalizeHex(rawTokens.onAccent) === '#121212'));
  const baseTokenOverrides = matchesLimePalette
    ? { ...LIME_GROVE_THEME.tokens, ...(rawTokens || {}) }
    : staleDarkOnOrange
      ? { ...(rawTokens || {}), onAccent: '#FFFFFF' }
      : rawTokens;

  // Always keep core tokens synchronized with cream/black/orange/border.
  const tokens = deriveSemanticTokens(cream, black, orange, border, {
    ...baseTokenOverrides,
    surface: cream,
    ink: black,
    accent: orange,
    border,
  });

  // Ensure accessible onAccent even if caller passed an unreadable override.
  if (contrastRatio(tokens.onAccent, tokens.accent) < 3.0) {
    tokens.onAccent = pickAccessibleForeground(tokens.accent, [tokens.ink, tokens.surface], 4.5);
  }

  const rawRadius = Number(src.radius);
  const rawShadow = Number(src.shadow);
  const radius = Number.isFinite(rawRadius) ? Math.max(0, Math.min(64, rawRadius)) : (fb.radius ?? 12);
  const shadow = Number.isFinite(rawShadow) ? Math.max(0, Math.min(32, rawShadow)) : (fb.shadow ?? 4);
  const pat = ALLOWED_PATTERNS.includes(src.pattern as PatternName)
    ? (src.pattern as PatternName)
    : ALLOWED_PATTERNS.includes(fb.pattern as PatternName)
      ? (fb.pattern as PatternName)
      : 'dots';

  const id =
    typeof src.id === 'string' && src.id.trim()
      ? src.id.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 48)
      : matchesLimePalette
        ? LIME_GROVE_THEME.id
        : undefined;

  const out: ThemeConfig = {
    ...(id ? { id } : {}),
    ...(typeof src.name === 'string' && src.name.trim() ? { name: src.name.trim().slice(0, 80) } : {}),
    ...(typeof src.use === 'string' && src.use.trim() ? { use: src.use.trim().slice(0, 120) } : {}),
    ...(typeof src.fx === 'string' && src.fx.trim() ? { fx: src.fx.trim().slice(0, 40) } : {}),
    cream,
    black,
    orange,
    border,
    radius,
    shadow,
    pattern: pat,
    tokens,
  };

  if (src.customPattern || pat === 'custom') {
    out.customPattern = normalizeCustomPattern(src.customPattern || { color: black });
  }

  if (Array.isArray(src.vizPalette) && src.vizPalette.length >= 4 && src.vizPalette.every(isValidHex)) {
    out.vizPalette = src.vizPalette.slice(0, 6).map(c => normalizeHex(c));
  } else if (matchesLimePalette && LIME_GROVE_THEME.vizPalette) {
    out.vizPalette = [...LIME_GROVE_THEME.vizPalette];
  }

  if (Array.isArray(src.lockedTokens)) {
    const validLocks = src.lockedTokens.filter((k): k is SemanticTokenKey => SEMANTIC_TOKEN_KEYS.includes(k as SemanticTokenKey));
    if (validLocks.length) out.lockedTokens = Array.from(new Set(validLocks));
  }
  if (Array.isArray(src.manualOverrides)) {
    const validOverrides = src.manualOverrides.filter((k): k is SemanticTokenKey => SEMANTIC_TOKEN_KEYS.includes(k as SemanticTokenKey));
    if (validOverrides.length) out.manualOverrides = Array.from(new Set(validOverrides));
  }
  if (src.paletteConfig) {
    const pc = normalizePaletteConfig(src.paletteConfig);
    if (pc) out.paletteConfig = pc;
  }
  if (src.canvas && typeof src.canvas === 'object') {
    out.canvas = JSON.parse(JSON.stringify(src.canvas)) as CanvasBackgroundConfig;
  }
  if (src.layoutGrid && typeof src.layoutGrid === 'object') {
    out.layoutGrid = normalizeLayoutGrid(src.layoutGrid);
  }
  if (Array.isArray(src.decorations)) {
    out.decorations = JSON.parse(JSON.stringify(src.decorations)) as DecorationLayerConfig[];
  }
  if (src.motion && typeof src.motion === 'object') {
    out.motion = JSON.parse(JSON.stringify(src.motion)) as MotionConfig;
  }
  if (src.typography && typeof src.typography === 'object') {
    out.typography = JSON.parse(JSON.stringify(src.typography)) as TypographyConfig;
  }
  if (src.geometry && typeof src.geometry === 'object') {
    out.geometry = JSON.parse(JSON.stringify(src.geometry)) as GeometryConfig;
  }
  if (src.themeStudio) {
    out.themeStudio = true;
  }

  return out;
}

/**
 * Generates a theme-coherent, WCAG-checked 6-color data visualization palette.
 */
export function computeSemanticVizPalette(theme: ThemeConfig): string[] {
  const bg = theme.tokens.surface;
  const fg = theme.tokens.ink;
  const accent = theme.tokens.accent;
  const dark = relativeLuminance(bg) < 0.25;

  // Curated theme palette (e.g. Lime Grove botanical editorial range).
  if (theme.vizPalette && theme.vizPalette.length >= 6) {
    return theme.vizPalette.slice(0, 6).map(c => ensureContrast(c, bg, 3.2, fg));
  }

  const s1 = ensureContrast(accent, bg, 3.2, dark ? '#FF7A33' : '#FF5500');
  const rawS2 = dark ? mixHex(fg, '#38BDF8', 0.42) : fg;
  const s2 = ensureContrast(rawS2, bg, 3.8, dark ? '#E2E8F0' : '#121212');
  const rawBlue = dark ? '#60A5FA' : '#2563EB';
  const rawAlt = dark ? '#F472B6' : '#DB2777';
  const s3 = ensureContrast(colorDistance(s1, rawBlue) < 75 ? rawAlt : rawBlue, bg, 3.2, rawAlt);
  const rawGreen = dark ? '#34D399' : '#16A34A';
  const s4 = ensureContrast(
    colorDistance(s1, rawGreen) < 75 ? (dark ? '#FB923C' : '#EA580C') : rawGreen,
    bg,
    3.2,
    rawGreen,
  );
  const s5 = ensureContrast(dark ? '#FBBF24' : '#B45309', bg, 3.2, '#FBBF24');
  const s6 = ensureContrast(dark ? '#C084FC' : '#7C3AED', bg, 3.2, '#C084FC');
  return [s1, s2, s3, s4, s5, s6];
}

/**
 * Produces the authoritative map of CSS custom properties for `document.documentElement`.
 * Emits both legacy Builder-Hall CSS variables and the 16 extended semantic variables.
 */
export function themeToCssVars(rawTheme: PartialThemeInput | ThemeConfig): Record<string, string> {
  const cfg = resolveThemeConfig(rawTheme);
  const t = cfg.tokens;
  const isDark = relativeLuminance(t.surface) < 0.2;

  const accentInk = deriveAccentInk(t.accent, t.ink, t.surface);
  const onAccent = t.onAccent;
  const onAccentInk = pickAccessibleForeground(accentInk, [t.surface, t.ink], 4.5);
  const accentOnObsidian =
    contrastRatio(t.accent, t.ink) >= 4.5
      ? t.accent
      : contrastRatio(mixHex(t.accent, t.surface, 0.55), t.ink) >= 4.5
        ? mixHex(t.accent, t.surface, 0.55)
        : t.surface;
  const codeAccent =
    contrastRatio(t.accent, '#121212') >= 4.5
      ? t.accent
      : contrastRatio(mixHex(t.accent, '#FFFFFF', 0.55), '#121212') >= 4.5
        ? mixHex(t.accent, '#FFFFFF', 0.55)
        : '#FBF7F0';

  // For filled primary buttons: keep the true vibrant accent whenever `onAccent` achieves >= 3.0:1 UI contrast,
  // e.g. #FF5500 with bright #FFFFFF text (~3.21:1) and Electric Lime #C7ED21 with Forest Green #1E5B31 (~6.00:1).
  const accentFillOk = contrastRatio(t.accent, onAccent) >= 3.0;
  const presentBg = accentFillOk ? t.accent : accentInk;
  const presentFg = accentFillOk ? onAccent : onAccentInk;
  const presentBorder = contrastRatio(t.ink, t.surface) >= 3 ? t.ink : t.borderStrong;

  const viz = computeSemanticVizPalette(cfg);
  const vars: Record<string, string> = {
    // Legacy studio CSS vars (preserved for full backward compatibility)
    '--bg-cream': t.surface,
    '--ink-black': t.ink,
    '--accent-orange': t.accent,
    '--surface-border': t.border,
    '--surface-soft': t.surfaceSoft,
    '--ink-muted': t.muted,
    '--card-radius': `${cfg.radius}px`,
    '--card-shadow': `${cfg.shadow}px`,
    '--accent-orange-ink': accentInk,
    '--on-accent': onAccent,
    '--on-accent-ink': onAccentInk,
    '--accent-on-obsidian': accentOnObsidian,
    '--code-accent': codeAccent,
    '--danger-ink': t.danger,
    '--success-ink': t.success,
    '--warning-ink': t.warning,
    '--present-button-bg': presentBg,
    '--present-button-fg': presentFg,
    '--present-button-border': presentBorder,
    '--accent-fill-bg': presentBg,
    '--accent-fill-fg': presentFg,
    '--accent-fill-hover': accentFillOk ? t.accentHover : mixHex(accentInk, t.ink, 0.85),

    // Extended semantic theme tokens
    '--theme-bg': t.background,
    '--theme-surface': t.surface,
    '--theme-surface-soft': t.surfaceSoft,
    '--theme-surface-elevated': t.surfaceElevated,
    '--theme-ink': t.ink,
    '--theme-muted': t.muted,
    '--theme-accent': t.accent,
    '--theme-accent-hover': t.accentHover,
    '--theme-on-accent': t.onAccent,
    '--theme-border': t.border,
    '--theme-border-strong': t.borderStrong,
    '--theme-success': t.success,
    '--theme-warning': t.warning,
    '--theme-danger': t.danger,
    '--theme-selection': t.selection,
    '--theme-focus-ring': t.focusRing,
    '--theme-is-dark': isDark ? '1' : '0',
  };

  viz.forEach((col, idx) => {
    vars[`--viz-series-${idx + 1}`] = col;
  });

  return vars;
}

/**
 * Resolves a semantic role name to a concrete hex color from a normalized ThemeConfig.
 */
export function resolveSemanticColorHex(
  role: ColorLinkRole | string | undefined,
  rawTheme: PartialThemeInput | ThemeConfig | null | undefined,
  fallbackHex = '#121212',
): string {
  const t = resolveThemeConfig(rawTheme).tokens;
  switch (role) {
    case 'background':
      return t.background;
    case 'surface':
      return t.surface;
    case 'surface-soft':
      return t.surfaceSoft;
    case 'surface-elevated':
      return t.surfaceElevated;
    case 'ink':
      return t.ink;
    case 'muted':
      return t.muted;
    case 'accent':
      return t.accent;
    case 'accent-hover':
      return t.accentHover;
    case 'on-accent':
      return t.onAccent;
    case 'border':
      return t.border;
    case 'border-strong':
      return t.borderStrong;
    case 'success':
      return t.success;
    case 'warning':
      return t.warning;
    case 'danger':
      return t.danger;
    case 'selection':
      return t.selection;
    case 'focus-ring':
      return t.focusRing;
    case 'transparent':
      return 'transparent';
    case 'fixed':
    default:
      return fallbackHex;
  }
}

/**
 * Maps a slide/element color value during a theme preset switch while strictly
 * preserving manual user overrides (`role === 'fixed'`).
 */
export function mapElementColorWithRole(
  value: string | undefined,
  role: ColorLinkRole | undefined,
  prevTheme: PartialThemeInput | ThemeConfig,
  nextTheme: PartialThemeInput | ThemeConfig,
): string | undefined {
  if (role === 'fixed') return value;
  if (role === 'transparent') return value;

  const nextCfg = resolveThemeConfig(nextTheme);
  if (role) {
    return resolveSemanticColorHex(role, nextCfg, value || nextCfg.tokens.ink);
  }

  // Legacy compatibility: when no explicit role is recorded yet, only migrate
  // exact matches to the previous theme's core/semantic palette tokens.
  if (typeof value !== 'string' || !isValidHex(value)) return value;
  const prevCfg = resolveThemeConfig(prevTheme);
  const up = normalizeHex(value);
  const pt = prevCfg.tokens;
  const nt = nextCfg.tokens;

  if (up === normalizeHex(prevCfg.cream)) return nt.surface;
  if (up === normalizeHex(prevCfg.black)) return nt.ink;
  if (up === normalizeHex(prevCfg.orange)) return nt.accent;
  if (up === normalizeHex(prevCfg.border)) return nt.border;
  if (up === pt.surfaceSoft) return nt.surfaceSoft;
  if (up === pt.surfaceElevated) return nt.surfaceElevated;
  if (up === pt.background) return nt.background;
  if (up === pt.muted) return nt.muted;
  if (up === pt.borderStrong) return nt.borderStrong;
  if (up === pt.onAccent) return nt.onAccent;
  return value;
}

/**
 * Infers a semantic theme role for an existing hex color only when creating/normalizing
 * a theme-linked element. Does NOT guess fixed user colors outside the exact theme tokens.
 */
export function inferSemanticRoleFromTheme(
  value: string | undefined,
  theme: PartialThemeInput | ThemeConfig | null | undefined,
): ColorLinkRole {
  if (!value || value === 'transparent') return 'transparent';
  if (!isValidHex(value)) return '';
  const cfg = resolveThemeConfig(theme);
  const up = normalizeHex(value);
  const t = cfg.tokens;
  if (up === t.surface) return 'surface';
  if (up === t.surfaceSoft) return 'surface-soft';
  if (up === t.surfaceElevated) return 'surface-elevated';
  if (up === t.background) return 'background';
  if (up === t.ink) return 'ink';
  if (up === t.muted) return 'muted';
  if (up === t.accent) return 'accent';
  if (up === t.border) return 'border';
  if (up === t.borderStrong) return 'border-strong';
  if (up === t.onAccent) return 'on-accent';
  return '';
}

/**
 * Sanitizes a custom theme entry for safe localStorage persistence while preserving
 * all supported semantic tokens, radius, shadow, and pattern properties.
 */
export function serializeCustomThemeEntry(name: string, theme: PartialThemeInput | ThemeConfig): ThemeConfig {
  const cfg = resolveThemeConfig(theme);
  const cleanName = String(name || '').trim().slice(0, 80) || 'Custom Theme';
  return {
    id: cfg.id,
    name: cleanName,
    cream: cfg.cream,
    black: cfg.black,
    orange: cfg.orange,
    border: cfg.border,
    radius: cfg.radius,
    shadow: cfg.shadow,
    pattern: cfg.pattern,
    tokens: { ...cfg.tokens },
    ...(cfg.pattern === 'custom' && cfg.customPattern
      ? { customPattern: normalizeCustomPattern(cfg.customPattern) }
      : {}),
    ...(cfg.vizPalette ? { vizPalette: [...cfg.vizPalette] } : {}),
    ...(cfg.lockedTokens?.length ? { lockedTokens: [...cfg.lockedTokens] } : {}),
    ...(cfg.manualOverrides?.length ? { manualOverrides: [...cfg.manualOverrides] } : {}),
    ...(cfg.paletteConfig ? { paletteConfig: { ...cfg.paletteConfig } } : {}),
    ...(cfg.canvas ? { canvas: JSON.parse(JSON.stringify(cfg.canvas)) as CanvasBackgroundConfig } : {}),
    ...(cfg.layoutGrid ? { layoutGrid: normalizeLayoutGrid(cfg.layoutGrid) } : {}),
    ...(cfg.decorations ? { decorations: JSON.parse(JSON.stringify(cfg.decorations)) as DecorationLayerConfig[] } : {}),
    ...(cfg.motion ? { motion: JSON.parse(JSON.stringify(cfg.motion)) as MotionConfig } : {}),
    ...(cfg.typography ? { typography: JSON.parse(JSON.stringify(cfg.typography)) as TypographyConfig } : {}),
    ...(cfg.geometry ? { geometry: JSON.parse(JSON.stringify(cfg.geometry)) as GeometryConfig } : {}),
    ...(cfg.fx ? { fx: cfg.fx } : {}),
    ...(cfg.themeStudio ? { themeStudio: true } : {}),
  };
}

export const RESERVED_BUILTIN_THEME_IDS: ReadonlySet<string> = new Set(
  BUILTIN_THEME_PRESETS.map(p => String(p.id || '').toLowerCase()).filter(Boolean),
);

function sanitizeThemeIdCandidate(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

/**
 * Generates a guaranteed unique custom theme ID that never collides with
 * existing saved themes or reserved built-in preset IDs.
 */
export function generateUniqueThemeId(
  existingIds: Iterable<string>,
  preferredId?: unknown,
): string {
  const taken = new Set<string>(RESERVED_BUILTIN_THEME_IDS);
  for (const id of existingIds) {
    const clean = sanitizeThemeIdCandidate(id);
    if (clean) taken.add(clean);
  }
  const preferred = sanitizeThemeIdCandidate(preferredId);
  if (preferred && !taken.has(preferred)) return preferred;

  const base =
    preferred ||
    `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base.slice(0, 40)}-${suffix}`)) suffix += 1;
  return `${base.slice(0, 40)}-${suffix}`;
}

export interface CustomThemesReadResult<T extends PartialThemeInput = PartialThemeInput> {
  ok: boolean;
  raw: string | null;
  list: T[];
  repairNeeded: boolean;
  reason: 'ok' | 'malformed-json' | 'invalid-shape' | 'invalid-record';
  error: string | null;
}

export interface GuardedThemeMutationResult<T extends PartialThemeInput = PartialThemeInput> {
  ok: boolean;
  list: T[];
  saved?: T;
  removed?: T | null;
  duplicateNameCount?: number;
  reason:
    | 'ok'
    | 'malformed-json'
    | 'invalid-shape'
    | 'invalid-record'
    | 'uncommitted-repair'
    | 'stale-snapshot'
    | 'missing-id'
    | 'not-found'
    | 'ambiguous-id';
  message: string;
}

export type ThemeMutationIntent<T extends PartialThemeInput = PartialThemeInput> =
  | { type: 'create'; entry: T; expectedRaw?: string | null }
  | { type: 'update'; id: unknown; entry: T; expectedRaw?: string | null }
  | { type: 'delete'; id: unknown; expectedRaw?: string | null };

/**
 * Strict schema check for a single persisted custom theme record.
 * Never coerces or drops nameless/malformed records during validation.
 */
export function validateCustomThemeRecord(item: unknown): item is PartialThemeInput {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const rec = item as Record<string, unknown>;
  if (typeof rec.name !== 'string' || !rec.name.trim()) return false;
  if (rec.id !== undefined && typeof rec.id !== 'string') return false;
  return true;
}

/**
 * Repairs legacy saved-theme lists so every entry has a unique, non-reserved ID
 * without discarding any entry, field, or order.
 * Two-pass: reserves ALL existing valid distinct IDs first so generated repair IDs
 * can never collide with an ID owned by a later entry.
 */
export function normalizeSavedThemeEntries<T extends PartialThemeInput>(list: T[]): T[] {
  const arr = Array.isArray(list) ? list : [];
  const reservedExisting = new Set<string>(RESERVED_BUILTIN_THEME_IDS);
  for (const item of arr) {
    const cleanId = sanitizeThemeIdCandidate(item?.id);
    if (cleanId && !RESERVED_BUILTIN_THEME_IDS.has(cleanId)) {
      reservedExisting.add(cleanId);
    }
  }
  const assigned = new Set<string>(RESERVED_BUILTIN_THEME_IDS);
  return arr.map((item, idx) => {
    const cleanId = sanitizeThemeIdCandidate(item?.id);
    if (cleanId && !assigned.has(cleanId)) {
      assigned.add(cleanId);
      return cleanId === item.id ? item : { ...item, id: cleanId };
    }
    const slugName = sanitizeThemeIdCandidate(item?.name).slice(0, 24);
    const preferred = cleanId ? `${cleanId}-copy` : (slugName ? `legacy-${slugName}` : `legacy-${idx + 1}`);
    const taken = new Set<string>([...assigned, ...reservedExisting]);
    const nextId = generateUniqueThemeId(taken, preferred);
    assigned.add(nextId);
    return { ...item, id: nextId };
  });
}

/**
 * Validates the ENTIRE raw localStorage payload before any repair or write.
 * On malformed JSON, non-array shape, or any invalid/nameless record, returns
 * ok: false so callers leave original storage bytes completely untouched.
 */
export function parseAndValidateCustomThemesRaw<T extends PartialThemeInput = PartialThemeInput>(
  raw: string | null | undefined,
): CustomThemesReadResult<T> {
  const rawStr = raw === undefined ? null : raw;
  if (rawStr === null || rawStr === '') {
    return { ok: true, raw: rawStr, list: [], repairNeeded: false, reason: 'ok', error: null };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawStr);
  } catch {
    return {
      ok: false,
      raw: rawStr,
      list: [],
      repairNeeded: false,
      reason: 'malformed-json',
      error: 'Saved themes data is unreadable JSON. Original data was left untouched.',
    };
  }
  if (!Array.isArray(parsed)) {
    return {
      ok: false,
      raw: rawStr,
      list: [],
      repairNeeded: false,
      reason: 'invalid-shape',
      error: 'Saved themes data has an unexpected format. Original data was left untouched.',
    };
  }
  if (!parsed.every(validateCustomThemeRecord)) {
    return {
      ok: false,
      raw: rawStr,
      list: [],
      repairNeeded: false,
      reason: 'invalid-record',
      error: 'Saved themes contain an invalid or nameless record. Original data was left untouched.',
    };
  }
  const typed = parsed as T[];
  const normalized = normalizeSavedThemeEntries(typed);
  const repairNeeded =
    normalized.length === typed.length &&
    normalized.some((item, idx) => item.id !== typed[idx]?.id);
  return {
    ok: true,
    raw: rawStr,
    list: repairNeeded ? normalized : typed,
    repairNeeded,
    reason: 'ok',
    error: null,
  };
}

/**
 * Deletes strictly ONE saved custom theme record matching an exact, unique ID.
 * Never falls back to name or array index; rejects missing, unmatched, or ambiguous IDs.
 */
export function deleteSavedThemeEntry<T extends PartialThemeInput>(
  list: T[],
  target: { id?: unknown; name?: unknown; index?: number },
): { list: T[]; removed: T | null; reason?: 'missing-id' | 'not-found' | 'ambiguous-id' } {
  const arr = Array.isArray(list) ? list : [];
  const targetId = sanitizeThemeIdCandidate(target?.id);
  if (!targetId) return { list: arr.slice(), removed: null, reason: 'missing-id' };

  const idMatches: number[] = [];
  for (let i = 0; i < arr.length; i += 1) {
    if (sanitizeThemeIdCandidate(arr[i]?.id) === targetId) idMatches.push(i);
  }
  if (idMatches.length === 0) return { list: arr.slice(), removed: null, reason: 'not-found' };
  if (idMatches.length > 1) return { list: arr.slice(), removed: null, reason: 'ambiguous-id' };

  const next = arr.slice();
  const [removed] = next.splice(idMatches[0], 1);
  return { list: next, removed: removed ?? null };
}

/**
 * Inserts or updates a saved custom theme strictly by unique ID (NEVER by name).
 * Renaming Theme B to Theme A always preserves original Theme A intact.
 */
export function upsertSavedThemeById<T extends PartialThemeInput>(
  existingList: T[],
  entry: T,
): { list: T[]; saved: T; updatedExisting: boolean; duplicateNameCount: number } {
  const normalized = normalizeSavedThemeEntries(existingList);
  const cleanId = sanitizeThemeIdCandidate(entry?.id);
  const matchIdx =
    cleanId && !RESERVED_BUILTIN_THEME_IDS.has(cleanId)
      ? normalized.findIndex(item => sanitizeThemeIdCandidate(item?.id) === cleanId)
      : -1;

  const targetName = String(entry?.name || '').trim().toLowerCase();
  const duplicateNameCount = normalized.filter(
    (item, idx) => idx !== matchIdx && String(item?.name || '').trim().toLowerCase() === targetName,
  ).length;

  let saved: T;
  let list: T[];
  let updatedExisting = false;
  if (matchIdx >= 0) {
    saved = { ...entry, id: cleanId };
    list = normalized.slice();
    list[matchIdx] = saved;
    updatedExisting = true;
  } else {
    const otherIds = normalized.map(item => String(item?.id || ''));
    const nextId = generateUniqueThemeId(otherIds, cleanId || undefined);
    saved = { ...entry, id: nextId };
    list = [...normalized, saved];
  }
  return { list, saved, updatedExisting, duplicateNameCount };
}

/**
 * Shared optimistic-concurrency write guard for saved custom theme mutations.
 * Re-validates the full raw storage string, blocks edits over invalid or uncommitted
 * repairs, distinguishes intentional creation from updating a deleted record, and
 * rejects stale snapshots, missing IDs, and ambiguous targets without fallback.
 */
export function applyGuardedThemeMutation<T extends PartialThemeInput = PartialThemeInput>(
  storageRaw: string | null | undefined,
  intent: ThemeMutationIntent<T>,
): GuardedThemeMutationResult<T> {
  const parsed = parseAndValidateCustomThemesRaw<T>(storageRaw);
  if (!parsed.ok) {
    return {
      ok: false,
      list: [],
      reason: parsed.reason === 'ok' ? 'invalid-record' : parsed.reason,
      message: parsed.error || 'Saved themes cannot be modified right now.',
    };
  }
  if (parsed.repairNeeded) {
    return {
      ok: false,
      list: parsed.list,
      reason: 'uncommitted-repair',
      message: 'Legacy theme IDs have not been saved yet. Retry once browser storage is writable.',
    };
  }

  const currentList = parsed.list;
  const rawStr = parsed.raw ?? '';
  const hasExpected = intent.expectedRaw !== undefined;
  const expectedStr = intent.expectedRaw ?? '';

  if (intent.type === 'create') {
    const existingIds = currentList.map((x) => String(x?.id || ''));
    const nextId = generateUniqueThemeId(existingIds, intent.entry?.id);
    const saved = { ...intent.entry, id: nextId };
    if (!validateCustomThemeRecord(saved)) {
      return {
        ok: false,
        list: currentList,
        reason: 'invalid-record',
        message: 'Theme name is required before saving.',
      };
    }
    const targetName = String(saved.name || '').trim().toLowerCase();
    const duplicateNameCount = currentList.filter(
      (item) => String(item?.name || '').trim().toLowerCase() === targetName,
    ).length;
    return {
      ok: true,
      list: [...currentList, saved],
      saved,
      duplicateNameCount,
      reason: 'ok',
      message: 'Created theme.',
    };
  }

  if (hasExpected && expectedStr !== rawStr) {
    return {
      ok: false,
      list: currentList,
      reason: 'stale-snapshot',
      message: 'Saved themes changed in another tab. Please review the refreshed list and try again.',
    };
  }

  if (intent.type === 'delete') {
    const del = deleteSavedThemeEntry(currentList, { id: intent.id });
    if (!del.removed) {
      return {
        ok: false,
        list: currentList,
        reason: del.reason || 'not-found',
        message:
          del.reason === 'ambiguous-id'
            ? 'Multiple themes share this ID. Resolve duplicates before deleting.'
            : 'That theme was already changed or removed. Please review the refreshed list.',
      };
    }
    return {
      ok: true,
      list: del.list,
      removed: del.removed,
      reason: 'ok',
      message: 'Deleted theme.',
    };
  }

  // intent.type === 'update'
  const targetId = sanitizeThemeIdCandidate(intent.id);
  if (!targetId) {
    return {
      ok: false,
      list: currentList,
      reason: 'missing-id',
      message: 'Theme ID is missing. Save as a new theme instead.',
    };
  }
  const matches: number[] = [];
  for (let i = 0; i < currentList.length; i += 1) {
    if (sanitizeThemeIdCandidate(currentList[i]?.id) === targetId) matches.push(i);
  }
  if (matches.length === 0) {
    return {
      ok: false,
      list: currentList,
      reason: 'not-found',
      message: 'That saved theme no longer exists (it may have been deleted in another tab). Review your draft and save as a new copy if you want to keep it.',
    };
  }
  if (matches.length > 1) {
    return {
      ok: false,
      list: currentList,
      reason: 'ambiguous-id',
      message: 'Multiple themes share this ID. Changes were cancelled to prevent overwriting the wrong theme.',
    };
  }
  const saved = { ...intent.entry, id: targetId };
  if (!validateCustomThemeRecord(saved)) {
    return {
      ok: false,
      list: currentList,
      reason: 'invalid-record',
      message: 'Theme name is required before saving.',
    };
  }
  const next = currentList.slice();
  next[matches[0]] = saved;
  const targetName = String(saved.name || '').trim().toLowerCase();
  const duplicateNameCount = currentList.filter(
    (item, idx) => idx !== matches[0] && String(item?.name || '').trim().toLowerCase() === targetName,
  ).length;
  return {
    ok: true,
    list: next,
    saved,
    duplicateNameCount,
    reason: 'ok',
    message: 'Updated theme.',
  };
}


