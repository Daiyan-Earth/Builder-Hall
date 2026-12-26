/**
 * Standalone HTML exporter for Kinetic Deck Studio.
 * Fetches the bundled standalone Kinetic HTML template lazily so exported
 * Playable / Editable / Present-only HTML files work completely offline with
 * embedded fonts, CSS, declarative component definitions, and SHA-256
 * hash-locked Content Security Policy (zero 'unsafe-inline', zero 'unsafe-eval').
 */
import { validateDeclarativeRecord, type DeclarativeComponentRecord } from './declarativeComponents.ts';
import { utf8ByteLength, validateStandaloneComponentPayload } from './componentExport.ts';
import {
  getExportTargetProfile,
  normalizeExportTargetOptions,
  applyTargetFilenameSuffix,
  computeIntrinsicDimensions,
  type ExportTargetId,
  type ExportOuterBackground,
} from './exportTargets.ts';
import { optimizeComponentStyles, type StyleBlockInput } from './exportOptimizer.ts';
import { buildPreviewProbeScript } from './exportPreview.ts';

export interface ExportStandaloneOptions {
  mode: 'play' | 'edit' | 'present';
  deckTitle: string;
  payload: Record<string, unknown> & {
    slides?: Array<Record<string, unknown>>;
    currentSlideId?: string;
    declarativeComponents?: unknown[];
  };
  /** Optional slide ID to export strictly that single slide instead of the full deck. */
  onlySlideId?: string;
  /** Deprecated and ignored: raw JS component bundles are never injected into exports. */
  customComponentSources?: string[];
  /** Optional pre-loaded template HTML (used by automated tests outside the browser fetch lifecycle). */
  templateHtml?: string;
}

export const EXPORT_FRAME_SRC = 'https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com';

const TEMPLATE_URL = `${import.meta.env?.BASE_URL || './'}assets/aistudio/presentation-v59_9d3051d9.html?v=${import.meta.env?.VITE_TEMPLATE_VERSION}`;
let cachedTemplate: string | null = null;

async function loadStandaloneTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;
  const res = await fetch(TEMPLATE_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Could not load export template (${res.status})`);
  cachedTemplate = await res.text();
  return cachedTemplate;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export async function sha256Base64(content: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure hashing (Web Crypto SHA-256) is unavailable; refusing to export without a hash-locked CSP.');
  }
  const encoded = new TextEncoder().encode(content);
  const digest = await subtle.digest('SHA-256', encoded);
  return bytesToBase64(new Uint8Array(digest));
}

export function isExecutableScriptElement(el: Element): boolean {
  if (el.tagName.toLowerCase() !== 'script') return false;
  if (el.hasAttribute('src')) return false;
  const type = (el.getAttribute('type') || '').trim().toLowerCase();
  if (!type) return true;
  return /^(?:text|application)\/(?:x-)?javascript$/i.test(type) || type === 'module';
}

export function buildExportCsp(scriptHashes: string[]): string {
  const sources = scriptHashes.length ? scriptHashes.map(h => `'sha256-${h}'`).join(' ') : "'none'";
  return [
    "default-src 'none'",
    `script-src ${sources}`,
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

function sanitizeExportDeclarativeComponents(raw: unknown): DeclarativeComponentRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: DeclarativeComponentRecord[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const res = validateDeclarativeRecord(item);
    if (res.ok && !seen.has(res.value.type)) {
      seen.add(res.value.type);
      out.push(res.value);
    }
  }
  return out;
}

export async function applyHashLockedCsp(doc: Document): Promise<string[]> {
  const root = doc.documentElement;
  root.querySelectorAll('meta[http-equiv="Content-Security-Policy"]').forEach(n => n.remove());

  const scripts = Array.from(root.querySelectorAll('script')).filter(isExecutableScriptElement);
  const hashes: string[] = [];
  for (const script of scripts) {
    const hash = await sha256Base64(script.textContent || '');
    if (!hashes.includes(hash)) hashes.push(hash);
  }

  const csp = doc.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute('content', buildExportCsp(hashes));
  const head = root.querySelector('head');
  if (head) {
    const charset = head.querySelector('meta[charset]');
    if (charset) charset.after(csp);
    else head.prepend(csp);
  }
  return hashes;
}

export async function buildStandaloneHtml(opts: ExportStandaloneOptions): Promise<{ filename: string; html: string }> {
  const templateHtml = opts.templateHtml ?? (await loadStandaloneTemplate());
  const parser = new DOMParser();
  const doc = parser.parseFromString(templateHtml, 'text/html');
  const root = doc.documentElement;

  root.querySelectorAll('#kinetic-seed-deck, #kinetic-embedded-deck').forEach(n => n.remove());
  const slug =
    (opts.deckTitle || 'kinetic-deck')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kinetic-deck';

  const safePayload: Record<string, unknown> & { slides?: Array<Record<string, unknown>>; currentSlideId?: string } = {
    ...opts.payload,
    declarativeComponents: sanitizeExportDeclarativeComponents(opts.payload.declarativeComponents),
  };

  let singleSlideNum: number | null = null;
  let singleSlideTitle = '';
  if (opts.onlySlideId) {
    const slides = Array.isArray(safePayload.slides) ? safePayload.slides : [];
    const targetIdx = slides.findIndex(s => s && String(s.id) === opts.onlySlideId);
    if (targetIdx < 0) {
      throw new Error(`Cannot export slide: slide "${opts.onlySlideId}" was not found in deck.`);
    }
    const targetSlide = slides[targetIdx];
    const usedTypes = new Set<string>();
    const elements = Array.isArray(targetSlide.elements) ? targetSlide.elements : [];
    for (const el of elements) {
      if (el && typeof el === 'object' && typeof (el as Record<string, unknown>).type === 'string') {
        usedTypes.add((el as Record<string, unknown>).type as string);
      }
    }
    safePayload.slides = [targetSlide];
    safePayload.currentSlideId = String(targetSlide.id);
    if (Array.isArray(safePayload.declarativeComponents)) {
      safePayload.declarativeComponents = (safePayload.declarativeComponents as DeclarativeComponentRecord[]).filter(rec =>
        usedTypes.has(rec.type),
      );
    }
    singleSlideNum = targetIdx + 1;
    singleSlideTitle = typeof targetSlide.title === 'string' ? targetSlide.title.trim() : '';
  }

  const baseName = singleSlideNum !== null ? `${slug}-slide-${singleSlideNum}` : slug;

  if (opts.mode === 'edit') {
    root.removeAttribute('style');
    const seed = doc.createElement('script');
    seed.id = 'kinetic-seed-deck';
    seed.type = 'application/json';
    seed.dataset.key = 'export-' + Date.now();
    seed.textContent = JSON.stringify(safePayload).replace(/</g, '\\u003c');
    const engine = root.querySelector('#studio-engine-script');
    if (engine && engine.parentNode) {
      engine.parentNode.insertBefore(seed, engine);
    } else {
      doc.body.appendChild(seed);
    }
    await applyHashLockedCsp(doc);
    return {
      filename: `${baseName}-editable.html`,
      html: '<!DOCTYPE html>\n' + root.outerHTML,
    };
  }

  root.removeAttribute('style');
  const displayTitle =
    singleSlideNum !== null
      ? `${opts.deckTitle || 'Interactive Presentation'} — Slide ${singleSlideNum}${singleSlideTitle ? ': ' + singleSlideTitle : ''}`
      : opts.deckTitle || 'Interactive Presentation';
  const titleEl = root.querySelector('head title');
  if (titleEl) {
    titleEl.textContent = singleSlideNum !== null ? displayTitle : `${displayTitle} — Kinetic Player`;
  }

  const cloneBody = doc.body;
  cloneBody.className = singleSlideNum !== null ? 'present-mode player-only single-slide flex flex-col' : 'present-mode player-only flex flex-col';
  cloneBody.removeAttribute('style');

  const fitWrap = cloneBody.querySelector('#ctx-el-controls');
  if (fitWrap) {
    cloneBody.querySelectorAll('#ctx-more-panel > *').forEach(n => fitWrap.appendChild(n));
  }
  cloneBody.querySelectorAll('#ctx-more-btn, #ctx-more-panel').forEach(n => n.remove());
  cloneBody.querySelector('#ctx-toolbar')?.removeAttribute('data-fit');
  cloneBody.querySelector('#fullview-hud')?.classList.remove('awake', 'live');

  [
    '#artboard-elements', '#snap-guides-layer', '#blocks-catalog', '#charts-catalog',
    '#data-graphs-catalog', '#fn-graphs-catalog', '#net-graphs-catalog', '#shapes-2d-grid',
    '#shapes-3d-grid', '#shapes-lines-grid', '#fc-nodes-grid', '#fc-templates-list',
    '#theme-presets-list', '#custom-themes-list', '#saved-custom-pats', '#vars-inspector-list',
    '#filmstrip-list', '#layers-list', '#block-insp-body', '#print-root',
  ].forEach(sel => {
    const n = cloneBody.querySelector(sel);
    if (n) n.innerHTML = '';
  });
  cloneBody.querySelectorAll('#kds-theme-studio-modal, .kds-ts-grid-layer').forEach(n => n.remove());
  ['#artboard', '#artboard-scale-box', '#progress-bar', '#mode-dot'].forEach(sel => {
    const n = cloneBody.querySelector(sel);
    if (n) n.removeAttribute('style');
  });
  ['#selection-overlay', '#confirm-modal', '#file-dropdown', '#timer-popover', '#right-inspector'].forEach(sel => {
    const n = cloneBody.querySelector(sel);
    if (n) n.classList.add('hidden');
  });
  cloneBody.querySelector('#speaker-drawer')?.classList.add('closed');
  cloneBody.querySelector('#studio-toast')?.classList.add('toast-hidden');
  ['#laser-canvas', '#laser-hud', '#whiteboard', '#blackout'].forEach(sel => {
    cloneBody.querySelector(sel)?.classList.remove('on');
  });
  const titleInputClone = cloneBody.querySelector('#deck-title-input');
  if (titleInputClone) {
    titleInputClone.setAttribute('value', displayTitle);
    titleInputClone.setAttribute('readonly', 'true');
  }
  const spkTa = cloneBody.querySelector('#speaker-textarea');
  if (spkTa) {
    spkTa.textContent = '';
    spkTa.setAttribute('readonly', 'true');
  }

  const firstSlideId = typeof safePayload.slides?.[0]?.id === 'string' ? safePayload.slides[0].id : undefined;
  const finalPayload: Record<string, unknown> & { slides?: Array<Record<string, unknown>>; currentSlideId?: string; theme?: Record<string, unknown> } = {
    ...safePayload,
    currentSlideId: firstSlideId || safePayload.currentSlideId,
  };
  // The editor library can contain private uploads unused by any slide.
  delete finalPayload.mediaLibrary;
  if (finalPayload.theme && typeof finalPayload.theme === 'object') {
    const exportedTheme = { ...(finalPayload.theme as Record<string, unknown>) };
    delete exportedTheme.layoutGrid;
    finalPayload.theme = exportedTheme;
  }
  if (opts.mode === 'present' && Array.isArray(finalPayload.slides)) {
    finalPayload.slides = finalPayload.slides.map(sl => ({ ...sl, script: '' }));
  }

  const embedded = doc.createElement('script');
  embedded.id = 'kinetic-embedded-deck';
  embedded.type = 'application/json';
  if (opts.mode === 'present') embedded.dataset.presentOnly = '1';
  if (singleSlideNum !== null) embedded.dataset.singleSlide = '1';
  embedded.textContent = JSON.stringify(finalPayload).replace(/</g, '\\u003c');

  const engine = cloneBody.querySelector('#studio-engine-script');
  if (engine && engine.parentNode) engine.parentNode.insertBefore(embedded, engine);
  else cloneBody.appendChild(embedded);

  await applyHashLockedCsp(doc);

  const outFilename =
    singleSlideNum !== null
      ? `${baseName}${opts.mode === 'present' ? '-present' : ''}.html`
      : `${slug}-${opts.mode === 'present' ? 'present' : 'playable'}.html`;

  return {
    filename: outFilename,
    html: '<!DOCTYPE html>\n' + root.outerHTML,
  };
}

export interface ComponentExportSizeBreakdown {
  totalBytes: number;
  engineBytes: number;
  cssBytes: number;
  fontBytes: number;
  payloadBytes: number;
  assetDecodedBytes: number;
  overheadBytes: number;
  generationMs: number;
  fontBytesBefore?: number;
  cssBytesBefore?: number;
  keptFonts?: string[];
  droppedFonts?: string[];
  droppedRulesCount?: number;
}

export interface ExportComponentOptions {
  filename: string;
  title: string;
  payload: Record<string, unknown> & {
    declarativeComponent?: unknown;
    theme?: Record<string, unknown>;
  };
  /** Export target profile (defaults to 'standalone-html'). */
  target?: ExportTargetId;
  /** Outer background mode; component-first targets default to 'transparent'. */
  outerBackground?: ExportOuterBackground;
  /** Include the accessible Reset button; Canva target defaults to false. */
  includeReset?: boolean;
  /** Trim unused @font-face blocks and exclusively editor-only CSS rules (defaults to true). */
  optimizeAssets?: boolean;
  /** Decoded embedded asset bytes from analyzer summary (for exact modal breakdown). */
  assetDecodedBytes?: number;
  /** Optional pre-loaded template HTML (used by automated tests outside browser fetch). */
  templateHtml?: string;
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

/**
 * Injects the ephemeral, nonce-gated read-only layout diagnostics probe ONLY
 * into a preview iframe srcdoc copy. Never modifies the clean download artifact.
 */
export async function buildPreviewHtmlWithProbe(cleanHtml: string, nonce: string): Promise<string> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(cleanHtml, 'text/html');
  const probe = doc.createElement('script');
  probe.id = 'kds-preview-probe';
  probe.textContent = buildPreviewProbeScript(nonce);
  probe.dataset.channel = nonce;
  doc.getElementById('studio-engine-script')!.before(probe);
  await applyHashLockedCsp(doc);
  return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
}

/**
 * Builds an independent, component-only standalone HTML file.
 * Reuses the bundled fonts (trimmed deterministically), synced Studio CSS
 * (conservatively stripped of editor-only selectors), and single-source
 * #studio-engine-script, validates the full payload identically to standalone boot,
 * configures target-specific viewport/portable shell and Reset placement, enforces
 * SHA-256 hash-locked script-src CSP, and returns the exact UTF-8 byte breakdown.
 */
export async function buildStandaloneComponentHtml(
  opts: ExportComponentOptions,
): Promise<{ filename: string; html: string; sizeBreakdown: ComponentExportSizeBreakdown }> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const checkedPayload = validateStandaloneComponentPayload(opts.payload);
  if (!checkedPayload.ok) {
    throw new Error(`Export blocked: ${checkedPayload.error}`);
  }

  const targetOpts = normalizeExportTargetOptions({
    target: opts.target,
    outerBackground: opts.outerBackground,
    includeReset: opts.includeReset,
  });
  const profile = getExportTargetProfile(targetOpts.target);

  const elRecord = (checkedPayload.value.element || {}) as Record<string, unknown>;
  const declRecord = (checkedPayload.value.declarativeComponent || null) as Record<string, unknown> | null;
  const declModel = (declRecord?.visualModel || null) as Record<string, unknown> | null;
  const isDeclarative = Boolean(declRecord && declModel);
  const elType = String(elRecord.type || 'component').trim().toLowerCase();

  const intrinsic = computeIntrinsicDimensions(
    {
      type: elType,
      w: elRecord.w,
      h: elRecord.h,
      rot: elRecord.rot,
    },
    {
      isDeclarative,
      declarativeWidth: Number(declModel?.width) || undefined,
      declarativeHeight: Number(declModel?.height) || undefined,
    },
  );

  const templateHtml = opts.templateHtml ?? (await loadStandaloneTemplate());
  const parser = new DOMParser();
  const srcDoc = parser.parseFromString(templateHtml, 'text/html');

  const filename = applyTargetFilenameSuffix(opts.filename || 'component.html', targetOpts.target);

  const outDoc = parser.parseFromString('<!DOCTYPE html><html lang="en"><head></head><body></body></html>', 'text/html');
  const outRoot = outDoc.documentElement;
  const outHead = outDoc.head;
  const outBody = outDoc.body;

  if (!profile.usesViewportShell) {
    outRoot.className =
      targetOpts.target === 'canva-html-import'
        ? 'kds-portable-root kds-canva-root'
        : 'kds-portable-root';
    outRoot.style.setProperty('--kds-comp-w', `${intrinsic.width}px`);
    outRoot.style.setProperty('--kds-comp-h', `${intrinsic.height}px`);
    outRoot.style.setProperty('--kds-comp-min-w', `${intrinsic.minWidth}px`);
    outRoot.style.setProperty('--kds-comp-min-h', `${intrinsic.minHeight}px`);
  }

  const charset = outDoc.createElement('meta');
  charset.setAttribute('charset', 'UTF-8');
  outHead.appendChild(charset);

  const viewport = outDoc.createElement('meta');
  viewport.setAttribute('name', 'viewport');
  viewport.setAttribute('content', 'width=device-width, initial-scale=1.0');
  outHead.appendChild(viewport);

  const titleEl = outDoc.createElement('title');
  titleEl.textContent = `${opts.title || 'Interactive Component'} — Kinetic Component`;
  outHead.appendChild(titleEl);

  const rawStyleBlocks: StyleBlockInput[] = [];
  srcDoc.querySelectorAll('head style').forEach(styleEl => {
    rawStyleBlocks.push({
      id: styleEl.id || undefined,
      text: styleEl.textContent || '',
    });
  });

  const optimized = optimizeComponentStyles(
    rawStyleBlocks,
    {
      element: elRecord,
      theme: (checkedPayload.value.theme || null) as unknown as Record<string, unknown> | null,
      declarativeComponent: declRecord,
    },
    opts.optimizeAssets !== false,
  );

  for (const styleBlock of optimized.styles) {
    const clone = outDoc.createElement('style');
    if (styleBlock.id) clone.id = styleBlock.id;
    clone.textContent = styleBlock.text;
    outHead.appendChild(clone);
  }

  // Target-specific outer shell classes and intrinsic metadata attributes.
  const bodyClasses = ['kds-component-only'];
  if (!profile.usesViewportShell) {
    bodyClasses.push(targetOpts.target === 'canva-html-import' ? 'kds-target-canva' : 'kds-target-portable');
  }
  if (targetOpts.outerBackground === 'transparent') {
    bodyClasses.push('kds-bg-transparent');
  }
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
    // Component-first targets mount Reset inside #kds-component-frame bounds.
    if (profile.usesViewportShell) host.appendChild(resetBtn);
    else frame.appendChild(resetBtn);
  }
  outBody.appendChild(host);

  const payloadJson = JSON.stringify(checkedPayload.value).replace(/</g, '\\u003c');
  const embedded = outDoc.createElement('script');
  embedded.id = 'kinetic-embedded-component';
  embedded.type = 'application/json';
  embedded.textContent = payloadJson;
  outBody.appendChild(embedded);

  // Reuse the single canonical runtime script so renderers are never duplicated.
  const srcEngine = srcDoc.querySelector('#studio-engine-script');
  if (!srcEngine || !srcEngine.textContent) {
    throw new Error('Standalone export template is missing #studio-engine-script.');
  }
  const engineText = srcEngine.textContent;
  const engine = outDoc.createElement('script');
  engine.id = 'studio-engine-script';
  engine.textContent = engineText;
  outBody.appendChild(engine);

  await applyHashLockedCsp(outDoc);

  const html = '<!DOCTYPE html>\n' + outRoot.outerHTML;
  const totalBytes = utf8ByteLength(html);
  const engineBytes = utf8ByteLength(engineText);
  const payloadBytes = utf8ByteLength(payloadJson);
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


