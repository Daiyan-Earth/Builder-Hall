/**
 * Pure, unit-testable helper pipeline for exporting a single Builder Hall /
 * Kinetic Deck Studio component as an independent, functional standalone HTML file.
 *
 * Security & isolation guarantees:
 * - Zero eval(), new Function(), or executable JS component injection.
 * - Strictly isolates the exported element: no sibling elements, no original slides,
 *   no speaker notes, and no full deck mediaLibrary.
 * - Inlines ONLY a single referenced mediaLibrary asset when present.
 * - Reports unsupported/degraded dependencies honestly as structured warnings.
 */

import { validateDeclarativeRecord, type DeclarativeComponentRecord } from './declarativeComponents.ts';
import { classifyEmbedUrl, safeImgSrc } from './sanitize.ts';
import { resolveThemeConfig, type PartialThemeInput, type ThemeConfig } from './theme.ts';

export type ExportPreservationStatus = 'full' | 'localized' | 'partial' | 'fallback';

export interface ExportComponentWarning {
  code:
    | 'cross-slide-nav'
    | 'deck-index-snapshot'
    | 'cross-element-action'
    | 'external-var'
    | 'external-media'
    | 'external-embed'
    | 'missing-media-asset'
    | 'large-embedded-asset'
    | 'detached-arrow'
    | 'showif-external'
    | 'legacy-quarantined'
    | 'unknown-component'
    | 'code-walk-focus';
  severity: 'info' | 'warning';
  message: string;
}

export interface ExportComponentInput {
  element: Record<string, unknown>;
  deck?: {
    title?: string;
    theme?: PartialThemeInput | ThemeConfig;
    slides?: Array<{
      id?: string;
      title?: string;
      elements?: Array<Record<string, unknown>>;
    }>;
    mediaLibrary?: Array<{
      id?: string;
      name?: string;
      src?: string;
    }>;
  };
  currentVars?: Record<string, string | number | boolean>;
  componentMeta?: {
    type: string;
    name?: string;
    category?: 'interactive' | 'legacy' | 'basic';
    version?: number;
  };
  /** Pre-baked arrow endpoints in world stage coordinates if arrow was anchored. */
  bakedArrowPts?: { x1: number; y1: number; x2: number; y2: number } | null;
  /** Validated or raw declarative component record matching element.type, if any. */
  declarativeRecord?: unknown;
  /** Whether element.type matches a quarantined legacy JS record. */
  isLegacyQuarantined?: boolean;
  /** Optional list of variable names written by other elements on the deck. */
  externalVarWriters?: string[];
  exportedAt?: string;
}

export interface ComponentExportPayload {
  schemaVersion: 1;
  meta: {
    name: string;
    type: string;
    category: 'interactive' | 'legacy' | 'basic' | 'declarative' | 'unknown';
    componentVersion: number;
    width: number;
    height: number;
    exportedAt: string;
  };
  element: Record<string, unknown>;
  theme: ThemeConfig;
  initialVars: Record<string, string | number | boolean>;
  declarativeComponent: DeclarativeComponentRecord | null;
  fallback: {
    warnings: ExportComponentWarning[];
    snapshotSlides: Array<{ id: string; title: string }> | null;
  };
}

export interface ComponentExportAnalysis {
  filename: string;
  componentName: string;
  componentType: string;
  format: 'HTML';
  dimensions: { width: number; height: number };
  interactionStatus: {
    code: ExportPreservationStatus;
    label: string;
    detail: string;
  };
  assetStatus: {
    code: 'none' | 'embedded' | 'external' | 'mixed' | 'missing';
    label: string;
    detail: string;
  };
  externalDependencies: {
    hasExternal: boolean;
    label: string;
    items: string[];
  };
  warnings: ExportComponentWarning[];
  referencedVars: string[];
  payload: ComponentExportPayload;
}

export const COMPONENT_EXPORT_COMPAT: Record<
  string,
  { label: string; interaction: ExportPreservationStatus; detail: string }
> = {
  'diff-slider': {
    label: 'Before / After Comparison',
    interaction: 'full',
    detail: 'Snap buttons, draggable range slider, clip divider, and text/image modes preserved locally.',
  },
  'quiz-poll': {
    label: 'Quiz / Live Poll',
    interaction: 'localized',
    detail: 'Choice selection, feedback, votes, and reset work locally; score variable is isolated.',
  },
  'slider-calc': {
    label: 'Slider / Calculator',
    interaction: 'localized',
    detail: 'Slider updates and safe formula evaluation work locally; bound variable is isolated.',
  },
  'hotspot-reveal': {
    label: 'Clickable Hotspot',
    interaction: 'full',
    detail: 'Pin selection, reveal panel, and visited tracking preserved locally.',
  },
  'flip-card': {
    label: 'Flashcard / 3D Flip',
    interaction: 'full',
    detail: '3D flip animation and front/back views preserved locally.',
  },
  'drag-match': {
    label: 'Drag & Match',
    interaction: 'localized',
    detail: 'Matching, check, and reset work locally; score variable is isolated.',
  },
  'timeline-stepper': {
    label: 'Timeline / Stepper',
    interaction: 'full',
    detail: 'Step navigation and auto-play playback work locally with isolated timers.',
  },
  'media-block': {
    label: 'Image / Video / Embed',
    interaction: 'full',
    detail: 'Single image assets are embedded when available; external video embeds require internet.',
  },
  'tabbed-view': {
    label: 'Multi-View Tabs',
    interaction: 'full',
    detail: 'Tab switching works locally with no deck dependencies.',
  },
  'index-grid': {
    label: 'Interactive Deck Index',
    interaction: 'fallback',
    detail: 'Deck-coupled component exported as a read-only slide title snapshot; slide jumps disabled.',
  },
  'chart-block': {
    label: 'Interactive Chart',
    interaction: 'localized',
    detail: 'Chart type switching and bar/slice inspection work locally; bound variables are seeded.',
  },
  'data-graph': {
    label: 'X–Y Data Graph',
    interaction: 'full',
    detail: 'Data plotting and point inspection work locally.',
  },
  'graph-plot': {
    label: 'Function Graph',
    interaction: 'localized',
    detail: 'Pan, zoom, trace, tangent toggle, and parameter sliders work locally.',
  },
  'network-graph': {
    label: 'Network Graph',
    interaction: 'localized',
    detail: 'Node dragging and shortest-path computation work locally; bound variables are seeded.',
  },
  'table-block': {
    label: 'Interactive Table',
    interaction: 'full',
    detail: 'Search, column sorting, and row selection work locally.',
  },
  'code-walk': {
    label: 'Code Walkthrough',
    interaction: 'full',
    detail: 'Step buttons and copy button work locally; keyboard stepping scopes to the component.',
  },
};

const BASIC_STATIC_TYPES = new Set(['text', 'pill', 'rect', 'circle', 'triangle', 'arrow', 'divider', 'shape', 'image']);
const VAR_TOKEN_RE = /\{\{\s*([a-zA-Z_][\w-]*)\s*\}\}/g;
const LARGE_ASSET_WARN_BYTES = 5_000_000;

function deepCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function slugifyFilename(raw: string): string {
  const cleaned = String(raw || 'component')
    .toLowerCase()
    .replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${cleaned || 'component'}.html`;
}

function collectTemplateVarsFromValue(val: unknown, out: Set<string>, depth = 0): void {
  if (depth > 8 || val == null) return;
  if (typeof val === 'string') {
    if (!val.includes('{{')) return;
    let m: RegExpExecArray | null;
    VAR_TOKEN_RE.lastIndex = 0;
    while ((m = VAR_TOKEN_RE.exec(val)) !== null) {
      if (m[1] && !['__proto__', 'constructor', 'prototype'].includes(m[1])) {
        out.add(m[1]);
      }
    }
    return;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) collectTemplateVarsFromValue(val[i], out, depth + 1);
    return;
  }
  if (isPlainObject(val)) {
    for (const k of Object.keys(val)) {
      if (['__proto__', 'constructor', 'prototype'].includes(k)) continue;
      collectTemplateVarsFromValue(val[k], out, depth + 1);
    }
  }
}

function collectBoundVarsFromElement(el: Record<string, unknown>): Set<string> {
  const vars = new Set<string>();
  const data = isPlainObject(el.data) ? el.data : {};
  const addName = (raw: unknown) => {
    const s = String(raw || '').trim();
    if (s && /^[a-zA-Z_][\w-]{0,63}$/.test(s) && !['__proto__', 'constructor', 'prototype'].includes(s)) {
      vars.add(s);
    }
  };
  addName(data.varName);
  addName(data.scoreVar);
  addName(data.selectedVar);
  addName(data.traceVar);
  addName(data.traceYVar);
  addName(data.costVar);
  if (Array.isArray(data.params)) {
    data.params.forEach(p => {
      if (isPlainObject(p)) addName(p.bind);
    });
  }
  if (isPlainObject(el.showIf)) addName(el.showIf.name);
  if (Array.isArray(el.actions)) {
    el.actions.forEach(a => {
      if (isPlainObject(a) && a.name) addName(a.name);
    });
  }
  collectTemplateVarsFromValue(data, vars);
  return vars;
}

function isExternalHttpUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const s = raw.trim();
  return /^https?:\/\//i.test(s);
}

function isDataUrl(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  return /^data:/i.test(raw.trim());
}

/**
 * Extracts only presentation-level theme properties needed to frame and style a
 * standalone component. Strips slide canvas backgrounds/patterns, layout grids,
 * slide decorations, and slide transition motion configs.
 */
export function extractMinimalComponentTheme(rawTheme?: PartialThemeInput | ThemeConfig | null): ThemeConfig {
  const resolved = resolveThemeConfig(rawTheme || undefined);
  const minimal: ThemeConfig = {
    ...(resolved.id ? { id: resolved.id } : {}),
    ...(resolved.name ? { name: resolved.name } : {}),
    cream: resolved.cream,
    black: resolved.black,
    orange: resolved.orange,
    border: resolved.border,
    radius: resolved.radius,
    shadow: resolved.shadow,
    pattern: 'solid',
    tokens: { ...resolved.tokens },
    ...(resolved.vizPalette ? { vizPalette: [...resolved.vizPalette] } : {}),
    ...(resolved.typography ? { typography: deepCloneJson(resolved.typography) } : {}),
    ...(resolved.geometry ? { geometry: deepCloneJson(resolved.geometry) } : {}),
    ...(resolved.themeStudio ? { themeStudio: true } : {}),
  };
  return minimal;
}

export function buildExportFilename(
  element: Record<string, unknown>,
  componentName: string,
): string {
  const type = String(element.type || 'component');
  if (type === 'diff-slider') {
    const data = isPlainObject(element.data) ? element.data : {};
    const customTitle = String(data.title || '').trim();
    return slugifyFilename(customTitle || 'before-after-comparison');
  }
  const data = isPlainObject(element.data) ? element.data : {};
  const titleHint =
    String(data.title || '').trim() ||
    String(data.name || '').trim() ||
    (type === 'text' || type === 'pill' ? String(data.text || '').trim().slice(0, 48) : '') ||
    componentName ||
    type;
  return slugifyFilename(titleHint);
}

/**
 * Deep-clones and sanitizes the single selected element for standalone export.
 * Never mutates the original element on the slide.
 */
export function prepareExportedElement(
  rawElement: Record<string, unknown>,
  opts: {
    mediaLibrary?: Array<{ id?: string; name?: string; src?: string }>;
    bakedArrowPts?: { x1: number; y1: number; x2: number; y2: number } | null;
  } = {},
): {
  element: Record<string, unknown>;
  embeddedAssetCount: number;
  externalAssetUrls: string[];
  missingAssetId: string | null;
  detachedArrow: boolean;
  totalDataUrlBytes: number;
} {
  const el = deepCloneJson(rawElement);
  const data = isPlainObject(el.data) ? el.data : {};
  el.data = data;

  // Strip editor-only runtime flags; keep exact visual & interactive properties.
  delete el.locked;
  delete el.selected;

  let embeddedAssetCount = 0;
  let missingAssetId: string | null = null;
  let detachedArrow = false;
  let totalDataUrlBytes = 0;
  const externalAssetUrls: string[] = [];

  const trackAssetSrc = (raw: unknown) => {
    if (typeof raw !== 'string' || !raw.trim()) return;
    if (isDataUrl(raw)) {
      embeddedAssetCount++;
      totalDataUrlBytes += raw.length;
    } else if (isExternalHttpUrl(raw)) {
      if (!externalAssetUrls.includes(raw.trim())) externalAssetUrls.push(raw.trim());
    }
  };

  // Inline ONLY the single referenced mediaLibrary asset for media-block.
  if (typeof data.libraryAssetId === 'string' && data.libraryAssetId.trim()) {
    const assetId = data.libraryAssetId.trim();
    const match = (opts.mediaLibrary || []).find(a => a && a.id === assetId);
    if (match && typeof match.src === 'string' && safeImgSrc(match.src)) {
      if (!data.src) data.src = match.src;
      delete data.libraryAssetId;
    } else if (!data.src) {
      missingAssetId = assetId;
    } else {
      delete data.libraryAssetId;
    }
  }

  // Track embedded / external media fields across built-in components.
  ['src', 'imageUrl', 'leftImage', 'rightImage'].forEach(field => trackAssetSrc(data[field]));
  if (Array.isArray(data.elements)) {
    data.elements.forEach(part => {
      if (isPlainObject(part)) trackAssetSrc(part.src);
    });
  }

  // Bake anchored arrow endpoints into local points and detach from sibling IDs.
  if (el.type === 'arrow' && (data.fromId || data.toId)) {
    detachedArrow = true;
    if (
      opts.bakedArrowPts &&
      Number.isFinite(opts.bakedArrowPts.x1) &&
      Number.isFinite(opts.bakedArrowPts.y1) &&
      Number.isFinite(opts.bakedArrowPts.x2) &&
      Number.isFinite(opts.bakedArrowPts.y2)
    ) {
      const p = opts.bakedArrowPts;
      const minX = Math.min(p.x1, p.x2) - 8;
      const minY = Math.min(p.y1, p.y2) - 8;
      const w = Math.max(16, Math.abs(p.x2 - p.x1) + 16);
      const h = Math.max(16, Math.abs(p.y2 - p.y1) + 16);
      el.x = Math.round(minX);
      el.y = Math.round(minY);
      el.w = Math.round(w);
      el.h = Math.round(h);
      el.rot = 0;
      data.pts = { x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 };
    }
    delete data.fromId;
    delete data.toId;
  }

  return {
    element: el,
    embeddedAssetCount,
    externalAssetUrls,
    missingAssetId,
    detachedArrow,
    totalDataUrlBytes,
  };
}

/**
 * Centralized single-component export analyzer and payload builder.
 */
export function analyzeComponentExport(input: ExportComponentInput): ComponentExportAnalysis {
  const rawEl = input.element || {};
  const type = String(rawEl.type || 'unknown').trim().toLowerCase();
  const isCustomDeclarativeInput = input.declarativeRecord !== undefined && input.declarativeRecord !== null;

  let declarativeComponent: DeclarativeComponentRecord | null = null;
  let declarativeError: string | null = null;
  if (isCustomDeclarativeInput) {
    const validated = validateDeclarativeRecord(input.declarativeRecord);
    if (validated.ok) declarativeComponent = validated.value;
    else declarativeError = validated.error;
  }

  const compat = COMPONENT_EXPORT_COMPAT[type];
  const componentName =
    declarativeComponent?.name ||
    compat?.label ||
    input.componentMeta?.name ||
    (type ? type.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'Component');

  const category: ComponentExportPayload['meta']['category'] = declarativeComponent
    ? 'declarative'
    : input.componentMeta?.category ||
      (compat ? 'interactive' : BASIC_STATIC_TYPES.has(type) ? 'basic' : 'unknown');

  const prepared = prepareExportedElement(rawEl, {
    mediaLibrary: input.deck?.mediaLibrary,
    bakedArrowPts: input.bakedArrowPts,
  });

  const el = prepared.element;
  const data = isPlainObject(el.data) ? el.data : {};
  const theme = extractMinimalComponentTheme(input.deck?.theme);
  const warnings: ExportComponentWarning[] = [];
  const externalItems: string[] = [...prepared.externalAssetUrls];

  // Collect & localize referenced variables.
  const varNames = collectBoundVarsFromElement(el);
  const initialVars: Record<string, string | number | boolean> = {};
  const externalWriters = new Set(input.externalVarWriters || []);
  let hasExternalVarDependency = false;
  varNames.forEach(name => {
    if (input.currentVars && Object.prototype.hasOwnProperty.call(input.currentVars, name)) {
      const v = input.currentVars[name];
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        initialVars[name] = v;
      }
    }
    if (externalWriters.has(name)) {
      hasExternalVarDependency = true;
    }
  });
  // Seed slider-calc defaultValue if var isn't present yet.
  if (type === 'slider-calc' && typeof data.varName === 'string' && data.varName.trim()) {
    const k = data.varName.trim();
    if (!(k in initialVars)) {
      const fallbackVal = Number(data.defaultValue ?? data.min ?? 0);
      initialVars[k] = Number.isFinite(fallbackVal) ? fallbackVal : 0;
    }
  }
  if (hasExternalVarDependency) {
    warnings.push({
      code: 'external-var',
      severity: 'warning',
      message: 'One or more variables were updated by other slide elements. Their current values were seeded locally.',
    });
  }

  // Missing or oversized media warnings.
  if (prepared.missingAssetId) {
    warnings.push({
      code: 'missing-media-asset',
      severity: 'warning',
      message: 'The referenced media library image could not be found and was not embedded.',
    });
  }
  if (prepared.totalDataUrlBytes > LARGE_ASSET_WARN_BYTES) {
    warnings.push({
      code: 'large-embedded-asset',
      severity: 'info',
      message: `Embedded images add ~${(prepared.totalDataUrlBytes / (1024 * 1024)).toFixed(1)} MB to the HTML file.`,
    });
  }
  if (prepared.externalAssetUrls.length) {
    warnings.push({
      code: 'external-media',
      severity: 'warning',
      message: 'Uses external image URL(s). An internet connection is required to load them.',
    });
  }

  // Embedded external video/link inspection (media-block).
  if (type === 'media-block' && data.mediaType === 'embed' && typeof data.embedUrl === 'string' && data.embedUrl.trim()) {
    const info = classifyEmbedUrl(data.embedUrl);
    if (info.allowed && info.embedUrl) {
      externalItems.push(info.embedUrl);
      warnings.push({
        code: 'external-embed',
        severity: 'warning',
        message: `Embeds an external ${info.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} player. An internet connection is required.`,
      });
    } else if (info.provider === 'external' && info.safeLink) {
      externalItems.push(info.safeLink);
      warnings.push({
        code: 'external-embed',
        severity: 'warning',
        message: 'Links to an external website. Opens in a new tab when clicked.',
      });
    }
  }

  // Cross-slide & cross-element actions.
  const actions = Array.isArray(el.actions) ? el.actions : [];
  let hasSlideNav = false;
  let hasCrossElement = false;
  actions.forEach(a => {
    if (!isPlainObject(a)) return;
    const actType = String(a.type || '');
    if (actType === 'goto' || actType === 'next' || actType === 'prev') hasSlideNav = true;
    if (
      ['show', 'hide', 'toggle', 'anim'].includes(actType) &&
      a.target &&
      a.target !== 'self' &&
      a.target !== el.id
    ) {
      hasCrossElement = true;
    }
  });
  if (hasSlideNav) {
    warnings.push({
      code: 'cross-slide-nav',
      severity: 'warning',
      message: 'Contains slide navigation actions (goto/next/prev). They will display a safe notice in standalone mode.',
    });
  }
  if (hasCrossElement) {
    warnings.push({
      code: 'cross-element-action',
      severity: 'warning',
      message: 'Triggers actions targeting other slide elements. Those external targets are safely ignored when standalone.',
    });
  }

  // Element showIf external dependency.
  if (isPlainObject(el.showIf) && el.showIf.name) {
    const varName = String(el.showIf.name);
    if (externalWriters.has(varName)) {
      warnings.push({
        code: 'showif-external',
        severity: 'warning',
        message: `Visibility depends on "${varName}", which is controlled elsewhere. Shown using its seeded value.`,
      });
    }
  }

  // Detached anchored arrow.
  if (prepared.detachedArrow) {
    warnings.push({
      code: 'detached-arrow',
      severity: 'warning',
      message: 'Connector endpoints were baked in place because linked slide elements are not exported.',
    });
  }

  // index-grid snapshot fallback.
  let snapshotSlides: Array<{ id: string; title: string }> | null = null;
  if (type === 'index-grid') {
    snapshotSlides = (input.deck?.slides || []).map((s, idx) => ({
      id: String(s.id || `slide-${idx + 1}`),
      title: String(s.title || `Slide ${idx + 1}`),
    }));
    warnings.push({
      code: 'deck-index-snapshot',
      severity: 'warning',
      message: 'Deck Index requires the full presentation. Exported as a read-only slide title snapshot with jumps disabled.',
    });
  }

  // Quarantined legacy JS / invalid declarative / unknown component.
  if (input.isLegacyQuarantined) {
    warnings.push({
      code: 'legacy-quarantined',
      severity: 'warning',
      message: 'Legacy JavaScript components are disabled for security and cannot be executed in standalone exports.',
    });
  } else if (declarativeError) {
    warnings.push({
      code: 'unknown-component',
      severity: 'warning',
      message: `Custom component failed strict validation (${declarativeError}). Exported with safe fallback.`,
    });
  } else if (category === 'unknown') {
    warnings.push({
      code: 'unknown-component',
      severity: 'warning',
      message: `Component type "${type}" is not registered. Standalone file will render a safe placeholder.`,
    });
  }

  // Determine interaction status summary.
  let interactionCode: ExportPreservationStatus = 'full';
  let interactionLabel = 'Interactive (Preserved)';
  let interactionDetail = compat?.detail || 'All supported component behavior runs locally inside the exported HTML.';
  if (type === 'index-grid' || input.isLegacyQuarantined || declarativeError || category === 'unknown') {
    interactionCode = 'fallback';
    interactionLabel = 'Fallback Mode';
    interactionDetail =
      type === 'index-grid'
        ? 'Read-only slide title snapshot; slide navigation requires the full presentation.'
        : 'Component cannot run dynamically; exported safely without executing untrusted code.';
  } else if (declarativeComponent) {
    interactionCode = 'full';
    interactionLabel = 'Interactive (Declarative)';
    interactionDetail = 'Validated visual model, variables, and actions run safely with zero eval().';
  } else if (category === 'basic') {
    interactionCode = hasSlideNav || hasCrossElement ? 'partial' : 'full';
    interactionLabel = hasSlideNav || hasCrossElement ? 'Static (Partial Actions)' : 'Static Element';
    interactionDetail =
      hasSlideNav || hasCrossElement
        ? 'Visual styling preserved; deck-coupled actions degrade safely.'
        : 'Styling, typography, shapes, and self-contained properties preserved.';
  } else if (hasSlideNav || hasCrossElement) {
    interactionCode = 'partial';
    interactionLabel = 'Mostly Preserved';
    interactionDetail = 'Core component interactions preserved; external slide/element triggers degrade safely.';
  } else if (compat?.interaction === 'localized' || hasExternalVarDependency) {
    interactionCode = 'localized';
    interactionLabel = 'Interactive (Localized)';
    interactionDetail = compat?.detail || 'Core interactions run locally using seeded variable values.';
  }

  // Determine asset status summary.
  const hasEmbedded = prepared.embeddedAssetCount > 0;
  const hasExternalMedia = prepared.externalAssetUrls.length > 0;
  const assetStatus: ComponentExportAnalysis['assetStatus'] = prepared.missingAssetId
    ? { code: 'missing', label: 'Missing Asset', detail: 'A referenced media library image could not be found.' }
    : hasEmbedded && hasExternalMedia
      ? { code: 'mixed', label: 'Embedded + External', detail: `${prepared.embeddedAssetCount} embedded, ${prepared.externalAssetUrls.length} external URL(s).` }
      : hasEmbedded
        ? { code: 'embedded', label: 'Embedded', detail: `${prepared.embeddedAssetCount} asset(s) bundled inline.` }
        : hasExternalMedia
          ? { code: 'external', label: 'External URL(s)', detail: `${prepared.externalAssetUrls.length} image URL(s) require internet access.` }
          : { code: 'none', label: 'Self-Contained', detail: 'No extra image files required.' };

  const uniqueExternal = Array.from(new Set(externalItems));
  const width = Math.max(24, Math.round(Number(el.w) || 600));
  const height = Math.max(24, Math.round(Number(el.h) || 360));
  const filename = buildExportFilename(el, componentName);

  const payload: ComponentExportPayload = {
    schemaVersion: 1,
    meta: {
      name: componentName,
      type,
      category,
      componentVersion: Math.max(1, Number(el.componentVersion || input.componentMeta?.version || 1)),
      width,
      height,
      exportedAt: input.exportedAt || new Date().toISOString(),
    },
    element: el,
    theme,
    initialVars,
    declarativeComponent,
    fallback: {
      warnings,
      snapshotSlides,
    },
  };

  return {
    filename,
    componentName,
    componentType: type,
    format: 'HTML',
    dimensions: { width, height },
    interactionStatus: {
      code: interactionCode,
      label: interactionLabel,
      detail: interactionDetail,
    },
    assetStatus,
    externalDependencies: {
      hasExternal: uniqueExternal.length > 0,
      label: uniqueExternal.length > 0 ? `${uniqueExternal.length} external URL(s)` : 'None',
      items: uniqueExternal,
    },
    warnings,
    referencedVars: Array.from(varNames),
    payload,
  };
}
