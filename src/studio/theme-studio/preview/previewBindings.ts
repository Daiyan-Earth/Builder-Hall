import type { SemanticTokenKey, ThemeConfig } from '../../theme.ts';

export type PreviewBindingKind =
  | 'heading'
  | 'body'
  | 'background'
  | 'pattern'
  | 'glow'
  | 'decoration'
  | 'button'
  | 'card'
  | 'chart'
  | 'divider';

export interface PreviewBindingTarget {
  kind: PreviewBindingKind;
  label: string;
  section: string;
  colorRole?: SemanticTokenKey;
  layerId?: string;
  source?: 'decoration' | 'canvas-gradient' | 'pattern-halo' | 'token';
  stopIndex?: number;
}

export interface AmbientEffectDescriptor {
  id: string;
  label: string;
  source: 'decoration' | 'canvas-gradient' | 'pattern-halo';
  layerId?: string;
  stopIndex?: number;
  color: string;
  colorRole?: string;
  opacity?: number;
  blur?: number;
  size?: number;
  visible: boolean;
}

const GLOW_SHAPES = new Set(['glow-orb', 'radial-glow', 'light-spot', 'light-ray']);

/**
 * Inspects the theme's REAL declarative layers to list ambient glow/gradient effects.
 * Never guesses by matching hex strings.
 */
export function detectAmbientEffects(theme: ThemeConfig): AmbientEffectDescriptor[] {
  const effects: AmbientEffectDescriptor[] = [];

  if (Array.isArray(theme.decorations)) {
    for (const layer of theme.decorations) {
      if (!layer) continue;
      if (GLOW_SHAPES.has(layer.shape)) {
        effects.push({
          id: `decor:${layer.id}`,
          label: layer.label || 'Background glow',
          source: 'decoration',
          layerId: layer.id,
          color: layer.color,
          colorRole: layer.colorRole,
          opacity: layer.opacity,
          blur: layer.blur,
          size: Math.round((layer.w + layer.h) * 0.5),
          visible: layer.visible !== false,
        });
      }
    }
  }

  if (theme.canvas?.mode === 'gradient' && Array.isArray(theme.canvas.stops)) {
    theme.canvas.stops.forEach((stop, idx) => {
      effects.push({
        id: `cv-stop:${idx}`,
        label: `Canvas gradient stop ${idx + 1} (${stop.pos}%)`,
        source: 'canvas-gradient',
        stopIndex: idx,
        color: stop.color,
        colorRole: stop.colorRole,
        opacity: theme.canvas?.intensity,
        visible: true,
      });
    });
  }

  if (theme.pattern === 'halo') {
    effects.push({
      id: 'pat-halo:0',
      label: 'Ambient Halo pattern glow',
      source: 'pattern-halo',
      color: theme.tokens.accent,
      colorRole: 'accent',
      visible: true,
    });
  }

  return effects;
}

/**
 * Maps a semantic color role to exact CSS selectors inside the preview stage
 * for reverse highlighting (matches by real binding attributes, NEVER hex equality).
 */
export function getRoleBindingSelectors(role: SemanticTokenKey): string[] {
  switch (role) {
    case 'surface':
    case 'background':
      return ['[data-bind-role="surface"]', '[data-bind-role="background"]', '.kds-ts-bg-layer'];
    case 'surfaceSoft':
    case 'surfaceElevated':
      return ['[data-bind-role="surfaceSoft"]', '[data-bind-role="surfaceElevated"]', '.ts-pv-card'];
    case 'ink':
      return ['[data-bind-role="ink"]'];
    case 'muted':
      return ['[data-bind-role="muted"]'];
    case 'accent':
    case 'accentHover':
      return ['[data-bind-role="accent"]', '.ts-pv-btn'];
    case 'onAccent':
      return ['[data-bind-role="onAccent"]', '.ts-pv-btn'];
    case 'border':
    case 'borderStrong':
      return ['[data-bind-role="border"]', '[data-bind-role="borderStrong"]', '.ts-pv-card', '.ts-pv-divider'];
    case 'selection':
      return ['[data-bind-role="selection"]', '[data-decor-role="selection"]'];
    case 'success':
      return ['[data-bind-role="success"]'];
    case 'warning':
      return ['[data-bind-role="warning"]'];
    case 'danger':
      return ['[data-bind-role="danger"]'];
    case 'focusRing':
      return ['[data-bind-role="focusRing"]', '.ts-pv-btn', '.ts-pv-input'];
    default:
      return [];
  }
}

export interface FixedColorElementNote {
  id: string;
  label: string;
  count: number;
}

/**
 * Scans an isolated slide snapshot for elements using explicit fixed color overrides
 * so `My Slides` can inform the user without silently mutating the slide.
 */
export function scanSlideFixedColors(slide: { elements?: Array<Record<string, unknown>> } | null | undefined): FixedColorElementNote[] {
  if (!slide || !Array.isArray(slide.elements)) return [];
  const counts = new Map<string, number>();
  for (const el of slide.elements) {
    if (!el || typeof el !== 'object') continue;
    const hasFixed =
      el.colorRole === 'fixed' ||
      el.bgRole === 'fixed' ||
      el.fillRole === 'fixed' ||
      el.borderRole === 'fixed' ||
      el.strokeRole === 'fixed';
    if (hasFixed) {
      const kind = String(el.type || 'element');
      counts.set(kind, (counts.get(kind) || 0) + 1);
    }
  }
  return Array.from(counts.entries()).map(([kind, count]) => ({
    id: kind,
    label: kind.replace(/-/g, ' '),
    count,
  }));
}

export function classifyLayerLabel(shape: string, label: string): PreviewBindingKind {
  return GLOW_SHAPES.has(shape) || /glow|orb|light|halo/i.test(label) ? 'glow' : 'decoration';
}

export function describePosition(x: number, y: number): string {
  const v = y < 35 ? 'Top' : y > 65 ? 'Bottom' : 'Middle';
  const h = x < 35 ? 'left' : x > 65 ? 'right' : 'center';
  return `${v} ${h}`;
}
