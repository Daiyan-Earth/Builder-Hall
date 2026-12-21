import {
  ALLOWED_PALETTE_STYLES,
  SEMANTIC_TOKEN_KEYS,
  normalizePaletteConfig,
  resolveThemeConfig,
  type PaletteGenerationConfig,
  type PaletteStyleId,
  type PartialThemeInput,
  type SemanticTokenKey,
  type ThemeConfig,
} from '../../theme.ts';

export const EDITOR_PREFS_KEY = 'kds-theme-studio-prefs:v1';

export type ColorEditorMode = 'simple' | 'advanced';

export interface ThemeStudioEditorPrefs {
  colorMode: ColorEditorMode;
  lastSection: string;
  protectReadability: boolean;
  matchRelatedColors: boolean;
}

export const DEFAULT_EDITOR_PREFS: ThemeStudioEditorPrefs = {
  colorMode: 'simple',
  lastSection: 'colors',
  protectReadability: true,
  matchRelatedColors: true,
};

export const STUDIO_NAV_SECTIONS: ReadonlyArray<{ id: string; label: string; icon: string }> = [
  { id: 'styles', label: 'Styles', icon: '◈' },
  { id: 'colors', label: 'Colors', icon: '●' },
  { id: 'fonts', label: 'Fonts', icon: 'Aa' },
  { id: 'background', label: 'Background', icon: '▦' },
  { id: 'decorations', label: 'Decorations', icon: '✦' },
  { id: 'shapes', label: 'Shapes & Cards', icon: '▢' },
  { id: 'animation', label: 'Animation', icon: '◌' },
  { id: 'my-themes', label: 'My Themes', icon: '▤' },
];

export const PALETTE_STYLE_LABELS: Record<PaletteStyleId, string> = {
  minimal: 'Minimal',
  professional: 'Professional',
  vibrant: 'Vibrant',
  pastel: 'Pastel',
  dark: 'Dark',
  monochrome: 'Monochrome',
  editorial: 'Editorial',
};

export interface SemanticTokenMeta {
  key: SemanticTokenKey;
  label: string;
  desc: string;
  pairBg?: SemanticTokenKey;
  pairLabel?: string;
}

export interface SemanticTokenGroup {
  id: string;
  label: string;
  tokens: SemanticTokenMeta[];
}

export const ADVANCED_TOKEN_GROUPS: readonly SemanticTokenGroup[] = [
  {
    id: 'backgrounds',
    label: 'Backgrounds',
    tokens: [
      { key: 'background', label: 'Background', desc: 'Outer backdrop around slides' },
      { key: 'surface', label: 'Surface', desc: 'Main slide background' },
      { key: 'surfaceSoft', label: 'Cards & Panels', desc: 'Subtle secondary panel fill' },
      { key: 'surfaceElevated', label: 'Elevated Surface', desc: 'Raised cards and overlays' },
    ],
  },
  {
    id: 'text',
    label: 'Text',
    tokens: [
      { key: 'ink', label: 'Main Text', desc: 'Titles and primary copy', pairBg: 'surface', pairLabel: 'on Surface' },
      { key: 'muted', label: 'Secondary Text', desc: 'Descriptions and captions', pairBg: 'surface', pairLabel: 'on Surface' },
    ],
  },
  {
    id: 'interactive',
    label: 'Primary & Interactive',
    tokens: [
      { key: 'accent', label: 'Primary Color', desc: 'Buttons, highlights, and key accents', pairBg: 'surface', pairLabel: 'on Surface' },
      { key: 'accentHover', label: 'Hover Color', desc: 'Active button hover fill', pairBg: 'onAccent', pairLabel: 'vs Button text' },
      { key: 'onAccent', label: 'Button Text', desc: 'Label text on primary buttons', pairBg: 'accent', pairLabel: 'on Primary' },
    ],
  },
  {
    id: 'borders',
    label: 'Borders',
    tokens: [
      { key: 'border', label: 'Border', desc: 'Hairline dividers and card frames' },
      { key: 'borderStrong', label: 'Strong Border', desc: 'High-contrast outlines and rules', pairBg: 'surface', pairLabel: 'on Surface' },
    ],
  },
  {
    id: 'status',
    label: 'Status Colors',
    tokens: [
      { key: 'success', label: 'Success', desc: 'Positive states and pass badges', pairBg: 'surface', pairLabel: 'on Surface' },
      { key: 'warning', label: 'Warning', desc: 'Review and caution indicators', pairBg: 'surface', pairLabel: 'on Surface' },
      { key: 'danger', label: 'Danger', desc: 'Errors and alert states', pairBg: 'surface', pairLabel: 'on Surface' },
    ],
  },
  {
    id: 'accessibility',
    label: 'Accessibility',
    tokens: [
      { key: 'selection', label: 'Selection', desc: 'Highlight and selected artwork' },
      { key: 'focusRing', label: 'Focus Ring', desc: 'Keyboard focus outline', pairBg: 'surface', pairLabel: 'on Surface' },
    ],
  },
];

export type SimpleControlId =
  | 'background'
  | 'mainText'
  | 'secondaryText'
  | 'primary'
  | 'cards'
  | 'decorations';

export interface SimpleControlMeta {
  id: SimpleControlId;
  label: string;
  desc: string;
  primaryRole: SemanticTokenKey;
  relatedRoles: SemanticTokenKey[];
}

export const SIMPLE_COLOR_CONTROLS: readonly SimpleControlMeta[] = [
  { id: 'background', label: 'Background', desc: 'Main slide color', primaryRole: 'surface', relatedRoles: ['background', 'surface'] },
  { id: 'mainText', label: 'Main text', desc: 'Titles and primary copy', primaryRole: 'ink', relatedRoles: ['ink'] },
  { id: 'secondaryText', label: 'Secondary text', desc: 'Descriptions and captions', primaryRole: 'muted', relatedRoles: ['muted'] },
  { id: 'primary', label: 'Primary color', desc: 'Buttons and highlights', primaryRole: 'accent', relatedRoles: ['accent', 'accentHover', 'onAccent', 'selection', 'focusRing'] },
  { id: 'cards', label: 'Cards & panels', desc: 'Supporting surfaces', primaryRole: 'surfaceSoft', relatedRoles: ['surfaceSoft', 'surfaceElevated'] },
  { id: 'decorations', label: 'Decorations', desc: 'Linked glows and artwork', primaryRole: 'selection', relatedRoles: ['selection'] },
];

export function normalizeManualOverrides(raw: unknown): SemanticTokenKey[] {
  if (!Array.isArray(raw)) return [];
  const valid = raw.filter((k): k is SemanticTokenKey =>
    typeof k === 'string' && SEMANTIC_TOKEN_KEYS.includes(k as SemanticTokenKey),
  );
  return Array.from(new Set(valid));
}

export function normalizeCompatibleTheme(raw: PartialThemeInput | ThemeConfig | null | undefined): ThemeConfig {
  const base = resolveThemeConfig(raw || {});
  base.themeStudio = true;
  base.lockedTokens = Array.isArray(base.lockedTokens) ? Array.from(new Set(base.lockedTokens)) : [];
  base.manualOverrides = normalizeManualOverrides(base.manualOverrides);
  const pc = normalizePaletteConfig(base.paletteConfig);
  if (pc) base.paletteConfig = pc;
  return base;
}

export function getDefaultPaletteConfig(theme: ThemeConfig): PaletteGenerationConfig {
  if (theme.paletteConfig && ALLOWED_PALETTE_STYLES.includes(theme.paletteConfig.style)) {
    return { ...theme.paletteConfig };
  }
  const lum = (hex: string) => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return 0.9;
    const c = (i: number) => {
      const s = parseInt(clean.slice(i, i + 2), 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * c(0) + 0.7152 * c(2) + 0.0722 * c(4);
  };
  const isDark = lum(theme.tokens.surface) < 0.22;
  return {
    primaryColor: theme.tokens.accent,
    style: isDark ? 'dark' : 'professional',
    mode: isDark ? 'dark' : 'light',
    seed: 1,
  };
}

export function loadEditorPrefs(): ThemeStudioEditorPrefs {
  try {
    const raw = localStorage.getItem(EDITOR_PREFS_KEY);
    if (!raw) return { ...DEFAULT_EDITOR_PREFS };
    const parsed = JSON.parse(raw) as Partial<ThemeStudioEditorPrefs>;
    return {
      colorMode: parsed.colorMode === 'advanced' ? 'advanced' : 'simple',
      lastSection: typeof parsed.lastSection === 'string' && STUDIO_NAV_SECTIONS.some(s => s.id === parsed.lastSection)
        ? parsed.lastSection
        : 'colors',
      protectReadability: parsed.protectReadability !== false,
      matchRelatedColors: parsed.matchRelatedColors !== false,
    };
  } catch {
    return { ...DEFAULT_EDITOR_PREFS };
  }
}

export function saveEditorPrefs(prefs: Partial<ThemeStudioEditorPrefs>): void {
  try {
    const cur = loadEditorPrefs();
    localStorage.setItem(EDITOR_PREFS_KEY, JSON.stringify({ ...cur, ...prefs }));
  } catch {
    // Non-fatal: editor prefs are convenience UI state only.
  }
}
