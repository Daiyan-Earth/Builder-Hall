/**
 * Builder Hall Theme Studio — authoritative declarative data model,
 * color harmony generator, WCAG contrast analyzer, canvas background renderer,
 * resolution-independent SVG decoration engine, trusted motion registry,
 * typography/geometry presets, and strict JSON import/export validator.
 *
 * Security invariants:
 * - Zero eval, zero new Function, zero arbitrary user CSS/keyframes.
 * - Background images allow only validated raster data URLs (png/jpeg/webp/gif)
 *   or safe http(s) URLs, never data:image/svg+xml.
 * - Rejects prototype-pollution keys (__proto__, constructor, prototype) including
 *   own keys produced by JSON.parse.
 */

import {
  contrastRatio,
  deriveSemanticTokens,
  generateUniqueThemeId,
  isValidHex,
  LIME_GROVE_THEME,
  mixHex,
  normalizeHex,
  pickAccessibleForeground,
  relativeLuminance,
  resolveSemanticColorHex,
  resolveThemeConfig,
  SEMANTIC_TOKEN_KEYS,
  type ColorLinkRole,
  type PartialThemeInput,
  type SemanticThemeTokens,
  type SemanticTokenKey,
  type ThemeConfig,
} from './theme.ts';
import { clamp, hexToRgba } from './sanitize.ts';
import { normalizeCustomPattern, normalizeLayoutGrid } from './patterns.ts';

/* ==========================================================================
   1. CONSTANTS & SHARED COORDINATE SYSTEM
   ========================================================================== */

export const THEME_EXPORT_FORMAT = 'builder-hall-theme' as const;
export const THEME_EXPORT_VERSION = 2 as const;

export const DECOR_STAGE_W = 1280;
export const DECOR_STAGE_H = 720;

export const MAX_DECORATIONS = 24;
export const MAX_GRADIENT_STOPS = 6;
export const MAX_LAYER_STOPS = 4;
export const MAX_BG_IMAGE_BYTES = 1_500_000; // ~1.5 MB base64 data URL cap
export const MAX_BG_IMAGE_DIM = 1920;
export const MAX_THEME_IMPORT_BYTES = 2_200_000;

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type HarmonyMode = 'auto' | 'complementary' | 'analogous' | 'monochromatic';
export const HARMONY_MODES: readonly HarmonyMode[] = [
  'auto',
  'complementary',
  'analogous',
  'monochromatic',
];

export interface GradientStop {
  color: string;
  colorRole?: ColorLinkRole;
  pos: number;
}

export type CanvasBgMode = 'solid' | 'gradient' | 'image';
export type CanvasGradientType = 'linear' | 'radial';
export type CanvasImageFit = 'cover' | 'contain';

export interface CanvasBackgroundConfig {
  mode: CanvasBgMode;
  solidColor: string;
  solidRole?: ColorLinkRole;
  gradientType: CanvasGradientType;
  angle: number;
  posX: number;
  posY: number;
  intensity: number;
  stops: GradientStop[];
  imageUrl: string;
  fit: CanvasImageFit;
  imagePosX: number;
  imagePosY: number;
  overlayColor: string;
  overlayOpacity: number;
  blur: number;
}

export const DECOR_CATEGORIES = ['geometric', 'organic', 'atmospheric', 'special'] as const;
export type DecorCategory = (typeof DECOR_CATEGORIES)[number];

export const DECOR_SHAPES = [
  // Geometric
  'circle',
  'ring',
  'arc',
  'square',
  'triangle',
  'diamond',
  'hexagon',
  'polygon',
  'line',
  // Organic
  'blob',
  'wave',
  'organic-shape',
  'botanical',
  // Atmospheric
  'glow-orb',
  'radial-glow',
  'light-spot',
  'light-ray',
  // Special
  'star',
  'sparkle',
  'particles',
  'corner-ornament',
  'border-frame',
  'constellation',
] as const;

export type DecorShape = (typeof DECOR_SHAPES)[number];

export interface DecorShapeMeta {
  shape: DecorShape;
  category: DecorCategory;
  label: string;
  defaultW: number;
  defaultH: number;
}

export const DECOR_LIBRARY: readonly DecorShapeMeta[] = [
  { shape: 'circle', category: 'geometric', label: 'Circle', defaultW: 24, defaultH: 42 },
  { shape: 'ring', category: 'geometric', label: 'Ring', defaultW: 28, defaultH: 49 },
  { shape: 'arc', category: 'geometric', label: 'Arc', defaultW: 32, defaultH: 56 },
  { shape: 'square', category: 'geometric', label: 'Square', defaultW: 22, defaultH: 39 },
  { shape: 'triangle', category: 'geometric', label: 'Triangle', defaultW: 24, defaultH: 42 },
  { shape: 'diamond', category: 'geometric', label: 'Diamond', defaultW: 22, defaultH: 39 },
  { shape: 'hexagon', category: 'geometric', label: 'Hexagon', defaultW: 24, defaultH: 42 },
  { shape: 'polygon', category: 'geometric', label: 'Polygon', defaultW: 28, defaultH: 48 },
  { shape: 'line', category: 'geometric', label: 'Line', defaultW: 40, defaultH: 6 },
  { shape: 'blob', category: 'organic', label: 'Gradient Blob', defaultW: 42, defaultH: 65 },
  { shape: 'wave', category: 'organic', label: 'Curved Wave', defaultW: 108, defaultH: 30 },
  { shape: 'organic-shape', category: 'organic', label: 'Organic Pebble', defaultW: 36, defaultH: 56 },
  { shape: 'botanical', category: 'organic', label: 'Botanical Leaf', defaultW: 26, defaultH: 50 },
  { shape: 'glow-orb', category: 'atmospheric', label: 'Glow Orb', defaultW: 42, defaultH: 74 },
  { shape: 'radial-glow', category: 'atmospheric', label: 'Radial Glow', defaultW: 65, defaultH: 95 },
  { shape: 'light-spot', category: 'atmospheric', label: 'Light Spot', defaultW: 38, defaultH: 62 },
  { shape: 'light-ray', category: 'atmospheric', label: 'Light Rays', defaultW: 54, defaultH: 90 },
  { shape: 'star', category: 'special', label: 'Star', defaultW: 16, defaultH: 28 },
  { shape: 'sparkle', category: 'special', label: 'Sparkle', defaultW: 18, defaultH: 32 },
  { shape: 'particles', category: 'special', label: 'Particles', defaultW: 92, defaultH: 88 },
  { shape: 'corner-ornament', category: 'special', label: 'Corner Ornament', defaultW: 20, defaultH: 34 },
  { shape: 'border-frame', category: 'special', label: 'Border Frame', defaultW: 94, defaultH: 90 },
  { shape: 'constellation', category: 'special', label: 'Constellation', defaultW: 52, defaultH: 56 },
];

export interface DecorGradientConfig {
  type: 'linear' | 'radial';
  angle: number;
  cx: number;
  cy: number;
  stops: GradientStop[];
}

export interface DecorShapeConfig {
  points?: number;
  innerRatio?: number;
  strokeWidth?: number;
  sweep?: number;
  count?: number;
  variant?: number;
}

/** Extensible optional per-layer animation metadata (validated, declarative only). */
export interface DecorLayerAnimation {
  preset?: 'none' | 'float' | 'pulse' | 'spin' | 'twinkle' | 'drift';
  duration?: number;
  speed?: number;
  intensity?: number;
  delay?: number;
}

export interface DecorationLayerConfig {
  id: string;
  category: DecorCategory;
  shape: DecorShape;
  label: string;
  /** Resolution-independent center/origin percentage coordinates (relative to 1280×720). */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  fillMode: 'solid' | 'linear' | 'radial';
  color: string;
  colorRole?: ColorLinkRole;
  gradient: DecorGradientConfig;
  shapeConfig: DecorShapeConfig;
  opacity: number;
  blur: number;
  visible: boolean;
  locked: boolean;
  animation?: DecorLayerAnimation;
}

export const MOTION_PRESETS = [
  'none',
  'aurora-flow',
  'floating-elements',
  'ambient-particles',
  'moving-gradients',
  'flowing-waves',
  'gentle-pulse',
  'twinkling-stars',
  'slow-rotation',
  'subtle-light-sweep',
  'synthwave-grid',
] as const;

export type MotionPresetId = (typeof MOTION_PRESETS)[number];

export const MOTION_PRESET_LABELS: Record<MotionPresetId, string> = {
  none: 'Static (None)',
  'aurora-flow': 'Aurora Flow',
  'floating-elements': 'Floating Elements',
  'ambient-particles': 'Ambient Particles',
  'moving-gradients': 'Moving Gradients',
  'flowing-waves': 'Flowing Waves',
  'gentle-pulse': 'Gentle Pulse',
  'twinkling-stars': 'Twinkling Stars',
  'slow-rotation': 'Slow Rotation',
  'subtle-light-sweep': 'Subtle Light Sweep',
  'synthwave-grid': 'Synthwave Grid',
};

export type MotionDirection = 'normal' | 'reverse' | 'alternate';
export type MotionStyle = 'smooth' | 'linear' | 'stepped';

export interface MotionConfig {
  enabled: boolean;
  preset: MotionPresetId;
  speed: number;
  intensity: number;
  direction: MotionDirection;
  duration: number;
  style: MotionStyle;
}

export interface FontOption {
  id: string;
  label: string;
  family: string;
  kind: 'sans' | 'serif' | 'mono';
}

/**
 * Offline-safe font registry aligned with public/fonts.css and the self-contained template
 * plus system fallbacks so exports never make external font requests.
 */
export const FONT_REGISTRY: readonly FontOption[] = [
  { id: 'space-grotesk', label: 'Space Grotesk', family: "'Space Grotesk', system-ui, sans-serif", kind: 'sans' },
  { id: 'inter', label: 'Inter', family: "'Inter', system-ui, sans-serif", kind: 'sans' },
  { id: 'syne', label: 'Syne', family: "'Syne', system-ui, sans-serif", kind: 'sans' },
  { id: 'playfair', label: 'Playfair Display', family: "'Playfair Display', Georgia, serif", kind: 'serif' },
  { id: 'georgia', label: 'Georgia Classic', family: 'Georgia, Cambria, serif', kind: 'serif' },
  { id: 'system-sans', label: 'System Sans', family: 'system-ui, -apple-system, sans-serif', kind: 'sans' },
  { id: 'jetbrains-mono', label: 'JetBrains Mono', family: "'JetBrains Mono', ui-monospace, monospace", kind: 'mono' },
  { id: 'system-mono', label: 'System Mono', family: 'ui-monospace, SFMono-Regular, monospace', kind: 'mono' },
];

export interface FontComboPreset {
  id: string;
  name: string;
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  headingWeight: number;
  bodyWeight: number;
  lineHeight: number;
  letterSpacing: number;
}

export const FONT_COMBO_PRESETS: readonly FontComboPreset[] = [
  {
    id: 'swiss-studio',
    name: 'Swiss Workshop',
    headingFont: 'space-grotesk',
    bodyFont: 'space-grotesk',
    monoFont: 'jetbrains-mono',
    headingWeight: 700,
    bodyWeight: 400,
    lineHeight: 1.45,
    letterSpacing: -0.02,
  },
  {
    id: 'modern-editorial',
    name: 'Modern Editorial',
    headingFont: 'playfair',
    bodyFont: 'inter',
    monoFont: 'jetbrains-mono',
    headingWeight: 700,
    bodyWeight: 400,
    lineHeight: 1.55,
    letterSpacing: -0.01,
  },
  {
    id: 'kinetic-display',
    name: 'Kinetic Display',
    headingFont: 'syne',
    bodyFont: 'inter',
    monoFont: 'jetbrains-mono',
    headingWeight: 700,
    bodyWeight: 400,
    lineHeight: 1.42,
    letterSpacing: -0.03,
  },
  {
    id: 'minimal-academic',
    name: 'Minimal Academic',
    headingFont: 'georgia',
    bodyFont: 'system-sans',
    monoFont: 'system-mono',
    headingWeight: 700,
    bodyWeight: 400,
    lineHeight: 1.6,
    letterSpacing: 0,
  },
  {
    id: 'clean-technical',
    name: 'Clean Technical',
    headingFont: 'inter',
    bodyFont: 'inter',
    monoFont: 'jetbrains-mono',
    headingWeight: 700,
    bodyWeight: 400,
    lineHeight: 1.5,
    letterSpacing: -0.01,
  },
];

export interface TypographyConfig {
  headingFont: string;
  bodyFont: string;
  monoFont: string;
  headingWeight: number;
  bodyWeight: number;
  headingScale: number;
  bodyScale: number;
  lineHeight: number;
  letterSpacing: number;
}

export type ShadowStyle = 'none' | 'crisp' | 'soft' | 'layered';
export type CardAppearance = 'bordered' | 'elevated' | 'soft' | 'flat';
export type ButtonAppearance = 'brutal' | 'solid' | 'outline' | 'soft';
export type InputAppearance = 'bordered' | 'filled' | 'underline';
export type DividerStyle = 'solid' | 'dashed' | 'dotted' | 'none';

export interface GeometryConfig {
  radius: number;
  borderWidth: number;
  shadowStyle: ShadowStyle;
  shadowIntensity: number;
  cardStyle: CardAppearance;
  buttonStyle: ButtonAppearance;
  inputStyle: InputAppearance;
  dividerStyle: DividerStyle;
  spacingScale: number;
}

/* ==========================================================================
   2. SMALL SAFE HELPERS
   ========================================================================== */

const numOr = (v: unknown, fb: number): number => {
  if (v === '' || v == null || typeof v === 'boolean') return fb;
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};

const strEsc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const safeId = (raw: unknown, fb = 'layer'): string => {
  const clean = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 48);
  return clean || fb;
};

function hasUnsafeOwnKey(obj: unknown, depth = 0): boolean {
  if (!obj || typeof obj !== 'object' || depth > 12) return false;
  if (Array.isArray(obj)) return obj.some(item => hasUnsafeOwnKey(item, depth + 1));
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    if (UNSAFE_KEYS.has(key)) return true;
    if (hasUnsafeOwnKey((obj as Record<string, unknown>)[key], depth + 1)) return true;
  }
  return false;
}

function rgbToHsl(hex: string): { h: number; s: number; l: number } {
  const n = normalizeHex(hex, '#FF5500');
  const r = parseInt(n.slice(1, 3), 16) / 255;
  const g = parseInt(n.slice(3, 5), 16) / 255;
  const b = parseInt(n.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }
  return { h, s: s * 100, l: l * 100 };
}

function hslToHex(h: number, s: number, l: number): string {
  const hh = ((h % 360) + 360) % 360;
  const ss = clamp(s, 0, 100) / 100;
  const ll = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ll - 1)) * ss;
  const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
  const m = ll - c / 2;
  let r = 0, g = 0, b = 0;
  if (hh < 60) { r = c; g = x; }
  else if (hh < 120) { r = x; g = c; }
  else if (hh < 180) { g = c; b = x; }
  else if (hh < 240) { g = x; b = c; }
  else if (hh < 300) { r = x; b = c; }
  else { r = c; b = x; }
  const toByte = (v: number) => Math.round(clamp((v + m) * 255, 0, 255)).toString(16).padStart(2, '0');
  return `#${toByte(r)}${toByte(g)}${toByte(b)}`.toUpperCase();
}

/* ==========================================================================
   3. COLOR HARMONY, CONTRAST CHECKER & MANUAL LOCK PRESERVATION
   ========================================================================== */

export interface ContrastCheckResult {
  id: string;
  label: string;
  fg: string;
  bg: string;
  ratio: number;
  target: number;
  grade: 'AAA' | 'AA' | 'AA Large' | 'Low';
  recommendation: string;
}

export function generateColorHarmony(
  primaryHex: string,
  mode: HarmonyMode = 'auto',
  surfaceHex?: string,
): { tokens: SemanticThemeTokens; vizPalette: string[] } {
  const primary = normalizeHex(primaryHex, '#2563EB');
  const { h, s } = rgbToHsl(primary);
  const darkSurface = surfaceHex ? relativeLuminance(normalizeHex(surfaceHex)) < 0.2 : false;

  let surface = darkSurface ? hslToHex(h, clamp(s * 0.22, 6, 22), 10) : hslToHex(h, clamp(s * 0.14, 4, 18), 97);
  let ink = darkSurface ? hslToHex(h, 12, 95) : hslToHex(h, clamp(s * 0.28, 10, 28), 11);
  let border = darkSurface ? hslToHex(h, clamp(s * 0.18, 6, 20), 22) : hslToHex(h, clamp(s * 0.18, 8, 20), 87);
  let vizPalette: string[];

  if (mode === 'complementary') {
    const comp = hslToHex(h + 180, clamp(s, 48, 85), darkSurface ? 62 : 42);
    surface = darkSurface ? hslToHex(h + 180, 18, 10) : hslToHex(h + 180, 22, 97);
    border = darkSurface ? hslToHex(h + 180, 18, 23) : hslToHex(h + 180, 20, 86);
    ink = darkSurface ? '#F8FAFC' : hslToHex(h + 180, 28, 13);
    vizPalette = [
      primary,
      comp,
      hslToHex(h + 20, clamp(s, 45, 80), darkSurface ? 64 : 44),
      hslToHex(h + 160, clamp(s, 45, 80), darkSurface ? 64 : 38),
      hslToHex(h + 200, clamp(s * 0.85, 35, 75), darkSurface ? 68 : 34),
      ink,
    ];
  } else if (mode === 'analogous') {
    const left = hslToHex(h - 32, clamp(s, 45, 85), darkSurface ? 64 : 40);
    const right = hslToHex(h + 32, clamp(s, 45, 85), darkSurface ? 62 : 42);
    surface = darkSurface ? hslToHex(h - 15, 16, 10) : hslToHex(h - 15, 18, 97);
    border = darkSurface ? hslToHex(h + 10, 16, 22) : hslToHex(h + 10, 18, 86);
    ink = darkSurface ? '#F8FAFC' : hslToHex(h + 15, 28, 12);
    vizPalette = [
      primary,
      left,
      right,
      hslToHex(h - 58, clamp(s * 0.8, 35, 75), darkSurface ? 66 : 38),
      hslToHex(h + 58, clamp(s * 0.8, 35, 75), darkSurface ? 66 : 38),
      ink,
    ];
  } else if (mode === 'monochromatic') {
    surface = darkSurface ? hslToHex(h, clamp(s * 0.2, 8, 22), 10) : hslToHex(h, clamp(s * 0.16, 6, 20), 97);
    border = darkSurface ? hslToHex(h, clamp(s * 0.22, 8, 24), 24) : hslToHex(h, clamp(s * 0.2, 8, 24), 85);
    ink = darkSurface ? hslToHex(h, 15, 95) : hslToHex(h, clamp(s * 0.4, 15, 38), 12);
    vizPalette = [
      primary,
      hslToHex(h, clamp(s * 0.85, 25, 75), darkSurface ? 72 : 28),
      hslToHex(h, clamp(s * 0.7, 20, 65), darkSurface ? 58 : 42),
      hslToHex(h, clamp(s * 0.55, 18, 55), darkSurface ? 48 : 54),
      hslToHex(h, clamp(s * 0.45, 14, 48), darkSurface ? 82 : 20),
      ink,
    ];
  } else {
    vizPalette = [
      primary,
      ink,
      hslToHex(h + 145, clamp(s * 0.8, 42, 78), darkSurface ? 65 : 38),
      hslToHex(h + 215, clamp(s * 0.8, 42, 78), darkSurface ? 66 : 40),
      hslToHex(h + 45, clamp(s * 0.75, 40, 72), darkSurface ? 68 : 42),
      hslToHex(h + 290, clamp(s * 0.65, 35, 68), darkSurface ? 68 : 40),
    ];
  }

  const tokens = deriveSemanticTokens(surface, ink, primary, border);
  return { tokens, vizPalette };
}

export function checkThemeContrast(tokens: SemanticThemeTokens): ContrastCheckResult[] {
  const pairs: Array<{ id: string; label: string; fg: string; bg: string; target: number }> = [
    { id: 'ink-surface', label: 'Body text on Surface', fg: tokens.ink, bg: tokens.surface, target: 4.5 },
    { id: 'muted-surface', label: 'Muted text on Surface', fg: tokens.muted, bg: tokens.surface, target: 4.5 },
    { id: 'on-accent', label: 'Label on Accent button', fg: tokens.onAccent, bg: tokens.accent, target: 4.5 },
    { id: 'ink-bg', label: 'Text on Background', fg: tokens.ink, bg: tokens.background, target: 4.5 },
    { id: 'accent-surface', label: 'Accent on Surface (UI)', fg: tokens.accent, bg: tokens.surface, target: 3.0 },
    { id: 'success-surface', label: 'Success on Surface', fg: tokens.success, bg: tokens.surface, target: 4.5 },
    { id: 'warning-surface', label: 'Warning on Surface', fg: tokens.warning, bg: tokens.surface, target: 4.5 },
    { id: 'danger-surface', label: 'Danger on Surface', fg: tokens.danger, bg: tokens.surface, target: 4.5 },
  ];

  return pairs.map(p => {
    const ratio = contrastRatio(p.fg, p.bg);
    const grade: ContrastCheckResult['grade'] =
      ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Large' : 'Low';
    let recommendation = 'Strong readability.';
    if (ratio < p.target) {
      const darkBg = relativeLuminance(p.bg) < 0.25;
      recommendation = darkBg
        ? `Raise contrast above ${p.target}:1 by lightening the foreground color.`
        : `Raise contrast above ${p.target}:1 by darkening the foreground color.`;
    } else if (ratio < 7 && p.target >= 4.5) {
      recommendation = 'Passes AA. Darken/lighten slightly for AAA.';
    }
    return { ...p, ratio: Number(ratio.toFixed(2)), grade, recommendation };
  });
}

export function applyTokenWithLock(
  theme: ThemeConfig,
  key: SemanticTokenKey,
  value: string,
): ThemeConfig {
  const hex = normalizeHex(value, theme.tokens[key]);
  const locked = Array.isArray(theme.lockedTokens) ? [...theme.lockedTokens] : [];
  if (!locked.includes(key)) locked.push(key);
  const nextTokens = { ...theme.tokens, [key]: hex };
  return {
    ...theme,
    cream: key === 'surface' ? hex : theme.cream,
    black: key === 'ink' ? hex : theme.black,
    orange: key === 'accent' ? hex : theme.orange,
    border: key === 'border' ? hex : theme.border,
    tokens: nextTokens,
    lockedTokens: locked,
  };
}

export function regenerateUnlockedTokens(
  theme: ThemeConfig,
  mode: HarmonyMode = 'auto',
  primaryOverride?: string,
): ThemeConfig {
  const lockedSet = new Set<SemanticTokenKey>(Array.isArray(theme.lockedTokens) ? theme.lockedTokens : []);
  const primary = isValidHex(primaryOverride) ? normalizeHex(primaryOverride!) : theme.tokens.accent;
  const generated = generateColorHarmony(primary, mode, theme.tokens.surface);
  const merged: SemanticThemeTokens = { ...generated.tokens };
  for (const key of SEMANTIC_TOKEN_KEYS) {
    if (lockedSet.has(key)) merged[key] = theme.tokens[key];
  }
  if (!lockedSet.has('onAccent') && contrastRatio(merged.onAccent, merged.accent) < 4.5) {
    merged.onAccent = pickAccessibleForeground(merged.accent, [merged.ink, merged.surface], 4.5);
  }
  return {
    ...theme,
    cream: merged.surface,
    black: merged.ink,
    orange: merged.accent,
    border: merged.border,
    tokens: merged,
    vizPalette: generated.vizPalette,
    lockedTokens: Array.from(lockedSet),
  };
}

export function resetTokenLock(
  theme: ThemeConfig,
  key: SemanticTokenKey,
  baseline?: PartialThemeInput | ThemeConfig,
): ThemeConfig {
  const locked = (Array.isArray(theme.lockedTokens) ? theme.lockedTokens : []).filter(k => k !== key);
  const nextTokens: SemanticThemeTokens = { ...theme.tokens };
  const isCore = key === 'surface' || key === 'ink' || key === 'accent' || key === 'border';
  if (isCore) {
    const baseCfg = resolveThemeConfig(baseline || LIME_GROVE_THEME);
    const harmonyAnchor =
      key === 'accent'
        ? (baseCfg.tokens.accent.toUpperCase() === theme.tokens.accent.toUpperCase()
            ? '#2563EB'
            : baseCfg.tokens.accent)
        : theme.tokens.accent;
    const surfaceHint = key === 'surface' ? undefined : theme.tokens.surface;
    const generated = generateColorHarmony(harmonyAnchor, 'auto', surfaceHint).tokens;
    nextTokens[key] = generated[key];
    // Re-derive unlocked dependent contrast tokens so the palette stays coherent.
    const nextCream = key === 'surface' ? nextTokens.surface : theme.cream;
    const nextBlack = key === 'ink' ? nextTokens.ink : theme.black;
    const nextOrange = key === 'accent' ? nextTokens.accent : theme.orange;
    const nextBorder = key === 'border' ? nextTokens.border : theme.border;
    const derived = deriveSemanticTokens(nextCream, nextBlack, nextOrange, nextBorder);
    const lockedSet = new Set<SemanticTokenKey>(locked);
    if (!lockedSet.has('onAccent')) nextTokens.onAccent = derived.onAccent;
    if (!lockedSet.has('accentHover') && key === 'accent') nextTokens.accentHover = derived.accentHover;
    if (!lockedSet.has('muted') && (key === 'surface' || key === 'ink')) nextTokens.muted = derived.muted;
    if (!lockedSet.has('focusRing') && key === 'accent') nextTokens.focusRing = derived.focusRing;
    return {
      ...theme,
      cream: nextCream,
      black: nextBlack,
      orange: nextOrange,
      border: nextBorder,
      tokens: nextTokens,
      lockedTokens: locked,
    };
  }
  const derived = deriveSemanticTokens(theme.cream, theme.black, theme.orange, theme.border);
  nextTokens[key] = derived[key];
  return { ...theme, tokens: nextTokens, lockedTokens: locked };
}

/* ==========================================================================
   4. CANVAS BACKGROUND CONFIG & SAFE RASTER IMAGE VALIDATION
   ========================================================================== */

const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_HTTP_URL_RE = /^https?:\/\/[^\s"'<>]+$/i;

export function isValidBgImageUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > MAX_BG_IMAGE_BYTES) return false;
  if (RASTER_DATA_URL_RE.test(trimmed)) return true;
  if (SAFE_HTTP_URL_RE.test(trimmed)) return true;
  return false;
}

export function validateRasterImageDataUrl(url: string): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = String(url || '').trim();
  if (!trimmed) return { ok: true, url: '' };
  if (/^data:image\/svg/i.test(trimmed)) {
    return { ok: false, error: 'SVG images are blocked for security. Upload a PNG, JPEG, WebP, or GIF image.' };
  }
  if (trimmed.length > MAX_BG_IMAGE_BYTES) {
    return { ok: false, error: 'Background image exceeds the 1.5 MB persistence limit.' };
  }
  if (!isValidBgImageUrl(trimmed)) {
    return { ok: false, error: 'Only PNG, JPEG, WebP, GIF data URLs or https:// URLs are allowed.' };
  }
  return { ok: true, url: trimmed };
}

export function normalizeGradientStops(
  raw: unknown,
  fallbackStart = '#FBF7F0',
  fallbackEnd = '#EAE3D5',
  maxStops = MAX_GRADIENT_STOPS,
): GradientStop[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: GradientStop[] = [];
  for (const item of list.slice(0, maxStops)) {
    if (!item || typeof item !== 'object') continue;
    const s = item as Partial<GradientStop>;
    out.push({
      color: isValidHex(s.color) ? normalizeHex(s.color) : fallbackStart,
      ...(s.colorRole ? { colorRole: s.colorRole } : {}),
      pos: clamp(numOr(s.pos, out.length === 0 ? 0 : 100), 0, 100),
    });
  }
  if (out.length < 2) {
    return [
      { color: normalizeHex(fallbackStart), pos: 0 },
      { color: normalizeHex(fallbackEnd), pos: 100 },
    ];
  }
  return out.sort((a, b) => a.pos - b.pos);
}

export function normalizeCanvasBackground(
  raw: unknown,
  surfaceFallback = '#FBF7F0',
  accentFallback = '#EAE3D5',
): CanvasBackgroundConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<CanvasBackgroundConfig>;
  const mode: CanvasBgMode =
    c.mode === 'gradient' || c.mode === 'image' || c.mode === 'solid' ? c.mode : 'solid';
  const imageUrl = isValidBgImageUrl(c.imageUrl) ? String(c.imageUrl || '').trim() : '';
  return {
    mode,
    solidColor: isValidHex(c.solidColor) ? normalizeHex(c.solidColor) : normalizeHex(surfaceFallback),
    ...(c.solidRole ? { solidRole: c.solidRole } : { solidRole: 'surface' }),
    gradientType: c.gradientType === 'radial' ? 'radial' : 'linear',
    angle: clamp(numOr(c.angle, 135), 0, 360),
    posX: clamp(numOr(c.posX, 50), 0, 100),
    posY: clamp(numOr(c.posY, 35), 0, 100),
    intensity: clamp(numOr(c.intensity, 100), 0, 100),
    stops: normalizeGradientStops(c.stops, surfaceFallback, accentFallback, MAX_GRADIENT_STOPS),
    imageUrl,
    fit: c.fit === 'contain' ? 'contain' : 'cover',
    imagePosX: clamp(numOr(c.imagePosX, 50), 0, 100),
    imagePosY: clamp(numOr(c.imagePosY, 50), 0, 100),
    overlayColor: isValidHex(c.overlayColor) ? normalizeHex(c.overlayColor) : '#121212',
    overlayOpacity: clamp(numOr(c.overlayOpacity, 0), 0, 100),
    blur: clamp(numOr(c.blur, 0), 0, 24),
  };
}

export function buildCanvasBackgroundStyles(
  cfg: CanvasBackgroundConfig | undefined,
  theme: PartialThemeInput | ThemeConfig,
): {
  baseColor: string;
  baseImage: string;
  baseSize: string;
  basePosition: string;
  baseRepeat: string;
  blurPx: number;
  overlayBg: string;
} {
  const resolved = resolveThemeConfig(theme);
  const c = normalizeCanvasBackground(cfg, resolved.tokens.surface, resolved.tokens.surfaceSoft);
  if (c.mode === 'gradient') {
    const alpha = clamp(c.intensity, 0, 100);
    const stopsCss = c.stops
      .map(s => {
        const hex = s.colorRole && s.colorRole !== 'fixed'
          ? resolveSemanticColorHex(s.colorRole, resolved, s.color)
          : s.color;
        const col = alpha >= 99 ? hex : hexToRgba(hex, alpha);
        return `${col} ${s.pos}%`;
      })
      .join(', ');
    const img =
      c.gradientType === 'radial'
        ? `radial-gradient(circle at ${c.posX}% ${c.posY}%, ${stopsCss})`
        : `linear-gradient(${c.angle}deg, ${stopsCss})`;
    return {
      baseColor: resolved.tokens.surface,
      baseImage: img,
      baseSize: '100% 100%',
      basePosition: 'center',
      baseRepeat: 'no-repeat',
      blurPx: 0,
      overlayBg: 'transparent',
    };
  }
  if (c.mode === 'image' && c.imageUrl && isValidBgImageUrl(c.imageUrl)) {
    const safeUrl = c.imageUrl.replace(/["'()\\]/g, encodeURIComponent);
    return {
      baseColor: resolved.tokens.surface,
      baseImage: `url("${safeUrl}")`,
      baseSize: c.fit,
      basePosition: `${c.imagePosX}% ${c.imagePosY}%`,
      baseRepeat: 'no-repeat',
      blurPx: c.blur,
      overlayBg: c.overlayOpacity > 0 ? hexToRgba(c.overlayColor, c.overlayOpacity) : 'transparent',
    };
  }
  const solid =
    c.solidRole && c.solidRole !== 'fixed'
      ? resolveSemanticColorHex(c.solidRole, resolved, c.solidColor)
      : c.solidColor;
  return {
    baseColor: solid,
    baseImage: 'none',
    baseSize: 'auto',
    basePosition: 'center',
    baseRepeat: 'no-repeat',
    blurPx: 0,
    overlayBg: 'transparent',
  };
}

/* ==========================================================================
   5. DECORATIVE LAYER ENGINE (RESOLUTION-INDEPENDENT 1280×720 SVG)
   ========================================================================== */

const LAYER_ANIM_PRESETS = new Set(['none', 'float', 'pulse', 'spin', 'twinkle', 'drift']);

export function normalizeDecorationLayer(raw: unknown, idx = 0): DecorationLayerConfig {
  const l = (raw && typeof raw === 'object' ? raw : {}) as Partial<DecorationLayerConfig>;
  const shape = DECOR_SHAPES.includes(l.shape as DecorShape) ? (l.shape as DecorShape) : 'circle';
  const meta = DECOR_LIBRARY.find(m => m.shape === shape) || DECOR_LIBRARY[0];
  const category = DECOR_CATEGORIES.includes(l.category as DecorCategory)
    ? (l.category as DecorCategory)
    : meta.category;
  const fillMode =
    l.fillMode === 'linear' || l.fillMode === 'radial' || l.fillMode === 'solid'
      ? l.fillMode
      : shape === 'glow-orb' || shape === 'radial-glow' || shape === 'light-spot'
        ? 'radial'
        : 'solid';
  const gradRaw = (l.gradient && typeof l.gradient === 'object' ? l.gradient : {}) as Partial<DecorGradientConfig>;
  const baseColor = isValidHex(l.color) ? normalizeHex(l.color) : '#FF5500';
  const scRaw = (l.shapeConfig && typeof l.shapeConfig === 'object' ? l.shapeConfig : {}) as DecorShapeConfig;
  const animRaw = (l.animation && typeof l.animation === 'object' ? l.animation : undefined) as DecorLayerAnimation | undefined;

  const out: DecorationLayerConfig = {
    id: safeId(l.id, `dec-${idx + 1}`),
    category,
    shape,
    label: String(l.label || meta.label).trim().slice(0, 60) || meta.label,
    x: clamp(numOr(l.x, 50), -40, 140),
    y: clamp(numOr(l.y, 50), -40, 140),
    w: clamp(numOr(l.w, meta.defaultW), 2, 180),
    h: clamp(numOr(l.h, meta.defaultH), 2, 180),
    rotation: clamp(numOr(l.rotation, 0), -360, 360),
    fillMode,
    color: baseColor,
    ...(l.colorRole ? { colorRole: l.colorRole } : {}),
    gradient: {
      type: gradRaw.type === 'radial' ? 'radial' : 'linear',
      angle: clamp(numOr(gradRaw.angle, 135), 0, 360),
      cx: clamp(numOr(gradRaw.cx, 50), 0, 100),
      cy: clamp(numOr(gradRaw.cy, 50), 0, 100),
      stops: normalizeGradientStops(gradRaw.stops, baseColor, mixHex(baseColor, '#FFFFFF', 0.45), MAX_LAYER_STOPS),
    },
    shapeConfig: {
      points: Math.round(clamp(numOr(scRaw.points, shape === 'star' ? 5 : 6), 3, 12)),
      innerRatio: clamp(numOr(scRaw.innerRatio, 0.46), 0.15, 0.85),
      strokeWidth: clamp(numOr(scRaw.strokeWidth, shape === 'line' || shape === 'border-frame' ? 4 : 6), 1, 28),
      sweep: clamp(numOr(scRaw.sweep, 220), 30, 350),
      count: Math.round(clamp(numOr(scRaw.count, 16), 4, 48)),
      variant: Math.round(clamp(numOr(scRaw.variant, 0), 0, 5)),
    },
    opacity: clamp(numOr(l.opacity, 30), 0, 100),
    blur: clamp(numOr(l.blur, 0), 0, 80),
    visible: l.visible !== false,
    locked: Boolean(l.locked),
  };

  if (animRaw) {
    const p = typeof animRaw.preset === 'string' && LAYER_ANIM_PRESETS.has(animRaw.preset)
      ? (animRaw.preset as DecorLayerAnimation['preset'])
      : 'none';
    out.animation = {
      preset: p,
      duration: clamp(numOr(animRaw.duration, 8), 2, 30),
      speed: clamp(numOr(animRaw.speed, 1), 0.25, 3),
      intensity: clamp(numOr(animRaw.intensity, 50), 0, 100),
      delay: clamp(numOr(animRaw.delay, 0), 0, 10),
    };
  }
  return out;
}

export function normalizeDecorations(raw: unknown): DecorationLayerConfig[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.slice(0, MAX_DECORATIONS).map((item, idx) => {
    const norm = normalizeDecorationLayer(item, idx);
    let id = norm.id;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${norm.id}-${suffix++}`;
    }
    seen.add(id);
    return id === norm.id ? norm : { ...norm, id };
  });
}

export function createDecorationLayer(
  shape: DecorShape,
  theme?: PartialThemeInput | ThemeConfig,
  overrides: Partial<DecorationLayerConfig> = {},
): DecorationLayerConfig {
  const meta = DECOR_LIBRARY.find(m => m.shape === shape) || DECOR_LIBRARY[0];
  const cfg = resolveThemeConfig(theme);
  const accent = cfg.tokens.accent;
  const ink = cfg.tokens.ink;
  const isAtmo = meta.category === 'atmospheric';
  const uid = `dec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return normalizeDecorationLayer({
    id: uid,
    category: meta.category,
    shape,
    label: meta.label,
    x: 50,
    y: 50,
    w: meta.defaultW,
    h: meta.defaultH,
    rotation: 0,
    fillMode: isAtmo ? 'radial' : 'solid',
    color: meta.category === 'geometric' ? ink : accent,
    colorRole: meta.category === 'geometric' ? 'ink' : 'accent',
    gradient: {
      type: isAtmo ? 'radial' : 'linear',
      angle: 135,
      cx: 50,
      cy: 50,
      stops: [
        { color: accent, colorRole: 'accent', pos: 0 },
        { color: mixHex(accent, cfg.tokens.surface, 0.25), pos: 100 },
      ],
    },
    opacity: isAtmo ? 42 : meta.shape === 'border-frame' ? 24 : 20,
    blur: isAtmo ? 28 : 0,
    visible: true,
    locked: false,
    ...overrides,
  });
}

function regularPolyPts(cx: number, cy: number, rx: number, ry: number, sides: number, offsetDeg = -90): string {
  const pts: string[] = [];
  for (let i = 0; i < sides; i++) {
    const a = ((offsetDeg + (360 / sides) * i) * Math.PI) / 180;
    pts.push(`${(cx + rx * Math.cos(a)).toFixed(1)},${(cy + ry * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function starPts(cx: number, cy: number, rx: number, ry: number, points: number, innerRatio: number): string {
  const pts: string[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = ((-90 + (180 / points) * i) * Math.PI) / 180;
    const r = i % 2 === 0 ? 1 : innerRatio;
    pts.push(`${(cx + rx * r * Math.cos(a)).toFixed(1)},${(cy + ry * r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}

function deterministicRand(seed: number): () => number {
  let s = (seed || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function resolveLayerColor(hex: string, role: ColorLinkRole | undefined, theme: ThemeConfig): string {
  if (role && role !== 'fixed' && role !== 'transparent') {
    return resolveSemanticColorHex(role, theme, hex);
  }
  return normalizeHex(hex, theme.tokens.accent);
}

/**
 * Renders decorative layers into a single deterministic, resolution-independent SVG
 * (`viewBox="0 0 1280 720"`). Works identically across editor, thumbnails, Theme Studio
 * preview, presentation mode, and offline standalone HTML exports.
 */
export function renderDecorationsSvg(
  rawLayers: unknown,
  rawTheme: PartialThemeInput | ThemeConfig,
  opts: { scopeId?: string } = {},
): string {
  const layers = normalizeDecorations(rawLayers).filter(l => l.visible);
  if (!layers.length) return '';
  const theme = resolveThemeConfig(rawTheme);
  const scope = safeId(opts.scopeId || 'kds', 'kds');

  const defs: string[] = [];
  const shapes: string[] = [];

  layers.forEach((layer, idx) => {
    const gid = `${scope}-g-${idx}`;
    const fid = `${scope}-f-${idx}`;
    const solidCol = resolveLayerColor(layer.color, layer.colorRole, theme);
    const sc = layer.shapeConfig || {};
    const sw = clamp(numOr(sc.strokeWidth, 4), 1, 28);

    let paint = solidCol;
    if (layer.fillMode === 'linear' || layer.fillMode === 'radial') {
      const gradType = layer.fillMode;
      const stopsMarkup = (layer.gradient.stops || [])
        .map(s => {
          const stopCol = resolveLayerColor(s.color, s.colorRole, theme);
          const stopOp =
            (layer.shape === 'glow-orb' || layer.shape === 'radial-glow' || layer.shape === 'light-spot') &&
            s.pos >= 90
              ? ' stop-opacity="0"'
              : '';
          return `<stop offset="${clamp(s.pos, 0, 100)}%" stop-color="${strEsc(stopCol)}"${stopOp}/>`;
        })
        .join('');
      if (gradType === 'radial') {
        defs.push(
          `<radialGradient id="${gid}" cx="${layer.gradient.cx}%" cy="${layer.gradient.cy}%" r="55%">${stopsMarkup}</radialGradient>`,
        );
      } else {
        const rad = (layer.gradient.angle * Math.PI) / 180;
        const x1 = (50 - Math.cos(rad) * 50).toFixed(1);
        const y1 = (50 - Math.sin(rad) * 50).toFixed(1);
        const x2 = (50 + Math.cos(rad) * 50).toFixed(1);
        const y2 = (50 + Math.sin(rad) * 50).toFixed(1);
        defs.push(
          `<linearGradient id="${gid}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stopsMarkup}</linearGradient>`,
        );
      }
      paint = `url(#${gid})`;
    }

    const filterAttr =
      layer.blur > 0
        ? (defs.push(
            `<filter id="${fid}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="${(layer.blur * 0.55).toFixed(1)}"/></filter>`,
          ),
          ` filter="url(#${fid})"`)
        : '';

    // Convert normalized percentage box (center x, y; size w, h) into 1280×720 coordinates.
    const cx = (layer.x / 100) * DECOR_STAGE_W;
    const cy = (layer.y / 100) * DECOR_STAGE_H;
    const bw = (layer.w / 100) * DECOR_STAGE_W;
    const bh = (layer.h / 100) * DECOR_STAGE_H;
    const rx = bw / 2;
    const ry = bh / 2;
    const x0 = cx - rx;
    const y0 = cy - ry;

    const rawPreset = layer.animation?.preset;
    const animPreset = rawPreset && LAYER_ANIM_PRESETS.has(rawPreset) && rawPreset !== 'none' ? rawPreset : 'none';
    const animDur = Number(clamp(numOr(layer.animation?.duration, 8), 2, 30).toFixed(2));
    const animDelay = Number(clamp(numOr(layer.animation?.delay, 0), 0, 10).toFixed(2));
    const op = (clamp(layer.opacity, 0, 100) / 100).toFixed(3);
    const tf = layer.rotation ? ` transform="rotate(${layer.rotation.toFixed(1)} ${cx.toFixed(1)} ${cy.toFixed(1)})"` : '';

    let el = '';
    switch (layer.shape) {
      case 'circle':
        el = `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'ring':
        el = `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${Math.max(4, rx - sw).toFixed(1)}" ry="${Math.max(4, ry - sw).toFixed(1)}" fill="none" stroke="${paint}" stroke-width="${sw}"/>`;
        break;
      case 'arc': {
        const sweep = clamp(numOr(sc.sweep, 220), 30, 350);
        const a1 = -Math.PI / 2;
        const a2 = a1 + (sweep * Math.PI) / 180;
        const r = Math.min(rx, ry) - sw;
        const sx = (cx + r * Math.cos(a1)).toFixed(1);
        const sy = (cy + r * Math.sin(a1)).toFixed(1);
        const ex = (cx + r * Math.cos(a2)).toFixed(1);
        const ey = (cy + r * Math.sin(a2)).toFixed(1);
        const large = sweep > 180 ? 1 : 0;
        el = `<path d="M${sx} ${sy} A${r.toFixed(1)} ${r.toFixed(1)} 0 ${large} 1 ${ex} ${ey}" fill="none" stroke="${paint}" stroke-width="${sw}" stroke-linecap="round"/>`;
        break;
      }
      case 'square':
        el = `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${(Math.min(bw, bh) * 0.06).toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'triangle':
        el = `<polygon points="${cx.toFixed(1)},${y0.toFixed(1)} ${(x0 + bw).toFixed(1)},${(y0 + bh).toFixed(1)} ${x0.toFixed(1)},${(y0 + bh).toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'diamond':
        el = `<polygon points="${cx.toFixed(1)},${y0.toFixed(1)} ${(x0 + bw).toFixed(1)},${cy.toFixed(1)} ${cx.toFixed(1)},${(y0 + bh).toFixed(1)} ${x0.toFixed(1)},${cy.toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'hexagon':
        el = `<polygon points="${regularPolyPts(cx, cy, rx, ry, 6, 0)}" fill="${paint}"/>`;
        break;
      case 'polygon':
        el = `<polygon points="${regularPolyPts(cx, cy, rx, ry, sc.points || 7, -75)}" fill="${paint}"/>`;
        break;
      case 'line':
        el = `<line x1="${x0.toFixed(1)}" y1="${cy.toFixed(1)}" x2="${(x0 + bw).toFixed(1)}" y2="${cy.toFixed(1)}" stroke="${paint}" stroke-width="${sw}" stroke-linecap="round"/>`;
        break;
      case 'blob':
        el = `<path d="M${(cx - rx * 0.85).toFixed(1)} ${(cy - ry * 0.1).toFixed(1)} C${(cx - rx * 0.9).toFixed(1)} ${(cy - ry * 0.95).toFixed(1)}, ${(cx + rx * 0.25).toFixed(1)} ${(cy - ry).toFixed(1)}, ${(cx + rx * 0.78).toFixed(1)} ${(cy - ry * 0.45).toFixed(1)} C${(cx + rx * 1.1).toFixed(1)} ${(cy + ry * 0.18).toFixed(1)}, ${(cx + rx * 0.52).toFixed(1)} ${(cy + ry * 1.02).toFixed(1)}, ${(cx - rx * 0.28).toFixed(1)} ${(cy + ry * 0.88).toFixed(1)} C${(cx - rx * 0.88).toFixed(1)} ${(cy + ry * 0.72).toFixed(1)}, ${(cx - rx * 0.82).toFixed(1)} ${(cy + ry * 0.28).toFixed(1)}, ${(cx - rx * 0.85).toFixed(1)} ${(cy - ry * 0.1).toFixed(1)} Z" fill="${paint}"/>`;
        break;
      case 'wave':
        el = `<path d="M${x0.toFixed(1)} ${(cy + bh * 0.12).toFixed(1)} Q${(x0 + bw * 0.22).toFixed(1)} ${(y0 - bh * 0.15).toFixed(1)} ${(x0 + bw * 0.5).toFixed(1)} ${(cy + bh * 0.08).toFixed(1)} T${(x0 + bw).toFixed(1)} ${(cy - bh * 0.05).toFixed(1)} L${(x0 + bw).toFixed(1)} ${(y0 + bh).toFixed(1)} L${x0.toFixed(1)} ${(y0 + bh).toFixed(1)} Z" fill="${paint}"/>`;
        break;
      case 'organic-shape':
        el = `<path d="M${(cx - rx * 0.78).toFixed(1)} ${(cy + ry * 0.05).toFixed(1)} C${(cx - rx * 0.92).toFixed(1)} ${(cy - ry * 0.7).toFixed(1)}, ${(cx - rx * 0.12).toFixed(1)} ${(cy - ry * 0.98).toFixed(1)}, ${(cx + rx * 0.56).toFixed(1)} ${(cy - ry * 0.65).toFixed(1)} C${(cx + rx * 1.05).toFixed(1)} ${(cy - ry * 0.35).toFixed(1)}, ${(cx + rx * 0.92).toFixed(1)} ${(cy + ry * 0.65).toFixed(1)}, ${(cx + rx * 0.2).toFixed(1)} ${(cy + ry * 0.92).toFixed(1)} C${(cx - rx * 0.36).toFixed(1)} ${(cy + ry * 1.08).toFixed(1)}, ${(cx - rx * 0.66).toFixed(1)} ${(cy + ry * 0.66).toFixed(1)}, ${(cx - rx * 0.78).toFixed(1)} ${(cy + ry * 0.05).toFixed(1)} Z" fill="${paint}"/>`;
        break;
      case 'botanical':
        el =
          `<path d="M${cx.toFixed(1)} ${(y0 + bh).toFixed(1)} C${(cx - rx * 0.95).toFixed(1)} ${(cy + ry * 0.25).toFixed(1)}, ${(cx - rx * 0.65).toFixed(1)} ${(y0 + bh * 0.15).toFixed(1)}, ${cx.toFixed(1)} ${y0.toFixed(1)} C${(cx + rx * 0.65).toFixed(1)} ${(y0 + bh * 0.15).toFixed(1)}, ${(cx + rx * 0.95).toFixed(1)} ${(cy + ry * 0.25).toFixed(1)}, ${cx.toFixed(1)} ${(y0 + bh).toFixed(1)} Z" fill="${paint}"/>` +
          `<path d="M${cx.toFixed(1)} ${(y0 + bh * 0.95).toFixed(1)} Q${(cx + rx * 0.04).toFixed(1)} ${cy.toFixed(1)} ${cx.toFixed(1)} ${(y0 + bh * 0.12).toFixed(1)}" fill="none" stroke="${strEsc(theme.tokens.surface)}" stroke-opacity="0.45" stroke-width="2.5"/>`;
        break;
      case 'glow-orb':
      case 'radial-glow':
      case 'light-spot':
        el = `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'light-ray':
        el =
          `<polygon points="${(x0 + bw * 0.18).toFixed(1)},${y0.toFixed(1)} ${(x0 + bw * 0.42).toFixed(1)},${y0.toFixed(1)} ${(x0 + bw * 0.85).toFixed(1)},${(y0 + bh).toFixed(1)} ${(x0 + bw * 0.48).toFixed(1)},${(y0 + bh).toFixed(1)}" fill="${paint}"/>` +
          `<polygon points="${(x0 + bw * 0.56).toFixed(1)},${y0.toFixed(1)} ${(x0 + bw * 0.72).toFixed(1)},${y0.toFixed(1)} ${(x0 + bw).toFixed(1)},${(y0 + bh).toFixed(1)} ${(x0 + bw * 0.86).toFixed(1)},${(y0 + bh).toFixed(1)}" fill="${paint}" opacity="0.6"/>`;
        break;
      case 'star':
        el = `<polygon points="${starPts(cx, cy, rx, ry, sc.points || 5, sc.innerRatio || 0.46)}" fill="${paint}"/>`;
        break;
      case 'sparkle':
        el = `<path d="M${cx.toFixed(1)} ${y0.toFixed(1)} Q${(cx + rx * 0.12).toFixed(1)} ${(cy - ry * 0.12).toFixed(1)} ${(x0 + bw).toFixed(1)} ${cy.toFixed(1)} Q${(cx + rx * 0.12).toFixed(1)} ${(cy + ry * 0.12).toFixed(1)} ${cx.toFixed(1)} ${(y0 + bh).toFixed(1)} Q${(cx - rx * 0.12).toFixed(1)} ${(cy + ry * 0.12).toFixed(1)} ${x0.toFixed(1)} ${cy.toFixed(1)} Q${(cx - rx * 0.12).toFixed(1)} ${(cy - ry * 0.12).toFixed(1)} ${cx.toFixed(1)} ${y0.toFixed(1)} Z" fill="${paint}"/>`;
        break;
      case 'particles': {
        const rand = deterministicRand((idx + 1) * 7919 + (sc.variant || 0) * 97);
        const count = sc.count || 18;
        const dots: string[] = [];
        for (let i = 0; i < count; i++) {
          const px = x0 + rand() * bw;
          const py = y0 + rand() * bh;
          const pr = 2.5 + rand() * 8;
          dots.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${pr.toFixed(1)}" fill="${paint}" opacity="${(0.35 + rand() * 0.65).toFixed(2)}"/>`);
        }
        el = dots.join('');
        break;
      }
      case 'corner-ornament':
        el = `<path d="M${x0.toFixed(1)} ${(y0 + bh).toFixed(1)} L${x0.toFixed(1)} ${y0.toFixed(1)} L${(x0 + bw).toFixed(1)} ${y0.toFixed(1)}" fill="none" stroke="${paint}" stroke-width="${sw}" stroke-linecap="square"/><circle cx="${(x0 + bw * 0.18).toFixed(1)}" cy="${(y0 + bh * 0.18).toFixed(1)}" r="${Math.max(4, sw * 1.1).toFixed(1)}" fill="${paint}"/>`;
        break;
      case 'border-frame':
        el = `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="10" fill="none" stroke="${paint}" stroke-width="${sw}"/>`;
        break;
      case 'constellation': {
        const rand = deterministicRand((idx + 1) * 4391 + (sc.variant || 0) * 31);
        const count = clamp(sc.count || 7, 4, 14);
        const pts: Array<[number, number]> = [];
        for (let i = 0; i < count; i++) {
          pts.push([x0 + rand() * bw, y0 + rand() * bh]);
        }
        const edges: string[] = [];
        for (let i = 0; i < pts.length - 1; i++) {
          edges.push(`<line x1="${pts[i][0].toFixed(1)}" y1="${pts[i][1].toFixed(1)}" x2="${pts[i + 1][0].toFixed(1)}" y2="${pts[i + 1][1].toFixed(1)}" stroke="${paint}" stroke-width="1.8" opacity="0.65"/>`);
        }
        const nodes = pts.map(([px, py]) => `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="4.5" fill="${paint}"/>`).join('');
        el = edges.join('') + nodes;
        break;
      }
      default:
        break;
    }

    if (el) {
      const innerBody = animPreset !== 'none'
        ? `<g class="kds-decor-anim-${strEsc(animPreset)}" data-layer-anim="${strEsc(animPreset)}" style="--kds-da-dur:${animDur}s;--kds-da-delay:${animDelay}s;transform-box:fill-box;transform-origin:center;">${el}</g>`
        : el;
      const roleAttr = layer.colorRole && layer.colorRole !== 'fixed'
        ? ` data-decor-role="${strEsc(layer.colorRole)}"`
        : '';
      shapes.push(`<g data-decor-id="${strEsc(layer.id)}"${roleAttr} opacity="${op}"${tf}${filterAttr}>${innerBody}</g>`);
    }
  });

  if (!shapes.length) return '';
  return `<svg class="kds-decor-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DECOR_STAGE_W} ${DECOR_STAGE_H}" preserveAspectRatio="none" aria-hidden="true">${defs.length ? `<defs>${defs.join('')}</defs>` : ''}${shapes.join('')}</svg>`;
}

export interface DecorCompositionPreset {
  id: string;
  name: string;
  description: string;
  layers: Array<Partial<DecorationLayerConfig> & { shape: DecorShape }>;
}

export const DECOR_COMPOSITIONS: readonly DecorCompositionPreset[] = [
  {
    id: 'minimal-editorial',
    name: 'Minimal Editorial',
    description: 'Clean hairline frame & corner accents',
    layers: [
      { shape: 'border-frame', label: 'Editorial Frame', x: 50, y: 50, w: 94, h: 90, opacity: 18, colorRole: 'border-strong', shapeConfig: { strokeWidth: 2 } },
      { shape: 'line', label: 'Top Rule', x: 50, y: 8, w: 86, h: 2, opacity: 45, colorRole: 'accent', shapeConfig: { strokeWidth: 3 } },
      { shape: 'corner-ornament', label: 'Bottom Right Mark', x: 92, y: 86, w: 10, h: 16, rotation: 180, opacity: 30, colorRole: 'ink', shapeConfig: { strokeWidth: 3 } },
    ],
  },
  {
    id: 'soft-botanical',
    name: 'Soft Botanical',
    description: 'Gentle leaf silhouettes & organic pebbles',
    layers: [
      { shape: 'organic-shape', label: 'Warm Pebble', x: 90, y: 18, w: 34, h: 52, opacity: 18, colorRole: 'accent' },
      { shape: 'botanical', label: 'Corner Leaf A', x: 92, y: 82, w: 18, h: 42, rotation: -22, opacity: 24, colorRole: 'ink' },
      { shape: 'botanical', label: 'Corner Leaf B', x: 8, y: 16, w: 14, h: 32, rotation: 142, opacity: 18, colorRole: 'muted' },
    ],
  },
  {
    id: 'abstract-geometry',
    name: 'Abstract Geometry',
    description: 'Balanced rings, arcs & polygon accents',
    layers: [
      { shape: 'ring', label: 'Large Ring', x: 88, y: 20, w: 34, h: 60, opacity: 22, colorRole: 'accent', shapeConfig: { strokeWidth: 12 } },
      { shape: 'arc', label: 'Swept Arc', x: 12, y: 84, w: 28, h: 50, rotation: 40, opacity: 26, colorRole: 'ink', shapeConfig: { strokeWidth: 8, sweep: 210 } },
      { shape: 'diamond', label: 'Accent Diamond', x: 82, y: 82, w: 10, h: 18, opacity: 28, colorRole: 'accent' },
    ],
  },
  {
    id: 'aurora-atmosphere',
    name: 'Aurora Atmosphere',
    description: 'Layered blurred radial light orbs',
    layers: [
      { shape: 'glow-orb', label: 'Aurora Glow A', x: 18, y: 22, w: 48, h: 78, fillMode: 'radial', opacity: 42, blur: 40, colorRole: 'accent' },
      { shape: 'glow-orb', label: 'Aurora Glow B', x: 84, y: 78, w: 54, h: 82, fillMode: 'radial', opacity: 32, blur: 44, colorRole: 'selection' },
      { shape: 'light-ray', label: 'Soft Light Rays', x: 64, y: 40, w: 46, h: 100, fillMode: 'linear', opacity: 14, blur: 18, colorRole: 'ink' },
    ],
  },
  {
    id: 'cosmic-night',
    name: 'Cosmic Night',
    description: 'Constellations, sparkles & ambient stars',
    layers: [
      { shape: 'radial-glow', label: 'Nebula Halo', x: 76, y: 24, w: 56, h: 88, fillMode: 'radial', opacity: 30, blur: 36, colorRole: 'accent' },
      { shape: 'constellation', label: 'Star Map', x: 74, y: 34, w: 42, h: 48, opacity: 42, colorRole: 'ink', shapeConfig: { count: 8, variant: 2 } },
      { shape: 'particles', label: 'Dust Stars', x: 50, y: 50, w: 94, h: 90, opacity: 38, colorRole: 'ink', shapeConfig: { count: 24, variant: 1 } },
      { shape: 'sparkle', label: 'North Sparkle', x: 14, y: 18, w: 8, h: 14, opacity: 50, colorRole: 'accent' },
    ],
  },
  {
    id: 'digital-future',
    name: 'Digital Future',
    description: 'Crisp hex geometry & sweeping beam',
    layers: [
      { shape: 'hexagon', label: 'Hex Frame', x: 88, y: 24, w: 28, h: 50, rotation: 15, opacity: 18, colorRole: 'accent' },
      { shape: 'light-ray', label: 'Laser Beam', x: 58, y: 46, w: 52, h: 100, fillMode: 'linear', opacity: 15, blur: 10, colorRole: 'accent' },
      { shape: 'corner-ornament', label: 'HUD Top-Left', x: 8, y: 10, w: 12, h: 18, opacity: 40, colorRole: 'accent', shapeConfig: { strokeWidth: 3 } },
      { shape: 'corner-ornament', label: 'HUD Bottom-Right', x: 92, y: 90, w: 12, h: 18, rotation: 180, opacity: 40, colorRole: 'accent', shapeConfig: { strokeWidth: 3 } },
    ],
  },
  {
    id: 'organic-flow',
    name: 'Organic Flow',
    description: 'Layered bottom wave & soft blob',
    layers: [
      { shape: 'blob', label: 'Upper Flow', x: 86, y: 16, w: 46, h: 66, fillMode: 'linear', opacity: 22, blur: 8, colorRole: 'accent' },
      { shape: 'wave', label: 'Base Wave', x: 50, y: 90, w: 106, h: 28, opacity: 18, colorRole: 'accent' },
      { shape: 'wave', label: 'Horizon Wave', x: 46, y: 95, w: 110, h: 24, opacity: 14, colorRole: 'ink' },
    ],
  },
  {
    id: 'architectural-grid',
    name: 'Architectural Grid',
    description: 'Structural frame & datum lines',
    layers: [
      { shape: 'border-frame', label: 'Drafting Border', x: 50, y: 50, w: 94, h: 88, opacity: 22, colorRole: 'ink', shapeConfig: { strokeWidth: 2 } },
      { shape: 'line', label: 'Axis Vertical', x: 10, y: 50, w: 80, h: 2, rotation: 90, opacity: 22, colorRole: 'border-strong', shapeConfig: { strokeWidth: 2 } },
      { shape: 'square', label: 'Key Square', x: 90, y: 84, w: 10, h: 18, opacity: 26, colorRole: 'accent' },
    ],
  },
  {
    id: 'synthwave',
    name: 'Synthwave',
    description: 'Retro horizon sun & horizon scan rays',
    layers: [
      { shape: 'circle', label: 'Horizon Sun', x: 50, y: 74, w: 32, h: 56, fillMode: 'linear', opacity: 38, colorRole: 'accent' },
      { shape: 'wave', label: 'Horizon Horizon', x: 50, y: 92, w: 108, h: 24, opacity: 35, colorRole: 'ink' },
      { shape: 'particles', label: 'Retro Stars', x: 50, y: 24, w: 94, h: 42, opacity: 45, colorRole: 'ink', shapeConfig: { count: 22, variant: 5 } },
    ],
  },
];

export function instantiateComposition(
  presetId: string,
  theme?: PartialThemeInput | ThemeConfig,
): DecorationLayerConfig[] {
  const preset = DECOR_COMPOSITIONS.find(c => c.id === presetId);
  if (!preset) return [];
  const cfg = resolveThemeConfig(theme);
  return preset.layers.map((item, idx) => {
    const baseHex = item.colorRole
      ? resolveSemanticColorHex(item.colorRole, cfg, cfg.tokens.accent)
      : item.color || cfg.tokens.accent;
    const secondHex = mixHex(baseHex, cfg.tokens.ink, 0.55);
    return createDecorationLayer(item.shape, cfg, {
      ...item,
      id: `dec-${preset.id}-${idx + 1}`,
      color: baseHex,
      gradient: {
        type: item.fillMode === 'radial' ? 'radial' : 'linear',
        angle: 135,
        cx: 50,
        cy: 50,
        stops: [
          { color: baseHex, ...(item.colorRole ? { colorRole: item.colorRole } : {}), pos: 0 },
          { color: secondHex, pos: 100 },
        ],
      },
      locked: false,
      visible: true,
    });
  });
}

/* ==========================================================================
   6. SAFE DECLARATIVE MOTION REGISTRY (10 TRUSTED PRESETS)
   ========================================================================== */

export function normalizeMotionConfig(raw: unknown): MotionConfig {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Partial<MotionConfig>;
  const preset = MOTION_PRESETS.includes(m.preset as MotionPresetId) ? (m.preset as MotionPresetId) : 'none';
  const direction: MotionDirection =
    m.direction === 'reverse' || m.direction === 'alternate' || m.direction === 'normal'
      ? m.direction
      : 'normal';
  const style: MotionStyle =
    m.style === 'linear' || m.style === 'stepped' || m.style === 'smooth' ? m.style : 'smooth';
  return {
    enabled: Boolean(m.enabled) && preset !== 'none',
    preset,
    speed: clamp(numOr(m.speed, 1), 0.25, 3),
    intensity: clamp(numOr(m.intensity, 55), 0, 100),
    direction,
    duration: clamp(numOr(m.duration, 14), 2, 40),
    style,
  };
}

export function buildMotionLayerData(
  rawMotion: unknown,
  rawTheme: PartialThemeInput | ThemeConfig,
): { active: boolean; preset: MotionPresetId; vars: Record<string, string>; html: string } {
  const m = normalizeMotionConfig(rawMotion);
  const cfg = resolveThemeConfig(rawTheme);
  if (!m.enabled || m.preset === 'none') {
    return { active: false, preset: 'none', vars: {}, html: '' };
  }
  const effectiveDuration = Math.max(1.2, m.duration / m.speed);
  const timing =
    m.style === 'linear' ? 'linear' : m.style === 'stepped' ? 'steps(8, end)' : 'ease-in-out';
  const alpha = (clamp(m.intensity, 0, 100) / 100).toFixed(2);
  const vars: Record<string, string> = {
    '--ts-motion-duration': `${effectiveDuration.toFixed(2)}s`,
    '--ts-motion-direction': m.direction,
    '--ts-motion-timing': timing,
    '--ts-motion-opacity': alpha,
    '--ts-motion-accent': cfg.tokens.accent,
    '--ts-motion-ink': cfg.tokens.ink,
    '--ts-motion-selection': cfg.tokens.selection,
  };
  let html = '';
  switch (m.preset) {
    case 'aurora-flow':
      html = '<div class="kds-mot-blob a"></div><div class="kds-mot-blob b"></div><div class="kds-mot-blob c"></div>';
      break;
    case 'floating-elements':
      html = '<div class="kds-mot-float f1"></div><div class="kds-mot-float f2"></div><div class="kds-mot-float f3"></div><div class="kds-mot-float f4"></div>';
      break;
    case 'ambient-particles':
      html = Array.from({ length: 12 }, (_, i) => `<span class="kds-mot-pt p${i + 1}"></span>`).join('');
      break;
    case 'moving-gradients':
      html = '<div class="kds-mot-grad"></div>';
      break;
    case 'flowing-waves':
      html = '<div class="kds-mot-wave w1"></div><div class="kds-mot-wave w2"></div>';
      break;
    case 'gentle-pulse':
      html = '<div class="kds-mot-pulse"></div>';
      break;
    case 'twinkling-stars':
      html = Array.from({ length: 14 }, (_, i) => `<span class="kds-mot-star s${i + 1}"></span>`).join('');
      break;
    case 'slow-rotation':
      html = '<div class="kds-mot-ring r1"></div><div class="kds-mot-ring r2"></div>';
      break;
    case 'subtle-light-sweep':
      html = '<div class="kds-mot-sweep"></div>';
      break;
    case 'synthwave-grid':
      html = '<div class="kds-mot-sun"></div><div class="kds-mot-grid"></div>';
      break;
    default:
      break;
  }
  return { active: true, preset: m.preset, vars, html };
}

/* ==========================================================================
   7. TYPOGRAPHY & GEOMETRY
   ========================================================================== */

export function resolveFontFamily(fontId: string | undefined, kind: 'sans' | 'serif' | 'mono' = 'sans'): string {
  const found = FONT_REGISTRY.find(f => f.id === fontId);
  if (found) return found.family;
  if (kind === 'mono') return "'JetBrains Mono', ui-monospace, monospace";
  if (kind === 'serif') return "'Playfair Display', Georgia, serif";
  return "'Space Grotesk', system-ui, sans-serif";
}

export function normalizeTypography(raw: unknown): TypographyConfig {
  const t = (raw && typeof raw === 'object' ? raw : {}) as Partial<TypographyConfig>;
  const validId = (id: unknown, fb: string) =>
    typeof id === 'string' && FONT_REGISTRY.some(f => f.id === id) ? id : fb;
  return {
    headingFont: validId(t.headingFont, 'space-grotesk'),
    bodyFont: validId(t.bodyFont, 'space-grotesk'),
    monoFont: validId(t.monoFont, 'jetbrains-mono'),
    headingWeight: Math.round(clamp(numOr(t.headingWeight, 700), 400, 800) / 100) * 100,
    bodyWeight: Math.round(clamp(numOr(t.bodyWeight, 400), 400, 700) / 100) * 100,
    headingScale: Number(clamp(numOr(t.headingScale, 1), 0.75, 1.5).toFixed(2)),
    bodyScale: Number(clamp(numOr(t.bodyScale, 1), 0.8, 1.35).toFixed(2)),
    lineHeight: Number(clamp(numOr(t.lineHeight, 1.45), 1.1, 2.0).toFixed(2)),
    letterSpacing: Number(clamp(numOr(t.letterSpacing, -0.02), -0.05, 0.15).toFixed(3)),
  };
}

export function normalizeGeometry(raw: unknown, legacyRadius = 12, legacyShadow = 4): GeometryConfig {
  const g = (raw && typeof raw === 'object' ? raw : {}) as Partial<GeometryConfig>;
  const shadowStyle: ShadowStyle =
    g.shadowStyle === 'none' || g.shadowStyle === 'crisp' || g.shadowStyle === 'soft' || g.shadowStyle === 'layered'
      ? g.shadowStyle
      : legacyShadow > 0
        ? 'crisp'
        : 'none';
  const cardStyle: CardAppearance =
    g.cardStyle === 'bordered' || g.cardStyle === 'elevated' || g.cardStyle === 'soft' || g.cardStyle === 'flat'
      ? g.cardStyle
      : 'bordered';
  const buttonStyle: ButtonAppearance =
    g.buttonStyle === 'brutal' || g.buttonStyle === 'solid' || g.buttonStyle === 'outline' || g.buttonStyle === 'soft'
      ? g.buttonStyle
      : legacyShadow > 0
        ? 'brutal'
        : 'solid';
  const inputStyle: InputAppearance =
    g.inputStyle === 'bordered' || g.inputStyle === 'filled' || g.inputStyle === 'underline'
      ? g.inputStyle
      : 'bordered';
  const dividerStyle: DividerStyle =
    g.dividerStyle === 'solid' || g.dividerStyle === 'dashed' || g.dividerStyle === 'dotted' || g.dividerStyle === 'none'
      ? g.dividerStyle
      : 'solid';
  return {
    radius: clamp(numOr(g.radius, legacyRadius), 0, 64),
    borderWidth: Number(clamp(numOr(g.borderWidth, 1.5), 0, 4).toFixed(1)),
    shadowStyle,
    shadowIntensity: Math.round(clamp(numOr(g.shadowIntensity, legacyShadow > 0 ? clamp(legacyShadow * 18, 10, 100) : 0), 0, 100)),
    cardStyle,
    buttonStyle,
    inputStyle,
    dividerStyle,
    spacingScale: Number(clamp(numOr(g.spacingScale, 1), 0.75, 1.4).toFixed(2)),
  };
}

export function computeShadowCss(g: GeometryConfig, inkHex: string): string {
  const k = clamp(g.shadowIntensity, 0, 100) / 100;
  if (g.shadowStyle === 'none' || k <= 0) return 'none';
  const px = Math.max(1, Math.round(k * 8));
  if (g.shadowStyle === 'crisp') return `${px}px ${px}px 0px ${inkHex}`;
  if (g.shadowStyle === 'soft') return `0 ${px * 2}px ${px * 5}px ${hexToRgba(inkHex, Math.round(12 + k * 18))}`;
  return `0 ${px}px ${px * 2}px ${hexToRgba(inkHex, Math.round(10 + k * 12))}, 0 ${px * 3}px ${px * 7}px ${hexToRgba(inkHex, Math.round(8 + k * 14))}`;
}

export function buildTypographyGeometryCssVars(
  typography: TypographyConfig | undefined,
  geometry: GeometryConfig | undefined,
  theme: PartialThemeInput | ThemeConfig,
): Record<string, string> {
  const cfg = resolveThemeConfig(theme);
  const typo = normalizeTypography(typography || cfg.typography);
  const geom = normalizeGeometry(geometry || cfg.geometry, cfg.radius, cfg.shadow);
  return {
    '--ts-heading-font': resolveFontFamily(typo.headingFont, 'sans'),
    '--ts-body-font': resolveFontFamily(typo.bodyFont, 'sans'),
    '--ts-mono-font': resolveFontFamily(typo.monoFont, 'mono'),
    '--ts-heading-weight': String(typo.headingWeight),
    '--ts-body-weight': String(typo.bodyWeight),
    '--ts-heading-scale': String(typo.headingScale),
    '--ts-body-scale': String(typo.bodyScale),
    '--ts-line-height': String(typo.lineHeight),
    '--ts-letter-spacing': `${typo.letterSpacing}em`,
    '--ts-radius': `${geom.radius}px`,
    '--ts-border-width': `${geom.borderWidth}px`,
    '--ts-shadow': computeShadowCss(geom, cfg.tokens.ink),
    '--ts-divider-style': geom.dividerStyle,
    '--ts-spacing-scale': String(geom.spacingScale),
    '--card-radius': `${geom.radius}px`,
    '--card-shadow': `${geom.shadowStyle === 'none' ? 0 : Math.round((geom.shadowIntensity / 100) * 6)}px`,
  };
}

/* ==========================================================================
   8. BLANK / DUPLICATE / STRICT JSON IMPORT & EXPORT
   ========================================================================== */

export function createBlankTheme(name = 'Blank Theme', existingIds: Iterable<string> = []): ThemeConfig {
  const base = resolveThemeConfig({
    id: generateUniqueThemeId(existingIds),
    name,
    cream: '#FFFFFF',
    black: '#18181B',
    orange: '#2563EB',
    border: '#E4E4E7',
    radius: 10,
    shadow: 0,
    pattern: 'solid',
    themeStudio: true,
    canvas: normalizeCanvasBackground({ mode: 'solid', solidColor: '#FFFFFF', solidRole: 'surface' }, '#FFFFFF', '#F4F4F5'),
    layoutGrid: normalizeLayoutGrid({ enabled: false, kind: 'square', spacing: 40, columns: 12, color: '#2563EB', opacity: 20 }),
    decorations: [],
    motion: normalizeMotionConfig({ enabled: false, preset: 'none' }),
    typography: normalizeTypography({}),
    geometry: normalizeGeometry({ radius: 10, borderWidth: 1, shadowStyle: 'none', shadowIntensity: 0, cardStyle: 'bordered', buttonStyle: 'solid' }, 10, 0),
    lockedTokens: [],
  });
  return base;
}

export function duplicateThemeDraft(
  theme: PartialThemeInput | ThemeConfig,
  existingIds: Iterable<string> = [],
): ThemeConfig {
  const base = resolveThemeConfig(theme);
  const copyName = `${base.name || 'Custom Theme'} Copy`.slice(0, 80);
  const taken = base.id ? [base.id, ...existingIds] : [...existingIds];
  return {
    ...JSON.parse(JSON.stringify(base)),
    id: generateUniqueThemeId(taken),
    name: copyName,
    themeStudio: true,
  };
}

export function exportThemeToJson(theme: PartialThemeInput | ThemeConfig): string {
  const cfg = resolveThemeConfig(theme);
  const payload = {
    format: THEME_EXPORT_FORMAT,
    version: THEME_EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    theme: {
      id: cfg.id || `custom-${Date.now().toString(36)}`,
      name: cfg.name || 'Custom Theme',
      use: cfg.use || 'Custom Builder Hall theme',
      cream: cfg.cream,
      black: cfg.black,
      orange: cfg.orange,
      border: cfg.border,
      radius: cfg.radius,
      shadow: cfg.shadow,
      pattern: cfg.pattern,
      tokens: { ...cfg.tokens },
      ...(cfg.lockedTokens?.length ? { lockedTokens: [...cfg.lockedTokens] } : {}),
      ...(cfg.manualOverrides?.length ? { manualOverrides: [...cfg.manualOverrides] } : {}),
      ...(cfg.paletteConfig ? { paletteConfig: { ...cfg.paletteConfig } } : {}),
      ...(cfg.vizPalette ? { vizPalette: [...cfg.vizPalette] } : {}),
      ...(cfg.customPattern ? { customPattern: normalizeCustomPattern(cfg.customPattern) } : {}),
      ...(cfg.canvas ? { canvas: normalizeCanvasBackground(cfg.canvas, cfg.tokens.surface, cfg.tokens.surfaceSoft) } : {}),
      ...(cfg.decorations ? { decorations: normalizeDecorations(cfg.decorations) } : {}),
      ...(cfg.motion ? { motion: normalizeMotionConfig(cfg.motion) } : {}),
      ...(cfg.typography ? { typography: normalizeTypography(cfg.typography) } : {}),
      ...(cfg.geometry ? { geometry: normalizeGeometry(cfg.geometry, cfg.radius, cfg.shadow) } : {}),
      ...(cfg.fx ? { fx: cfg.fx } : {}),
      themeStudio: true,
    },
  };
  return JSON.stringify(payload, null, 2);
}

export function validateThemeImportJson(
  rawText: string,
): { ok: true; theme: ThemeConfig } | { ok: false; error: string } {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    return { ok: false, error: 'Theme file is empty.' };
  }
  if (rawText.length > MAX_THEME_IMPORT_BYTES) {
    return { ok: false, error: 'Theme file exceeds the 2.2 MB safety limit.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, error: 'Invalid JSON file.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Theme file must contain a JSON object.' };
  }
  if (hasUnsafeOwnKey(parsed)) {
    return { ok: false, error: 'Theme file contains forbidden object keys.' };
  }

  const obj = parsed as Record<string, unknown>;
  const candidate =
    obj.format === THEME_EXPORT_FORMAT && obj.theme && typeof obj.theme === 'object' && !Array.isArray(obj.theme)
      ? (obj.theme as Record<string, unknown>)
      : obj;

  // Reject raw code / CSS injection fields explicitly
  for (const forbidden of ['script', 'js', 'source', 'css', 'keyframes', 'eval', 'html']) {
    if (forbidden in candidate && typeof candidate[forbidden] === 'string' && candidate[forbidden]) {
      return { ok: false, error: `Imported theme contains disallowed "${forbidden}" field.` };
    }
  }

  // Validate canvas background image URL strictly if provided
  if (candidate.canvas && typeof candidate.canvas === 'object') {
    const cv = candidate.canvas as Record<string, unknown>;
    if (typeof cv.imageUrl === 'string' && cv.imageUrl.trim()) {
      const check = validateRasterImageDataUrl(cv.imageUrl);
      if (!check.ok) return { ok: false, error: check.error };
    }
  }

  const resolved = resolveThemeConfig({
    id: typeof candidate.id === 'string' ? candidate.id : `imported-${Date.now().toString(36)}`,
    name: typeof candidate.name === 'string' ? candidate.name : 'Imported Theme',
    use: typeof candidate.use === 'string' ? candidate.use : 'Imported Theme',
    cream: typeof candidate.cream === 'string' ? candidate.cream : undefined,
    black: typeof candidate.black === 'string' ? candidate.black : undefined,
    orange: typeof candidate.orange === 'string' ? candidate.orange : undefined,
    border: typeof candidate.border === 'string' ? candidate.border : undefined,
    radius: candidate.radius as number | undefined,
    shadow: candidate.shadow as number | undefined,
    pattern: typeof candidate.pattern === 'string' ? candidate.pattern : undefined,
    customPattern: candidate.customPattern as ThemeConfig['customPattern'],
    tokens: candidate.tokens as Partial<Record<SemanticTokenKey, string>> | undefined,
    vizPalette: Array.isArray(candidate.vizPalette) ? (candidate.vizPalette as string[]) : undefined,
    lockedTokens: Array.isArray(candidate.lockedTokens) ? (candidate.lockedTokens as SemanticTokenKey[]) : undefined,
    manualOverrides: Array.isArray(candidate.manualOverrides) ? (candidate.manualOverrides as SemanticTokenKey[]) : undefined,
    paletteConfig: candidate.paletteConfig as ThemeConfig['paletteConfig'],
    canvas: candidate.canvas as CanvasBackgroundConfig | undefined,
    layoutGrid: candidate.layoutGrid as ThemeConfig['layoutGrid'],
    decorations: candidate.decorations as DecorationLayerConfig[] | undefined,
    motion: candidate.motion as MotionConfig | undefined,
    typography: candidate.typography as TypographyConfig | undefined,
    geometry: candidate.geometry as GeometryConfig | undefined,
    themeStudio: true,
  });

  return { ok: true, theme: resolved };
}
