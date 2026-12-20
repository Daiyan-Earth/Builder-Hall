/**
 * Standalone HTML exporter for Kinetic Deck Studio.
 * Fetches the bundled standalone Kinetic HTML template lazily so exported
 * Playable / Editable / Present-only HTML files work completely offline with
 * embedded fonts, CSS, declarative component definitions, and SHA-256
 * hash-locked Content Security Policy (zero 'unsafe-inline', zero 'unsafe-eval').
 */
import { validateDeclarativeRecord, type DeclarativeComponentRecord } from './declarativeComponents.ts';
import { utf8ByteLength, validateStandaloneComponentPayload } from './componentExport.ts';

export interface ExportStandaloneOptions {
  mode: 'play' | 'edit' | 'present';
  deckTitle: string;
  payload: Record<string, unknown> & {
    slides?: Array<Record<string, unknown>>;
    currentSlideId?: string;
    declarativeComponents?: unknown[];
  };
  /** Deprecated and ignored: raw JS component bundles are never injected into exports. */
  customComponentSources?: string[];
  /** Optional pre-loaded template HTML (used by automated tests outside the browser fetch lifecycle). */
  templateHtml?: string;
}

export const EXPORT_FRAME_SRC = 'https://www.youtube-nocookie.com https://www.youtube.com https://player.vimeo.com';

const TEMPLATE_URL = `${import.meta.env?.BASE_URL || './'}assets/aistudio/presentation-v59_9d3051d9.html`;
let cachedTemplate: string | null = null;

async function loadStandaloneTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;
  const res = await fetch(TEMPLATE_URL, { cache: 'force-cache' });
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
  for (const item of raw.slice(0, 100)) {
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
      filename: `${slug}-editable.html`,
      html: '<!DOCTYPE html>\n' + root.outerHTML,
    };
  }

  root.removeAttribute('style');
  const titleEl = root.querySelector('head title');
  if (titleEl) {
    titleEl.textContent = `${opts.deckTitle || 'Interactive Presentation'} — Kinetic Player`;
  }

  const cloneBody = doc.body;
  cloneBody.className = 'present-mode player-only flex flex-col';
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
    titleInputClone.setAttribute('value', opts.deckTitle || 'Interactive Presentation');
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
  embedded.textContent = JSON.stringify(finalPayload).replace(/</g, '\\u003c');

  const engine = cloneBody.querySelector('#studio-engine-script');
  if (engine && engine.parentNode) engine.parentNode.insertBefore(embedded, engine);
  else cloneBody.appendChild(embedded);

  await applyHashLockedCsp(doc);

  return {
    filename: `${slug}-${opts.mode === 'present' ? 'present' : 'playable'}.html`,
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
}

export interface ExportComponentOptions {
  filename: string;
  title: string;
  payload: Record<string, unknown> & {
    declarativeComponent?: unknown;
    theme?: Record<string, unknown>;
  };
  /** Decoded embedded asset bytes from analyzer summary (for exact modal breakdown). */
  assetDecodedBytes?: number;
  /** Optional pre-loaded template HTML (used by automated tests outside browser fetch). */
  templateHtml?: string;
}

/**
 * Builds an independent, component-only standalone HTML file.
 * Reuses the bundled fonts, synced Studio CSS, and single-source #studio-engine-script,
 * validates the full payload identically to standalone boot, embeds the accessible
 * corner Reset control, enforces SHA-256 hash-locked script-src CSP, and returns
 * the exact UTF-8 byte breakdown measured from the generated HTML.
 */
export async function buildStandaloneComponentHtml(
  opts: ExportComponentOptions,
): Promise<{ filename: string; html: string; sizeBreakdown: ComponentExportSizeBreakdown }> {
  const startedAt = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const checkedPayload = validateStandaloneComponentPayload(opts.payload);
  if (!checkedPayload.ok) {
    throw new Error(`Export blocked: ${checkedPayload.error}`);
  }

  const templateHtml = opts.templateHtml ?? (await loadStandaloneTemplate());
  const parser = new DOMParser();
  const srcDoc = parser.parseFromString(templateHtml, 'text/html');

  const safeFilename = String(opts.filename || 'component.html')
    .toLowerCase()
    .replace(/[/\\:*?"<>|\x00-\x1f]/g, '-')
    .replace(/[^a-z0-9.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/\.html$/i, '') || 'component';
  const filename = `${safeFilename.slice(0, 64)}.html`;

  const outDoc = parser.parseFromString('<!DOCTYPE html><html lang="en"><head></head><body></body></html>', 'text/html');
  const outRoot = outDoc.documentElement;
  const outHead = outDoc.head;
  const outBody = outDoc.body;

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

  // Preserve offline embedded fonts and synced Studio CSS from the template (conservative: zero regex pruning).
  let fontBytes = 0;
  let cssBytes = 0;
  srcDoc.querySelectorAll('head style').forEach(styleEl => {
    const clone = outDoc.createElement('style');
    if (styleEl.id) clone.id = styleEl.id;
    const text = styleEl.textContent || '';
    clone.textContent = text;
    const bytes = utf8ByteLength(text);
    if (/@font-face/i.test(text)) fontBytes += bytes;
    else cssBytes += bytes;
    outHead.appendChild(clone);
  });

  // Minimal component-only DOM shell with accessible corner Reset control.
  outBody.className = 'kds-component-only';
  const host = outDoc.createElement('main');
  host.id = 'kds-component-host';
  const frame = outDoc.createElement('div');
  frame.id = 'kds-component-frame';
  host.appendChild(frame);

  const resetBtn = outDoc.createElement('button');
  resetBtn.id = 'kds-component-reset';
  resetBtn.type = 'button';
  resetBtn.setAttribute('aria-label', 'Reset component to initial state');
  resetBtn.setAttribute('title', 'Reset component');
  resetBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg><span>Reset</span>';
  host.appendChild(resetBtn);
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
    },
  };
}


