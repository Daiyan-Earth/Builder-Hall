/**
 * Single authoritative canvas pattern and editor layout-grid builder for Builder Hall.
 * Shared across the main editor, Theme Studio, thumbnails, presentation mode,
 * and standalone HTML exports.
 */
import { clamp, hexToRgba } from './sanitize.ts';

export const CUSTOM_PATTERN_KINDS = [
  'dots',
  'grid',
  'iso',
  'hlines',
  'vlines',
  'stripes',
  'crosshatch',
  'chevron',
  'hex',
  'triangles',
  'waves',
  'rings',
  'checker',
  'circles',
  'organic',
] as const;

export type CustomPatternKind = (typeof CUSTOM_PATTERN_KINDS)[number];

export const PATTERN_LABELS: Record<CustomPatternKind, string> = {
  dots: 'Dots',
  grid: 'Square Grid',
  iso: 'Isometric Grid',
  hlines: 'Horizontal Lines',
  vlines: 'Vertical Lines',
  stripes: 'Diagonal Lines',
  crosshatch: 'Crosshatch',
  chevron: 'Chevron',
  hex: 'Hexagons',
  triangles: 'Triangles',
  waves: 'Waves',
  rings: 'Rings',
  checker: 'Checkerboard',
  circles: 'Circles',
  organic: 'Organic',
};

export interface CustomPatternConfig {
  kind: CustomPatternKind;
  color: string;
  opacity: number;
  size: number;
  weight: number;
  angle: number;
  spacing?: number;
}

export const LAYOUT_GRID_KINDS = ['square', 'dotted', 'columns', 'baseline', 'isometric'] as const;
export type LayoutGridKind = (typeof LAYOUT_GRID_KINDS)[number];

export interface LayoutGridConfig {
  enabled: boolean;
  kind: LayoutGridKind;
  spacing: number;
  columns: number;
  color: string;
  opacity: number;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

const numOr = (v: unknown, fb: number): number => {
  if (v === '' || v == null || typeof v === 'boolean') return fb;
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};

const normHex = (v: unknown, fb = '#121212'): string => {
  const s = String(v ?? '').trim();
  if (HEX6.test(s)) return s.toUpperCase();
  const m3 = s.match(/^#([0-9a-fA-F]{3})$/);
  if (m3) {
    const [r, g, b] = m3[1].toUpperCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fb;
};

export function normalizeCustomPattern(raw: unknown): CustomPatternConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<CustomPatternConfig>;
  const kind = CUSTOM_PATTERN_KINDS.includes(c.kind as CustomPatternKind) ? (c.kind as CustomPatternKind) : 'dots';
  const out: CustomPatternConfig = {
    kind,
    color: normHex(c.color, '#121212'),
    size: clamp(numOr(c.size, 28), 12, 80),
    weight: clamp(numOr(c.weight, 1.5), 1, 8),
    opacity: clamp(numOr(c.opacity, 18), 4, 50),
    angle: clamp(numOr(c.angle, 0), 0, 180),
  };
  if (c.spacing !== undefined) {
    out.spacing = clamp(numOr(c.spacing, 0), 0, 64);
  }
  return out;
}

/**
 * Maps legacy named theme patterns (dots, lines, cross, diag, iso, checker, ruled, halo)
 * into the authoritative custom pattern generator so one renderer powers every pattern.
 */
export function legacyPatternToCustomConfig(
  patternName: string | undefined,
  inkHex = '#121212',
  accentHex = '#FF5500',
): CustomPatternConfig | null {
  const ink = normHex(inkHex, '#121212');
  const accent = normHex(accentHex, '#FF5500');
  switch (patternName) {
    case 'dots':
      return { kind: 'dots', color: ink, opacity: 15, size: 24, weight: 1.1, angle: 0 };
    case 'lines':
      return { kind: 'grid', color: ink, opacity: 8, size: 32, weight: 1, angle: 0 };
    case 'cross':
      return { kind: 'crosshatch', color: accent, opacity: 16, size: 28, weight: 1, angle: 0 };
    case 'diag':
      return { kind: 'stripes', color: ink, opacity: 7, size: 16, weight: 1, angle: 135 };
    case 'iso':
      return { kind: 'iso', color: ink, opacity: 8, size: 28, weight: 1, angle: 0 };
    case 'checker':
      return { kind: 'checker', color: ink, opacity: 6, size: 40, weight: 1, angle: 0 };
    case 'ruled':
      return { kind: 'hlines', color: ink, opacity: 11, size: 28, weight: 1, angle: 0 };
    case 'solid':
    case 'halo':
    default:
      return null;
  }
}

export function buildCustomPatternCss(rawCfg: unknown): {
  backgroundImage: string;
  backgroundSize: string;
  backgroundRepeat?: string;
} {
  const c = normalizeCustomPattern(rawCfg);
  const rgba = hexToRgba(c.color, c.opacity);
  const gap = clamp(numOr(c.spacing, 0), 0, 64);
  const s = c.size;
  const pitch = s + gap;
  const w = c.weight;
  const a = c.angle;

  if (c.kind === 'stripes') {
    return {
      backgroundImage: `repeating-linear-gradient(${a}deg, ${rgba} 0 ${w}px, transparent ${w}px ${pitch}px)`,
      backgroundSize: 'auto',
    };
  }
  if (c.kind === 'hlines') {
    return {
      backgroundImage: `repeating-linear-gradient(${a}deg, transparent 0 ${Math.max(1, pitch - w)}px, ${rgba} ${Math.max(1, pitch - w)}px ${pitch}px)`,
      backgroundSize: 'auto',
    };
  }
  if (c.kind === 'vlines') {
    const deg = (a + 90) % 360;
    return {
      backgroundImage: `repeating-linear-gradient(${deg}deg, transparent 0 ${Math.max(1, pitch - w)}px, ${rgba} ${Math.max(1, pitch - w)}px ${pitch}px)`,
      backgroundSize: 'auto',
    };
  }
  if (c.kind === 'grid') {
    return {
      backgroundImage:
        `repeating-linear-gradient(${a}deg, ${rgba} 0 ${w}px, transparent ${w}px ${pitch}px), ` +
        `repeating-linear-gradient(${a + 90}deg, ${rgba} 0 ${w}px, transparent ${w}px ${pitch}px)`,
      backgroundSize: 'auto',
    };
  }
  if (c.kind === 'iso') {
    return {
      backgroundImage:
        `repeating-linear-gradient(${a + 30}deg, ${rgba} 0 ${w}px, transparent ${w}px ${pitch}px), ` +
        `repeating-linear-gradient(${a - 30}deg, ${rgba} 0 ${w}px, transparent ${w}px ${pitch}px)`,
      backgroundSize: 'auto',
    };
  }

  let tileW = pitch;
  let tileH = pitch;
  const ox = gap / 2;
  const oy = gap / 2;
  let inner = '';

  if (c.kind === 'dots') {
    const r = Math.max(1, w * 1.15).toFixed(1);
    const stagger = a >= 45 && a < 135;
    inner =
      `<circle cx="${tileW / 2}" cy="${tileH / 2}" r="${r}" fill="${rgba}"/>` +
      (stagger
        ? `<circle cx="0" cy="0" r="${r}" fill="${rgba}"/><circle cx="${tileW}" cy="0" r="${r}" fill="${rgba}"/><circle cx="0" cy="${tileH}" r="${r}" fill="${rgba}"/><circle cx="${tileW}" cy="${tileH}" r="${r}" fill="${rgba}"/>`
        : '');
  } else if (c.kind === 'crosshatch') {
    inner = `<path d="M0 0L${tileW} ${tileH}M${tileW} 0L0 ${tileH}" stroke="${rgba}" stroke-width="${w}" stroke-linecap="square" fill="none"/>`;
  } else if (c.kind === 'chevron') {
    tileH = Math.round(s * 0.7) + gap;
    const mid = (tileH - gap) * 0.55 + oy;
    inner = `<path d="M${ox} ${mid}L${tileW / 2} ${oy}L${tileW - ox} ${mid}" stroke="${rgba}" stroke-width="${w}" fill="none" stroke-linecap="square"/>`;
  } else if (c.kind === 'hex') {
    const r = s * 0.42;
    tileW = Math.round(r * 3) + gap;
    tileH = Math.round(r * Math.sqrt(3)) + gap;
    const pts = (cx: number, cy: number) =>
      [0, 1, 2, 3, 4, 5]
        .map(k => {
          const ang = (Math.PI / 3) * k;
          return `${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`;
        })
        .join(' ');
    inner =
      `<polygon points="${pts(r + ox * 0.5, tileH / 2)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<polygon points="${pts(r * 2.5 + ox * 0.5, 0)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<polygon points="${pts(r * 2.5 + ox * 0.5, tileH)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>`;
  } else if (c.kind === 'triangles') {
    inner = `<polygon points="${tileW / 2},${(oy + s * 0.14).toFixed(1)} ${(ox + s * 0.88).toFixed(1)},${(oy + s * 0.84).toFixed(1)} ${(ox + s * 0.12).toFixed(1)},${(oy + s * 0.84).toFixed(1)}" fill="none" stroke="${rgba}" stroke-width="${w}" stroke-linejoin="round"/>`;
  } else if (c.kind === 'waves') {
    tileH = Math.round(s * 0.65) + gap;
    const y = tileH / 2;
    const amp = (s * 0.65) * 0.28;
    inner = `<path d="M0 ${y}Q${tileW / 4} ${y - amp} ${tileW / 2} ${y}T${tileW} ${y}" stroke="${rgba}" stroke-width="${w}" fill="none"/>`;
  } else if (c.kind === 'rings') {
    const r1 = (s * 0.22).toFixed(1);
    const r2 = (s * 0.42).toFixed(1);
    inner =
      `<circle cx="${tileW / 2}" cy="${tileH / 2}" r="${r1}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<circle cx="${tileW / 2}" cy="${tileH / 2}" r="${r2}" fill="none" stroke="${rgba}" stroke-width="${w}"/>`;
  } else if (c.kind === 'checker') {
    const half = Math.max(4, pitch / 2);
    tileW = Math.round(half * 2);
    tileH = Math.round(half * 2);
    inner =
      `<rect x="0" y="0" width="${half}" height="${half}" fill="${rgba}"/>` +
      `<rect x="${half}" y="${half}" width="${half}" height="${half}" fill="${rgba}"/>`;
  } else if (c.kind === 'circles') {
    const r = (s * 0.34).toFixed(1);
    inner = `<circle cx="${tileW / 2}" cy="${tileH / 2}" r="${r}" fill="${rgba}"/>`;
  } else if (c.kind === 'organic') {
    const cx = tileW / 2;
    const cy = tileH / 2;
    const r = s * 0.28;
    inner =
      `<path d="M${(cx - r).toFixed(1)} ${cy.toFixed(1)} C${(cx - r).toFixed(1)} ${(cy - r * 1.15).toFixed(1)}, ${(cx + r * 0.7).toFixed(1)} ${(cy - r * 1.2).toFixed(1)}, ${(cx + r).toFixed(1)} ${(cy - r * 0.1).toFixed(1)} C${(cx + r * 1.2).toFixed(1)} ${(cy + r * 0.85).toFixed(1)}, ${(cx - r * 0.6).toFixed(1)} ${(cy + r * 1.15).toFixed(1)}, ${(cx - r).toFixed(1)} ${cy.toFixed(1)} Z" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<circle cx="${(cx + tileW * 0.32).toFixed(1)}" cy="${(cy - tileH * 0.28).toFixed(1)}" r="${Math.max(1.2, w * 0.9).toFixed(1)}" fill="${rgba}"/>`;
  }

  const rotAttr = a > 0 ? ` transform="rotate(${a} ${tileW / 2} ${tileH / 2})"` : '';
  const body = rotAttr ? `<g${rotAttr}>${inner}</g>` : inner;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tileW}" height="${tileH}" viewBox="0 0 ${tileW} ${tileH}">${body}</svg>`;
  return {
    backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    backgroundSize: `${tileW}px ${tileH}px`,
  };
}

export function normalizeLayoutGrid(raw: unknown): LayoutGridConfig {
  const g = (raw && typeof raw === 'object' ? raw : {}) as Partial<LayoutGridConfig>;
  return {
    enabled: Boolean(g.enabled),
    kind: LAYOUT_GRID_KINDS.includes(g.kind as LayoutGridKind) ? (g.kind as LayoutGridKind) : 'square',
    spacing: clamp(numOr(g.spacing, 40), 12, 160),
    columns: Math.round(clamp(numOr(g.columns, 12), 2, 24)),
    color: normHex(g.color, '#2563EB'),
    opacity: clamp(numOr(g.opacity, 22), 4, 80),
  };
}

/**
 * Generates CSS background rules for editor-only layout guide overlays.
 * Never exported into presentation mode or standalone HTML unless configured as a pattern.
 */
export function buildLayoutGridCss(rawCfg: unknown): {
  backgroundImage: string;
  backgroundSize: string;
  backgroundRepeat: string;
} {
  const g = normalizeLayoutGrid(rawCfg);
  if (!g.enabled) {
    return { backgroundImage: 'none', backgroundSize: 'auto', backgroundRepeat: 'repeat' };
  }
  const rgba = hexToRgba(g.color, g.opacity);
  const soft = hexToRgba(g.color, Math.max(4, Math.round(g.opacity * 0.4)));
  const s = g.spacing;

  if (g.kind === 'dotted') {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}"><circle cx="${s / 2}" cy="${s / 2}" r="1.5" fill="${rgba}"/></svg>`;
    return {
      backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
      backgroundSize: `${s}px ${s}px`,
      backgroundRepeat: 'repeat',
    };
  }
  if (g.kind === 'columns') {
    const pct = 100 / g.columns;
    const gutter = Math.min(20, pct * 0.2);
    return {
      backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${gutter * 0.5}%, ${soft} ${gutter * 0.5}%, ${soft} ${pct - gutter * 0.5}%, transparent ${pct - gutter * 0.5}%, transparent ${pct}%)`,
      backgroundSize: '100% 100%',
      backgroundRepeat: 'no-repeat',
    };
  }
  if (g.kind === 'baseline') {
    return {
      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0 ${s - 1}px, ${rgba} ${s - 1}px ${s}px)`,
      backgroundSize: '100% 100%',
      backgroundRepeat: 'repeat',
    };
  }
  if (g.kind === 'isometric') {
    return {
      backgroundImage:
        `repeating-linear-gradient(30deg, ${rgba} 0 1px, transparent 1px ${s}px), ` +
        `repeating-linear-gradient(-30deg, ${rgba} 0 1px, transparent 1px ${s}px)`,
      backgroundSize: 'auto',
      backgroundRepeat: 'repeat',
    };
  }
  return {
    backgroundImage:
      `repeating-linear-gradient(to right, ${rgba} 0 1px, transparent 1px ${s}px), ` +
      `repeating-linear-gradient(to bottom, ${rgba} 0 1px, transparent 1px ${s}px)`,
    backgroundSize: 'auto',
    backgroundRepeat: 'repeat',
  };
}
