import { resolveThemeConfig, type ThemeConfig } from '../../theme.ts';
import type { PartialThemeInput } from '../../theme.ts';

export type PaletteCategory =
  | 'Professional'
  | 'Education'
  | 'Technology'
  | 'Nature'
  | 'Pastel'
  | 'Minimal'
  | 'High contrast'
  | 'Dark'
  | 'Creative';

export interface CuratedPalettePreset {
  id: string;
  name: string;
  category: PaletteCategory;
  mode: 'light' | 'dark';
  use: string;
  cream: string;
  black: string;
  orange: string;
  border: string;
  radius?: number;
  shadow?: number;
  pattern?: ThemeConfig['pattern'];
  headingFont?: string;
  bodyFont?: string;
}

export const PALETTE_CATEGORIES: readonly PaletteCategory[] = [
  'Professional',
  'Education',
  'Technology',
  'Nature',
  'Pastel',
  'Minimal',
  'High contrast',
  'Dark',
  'Creative',
];

export const CURATED_PALETTES: readonly CuratedPalettePreset[] = [
  // Professional
  { id: 'slate-executive', name: 'Slate Executive', category: 'Professional', mode: 'light', use: 'Board decks & reports', cream: '#F8FAFC', black: '#0F172A', orange: '#1D4ED8', border: '#CBD5E1', radius: 10, shadow: 1, pattern: 'solid', headingFont: 'inter', bodyFont: 'inter' },
  { id: 'navy-ledger', name: 'Navy Ledger', category: 'Professional', mode: 'light', use: 'Finance & consulting', cream: '#F9FAFB', black: '#10243E', orange: '#0F766E', border: '#D1D5DB', radius: 8, shadow: 0, pattern: 'lines', headingFont: 'playfair', bodyFont: 'inter' },
  { id: 'graphite-amber', name: 'Graphite Amber', category: 'Professional', mode: 'light', use: 'Strategy reviews', cream: '#FAF9F6', black: '#1F2937', orange: '#B45309', border: '#E5E0D8', radius: 10, shadow: 2, pattern: 'dots' },
  // Education
  { id: 'campus-notebook', name: 'Campus Notebook', category: 'Education', mode: 'light', use: 'Lectures & workshops', cream: '#FFFDF7', black: '#1E293B', orange: '#2563EB', border: '#E2E8F0', radius: 12, shadow: 2, pattern: 'ruled', headingFont: 'georgia', bodyFont: 'inter' },
  { id: 'library-linen', name: 'Library Linen', category: 'Education', mode: 'light', use: 'Humanities & reading', cream: '#FAF5EC', black: '#2A2118', orange: '#9A3412', border: '#E2D6C5', radius: 8, shadow: 1, pattern: 'solid', headingFont: 'playfair', bodyFont: 'georgia' },
  { id: 'chalkboard-mint', name: 'Chalkboard Mint', category: 'Education', mode: 'dark', use: 'Interactive lessons', cream: '#122620', black: '#F4F7F5', orange: '#6EE7B7', border: '#26443B', radius: 12, shadow: 2, pattern: 'dots' },
  // Technology
  { id: 'electric-indigo', name: 'Electric Indigo', category: 'Technology', mode: 'light', use: 'Product launches', cream: '#F7F5FF', black: '#1E1535', orange: '#6D28D9', border: '#DDD6FE', radius: 14, shadow: 2, pattern: 'dots', headingFont: 'space-grotesk', bodyFont: 'inter' },
  { id: 'carbon-cyan', name: 'Carbon Cyan', category: 'Technology', mode: 'dark', use: 'Developer talks', cream: '#0B1220', black: '#F1F5F9', orange: '#38BDF8', border: '#1E293B', radius: 12, shadow: 2, pattern: 'cross', headingFont: 'jetbrains-mono', bodyFont: 'inter' },
  { id: 'cloud-cobalt', name: 'Cloud Cobalt', category: 'Technology', mode: 'light', use: 'Architecture docs', cream: '#F4F8FF', black: '#0F1F3D', orange: '#0284C7', border: '#CFE0F5', radius: 10, shadow: 1, pattern: 'solid' },
  // Nature
  { id: 'matcha-paper', name: 'Matcha Paper', category: 'Nature', mode: 'light', use: 'Calm botanical design', cream: '#F6FAF2', black: '#1E5B31', orange: '#C7ED21', border: '#D4E2D2', radius: 14, shadow: 2, pattern: 'dots', headingFont: 'space-grotesk', bodyFont: 'inter' },
  { id: 'terracotta-sun', name: 'Terracotta Sun', category: 'Nature', mode: 'light', use: 'Organic storytelling', cream: '#FDF6F0', black: '#3B2314', orange: '#C2410C', border: '#E8D5C4', radius: 14, shadow: 1, pattern: 'solid' },
  { id: 'fjord-pine', name: 'Fjord Pine', category: 'Nature', mode: 'light', use: 'Sustainability & eco', cream: '#F3F7F5', black: '#1B3A2F', orange: '#2F855A', border: '#CAD9D2', radius: 12, shadow: 1, pattern: 'solid' },
  // Pastel
  { id: 'peach-sorbet', name: 'Peach Sorbet', category: 'Pastel', mode: 'light', use: 'Soft pitches & wellness', cream: '#FFF7F3', black: '#3D241C', orange: '#E06B47', border: '#F2DDD3', radius: 18, shadow: 1, pattern: 'halo' },
  { id: 'lavender-mist', name: 'Lavender Mist', category: 'Pastel', mode: 'light', use: 'Creative briefings', cream: '#F8F5FF', black: '#251442', orange: '#7C3AED', border: '#E5D9F5', radius: 16, shadow: 1, pattern: 'dots' },
  { id: 'sky-macaron', name: 'Sky Macaron', category: 'Pastel', mode: 'light', use: 'Friendly onboarding', cream: '#F2F9FF', black: '#18324A', orange: '#0EA5E9', border: '#D0E6F7', radius: 18, shadow: 1, pattern: 'solid' },
  // Minimal
  { id: 'pure-paper', name: 'Pure Paper', category: 'Minimal', mode: 'light', use: 'Quiet typography', cream: '#FFFFFF', black: '#18181B', orange: '#3F3F46', border: '#E4E4E7', radius: 6, shadow: 0, pattern: 'solid' },
  { id: 'warm-stone', name: 'Warm Stone', category: 'Minimal', mode: 'light', use: 'Editorial portfolios', cream: '#F5F4F0', black: '#22211E', orange: '#57534E', border: '#DFDDD6', radius: 8, shadow: 0, pattern: 'solid' },
  { id: 'mist-mono', name: 'Mist Mono', category: 'Minimal', mode: 'light', use: 'Clean documentation', cream: '#F4F6F8', black: '#1A1F24', orange: '#0F172A', border: '#D8DEE6', radius: 6, shadow: 0, pattern: 'solid' },
  // High contrast
  { id: 'hc-daylight', name: 'High Contrast Light', category: 'High contrast', mode: 'light', use: 'Maximum readability', cream: '#FFFFFF', black: '#000000', orange: '#0044CC', border: '#111111', radius: 8, shadow: 2, pattern: 'solid' },
  { id: 'hc-midnight', name: 'High Contrast Dark', category: 'High contrast', mode: 'dark', use: 'Accessibility dark', cream: '#0A0A0A', black: '#FFFFFF', orange: '#FFD400', border: '#666666', radius: 8, shadow: 0, pattern: 'solid' },
  // Dark
  { id: 'obsidian-coral', name: 'Obsidian Coral', category: 'Dark', mode: 'dark', use: 'Keynote presentations', cream: '#111114', black: '#F5F5F7', orange: '#FB7185', border: '#2D2D35', radius: 14, shadow: 2, pattern: 'halo' },
  { id: 'deep-cosmos', name: 'Deep Cosmos', category: 'Dark', mode: 'dark', use: 'Night mode showcases', cream: '#0D1021', black: '#EEF2FF', orange: '#818CF8', border: '#242A4A', radius: 14, shadow: 2, pattern: 'dots' },
  // Creative
  { id: 'studio-pop', name: 'Studio Pop', category: 'Creative', mode: 'light', use: 'Playful workshops', cream: '#FFFBEB', black: '#18181B', orange: '#E11D48', border: '#FDE68A', radius: 16, shadow: 4, pattern: 'dots', headingFont: 'syne', bodyFont: 'space-grotesk' },
  { id: 'sunset-poster', name: 'Sunset Poster', category: 'Creative', mode: 'light', use: 'Events & showcases', cream: '#FFF4ED', black: '#1C1917', orange: '#EA580C', border: '#FED7AA', radius: 14, shadow: 3, pattern: 'diag', headingFont: 'syne', bodyFont: 'inter' },
];

export type PartialApplyScope =
  | 'all'
  | 'colors'
  | 'fonts'
  | 'background'
  | 'decorations'
  | 'shapes'
  | 'animation';

export function buildThemeFromPreset(preset: CuratedPalettePreset): ThemeConfig {
  return resolveThemeConfig({
    id: preset.id,
    name: preset.name,
    use: preset.use,
    cream: preset.cream,
    black: preset.black,
    orange: preset.orange,
    border: preset.border,
    radius: preset.radius ?? 12,
    shadow: preset.shadow ?? 2,
    pattern: preset.pattern ?? 'solid',
    themeStudio: true,
    paletteConfig: {
      primaryColor: preset.orange,
      style: preset.mode === 'dark' ? 'dark' : 'professional',
      mode: preset.mode,
      seed: 1,
    },
    ...(preset.headingFont || preset.bodyFont
      ? {
          typography: {
            headingFont: preset.headingFont || 'space-grotesk',
            bodyFont: preset.bodyFont || 'inter',
            monoFont: 'jetbrains-mono',
            headingWeight: 700,
            bodyWeight: 400,
            headingScale: 1,
            bodyScale: 1,
            lineHeight: 1.45,
            letterSpacing: -0.02,
          },
        }
      : {}),
  });
}

/**
 * Applies either an entire source theme or only a chosen slice (colors, fonts,
 * background, decorations, shapes, or animation) while preserving unrelated settings.
 */
export function applyPartialStyle(
  current: ThemeConfig,
  sourceInput: PartialThemeInput | ThemeConfig,
  scope: PartialApplyScope = 'all',
): ThemeConfig {
  const source = resolveThemeConfig(sourceInput);
  if (scope === 'all') {
    return {
      ...JSON.parse(JSON.stringify(source)),
      id: current.id || source.id,
      name: current.name || source.name,
      themeStudio: true,
    };
  }
  const next: ThemeConfig = JSON.parse(JSON.stringify(current));
  next.themeStudio = true;
  if (scope === 'colors') {
    next.cream = source.cream;
    next.black = source.black;
    next.orange = source.orange;
    next.border = source.border;
    next.tokens = { ...source.tokens };
    if (source.vizPalette) next.vizPalette = [...source.vizPalette];
    if (source.paletteConfig) next.paletteConfig = { ...source.paletteConfig };
  } else if (scope === 'fonts' && source.typography) {
    next.typography = JSON.parse(JSON.stringify(source.typography));
  } else if (scope === 'background') {
    next.pattern = source.pattern;
    if (source.customPattern) next.customPattern = JSON.parse(JSON.stringify(source.customPattern));
    if (source.canvas) next.canvas = JSON.parse(JSON.stringify(source.canvas));
  } else if (scope === 'decorations') {
    next.decorations = JSON.parse(JSON.stringify(source.decorations || []));
  } else if (scope === 'shapes') {
    next.radius = source.radius;
    next.shadow = source.shadow;
    if (source.geometry) next.geometry = JSON.parse(JSON.stringify(source.geometry));
  } else if (scope === 'animation') {
    if (source.motion) next.motion = JSON.parse(JSON.stringify(source.motion));
  }
  return next;
}
