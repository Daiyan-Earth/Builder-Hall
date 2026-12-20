/**
 * Pure, unit-testable export target registry, intrinsic component geometry
 * calculator, per-component minimum dimension guidance, and honest Canva
 * import workflow copy for Builder Hall Release 3 (Portability).
 */

export type ExportTargetId = 'standalone-html' | 'portable-component' | 'canva-html-import';
export type ExportOuterBackground = 'theme' | 'transparent';

export interface ExportTargetOptions {
  target: ExportTargetId;
  outerBackground: ExportOuterBackground;
  includeReset: boolean;
}

export interface ExportTargetProfile {
  id: ExportTargetId;
  label: string;
  shortLabel: string;
  description: string;
  filenameSuffix: string;
  defaultOuterBackground: ExportOuterBackground;
  defaultIncludeReset: boolean;
  /** True only for full-viewport centered browser viewing (Standalone HTML). */
  usesViewportShell: boolean;
  compatibilityStatus: 'verified' | 'experimental';
  statusBadge: string;
  notice: string;
  importSteps: readonly string[];
}

export interface ComponentMinSizeSpec {
  minWidth: number;
  minHeight: number;
  hardMinWidth: number;
  hardMinHeight: number;
  hint: string;
}

export interface IntrinsicDimensions {
  rawWidth: number;
  rawHeight: number;
  width: number;
  height: number;
  rotation: number;
  minWidth: number;
  minHeight: number;
  hardMinWidth: number;
  hardMinHeight: number;
  aspectRatio: number;
}

export interface DimensionWarning {
  code: 'below-min-width' | 'below-min-height' | 'below-hard-min' | 'tight-chart' | 'tight-controls';
  severity: 'warning' | 'info';
  message: string;
}

export const EXPORT_TARGETS: Readonly<Record<ExportTargetId, ExportTargetProfile>> = Object.freeze({
  'standalone-html': {
    id: 'standalone-html',
    label: 'Standalone HTML',
    shortLabel: 'Standalone',
    description: 'Self-contained offline interactive HTML centered in a browser viewport.',
    filenameSuffix: '',
    defaultOuterBackground: 'theme',
    defaultIncludeReset: true,
    usesViewportShell: true,
    compatibilityStatus: 'verified',
    statusBadge: 'Verified',
    notice: 'Works completely offline in desktop and mobile browsers with SHA-256 hash-locked CSP.',
    importSteps: [],
  },
  'portable-component': {
    id: 'portable-component',
    label: 'Portable Component',
    shortLabel: 'Portable',
    description: 'Compact, intrinsically sized single-file HTML with transparent outer background and zero viewport chrome.',
    filenameSuffix: '-portable',
    defaultOuterBackground: 'transparent',
    defaultIncludeReset: true,
    usesViewportShell: false,
    compatibilityStatus: 'verified',
    statusBadge: 'Verified',
    notice: 'Uses the component’s own dimensions with a transparent outer container and responsive container layout — ideal for supported HTML/iframe environments.',
    importSteps: [],
  },
  'canva-html-import': {
    id: 'canva-html-import',
    label: 'Canva HTML Import',
    shortLabel: 'Canva HTML',
    description: 'Canva-oriented HTML export (centers inside Canva’s full-page Code content slide; Reset off by default).',
    filenameSuffix: '-canva',
    defaultOuterBackground: 'transparent',
    defaultIncludeReset: false,
    usesViewportShell: false,
    compatibilityStatus: 'experimental',
    statusBadge: 'Full-Page Only',
    notice: 'Verified in Canva Desktop: JavaScript interactivity works, but Canva wraps uploaded HTML as a full-page "Code content" slide. You cannot resize, align, or drop Canva text/shapes onto it.',
    importSteps: [
      'Download this HTML file (centered layout for Canva’s full-page Code frame, transparent outer body, Reset off by default).',
      'In Canva Desktop, upload via Uploads or File → Upload a file — Canva opens it as a full-page Code content slide (Ask Cora | Edit | Code).',
      'Interactivity runs inside that page, but Canva blocks dragging normal shapes/text/graphics onto it and does not expose resize/align handles.',
      'To place text, shapes, or layout alongside it: build the full slide inside Builder Hall, edit the page using Canva’s Edit/Code/Ask Cora tools, or export a static PNG for a normal Canva slide.',
    ],
  },
});

export const EXPORT_TARGET_IDS: readonly ExportTargetId[] = Object.freeze([
  'standalone-html',
  'portable-component',
  'canva-html-import',
]);

export const COMPONENT_MIN_SIZES: Readonly<Record<string, ComponentMinSizeSpec>> = Object.freeze({
  'quiz-poll': {
    minWidth: 280,
    minHeight: 240,
    hardMinWidth: 200,
    hardMinHeight: 160,
    hint: 'Choices stack vertically when narrow; very small heights may require scrolling.',
  },
  'slider-calc': {
    minWidth: 260,
    minHeight: 180,
    hardMinWidth: 180,
    hardMinHeight: 120,
    hint: 'Controls may become tight below 260×180px.',
  },
  'diff-slider': {
    minWidth: 260,
    minHeight: 180,
    hardMinWidth: 180,
    hardMinHeight: 120,
    hint: 'Snap buttons wrap when narrow; increase height for long comparison text.',
  },
  'hotspot-reveal': {
    minWidth: 280,
    minHeight: 200,
    hardMinWidth: 180,
    hardMinHeight: 140,
    hint: 'Hotspot pins stay interactive, though labels may feel tight below 280×200px.',
  },
  'flip-card': {
    minWidth: 240,
    minHeight: 180,
    hardMinWidth: 160,
    hardMinHeight: 120,
    hint: 'Some text may scroll on the back face at compact heights.',
  },
  'drag-match': {
    minWidth: 300,
    minHeight: 260,
    hardMinWidth: 220,
    hardMinHeight: 160,
    hint: 'Pair columns stack vertically below 420px wide.',
  },
  'timeline-stepper': {
    minWidth: 280,
    minHeight: 200,
    hardMinWidth: 200,
    hardMinHeight: 140,
    hint: 'Step buttons wrap cleanly when narrow.',
  },
  'media-block': {
    minWidth: 200,
    minHeight: 140,
    hardMinWidth: 120,
    hardMinHeight: 80,
    hint: 'Images preserve aspect ratio inside bounds.',
  },
  'tabbed-view': {
    minWidth: 260,
    minHeight: 180,
    hardMinWidth: 180,
    hardMinHeight: 120,
    hint: 'Tabs wrap or scroll horizontally when narrow.',
  },
  'index-grid': {
    minWidth: 280,
    minHeight: 200,
    hardMinWidth: 180,
    hardMinHeight: 140,
    hint: 'Cards collapse into fewer columns automatically.',
  },
  'chart-block': {
    minWidth: 280,
    minHeight: 200,
    hardMinWidth: 180,
    hardMinHeight: 140,
    hint: 'Chart labels may be difficult to read below 280×200px.',
  },
  'data-graph': {
    minWidth: 300,
    minHeight: 220,
    hardMinWidth: 200,
    hardMinHeight: 150,
    hint: 'Axis ticks simplify on smaller plots.',
  },
  'graph-plot': {
    minWidth: 300,
    minHeight: 220,
    hardMinWidth: 200,
    hardMinHeight: 150,
    hint: 'Parameter sliders wrap cleanly below 460px wide.',
  },
  'network-graph': {
    minWidth: 300,
    minHeight: 220,
    hardMinWidth: 200,
    hardMinHeight: 150,
    hint: 'Node labels may crowd on very small canvases.',
  },
  'table-block': {
    minWidth: 280,
    minHeight: 200,
    hardMinWidth: 180,
    hardMinHeight: 140,
    hint: 'Wide tables scroll horizontally inside the component frame.',
  },
  'code-walk': {
    minWidth: 320,
    minHeight: 220,
    hardMinWidth: 220,
    hardMinHeight: 160,
    hint: 'Explanation panel stacks below the code pane when narrow.',
  },
});

const DEFAULT_STATIC_MIN: ComponentMinSizeSpec = Object.freeze({
  minWidth: 80,
  minHeight: 36,
  hardMinWidth: 24,
  hardMinHeight: 24,
  hint: 'Some text may become clipped at very small sizes.',
});

const CHART_TYPES = new Set(['chart-block', 'data-graph', 'graph-plot', 'network-graph']);

export function getExportTargetProfile(target?: unknown): ExportTargetProfile {
  const id = typeof target === 'string' && Object.prototype.hasOwnProperty.call(EXPORT_TARGETS, target)
    ? (target as ExportTargetId)
    : 'standalone-html';
  return EXPORT_TARGETS[id];
}

export function normalizeExportTargetOptions(raw?: Partial<ExportTargetOptions> | null): ExportTargetOptions {
  const profile = getExportTargetProfile(raw?.target);
  const outerBackground: ExportOuterBackground =
    raw?.outerBackground === 'theme' || raw?.outerBackground === 'transparent'
      ? raw.outerBackground
      : profile.defaultOuterBackground;
  const includeReset = typeof raw?.includeReset === 'boolean' ? raw.includeReset : profile.defaultIncludeReset;
  return {
    target: profile.id,
    outerBackground,
    includeReset,
  };
}

export function applyTargetFilenameSuffix(baseFilename: string, target: ExportTargetId): string {
  const clean = String(baseFilename || 'component.html')
    .toLowerCase()
    .replace(/\.html$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'component';
  const profile = getExportTargetProfile(target);
  // Avoid duplicating suffix if caller already passed it.
  const suffix = profile.filenameSuffix;
  const stem = suffix && !clean.endsWith(suffix)
    ? `${clean.slice(0, Math.max(1, 64 - suffix.length)).replace(/-+$/g, '')}${suffix}`
    : clean.slice(0, 64).replace(/-+$/g, '');
  return `${stem || 'component'}.html`;
}

export function getComponentMinSize(type: string, isDeclarative = false, authoredW = 400, authoredH = 240): ComponentMinSizeSpec {
  const key = String(type || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(COMPONENT_MIN_SIZES, key)) {
    return COMPONENT_MIN_SIZES[key];
  }
  if (isDeclarative) {
    return {
      minWidth: Math.max(180, Math.round(Math.min(authoredW, authoredW * 0.55))),
      minHeight: Math.max(120, Math.round(Math.min(authoredH, authoredH * 0.55))),
      hardMinWidth: 120,
      hardMinHeight: 80,
      hint: 'Declarative components adapt typography and padding down to compact bounds.',
    };
  }
  return DEFAULT_STATIC_MIN;
}

/**
 * Computes intrinsic component bounding dimensions directly from the element
 * (never presentation stage size like 1280×720 or 1920×1080).
 * Properly accounts for element rotation using axis-aligned bounding box math.
 */
export function computeIntrinsicDimensions(
  element: { type?: unknown; w?: unknown; h?: unknown; rot?: unknown },
  opts: { declarativeWidth?: number; declarativeHeight?: number; isDeclarative?: boolean } = {},
): IntrinsicDimensions {
  const type = String(element.type || 'component').trim().toLowerCase();
  const isDecl = Boolean(opts.isDeclarative);
  const rawW = Number(element.w);
  const rawH = Number(element.h);
  const fallbackW = Number.isFinite(opts.declarativeWidth) && Number(opts.declarativeWidth) > 0 ? Number(opts.declarativeWidth) : 480;
  const fallbackH = Number.isFinite(opts.declarativeHeight) && Number(opts.declarativeHeight) > 0 ? Number(opts.declarativeHeight) : 280;

  const baseW = Number.isFinite(rawW) && rawW >= 16 ? Math.min(8000, Math.round(rawW)) : Math.round(fallbackW);
  const baseH = Number.isFinite(rawH) && rawH >= 16 ? Math.min(8000, Math.round(rawH)) : Math.round(fallbackH);
  const rotDeg = Number.isFinite(Number(element.rot)) ? Number(element.rot) : 0;
  const rad = (rotDeg * Math.PI) / 180;
  const bbW = Math.max(16, Math.round(Math.abs(baseW * Math.cos(rad)) + Math.abs(baseH * Math.sin(rad))));
  const bbH = Math.max(16, Math.round(Math.abs(baseW * Math.sin(rad)) + Math.abs(baseH * Math.cos(rad))));
  const spec = getComponentMinSize(type, isDecl, baseW, baseH);

  return {
    rawWidth: baseW,
    rawHeight: baseH,
    width: bbW,
    height: bbH,
    rotation: rotDeg,
    minWidth: spec.minWidth,
    minHeight: spec.minHeight,
    hardMinWidth: spec.hardMinWidth,
    hardMinHeight: spec.hardMinHeight,
    aspectRatio: bbH > 0 ? Number((bbW / bbH).toFixed(4)) : 1,
  };
}

/**
 * Produces human-readable responsive layout warnings for any preview/export size.
 * Warnings never silently override the user's chosen dimensions.
 */
export function evaluateDimensionWarnings(
  type: string,
  width: number,
  height: number,
  opts: { isDeclarative?: boolean; authoredWidth?: number; authoredHeight?: number } = {},
): DimensionWarning[] {
  const warnings: DimensionWarning[] = [];
  const key = String(type || '').trim().toLowerCase();
  const w = Number.isFinite(width) ? width : 0;
  const h = Number.isFinite(height) ? height : 0;
  const spec = getComponentMinSize(key, opts.isDeclarative, opts.authoredWidth, opts.authoredHeight);

  if (w < spec.hardMinWidth || h < spec.hardMinHeight) {
    warnings.push({
      code: 'below-hard-min',
      severity: 'warning',
      message: `Below practical minimum (${spec.hardMinWidth}×${spec.hardMinHeight}px). Controls may become too small or unusable.`,
    });
    return warnings;
  }

  if (w < spec.minWidth) {
    warnings.push({
      code: CHART_TYPES.has(key) ? 'tight-chart' : 'below-min-width',
      severity: 'warning',
      message: CHART_TYPES.has(key)
        ? `Width ${Math.round(w)}px is below recommended ${spec.minWidth}px. Chart labels may be difficult to read.`
        : `Width ${Math.round(w)}px is below recommended ${spec.minWidth}px. Some text may become clipped or wrap tightly.`,
    });
  }

  if (h < spec.minHeight) {
    warnings.push({
      code: 'below-min-height',
      severity: 'warning',
      message: `Height ${Math.round(h)}px is below recommended ${spec.minHeight}px. Consider increasing the component height.`,
    });
  }

  return warnings;
}

export interface PreviewPreset {
  id: 'original' | 'compact' | 'medium' | 'wide';
  label: string;
  width: number;
  height: number;
}

export function buildPreviewPresets(intrinsic: IntrinsicDimensions): PreviewPreset[] {
  const origW = Math.max(120, intrinsic.width);
  const origH = Math.max(80, intrinsic.height);
  const ratio = origH > 0 ? origW / origH : 1.5;

  const compactW = Math.max(Math.min(origW, 320), Math.min(origW, Math.round(origW * 0.6)));
  const compactH = Math.max(120, Math.round(compactW / ratio));

  const mediumW = Math.min(960, Math.max(240, origW < 480 ? origW : 480));
  const mediumH = Math.max(120, Math.round(mediumW / ratio));

  const wideW = Math.min(960, Math.max(origW, 720));
  const wideH = Math.max(140, Math.round(wideW / ratio));

  return [
    { id: 'original', label: 'Original', width: origW, height: origH },
    { id: 'compact', label: 'Compact', width: compactW, height: compactH },
    { id: 'medium', label: 'Medium', width: mediumW, height: mediumH },
    { id: 'wide', label: 'Wide', width: wideW, height: wideH },
  ];
}
