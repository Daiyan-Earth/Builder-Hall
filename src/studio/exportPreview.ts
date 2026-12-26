import { previewProbe } from './previewProbe.js';
/**
 * Secure, nonce-gated live preview controller and diagnostics probe for
 * Builder Hall Release 3 (Milestone 3.3).
 *
 * Critical guarantees:
 * - Preview iframe uses `sandbox="allow-scripts"` (NEVER `allow-same-origin`).
 * - Diagnostic probe script is injected ONLY into the ephemeral preview `srcdoc`;
 *   the downloaded HTML artifact is strictly the clean build with zero probe or
 *   postMessage telemetry code.
 * - Parent and child validate `event.source`, exact message type, 128-bit random
 *   nonce, strict key allowlist, and finite numeric/boolean field types.
 */
import {
  EXPORT_TARGET_IDS,
  EXPORT_TARGETS,
  getExportTargetProfile,
  normalizeExportTargetOptions,
  buildPreviewPresets,
  evaluateDimensionWarnings,
  computeIntrinsicDimensions,
  type ExportTargetId,
  type ExportOuterBackground,
  type ExportTargetOptions,
  type IntrinsicDimensions,
} from './exportTargets.ts';

export const PREVIEW_MSG_REQ = 'kds-layout-req';
export const PREVIEW_MSG_REPORT = 'kds-layout-report';

const REQ_KEYS = new Set(['type', 'nonce']);
const REPORT_KEYS = new Set([
  'type',
  'nonce',
  'overflowX',
  'overflowY',
  'clippedCount',
  'scrollW',
  'scrollH',
  'clientW',
  'clientH',
]);

export interface PreviewLayoutReport {
  type: typeof PREVIEW_MSG_REPORT;
  nonce: string;
  overflowX: boolean;
  overflowY: boolean;
  clippedCount: number;
  scrollW: number;
  scrollH: number;
  clientW: number;
  clientH: number;
}

export function generatePreviewNonce(): string {
  const bytes = new Uint8Array(16);
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function isFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1_000_000;
}

export function isValidLayoutRequest(data: unknown, expectedNonce: string): boolean {
  if (!expectedNonce || typeof expectedNonce !== 'string' || !/^[a-f0-9]{16,64}$/i.test(expectedNonce)) {
    return false;
  }
  if (!isPlainObject(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== REQ_KEYS.size) return false;
  for (const k of keys) {
    if (!REQ_KEYS.has(k)) return false;
  }
  return data.type === PREVIEW_MSG_REQ && data.nonce === expectedNonce;
}

export function isValidLayoutReport(data: unknown, expectedNonce: string): data is PreviewLayoutReport {
  if (!expectedNonce || typeof expectedNonce !== 'string' || !/^[a-f0-9]{16,64}$/i.test(expectedNonce)) {
    return false;
  }
  if (!isPlainObject(data)) return false;
  const keys = Object.keys(data);
  if (keys.length !== REPORT_KEYS.size) return false;
  for (const k of keys) {
    if (!REPORT_KEYS.has(k)) return false;
  }
  if (data.type !== PREVIEW_MSG_REPORT || data.nonce !== expectedNonce) return false;
  if (typeof data.overflowX !== 'boolean' || typeof data.overflowY !== 'boolean') return false;
  if (
    !isFiniteNonNeg(data.clippedCount) ||
    !isFiniteNonNeg(data.scrollW) ||
    !isFiniteNonNeg(data.scrollH) ||
    !isFiniteNonNeg(data.clientW) ||
    !isFiniteNonNeg(data.clientH) || !data.clientW || !data.clientH
  ) {
    return false;
  }
  return true;
}

/**
 * Generates the tiny read-only diagnostics probe script injected ONLY into the
 * ephemeral preview iframe srcdoc. Never embedded in downloaded exports.
 */
export function buildPreviewProbeScript(nonce: string): string {
  if (!/^[a-f0-9]{16,64}$/i.test(nonce)) {
    throw new Error('Invalid preview nonce.');
  }
  return previewProbe;
}

export interface PreviewBuildArtifact {
  filename: string;
  html: string;
  sizeBreakdown: {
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
  };
}

export interface PreviewControllerOptions {
  elementType: string;
  isDeclarative: boolean;
  intrinsic: IntrinsicDimensions;
  initialOptions?: Partial<ExportTargetOptions>;
  buildCleanHtml: (opts: ExportTargetOptions) => Promise<PreviewBuildArtifact>;
  buildPreviewSrcdoc: (cleanHtml: string, nonce: string) => Promise<string>;
  onEscape?: () => void;
  onBuildStart?: () => void;
  onBuildReady: (build: PreviewBuildArtifact, options: ExportTargetOptions) => void;
  onBuildError: (err: unknown) => void;
  formatBytes: (n: number) => string;
}

export interface PreviewControllerHandle {
  getCachedBuild: () => PreviewBuildArtifact | null;
  getOptions: () => ExportTargetOptions;
  dispose: () => void;
}

export function cacheKeyForOptions(opts: ExportTargetOptions): string {
  return `${opts.target}|${opts.outerBackground}|${opts.includeReset ? '1' : '0'}`;
}

export function computeIntrinsicForPayloadElement(
  el: { type?: unknown; w?: unknown; h?: unknown; rot?: unknown },
  isDeclarative: boolean,
  declWidth?: number,
  declHeight?: number,
): IntrinsicDimensions {
  return computeIntrinsicDimensions(el, {
    isDeclarative,
    declarativeWidth: declWidth,
    declarativeHeight: declHeight,
  });
}

function escapeHtml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Mounts the Release 3 Export Preview & Target controls inside the export modal.
 * Uses a single cached build per (target, outerBackground, includeReset) tuple so
 * displayed size, breakdown, preview source, and downloaded file stay identical.
 */
export function mountComponentExportPreviewController(
  controlsHost: HTMLElement,
  previewHost: HTMLElement,
  opts: PreviewControllerOptions,
): PreviewControllerHandle {
  let currentOpts = normalizeExportTargetOptions(opts.initialOptions || { target: 'standalone-html' });
  let previewW = opts.intrinsic.width;
  let previewH = opts.intrinsic.height;
  let lockAspect = true;
  let aspectRatio = opts.intrinsic.aspectRatio > 0 ? opts.intrinsic.aspectRatio : 1.5;
  let backdrop: 'transparent' | 'light' | 'dark' = 'transparent';
  let activePreset = 'original';
  let lastReport: PreviewLayoutReport | null = null;
  let disposed = false;
  let currentNonce = '';
  let buildSeq = 0;
  let diagTimer: number | null = null;
  const cache = new Map<string, PreviewBuildArtifact>();
  let latestBuild: PreviewBuildArtifact | null = null;

  const presets = buildPreviewPresets(opts.intrinsic);

  // Build controls DOM.
  controlsHost.innerHTML = [
    '<div class="kds-exp-field">',
    '  <div class="kds-exp-label">Export target</div>',
    '  <div class="kds-exp-target-group" role="radiogroup" aria-label="Export target">',
    ...EXPORT_TARGET_IDS.map(id => {
      const p = EXPORT_TARGETS[id];
      return `<button type="button" class="kds-exp-target-btn" data-target="${id}" role="radio" aria-checked="false">
        <span class="kds-exp-target-name">${escapeHtml(p.shortLabel)}</span>
        <span class="kds-exp-target-badge ${p.compatibilityStatus === 'experimental' ? 'is-exp' : 'is-ver'}">${p.compatibilityStatus === 'experimental' ? 'Experimental' : escapeHtml(p.statusBadge)}</span>
      </button>`;
    }),
    '  </div>',
    '  <p id="kds-exp-target-notice" class="kds-exp-notice"></p>',
    '  <details id="kds-exp-canva-guide" class="kds-exp-guide hidden">',
    '    <summary>Canva HTML import steps &amp; limitations</summary>',
    '    <ol id="kds-exp-canva-steps"></ol>',
    '  </details>',
    '</div>',
    '<details class="kds-export-details" id="kds-file-options"><summary>File options</summary>',
    '<div class="kds-exp-toggles">',
    '  <label class="kds-exp-check"><input id="kds-exp-bg-transparent" type="checkbox"> <span>Transparent outer background</span></label>',
    '  <label class="kds-exp-check"><input id="kds-exp-include-reset" type="checkbox"> <span>Include Reset button</span></label>',
    '</div></details>',
  ].join('');

  // Build preview stage DOM.
  previewHost.innerHTML = [
    '<details class="kds-export-details" id="kds-preview-options"><summary>Preview size and backdrop</summary>',
    '<div class="kds-exp-prev-toolbar">',
    '  <div class="kds-exp-presets" role="group" aria-label="Preview size presets">',
    ...presets.map(p => `<button type="button" class="kds-exp-pill-btn" data-preset="${p.id}" data-w="${p.width}" data-h="${p.height}">${escapeHtml(p.label)}</button>`),
    '  </div>',
    '  <div class="kds-exp-dims">',
    '    <label>W <input id="kds-exp-prev-w" aria-label="Preview width" type="number" min="48" max="1600" step="1"></label>',
    '    <label>H <input id="kds-exp-prev-h" aria-label="Preview height" type="number" min="48" max="1200" step="1"></label>',
    '    <button type="button" id="kds-exp-lock-ratio" class="kds-exp-pill-btn is-active" aria-pressed="true" title="Lock aspect ratio">Lock</button>',
    '  </div>',
    '  <div class="kds-exp-backdrops" role="group" aria-label="Preview backdrop">',
    '    <button type="button" class="kds-exp-pill-btn is-active" data-backdrop="transparent">Transparent</button>',
    '    <button type="button" class="kds-exp-pill-btn" data-backdrop="light">Light</button>',
    '    <button type="button" class="kds-exp-pill-btn" data-backdrop="dark">Dark</button>',
    '  </div>',
    '</div></details>',
    '<div id="kds-exp-prev-stage" class="kds-exp-prev-stage bg-checker">',
    '  <div id="kds-exp-prev-box" class="kds-exp-prev-box">',
    '    <iframe id="kds-exp-prev-iframe" class="kds-exp-prev-iframe" title="Exported component live preview" sandbox="allow-scripts"></iframe>',
    '  </div>',
    '</div>',
    '<button type="button" class="kds-exp-pill-btn" data-preview-retry hidden>Retry preview</button>',
    '<div id="kds-exp-prev-warnings" class="kds-exp-prev-warnings" role="status" aria-live="polite"></div>',
  ].join('');

  const noticeEl = controlsHost.querySelector('#kds-exp-target-notice') as HTMLElement;
  const guideEl = controlsHost.querySelector('#kds-exp-canva-guide') as HTMLElement;
  const stepsEl = controlsHost.querySelector('#kds-exp-canva-steps') as HTMLElement;
  const bgCheck = controlsHost.querySelector('#kds-exp-bg-transparent') as HTMLInputElement;
  const resetCheck = controlsHost.querySelector('#kds-exp-include-reset') as HTMLInputElement;
  const stageEl = previewHost.querySelector('#kds-exp-prev-stage') as HTMLElement;
  const boxEl = previewHost.querySelector('#kds-exp-prev-box') as HTMLElement;
  const iframeEl = previewHost.querySelector('#kds-exp-prev-iframe') as HTMLIFrameElement;
  const wInput = previewHost.querySelector('#kds-exp-prev-w') as HTMLInputElement;
  const hInput = previewHost.querySelector('#kds-exp-prev-h') as HTMLInputElement;
  const lockBtn = previewHost.querySelector('#kds-exp-lock-ratio') as HTMLButtonElement;
  const warnEl = previewHost.querySelector('#kds-exp-prev-warnings') as HTMLElement;

  const retry = previewHost.querySelector<HTMLButtonElement>('[data-preview-retry]')!;
  let deadline = 0;
  function status(state: string, message: string) {
    warnEl.dataset.state = state;
    warnEl.classList.toggle('is-ok', state === 'ready');
    warnEl.classList.toggle('is-warn', state === 'failed' || state === 'warning');
    warnEl.textContent = message;
    retry.hidden = state !== 'failed';
    stageEl.setAttribute('aria-busy', String(!['failed', 'ready', 'warning'].includes(state)));
  }

  function failPreview() {
    window.clearTimeout(deadline);
    currentNonce = '';
    iframeEl.hidden = true;
    iframeEl.removeAttribute('srcdoc');
    status('failed', latestBuild
      ? 'Preview unavailable. The HTML download is still available.'
      : 'Could not prepare the export. Please retry.');
  }

  function awaitReport() {
    lastReport = null;
    status('validating', 'Checking preview…');
    window.clearTimeout(deadline);
    deadline = window.setTimeout(failPreview, 8000);
    scheduleDiagnostics();
  }

  function updateWarnings() {
    if (!lastReport) return;
    const dimWarnings = evaluateDimensionWarnings(opts.elementType, previewW, previewH, {
      isDeclarative: opts.isDeclarative,
      authoredWidth: opts.intrinsic.rawWidth,
      authoredHeight: opts.intrinsic.rawHeight,
    });
    const msgs: string[] = [];
    for (const w of dimWarnings) msgs.push(w.message);
    if (lastReport.overflowX && lastReport.overflowY) {
      msgs.push(`Overflow detected (${lastReport.scrollW}×${lastReport.scrollH}px inside ${lastReport.clientW}×${lastReport.clientH}px).`);
    } else if (lastReport.overflowX) {
      msgs.push(`Horizontal overflow detected (${lastReport.scrollW}px inside ${lastReport.clientW}px).`);
    } else if (lastReport.overflowY) {
      msgs.push(`Vertical overflow detected (${lastReport.scrollH}px inside ${lastReport.clientH}px).`);
    }
    if (lastReport.clippedCount > 0) {
      msgs.push(`${lastReport.clippedCount} child element${lastReport.clippedCount === 1 ? '' : 's'} extend past component bounds.`);
    }
    if (!msgs.length) {
      status('ready', `Preview ${previewW}×${previewH}px — fits within bounds.`);
    } else {
      status('warning', msgs.join(' '));
    }
  }

  function requestDiagnostics() {
    if (disposed || !currentNonce || !iframeEl.contentWindow) return;
    try {
      iframeEl.contentWindow.postMessage({ type: PREVIEW_MSG_REQ, nonce: currentNonce }, '*');
    } catch {
      /* opaque sandbox iframe still initializing */
    }
  }

  function scheduleDiagnostics() {
    if (diagTimer !== null) window.clearTimeout(diagTimer);
    diagTimer = window.setTimeout(() => {
      diagTimer = null;
      requestDiagnostics();
      if (currentNonce && !lastReport) scheduleDiagnostics();
    }, 160);
  }

  // Fit the frame visually without altering its viewport or diagnostic dimensions.
  function fitStage() {
    const scale = Math.min(1, (stageEl.clientWidth - 20) / previewW, (stageEl.clientHeight - 20) / previewH);
    if (scale > 0) boxEl.style.transform = `translate(-50%,-50%) scale(${scale})`;
  }
  const sizing = new ResizeObserver(fitStage);
  sizing.observe(stageEl);

  function applyPreviewFrameSize() {
    const safeW = Math.max(48, Math.min(1600, Math.round(previewW)));
    const safeH = Math.max(48, Math.min(1200, Math.round(previewH)));
    previewW = safeW;
    previewH = safeH;
    wInput.value = String(safeW);
    hInput.value = String(safeH);
    boxEl.style.width = `${safeW}px`;
    boxEl.style.height = `${safeH}px`;
    fitStage();
    previewHost.querySelectorAll('[data-preset]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-preset') === activePreset);
      btn.setAttribute('aria-pressed', String(btn.classList.contains('is-active')));
    });
    if (currentNonce) awaitReport();
  }

  function syncTargetUi() {
    const profile = getExportTargetProfile(currentOpts.target);
    controlsHost.querySelectorAll('[data-target]').forEach(btn => {
      const active = btn.getAttribute('data-target') === currentOpts.target;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', active ? 'true' : 'false');
      (btn as HTMLElement).tabIndex = active ? 0 : -1;
    });
    noticeEl.textContent = profile.notice;
    noticeEl.className = `kds-exp-notice ${profile.compatibilityStatus === 'experimental' ? 'is-exp' : ''}`;
    if (profile.importSteps.length) {
      guideEl.classList.remove('hidden');
      stepsEl.innerHTML = profile.importSteps.map(s => `<li>${escapeHtml(s)}</li>`).join('');
    } else {
      guideEl.classList.add('hidden');
    }
    bgCheck.checked = currentOpts.outerBackground === 'transparent';
    resetCheck.checked = currentOpts.includeReset;
  }

  function syncBackdropUi() {
    stageEl.classList.toggle('bg-checker', backdrop === 'transparent');
    stageEl.classList.toggle('bg-light', backdrop === 'light');
    stageEl.classList.toggle('bg-dark', backdrop === 'dark');
    previewHost.querySelectorAll('[data-backdrop]').forEach(btn => {
      btn.classList.toggle('is-active', btn.getAttribute('data-backdrop') === backdrop);
      btn.setAttribute('aria-pressed', String(btn.classList.contains('is-active')));
    });
  }

  async function refreshBuildAndPreview() {
    const seq = ++buildSeq;
    const key = cacheKeyForOptions(currentOpts);
    lastReport = null;
    latestBuild = null;
    currentNonce = '';
    opts.onBuildStart?.();
    iframeEl.hidden = true;
    iframeEl.removeAttribute('srcdoc');
    status('building', 'Preparing preview…');
    window.clearTimeout(deadline);
    deadline = window.setTimeout(() => {
      buildSeq++;
      if (!latestBuild) opts.onBuildError(new Error('Export timed out'));
      failPreview();
    }, 15000);

    try {
      let build = cache.get(key);
      if (!build) {
        build = await opts.buildCleanHtml(currentOpts);
        if (disposed || seq !== buildSeq) return;
        cache.set(key, build);
      }
      if (disposed || seq !== buildSeq) return;
      latestBuild = build;
      opts.onBuildReady(build, { ...currentOpts });

      status('loading', 'Loading component…');
      const nonce = generatePreviewNonce();
      const srcdoc = await opts.buildPreviewSrcdoc(build.html, nonce);
      if (disposed || seq !== buildSeq) return;
      currentNonce = nonce;
      iframeEl.hidden = false;
      status('rendering', 'Rendering component…');
      iframeEl.srcdoc = srcdoc;
      scheduleDiagnostics();
    } catch (err) {
      if (disposed || seq !== buildSeq) return;
      if (!latestBuild) opts.onBuildError(err);
      failPreview();
    }
  }

  const onMessage = (e: MessageEvent) => {
    if (disposed) return;
    if (!iframeEl.contentWindow || e.source !== iframeEl.contentWindow) return;
    if (currentNonce && isPlainObject(e.data) && e.data.type === 'kds-preview-escape' &&
        e.data.nonce === currentNonce && Object.keys(e.data).length === 2 && document.activeElement === iframeEl) {
      opts.onEscape?.();
      return;
    }
    if (!isValidLayoutReport(e.data, currentNonce)) return;
    window.clearTimeout(deadline);
    lastReport = e.data;
    updateWarnings();
  };

  const onIframeLoad = () => {
    if (!disposed && currentNonce && !lastReport) awaitReport();
  };

  const onControlsClick = (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest('[data-target]') as HTMLElement | null;
    if (!btn) return;
    const nextTarget = btn.getAttribute('data-target') as ExportTargetId;
    if (!nextTarget || nextTarget === currentOpts.target) return;
    const profile = getExportTargetProfile(nextTarget);
    currentOpts = {
      target: profile.id,
      outerBackground: profile.defaultOuterBackground,
      includeReset: profile.defaultIncludeReset,
    };
    syncTargetUi();
    void refreshBuildAndPreview();
  };

  const onBgChange = () => {
    currentOpts = {
      ...currentOpts,
      outerBackground: (bgCheck.checked ? 'transparent' : 'theme') as ExportOuterBackground,
    };
    void refreshBuildAndPreview();
  };

  const onResetChange = () => {
    currentOpts = {
      ...currentOpts,
      includeReset: Boolean(resetCheck.checked),
    };
    void refreshBuildAndPreview();
  };

  const onPreviewClick = (e: Event) => {
    const target = e.target as HTMLElement | null;
    if (target === retry) { void refreshBuildAndPreview(); return; }
    const presetBtn = target?.closest('[data-preset]') as HTMLElement | null;
    if (presetBtn) {
      activePreset = presetBtn.getAttribute('data-preset') || '';
      previewW = Number(presetBtn.getAttribute('data-w')) || opts.intrinsic.width;
      previewH = Number(presetBtn.getAttribute('data-h')) || opts.intrinsic.height;
      aspectRatio = previewH > 0 ? previewW / previewH : aspectRatio;
      applyPreviewFrameSize();
      return;
    }
    const bgBtn = target?.closest('[data-backdrop]') as HTMLElement | null;
    if (bgBtn) {
      backdrop = (bgBtn.getAttribute('data-backdrop') as 'transparent' | 'light' | 'dark') || 'transparent';
      syncBackdropUi();
      return;
    }
    if (target?.closest('#kds-exp-lock-ratio')) {
      lockAspect = !lockAspect;
      if (lockAspect && previewH > 0) aspectRatio = previewW / previewH;
      lockBtn.classList.toggle('is-active', lockAspect);
      lockBtn.setAttribute('aria-pressed', lockAspect ? 'true' : 'false');
    }
  };

  const onWidthInput = () => {
    const nextW = Number(wInput.value);
    if (!Number.isFinite(nextW) || nextW < 48) return;
    activePreset = '';
    previewW = nextW;
    if (lockAspect && aspectRatio > 0) previewH = Math.round(nextW / aspectRatio);
    applyPreviewFrameSize();
  };

  const onHeightInput = () => {
    const nextH = Number(hInput.value);
    if (!Number.isFinite(nextH) || nextH < 48) return;
    activePreset = '';
    previewH = nextH;
    if (lockAspect && aspectRatio > 0) previewW = Math.round(nextH * aspectRatio);
    applyPreviewFrameSize();
  };

  window.addEventListener('message', onMessage);
  iframeEl.addEventListener('load', onIframeLoad);
  controlsHost.addEventListener('click', onControlsClick);
  bgCheck.addEventListener('change', onBgChange);
  resetCheck.addEventListener('change', onResetChange);
  previewHost.addEventListener('click', onPreviewClick);
  wInput.addEventListener('input', onWidthInput);
  hInput.addEventListener('input', onHeightInput);

  syncTargetUi();
  syncBackdropUi();
  applyPreviewFrameSize();
  void refreshBuildAndPreview();

  return {
    getCachedBuild: () => latestBuild,
    getOptions: () => ({ ...currentOpts }),
    dispose: () => {
      disposed = true;
      sizing.disconnect();
      window.clearTimeout(deadline);
      buildSeq++;
      if (diagTimer !== null) {
        window.clearTimeout(diagTimer);
        diagTimer = null;
      }
      window.removeEventListener('message', onMessage);
      iframeEl.removeEventListener('load', onIframeLoad);
      controlsHost.removeEventListener('click', onControlsClick);
      bgCheck.removeEventListener('change', onBgChange);
      resetCheck.removeEventListener('change', onResetChange);
      previewHost.removeEventListener('click', onPreviewClick);
      wInput.removeEventListener('input', onWidthInput);
      hInput.removeEventListener('input', onHeightInput);
      iframeEl.removeAttribute('srcdoc');
      cache.clear();
    },
  };
}
