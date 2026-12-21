/**
 * TypeScript bridge that mounts Kinetic Deck Studio's DOM markup and runtime engine
 * using our pure, unit-tested studio utility modules as the single source of truth.
 */
import { STUDIO_MARKUP } from './markup.ts';
import {
  evalSafeFormula,
  compileGraphExpr,
  netParseEdges,
  netShortestPath,
  graphNiceStep,
  graphFmt,
  mulberry32,
  highlightCodeLine,
} from './math.ts';
import {
  sanitizeSafeHref,
  sanitizeSafeColor,
  sanitizeSafeFontSize,
  sanitizeSafeCssFilter,
  sanitizeSafeObjectPos,
  sanitizeRichHtml,
  safeImgSrc,
  classifyEmbedUrl,
  toEmbedUrl,
  embedSandbox,
  hexToRgba,
} from './sanitize.ts';
import {
  DECLARATIVE_SCHEMA_VERSION,
  DECLARATIVE_LIBRARY_FORMAT,
  DECLARATIVE_LIBRARY_VERSION,
  LEGACY_LIBRARY_FORMAT,
  validateDeclarativeVisualModel,
  validateDeclarativeRecord,
  validateComponentLibraryImport,
  quarantineLegacyRecord,
  tryRecoverLegacyVisualModel,
  buildDeclarativeFields,
  evaluateDeclarativeAction,
  computeCompactComponentInsertionSize,
} from './declarativeComponents.ts';
import { edgePointForBox, computeConnectorPts, syncArrowBoxFromPts } from './geometry.ts';
import {
  CUSTOM_PATTERN_KINDS,
  PATTERN_LABELS,
  LAYOUT_GRID_KINDS,
  normalizeCustomPattern,
  legacyPatternToCustomConfig,
  buildCustomPatternCss,
  normalizeLayoutGrid,
  buildLayoutGridCss,
} from './patterns.ts';
import * as themeStudioHelpers from './themeStudio.ts';
// Only the network editor uses async chunks. Standalone builds inject static implementations.
import {
  STARTER_DIAGRAM_SVG,
  STARTER_MEDIA_SVG,
  isTrustedStarterSvg,
  safeImgSrcOrStarter,
} from './starterAssets.ts';
import {
  THEME_ROLE_CSS,
  STARTER_TEMPLATES,
  slugifyComponentType,
  interpolateTemplate,
  normalizeActionItem,
  normalizeActions,
  resolveThemeRoleCss,
  resolveThemeRoleHex,
  computeSnapGuides,
  computeSelectionBounds,
  scalePartsProportionally,
  expandSelectionWithGroups,
  computeMarqueeHits,
  clonePartsWithRemap,
  convertSlideElementsToVisualModel,
} from './visualBuilder.ts';
import {
  SEMANTIC_TOKEN_KEYS,
  LIME_GROVE_THEME,
  SWISS_BRUTALIST_THEME,
  BUILTIN_THEME_PRESETS,
  resolveThemeConfig,
  computeSemanticVizPalette,
  themeToCssVars,
  resolveSemanticColorHex,
  mapElementColorWithRole,
  inferSemanticRoleFromTheme,
  serializeCustomThemeEntry,
  RESERVED_BUILTIN_THEME_IDS,
  generateUniqueThemeId,
  normalizeSavedThemeEntries,
  deleteSavedThemeEntry,
  upsertSavedThemeById,
  validateCustomThemeRecord,
  parseAndValidateCustomThemesRaw,
  applyGuardedThemeMutation,
  pickAccessibleForeground,
  contrastRatio,
  mixHex,
} from './theme.ts';
import { mountStudioRuntime } from './runtime.js';
import { createLifecycle } from './lifecycle.ts';

declare global {
  interface Window {
    __kdsStudioMounted?: boolean;
  }
}

export function mountStudio(root: HTMLElement): () => void {
  if (window.__kdsStudioMounted || root.dataset.kdsMounted === 'true') {
    return () => {};
  }
  window.__kdsStudioMounted = true;
  root.dataset.kdsMounted = 'true';

  const doc = new DOMParser().parseFromString(`<!DOCTYPE html><body>${STUDIO_MARKUP}</body>`, 'text/html');
  const nodes = Array.from(doc.body.childNodes).map(node => document.importNode(node, true));
  root.replaceChildren(...nodes);

  // Ensure #print-root is a direct child of document.body so @media print rules keep it visible.
  const printRoot = root.querySelector('#print-root');
  if (printRoot) {
    document.querySelectorAll('body > #print-root').forEach(el => el.remove());
    document.body.appendChild(printRoot);
  }

  const lifecycle = createLifecycle();
  const disposeRuntime: () => void = mountStudioRuntime({
    lifecycle,
    evalSafeFormula,
    compileGraphExpr,
    netParseEdges,
    netShortestPath,
    sanitizeSafeHref,
    sanitizeSafeColor,
    sanitizeSafeFontSize,
    sanitizeSafeCssFilter,
    sanitizeSafeObjectPos,
    sanitizeRichHtml,
    safeImgSrc,
    classifyEmbedUrl,
    toEmbedUrl,
    embedSandbox,
    hexToRgba,
    edgePointForBox,
    computeConnectorPts,
    syncArrowBoxFromPts,
    normalizeCustomPattern,
    buildCustomPatternCss,
    patternHelpers: {
      CUSTOM_PATTERN_KINDS,
      PATTERN_LABELS,
      LAYOUT_GRID_KINDS,
      normalizeCustomPattern,
      legacyPatternToCustomConfig,
      buildCustomPatternCss,
      normalizeLayoutGrid,
      buildLayoutGridCss,
    },
    themeStudioHelpers,
    loadTheme: () => import('./themeStudioUI.js'),
    loadBuilder: () => import('./mountBuilder.js'),
    loadExports: () => import('./exportTools.ts'),
    loadDialog: () => import('./createExportDialog.js'),
    loadImage: () => import('./vendor/htmlToImage.js').then(m => m.default),
    graphNiceStep,
    graphFmt,
    mulberry32,
    highlightCodeLine,
    starterAssets: {
      STARTER_DIAGRAM_SVG,
      STARTER_MEDIA_SVG,
      isTrustedStarterSvg,
      safeImgSrcOrStarter,
    },
    declarativeHelpers: {
      DECLARATIVE_SCHEMA_VERSION,
      DECLARATIVE_LIBRARY_FORMAT,
      DECLARATIVE_LIBRARY_VERSION,
      LEGACY_LIBRARY_FORMAT,
      validateDeclarativeVisualModel,
      validateDeclarativeRecord,
      validateComponentLibraryImport,
      quarantineLegacyRecord,
      tryRecoverLegacyVisualModel,
      buildDeclarativeFields,
      evaluateDeclarativeAction,
      computeCompactComponentInsertionSize,
    },
    visualBuilderHelpers: {
      THEME_ROLE_CSS,
      STARTER_TEMPLATES,
      slugifyComponentType,
      interpolateTemplate,
      normalizeActionItem,
      normalizeActions,
      resolveThemeRoleCss,
      resolveThemeRoleHex,
      computeSnapGuides,
      computeSelectionBounds,
      scalePartsProportionally,
      expandSelectionWithGroups,
      computeMarqueeHits,
      clonePartsWithRemap,
      convertSlideElementsToVisualModel,
    },
    themeHelpers: {
      SEMANTIC_TOKEN_KEYS,
      LIME_GROVE_THEME,
      SWISS_BRUTALIST_THEME,
      BUILTIN_THEME_PRESETS,
      resolveThemeConfig,
      computeSemanticVizPalette,
      themeToCssVars,
      resolveSemanticColorHex,
      mapElementColorWithRole,
      inferSemanticRoleFromTheme,
      serializeCustomThemeEntry,
      RESERVED_BUILTIN_THEME_IDS,
      generateUniqueThemeId,
      normalizeSavedThemeEntries,
      deleteSavedThemeEntry,
      upsertSavedThemeById,
      validateCustomThemeRecord,
      parseAndValidateCustomThemesRaw,
      applyGuardedThemeMutation,
      pickAccessibleForeground,
      contrastRatio,
      mixHex,
    },
  });

  return () => {
    try {
      disposeRuntime();
    } finally {
      lifecycle.dispose();
      window.__kdsStudioMounted = false;
      delete root.dataset.kdsMounted;
    }
  };
}
