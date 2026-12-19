/**
 * Standalone HTML exporter for Kinetic Deck Studio.
 * Fetches the bundled standalone Kinetic HTML template lazily so exported
 * Playable / Editable / Present-only HTML files work completely offline with
 * embedded fonts, CSS, CSP, and deck payload.
 */

export interface ExportStandaloneOptions {
  mode: 'play' | 'edit' | 'present';
  deckTitle: string;
  payload: Record<string, unknown> & { slides?: Array<Record<string, unknown>>; currentSlideId?: string };
  customComponentSources: string[];
}

const TEMPLATE_URL = `${import.meta.env.BASE_URL}assets/aistudio/presentation-v59_9d3051d9.html`;
let cachedTemplate: string | null = null;

async function loadStandaloneTemplate(): Promise<string> {
  if (cachedTemplate) return cachedTemplate;
  const res = await fetch(TEMPLATE_URL, { cache: 'force-cache' });
  if (!res.ok) throw new Error(`Could not load export template (${res.status})`);
  cachedTemplate = await res.text();
  return cachedTemplate;
}

export async function buildStandaloneHtml(opts: ExportStandaloneOptions): Promise<{ filename: string; html: string }> {
  const templateHtml = await loadStandaloneTemplate();
  const parser = new DOMParser();
  const doc = parser.parseFromString(templateHtml, 'text/html');
  const root = doc.documentElement;

  root.querySelectorAll('#kinetic-seed-deck, #kinetic-embedded-deck').forEach(n => n.remove());
  const slug =
    (opts.deckTitle || 'kinetic-deck')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kinetic-deck';

  const appendCustomBundles = (body: HTMLElement | null) => {
    if (!body) return;
    opts.customComponentSources.forEach((source, i) => {
      const s = doc.createElement('script');
      s.setAttribute('data-custom-component-bundle', String(i));
      s.textContent = source;
      body.appendChild(s);
    });
  };

  if (opts.mode === 'edit') {
    root.removeAttribute('style');
    const seed = doc.createElement('script');
    seed.id = 'kinetic-seed-deck';
    seed.type = 'application/json';
    seed.dataset.key = 'export-' + Date.now();
    seed.textContent = JSON.stringify(opts.payload).replace(/</g, '\\u003c');
    const engine = root.querySelector('#studio-engine-script');
    if (engine && engine.parentNode) {
      engine.parentNode.insertBefore(seed, engine);
    } else {
      doc.body.appendChild(seed);
    }
    appendCustomBundles(doc.body);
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
  root.querySelectorAll('#vendor-html-to-image').forEach(n => n.remove());

  const csp = doc.createElement('meta');
  csp.setAttribute('http-equiv', 'Content-Security-Policy');
  csp.setAttribute(
    'content',
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; img-src data: blob: https: http:; media-src data: blob: https: http:; frame-src https: http:; base-uri 'none'; form-action 'none'; object-src 'none';",
  );
  const head = root.querySelector('head');
  if (head) {
    const charset = head.querySelector('meta[charset]');
    if (charset) charset.after(csp);
    else head.prepend(csp);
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

  const finalPayload = {
    ...opts.payload,
    currentSlideId: (opts.payload.slides && opts.payload.slides[0]?.id) || opts.payload.currentSlideId,
  };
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

  appendCustomBundles(cloneBody);

  return {
    filename: `${slug}-${opts.mode === 'present' ? 'present' : 'playable'}.html`,
    html: '<!DOCTYPE html>\n' + root.outerHTML,
  };
}
