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
  const decor = (r: string) => `[data-decor-role="${r}"]`;
  const bind = (r: string) => `[data-bind-role="${r}"]`;
  switch (role) {
    case 'surface':
    case 'background':
      return [bind('surface'), bind('background'), '.kds-ts-bg-layer'];
    case 'surfaceSoft':
    case 'surfaceElevated':
      return [
        bind('surfaceSoft'),
        bind('surface-soft'),
        bind('surfaceElevated'),
        bind('surface-elevated'),
        '.ts-pv-card',
      ];
    case 'ink':
      return [bind('ink'), decor('ink')];
    case 'muted':
      return [bind('muted'), decor('muted')];
    case 'accent':
    case 'accentHover':
      return [
        bind('accent'),
        bind('accentHover'),
        bind('accent-hover'),
        decor('accent'),
        '.ts-pv-btn',
      ];
    case 'onAccent':
      return [bind('onAccent'), bind('on-accent'), '.ts-pv-btn'];
    case 'border':
    case 'borderStrong':
      return [
        bind('border'),
        bind('borderStrong'),
        bind('border-strong'),
        decor('border-strong'),
        '.ts-pv-card',
        '.ts-pv-divider',
      ];
    case 'selection':
      return [bind('selection'), decor('selection')];
    case 'success':
      return [bind('success'), decor('success')];
    case 'warning':
      return [bind('warning'), decor('warning')];
    case 'danger':
      return [bind('danger'), decor('danger')];
    case 'focusRing':
      return [bind('focusRing'), bind('focus-ring'), '.ts-pv-btn', '.ts-pv-input'];
    default:
      return [];
  }
}

export interface HitTestableDecoration {
  id: string;
  label: string;
  shape: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  visible?: boolean;
  color?: string;
  colorRole?: string;
  opacity?: number;
  blur?: number;
}

/**
 * Returns visible decoration layers intersecting the given percentage coordinate
 * `(xPct, yPct)` on the 1280×720 stage, ordered top-most first.
 * Accounts for layer rotation by inverse-transforming the click point.
 */
export function hitTestDecorationsAtPoint(
  decorations: HitTestableDecoration[] | undefined,
  xPct: number,
  yPct: number,
): HitTestableDecoration[] {
  if (!Array.isArray(decorations) || !decorations.length) return [];
  const hits: HitTestableDecoration[] = [];
  const stageW = 1280;
  const stageH = 720;
  const px = (xPct / 100) * stageW;
  const py = (yPct / 100) * stageH;

  // Iterate back-to-front reversed so top-most rendered layer appears first.
  for (let i = decorations.length - 1; i >= 0; i -= 1) {
    const layer = decorations[i];
    if (!layer || layer.visible === false) continue;
    const cx = (Number(layer.x ?? 50) / 100) * stageW;
    const cy = (Number(layer.y ?? 50) / 100) * stageH;
    const rx = Math.max(8, ((Number(layer.w ?? 20) / 100) * stageW) / 2);
    const ry = Math.max(8, ((Number(layer.h ?? 20) / 100) * stageH) / 2);
    const rad = (-(Number(layer.rotation || 0)) * Math.PI) / 180;
    const dx = px - cx;
    const dy = py - cy;
    const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
    const shape = layer.shape || 'circle';
    if (shape === 'circle' || shape === 'ring' || shape === 'glow-orb' || shape === 'radial-glow' || shape === 'light-spot') {
      const normDist = (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry);
      if (normDist <= 1.05) hits.push(layer);
    } else if (shape === 'border-frame') {
      const insideOuter = Math.abs(lx) <= rx && Math.abs(ly) <= ry;
      const edgeBand = Math.max(24, Math.min(rx, ry) * 0.14);
      const nearEdge = Math.abs(lx) >= rx - edgeBand || Math.abs(ly) >= ry - edgeBand;
      if (insideOuter && nearEdge) hits.push(layer);
    } else if (Math.abs(lx) <= rx && Math.abs(ly) <= ry) {
      hits.push(layer);
    }
  }
  return hits;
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

