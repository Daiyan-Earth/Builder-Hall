import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const TEMPLATE_PATH = path.join(ROOT, 'public/assets/aistudio/presentation-v59_9d3051d9.html');
const INDEX_CSS_PATH = path.join(ROOT, 'src/index.css');

const SCRIPT_OPEN = '<script id="studio-engine-script">';
const SYNCED_CSS_TAG_RE = /<style id="kds-synced-studio-css">[\s\S]*?<\/style>\s*/i;
const VENDOR_SCRIPT_TAG_RE = /<script[^>]*id="vendor-html-to-image"[^>]*>[\s\S]*?<\/script>\s*/gi;
const CSP_META_RE = /<meta[^>]*http-equiv=["']Content-Security-Policy["'][^>]*>\s*/gi;
const EXPORT_FRAME_SRC = 'https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com';

const STANDALONE_ENTRY = `
import {
  evalSafeFormula,
  compileGraphExpr,
  netParseEdges,
  netShortestPath,
  graphNiceStep,
  graphFmt,
  mulberry32,
  highlightCodeLine,
} from './src/studio/math.ts';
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
} from './src/studio/sanitize.ts';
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
} from './src/studio/declarativeComponents.ts';
import { edgePointForBox, computeConnectorPts, syncArrowBoxFromPts } from './src/studio/geometry.ts';
import {
  CUSTOM_PATTERN_KINDS,
  PATTERN_LABELS,
  LAYOUT_GRID_KINDS,
  normalizeCustomPattern,
  legacyPatternToCustomConfig,
  buildCustomPatternCss,
  normalizeLayoutGrid,
  buildLayoutGridCss,
} from './src/studio/patterns.ts';
import * as themeStudioHelpers from './src/studio/themeStudio.ts';
import { mountThemeStudioUI } from './src/studio/themeStudioUI.js';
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
} from './src/studio/visualBuilder.ts';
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
} from './src/studio/theme.ts';
import {
  STARTER_DIAGRAM_SVG,
  STARTER_MEDIA_SVG,
  isTrustedStarterSvg,
  safeImgSrcOrStarter,
} from './src/studio/starterAssets.ts';
import * as componentExportHelpers from './src/studio/componentExport.ts';
import * as exportTargetsHelpers from './src/studio/exportTargets.ts';
import * as exportOptimizerHelpers from './src/studio/exportOptimizer.ts';
import htmlToImage from './src/studio/vendor/htmlToImage.js';
import { createLifecycle } from './src/studio/lifecycle.ts';
import { mountBuilder } from './src/studio/mountBuilder.js';
import { createExportDialog } from './src/studio/createExportDialog.js';
import { mountStudioRuntime } from './src/studio/runtime.js';

const PRISTINE = document.documentElement.cloneNode(true);
const EXPORT_FRAME_SRC = '${EXPORT_FRAME_SRC}';

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

async function sha256Base64(content) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('Web Crypto SHA-256 is required to export a hash-locked standalone presentation.');
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(content));
  return bytesToBase64(new Uint8Array(digest));
}

function isExecutableScript(el) {
  if (el.tagName.toLowerCase() !== 'script') return false;
  if (el.hasAttribute('src')) return false;
  const type = (el.getAttribute('type') || '').trim().toLowerCase();
  if (!type) return true;
  return /^(?:text|application)\\/(?:x-)?javascript$/i.test(type) || type === 'module';
}

async function applyHashLockedCsp(root) {
  root.querySelectorAll('meta[http-equiv="Content-Security-Policy"]').forEach(n => n.remove());
  const scripts = Array.from(root.querySelectorAll('script')).filter(isExecutableScript);
  const hashes = [];
  for (const script of scripts) {
    const h = await sha256Base64(script.textContent || '');
    if (!hashes.includes(h)) hashes.push(h);
  }
  const scriptSrc = hashes.length ? hashes.map(h => "'sha256-" + h + "'").join(' ') : "'none'";
  const csp = document.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute(
    'content',
    "default-src 'none'; script-src " + scriptSrc + "; style-src 'unsafe-inline'; font-src data:; img-src data: blob: https: http:; media-src data: blob: https: http:; frame-src " + EXPORT_FRAME_SRC + "; base-uri 'none'; form-action 'none'; object-src 'none';",
  );
  const head = root.querySelector('head');
  if (head) {
    const charset = head.querySelector('meta[charset]');
    if (charset) charset.after(csp);
    else head.prepend(csp);
  }
}

function sanitizeExportDeclarative(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw.slice(0, 100)) {
    const res = validateDeclarativeRecord(item);
    if (res.ok && !seen.has(res.value.type)) {
      seen.add(res.value.type);
      out.push(res.value);
    }
  }
  return out;
}

async function buildStandaloneHtml(opts) {
  const root = PRISTINE.cloneNode(true);
  root.querySelectorAll('#kinetic-seed-deck, #kinetic-embedded-deck').forEach(n => n.remove());
  const slug =
    (opts.deckTitle || 'kinetic-deck')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kinetic-deck';

  const safePayload = {
    ...opts.payload,
    declarativeComponents: sanitizeExportDeclarative(opts.payload?.declarativeComponents),
  };

  const docBody = root.querySelector('body');
  if (opts.mode === 'edit') {
    root.removeAttribute('style');
    const seed = document.createElement('script');
    seed.id = 'kinetic-seed-deck';
    seed.type = 'application/json';
    seed.dataset.key = 'export-' + Date.now();
    seed.textContent = JSON.stringify(safePayload).replace(/</g, '\\\\u003c');
    const engine = root.querySelector('#studio-engine-script');
    if (engine && engine.parentNode) engine.parentNode.insertBefore(seed, engine);
    else if (docBody) docBody.appendChild(seed);
    await applyHashLockedCsp(root);
    return {
      filename: slug + '-editable.html',
      html: '<!DOCTYPE html>\\n' + root.outerHTML,
    };
  }

  root.removeAttribute('style');
  const titleEl = root.querySelector('head title');
  if (titleEl) titleEl.textContent = (opts.deckTitle || 'Interactive Presentation') + ' — Kinetic Player';

  if (docBody) {
    docBody.className = 'present-mode player-only flex flex-col';
    docBody.removeAttribute('style');
    const fitWrap = docBody.querySelector('#ctx-el-controls');
    if (fitWrap) docBody.querySelectorAll('#ctx-more-panel > *').forEach(n => fitWrap.appendChild(n));
    docBody.querySelectorAll('#ctx-more-btn, #ctx-more-panel').forEach(n => n.remove());
    docBody.querySelector('#ctx-toolbar')?.removeAttribute('data-fit');
    docBody.querySelector('#fullview-hud')?.classList.remove('awake', 'live');
    [
      '#artboard-elements', '#snap-guides-layer', '#blocks-catalog', '#charts-catalog',
      '#data-graphs-catalog', '#fn-graphs-catalog', '#net-graphs-catalog', '#shapes-2d-grid',
      '#shapes-3d-grid', '#shapes-lines-grid', '#fc-nodes-grid', '#fc-templates-list',
      '#theme-presets-list', '#custom-themes-list', '#saved-custom-pats', '#vars-inspector-list',
      '#filmstrip-list', '#layers-list', '#block-insp-body', '#print-root',
    ].forEach(sel => {
      const n = docBody.querySelector(sel);
      if (n) n.innerHTML = '';
    });
    docBody.querySelectorAll('#kds-theme-studio-modal, .kds-ts-grid-layer').forEach(n => n.remove());
    ['#artboard', '#artboard-scale-box', '#progress-bar', '#mode-dot'].forEach(sel => {
      const n = docBody.querySelector(sel);
      if (n) n.removeAttribute('style');
    });
    ['#selection-overlay', '#confirm-modal', '#file-dropdown', '#timer-popover', '#right-inspector'].forEach(sel => {
      const n = docBody.querySelector(sel);
      if (n) n.classList.add('hidden');
    });
    docBody.querySelector('#speaker-drawer')?.classList.add('closed');
    docBody.querySelector('#studio-toast')?.classList.add('toast-hidden');
    ['#laser-canvas', '#laser-hud', '#whiteboard', '#blackout'].forEach(sel => {
      docBody.querySelector(sel)?.classList.remove('on');
    });
    const titleInputClone = docBody.querySelector('#deck-title-input');
    if (titleInputClone) {
      titleInputClone.setAttribute('value', opts.deckTitle || 'Interactive Presentation');
      titleInputClone.setAttribute('readonly', 'true');
    }
    const spkTa = docBody.querySelector('#speaker-textarea');
    if (spkTa) {
      spkTa.textContent = '';
      spkTa.setAttribute('readonly', 'true');
    }
  }

  const finalPayload = {
    ...safePayload,
    currentSlideId: (safePayload.slides && safePayload.slides[0]?.id) || safePayload.currentSlideId,
  };
  delete finalPayload.mediaLibrary;
  if (opts.onlySlideId) {
    const slide = finalPayload.slides.find(s => s.id === opts.onlySlideId);
    if (!slide) throw new Error('Slide not found');
    finalPayload.slides = [slide];
    finalPayload.currentSlideId = slide.id;
  }
  if (finalPayload.theme && typeof finalPayload.theme === 'object') {
    const exportedTheme = { ...finalPayload.theme };
    delete exportedTheme.layoutGrid;
    finalPayload.theme = exportedTheme;
  }
  if (opts.mode === 'present' && Array.isArray(finalPayload.slides)) {
    finalPayload.slides = finalPayload.slides.map(sl => ({ ...sl, script: '' }));
  }

  const embedded = document.createElement('script');
  embedded.id = 'kinetic-embedded-deck';
  embedded.type = 'application/json';
  if (opts.onlySlideId) embedded.dataset.singleSlide = '1';
  if (opts.mode === 'present') embedded.dataset.presentOnly = '1';
  embedded.textContent = JSON.stringify(finalPayload).replace(/</g, '\\\\u003c');

  const engine = root.querySelector('#studio-engine-script');
  if (engine && engine.parentNode) engine.parentNode.insertBefore(embedded, engine);
  else if (docBody) docBody.appendChild(embedded);

  await applyHashLockedCsp(root);

  return {
    filename: slug + '-' + (opts.mode === 'present' ? 'present' : 'playable') + '.html',
    html: '<!DOCTYPE html>\\n' + root.outerHTML,
  };
}

const SIZE_CONTAIN_TYPES = new Set([
  'diff-slider',
  'hotspot-reveal',
  'chart-block',
  'data-graph',
  'graph-plot',
  'network-graph',
  'media-block',
]);

async function buildStandaloneComponentHtml(opts) {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const checkedPayload = componentExportHelpers.validateStandaloneComponentPayload(opts.payload);
  if (!checkedPayload.ok) {
    throw new Error('Export blocked: ' + checkedPayload.error);
  }

  const targetOpts = exportTargetsHelpers.normalizeExportTargetOptions({
    target: opts.target,
    outerBackground: opts.outerBackground,
    includeReset: opts.includeReset,
  });
  const profile = exportTargetsHelpers.getExportTargetProfile(targetOpts.target);

  const elRecord = checkedPayload.value.element || {};
  const declRecord = checkedPayload.value.declarativeComponent || null;
  const declModel = (declRecord && declRecord.visualModel) || null;
  const isDeclarative = Boolean(declRecord && declModel);
  const elType = String(elRecord.type || 'component').trim().toLowerCase();

  const intrinsic = exportTargetsHelpers.computeIntrinsicDimensions(
    { type: elType, w: elRecord.w, h: elRecord.h, rot: elRecord.rot },
    {
      isDeclarative,
      declarativeWidth: Number(declModel && declModel.width) || undefined,
      declarativeHeight: Number(declModel && declModel.height) || undefined,
    },
  );

  const filename = exportTargetsHelpers.applyTargetFilenameSuffix(opts.filename || 'component.html', targetOpts.target);

  const outDoc = document.implementation.createHTMLDocument((opts.title || 'Interactive Component') + ' — Kinetic Component');
  const outRoot = outDoc.documentElement;
  const outHead = outDoc.head;
  const outBody = outDoc.body;
  outRoot.setAttribute('lang', 'en');

  if (!profile.usesViewportShell) {
    outRoot.className = targetOpts.target === 'canva-html-import' ? 'kds-portable-root kds-canva-root' : 'kds-portable-root';
    outRoot.style.setProperty('--kds-comp-w', intrinsic.width + 'px');
    outRoot.style.setProperty('--kds-comp-h', intrinsic.height + 'px');
    outRoot.style.setProperty('--kds-comp-min-w', intrinsic.minWidth + 'px');
    outRoot.style.setProperty('--kds-comp-min-h', intrinsic.minHeight + 'px');
  }

  const charset = outDoc.createElement('meta');
  charset.setAttribute('charset', 'UTF-8');
  outHead.prepend(charset);

  const viewport = outDoc.createElement('meta');
  viewport.setAttribute('name', 'viewport');
  viewport.setAttribute('content', 'width=device-width, initial-scale=1.0');
  charset.after(viewport);

  const rawStyleBlocks = [];
  PRISTINE.querySelectorAll('head style').forEach(styleEl => {
    rawStyleBlocks.push({ id: styleEl.id || undefined, text: styleEl.textContent || '' });
  });
  const optimized = exportOptimizerHelpers.optimizeComponentStyles(
    rawStyleBlocks,
    { element: elRecord, theme: checkedPayload.value.theme || null, declarativeComponent: declRecord },
    opts.optimizeAssets !== false,
  );
  optimized.styles.forEach(styleBlock => {
    const clone = outDoc.createElement('style');
    if (styleBlock.id) clone.id = styleBlock.id;
    clone.textContent = styleBlock.text;
    outHead.appendChild(clone);
  });

  const bodyClasses = ['kds-component-only'];
  if (!profile.usesViewportShell) {
    bodyClasses.push(targetOpts.target === 'canva-html-import' ? 'kds-target-canva' : 'kds-target-portable');
  }
  if (targetOpts.outerBackground === 'transparent') bodyClasses.push('kds-bg-transparent');
  outBody.className = bodyClasses.join(' ');
  outBody.setAttribute('data-kds-target', targetOpts.target);
  outBody.setAttribute('data-kds-bg', targetOpts.outerBackground);
  outBody.setAttribute('data-kds-w', String(intrinsic.width));
  outBody.setAttribute('data-kds-h', String(intrinsic.height));
  outBody.setAttribute('data-intrinsic-width', String(intrinsic.width));
  outBody.setAttribute('data-intrinsic-height', String(intrinsic.height));

  const host = outDoc.createElement('main');
  host.id = 'kds-component-host';
  const frame = outDoc.createElement('div');
  frame.id = 'kds-component-frame';
  if (isDeclarative || SIZE_CONTAIN_TYPES.has(elType)) {
    frame.setAttribute('data-kds-size-contain', '1');
  }
  host.appendChild(frame);

  if (targetOpts.includeReset) {
    const resetBtn = outDoc.createElement('button');
    resetBtn.id = 'kds-component-reset';
    resetBtn.type = 'button';
    resetBtn.setAttribute('aria-label', 'Reset component to initial state');
    resetBtn.setAttribute('title', 'Reset component');
    resetBtn.innerHTML =
      '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Reset</span>';
    if (profile.usesViewportShell) host.appendChild(resetBtn);
    else frame.appendChild(resetBtn);
  }
  outBody.appendChild(host);

  const payloadJson = JSON.stringify(checkedPayload.value).replace(/</g, '\\\\u003c');
  const embedded = outDoc.createElement('script');
  embedded.id = 'kinetic-embedded-component';
  embedded.type = 'application/json';
  embedded.textContent = payloadJson;
  outBody.appendChild(embedded);

  const srcEngine = PRISTINE.querySelector('#studio-engine-script');
  if (!srcEngine || !srcEngine.textContent) {
    throw new Error('Standalone export template is missing #studio-engine-script.');
  }
  const engineText = srcEngine.textContent;
  const engine = outDoc.createElement('script');
  engine.id = 'studio-engine-script';
  engine.textContent = engineText;
  outBody.appendChild(engine);

  await applyHashLockedCsp(outRoot);

  const html = '<!DOCTYPE html>\\n' + outRoot.outerHTML;
  const totalBytes = componentExportHelpers.utf8ByteLength(html);
  const engineBytes = componentExportHelpers.utf8ByteLength(engineText);
  const payloadBytes = componentExportHelpers.utf8ByteLength(payloadJson);
  const cssBytes = optimized.cssBytesAfter;
  const fontBytes = optimized.fontBytesAfter;
  const overheadBytes = Math.max(0, totalBytes - engineBytes - cssBytes - fontBytes - payloadBytes);
  const generationMs = Math.max(
    0,
    Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startedAt) * 10) / 10,
  );

  return {
    filename,
    html,
    sizeBreakdown: {
      totalBytes,
      engineBytes,
      cssBytes,
      fontBytes,
      payloadBytes,
      assetDecodedBytes: Math.max(0, Number(opts.assetDecodedBytes) || 0),
      overheadBytes,
      generationMs,
      fontBytesBefore: optimized.fontBytesBefore,
      cssBytesBefore: optimized.cssBytesBefore,
      keptFonts: optimized.keptFonts,
      droppedFonts: optimized.droppedFonts,
      droppedRulesCount: optimized.droppedRulesCount,
    },
  };
}

if (!window.__kdsStudioMounted) {
  window.__kdsStudioMounted = true;
  const lifecycle = createLifecycle();
  const dispose = mountStudioRuntime({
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
    mountThemeStudioUI, mountBuilder, createExportDialog,
    graphNiceStep,
    graphFmt,
    mulberry32,
    highlightCodeLine,
    buildStandaloneHtml,
    buildStandaloneComponentHtml,
    componentExportHelpers,
    exportTargetsHelpers,
    exportOptimizerHelpers,
    starterAssets: {
      STARTER_DIAGRAM_SVG,
      STARTER_MEDIA_SVG,
      isTrustedStarterSvg,
      safeImgSrcOrStarter,
    },
    htmlToImage,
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
  window.addEventListener('pagehide', () => {
    try { dispose(); } finally { lifecycle.dispose(); }
  }, { once: true });
}
`;

function buildTemplateCsp(scriptHashBase64) {
  return [
    "default-src 'none'",
    `script-src 'sha256-${scriptHashBase64}'`,
    "style-src 'unsafe-inline'",
    'font-src data:',
    'img-src data: blob: https: http:',
    'media-src data: blob: https: http:',
    `frame-src ${EXPORT_FRAME_SRC}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
  ].join('; ') + ';';
}

async function syncExportTemplate() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(`Export template not found at ${TEMPLATE_PATH}`);
  }
  const templateHtml = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const scriptIdx = templateHtml.indexOf(SCRIPT_OPEN);
  if (scriptIdx === -1) {
    throw new Error(`Could not find ${SCRIPT_OPEN} marker in export template`);
  }

  let headAndBody = templateHtml.slice(0, scriptIdx)
    .replace(VENDOR_SCRIPT_TAG_RE, '')
    .replace(CSP_META_RE, '');

  // Refresh the synced studio CSS delta from src/index.css without stripping offline embedded fonts.
  if (fs.existsSync(INDEX_CSS_PATH)) {
    const rawCss = fs.readFileSync(INDEX_CSS_PATH, 'utf8');
    const studioCss = rawCss
      .replace(/^\s*@import\s+"tailwindcss";\s*/m, '')
      .replace(/<\/style/gi, '<\\/style')
      .trim();
    if (studioCss) {
      const styleBlock = `<style id="kds-synced-studio-css">\n${studioCss}\n</style>\n`;
      if (SYNCED_CSS_TAG_RE.test(headAndBody)) {
        headAndBody = headAndBody.replace(SYNCED_CSS_TAG_RE, styleBlock);
      } else {
        const headClose = headAndBody.indexOf('</head>');
        if (headClose !== -1) {
          headAndBody = headAndBody.slice(0, headClose) + styleBlock + headAndBody.slice(headClose);
        }
      }
    }
  }

  const result = await esbuild.build({
    stdin: {
      contents: STANDALONE_ENTRY,
      resolveDir: ROOT,
      sourcefile: 'standalone-entry.ts',
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minifyWhitespace: true,
    minifySyntax: true,
    minifyIdentifiers: false,
    define: {
      'import.meta.env.BASE_URL': '"./"',
    },
    logLevel: 'silent',
  });

  if (!result.outputFiles || !result.outputFiles.length) {
    throw new Error('esbuild produced no output for standalone engine bundle');
  }

  const bundledJs = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const finalScriptBody = `\n${bundledJs}\n  `;
  const scriptHash = crypto.createHash('sha256').update(finalScriptBody, 'utf8').digest('base64');
  const cspMeta = `<meta http-equiv="Content-Security-Policy" content="${buildTemplateCsp(scriptHash)}">\n`;

  const charsetMatch = headAndBody.match(/<meta\s+charset=["'][^"']+["']\s*\/?>\s*/i);
  if (charsetMatch) {
    const insertAt = charsetMatch.index + charsetMatch[0].length;
    headAndBody = headAndBody.slice(0, insertAt) + cspMeta + headAndBody.slice(insertAt);
  } else {
    const headOpen = headAndBody.match(/<head[^>]*>\s*/i);
    if (headOpen) {
      const insertAt = headOpen.index + headOpen[0].length;
      headAndBody = headAndBody.slice(0, insertAt) + cspMeta + headAndBody.slice(insertAt);
    }
  }

  const nextHtml = `${headAndBody}${SCRIPT_OPEN}${finalScriptBody}</script>\n</body>\n</html>\n`;

  fs.writeFileSync(TEMPLATE_PATH, nextHtml, 'utf8');

  const requiredTokens = [
    'viz-series',
    'addInspVizColor',
    'scalePartsProportionally',
    'computeMarqueeHits',
    'vb-group',
    'vb-zoom-fit',
    'hasNegativeWeights',
    'allow-presentation',
    'validateDeclarativeVisualModel',
    'kinetic-declarative-component-library',
    'LIME_GROVE_THEME',
    '--theme-surface-elevated',
    'renderDecorationsSvg',
    'buildMotionLayerData',
    'validateThemeImportJson',
    'kds-theme-studio-modal',
    'id="btn-open-theme-studio"',
    'builder-hall-theme',
    'kinetic-embedded-component',
    'buildStandaloneComponentHtml',
    'kds-component-reset',
    'kds-target-portable',
    'kds-target-canva',
    'portable-component',
    'canva-html-import',
    'optimizeComponentStyles',
    'validateStandaloneComponentPayload',
    `script-src 'sha256-${scriptHash}'`,
  ];
  const forbiddenChecks = [
    ['executeVisualBundle', /function\s+executeVisualBundle\b/],
    ['new Function(', /\bnew\s+Function\s*\(/],
    ['data-custom-component-bundle injection', /setAttribute\(\s*['"]data-custom-component-bundle/],
    ['custom bundle script tag', /<script[^>]*\bdata-custom-component-bundle\b/i],
    ['vendor-html-to-image script tag', /<script[^>]*\bid=["']vendor-html-to-image["']/i],
    ["script-src 'unsafe-inline'", /script-src[^;]*'unsafe-inline'/i],
    ["script-src 'unsafe-eval'", /script-src[^;]*'unsafe-eval'/i],
    ['sourceForModel(', /function\s+sourceForModel\s*\(/],
    ['__unused_', /function\s+__unused_/],
    ['preview probe request token', /kds-layout-req/],
    ['preview probe report token', /kds-layout-report/],
    ['preview probe script id', /kds-preview-probe/],
  ];
  const missing = requiredTokens.filter(tok => !nextHtml.includes(tok));
  if (missing.length) {
    throw new Error(`Export template parity check failed; missing tokens: ${missing.join(', ')}`);
  }
  const presentForbidden = forbiddenChecks.filter(([, re]) => re.test(nextHtml)).map(([label]) => label);
  if (presentForbidden.length) {
    throw new Error(`Export template security check failed; forbidden patterns present: ${presentForbidden.join(', ')}`);
  }

  console.log(
    `Synced ${path.relative(ROOT, TEMPLATE_PATH)} (${(nextHtml.length / 1024).toFixed(1)} KB, sha256:${scriptHash.slice(0, 12)}..., ${requiredTokens.length}/${requiredTokens.length} parity & ${forbiddenChecks.length}/${forbiddenChecks.length} security checks passed).`,
  );
}

syncExportTemplate().catch(err => {
  console.error(err);
  process.exit(1);
});
