/**
 * Pure geometry helpers for shapes, arrows, and anchored connectors.
 */
import { clamp } from './sanitize.ts';

export interface Box {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
}

export interface ArrowPts {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface ArrowLike {
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
  data?: {
    pts?: ArrowPts;
    curve?: string;
    bend?: number | string;
    fromId?: string;
    toId?: string;
    fromSide?: string;
    toSide?: string;
  };
}

export interface SlideLike {
  elements: Box[];
}

export function syncArrowBoxFromPts(el: ArrowLike): void {
  const p = el?.data?.pts;
  if (!p) return;
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const d = el.data || {};
  const bend =
    d.curve === 'curved'
      ? Math.abs(Number.isFinite(Number(d.bend)) ? Number(d.bend) : -clamp(len * 0.18, 24, 96))
      : 0;
  const pad = Math.max(22, Math.ceil(bend + 12));
  const minX = Math.min(p.x1, p.x2);
  const maxX = Math.max(p.x1, p.x2);
  const minY = Math.min(p.y1, p.y2);
  const maxY = Math.max(p.y1, p.y2);
  el.x = Math.round(minX - pad);
  el.y = Math.round(minY - pad);
  el.w = Math.max(44, Math.round(maxX - minX + pad * 2));
  el.h = Math.max(44, Math.round(maxY - minY + pad * 2));
  el.rot = 0;
}

export function edgePointForBox(b: Box, side: string): { x: number; y: number } {
  let px: number;
  let py: number;
  if (side === 'left') {
    px = b.x;
    py = b.y + b.h / 2;
  } else if (side === 'right') {
    px = b.x + b.w;
    py = b.y + b.h / 2;
  } else if (side === 'top') {
    px = b.x + b.w / 2;
    py = b.y;
  } else {
    px = b.x + b.w / 2;
    py = b.y + b.h;
  }
  const rot = ((b.rot || 0) * Math.PI) / 180;
  if (!rot) return { x: px, y: py };
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = px - cx;
  const dy = py - cy;
  return {
    x: cx + dx * Math.cos(rot) - dy * Math.sin(rot),
    y: cy + dx * Math.sin(rot) + dy * Math.cos(rot),
  };
}

export function computeConnectorPts(
  arrow: ArrowLike,
  slide: SlideLike | null,
  elementsById: Map<string, Box> | null = null,
): ArrowPts | null {
  const d = arrow?.data;
  if (!slide || !d?.fromId || !d?.toId || d.fromId === d.toId) return null;
  const a = elementsById?.get(d.fromId) || slide.elements.find(x => x.id === d.fromId);
  const b = elementsById?.get(d.toId) || slide.elements.find(x => x.id === d.toId);
  if (!a || !b) return null;
  const cx1 = a.x + a.w / 2;
  const cy1 = a.y + a.h / 2;
  const cx2 = b.x + b.w / 2;
  const cy2 = b.y + b.h / 2;
  const horiz = Math.abs(cx2 - cx1) >= Math.abs(cy2 - cy1);
  const s1 = d.fromSide && d.fromSide !== 'auto' ? d.fromSide : horiz ? (cx2 >= cx1 ? 'right' : 'left') : cy2 >= cy1 ? 'bottom' : 'top';
  const s2 = d.toSide && d.toSide !== 'auto' ? d.toSide : horiz ? (cx2 >= cx1 ? 'left' : 'right') : cy2 >= cy1 ? 'top' : 'bottom';
  const p1 = edgePointForBox(a, s1);
  const p2 = edgePointForBox(b, s2);
  const len = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
  const bend =
    d.curve === 'curved'
      ? Math.abs(Number.isFinite(Number(d.bend)) ? Number(d.bend) : -clamp(len * 0.18, 24, 96))
      : 0;
  const pad = Math.max(22, Math.ceil(bend + 12));
  const minX = Math.min(p1.x, p2.x);
  const maxX = Math.max(p1.x, p2.x);
  const minY = Math.min(p1.y, p2.y);
  const maxY = Math.max(p1.y, p2.y);
  arrow.x = Math.round(minX - pad);
  arrow.y = Math.round(minY - pad);
  arrow.w = Math.max(44, Math.round(maxX - minX + pad * 2));
  arrow.h = Math.max(44, Math.round(maxY - minY + pad * 2));
  arrow.rot = 0;
  return {
    x1: Math.round(p1.x - arrow.x),
    y1: Math.round(p1.y - arrow.y),
    x2: Math.round(p2.x - arrow.x),
    y2: Math.round(p2.y - arrow.y),
  };
}
