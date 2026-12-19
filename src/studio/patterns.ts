/**
 * Pure custom canvas pattern builder for Kinetic Deck Studio themes.
 */
import { clamp, hexToRgba } from './sanitize.ts';

export const CUSTOM_PATTERN_KINDS = [
  'dots',
  'grid',
  'stripes',
  'crosshatch',
  'chevron',
  'hex',
  'triangles',
  'waves',
  'rings',
] as const;

export type CustomPatternKind = (typeof CUSTOM_PATTERN_KINDS)[number];

export interface CustomPatternConfig {
  kind: CustomPatternKind;
  color: string;
  opacity: number;
  size: number;
  weight: number;
  angle: number;
}

const HEX6 = /^#[0-9a-fA-F]{6}$/;

const numOr = (v: unknown, fb: number): number => {
  if (v === '' || v == null || typeof v === 'boolean') return fb;
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};

export function normalizeCustomPattern(raw: unknown): CustomPatternConfig {
  const c = (raw && typeof raw === 'object' ? raw : {}) as Partial<CustomPatternConfig>;
  const kind = CUSTOM_PATTERN_KINDS.includes(c.kind as CustomPatternKind) ? (c.kind as CustomPatternKind) : 'dots';
  return {
    kind,
    color: typeof c.color === 'string' && HEX6.test(c.color) ? c.color : '#121212',
    size: clamp(numOr(c.size, 28), 12, 80),
    weight: clamp(numOr(c.weight, 1.5), 1, 8),
    opacity: clamp(numOr(c.opacity, 18), 4, 50),
    angle: clamp(numOr(c.angle, 0), 0, 180),
  };
}

export function buildCustomPatternCss(rawCfg: unknown): { backgroundImage: string; backgroundSize: string } {
  const c = normalizeCustomPattern(rawCfg);
  const rgba = hexToRgba(c.color, c.opacity);
  const s = c.size;
  const w = c.weight;
  const a = c.angle;
  if (c.kind === 'stripes') {
    return {
      backgroundImage: `repeating-linear-gradient(${a}deg, ${rgba} 0 ${w}px, transparent ${w}px ${s}px)`,
      backgroundSize: 'auto',
    };
  }
  if (c.kind === 'grid') {
    return {
      backgroundImage: `repeating-linear-gradient(${a}deg, ${rgba} 0 ${w}px, transparent ${w}px ${s}px), repeating-linear-gradient(${a + 90}deg, ${rgba} 0 ${w}px, transparent ${w}px ${s}px)`,
      backgroundSize: 'auto',
    };
  }
  let tileW = s;
  let tileH = s;
  let inner = '';
  if (c.kind === 'dots') {
    const r = Math.max(1, w * 1.15).toFixed(1);
    const stagger = a >= 45 && a < 135;
    inner =
      `<circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="${rgba}"/>` +
      (stagger
        ? `<circle cx="0" cy="0" r="${r}" fill="${rgba}"/><circle cx="${s}" cy="0" r="${r}" fill="${rgba}"/><circle cx="0" cy="${s}" r="${r}" fill="${rgba}"/><circle cx="${s}" cy="${s}" r="${r}" fill="${rgba}"/>`
        : '');
  } else if (c.kind === 'crosshatch') {
    inner = `<path d="M0 0L${s} ${s}M${s} 0L0 ${s}" stroke="${rgba}" stroke-width="${w}" stroke-linecap="square" fill="none"/>`;
  } else if (c.kind === 'chevron') {
    tileH = Math.round(s * 0.7);
    const mid = tileH * 0.55;
    inner = `<path d="M0 ${mid}L${s / 2} 0L${s} ${mid}" stroke="${rgba}" stroke-width="${w}" fill="none" stroke-linecap="square"/>`;
  } else if (c.kind === 'hex') {
    const r = s * 0.42;
    tileW = Math.round(r * 3);
    tileH = Math.round(r * Math.sqrt(3));
    const pts = (cx: number, cy: number) =>
      [0, 1, 2, 3, 4, 5]
        .map(k => {
          const ang = (Math.PI / 3) * k;
          return `${(cx + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`;
        })
        .join(' ');
    inner =
      `<polygon points="${pts(r, tileH / 2)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<polygon points="${pts(r * 2.5, 0)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<polygon points="${pts(r * 2.5, tileH)}" fill="none" stroke="${rgba}" stroke-width="${w}"/>`;
  } else if (c.kind === 'triangles') {
    inner = `<polygon points="${s / 2},${(s * 0.14).toFixed(1)} ${(s * 0.88).toFixed(1)},${(s * 0.84).toFixed(1)} ${(s * 0.12).toFixed(1)},${(s * 0.84).toFixed(1)}" fill="none" stroke="${rgba}" stroke-width="${w}" stroke-linejoin="round"/>`;
  } else if (c.kind === 'waves') {
    tileH = Math.round(s * 0.65);
    const y = tileH / 2;
    const amp = tileH * 0.28;
    inner = `<path d="M0 ${y}Q${s / 4} ${y - amp} ${s / 2} ${y}T${s} ${y}" stroke="${rgba}" stroke-width="${w}" fill="none"/>`;
  } else if (c.kind === 'rings') {
    const r1 = (s * 0.22).toFixed(1);
    const r2 = (s * 0.42).toFixed(1);
    inner =
      `<circle cx="${s / 2}" cy="${s / 2}" r="${r1}" fill="none" stroke="${rgba}" stroke-width="${w}"/>` +
      `<circle cx="${s / 2}" cy="${s / 2}" r="${r2}" fill="none" stroke="${rgba}" stroke-width="${w}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${tileW}" height="${tileH}" viewBox="0 0 ${tileW} ${tileH}">${inner}</svg>`;
  return {
    backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    backgroundSize: `${tileW}px ${tileH}px`,
  };
}
