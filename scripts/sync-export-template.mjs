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
  sanitizeRichHtml,
  safeImgSrc,
  toEmbedUrl,
  embedSandbox,
  hexToRgba,
} from './src/studio/sanitize.ts';
import { edgePointForBox, computeConnectorPts, syncArrowBoxFromPts } from './src/studio/geometry.ts';
import { normalizeCustomPattern, buildCustomPatternCss } from './src/studio/patterns.ts';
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
import { createLifecycle } from './src/studio/lifecycle.ts';
import { mountStudioRuntime } from './src/studio/runtime.js';

const PRISTINE = document.documentElement.cloneNode(true);

async function buildStandaloneHtml(opts) {
  const root = PRISTINE.cloneNode(true);
  root.querySelectorAll('#kinetic-seed-deck, #kinetic-embedded-deck').forEach(n => n.remove());
  const slug =
    (opts.deckTitle || 'kinetic-deck')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kinetic-deck';

  const appendCustomBundles = (body) => {
    if (!body) return;
    (opts.customComponentSources || []).forEach((source, i) => {
      const s = document.createElement('script');
      s.setAttribute('data-custom-component-bundle', String(i));
      s.textContent = source;
      body.appendChild(s);
    });
  };

  const docBody = root.querySelector('body');
  if (opts.mode === 'edit') {
    root.removeAttribute('style');
    const seed = document.createElement('script');
    seed.id = 'kinetic-seed-deck';
    seed.type = 'application/json';
    seed.dataset.key = 'export-' + Date.now();
    seed.textContent = JSON.stringify(opts.payload).replace(/</g, '\\\\u003c');
    const engine = root.querySelector('#studio-engine-script');
    if (engine && engine.parentNode) engine.parentNode.insertBefore(seed, engine);
    else if (docBody) docBody.appendChild(seed);
    appendCustomBundles(docBody);
    return {
      filename: slug + '-editable.html',
      html: '<!DOCTYPE html>\\n' + root.outerHTML,
    };
  }

  root.removeAttribute('style');
  const titleEl = root.querySelector('head title');
  if (titleEl) titleEl.textContent = (opts.deckTitle || 'Interactive Presentation') + ' — Kinetic Player';
  root.querySelectorAll('#vendor-html-to-image').forEach(n => n.remove());

  const head = root.querySelector('head');
  if (head && !head.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
    const csp = document.createElement('meta');
    csp.setAttribute('http-equiv', 'Content-Security-Policy');
    csp.setAttribute(
      'content',
      "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob: https: http:; media-src data: blob: https: http:; frame-src https: http:; base-uri 'none'; form-action 'none'; object-src 'none';",
    );
    const charset = head.querySelector('meta[charset]');
    if (charset) charset.after(csp);
    else head.prepend(csp);
  }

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
    ...opts.payload,
    currentSlideId: (opts.payload.slides && opts.payload.slides[0]?.id) || opts.payload.currentSlideId,
  };
  if (opts.mode === 'present' && Array.isArray(finalPayload.slides)) {
    finalPayload.slides = finalPayload.slides.map(sl => ({ ...sl, script: '' }));
  }

  const embedded = document.createElement('script');
  embedded.id = 'kinetic-embedded-deck';
  embedded.type = 'application/json';
  if (opts.mode === 'present') embedded.dataset.presentOnly = '1';
  embedded.textContent = JSON.stringify(finalPayload).replace(/</g, '\\\\u003c');

  const engine = root.querySelector('#studio-engine-script');
  if (engine && engine.parentNode) engine.parentNode.insertBefore(embedded, engine);
  else if (docBody) docBody.appendChild(embedded);

  appendCustomBundles(docBody);

  return {
    filename: slug + '-' + (opts.mode === 'present' ? 'present' : 'playable') + '.html',
    html: '<!DOCTYPE html>\\n' + root.outerHTML,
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
    sanitizeRichHtml,
    safeImgSrc,
    toEmbedUrl,
    embedSandbox,
    hexToRgba,
    edgePointForBox,
    computeConnectorPts,
    syncArrowBoxFromPts,
    normalizeCustomPattern,
    buildCustomPatternCss,
    graphNiceStep,
    graphFmt,
    mulberry32,
    highlightCodeLine,
    buildStandaloneHtml,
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
  });
  window.addEventListener('pagehide', () => {
    try { dispose(); } finally { lifecycle.dispose(); }
  }, { once: true });
}
`;

async function syncExportTemplate() {
  if (!fs.existsSync(TEMPLATE_PATH)) {
    throw new Error(`Export template not found at ${TEMPLATE_PATH}`);
  }
  const templateHtml = fs.readFileSync(TEMPLATE_PATH, 'utf8');
  const scriptIdx = templateHtml.indexOf(SCRIPT_OPEN);
  if (scriptIdx === -1) {
    throw new Error(`Could not find ${SCRIPT_OPEN} marker in export template`);
  }

  let headAndBody = templateHtml.slice(0, scriptIdx);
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
    minify: false,
    define: {
      'import.meta.env.BASE_URL': '"./"',
    },
    logLevel: 'silent',
  });

  if (!result.outputFiles || !result.outputFiles.length) {
    throw new Error('esbuild produced no output for standalone engine bundle');
  }

  const bundledJs = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const nextHtml = `${headAndBody}${SCRIPT_OPEN}\n${bundledJs}\n  </script>\n</body>\n</html>\n`;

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
  ];
  const missing = requiredTokens.filter(tok => !nextHtml.includes(tok));
  if (missing.length) {
    throw new Error(`Export template parity check failed; missing tokens: ${missing.join(', ')}`);
  }

  console.log(
    `Synced ${path.relative(ROOT, TEMPLATE_PATH)} (${(nextHtml.length / 1024).toFixed(1)} KB, ${requiredTokens.length}/${requiredTokens.length} parity checks passed).`,
  );
}

syncExportTemplate().catch(err => {
  console.error(err);
  process.exit(1);
});
