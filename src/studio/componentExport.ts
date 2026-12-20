/**
 * Pure, unit-testable helper pipeline for exporting a single Builder Hall /
 * Kinetic Deck Studio component as an independent, functional standalone HTML file.
 *
 * Security & isolation guarantees (Release 2):
 * - Zero eval(), new Function(), or executable JS component injection.
 * - Strictly isolates the exported element: no sibling elements, no original slides,
 *   no speaker notes, and no full deck mediaLibrary.
 * - Single shared trusted starter SVG constants (STARTER_DIAGRAM_SVG / STARTER_MEDIA_SVG).
 * - Decoded-binary-byte asset enforcement (1.5 MB single / 3.5 MB combined / 200k-char declarative).
 * - Accounting deduplication for identical valid embedded data URLs (without claiming payload shrinkage).
 * - Explicit Blocked status for unknown/unregistered, quarantined legacy JS, invalid declarative, or invalid payloads.
 * - Full payload validation shared identically between export time and standalone boot time.
 */

import {
  DECLARATIVE_LIMITS,
  DECLARATIVE_SCHEMA_VERSION,
  UNSAFE_KEYS,
  validateDeclarativeRecord,
  type DeclarativeComponentRecord,
} from './declarativeComponents.ts';
import { classifyEmbedUrl } from './sanitize.ts';
import { isTrustedStarterSvg } from './starterAssets.ts';
import { resolveThemeConfig, type PartialThemeInput, type ThemeConfig } from './theme.ts';

export type ExportPreservationStatus = 'preserved' | 'localized' | 'partial' | 'fallback' | 'blocked';

export const ASSET_LIMITS = Object.freeze({
  maxSingleDecodedBytes: 1_500_000,
  maxCombinedDecodedBytes: 3_500_000,
  maxDeclarativeUrlChars: DECLARATIVE_LIMITS.maxUrlLen, // 200,000 chars
  maxPayloadUtf8Bytes: 5_500_000,
});

export const BASIC_STATIC_TYPES = Object.freeze([
  'text',
  'pill',
  'rect',
  'circle',
  'triangle',
  'arrow',
  'divider',
  'shape',
] as const);

const BASIC_STATIC_SET = new Set<string>(BASIC_STATIC_TYPES);
const ALLOWED_RASTER_MIME_RE = /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,([A-Za-z0-9+/=\s]+)$/i;
const VAR_TOKEN_RE = /\{\{\s*([a-zA-Z_][\w-]*)\s*\}\}/g;
const SAFE_VAR_NAME_RE = /^[a-zA-Z_][\w-]{0,63}$/;
const COMPONENT_TYPE_RE = /^[a-z][a-z0-9-]{1,63}$/;

export interface ExportComponentWarning {
  code:
    | 'cross-slide-nav'
    | 'deck-index-snapshot'
    | 'cross-element-action'
    | 'external-var'
    | 'external-media'
    | 'external-embed'
    | 'missing-media-asset'
    | 'asset-too-large'
    | 'asset-combined-limit'
    | 'asset-invalid-stripped'
    | 'asset-blob-stripped'
    | 'detached-arrow'
    | 'showif-external'
    | 'legacy-quarantined'
    | 'unknown-component'
    | 'unverified-component'
    | 'invalid-payload'
    | 'code-walk-focus';
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface ExportAssetSummary {
  embeddedCount: number;
  embeddedDecodedBytes: number;
  duplicateCount: number;
  externalCount: number;
  missingCount: number;
  strippedCount: number;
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
  /** Known registered component types from COMPONENT_REGISTRY (optional for unit tests). */
  registeredTypes?: string[];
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
    category: 'interactive' | 'basic' | 'declarative';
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
  blocked: boolean;
  blockReason: string | null;
  dimensions: { width: number; height: number };
  interactionStatus: {
    code: ExportPreservationStatus;
    label: string;
    detail: string;
  };
  assetStatus: {
    code: 'none' | 'embedded' | 'external' | 'mixed' | 'missing' | 'partial';
    label: string;
    detail: string;
  };
  assetSummary: ExportAssetSummary;
  externalDependencies: {
    hasExternal: boolean;
    label: string;
    items: string[];
  };
  unavailableFeatures: string[];
  warnings: ExportComponentWarning[];
  referencedVars: string[];
  payload: ComponentExportPayload | null;
}

export interface ComponentCompatEntry {
  label: string;
  interaction: Exclude<ExportPreservationStatus, 'blocked'>;
  verifiedByE2E: boolean;
  detail: string;
}

export const COMPONENT_EXPORT_COMPAT: Record<string, ComponentCompatEntry> = {
  'diff-slider': {
    label: 'Before / After Comparison',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Snap buttons, draggable range slider, clip divider, text/image modes, rotation, and Reset.',
  },
  'quiz-poll': {
    label: 'Quiz / Live Poll',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Choice selection, feedback, local votes, and Reset work locally (not connected to a remote poll).',
  },
  'slider-calc': {
    label: 'Slider / Calculator',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Slider updates, safe formula evaluation, variable seeding, and Reset work locally.',
  },
  'hotspot-reveal': {
    label: 'Clickable Hotspot',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Pin selection, reveal panel, visited tracking, starter diagram, and Reset.',
  },
  'flip-card': {
    label: 'Flashcard / 3D Flip',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: '3D flip animation, front/back views, and Reset.',
  },
  'drag-match': {
    label: 'Drag & Match',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Matching pairs, answer check, local score variable, and Reset work locally.',
  },
  'timeline-stepper': {
    label: 'Timeline / Stepper',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Step navigation, auto-play timer cleanup, and Reset.',
  },
  'media-block': {
    label: 'Image / Video / Embed',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Embedded offline images preserved; external images and allowlisted YouTube/Vimeo embeds require internet.',
  },
  'tabbed-view': {
    label: 'Multi-View Tabs',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Tab switching, active tab styling, and Reset.',
  },
  'index-grid': {
    label: 'Interactive Deck Index',
    interaction: 'fallback',
    verifiedByE2E: true,
    detail: 'Read-only slide title snapshot; slide jumps are disabled in standalone exports.',
  },
  'chart-block': {
    label: 'Interactive Chart',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Chart type switching, bar/slice inspection, seeded vars, and Reset work locally.',
  },
  'data-graph': {
    label: 'X–Y Data Graph',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'X–Y plotting, point inspection, and Reset.',
  },
  'graph-plot': {
    label: 'Function Graph',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Pan, zoom, trace, tangent toggle, parameter sliders, and Reset work locally.',
  },
  'network-graph': {
    label: 'Network Graph',
    interaction: 'localized',
    verifiedByE2E: true,
    detail: 'Node dragging, shortest-path calculation, seeded vars, and Reset work locally.',
  },
  'table-block': {
    label: 'Interactive Table',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Search filtering, column sorting, row selection, and Reset.',
  },
  'code-walk': {
    label: 'Code Walkthrough',
    interaction: 'preserved',
    verifiedByE2E: true,
    detail: 'Step buttons, copy button, component-scoped arrow keys, and Reset.',
  },
};

export const BUILTIN_INTERACTIVE_TYPES = Object.freeze(Object.keys(COMPONENT_EXPORT_COMPAT));

function deepCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str).byteLength;
  return Buffer.byteLength(str, 'utf8');
}

function hasUnsafeKeyDeep(value: unknown, depth = 0): string | null {
  if (depth > 14 || value == null || typeof value !== 'object') return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const bad = hasUnsafeKeyDeep(value[i], depth + 1);
      if (bad) return bad;
    }
    return null;
  }
  const keys = Object.keys(value as Record<string, unknown>);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (UNSAFE_KEYS.has(k)) return k;
    const bad = hasUnsafeKeyDeep((value as Record<string, unknown>)[k], depth + 1);
    if (bad) return bad;
  }
  return null;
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

/**
 * Computes exact decoded binary byte length of a base64-encoded raster image
 * data URL. Returns null if the URL is malformed or uses invalid base64.
 */
export function decodeBase64ByteLength(dataUrl: string): number | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.trim().match(ALLOWED_RASTER_MIME_RE);
  if (!match) return null;
  const b64 = match[1].replace(/\s+/g, '');
  if (!b64 || b64.length % 4 !== 0) return null;
  // Reject misplaced '=' padding characters.
  const padIdx = b64.indexOf('=');
  if (padIdx !== -1 && padIdx < b64.length - 2) return null;
  const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
  if (padIdx !== -1 && b64.length - padIdx !== padding) return null;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

export type AssetValidationResult =
  | { kind: 'empty' }
  | { kind: 'starter-svg'; src: string; decodedBytes: number }
  | { kind: 'embedded'; src: string; decodedBytes: number }
  | { kind: 'external'; src: string }
  | {
      kind: 'rejected';
      reason: 'blob' | 'invalid' | 'too-large' | 'declarative-too-large';
      message: string;
    };

/**
 * Validates a single image URL/data-URL field against Release 2 security and size rules.
 */
export function validateEmbeddedImageAsset(
  raw: unknown,
  opts: { isDeclarativePart?: boolean } = {},
): AssetValidationResult {
  if (raw == null) return { kind: 'empty' };
  const s = String(raw).trim();
  if (!s) return { kind: 'empty' };

  // Reject control characters / whitespace-obfuscated schemes.
  const compact = s.replace(/[\u0000-\u001F\u007F\s]+/g, '').toLowerCase();
  if (
    compact.startsWith('javascript:') ||
    compact.startsWith('vbscript:') ||
    compact.startsWith('file:')
  ) {
    return {
      kind: 'rejected',
      reason: 'invalid',
      message: 'Unsupported or unsafe image URL scheme was stripped for security.',
    };
  }
  if (compact.startsWith('blob:')) {
    return {
      kind: 'rejected',
      reason: 'blob',
      message: 'Temporary browser blob: image URL cannot work offline and was removed.',
    };
  }

  // Exact match against the two trusted built-in starter SVG constants.
  if (isTrustedStarterSvg(s)) {
    return { kind: 'starter-svg', src: s, decodedBytes: utf8ByteLength(s) };
  }

  if (/^data:/i.test(s)) {
    if (opts.isDeclarativePart && s.length > ASSET_LIMITS.maxDeclarativeUrlChars) {
      return {
        kind: 'rejected',
        reason: 'declarative-too-large',
        message: `Custom component image exceeds the ${ASSET_LIMITS.maxDeclarativeUrlChars.toLocaleString()}-character limit and was removed.`,
      };
    }
    const decoded = decodeBase64ByteLength(s);
    if (decoded === null) {
      return {
        kind: 'rejected',
        reason: 'invalid',
        message: 'Unsupported or malformed data image (only PNG, JPEG, GIF, WebP base64 or built-in starter SVGs are allowed) was removed.',
      };
    }
    if (decoded > ASSET_LIMITS.maxSingleDecodedBytes) {
      return {
        kind: 'rejected',
        reason: 'too-large',
        message: `Embedded image (${(decoded / 1_000_000).toFixed(2)} MB decoded) exceeds the 1.50 MB per-image limit and was not embedded.`,
      };
    }
    return { kind: 'embedded', src: s, decodedBytes: decoded };
  }

  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return { kind: 'external', src: u.toString() };
    }
  } catch {
    // Fall through to rejected.
  }

  return {
    kind: 'rejected',
    reason: 'invalid',
    message: 'Unrecognized image URL was removed.',
  };
}

function collectTemplateVarsFromValue(val: unknown, out: Set<string>, depth = 0): void {
  if (depth > 8 || val == null) return;
  if (typeof val === 'string') {
    if (!val.includes('{{')) return;
    let m: RegExpExecArray | null;
    VAR_TOKEN_RE.lastIndex = 0;
    while ((m = VAR_TOKEN_RE.exec(val)) !== null) {
      if (m[1] && !UNSAFE_KEYS.has(m[1])) out.add(m[1]);
    }
    return;
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) collectTemplateVarsFromValue(val[i], out, depth + 1);
    return;
  }
  if (isPlainObject(val)) {
    for (const k of Object.keys(val)) {
      if (UNSAFE_KEYS.has(k)) continue;
      collectTemplateVarsFromValue(val[k], out, depth + 1);
    }
  }
}

function collectBoundVarsFromElement(el: Record<string, unknown>): Set<string> {
  const vars = new Set<string>();
  const data = isPlainObject(el.data) ? el.data : {};
  const addName = (raw: unknown) => {
    const s = String(raw || '').trim();
    if (s && SAFE_VAR_NAME_RE.test(s) && !UNSAFE_KEYS.has(s)) vars.add(s);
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
  if (Array.isArray(data.variables)) {
    data.variables.forEach(v => {
      if (isPlainObject(v)) addName(v.name);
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

/**
 * Extracts only presentation-level theme properties needed to frame and style a
 * standalone component. Strips slide canvas backgrounds/patterns, layout grids,
 * slide decorations, and slide transition motion configs.
 */
export function extractMinimalComponentTheme(rawTheme?: PartialThemeInput | ThemeConfig | null): ThemeConfig {
  const resolved = resolveThemeConfig(rawTheme || undefined);
  return {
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
}

export function buildExportFilename(
  element: Record<string, unknown>,
  componentName: string,
): string {
  const type = String(element.type || 'component');
  const data = isPlainObject(element.data) ? element.data : {};
  if (type === 'diff-slider') {
    const customTitle = String(data.title || '').trim();
    return slugifyFilename(customTitle || 'before-after-comparison');
  }
  const titleHint =
    String(data.title || '').trim() ||
    String(data.name || '').trim() ||
    (type === 'text' || type === 'pill' ? String(data.text || '').trim().slice(0, 48) : '') ||
    componentName ||
    type;
  return slugifyFilename(titleHint);
}

function canonicalizeAssetKey(src: string): string {
  const trimmed = src.trim();
  const m = trimmed.match(/^data:(image\/(?:png|jpeg|jpg|gif|webp));base64,([\s\S]+)$/i);
  if (!m) return trimmed;
  const mime = m[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : m[1].toLowerCase();
  return `data:${mime};base64,${m[2].replace(/\s+/g, '')}`;
}

export interface AssetBudgetResult {
  assetSummary: ExportAssetSummary;
  externalAssetUrls: string[];
  assetWarnings: ExportComponentWarning[];
  exceededCombinedLimit: boolean;
  combinedLimitMessage: string | null;
}

/**
 * Shared asset traversal, decoded-byte calculation, canonical duplicate
 * accounting, and combined-budget enforcement used identically by both
 * export preparation and standalone runtime boot validation.
 * Never trusts payload-supplied asset size metadata.
 */
export function collectAndValidateComponentAssets(
  elData: Record<string, unknown>,
  opts: {
    isDeclarative?: boolean;
    declarativeRecord?: DeclarativeComponentRecord | null;
  } = {},
): AssetBudgetResult {
  const assetWarnings: ExportComponentWarning[] = [];
  const externalAssetUrls: string[] = [];

  // Canonical deduplication: identical valid embedded URLs are counted once
  // against the combined decoded byte cap (does not rewrite payload structure).
  const seenEmbedded = new Map<string, number>();
  let embeddedDecodedBytes = 0;
  let duplicateCount = 0;
  let strippedCount = 0;
  let embeddedCount = 0;

  const processImageField = (target: Record<string, unknown>, field: string, isDeclPart: boolean) => {
    const res = validateEmbeddedImageAsset(target[field], { isDeclarativePart: isDeclPart });
    if (res.kind === 'empty') return;
    if (res.kind === 'external') {
      if (!externalAssetUrls.includes(res.src)) externalAssetUrls.push(res.src);
      return;
    }
    if (res.kind === 'rejected') {
      target[field] = '';
      strippedCount++;
      assetWarnings.push({
        code:
          res.reason === 'blob'
            ? 'asset-blob-stripped'
            : res.reason === 'too-large' || res.reason === 'declarative-too-large'
              ? 'asset-too-large'
              : 'asset-invalid-stripped',
        severity: 'warning',
        message: res.message,
      });
      return;
    }
    const key = canonicalizeAssetKey(res.src);
    if (seenEmbedded.has(key)) {
      duplicateCount++;
      return;
    }
    seenEmbedded.set(key, res.decodedBytes);
    embeddedCount++;
    if (res.kind === 'embedded') embeddedDecodedBytes += res.decodedBytes;
  };

  // Validate image fields across built-in components and declarative parts.
  ['src', 'imageUrl', 'leftImage', 'rightImage'].forEach(field => {
    if (field in elData) processImageField(elData, field, Boolean(opts.isDeclarative));
  });
  if (Array.isArray(elData.elements)) {
    elData.elements.forEach(part => {
      if (isPlainObject(part) && 'src' in part) processImageField(part, 'src', true);
    });
  }
  // Also account for images embedded inside declarativeComponent.visualModel.elements
  // so a tampered payload cannot smuggle extra decoded bytes past the combined cap.
  const declElements = opts.declarativeRecord?.visualModel?.elements;
  if (Array.isArray(declElements)) {
    declElements.forEach(part => {
      if (isPlainObject(part) && 'src' in part) processImageField(part as unknown as Record<string, unknown>, 'src', true);
    });
  }

  const exceededCombinedLimit = embeddedDecodedBytes > ASSET_LIMITS.maxCombinedDecodedBytes;
  const combinedLimitMessage = exceededCombinedLimit
    ? `Combined embedded images (${(embeddedDecodedBytes / 1_000_000).toFixed(2)} MB decoded) exceed the 3.50 MB limit. Reduce or remove images before exporting.`
    : null;

  if (exceededCombinedLimit && combinedLimitMessage) {
    assetWarnings.push({
      code: 'asset-combined-limit',
      severity: 'error',
      message: combinedLimitMessage,
    });
  }

  return {
    assetSummary: {
      embeddedCount,
      embeddedDecodedBytes,
      duplicateCount,
      externalCount: externalAssetUrls.length,
      missingCount: 0,
      strippedCount,
    },
    externalAssetUrls,
    assetWarnings,
    exceededCombinedLimit,
    combinedLimitMessage,
  };
}

/**
 * Deep-clones, validates assets (enforcing decoded byte caps + canonical duplicate
 * accounting), and sanitizes the single selected element for standalone export.
 * Never mutates the original element on the slide.
 */
export function prepareExportedElement(
  rawElement: Record<string, unknown>,
  opts: {
    mediaLibrary?: Array<{ id?: string; name?: string; src?: string }>;
    bakedArrowPts?: { x1: number; y1: number; x2: number; y2: number } | null;
    isDeclarative?: boolean;
    declarativeRecord?: DeclarativeComponentRecord | null;
  } = {},
): {
  element: Record<string, unknown>;
  assetSummary: ExportAssetSummary;
  externalAssetUrls: string[];
  missingAssetId: string | null;
  detachedArrow: boolean;
  assetWarnings: ExportComponentWarning[];
  exceededCombinedLimit: boolean;
  combinedLimitMessage: string | null;
} {
  const el = deepCloneJson(rawElement);
  const data = isPlainObject(el.data) ? el.data : {};
  el.data = data;

  // Strip editor-only runtime flags; keep exact visual & interactive properties.
  delete el.locked;
  delete el.selected;

  let missingAssetId: string | null = null;
  let detachedArrow = false;
  let missingCount = 0;

  // Inline ONLY the single referenced mediaLibrary asset for media-block.
  if (typeof data.libraryAssetId === 'string' && data.libraryAssetId.trim()) {
    const assetId = data.libraryAssetId.trim();
    const hasCustomSrc = typeof data.src === 'string' && data.src.trim().length > 0 && !isTrustedStarterSvg(data.src);
    const match = (opts.mediaLibrary || []).find(a => a && a.id === assetId);
    if (match && typeof match.src === 'string' && match.src.trim()) {
      if (!hasCustomSrc) data.src = match.src;
      delete data.libraryAssetId;
    } else if (!hasCustomSrc) {
      missingAssetId = assetId;
      missingCount++;
      delete data.libraryAssetId;
    } else {
      delete data.libraryAssetId;
    }
  }

  // Run shared asset traversal, validation, canonical deduplication, and combined cap check.
  const budget = collectAndValidateComponentAssets(data, {
    isDeclarative: opts.isDeclarative,
    declarativeRecord: opts.declarativeRecord,
  });

  // Bake anchored arrow endpoints into world-stage pts and detach sibling IDs.
  // renderLegacyElementInner subtracts el.x / el.y after calling syncArrowBoxFromPts(el).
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
      const pad = 22;
      const minX = Math.min(p.x1, p.x2) - pad;
      const minY = Math.min(p.y1, p.y2) - pad;
      const w = Math.max(44, Math.abs(p.x2 - p.x1) + pad * 2);
      const h = Math.max(44, Math.abs(p.y2 - p.y1) + pad * 2);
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
    assetSummary: {
      ...budget.assetSummary,
      missingCount,
    },
    externalAssetUrls: budget.externalAssetUrls,
    missingAssetId,
    detachedArrow,
    assetWarnings: budget.assetWarnings,
    exceededCombinedLimit: budget.exceededCombinedLimit,
    combinedLimitMessage: budget.combinedLimitMessage,
  };
}

/**
 * Full structural and security validator for standalone component payloads.
 * Runs identically at export time AND when the standalone HTML boots in a browser
 * (never trusting downloaded HTML JSON because users can edit it).
 */
export function validateStandaloneComponentPayload(
  raw: unknown,
): { ok: true; value: ComponentExportPayload } | { ok: false; error: string } {
  if (!isPlainObject(raw)) return { ok: false, error: 'Payload must be a plain object.' };

  const badKey = hasUnsafeKeyDeep(raw);
  if (badKey) return { ok: false, error: `Unsafe property key "${badKey}" rejected.` };

  let serialized = '';
  try {
    serialized = JSON.stringify(raw);
  } catch {
    return { ok: false, error: 'Payload is not valid JSON.' };
  }
  if (utf8ByteLength(serialized) > ASSET_LIMITS.maxPayloadUtf8Bytes) {
    return { ok: false, error: 'Export payload exceeds the 5.50 MB safety limit.' };
  }

  if (raw.schemaVersion !== 1) {
    return { ok: false, error: `Unsupported payload schema version (${String(raw.schemaVersion)}).` };
  }

  // Reject unexpected top-level keys (strict allowlist; keeps v1 backward compatibility).
  const allowedTop = new Set([
    'schemaVersion',
    'meta',
    'element',
    'theme',
    'initialVars',
    'declarativeComponent',
    'fallback',
  ]);
  for (const k of Object.keys(raw)) {
    if (!allowedTop.has(k)) return { ok: false, error: `Unexpected top-level payload key "${k}".` };
  }

  if (!isPlainObject(raw.meta)) return { ok: false, error: 'Missing payload meta object.' };
  const metaType = String(raw.meta.type || '').trim().toLowerCase();
  if (!COMPONENT_TYPE_RE.test(metaType)) return { ok: false, error: 'Invalid component type in metadata.' };
  const metaName = String(raw.meta.name || '').trim();
  if (!metaName || metaName.length > 160) return { ok: false, error: 'Invalid component name in metadata.' };
  const metaCat = String(raw.meta.category || '');
  if (!['interactive', 'basic', 'declarative'].includes(metaCat)) {
    return { ok: false, error: 'Unsupported or blocked component category.' };
  }
  const metaW = Number(raw.meta.width);
  const metaH = Number(raw.meta.height);
  if (!Number.isFinite(metaW) || !Number.isFinite(metaH) || metaW < 16 || metaH < 16 || metaW > 8000 || metaH > 8000) {
    return { ok: false, error: 'Invalid component dimensions in metadata.' };
  }

  if (!isPlainObject(raw.element)) return { ok: false, error: 'Missing element object.' };
  const elType = String(raw.element.type || '').trim().toLowerCase();
  if (elType !== metaType) return { ok: false, error: 'Element type does not match metadata type.' };
  if (raw.element.data !== undefined && !isPlainObject(raw.element.data)) {
    return { ok: false, error: 'Element data must be a plain object.' };
  }
  if (raw.element.style !== undefined && !isPlainObject(raw.element.style)) {
    return { ok: false, error: 'Element style must be a plain object.' };
  }
  const elW = Number(raw.element.w ?? metaW);
  const elH = Number(raw.element.h ?? metaH);
  if (!Number.isFinite(elW) || !Number.isFinite(elH) || elW < 8 || elH < 8 || elW > 8000 || elH > 8000) {
    return { ok: false, error: 'Invalid element width or height.' };
  }

  // Validate initialVars as a plain object mapping safe names -> string|number|boolean.
  if (raw.initialVars !== undefined && !isPlainObject(raw.initialVars)) {
    return { ok: false, error: 'initialVars must be a plain object.' };
  }
  const safeVars: Record<string, string | number | boolean> = {};
  if (isPlainObject(raw.initialVars)) {
    for (const [k, v] of Object.entries(raw.initialVars)) {
      if (!SAFE_VAR_NAME_RE.test(k) || UNSAFE_KEYS.has(k)) {
        return { ok: false, error: `Invalid variable name "${k}".` };
      }
      if (typeof v !== 'string' && typeof v !== 'boolean' && !(typeof v === 'number' && Number.isFinite(v))) {
        return { ok: false, error: `Variable "${k}" has an unsupported value type.` };
      }
      safeVars[k] = v;
    }
  }

  // Validate theme object.
  if (raw.theme !== undefined && !isPlainObject(raw.theme)) {
    return { ok: false, error: 'Theme must be a plain object.' };
  }
  const safeTheme = extractMinimalComponentTheme((raw.theme as PartialThemeInput | undefined) || undefined);

  // Validate declarativeComponent when present.
  let safeDecl: DeclarativeComponentRecord | null = null;
  if (raw.declarativeComponent !== undefined && raw.declarativeComponent !== null) {
    const checked = validateDeclarativeRecord(raw.declarativeComponent);
    if (!checked.ok) return { ok: false, error: `Invalid declarative component: ${checked.error}` };
    safeDecl = checked.value;
  }

  // Enforce the exact same category-specific compatibility policy as analyzeComponentExport()
  // using COMPONENT_EXPORT_COMPAT and BASIC_STATIC_TYPES as the single source of truth.
  if (metaCat === 'interactive') {
    if (safeDecl) {
      return { ok: false, error: 'Interactive component payload must not include a declarative definition.' };
    }
    if (!Object.prototype.hasOwnProperty.call(COMPONENT_EXPORT_COMPAT, metaType)) {
      return { ok: false, error: `Component type "${metaType}" is not approved for standalone interactive export.` };
    }
  } else if (metaCat === 'basic') {
    if (safeDecl) {
      return { ok: false, error: 'Basic static component payload must not include a declarative definition.' };
    }
    if (!BASIC_STATIC_SET.has(metaType)) {
      return { ok: false, error: `Component type "${metaType}" is not a supported basic static component.` };
    }
  } else if (metaCat === 'declarative') {
    if (!safeDecl) {
      return { ok: false, error: 'Declarative component payload is missing a valid component definition.' };
    }
    const declType = String(safeDecl.type || '').trim().toLowerCase();
    const declModelType = String(safeDecl.visualModel?.type || '').trim().toLowerCase();
    if (declType !== metaType || declType !== elType || declModelType !== metaType) {
      return { ok: false, error: 'Declarative component definition type does not match metadata and element types.' };
    }
  }

  // Validate asset fields and enforce combined decoded byte budget identically to export time.
  const elClone = deepCloneJson(raw.element);
  const elData = isPlainObject(elClone.data) ? elClone.data : {};
  elClone.data = elData;
  const assetCheck = collectAndValidateComponentAssets(elData, {
    isDeclarative: Boolean(safeDecl),
    declarativeRecord: safeDecl,
  });
  if (assetCheck.exceededCombinedLimit) {
    return {
      ok: false,
      error: assetCheck.combinedLimitMessage || 'Combined embedded images exceed the 3.50 MB decoded limit.',
    };
  }

  // Validate fallback object.
  let snapshotSlides: Array<{ id: string; title: string }> | null = null;
  const warnings: ExportComponentWarning[] = [];
  if (isPlainObject(raw.fallback)) {
    if (Array.isArray(raw.fallback.snapshotSlides)) {
      snapshotSlides = raw.fallback.snapshotSlides
        .slice(0, 200)
        .filter(isPlainObject)
        .map((s, idx) => ({
          id: String(s.id || `slide-${idx + 1}`).slice(0, 64),
          title: String(s.title || `Slide ${idx + 1}`).slice(0, 160),
        }));
    }
    if (Array.isArray(raw.fallback.warnings)) {
      raw.fallback.warnings.slice(0, 50).forEach(w => {
        if (isPlainObject(w) && typeof w.message === 'string') {
          warnings.push({
            code: String(w.code || 'invalid-payload') as ExportComponentWarning['code'],
            severity: w.severity === 'error' ? 'error' : w.severity === 'info' ? 'info' : 'warning',
            message: w.message.slice(0, 400),
          });
        }
      });
    }
  }

  return {
    ok: true,
    value: {
      schemaVersion: 1,
      meta: {
        name: metaName,
        type: metaType,
        category: metaCat as ComponentExportPayload['meta']['category'],
        componentVersion: Math.max(1, Number(raw.meta.componentVersion) || 1),
        width: Math.round(metaW),
        height: Math.round(metaH),
        exportedAt: typeof raw.meta.exportedAt === 'string' ? raw.meta.exportedAt : new Date().toISOString(),
      },
      element: elClone,
      theme: safeTheme,
      initialVars: safeVars,
      declarativeComponent: safeDecl,
      fallback: { warnings, snapshotSlides },
    },
  };
}

function makeBlockedAnalysis(
  type: string,
  componentName: string,
  width: number,
  height: number,
  reason: string,
  code: ExportComponentWarning['code'],
): ComponentExportAnalysis {
  const warnings: ExportComponentWarning[] = [{ code, severity: 'error', message: reason }];
  return {
    filename: slugifyFilename(componentName || type),
    componentName,
    componentType: type,
    format: 'HTML',
    blocked: true,
    blockReason: reason,
    dimensions: { width, height },
    interactionStatus: { code: 'blocked', label: 'Blocked', detail: reason },
    assetStatus: { code: 'none', label: 'N/A', detail: 'Export blocked before bundling.' },
    assetSummary: {
      embeddedCount: 0,
      embeddedDecodedBytes: 0,
      duplicateCount: 0,
      externalCount: 0,
      missingCount: 0,
      strippedCount: 0,
    },
    externalDependencies: { hasExternal: false, label: 'None', items: [] },
    unavailableFeatures: [reason],
    warnings,
    referencedVars: [],
    payload: null,
  };
}

/**
 * Centralized single-component export analyzer and payload builder (Release 2).
 */
export function analyzeComponentExport(input: ExportComponentInput): ComponentExportAnalysis {
  const rawEl = input.element;
  if (!isPlainObject(rawEl)) {
    return makeBlockedAnalysis('unknown', 'Component', 600, 360, 'Selected element data is invalid.', 'invalid-payload');
  }
  const unsafeInEl = hasUnsafeKeyDeep(rawEl);
  if (unsafeInEl) {
    return makeBlockedAnalysis(
      String(rawEl.type || 'unknown'),
      'Component',
      600,
      360,
      `Unsafe property "${unsafeInEl}" detected in element data.`,
      'invalid-payload',
    );
  }

  const type = String(rawEl.type || 'unknown').trim().toLowerCase();
  const width = Math.max(24, Math.round(Number(rawEl.w) || 600));
  const height = Math.max(24, Math.round(Number(rawEl.h) || 360));
  const compat = Object.prototype.hasOwnProperty.call(COMPONENT_EXPORT_COMPAT, type)
    ? COMPONENT_EXPORT_COMPAT[type]
    : undefined;

  // Block quarantined legacy JS components unconditionally.
  if (input.isLegacyQuarantined) {
    return makeBlockedAnalysis(
      type,
      input.componentMeta?.name || type,
      width,
      height,
      'Legacy JavaScript components are disabled for security and cannot be exported.',
      'legacy-quarantined',
    );
  }

  // Validate declarative custom component record if provided.
  let declarativeComponent: DeclarativeComponentRecord | null = null;
  if (input.declarativeRecord !== undefined && input.declarativeRecord !== null) {
    const validated = validateDeclarativeRecord(input.declarativeRecord);
    if (!validated.ok) {
      return makeBlockedAnalysis(
        type,
        input.componentMeta?.name || type,
        width,
        height,
        `Custom declarative component failed strict validation: ${validated.error}`,
        'unknown-component',
      );
    }
    if (validated.value.type.trim().toLowerCase() !== type) {
      return makeBlockedAnalysis(
        type,
        input.componentMeta?.name || type,
        width,
        height,
        'Custom declarative component definition type does not match the selected element type.',
        'invalid-payload',
      );
    }
    declarativeComponent = validated.value;
  }

  // Explicit compatibility gate:
  // - Validated declarative custom components use their own strict schema rules.
  // - The 8 static primitives use basic rendering rules.
  // - Every interactive built-in MUST have an explicit entry in COMPONENT_EXPORT_COMPAT.
  const isLegacyMeta = input.componentMeta?.category === 'legacy';
  const isBasicStatic = BASIC_STATIC_SET.has(type);
  const isSupportedDeclarative = Boolean(declarativeComponent);
  const hasExplicitCompat = Boolean(compat);
  const isRegisteredElsewhere =
    Boolean(input.componentMeta && !isLegacyMeta) ||
    (Array.isArray(input.registeredTypes) && input.registeredTypes.includes(type));

  if (!COMPONENT_TYPE_RE.test(type) || isLegacyMeta) {
    return makeBlockedAnalysis(
      type || 'unknown',
      input.componentMeta?.name || type || 'Unknown Component',
      width,
      height,
      `Component type "${type || 'unknown'}" is unregistered or unsupported and cannot be exported safely.`,
      'unknown-component',
    );
  }

  if (!isSupportedDeclarative && !isBasicStatic && !hasExplicitCompat) {
    if (isRegisteredElsewhere) {
      return makeBlockedAnalysis(
        type,
        input.componentMeta?.name || type,
        width,
        height,
        `Component type "${type}" does not have an explicit standalone export compatibility entry yet and is blocked until verified.`,
        'unverified-component',
      );
    }
    return makeBlockedAnalysis(
      type,
      input.componentMeta?.name || type || 'Unknown Component',
      width,
      height,
      `Component type "${type}" is unregistered or unsupported and cannot be exported safely.`,
      'unknown-component',
    );
  }

  const componentName =
    declarativeComponent?.name ||
    compat?.label ||
    input.componentMeta?.name ||
    type.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

  const category: ComponentExportPayload['meta']['category'] = isSupportedDeclarative
    ? 'declarative'
    : hasExplicitCompat
      ? 'interactive'
      : 'basic';

  const prepared = prepareExportedElement(rawEl, {
    mediaLibrary: input.deck?.mediaLibrary,
    bakedArrowPts: input.bakedArrowPts,
    isDeclarative: isSupportedDeclarative,
    declarativeRecord: declarativeComponent,
  });

  if (prepared.exceededCombinedLimit) {
    return makeBlockedAnalysis(
      type,
      componentName,
      width,
      height,
      prepared.combinedLimitMessage || 'Combined embedded images exceed the 3.50 MB decoded limit.',
      'asset-combined-limit',
    );
  }

  const el = prepared.element;
  const data = isPlainObject(el.data) ? el.data : {};
  const theme = extractMinimalComponentTheme(input.deck?.theme);
  const warnings: ExportComponentWarning[] = [...prepared.assetWarnings];
  const unavailableFeatures: string[] = [];
  const externalItems: string[] = [...prepared.externalAssetUrls];

  // Collect & localize referenced variables as a canonical plain object.
  const varNames = collectBoundVarsFromElement(el);
  const initialVars: Record<string, string | number | boolean> = {};
  const externalWriters = new Set(input.externalVarWriters || []);
  let hasExternalVarDependency = false;
  varNames.forEach(name => {
    if (input.currentVars && Object.prototype.hasOwnProperty.call(input.currentVars, name)) {
      const v = input.currentVars[name];
      if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) {
        initialVars[name] = v;
      }
    }
    if (externalWriters.has(name)) hasExternalVarDependency = true;
  });

  // Seed slider-calc defaultValue if var isn't present yet.
  if (type === 'slider-calc' && typeof data.varName === 'string' && data.varName.trim()) {
    const k = data.varName.trim();
    if (SAFE_VAR_NAME_RE.test(k) && !(k in initialVars)) {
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
    unavailableFeatures.push('Live updates from other slide elements');
  }

  // Missing or external media warnings.
  if (prepared.missingAssetId) {
    warnings.push({
      code: 'missing-media-asset',
      severity: 'warning',
      message: 'The referenced media library image could not be found and was not embedded.',
    });
    unavailableFeatures.push('Missing media library image');
  }
  if (prepared.assetSummary.strippedCount > 0) {
    unavailableFeatures.push(`${prepared.assetSummary.strippedCount} stripped/oversized image asset(s)`);
  }
  if (prepared.externalAssetUrls.length) {
    warnings.push({
      code: 'external-media',
      severity: 'warning',
      message: 'Uses external image URL(s). An internet connection is required to load them.',
    });
  }

  // Embedded external video/link inspection (media-block).
  let hasExternalEmbed = false;
  if (type === 'media-block' && data.mediaType === 'embed' && typeof data.embedUrl === 'string' && data.embedUrl.trim()) {
    const info = classifyEmbedUrl(data.embedUrl);
    if (info.allowed && info.embedUrl) {
      hasExternalEmbed = true;
      externalItems.push(info.embedUrl);
      warnings.push({
        code: 'external-embed',
        severity: 'warning',
        message: `Embeds an external ${info.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} player. An internet connection is required.`,
      });
    } else if (info.provider === 'external' && info.safeLink) {
      hasExternalEmbed = true;
      externalItems.push(info.safeLink);
      warnings.push({
        code: 'external-embed',
        severity: 'warning',
        message: 'Unsupported inline embed downgraded to a safe external link card.',
      });
      unavailableFeatures.push('Inline embed for non-allowlisted site');
    } else {
      unavailableFeatures.push('Blocked unsafe embed URL');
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
      message: 'Contains slide navigation actions (goto/next/prev). They display a safe notice in standalone mode.',
    });
    unavailableFeatures.push('Slide navigation actions');
  }
  if (hasCrossElement) {
    warnings.push({
      code: 'cross-element-action',
      severity: 'warning',
      message: 'Triggers actions targeting other slide elements. External targets are safely ignored when standalone.',
    });
    unavailableFeatures.push('Actions targeting sibling elements');
  }

  // Element showIf external dependency.
  if (isPlainObject(el.showIf) && el.showIf.name && externalWriters.has(String(el.showIf.name))) {
    warnings.push({
      code: 'showif-external',
      severity: 'warning',
      message: `Visibility depends on "${String(el.showIf.name)}", which is controlled elsewhere. Shown using its seeded value.`,
    });
    unavailableFeatures.push('Dynamic visibility controlled by other elements');
  }

  // Detached anchored arrow.
  if (prepared.detachedArrow) {
    warnings.push({
      code: 'detached-arrow',
      severity: 'warning',
      message: 'Connector endpoints were baked in place because linked slide elements are not exported.',
    });
    unavailableFeatures.push('Dynamic re-anchoring to sibling elements');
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
    unavailableFeatures.push('Interactive slide jump navigation');
  }

  // Determine exact compatibility status tier.
  const hasAssetDegradation = prepared.assetSummary.strippedCount > 0 || Boolean(prepared.missingAssetId);
  const hasExternalImages = prepared.externalAssetUrls.length > 0;
  const hasPartialDegradation = hasAssetDegradation || hasSlideNav || hasCrossElement || hasExternalEmbed || hasExternalImages;

  let interactionCode: ExportPreservationStatus = compat ? compat.interaction : 'preserved';
  let interactionLabel =
    interactionCode === 'fallback'
      ? 'Fallback'
      : interactionCode === 'localized'
        ? 'Localized'
        : 'Preserved';
  let interactionDetail = compat?.detail || 'All supported component behavior runs locally inside the exported HTML.';

  if (type === 'index-grid') {
    interactionCode = 'fallback';
    interactionLabel = 'Fallback';
    interactionDetail = 'Read-only slide title snapshot; slide navigation requires the full presentation.';
  } else if (hasPartialDegradation) {
    interactionCode = 'partial';
    interactionLabel = 'Partial';
    interactionDetail = hasAssetDegradation
      ? 'Component renders safely, but one or more images were missing, invalid, or exceeded size limits.'
      : 'Core interactions preserved; external/deck-coupled features require internet or degrade safely.';
  } else if (declarativeComponent) {
    interactionCode = 'preserved';
    interactionLabel = 'Preserved';
    interactionDetail = 'Validated declarative visual model, variables, actions, and Reset run locally with zero eval().';
  } else if (category === 'basic') {
    interactionCode = 'preserved';
    interactionLabel = 'Preserved';
    interactionDetail = 'Typography, colors, borders, shadows, opacity, rotation, and links preserved.';
  } else if (compat?.interaction === 'localized' || hasExternalVarDependency) {
    interactionCode = 'localized';
    interactionLabel = 'Localized';
    interactionDetail = compat?.detail || 'Core interactions run locally using seeded variable values.';
  }

  // Asset status summary.
  const { embeddedCount, externalCount, strippedCount, missingCount, embeddedDecodedBytes } = prepared.assetSummary;
  const assetStatus: ComponentExportAnalysis['assetStatus'] = strippedCount > 0
    ? { code: 'partial', label: 'Partial (Stripped)', detail: `${strippedCount} asset(s) removed due to limit or safety rules.` }
    : missingCount > 0
      ? { code: 'missing', label: 'Missing Asset', detail: 'A referenced media library image could not be found.' }
      : embeddedCount > 0 && externalCount > 0
        ? { code: 'mixed', label: 'Embedded + External', detail: `${embeddedCount} embedded (${(embeddedDecodedBytes / 1024).toFixed(1)} KB), ${externalCount} external.` }
        : embeddedCount > 0
          ? { code: 'embedded', label: 'Embedded', detail: `${embeddedCount} asset(s) inline (${(embeddedDecodedBytes / 1024).toFixed(1)} KB decoded).` }
          : externalCount > 0
            ? { code: 'external', label: 'External URL(s)', detail: `${externalCount} image URL(s) require internet access.` }
            : { code: 'none', label: 'Self-Contained', detail: 'No extra image files required.' };

  const uniqueExternal = Array.from(new Set(externalItems));
  const filename = buildExportFilename(el, componentName);

  const rawPayload: ComponentExportPayload = {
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

  // Validate the final payload identically to standalone boot validation.
  const checkedPayload = validateStandaloneComponentPayload(rawPayload);
  if (!checkedPayload.ok) {
    return makeBlockedAnalysis(type, componentName, width, height, checkedPayload.error, 'invalid-payload');
  }

  return {
    filename,
    componentName,
    componentType: type,
    format: 'HTML',
    blocked: false,
    blockReason: null,
    dimensions: { width, height },
    interactionStatus: {
      code: interactionCode,
      label: interactionLabel,
      detail: interactionDetail,
    },
    assetStatus,
    assetSummary: prepared.assetSummary,
    externalDependencies: {
      hasExternal: uniqueExternal.length > 0,
      label: uniqueExternal.length > 0 ? `${uniqueExternal.length} external URL(s)` : 'None',
      items: uniqueExternal,
    },
    unavailableFeatures: Array.from(new Set(unavailableFeatures)),
    warnings,
    referencedVars: Array.from(varNames),
    payload: checkedPayload.value,
  };
}

export type DeclarativeResolutionResult =
  | { status: 'found'; record: DeclarativeComponentRecord }
  | { status: 'missing' }
  | { status: 'invalid'; error: string };

export interface ResolveDeclarativeRecordInput {
  type: string;
  records?: unknown[];
  getVisualModel?: (type: string) => unknown;
  componentMeta?: {
    name?: string;
    version?: number;
    enabled?: boolean;
  };
  isLegacyQuarantined?: boolean;
}

/**
 * Resolves a saved My Blocks declarative component record by exact normalized type.
 * If missing from records, attempts strict schema-validated reconstruction from
 * getVisualModel(type). Never bypasses validateDeclarativeRecord(), never unblocks
 * quarantined legacy JS components, and never modifies COMPONENT_EXPORT_COMPAT.
 */
export function resolveDeclarativeRecordForExport(
  input: ResolveDeclarativeRecordInput,
): DeclarativeResolutionResult {
  const type = String(input.type || '').trim().toLowerCase();
  if (!COMPONENT_TYPE_RE.test(type)) return { status: 'missing' };
  if (input.isLegacyQuarantined) return { status: 'missing' };

  const records = Array.isArray(input.records) ? input.records : [];
  for (const item of records) {
    if (!isPlainObject(item)) continue;
    const itemType = String(item.type || '').trim().toLowerCase();
    if (itemType !== type) continue;
    const rawVmType = isPlainObject(item.visualModel) && item.visualModel.type !== undefined
      ? String(item.visualModel.type || '').trim().toLowerCase()
      : '';
    if (rawVmType && rawVmType !== type) {
      return {
        status: 'invalid',
        error: 'Saved declarative component definition type does not match its visual model type.',
      };
    }
    const checked = validateDeclarativeRecord(item);
    if (!checked.ok) {
      return { status: 'invalid', error: checked.error };
    }
    const recType = String(checked.value.type || '').trim().toLowerCase();
    const modelType = String(checked.value.visualModel?.type || '').trim().toLowerCase();
    if (recType !== type || modelType !== type) {
      return {
        status: 'invalid',
        error: 'Saved declarative component definition type does not match its visual model type.',
      };
    }
    return { status: 'found', record: checked.value };
  }

  if (typeof input.getVisualModel === 'function') {
    const rawModel = input.getVisualModel(type);
    if (rawModel !== null && rawModel !== undefined) {
      if (!isPlainObject(rawModel)) {
        return { status: 'invalid', error: 'Recovered visual component model must be a plain object.' };
      }
      const rawVmType = rawModel.type !== undefined ? String(rawModel.type || '').trim().toLowerCase() : '';
      if (rawVmType && rawVmType !== type) {
        return {
          status: 'invalid',
          error: 'Recovered visual component model type does not match the requested component type.',
        };
      }
      const reconstructed = {
        type,
        name: String(rawModel.name || input.componentMeta?.name || type),
        version: Math.max(1, Number(rawModel.version ?? input.componentMeta?.version ?? 1) || 1),
        enabled: input.componentMeta?.enabled !== false,
        kind: 'declarative',
        schemaVersion: DECLARATIVE_SCHEMA_VERSION,
        installedAt: new Date().toISOString(),
        visualModel: rawModel,
      };
      const checked = validateDeclarativeRecord(reconstructed);
      if (!checked.ok) {
        return { status: 'invalid', error: checked.error };
      }
      const recType = String(checked.value.type || '').trim().toLowerCase();
      const modelType = String(checked.value.visualModel?.type || '').trim().toLowerCase();
      if (recType !== type || modelType !== type) {
        return {
          status: 'invalid',
          error: 'Recovered visual component model type does not match the requested component type.',
        };
      }
      return { status: 'found', record: checked.value };
    }
  }

  return { status: 'missing' };
}

/**
 * Builds a clean synthetic element for exporting a saved My Blocks declarative
 * component directly from the library without inserting it onto any slide.
 */
export function buildLibraryComponentElement(record: DeclarativeComponentRecord): Record<string, unknown> {
  const model = deepCloneJson(record.visualModel);
  const w = Math.max(24, Math.round(Number(model.width) || 800));
  const h = Math.max(24, Math.round(Number(model.height) || 450));
  return {
    id: `lib-${record.type}`,
    type: record.type,
    componentVersion: Math.max(1, Number(record.version || model.version || 1)),
    x: 0,
    y: 0,
    w,
    h,
    rot: 0,
    z: 1,
    locked: false,
    style: {
      bg: '#FBF7F0',
      color: '#121212',
      border: '#121212',
      borderWidth: 1.5,
      radius: 12,
      opacity: 1,
      shadow: true,
      fontFamily: 'Space Grotesk',
      fontSize: 14,
      fontWeight: 600,
      textAlign: 'left',
      lineHeight: 1.35,
      padding: 0,
    },
    data: model,
  };
}

/**
 * Analyzes a saved My Blocks library component for direct standalone/portable/Canva
 * HTML export by validating the declarative record and delegating through the exact
 * same analyzeComponentExport() security & asset pipeline.
 */
export function analyzeLibraryComponentExport(input: {
  type: string;
  records?: unknown[];
  getVisualModel?: (type: string) => unknown;
  deck?: ExportComponentInput['deck'];
  componentMeta?: ExportComponentInput['componentMeta'];
  isLegacyQuarantined?: boolean;
  exportedAt?: string;
}): { element: Record<string, unknown> | null; declarativeRecord: DeclarativeComponentRecord | null; analysis: ComponentExportAnalysis } {
  const type = String(input.type || '').trim().toLowerCase();
  if (input.isLegacyQuarantined) {
    return {
      element: null,
      declarativeRecord: null,
      analysis: makeBlockedAnalysis(
        type || 'unknown',
        input.componentMeta?.name || type || 'Legacy Component',
        600,
        360,
        'Legacy JavaScript components are disabled for security and cannot be exported.',
        'legacy-quarantined',
      ),
    };
  }
  const resolved = resolveDeclarativeRecordForExport({
    type,
    records: input.records,
    getVisualModel: input.getVisualModel,
    componentMeta: input.componentMeta,
    isLegacyQuarantined: input.isLegacyQuarantined,
  });
  if (resolved.status === 'invalid') {
    return {
      element: null,
      declarativeRecord: null,
      analysis: makeBlockedAnalysis(
        type || 'unknown',
        input.componentMeta?.name || type || 'Custom Component',
        600,
        360,
        `Custom declarative component failed strict validation: ${resolved.error}`,
        'unknown-component',
      ),
    };
  }
  if (resolved.status !== 'found') {
    return {
      element: null,
      declarativeRecord: null,
      analysis: makeBlockedAnalysis(
        type || 'unknown',
        input.componentMeta?.name || type || 'Custom Component',
        600,
        360,
        `Saved declarative component "${type || 'unknown'}" could not be found in My Blocks.`,
        'unknown-component',
      ),
    };
  }

  const syntheticEl = buildLibraryComponentElement(resolved.record);
  const analysis = analyzeComponentExport({
    element: syntheticEl,
    deck: input.deck,
    currentVars: {},
    componentMeta: {
      type: resolved.record.type,
      name: resolved.record.name,
      category: 'interactive',
      version: resolved.record.version,
    },
    declarativeRecord: resolved.record,
    isLegacyQuarantined: false,
    externalVarWriters: [],
    exportedAt: input.exportedAt,
  });

  return {
    element: syntheticEl,
    declarativeRecord: resolved.record,
    analysis,
  };
}

