/**
 * Pure, unit-tested helpers for the Visual Component Builder (My Blocks).
 */

export type ThemeRole =
  | 'background'
  | 'surface'
  | 'surface-soft'
  | 'surface-elevated'
  | 'ink'
  | 'muted'
  | 'accent'
  | 'on-accent'
  | 'border'
  | 'border-strong'
  | 'success'
  | 'warning'
  | 'danger'
  | 'transparent'
  | '';

export interface VisualVariable {
  name: string;
  value: string | number | boolean;
}

export interface VisualAction {
  type:
    | 'none'
    | 'show'
    | 'hide'
    | 'toggle'
    | 'set-text'
    | 'increment'
    | 'decrement'
    | 'set-variable'
    | 'toggle-variable'
    | 'message';
  target?: string;
  variable?: string;
  amount?: number;
  value?: string | number;
  condition?: 'always' | 'equals' | 'not-equals' | 'greater' | 'less' | 'truthy' | 'falsy';
  conditionVariable?: string;
  conditionValue?: string;
}

export interface VisualPart {
  id: string;
  type:
    | 'text'
    | 'button'
    | 'card'
    | 'input'
    | 'slider'
    | 'badge'
    | 'image'
    | 'progress'
    | 'toggle'
    | 'shape'
    | 'divider';
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  color: string;
  bg: string;
  border: string;
  colorRole?: ThemeRole;
  bgRole?: ThemeRole;
  borderRole?: ThemeRole;
  fontSize: number;
  bold: boolean;
  align: 'left' | 'center' | 'right';
  radius: number;
  borderWidth: number;
  placeholder: string;
  min: number;
  max: number;
  value: string | number | boolean;
  bind: string;
  src: string;
  alt: string;
  hidden: boolean;
  shapeKind?: 'rect' | 'rounded' | 'circle' | 'pill' | 'diamond';
  orientation?: 'horizontal' | 'vertical';
  groupId?: string;
  action?: VisualAction;
  actions?: VisualAction[];
}

export interface VisualModel {
  name: string;
  type: string;
  width: number;
  height: number;
  title: string;
  subtitle: string;
  variables: VisualVariable[];
  elements: VisualPart[];
  version?: number;
}

export interface ThemePalette {
  cream: string;
  black: string;
  orange: string;
  border: string;
  muted?: string;
  onAccent?: string;
  tokens?: Partial<{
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
  }>;
}

export interface SnapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
}

export interface StarterTemplateMeta {
  id: string;
  name: string;
  desc: string;
  model: Omit<VisualModel, 'type'>;
}

export const THEME_ROLE_CSS: Record<Exclude<ThemeRole, ''>, string> = {
  background: 'var(--theme-bg, var(--surface-soft))',
  surface: 'var(--theme-surface, var(--bg-cream))',
  'surface-soft': 'var(--theme-surface-soft, var(--surface-soft))',
  'surface-elevated': 'var(--theme-surface-elevated, var(--bg-cream))',
  ink: 'var(--theme-ink, var(--ink-black))',
  muted: 'var(--theme-muted, var(--ink-muted))',
  accent: 'var(--theme-accent, var(--accent-orange))',
  'on-accent': 'var(--theme-on-accent, var(--on-accent, #FFFFFF))',
  border: 'var(--theme-border, var(--surface-border))',
  'border-strong': 'var(--theme-border-strong, var(--ink-black))',
  success: 'var(--theme-success, var(--success-ink, #15803D))',
  warning: 'var(--theme-warning, var(--warning-ink, #92400E))',
  danger: 'var(--theme-danger, var(--danger-ink, #B91C1C))',
  transparent: 'transparent',
};

export function slugifyComponentType(
  name: string,
  existingTypes: Iterable<string> = [],
  currentType: string | null = null,
): string {
  const existing = new Set(Array.from(existingTypes, t => String(t || '').toLowerCase()));
  const raw = String(name || 'custom-block')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 46);
  const base = raw ? `visual-${raw}` : 'visual-custom-block';
  const cur = currentType ? String(currentType).toLowerCase() : null;
  if (cur && cur === base) return base;
  if (!existing.has(base)) return base;
  let n = 2;
  while (existing.has(`${base}-${n}`) && `${base}-${n}` !== cur) n++;
  return `${base}-${n}`.slice(0, 63);
}

export function interpolateTemplate(
  text: unknown,
  variables: Record<string, unknown> = {},
): string {
  const str = String(text ?? '');
  if (!str.includes('{{')) return str;
  return str.replace(/\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}/g, (match, key: string) => {
    if (!Object.prototype.hasOwnProperty.call(variables, key)) return match;
    const val = variables[key];
    return val === undefined || val === null ? '' : String(val);
  });
}

export function normalizeActionItem(raw: Partial<VisualAction> | null | undefined): VisualAction {
  const a = raw && typeof raw === 'object' ? raw : {};
  return {
    type: (a.type as VisualAction['type']) || 'none',
    target: String(a.target || ''),
    variable: String(a.variable || ''),
    amount: a.amount !== undefined && Number.isFinite(Number(a.amount)) ? Number(a.amount) : 1,
    value: a.value ?? '',
    condition: (a.condition as VisualAction['condition']) || 'always',
    conditionVariable: String(a.conditionVariable || ''),
    conditionValue: String(a.conditionValue ?? ''),
  };
}

export function normalizeActions(part: Partial<VisualPart> | null | undefined): VisualAction[] {
  if (!part) return [];
  if (Array.isArray(part.actions) && part.actions.length) {
    return part.actions.map(normalizeActionItem);
  }
  if (part.action && typeof part.action === 'object') {
    return [normalizeActionItem(part.action)];
  }
  return [];
}

export function resolveThemeRoleCss(
  role: ThemeRole | undefined,
  fallbackColor: string,
): string {
  if (role && role in THEME_ROLE_CSS) {
    return THEME_ROLE_CSS[role as Exclude<ThemeRole, ''>];
  }
  return fallbackColor;
}

export function resolveThemeRoleHex(
  role: ThemeRole | undefined,
  theme: Partial<ThemePalette> | null | undefined,
  fallbackHex = '#121212',
): string {
  const t = theme || {};
  const tok = t.tokens || {};
  switch (role) {
    case 'background':
      return tok.background || t.border || '#F3EDE2';
    case 'surface':
      return tok.surface || t.cream || '#FBF7F0';
    case 'surface-soft':
      return tok.surfaceSoft || t.border || '#F3EDE2';
    case 'surface-elevated':
      return tok.surfaceElevated || t.cream || '#FFFFFF';
    case 'ink':
      return tok.ink || t.black || '#121212';
    case 'muted':
      return tok.muted || t.muted || '#5A554D';
    case 'accent':
      return tok.accent || t.orange || '#FF5500';
    case 'on-accent':
      return tok.onAccent || t.onAccent || '#FFFFFF';
    case 'border':
      return tok.border || t.border || '#EAE3D5';
    case 'border-strong':
      return tok.borderStrong || t.black || '#121212';
    case 'success':
      return tok.success || '#166534';
    case 'warning':
      return tok.warning || '#92400E';
    case 'danger':
      return tok.danger || '#B42318';
    case 'transparent':
      return 'transparent';
    default:
      return fallbackHex;
  }
}

export function computeSnapGuides(
  moving: SnapRect,
  siblings: SnapRect[],
  canvasW: number,
  canvasH: number,
  threshold = 6,
): { x: number; y: number; guides: SnapGuide[] } {
  const xTargets = [0, canvasW / 2, canvasW];
  const yTargets = [0, canvasH / 2, canvasH];
  for (const s of siblings) {
    xTargets.push(s.x, s.x + s.w / 2, s.x + s.w);
    yTargets.push(s.y, s.y + s.h / 2, s.y + s.h);
  }

  let bestDx = threshold + 1;
  let snapX = moving.x;
  let guideX: number | null = null;
  const xPoints = [
    { offset: 0, val: moving.x },
    { offset: moving.w / 2, val: moving.x + moving.w / 2 },
    { offset: moving.w, val: moving.x + moving.w },
  ];
  for (const pt of xPoints) {
    for (const target of xTargets) {
      const d = target - pt.val;
      if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(bestDx)) {
        bestDx = d;
        snapX = target - pt.offset;
        guideX = target;
      }
    }
  }

  let bestDy = threshold + 1;
  let snapY = moving.y;
  let guideY: number | null = null;
  const yPoints = [
    { offset: 0, val: moving.y },
    { offset: moving.h / 2, val: moving.y + moving.h / 2 },
    { offset: moving.h, val: moving.y + moving.h },
  ];
  for (const pt of yPoints) {
    for (const target of yTargets) {
      const d = target - pt.val;
      if (Math.abs(d) <= threshold && Math.abs(d) < Math.abs(bestDy)) {
        bestDy = d;
        snapY = target - pt.offset;
        guideY = target;
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (guideX !== null) guides.push({ axis: 'x', pos: guideX });
  if (guideY !== null) guides.push({ axis: 'y', pos: guideY });
  return {
    x: Math.round(Math.max(0, Math.min(canvasW - moving.w, snapX))),
    y: Math.round(Math.max(0, Math.min(canvasH - moving.h, snapY))),
    guides,
  };
}

export function computeSelectionBounds(parts: Array<Pick<VisualPart, 'x' | 'y' | 'w' | 'h'>>): SnapRect | null {
  if (!parts || !parts.length) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of parts) {
    const x = Number(p.x) || 0;
    const y = Number(p.y) || 0;
    const w = Math.max(0, Number(p.w) || 0);
    const h = Math.max(0, Number(p.h) || 0);
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + w > maxX) maxX = x + w;
    if (y + h > maxY) maxY = y + h;
  }
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

export function scalePartsProportionally(
  origins: Array<Pick<VisualPart, 'id' | 'x' | 'y' | 'w' | 'h' | 'fontSize'> & { type?: string }>,
  fromBounds: SnapRect,
  toBounds: SnapRect,
): Array<{ id: string; x: number; y: number; w: number; h: number; fontSize: number }> {
  const fw = Math.max(1, Number(fromBounds.w) || 1);
  const fh = Math.max(1, Number(fromBounds.h) || 1);
  const sx = Math.max(0.01, (Number(toBounds.w) || 1) / fw);
  const sy = Math.max(0.01, (Number(toBounds.h) || 1) / fh);
  const sf = Math.sqrt(sx * sy);
  return origins.map(o => {
    const minH = o.type === 'divider' ? 2 : 10;
    const minW = o.type === 'divider' ? 2 : 10;
    const nextX = Math.round(toBounds.x + (o.x - fromBounds.x) * sx);
    const nextY = Math.round(toBounds.y + (o.y - fromBounds.y) * sy);
    const nextW = Math.max(minW, Math.round(o.w * sx));
    const nextH = Math.max(minH, Math.round(o.h * sy));
    const baseFs = Number(o.fontSize) || 16;
    const nextFs = Math.max(8, Math.min(96, Math.round(baseFs * sf * 10) / 10));
    return { id: o.id, x: nextX, y: nextY, w: nextW, h: nextH, fontSize: nextFs };
  });
}

export function expandSelectionWithGroups(
  allParts: Array<Pick<VisualPart, 'id' | 'groupId'>>,
  rawIds: Iterable<string>,
): string[] {
  const seed = new Set(rawIds);
  if (!seed.size) return [];
  const groups = new Set<string>();
  for (const p of allParts) {
    if (seed.has(p.id) && p.groupId) groups.add(p.groupId);
  }
  const out: string[] = [];
  for (const p of allParts) {
    if (seed.has(p.id) || (p.groupId && groups.has(p.groupId))) out.push(p.id);
  }
  return out;
}

export function computeMarqueeHits(
  allParts: Array<Pick<VisualPart, 'id' | 'x' | 'y' | 'w' | 'h' | 'groupId'>>,
  rect: SnapRect,
  expandGroups = true,
): string[] {
  const x1 = Math.min(rect.x, rect.x + rect.w);
  const y1 = Math.min(rect.y, rect.y + rect.h);
  const x2 = Math.max(rect.x, rect.x + rect.w);
  const y2 = Math.max(rect.y, rect.y + rect.h);
  const hits: string[] = [];
  for (const p of allParts) {
    if (p.x < x2 && p.x + p.w > x1 && p.y < y2 && p.y + p.h > y1) {
      hits.push(p.id);
    }
  }
  return expandGroups ? expandSelectionWithGroups(allParts, hits) : hits;
}

export function clonePartsWithRemap(
  parts: VisualPart[],
  offsetX: number,
  offsetY: number,
  canvasW: number,
  canvasH: number,
  uidFn: (prefix?: string) => string,
): VisualPart[] {
  if (!parts || !parts.length) return [];
  const bounds = computeSelectionBounds(parts);
  let dx = offsetX;
  let dy = offsetY;
  if (bounds) {
    dx = Math.max(-bounds.x, Math.min(canvasW - (bounds.x + bounds.w), dx));
    dy = Math.max(-bounds.y, Math.min(canvasH - (bounds.y + bounds.h), dy));
  }
  const idMap = new Map<string, string>();
  const groupMap = new Map<string, string>();
  for (const p of parts) {
    idMap.set(p.id, uidFn('part'));
    if (p.groupId && !groupMap.has(p.groupId)) {
      groupMap.set(p.groupId, uidFn('grp'));
    }
  }
  return parts.map(p => {
    const next: VisualPart = {
      ...p,
      id: idMap.get(p.id) || uidFn('part'),
      x: Math.round(p.x + dx),
      y: Math.round(p.y + dy),
    };
    if (p.groupId) next.groupId = groupMap.get(p.groupId);
    if (Array.isArray(p.actions)) {
      next.actions = p.actions.map(a => ({
        ...a,
        target: a.target && idMap.has(a.target) ? idMap.get(a.target)! : a.target,
      }));
    }
    return next;
  });
}

function matchRole(color: string | undefined, theme: Partial<ThemePalette>): ThemeRole {
  if (!color || color === 'transparent') return 'transparent';
  const up = String(color).toUpperCase();
  if (up === '#FBF7F0' || up === String(theme.cream || '').toUpperCase()) return 'surface';
  if (up === '#F3EDE2' || up === '#EAE3D5' || up === String(theme.border || '').toUpperCase()) return 'surface-soft';
  if (up === '#121212' || up === String(theme.black || '').toUpperCase()) return 'ink';
  if (up === '#FF5500' || up === String(theme.orange || '').toUpperCase()) return 'accent';
  if (up === '#5A554D' || up === String(theme.muted || '').toUpperCase()) return 'muted';
  if (up === '#FFFFFF' || up === String(theme.onAccent || '').toUpperCase()) return 'on-accent';
  return '';
}

export interface StageLikeElement {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z?: number;
  style?: {
    bg?: string;
    color?: string;
    border?: string;
    borderWidth?: number;
    radius?: number;
    fontSize?: number;
    fontWeight?: number;
    textAlign?: 'left' | 'center' | 'right';
  };
  data?: {
    text?: string;
    src?: string;
    alt?: string;
    shapeKind?: string;
    hollow?: boolean;
  };
}

export function convertSlideElementsToVisualModel(
  elements: StageLikeElement[],
  name = 'Custom Slide Block',
  theme: Partial<ThemePalette> = {},
): Omit<VisualModel, 'type'> {
  const supported = new Set(['text', 'rect', 'circle', 'shape', 'divider', 'image', 'triangle']);
  const picked = (elements || [])
    .filter(el => el && supported.has(el.type))
    .sort((a, b) => (a.z || 1) - (b.z || 1));

  if (!picked.length) {
    return {
      name,
      width: 640,
      height: 360,
      title: '',
      subtitle: '',
      variables: [],
      elements: [],
    };
  }

  const pad = 24;
  const minX = Math.min(...picked.map(e => e.x));
  const minY = Math.min(...picked.map(e => e.y));
  const maxX = Math.max(...picked.map(e => e.x + e.w));
  const maxY = Math.max(...picked.map(e => e.y + e.h));
  const width = Math.max(240, Math.min(1280, Math.round(maxX - minX + pad * 2)));
  const height = Math.max(160, Math.min(720, Math.round(maxY - minY + pad * 2)));
  const scaleX = width < maxX - minX + pad * 2 ? (width - pad * 2) / Math.max(1, maxX - minX) : 1;
  const scaleY = height < maxY - minY + pad * 2 ? (height - pad * 2) / Math.max(1, maxY - minY) : 1;
  const scale = Math.min(scaleX, scaleY);

  const parts: VisualPart[] = picked.map((el, idx) => {
    const st = el.style || {};
    const d = el.data || {};
    const isHollow = !!d.hollow || !st.bg;
    const mappedType: VisualPart['type'] =
      el.type === 'divider'
        ? 'divider'
        : el.type === 'image'
          ? 'image'
          : el.type === 'text'
            ? 'text'
            : el.type === 'circle' || el.type === 'shape' || el.type === 'triangle'
              ? 'shape'
              : d.text
                ? 'card'
                : 'shape';
    const rawBg = isHollow ? 'transparent' : st.bg || '#FBF7F0';
    const rawColor = st.color || '#121212';
    const rawBorder = st.border || '#121212';
    const shapeKind: VisualPart['shapeKind'] =
      el.type === 'circle'
        ? 'circle'
        : d.shapeKind === 'diamond'
          ? 'diamond'
          : d.shapeKind === 'pill' || d.shapeKind === 'terminator'
            ? 'pill'
            : (st.radius || 0) >= 8
              ? 'rounded'
              : 'rect';
    const px = Math.round((el.x - minX) * scale + pad);
    const py = Math.round((el.y - minY) * scale + pad);
    const pw = Math.max(20, Math.round(el.w * scale));
    const ph = Math.max(el.type === 'divider' ? 4 : 16, Math.round(el.h * scale));
    return {
      id: `part-s${idx + 1}`,
      type: mappedType,
      x: Math.min(px, width - 20),
      y: Math.min(py, height - (el.type === 'divider' ? 4 : 16)),
      w: Math.min(pw, width - Math.min(px, width - 20)),
      h: Math.min(ph, height - Math.min(py, height - (el.type === 'divider' ? 4 : 16))),
      text: String(d.text ?? ''),
      color: rawColor,
      bg: rawBg,
      border: rawBorder,
      colorRole: matchRole(rawColor, theme),
      bgRole: matchRole(rawBg, theme),
      borderRole: matchRole(rawBorder, theme),
      fontSize: Math.max(8, Math.min(96, Math.round((st.fontSize || 18) * scale))),
      bold: (st.fontWeight || 500) >= 650,
      align: st.textAlign || (mappedType === 'text' ? 'left' : 'center'),
      radius: el.type === 'circle' ? 999 : Math.round((st.radius || 0) * scale),
      borderWidth: el.type === 'text' ? 0 : Math.max(0, Number(st.borderWidth ?? 1.5)),
      placeholder: '',
      min: 0,
      max: 100,
      value: 0,
      bind: '',
      src: String(d.src || ''),
      alt: String(d.alt || ''),
      hidden: false,
      ...(mappedType === 'shape' ? { shapeKind } : {}),
      ...(mappedType === 'divider' ? { orientation: pw >= ph ? 'horizontal' : 'vertical' } : {}),
    };
  });

  return {
    name,
    width,
    height,
    title: '',
    subtitle: '',
    variables: [],
    elements: parts,
  };
}

function makePart(overrides: Partial<VisualPart> & Pick<VisualPart, 'id' | 'type' | 'x' | 'y' | 'w' | 'h'>): VisualPart {
  return {
    text: '',
    color: '#121212',
    bg: '#FBF7F0',
    border: '#121212',
    colorRole: 'ink',
    bgRole: 'surface',
    borderRole: 'border',
    fontSize: 16,
    bold: false,
    align: 'center',
    radius: 10,
    borderWidth: 1.5,
    placeholder: 'Type here',
    min: 0,
    max: 100,
    value: 0,
    bind: '',
    src: '',
    alt: '',
    hidden: false,
    ...overrides,
  };
}

export const STARTER_TEMPLATES: StarterTemplateMeta[] = [
  {
    id: 'blank',
    name: 'Blank Canvas',
    desc: 'Start fresh with theme-synced parts',
    model: {
      name: 'Custom Block',
      width: 800,
      height: 450,
      title: '',
      subtitle: '',
      variables: [],
      elements: [],
    },
  },
  {
    id: 'counter',
    name: 'Score Counter',
    desc: 'Multi-action buttons, {{var}} label & progress bar',
    model: {
      name: 'Score Counter',
      width: 680,
      height: 360,
      title: '',
      subtitle: '',
      variables: [
        { name: 'score', value: 2 },
        { name: 'goal', value: 5 },
      ],
      elements: [
        makePart({ id: 'tpl-bg', groupId: 'grp-counter', type: 'card', x: 24, y: 24, w: 632, h: 312, bgRole: 'surface', borderRole: 'ink', borderWidth: 2, radius: 14, align: 'left', text: '' }),
        makePart({ id: 'tpl-badge', groupId: 'grp-counter', type: 'badge', x: 56, y: 52, w: 120, h: 30, text: 'LIVE TRACKER', bgRole: 'ink', colorRole: 'surface', borderRole: 'ink', fontSize: 11, bold: true, radius: 99, borderWidth: 0 }),
        makePart({ id: 'tpl-done', groupId: 'grp-counter', type: 'badge', x: 472, y: 52, w: 152, h: 30, text: 'GOAL REACHED', bgRole: 'accent', colorRole: 'on-accent', borderRole: 'accent', fontSize: 11, bold: true, radius: 99, borderWidth: 0, hidden: true }),
        makePart({ id: 'tpl-title', groupId: 'grp-counter', type: 'text', x: 56, y: 96, w: 568, h: 52, text: 'Team Score: {{score}} / {{goal}}', fontSize: 34, bold: true, align: 'left', bgRole: 'transparent', borderWidth: 0 }),
        makePart({ id: 'tpl-bar', groupId: 'grp-counter', type: 'progress', x: 56, y: 162, w: 568, h: 48, text: 'Progress to target', bind: 'score', min: 0, max: 5, value: 2, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'ink', borderWidth: 1.5, radius: 99, fontSize: 13, bold: true }),
        makePart({
          id: 'tpl-inc', groupId: 'grp-counter', type: 'button', x: 56, y: 236, w: 190, h: 56, text: '+1 Point', bgRole: 'accent', colorRole: 'on-accent', borderRole: 'ink', borderWidth: 2, fontSize: 16, bold: true, radius: 10,
          actions: [
            { type: 'increment', variable: 'score', amount: 1, condition: 'less', conditionVariable: 'score', conditionValue: '5' },
            { type: 'show', target: 'tpl-done', condition: 'equals', conditionVariable: 'score', conditionValue: '5' },
          ],
        }),
        makePart({
          id: 'tpl-dec', groupId: 'grp-counter', type: 'button', x: 262, y: 236, w: 160, h: 56, text: '-1 Point', bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'ink', borderWidth: 1.5, fontSize: 16, bold: true, radius: 10,
          actions: [
            { type: 'decrement', variable: 'score', amount: 1, condition: 'greater', conditionVariable: 'score', conditionValue: '0' },
            { type: 'hide', target: 'tpl-done', condition: 'less', conditionVariable: 'score', conditionValue: '5' },
          ],
        }),
        makePart({
          id: 'tpl-reset', groupId: 'grp-counter', type: 'button', x: 438, y: 236, w: 186, h: 56, text: 'Reset', bgRole: 'surface', colorRole: 'ink', borderRole: 'ink', borderWidth: 1.5, fontSize: 15, bold: true, radius: 10,
          actions: [
            { type: 'set-variable', variable: 'score', value: 0, condition: 'always' },
            { type: 'hide', target: 'tpl-done', condition: 'always' },
          ],
        }),
      ],
    },
  },
  {
    id: 'reveal',
    name: 'Reveal & Hint',
    desc: 'Prompt card with toggleable answer panel',
    model: {
      name: 'Reveal Card',
      width: 680,
      height: 360,
      title: '',
      subtitle: '',
      variables: [{ name: 'open', value: false }],
      elements: [
        makePart({ id: 'rv-bg', groupId: 'grp-reveal', type: 'card', x: 24, y: 24, w: 632, h: 312, bgRole: 'surface', borderRole: 'ink', borderWidth: 2, radius: 14, text: '' }),
        makePart({ id: 'rv-label', groupId: 'grp-reveal', type: 'badge', x: 56, y: 50, w: 126, h: 28, text: 'QUICK CHECK', bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'border', borderWidth: 1, fontSize: 11, bold: true, radius: 99 }),
        makePart({ id: 'rv-q', groupId: 'grp-reveal', type: 'text', x: 56, y: 92, w: 568, h: 56, text: 'Why do shorter feedback loops speed up learning?', fontSize: 24, bold: true, align: 'left', bgRole: 'transparent', borderWidth: 0 }),
        makePart({ id: 'rv-div', groupId: 'grp-reveal', type: 'divider', x: 56, y: 158, w: 568, h: 4, bgRole: 'border', borderWidth: 0, orientation: 'horizontal' }),
        makePart({ id: 'rv-ans', groupId: 'grp-reveal', type: 'card', x: 56, y: 178, w: 568, h: 80, text: 'Immediate correction prevents misconceptions from hardening and boosts retention.', bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'accent', borderWidth: 1.5, radius: 10, fontSize: 15, bold: false, align: 'left', hidden: true }),
        makePart({
          id: 'rv-btn', groupId: 'grp-reveal', type: 'button', x: 56, y: 274, w: 220, h: 44, text: 'Reveal / Hide Answer', bgRole: 'accent', colorRole: 'on-accent', borderRole: 'ink', borderWidth: 2, fontSize: 14, bold: true, radius: 8,
          actions: [
            { type: 'toggle', target: 'rv-ans', condition: 'always' },
            { type: 'toggle-variable', variable: 'open', condition: 'always' },
          ],
        }),
      ],
    },
  },
  {
    id: 'poll',
    name: 'Quick Poll',
    desc: 'Two-option live vote with synced bars',
    model: {
      name: 'Quick Poll',
      width: 720,
      height: 380,
      title: '',
      subtitle: '',
      variables: [
        { name: 'votesA', value: 3 },
        { name: 'votesB', value: 2 },
      ],
      elements: [
        makePart({ id: 'pl-bg', groupId: 'grp-poll', type: 'card', x: 24, y: 24, w: 672, h: 332, bgRole: 'surface', borderRole: 'ink', borderWidth: 2, radius: 14, text: '' }),
        makePart({ id: 'pl-q', groupId: 'grp-poll', type: 'text', x: 56, y: 50, w: 608, h: 50, text: 'Which rollout strategy should we run first?', fontSize: 26, bold: true, align: 'left', bgRole: 'transparent', borderWidth: 0 }),
        makePart({ id: 'pl-barA', groupId: 'grp-poll', type: 'progress', x: 56, y: 122, w: 410, h: 54, text: 'Option A: Phased Beta ({{votesA}} votes)', bind: 'votesA', min: 0, max: 12, value: 3, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'ink', borderWidth: 1.5, radius: 99, fontSize: 14, bold: true }),
        makePart({
          id: 'pl-btnA', groupId: 'grp-poll', type: 'button', x: 484, y: 122, w: 180, h: 54, text: 'Vote A', bgRole: 'accent', colorRole: 'on-accent', borderRole: 'ink', borderWidth: 2, fontSize: 15, bold: true, radius: 10,
          actions: [
            { type: 'increment', variable: 'votesA', amount: 1, condition: 'always' },
            { type: 'message', value: 'Recorded vote for Option A!', condition: 'always' },
          ],
        }),
        makePart({ id: 'pl-barB', groupId: 'grp-poll', type: 'progress', x: 56, y: 198, w: 410, h: 54, text: 'Option B: Full Launch ({{votesB}} votes)', bind: 'votesB', min: 0, max: 12, value: 2, bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'ink', borderWidth: 1.5, radius: 99, fontSize: 14, bold: true }),
        makePart({
          id: 'pl-btnB', groupId: 'grp-poll', type: 'button', x: 484, y: 198, w: 180, h: 54, text: 'Vote B', bgRole: 'ink', colorRole: 'surface', borderRole: 'ink', borderWidth: 2, fontSize: 15, bold: true, radius: 10,
          actions: [
            { type: 'increment', variable: 'votesB', amount: 1, condition: 'always' },
            { type: 'message', value: 'Recorded vote for Option B!', condition: 'always' },
          ],
        }),
        makePart({
          id: 'pl-rst', groupId: 'grp-poll', type: 'button', x: 56, y: 280, w: 156, h: 42, text: 'Reset Votes', bgRole: 'surface', colorRole: 'ink', borderRole: 'ink', borderWidth: 1.5, fontSize: 13, bold: true, radius: 8,
          actions: [
            { type: 'set-variable', variable: 'votesA', value: 0, condition: 'always' },
            { type: 'set-variable', variable: 'votesB', value: 0, condition: 'always' },
            { type: 'message', value: 'Votes reset.', condition: 'always' },
          ],
        }),
      ],
    },
  },
  {
    id: 'stat',
    name: 'Stat & Slider Card',
    desc: 'Metric readout with slider, bar & status toggle',
    model: {
      name: 'Stat Card',
      width: 640,
      height: 360,
      title: '',
      subtitle: '',
      variables: [
        { name: 'pct', value: 65 },
        { name: 'onTrack', value: true },
      ],
      elements: [
        makePart({ id: 'st-bg', groupId: 'grp-stat', type: 'card', x: 24, y: 24, w: 592, h: 312, bgRole: 'surface', borderRole: 'ink', borderWidth: 2, radius: 14, text: '' }),
        makePart({ id: 'st-tag', groupId: 'grp-stat', type: 'badge', x: 54, y: 50, w: 134, h: 28, text: 'KEY MILESTONE', bgRole: 'surface-soft', colorRole: 'ink', borderRole: 'border', borderWidth: 1, fontSize: 11, bold: true, radius: 99 }),
        makePart({ id: 'st-tog', groupId: 'grp-stat', type: 'toggle', x: 420, y: 44, w: 166, h: 40, text: 'On Track', bind: 'onTrack', value: true, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'border', borderWidth: 1, fontSize: 13, bold: true, radius: 99 }),
        makePart({ id: 'st-kpi', groupId: 'grp-stat', type: 'text', x: 54, y: 92, w: 532, h: 66, text: '{{pct}}% Complete', fontSize: 44, bold: true, align: 'left', bgRole: 'transparent', borderWidth: 0 }),
        makePart({ id: 'st-bar', groupId: 'grp-stat', type: 'progress', x: 54, y: 170, w: 532, h: 46, text: 'Delivery readiness', bind: 'pct', min: 0, max: 100, value: 65, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'ink', borderWidth: 1.5, radius: 99, fontSize: 13, bold: true }),
        makePart({ id: 'st-sl', groupId: 'grp-stat', type: 'slider', x: 54, y: 234, w: 532, h: 68, text: 'Adjust completion %', bind: 'pct', min: 0, max: 100, value: 65, bgRole: 'surface-soft', colorRole: 'accent', borderRole: 'border', borderWidth: 1.5, radius: 10, fontSize: 13, bold: true }),
      ],
    },
  },
];
