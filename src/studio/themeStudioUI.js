/**
 * Dedicated 3-column Theme Studio modal editor for Builder Hall.
 * Uses the single authoritative theme, pattern, decoration, motion, typography,
 * and geometry modules shared across editor, present mode, and standalone exports.
 */

const SAVED_PALETTES_KEY = 'kinetic-deck-saved-palettes:v1';
const MAX_RAW_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_OPT_WIDTH = 1600;
const MAX_OPT_HEIGHT = 900;

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const clone = (v) => JSON.parse(JSON.stringify(v));

const TOKEN_META = [
  ['background', 'Background', 'Outer backdrop'],
  ['surface', 'Surface', 'Primary slide surface'],
  ['surfaceSoft', 'Surface Soft', 'Subtle secondary panel'],
  ['surfaceElevated', 'Surface Elevated', 'Cards & overlays'],
  ['ink', 'Ink', 'Primary text & lines'],
  ['muted', 'Muted', 'Secondary captions'],
  ['accent', 'Accent', 'Primary highlight'],
  ['accentHover', 'Accent Hover', 'Interactive hover'],
  ['onAccent', 'On Accent', 'Text on accent fills'],
  ['border', 'Border', 'Hairline dividers'],
  ['borderStrong', 'Border Strong', 'High-contrast borders'],
  ['success', 'Success', 'Positive status'],
  ['warning', 'Warning', 'Caution status'],
  ['danger', 'Danger', 'Alert status'],
  ['selection', 'Selection', 'Selected state'],
  ['focusRing', 'Focus Ring', 'Keyboard outline'],
];

const CORE_TOKEN_KEYS = new Set(['background', 'surface', 'ink', 'muted', 'accent', 'onAccent', 'border']);

const ROLE_OPTIONS = [
  ['fixed', 'Custom hex'],
  ['background', 'Background'],
  ['surface', 'Surface'],
  ['surface-soft', 'Surface Soft'],
  ['surface-elevated', 'Surface Elevated'],
  ['ink', 'Ink'],
  ['muted', 'Muted'],
  ['accent', 'Accent'],
  ['border', 'Border'],
  ['border-strong', 'Border Strong'],
  ['selection', 'Selection'],
  ['success', 'Success'],
  ['warning', 'Warning'],
  ['danger', 'Danger'],
];

const SLIDE_PREVIEW_TABS = [
  ['title', 'Title'],
  ['content', 'Content'],
  ['image', 'Image'],
  ['charts', 'Charts'],
  ['dataviz', 'Data Viz'],
  ['cards', 'Cards'],
  ['table', 'Table'],
];

const STUDIO_SECTIONS = [
  ['colors', 'Colors'],
  ['canvas', 'Canvas'],
  ['patterns', 'Patterns & Grids'],
  ['decorations', 'Decorations'],
  ['motion', 'Motion'],
  ['typography', 'Typography'],
  ['geometry', 'Geometry'],
];

function loadSavedPalettes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_PALETTES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.name === 'string' && p.tokens) : [];
  } catch (_) {
    return [];
  }
}

function writeSavedPalettes(list) {
  try {
    localStorage.setItem(SAVED_PALETTES_KEY, JSON.stringify(list.slice(0, 40)));
  } catch (_) {}
}

/**
 * Validates and optimizes an uploaded raster image file before storing in the theme.
 * Blocks SVG/non-raster files, enforces 5 MB raw limit, downscales to <= 1600×900,
 * and re-encodes to WebP (with JPEG/PNG fallback) inside the persistence limit.
 */
async function optimizeRasterImageFile(file, validateDataUrl) {
  if (!file) throw new Error('No file selected.');
  const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowedMime.includes(String(file.type || '').toLowerCase())) {
    throw new Error('Unsupported file format. Please upload a PNG, JPEG, WebP, or GIF image.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) {
    throw new Error('Image file is larger than 5 MB. Choose a smaller image.');
  }

  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  // Load via Image to verify it actually decodes as a valid raster image and inspect dimensions.
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File could not be decoded as a valid raster image.'));
    el.src = rawDataUrl;
  });

  const nw = img.naturalWidth || 0;
  const nh = img.naturalHeight || 0;
  if (nw <= 0 || nh <= 0) throw new Error('Invalid image dimensions.');
  if (nw > 8000 || nh > 8000) throw new Error('Image resolution exceeds 8000×8000 safety limit.');

  // Preserve small animated GIFs directly if already under persistence cap.
  if (file.type === 'image/gif' && rawDataUrl.length < 900_000 && nw <= MAX_OPT_WIDTH && nh <= MAX_OPT_HEIGHT) {
    const chk = validateDataUrl(rawDataUrl);
    if (!chk.ok) throw new Error(chk.error);
    return { url: chk.url, width: nw, height: nh };
  }

  const scale = Math.min(1, MAX_OPT_WIDTH / nw, MAX_OPT_HEIGHT / nh);
  const tw = Math.max(1, Math.round(nw * scale));
  const th = Math.max(1, Math.round(nh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = tw;
  canvas.height = th;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas optimization is unavailable in this browser.');
  ctx.drawImage(img, 0, 0, tw, th);

  const candidates = [
    () => canvas.toDataURL('image/webp', 0.82),
    () => canvas.toDataURL('image/webp', 0.65),
    () => canvas.toDataURL('image/jpeg', 0.8),
    () => canvas.toDataURL('image/jpeg', 0.6),
    () => canvas.toDataURL('image/png'),
  ];
  for (const make of candidates) {
    try {
      const candidate = make();
      if (candidate.startsWith('data:image/') && candidate.length <= 1_450_000) {
        const chk = validateDataUrl(candidate);
        if (chk.ok) return { url: chk.url, width: tw, height: th };
      }
    } catch (_) {}
  }
  throw new Error('Optimized image still exceeds the 1.5 MB persistence limit. Try a smaller photo.');
}

function buildRoleSelect(dataAttr, currentRole, id = '') {
  return `<select ${id ? `id="${esc(id)}"` : ''} ${dataAttr} class="ts-input">
    ${ROLE_OPTIONS.map(([val, label]) => `<option value="${esc(val)}"${(currentRole || 'fixed') === val ? ' selected' : ''}>${esc(label)}</option>`).join('')}
  </select>`;
}

export function mountThemeStudioUI(ctx) {
  const {
    lifecycle,
    themeHelpers: TH,
    patternHelpers: PH,
    themeStudioHelpers: TSH,
    getActiveTheme,
    applyThemeToPresentation,
    applyPresentationLayers,
    loadCustomThemes,
    saveCustomThemes,
    renderCustomThemesRail,
    showToast,
  } = ctx;

  if (!document.getElementById('kds-theme-studio-modal')) {
    const modal = document.createElement('div');
    modal.id = 'kds-theme-studio-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', 'Theme Studio');
    modal.innerHTML = `
      <div class="ts-window">
        <header class="ts-header">
          <div class="ts-brand">
            <span class="ts-brand-title">Theme Studio</span>
            <input id="ts-theme-name" type="text" maxlength="80" class="ts-name-input" aria-label="Theme name" placeholder="Untitled Theme" />
          </div>
          <div class="ts-header-actions">
            <button type="button" id="ts-btn-new" class="ts-btn" title="Start new theme from current presentation theme">New</button>
            <button type="button" id="ts-btn-blank" class="ts-btn" title="Start from clean blank theme">Blank</button>
            <button type="button" id="ts-btn-dup" class="ts-btn" title="Duplicate current draft">Duplicate</button>
            <span class="ts-hdr-sep" aria-hidden="true"></span>
            <button type="button" id="ts-btn-undo" class="ts-btn" title="Undo draft edit">Undo</button>
            <button type="button" id="ts-btn-redo" class="ts-btn" title="Redo draft edit">Redo</button>
            <button type="button" id="ts-btn-reset" class="ts-btn" title="Reset draft to initial state">Reset</button>
            <span class="ts-hdr-sep" aria-hidden="true"></span>
            <button type="button" id="ts-btn-preview-expand" class="ts-btn" title="Toggle large preview mode">Preview</button>
            <button type="button" id="ts-btn-import" class="ts-btn" title="Import theme JSON">Import</button>
            <button type="button" id="ts-btn-export" class="ts-btn" title="Export theme JSON">Export</button>
            <span class="ts-hdr-sep" aria-hidden="true"></span>
            <button type="button" id="ts-btn-save" class="ts-btn" title="Save theme to library">Save</button>
            <button type="button" id="ts-btn-apply" class="ts-btn ts-btn-primary" title="Apply theme to presentation">Apply to Presentation</button>
            <button type="button" id="ts-btn-close" class="ts-btn" aria-label="Close Theme Studio">Close</button>
            <input type="file" id="ts-import-file" accept=".json,application/json" hidden />
          </div>
        </header>
        <div class="ts-body">
          <nav class="ts-nav" aria-label="Theme Studio sections">
            <div id="ts-nav-list" class="ts-nav-list"></div>
            <div class="ts-saved-wrap">
              <div class="ts-sec-label">Saved Themes</div>
              <div id="ts-saved-themes-list" class="ts-saved-list"></div>
            </div>
          </nav>
          <main class="ts-center">
            <div class="ts-preview-bar">
              <div id="ts-slide-tabs" class="ts-seg" role="tablist" aria-label="Slide preview examples"></div>
              <div class="ts-preview-toggles">
                <div class="ts-seg">
                  <button type="button" id="ts-mode-static" class="ts-seg-btn">Static</button>
                  <button type="button" id="ts-mode-anim" class="ts-seg-btn">Animated</button>
                </div>
                <button type="button" id="ts-btn-play-pause" class="ts-btn ts-btn-sm">Pause</button>
                <button type="button" id="ts-btn-grid-toggle" class="ts-btn ts-btn-sm">Grid</button>
              </div>
            </div>
            <div class="ts-stage-wrap">
              <div id="kds-ts-preview-stage" class="ts-preview-stage" data-preview-slide="title"></div>
            </div>
            <div id="ts-stage-status" class="ts-stage-note">Previewing draft only — your presentation stays unchanged until you click Apply to Presentation.</div>
          </main>
          <aside class="ts-inspector" aria-label="Theme controls">
            <div id="ts-inspector-body" class="ts-inspector-body"></div>
          </aside>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  const modal = document.getElementById('kds-theme-studio-modal');
  const nameInput = document.getElementById('ts-theme-name');
  const navList = document.getElementById('ts-nav-list');
  const savedListHost = document.getElementById('ts-saved-themes-list');
  const slideTabsHost = document.getElementById('ts-slide-tabs');
  const previewStage = document.getElementById('kds-ts-preview-stage');
  const inspectorBody = document.getElementById('ts-inspector-body');
  const stageStatus = document.getElementById('ts-stage-status');
  const importFileInput = document.getElementById('ts-import-file');

  const btnUndo = document.getElementById('ts-btn-undo');
  const btnRedo = document.getElementById('ts-btn-redo');
  const btnModeStatic = document.getElementById('ts-mode-static');
  const btnModeAnim = document.getElementById('ts-mode-anim');
  const btnPlayPause = document.getElementById('ts-btn-play-pause');
  const btnGridToggle = document.getElementById('ts-btn-grid-toggle');
  const btnPreviewExpand = document.getElementById('ts-btn-preview-expand');

  const state = {
    open: false,
    section: 'colors',
    previewSlide: 'title',
    animatedMode: true,
    playing: true,
    expandedPreview: false,
    selectedDecorId: null,
    decorCategory: 'geometric',
    shapeAnimOpen: false,
    harmonyMode: 'auto',
    draft: null,
    initialDraft: null,
    undoStack: [],
    redoStack: [],
    pendingSnap: null,
    lastNotice: '',
  };

  const listen = (el, evt, fn, opts) => {
    if (!el) return;
    if (lifecycle && typeof lifecycle.on === 'function') lifecycle.on(el, evt, fn, opts);
    else el.addEventListener(evt, fn, opts);
  };

  function normalizeDraft(raw) {
    const base = TH.resolveThemeConfig(raw || {});
    base.themeStudio = true;
    base.canvas = TSH.normalizeCanvasBackground(base.canvas, base.tokens.surface, base.tokens.surfaceSoft);
    base.layoutGrid = PH.normalizeLayoutGrid(base.layoutGrid || { enabled: false, kind: 'square', spacing: 40, columns: 12, color: '#2563EB', opacity: 22 });
    base.decorations = TSH.normalizeDecorations(base.decorations || []);
    base.motion = TSH.normalizeMotionConfig(base.motion || { enabled: false, preset: 'none' });
    base.typography = TSH.normalizeTypography(base.typography || {});
    base.geometry = TSH.normalizeGeometry(base.geometry || {}, base.radius, base.shadow);
    base.lockedTokens = Array.isArray(base.lockedTokens) ? [...base.lockedTokens] : [];
    return base;
  }

  function pushUndo(snap) {
    if (!snap) return;
    state.undoStack.push(clone(snap));
    if (state.undoStack.length > 40) state.undoStack.shift();
    state.redoStack = [];
    syncUndoButtons();
  }

  function mutateDraft(fn, { commit = true, rerenderInspector = true } = {}) {
    if (!state.draft) return;
    if (!state.pendingSnap) state.pendingSnap = clone(state.draft);
    fn(state.draft);
    state.draft = normalizeDraft(state.draft);
    if (commit) {
      pushUndo(state.pendingSnap);
      state.pendingSnap = null;
    }
    renderPreview();
    if (rerenderInspector) renderInspector();
    if (nameInput && document.activeElement !== nameInput) nameInput.value = state.draft.name || '';
  }

  function setStatus(msg) {
    state.lastNotice = msg || '';
    if (stageStatus) {
      stageStatus.textContent = msg || 'Previewing draft only — your presentation stays unchanged until you click Apply to Presentation.';
    }
  }

  function syncUndoButtons() {
    if (btnUndo) btnUndo.disabled = state.undoStack.length === 0;
    if (btnRedo) btnRedo.disabled = state.redoStack.length === 0;
  }

  function syncPreviewChrome() {
    btnModeStatic?.classList.toggle('is-active', !state.animatedMode);
    btnModeAnim?.classList.toggle('is-active', state.animatedMode);
    if (btnPlayPause) {
      btnPlayPause.textContent = state.playing ? 'Pause' : 'Play';
      btnPlayPause.disabled = !state.animatedMode;
    }
    btnGridToggle?.classList.toggle('is-active', Boolean(state.draft?.layoutGrid?.enabled));
    btnPreviewExpand?.classList.toggle('is-active', state.expandedPreview);
    modal?.classList.toggle('is-expanded-preview', state.expandedPreview);
    slideTabsHost?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.slideTab === state.previewSlide);
      b.setAttribute('aria-selected', String(b.dataset.slideTab === state.previewSlide));
    });
    navList?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.section === state.section);
      b.setAttribute('aria-current', b.dataset.section === state.section ? 'page' : 'false');
    });
  }

  function renderNavAndTabs() {
    if (navList) {
      navList.innerHTML = STUDIO_SECTIONS.map(
        ([id, label]) => `<button type="button" class="ts-nav-btn" data-section="${id}">${esc(label)}</button>`,
      ).join('');
      navList.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.section = btn.dataset.section;
          syncPreviewChrome();
          renderInspector();
        });
      });
    }
    if (slideTabsHost) {
      slideTabsHost.innerHTML = SLIDE_PREVIEW_TABS.map(
        ([id, label]) => `<button type="button" class="ts-seg-btn" role="tab" data-slide-tab="${id}">${esc(label)}</button>`,
      ).join('');
      slideTabsHost.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.previewSlide = btn.dataset.slideTab;
          syncPreviewChrome();
          renderPreview();
        });
      });
    }
  }

  function renderSavedThemesList() {
    if (!savedListHost) return;
    const list = loadCustomThemes();
    if (!list.length) {
      savedListHost.innerHTML = '<div class="ts-muted-note">No saved themes yet. Click Save to keep your design.</div>';
      return;
    }
    savedListHost.innerHTML = '';
    list.forEach((rawTh, idx) => {
      const th = TH.serializeCustomThemeEntry(rawTh.name, rawTh);
      const row = document.createElement('div');
      row.className = 'ts-saved-row';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ts-saved-open';
      openBtn.title = `Open ${th.name}`;
      openBtn.innerHTML = `<span class="ts-saved-name">${esc(th.name)}</span>
        <span class="ts-swatches">
          <i style="background:${esc(th.tokens.surface)}"></i>
          <i style="background:${esc(th.tokens.ink)}"></i>
          <i style="background:${esc(th.tokens.accent)}"></i>
        </span>`;
      openBtn.addEventListener('click', () => {
        pushUndo(state.draft);
        state.draft = normalizeDraft(rawTh);
        state.selectedDecorId = state.draft.decorations[0]?.id || null;
        if (nameInput) nameInput.value = state.draft.name || '';
        renderPreview();
        renderInspector();
        syncPreviewChrome();
        setStatus(`Loaded saved theme "${th.name}".`);
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ts-saved-del';
      delBtn.textContent = '×';
      delBtn.title = `Delete ${th.name}`;
      delBtn.addEventListener('click', () => {
        const next = loadCustomThemes();
        next.splice(idx, 1);
        if (saveCustomThemes(next) === false) return setStatus('Could not update saved themes. Check storage.', true);
        renderSavedThemesList();
        renderCustomThemesRail?.();
        setStatus(`Deleted "${th.name}".`);
      });
      row.append(openBtn, delBtn);
      savedListHost.appendChild(row);
    });
  }

  function buildSlidePreviewMarkup(kind, t) {
    const viz = TH.computeSemanticVizPalette(t);
    const geom = t.geometry || TSH.normalizeGeometry({}, t.radius, t.shadow);
    const btnCls = `ts-pv-btn ts-pv-btn-${geom.buttonStyle}`;
    const cardCls = `ts-pv-card ts-pv-card-${geom.cardStyle}`;
    const inpCls = `ts-pv-input ts-pv-input-${geom.inputStyle}`;
    const divStyle = geom.dividerStyle === 'none' ? 'border-bottom:0' : `border-bottom:${geom.borderWidth}px ${geom.dividerStyle} var(--ts-border, var(--surface-border))`;

    if (kind === 'content') {
      return `
        <div class="ts-pv-content ts-pv-pad">
          <div class="ts-pv-kicker">Chapter 02 · Visual Identity</div>
          <h2 class="ts-pv-h2" style="padding-bottom:10px;${divStyle}">Consistent systems make every slide feel intentional</h2>
          <div class="ts-pv-cols">
            <div class="${cardCls}">
              <div class="ts-pv-card-title">Semantic Color Roles</div>
              <p class="ts-pv-body">Linked text, cards, borders, and highlights follow your theme automatically while manually overridden elements remain protected.</p>
            </div>
            <div class="${cardCls}">
              <div class="ts-pv-card-title">Resolution-Independent Layers</div>
              <p class="ts-pv-body">Decorative shapes share a single 1280×720 coordinate space across the editor, thumbnails, presenter mode, and HTML exports.</p>
            </div>
          </div>
          <div class="ts-pv-row-actions">
            <button type="button" class="${btnCls}">Primary Action</button>
            <input class="${inpCls}" type="text" value="Sample input field" readonly aria-label="Sample input" />
            <span class="ts-pv-status-row"><b style="color:var(--theme-success)">Ready</b> · <b style="color:var(--theme-warning)">Review</b> · <b style="color:var(--theme-danger)">Alert</b></span>
          </div>
        </div>`;
    }
    if (kind === 'image') {
      return `
        <div class="ts-pv-content ts-pv-pad ts-pv-split">
          <div>
            <div class="ts-pv-kicker">Featured Story</div>
            <h2 class="ts-pv-h2">Calm visual framing with readable contrast</h2>
            <p class="ts-pv-body">Pair full-bleed gradients, photography overlays, and subtle organic decorations behind focal media without crowding the slide message.</p>
            <button type="button" class="${btnCls}" style="margin-top:14px">Explore Case Study</button>
          </div>
          <div class="${cardCls} ts-pv-media-frame">
            <div class="ts-pv-media-art" style="background:linear-gradient(135deg, ${esc(viz[0])}, ${esc(viz[2] || viz[1])});">
              <div class="ts-pv-media-sun" style="background:${esc(t.tokens.surfaceElevated)}"></div>
              <div class="ts-pv-media-hill" style="background:${esc(t.tokens.ink)}"></div>
            </div>
            <div class="ts-pv-caption">16:9 Framed Visual · Sample Caption</div>
          </div>
        </div>`;
    }
    if (kind === 'charts') {
      const bars = [
        ['Q1', 54, viz[0]],
        ['Q2', 78, viz[1]],
        ['Q3', 66, viz[2]],
        ['Q4', 92, viz[3]],
        ['Q5', 84, viz[4]],
      ];
      return `
        <div class="ts-pv-content ts-pv-pad">
          <div class="ts-pv-kicker">Performance Overview</div>
          <h2 class="ts-pv-h2">Theme-aware Bar Chart</h2>
          <div class="${cardCls} ts-pv-chart-box">
            <div class="ts-pv-bars">
              ${bars.map(([lbl, pct, col]) => `<div class="ts-pv-bar-col"><span class="ts-pv-mono">${pct}%</span><div class="ts-pv-bar" style="height:${pct}%;background:${esc(col)}"></div><span class="ts-pv-bar-lbl">${lbl}</span></div>`).join('')}
            </div>
          </div>
        </div>`;
    }
    if (kind === 'dataviz') {
      const vals = [34, 24, 18, 14, 10];
      let offset = 0;
      const segs = vals.map((v, i) => {
        const dash = `${(v * 2.51).toFixed(1)} 251.2`;
        const doff = (-offset * 2.51).toFixed(1);
        offset += v;
        return `<circle cx="60" cy="60" r="40" fill="none" stroke="${esc(viz[i % viz.length])}" stroke-width="18" stroke-dasharray="${dash}" stroke-dashoffset="${doff}" />`;
      }).join('');
      return `
        <div class="ts-pv-content ts-pv-pad ts-pv-split">
          <div class="${cardCls}" style="display:flex;align-items:center;justify-content:center;gap:22px;padding:18px">
            <svg viewBox="0 0 120 120" width="150" height="150" style="transform:rotate(-90deg)">${segs}</svg>
            <div class="ts-pv-legend">
              ${['Design', 'Strategy', 'Research', 'Systems', 'QA'].map((l, i) => `<div><i style="background:${esc(viz[i % viz.length])}"></i><span>${l}</span><b>${vals[i]}%</b></div>`).join('')}
            </div>
          </div>
          <div class="${cardCls}" style="padding:18px">
            <div class="ts-pv-card-title">Quarterly Trend</div>
            <svg viewBox="0 0 280 120" width="100%" height="130" aria-hidden="true">
              <polyline fill="none" stroke="${esc(viz[0])}" stroke-width="4" stroke-linecap="round" points="10,96 70,74 130,82 190,38 265,22" />
              <polyline fill="none" stroke="${esc(viz[1])}" stroke-width="3" stroke-dasharray="6 5" points="10,104 70,92 130,70 190,58 265,44" />
            </svg>
            <div class="ts-pv-caption">All 6 chart colors check contrast against Surface.</div>
          </div>
        </div>`;
    }
    if (kind === 'cards') {
      return `
        <div class="ts-pv-content ts-pv-pad">
          <div class="ts-pv-kicker">Interactive Components</div>
          <h2 class="ts-pv-h2">Cards, Controls &amp; States</h2>
          <div class="ts-pv-cards-3">
            ${[
              ['Discovery', 'Map goals and audience context cleanly.', 'Start'],
              ['Design System', 'Pair palette harmonies with crisp geometry.', 'Inspect'],
              ['Publish', 'Export self-contained offline HTML decks.', 'Export'],
            ].map(([h, p, b], idx) => `
              <div class="${cardCls}">
                <div class="ts-pv-card-idx ts-pv-mono">0${idx + 1}</div>
                <div class="ts-pv-card-title">${h}</div>
                <p class="ts-pv-body">${p}</p>
                <button type="button" class="${btnCls}" style="margin-top:auto">${b}</button>
              </div>`).join('')}
          </div>
        </div>`;
    }
    if (kind === 'table') {
      return `
        <div class="ts-pv-content ts-pv-pad">
          <div class="ts-pv-kicker">Structured Data</div>
          <h2 class="ts-pv-h2">Theme-styled Comparison Table</h2>
          <div class="${cardCls}" style="padding:0;overflow:hidden">
            <table class="ts-pv-table">
              <thead>
                <tr><th>Token Group</th><th>Role</th><th>Coverage</th><th style="text-align:right">Status</th></tr>
              </thead>
              <tbody>
                <tr><td>Core Palette</td><td>Surface, Ink, Accent, Border</td><td class="ts-pv-mono">4 tokens</td><td style="text-align:right;color:var(--theme-success);font-weight:700">Synced</td></tr>
                <tr><td>Semantic States</td><td>Success, Warning, Danger</td><td class="ts-pv-mono">3 tokens</td><td style="text-align:right;color:var(--theme-success);font-weight:700">AA+</td></tr>
                <tr><td>Data Series</td><td>Charts &amp; Diagrams</td><td class="ts-pv-mono">6 colors</td><td style="text-align:right;color:var(--theme-warning);font-weight:700">Auto</td></tr>
                <tr><td>Layout Grid</td><td>Editor-only Guides</td><td class="ts-pv-mono">5 modes</td><td style="text-align:right" class="ts-pv-mono">Hidden in Export</td></tr>
              </tbody>
            </table>
          </div>
        </div>`;
    }
    // Default: Title slide
    return `
      <div class="ts-pv-content ts-pv-title-layout ts-pv-pad">
        <div class="ts-pv-kicker">Presentation Theme Preview</div>
        <h1 class="ts-pv-h1">${esc(t.name || 'Untitled Theme')}</h1>
        <p class="ts-pv-subtitle">Create expressive visual identities with balanced colors, layered SVG decorations, offline typography, and calm ambient motion.</p>
        <div class="ts-pv-row-actions">
          <button type="button" class="${btnCls}">Get Started</button>
          <span class="ts-pv-mono ts-pv-meta">${esc(String(t.tokens.surface || '').toUpperCase())} · ${esc(String(t.tokens.ink || '').toUpperCase())} · ${esc(String(t.tokens.accent || '').toUpperCase())}</span>
        </div>
      </div>`;
  }

  function renderPreview() {
    if (!previewStage || !state.draft) return;
    const t = state.draft;
    previewStage.dataset.previewSlide = state.previewSlide;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const motionActive = state.animatedMode && state.playing && !reduced;
    previewStage.dataset.motionPaused = motionActive ? '0' : '1';
    previewStage.dataset.staticPreview = state.animatedMode ? '0' : '1';

    // Ensure preview foreground slot exists
    let fg = previewStage.querySelector('.ts-pv-fg');
    if (!fg) {
      fg = document.createElement('div');
      fg.className = 'ts-pv-fg';
      previewStage.appendChild(fg);
    }
    fg.innerHTML = buildSlidePreviewMarkup(state.previewSlide, t);

    // Apply the exact same shared renderer used by #artboard, thumbnails & exports
    applyPresentationLayers(previewStage, t, {
      scopeId: 'ts-preview',
      includeLayoutGrid: true,
      allowMotion: state.animatedMode && !reduced,
      motionPaused: !state.playing,
    });
  }

  /* ----------------------------------------------------------------------
     INSPECTOR RENDERERS (7 SECTIONS, PROGRESSIVE DISCLOSURE)
     ---------------------------------------------------------------------- */

  function renderColorsInspector(t) {
    const contrast = TSH.checkThemeContrast(t.tokens);
    const lockedSet = new Set(t.lockedTokens || []);
    const palettes = loadSavedPalettes();
    const failing = contrast.filter((c) => c.ratio < c.target);

    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Primary Color &amp; Harmony</div>
        <div class="ts-row">
          <label class="ts-field-lbl" for="ts-primary-color">Primary Accent</label>
          <div class="ts-color-chip">
            <input type="color" id="ts-primary-color" value="${esc(t.tokens.accent)}" />
            <span class="ts-mono">${esc(t.tokens.accent)}</span>
          </div>
        </div>
        <div class="ts-seg ts-seg-wrap ts-seg-2col" style="margin-top:6px">
          ${[
            ['auto', 'Auto'],
            ['complementary', 'Complementary'],
            ['analogous', 'Analogous'],
            ['monochromatic', 'Monochromatic'],
          ].map(([m, lbl]) => `<button type="button" class="ts-seg-btn${state.harmonyMode === m ? ' is-active' : ''}" data-harmony-mode="${m}">${lbl}</button>`).join('')}
        </div>
        <div class="ts-row" style="margin-top:8px">
          <button type="button" id="ts-btn-gen-harmony" class="ts-btn ts-btn-primary" style="flex:1">Generate Supporting Palette</button>
          <button type="button" id="ts-btn-unlock-all" class="ts-btn" title="Unlock and auto-balance all tokens">Reset Auto</button>
        </div>
        <p class="ts-hint">Manually edited tokens are locked automatically so palette generation never overwrites your choices.</p>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Core Colors</div>
        <div class="ts-token-grid">
          ${TOKEN_META.filter(([k]) => CORE_TOKEN_KEYS.has(k)).map(([k, lbl, desc]) => renderTokenRow(t, k, lbl, desc, lockedSet.has(k))).join('')}
        </div>
      </div>

      <details class="ts-details">
        <summary>All 16 Semantic Tokens</summary>
        <div class="ts-token-grid" style="margin-top:8px">
          ${TOKEN_META.map(([k, lbl, desc]) => renderTokenRow(t, k, lbl, desc, lockedSet.has(k), 'ts-tok-all-')).join('')}
        </div>
      </details>

      <div class="ts-sec">
        <div class="ts-sec-label">Contrast &amp; Readability ${failing.length ? `(${failing.length} to review)` : '(All Pass)'}</div>
        <div class="ts-contrast-list">
          ${contrast.slice(0, 5).map((c) => `
            <div class="ts-contrast-row ${c.ratio < c.target ? 'is-fail is-low' : 'is-pass'}">
              <div class="ts-contrast-top">
                <span>${esc(c.label)}</span>
                <b class="ts-mono">${c.ratio.toFixed(2)}:1 · ${c.grade}</b>
              </div>
              ${c.ratio < c.target ? `<div class="ts-contrast-tip">${esc(c.recommendation)}</div>` : ''}
            </div>`).join('')}
        </div>
        <details class="ts-details" style="margin-top:6px">
          <summary>Show all contrast checks</summary>
          <div class="ts-contrast-list" style="margin-top:6px">
            ${contrast.slice(5).map((c) => `
              <div class="ts-contrast-row ${c.ratio < c.target ? 'is-fail is-low' : 'is-pass'}">
                <div class="ts-contrast-top"><span>${esc(c.label)}</span><b class="ts-mono">${c.ratio.toFixed(2)}:1 · ${c.grade}</b></div>
                ${c.ratio < c.target ? `<div class="ts-contrast-tip">${esc(c.recommendation)}</div>` : ''}
              </div>`).join('')}
          </div>
        </details>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Saved Color Palettes</div>
        <div class="ts-row">
          <input id="ts-palette-name" type="text" class="ts-input" placeholder="Palette name..." maxlength="40" />
          <button type="button" id="ts-btn-save-palette" class="ts-btn">Save</button>
        </div>
        <div id="ts-saved-palettes" class="ts-pal-list">
          ${palettes.length ? palettes.map((p, i) => `
            <div class="ts-saved-row">
              <button type="button" class="ts-saved-open" data-apply-pal="${i}">
                <span class="ts-saved-name">${esc(p.name)}</span>
                <span class="ts-swatches">
                  <i style="background:${esc(p.tokens.surface)}"></i>
                  <i style="background:${esc(p.tokens.ink)}"></i>
                  <i style="background:${esc(p.tokens.accent)}"></i>
                </span>
              </button>
              <button type="button" class="ts-saved-del" data-del-pal="${i}" title="Delete palette">×</button>
            </div>`).join('') : '<div class="ts-muted-note">Save favorite color combinations to reuse across themes.</div>'}
        </div>
      </div>
    `;
  }

  function renderTokenRow(t, key, label, desc, locked, idPrefix = 'ts-tok-') {
    const inputId = `${idPrefix}${key}`;
    return `
      <div class="ts-token-row${locked ? ' is-locked' : ''}">
        <label class="ts-token-info" for="${inputId}">
          <span class="ts-token-name">${esc(label)}${locked ? ' <em class="ts-lock-tag">Locked</em>' : ''}</span>
          <span class="ts-token-desc">${esc(desc)}</span>
        </label>
        <div class="ts-token-ctrl">
          <input type="color" id="${inputId}" data-ts-token="${key}" value="${esc(t.tokens[key])}" />
          ${locked ? `<button type="button" class="ts-mini-btn" data-ts-unlock="${key}" title="Reset ${esc(label)} to auto">↺</button>` : ''}
        </div>
      </div>`;
  }

  function renderCanvasInspector(t) {
    const c = t.canvas;
    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Canvas Background Mode</div>
        <div class="ts-seg">
          ${[['solid', 'Solid'], ['gradient', 'Gradient'], ['image', 'Image']].map(([m, l]) =>
            `<button type="button" class="ts-seg-btn${c.mode === m ? ' is-active' : ''}" data-canvas-mode="${m}">${l}</button>`
          ).join('')}
        </div>
      </div>

      ${c.mode === 'solid' ? `
        <div class="ts-sec ts-sec-divider">
          <div class="ts-sec-label">Solid Background</div>
          <label class="ts-field"><span>Color Link</span>${buildRoleSelect('data-cv-solid-role', c.solidRole || 'surface')}</label>
          <div class="ts-row ts-row-between">
            <label class="ts-field-lbl" for="ts-cv-solid">Custom Color</label>
            <div class="ts-color-chip">
              <input type="color" id="ts-cv-solid" value="${esc(c.solidColor)}" />
              <span class="ts-mono">${esc(c.solidColor)}</span>
            </div>
          </div>
        </div>` : ''}

      ${c.mode === 'gradient' ? `
        <div class="ts-sec">
          <div class="ts-sec-label">Gradient Settings</div>
          <div class="ts-seg">
            <button type="button" class="ts-seg-btn${c.gradientType === 'linear' ? ' is-active' : ''}" data-cv-gtype="linear">Linear</button>
            <button type="button" class="ts-seg-btn${c.gradientType === 'radial' ? ' is-active' : ''}" data-cv-gtype="radial">Radial</button>
          </div>
          ${c.gradientType === 'linear' ? renderSlider('ts-cv-angle', 'Direction', c.angle, 0, 360, 1, '°') : `
            ${renderSlider('ts-cv-px', 'Center X', c.posX, 0, 100, 1, '%')}
            ${renderSlider('ts-cv-py', 'Center Y', c.posY, 0, 100, 1, '%')}
          `}
          ${renderSlider('ts-cv-intensity', 'Intensity', c.intensity, 10, 100, 1, '%')}
          <div class="ts-sec-label" style="margin-top:12px">Color Stops</div>
          <div class="ts-stops-list">
            ${c.stops.map((s, idx) => `
              <div class="ts-stop-row">
                <input type="color" data-cv-stop-color="${idx}" value="${esc(s.color)}" />
                <input type="range" min="0" max="100" value="${s.pos}" data-cv-stop-pos="${idx}" aria-label="Stop ${idx + 1} position" />
                <span class="ts-mono">${s.pos}%</span>
                ${c.stops.length > 2 ? `<button type="button" class="ts-mini-btn" data-cv-stop-del="${idx}" title="Remove stop">×</button>` : ''}
              </div>`).join('')}
          </div>
          ${c.stops.length < 6 ? '<button type="button" id="ts-cv-stop-add" class="ts-btn" style="width:100%;margin-top:6px">Add Color Stop</button>' : ''}
        </div>` : ''}

      ${c.mode === 'image' ? `
        <div class="ts-sec">
          <div class="ts-sec-label">Background Image</div>
          <div class="ts-row">
            <button type="button" id="ts-cv-img-upload" class="ts-btn ts-btn-primary" style="flex:1">Upload Raster Image</button>
            ${c.imageUrl ? '<button type="button" id="ts-cv-img-clear" class="ts-btn">Remove</button>' : ''}
            <input type="file" id="ts-cv-img-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden />
          </div>
          <p class="ts-hint">PNG, JPEG, WebP, or GIF up to 5 MB. Automatically optimized and embedded in standalone HTML exports.</p>
          <div id="ts-cv-img-error" class="ts-error" hidden></div>
          <div class="ts-seg" style="margin-top:8px">
            <button type="button" class="ts-seg-btn${c.fit === 'cover' ? ' is-active' : ''}" data-cv-fit="cover">Cover</button>
            <button type="button" class="ts-seg-btn${c.fit === 'contain' ? ' is-active' : ''}" data-cv-fit="contain">Contain</button>
          </div>
          ${renderSlider('ts-cv-img-x', 'Position X', c.imagePosX, 0, 100, 1, '%')}
          ${renderSlider('ts-cv-img-y', 'Position Y', c.imagePosY, 0, 100, 1, '%')}
          <details class="ts-details" open style="margin-top:8px">
            <summary>Overlay &amp; Blur</summary>
            <div class="ts-row ts-row-between" style="margin-top:6px">
              <label class="ts-field-lbl" for="ts-cv-ov-col">Overlay Color</label>
              <div class="ts-color-chip">
                <input type="color" id="ts-cv-ov-col" value="${esc(c.overlayColor)}" />
                <span class="ts-mono">${esc(c.overlayColor)}</span>
              </div>
            </div>
            ${renderSlider('ts-cv-ov-op', 'Overlay Opacity', c.overlayOpacity, 0, 100, 1, '%')}
            ${renderSlider('ts-cv-blur', 'Image Blur', c.blur, 0, 24, 1, 'px')}
          </details>
        </div>` : ''}
    `;
  }

  function renderPatternsInspector(t) {
    const p = PH.normalizeCustomPattern(t.customPattern || { color: t.tokens.ink });
    const g = PH.normalizeLayoutGrid(t.layoutGrid);
    const activeKind = t.pattern === 'solid' ? 'none' : t.pattern === 'custom' ? p.kind : (PH.legacyPatternToCustomConfig(t.pattern, t.tokens.ink, t.tokens.accent)?.kind || 'dots');

    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Canvas Patterns</div>
        <div class="ts-pat-grid">
          <button type="button" class="ts-pat-card${activeKind === 'none' ? ' is-active' : ''}" data-pat-kind="none">
            <span class="ts-pat-thumb" style="background:${esc(t.tokens.surface)}"></span>
            <span>None</span>
          </button>
          ${PH.CUSTOM_PATTERN_KINDS.map((kind) => {
            const css = PH.buildCustomPatternCss({ kind, color: t.tokens.ink, opacity: 44, size: 16, weight: 1.4, angle: kind === 'stripes' ? 45 : 0 });
            const safeBgImg = esc(css.backgroundImage);
            const bgCss = `background-color:${esc(t.tokens.surface)};background-image:${safeBgImg};background-size:${esc(css.backgroundSize)};`;
            return `<button type="button" class="ts-pat-card${activeKind === kind ? ' is-active' : ''}" data-pat-kind="${kind}">
              <span class="ts-pat-thumb" style="${bgCss}"></span>
              <span>${esc(PH.PATTERN_LABELS[kind] || kind)}</span>
            </button>`;
          }).join('')}
        </div>
      </div>

      ${activeKind !== 'none' ? `
        <div class="ts-sec ts-sec-divider">
          <div class="ts-sec-label">Pattern Customization</div>
          <div class="ts-row ts-row-between">
            <label class="ts-field-lbl" for="ts-pat-color">Color</label>
            <div class="ts-color-chip">
              <input type="color" id="ts-pat-color" value="${esc(p.color)}" />
              <span class="ts-mono">${esc(p.color)}</span>
            </div>
          </div>
          ${renderSlider('ts-pat-opacity', 'Opacity', p.opacity, 4, 50, 1, '%')}
          ${renderSlider('ts-pat-size', 'Size', p.size, 12, 80, 1, 'px')}
          ${renderSlider('ts-pat-spacing', 'Spacing', p.spacing ?? 0, 0, 64, 1, 'px')}
          ${renderSlider('ts-pat-angle', 'Rotation', p.angle, 0, 180, 5, '°')}
          ${renderSlider('ts-pat-weight', 'Thickness', p.weight, 1, 8, 0.5, 'px')}
        </div>` : ''}

      <div class="ts-sec ts-sec-divider">
        <div class="ts-row">
          <span class="ts-sec-label" style="margin:0">Editor Layout Grid</span>
          <label class="ts-toggle"><input type="checkbox" id="ts-grid-enabled"${g.enabled ? ' checked' : ''} /><span>Show</span></label>
        </div>
        <p class="ts-hint">Guides appear inside the editor and preview only — never in exported presentations.</p>
        <div class="ts-seg ts-seg-wrap" style="margin-top:6px">
          ${PH.LAYOUT_GRID_KINDS.map((k) => `<button type="button" class="ts-seg-btn${g.kind === k ? ' is-active' : ''}" data-grid-kind="${k}">${k.charAt(0).toUpperCase() + k.slice(1)}</button>`).join('')}
        </div>
        ${renderSlider('ts-grid-spacing', 'Spacing', g.spacing, 12, 160, 4, 'px')}
        ${g.kind === 'columns' ? renderSlider('ts-grid-cols', 'Columns', g.columns, 2, 24, 1, '') : ''}
        <details class="ts-details" style="margin-top:6px">
          <summary>Guide Appearance</summary>
          <div class="ts-row ts-row-between" style="margin-top:6px">
            <label class="ts-field-lbl" for="ts-grid-color">Guide Color</label>
            <div class="ts-color-chip">
              <input type="color" id="ts-grid-color" value="${esc(g.color)}" />
              <span class="ts-mono">${esc(g.color)}</span>
            </div>
          </div>
          ${renderSlider('ts-grid-opacity', 'Opacity', g.opacity, 4, 80, 2, '%')}
        </details>
      </div>
    `;
  }

  function renderDecorationsInspector(t) {
    const layers = t.decorations || [];
    const sel = layers.find((l) => l.id === state.selectedDecorId) || null;
    const catShapes = TSH.DECOR_LIBRARY.filter((m) => m.category === state.decorCategory);

    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Ready-Made Compositions</div>
        <div class="ts-comp-grid">
          ${TSH.DECOR_COMPOSITIONS.map((comp) => `
            <button type="button" class="ts-comp-btn" data-comp-id="${esc(comp.id)}" title="${esc(comp.description)}">${esc(comp.name)}</button>
          `).join('')}
        </div>
        <p class="ts-hint">Compositions create editable, unlocked layers behind slide content.</p>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Add Decorative Shape</div>
        <div class="ts-seg ts-seg-wrap">
          ${TSH.DECOR_CATEGORIES.map((cat) => `<button type="button" class="ts-seg-btn${state.decorCategory === cat ? ' is-active' : ''}" data-decor-cat="${cat}">${cat.charAt(0).toUpperCase() + cat.slice(1)}</button>`).join('')}
        </div>
        <div class="ts-shape-grid" style="margin-top:8px">
          ${catShapes.map((m) => `<button type="button" class="ts-shape-btn" data-add-decor="${m.shape}">${esc(m.label)}</button>`).join('')}
        </div>
      </div>

      <div class="ts-sec">
        <div class="ts-row">
          <span class="ts-sec-label" style="margin:0">Layers (${layers.length})</span>
          ${layers.length ? '<button type="button" id="ts-decor-clear" class="ts-mini-btn">Clear</button>' : ''}
        </div>
        <div class="ts-layer-list">
          ${layers.length ? [...layers].reverse().map((l) => {
            const realIdx = layers.findIndex((x) => x.id === l.id);
            return `
              <div class="ts-layer-row${sel && sel.id === l.id ? ' is-active' : ''}" data-select-decor="${esc(l.id)}">
                <button type="button" class="ts-layer-name" data-select-decor="${esc(l.id)}">${esc(l.label)}</button>
                <div class="ts-layer-acts">
                  <button type="button" class="ts-mini-btn" data-decor-up="${realIdx}" title="Move forward"${realIdx === layers.length - 1 ? ' disabled' : ''}>↑</button>
                  <button type="button" class="ts-mini-btn" data-decor-dn="${realIdx}" title="Move backward"${realIdx === 0 ? ' disabled' : ''}>↓</button>
                  <button type="button" class="ts-mini-btn" data-decor-vis="${esc(l.id)}" title="${l.visible ? 'Hide' : 'Show'}">${l.visible ? '●' : '○'}</button>
                  <button type="button" class="ts-mini-btn" data-decor-lock="${esc(l.id)}" title="${l.locked ? 'Unlock' : 'Lock'}">${l.locked ? 'L' : 'U'}</button>
                  <button type="button" class="ts-mini-btn" data-decor-dup="${esc(l.id)}" title="Duplicate">+</button>
                  <button type="button" class="ts-mini-btn" data-decor-del="${esc(l.id)}" title="Delete">×</button>
                </div>
              </div>`;
          }).join('') : '<div class="ts-muted-note">No decoration layers yet. Add a shape or choose a composition above.</div>'}
        </div>
      </div>

      ${sel ? `
        <div class="ts-sec ts-sec-divider">
          <div class="ts-sec-label">Edit Layer: ${esc(sel.label)}</div>
          ${sel.locked ? '<div class="ts-hint">This layer is locked. Click L in the layer list to unlock editing.</div>' : `
            <label class="ts-field"><span>Layer Name</span><input type="text" id="ts-dl-label" class="ts-input" value="${esc(sel.label)}" maxlength="60" /></label>
            <div class="ts-row-2">
              ${renderSlider('ts-dl-x', 'X %', sel.x, -40, 140, 1, '%')}
              ${renderSlider('ts-dl-y', 'Y %', sel.y, -40, 140, 1, '%')}
            </div>
            <div class="ts-row-2">
              ${renderSlider('ts-dl-w', 'Width %', sel.w, 2, 180, 1, '%')}
              ${renderSlider('ts-dl-h', 'Height %', sel.h, 2, 180, 1, '%')}
            </div>
            ${renderSlider('ts-dl-rot', 'Rotation', sel.rotation, -180, 180, 1, '°')}
            ${renderSlider('ts-dl-op', 'Opacity', sel.opacity, 0, 100, 1, '%')}
            ${renderSlider('ts-dl-blur', 'Blur', sel.blur, 0, 80, 1, 'px')}
            <div class="ts-sec-label" style="margin-top:8px">Fill &amp; Gradient</div>
            <div class="ts-seg">
              ${[['solid', 'Solid'], ['linear', 'Linear'], ['radial', 'Radial']].map(([m, l]) =>
                `<button type="button" class="ts-seg-btn${sel.fillMode === m ? ' is-active' : ''}" data-dl-fill="${m}">${l}</button>`
              ).join('')}
            </div>
            ${sel.fillMode === 'solid' ? `
              <div class="ts-row" style="margin-top:6px">
                ${buildRoleSelect('data-dl-role', sel.colorRole || 'fixed')}
                <input type="color" id="ts-dl-color" value="${esc(sel.color)}" />
              </div>` : `
              ${sel.fillMode === 'linear' ? renderSlider('ts-dl-gangle', 'Angle', sel.gradient.angle, 0, 360, 5, '°') : ''}
              <div class="ts-stops-list" style="margin-top:6px">
                ${sel.gradient.stops.map((s, idx) => `
                  <div class="ts-stop-row">
                    <input type="color" data-dl-stop-col="${idx}" value="${esc(s.color)}" />
                    <input type="range" min="0" max="100" value="${s.pos}" data-dl-stop-pos="${idx}" />
                    <span class="ts-mono">${s.pos}%</span>
                    ${sel.gradient.stops.length > 2 ? `<button type="button" class="ts-mini-btn" data-dl-stop-del="${idx}">×</button>` : ''}
                  </div>`).join('')}
              </div>
              ${sel.gradient.stops.length < 4 ? '<button type="button" id="ts-dl-stop-add" class="ts-btn" style="width:100%;margin-top:4px">Add Gradient Stop</button>' : ''}
            `}
              <details class="ts-details" id="ts-details-shape-anim" style="margin-top:8px"${state.shapeAnimOpen || (sel.animation?.preset && sel.animation.preset !== 'none') ? ' open' : ''}>
                <summary>Shape &amp; Layer Animation</summary>
                ${['polygon', 'star'].includes(sel.shape) ? renderSlider('ts-dl-points', 'Points', sel.shapeConfig.points || 5, 3, 12, 1, '') : ''}
                ${sel.shape === 'star' ? renderSlider('ts-dl-inner', 'Inner Ratio', Math.round((sel.shapeConfig.innerRatio || 0.46) * 100), 15, 85, 1, '%') : ''}
                ${['ring', 'arc', 'line', 'corner-ornament', 'border-frame'].includes(sel.shape) ? renderSlider('ts-dl-stroke', 'Stroke Width', sel.shapeConfig.strokeWidth || 4, 1, 28, 1, 'px') : ''}
                ${sel.shape === 'arc' ? renderSlider('ts-dl-sweep', 'Arc Sweep', sel.shapeConfig.sweep || 220, 30, 350, 5, '°') : ''}
                ${['particles', 'constellation'].includes(sel.shape) ? renderSlider('ts-dl-count', 'Count', sel.shapeConfig.count || 16, 4, 48, 1, '') : ''}
                <label class="ts-field" style="margin-top:6px">
                  <span>Layer Animation</span>
                  <select id="ts-dl-anim" class="ts-input">
                    ${['none', 'float', 'pulse', 'spin', 'twinkle', 'drift'].map((p) => `<option value="${p}"${(sel.animation?.preset || 'none') === p ? ' selected' : ''}>${p.charAt(0).toUpperCase() + p.slice(1)}</option>`).join('')}
                  </select>
                </label>
                ${(sel.animation?.preset && sel.animation.preset !== 'none') ? `
                  ${renderSlider('ts-dl-anim-dur', 'Duration', Math.round(sel.animation?.duration || 8), 2, 30, 1, 's')}
                  ${renderSlider('ts-dl-anim-delay', 'Delay', Math.round(sel.animation?.delay || 0), 0, 10, 1, 's')}
                ` : ''}
                <p class="ts-hint" style="margin-top:4px">Respects Static/Animated preview, Pause, and reduced-motion preferences.</p>
              </details>
          `}
        </div>` : ''}
    `;
  }

  function renderMotionInspector(t) {
    const m = t.motion;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return `
      <div class="ts-sec">
        <div class="ts-row">
          <span class="ts-sec-label" style="margin:0">Ambient Motion</span>
          <label class="ts-toggle"><input type="checkbox" id="ts-mot-enabled"${m.enabled ? ' checked' : ''} /><span>Enabled</span></label>
        </div>
        ${reduced ? '<p class="ts-hint">Your device prefers reduced motion, so live animations automatically stay paused.</p>' : ''}
        <div class="ts-motion-grid" style="margin-top:8px">
          ${TSH.MOTION_PRESETS.filter((p) => p !== 'none').map((preset) => `
            <button type="button" class="ts-comp-btn${m.preset === preset ? ' is-active' : ''}" data-motion-preset="${preset}">${esc(TSH.MOTION_PRESET_LABELS[preset])}</button>
          `).join('')}
        </div>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Playback</div>
        <div class="ts-seg">
          <button type="button" class="ts-seg-btn${state.animatedMode && state.playing ? ' is-active' : ''}" id="ts-mot-play">Play</button>
          <button type="button" class="ts-seg-btn${state.animatedMode && !state.playing ? ' is-active' : ''}" id="ts-mot-pause">Pause</button>
          <button type="button" class="ts-seg-btn${!state.animatedMode ? ' is-active' : ''}" id="ts-mot-static">Static</button>
        </div>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Motion Tuning</div>
        ${renderSlider('ts-mot-speed', 'Speed', m.speed, 0.25, 3, 0.05, '×')}
        ${renderSlider('ts-mot-intensity', 'Intensity', m.intensity, 0, 100, 1, '%')}
        ${renderSlider('ts-mot-duration', 'Cycle Duration', m.duration, 2, 40, 1, 's')}
        <div class="ts-row-2" style="margin-top:4px">
          <label class="ts-field"><span>Direction</span>
            <select id="ts-mot-dir" class="ts-input">
              ${['normal', 'reverse', 'alternate'].map((d) => `<option value="${d}"${m.direction === d ? ' selected' : ''}>${d.charAt(0).toUpperCase() + d.slice(1)}</option>`).join('')}
            </select>
          </label>
          <label class="ts-field"><span>Style</span>
            <select id="ts-mot-style" class="ts-input">
              ${['smooth', 'linear', 'stepped'].map((s) => `<option value="${s}"${m.style === s ? ' selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join('')}
            </select>
          </label>
        </div>
      </div>
    `;
  }

  function renderTypographyInspector(t) {
    const ty = t.typography;
    const fontOpts = (val, kinds) =>
      TSH.FONT_REGISTRY.filter((f) => kinds.includes(f.kind))
        .map((f) => `<option value="${f.id}"${val === f.id ? ' selected' : ''}>${esc(f.label)}</option>`)
        .join('');
    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Font Combinations</div>
        <div class="ts-comp-grid">
          ${TSH.FONT_COMBO_PRESETS.map((c) => `
            <button type="button" class="ts-comp-btn${ty.headingFont === c.headingFont && ty.bodyFont === c.bodyFont ? ' is-active' : ''}" data-font-combo="${c.id}">${esc(c.name)}</button>
          `).join('')}
        </div>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Families</div>
        <label class="ts-field"><span>Heading Font</span><select id="ts-ty-hfont" class="ts-input">${fontOpts(ty.headingFont, ['sans', 'serif'])}</select></label>
        <label class="ts-field"><span>Body Font</span><select id="ts-ty-bfont" class="ts-input">${fontOpts(ty.bodyFont, ['sans', 'serif'])}</select></label>
        <label class="ts-field"><span>Monospace Font</span><select id="ts-ty-mfont" class="ts-input">${fontOpts(ty.monoFont, ['mono'])}</select></label>
      </div>

      <div class="ts-sec">
        <div class="ts-sec-label">Specimen</div>
        <div class="ts-specimen" style="background:${esc(t.tokens.surface)};color:${esc(t.tokens.ink)};border:1px solid ${esc(t.tokens.border)}">
          <div style="font-family:${esc(TSH.resolveFontFamily(ty.headingFont, 'sans'))};font-weight:${ty.headingWeight};font-size:${Math.round(22 * ty.headingScale)}px;letter-spacing:${ty.letterSpacing}em;line-height:1.15">Clarity scales every slide.</div>
          <p style="font-family:${esc(TSH.resolveFontFamily(ty.bodyFont, 'sans'))};font-weight:${ty.bodyWeight};font-size:${Math.round(13 * ty.bodyScale)}px;line-height:${ty.lineHeight};margin:6px 0">Balanced offline typography keeps decks crisp anywhere.</p>
          <div style="font-family:${esc(TSH.resolveFontFamily(ty.monoFont, 'mono'))};font-size:11px;opacity:.8">01 · 1280×720 · 4.5:1 AA</div>
        </div>
      </div>

      <details class="ts-details" open>
        <summary>Weights, Scale &amp; Spacing</summary>
        ${renderSlider('ts-ty-hw', 'Heading Weight', ty.headingWeight, 400, 800, 100, '')}
        ${renderSlider('ts-ty-bw', 'Body Weight', ty.bodyWeight, 400, 700, 100, '')}
        ${renderSlider('ts-ty-hs', 'Heading Scale', ty.headingScale, 0.75, 1.5, 0.05, '×')}
        ${renderSlider('ts-ty-bs', 'Body Scale', ty.bodyScale, 0.8, 1.35, 0.05, '×')}
        ${renderSlider('ts-ty-lh', 'Line Height', ty.lineHeight, 1.1, 2.0, 0.05, '')}
        ${renderSlider('ts-ty-ls', 'Letter Spacing', ty.letterSpacing, -0.05, 0.15, 0.01, 'em')}
      </details>
    `;
  }

  function renderGeometryInspector(t) {
    const g = t.geometry;
    return `
      <div class="ts-sec">
        <div class="ts-sec-label">Shape &amp; Elevation</div>
        ${renderSlider('ts-geo-rad', 'Corner Radius', g.radius, 0, 48, 1, 'px')}
        ${renderSlider('ts-geo-bw', 'Border Thickness', g.borderWidth, 0, 4, 0.5, 'px')}
        <div class="ts-sec-label" style="margin-top:8px">Shadow Style</div>
        <div class="ts-seg">
          ${[['none', 'None'], ['crisp', 'Crisp'], ['soft', 'Soft'], ['layered', 'Layered']].map(([s, l]) =>
            `<button type="button" class="ts-seg-btn${g.shadowStyle === s ? ' is-active' : ''}" data-geo-shadow="${s}">${l}</button>`
          ).join('')}
        </div>
        ${g.shadowStyle !== 'none' ? renderSlider('ts-geo-si', 'Shadow Intensity', g.shadowIntensity, 0, 100, 5, '%') : ''}
      </div>

      <div class="ts-sec ts-sec-divider">
        <div class="ts-sec-label">Component Defaults</div>
        <label class="ts-field"><span>Card Appearance</span>
          <select id="ts-geo-card" class="ts-input">
            ${['bordered', 'elevated', 'soft', 'flat'].map((v) => `<option value="${v}"${g.cardStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}
          </select>
        </label>
        <label class="ts-field"><span>Button Appearance</span>
          <select id="ts-geo-btn" class="ts-input">
            ${['brutal', 'solid', 'outline', 'soft'].map((v) => `<option value="${v}"${g.buttonStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}
          </select>
        </label>
        <label class="ts-field"><span>Input Appearance</span>
          <select id="ts-geo-inp" class="ts-input">
            ${['bordered', 'filled', 'underline'].map((v) => `<option value="${v}"${g.inputStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}
          </select>
        </label>
        <label class="ts-field"><span>Divider Style</span>
          <select id="ts-geo-div" class="ts-input">
            ${['solid', 'dashed', 'dotted', 'none'].map((v) => `<option value="${v}"${g.dividerStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}
          </select>
        </label>
        ${renderSlider('ts-geo-sp', 'Spacing Scale', g.spacingScale, 0.75, 1.4, 0.05, '×')}
      </div>
    `;
  }

  function renderSlider(id, label, value, min, max, step, unit) {
    return `
      <label class="ts-slider-field" for="${id}">
        <span class="ts-slider-top"><span>${esc(label)}</span><b class="ts-mono" id="${id}-val">${value}${esc(unit)}</b></span>
        <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
      </label>`;
  }

  function bindRange(id, unit, onInput, onChange) {
    const el = document.getElementById(id);
    const valEl = document.getElementById(`${id}-val`);
    if (!el) return;
    el.addEventListener('input', () => {
      const v = Number(el.value);
      if (valEl) valEl.textContent = `${v}${unit}`;
      onInput(v);
    });
    el.addEventListener('change', () => {
      onChange(Number(el.value));
    });
  }

  function renderInspector() {
    if (!inspectorBody || !state.draft) return;
    const t = state.draft;
    let html = '';
    if (state.section === 'colors') html = renderColorsInspector(t);
    else if (state.section === 'canvas') html = renderCanvasInspector(t);
    else if (state.section === 'patterns') html = renderPatternsInspector(t);
    else if (state.section === 'decorations') html = renderDecorationsInspector(t);
    else if (state.section === 'motion') html = renderMotionInspector(t);
    else if (state.section === 'typography') html = renderTypographyInspector(t);
    else if (state.section === 'geometry') html = renderGeometryInspector(t);
    inspectorBody.innerHTML = html;
    bindInspectorHandlers();
  }

  function bindInspectorHandlers() {
    const t = state.draft;
    if (!t) return;

    // COLORS
    inspectorBody.querySelectorAll('[data-harmony-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.harmonyMode = btn.dataset.harmonyMode;
        renderInspector();
      });
    });
    document.getElementById('ts-primary-color')?.addEventListener('input', (e) => {
      mutateDraft((d) => { Object.assign(d, TSH.applyTokenWithLock(d, 'accent', e.target.value)); }, { commit: false, rerenderInspector: false });
    });
    document.getElementById('ts-primary-color')?.addEventListener('change', (e) => {
      mutateDraft((d) => { Object.assign(d, TSH.applyTokenWithLock(d, 'accent', e.target.value)); });
    });
    document.getElementById('ts-btn-gen-harmony')?.addEventListener('click', () => {
      mutateDraft((d) => {
        const primary = document.getElementById('ts-primary-color')?.value || d.tokens.accent;
        // Temporarily keep accent synced with selected primary while honoring other locked tokens
        const gen = TSH.regenerateUnlockedTokens(d, state.harmonyMode, primary);
        Object.assign(d, gen);
      });
      setStatus(`Generated ${state.harmonyMode} palette (locked colors preserved).`);
    });
    document.getElementById('ts-btn-unlock-all')?.addEventListener('click', () => {
      mutateDraft((d) => {
        d.lockedTokens = [];
        const gen = TSH.regenerateUnlockedTokens(d, state.harmonyMode, d.tokens.accent);
        Object.assign(d, gen);
      });
      setStatus('Unlocked all tokens and auto-balanced palette.');
    });
    inspectorBody.querySelectorAll('[data-ts-token]').forEach((inp) => {
      const key = inp.dataset.tsToken;
      inp.addEventListener('input', () => {
        mutateDraft((d) => { Object.assign(d, TSH.applyTokenWithLock(d, key, inp.value)); }, { commit: false, rerenderInspector: false });
      });
      inp.addEventListener('change', () => {
        mutateDraft((d) => { Object.assign(d, TSH.applyTokenWithLock(d, key, inp.value)); });
      });
    });
    inspectorBody.querySelectorAll('[data-ts-unlock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateDraft((d) => { Object.assign(d, TSH.resetTokenLock(d, btn.dataset.tsUnlock)); });
      });
    });
    document.getElementById('ts-btn-save-palette')?.addEventListener('click', () => {
      const nameEl = document.getElementById('ts-palette-name');
      const name = String(nameEl?.value || '').trim() || `Palette ${loadSavedPalettes().length + 1}`;
      const list = loadSavedPalettes();
      list.unshift({ name, tokens: clone(state.draft.tokens), vizPalette: state.draft.vizPalette ? [...state.draft.vizPalette] : undefined });
      writeSavedPalettes(list);
      renderInspector();
      setStatus(`Saved color palette "${name}".`);
    });
    inspectorBody.querySelectorAll('[data-apply-pal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pal = loadSavedPalettes()[Number(btn.dataset.applyPal)];
        if (!pal) return;
        mutateDraft((d) => {
          d.tokens = { ...d.tokens, ...pal.tokens };
          d.cream = d.tokens.surface;
          d.black = d.tokens.ink;
          d.orange = d.tokens.accent;
          d.border = d.tokens.border;
          if (pal.vizPalette) d.vizPalette = [...pal.vizPalette];
        });
        setStatus(`Applied palette "${pal.name}".`);
      });
    });
    inspectorBody.querySelectorAll('[data-del-pal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const list = loadSavedPalettes();
        list.splice(Number(btn.dataset.delPal), 1);
        writeSavedPalettes(list);
        renderInspector();
      });
    });

    // CANVAS
    inspectorBody.querySelectorAll('[data-canvas-mode]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => { d.canvas.mode = btn.dataset.canvasMode; }));
    });
    inspectorBody.querySelector('[data-cv-solid-role]')?.addEventListener('change', (e) => {
      mutateDraft((d) => { d.canvas.solidRole = e.target.value; });
    });
    document.getElementById('ts-cv-solid')?.addEventListener('input', (e) => {
      mutateDraft((d) => { d.canvas.solidRole = 'fixed'; d.canvas.solidColor = e.target.value; }, { commit: false, rerenderInspector: false });
    });
    document.getElementById('ts-cv-solid')?.addEventListener('change', (e) => {
      mutateDraft((d) => { d.canvas.solidRole = 'fixed'; d.canvas.solidColor = e.target.value; });
    });
    inspectorBody.querySelectorAll('[data-cv-gtype]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => { d.canvas.gradientType = btn.dataset.cvGtype; }));
    });
    bindRange('ts-cv-angle', '°', (v) => mutateDraft((d) => { d.canvas.angle = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.angle = v; }));
    bindRange('ts-cv-px', '%', (v) => mutateDraft((d) => { d.canvas.posX = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.posX = v; }));
    bindRange('ts-cv-py', '%', (v) => mutateDraft((d) => { d.canvas.posY = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.posY = v; }));
    bindRange('ts-cv-intensity', '%', (v) => mutateDraft((d) => { d.canvas.intensity = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.intensity = v; }));
    inspectorBody.querySelectorAll('[data-cv-stop-color]').forEach((inp) => {
      const i = Number(inp.dataset.cvStopColor);
      inp.addEventListener('input', () => mutateDraft((d) => { d.canvas.stops[i].color = inp.value; delete d.canvas.stops[i].colorRole; }, { commit: false, rerenderInspector: false }));
      inp.addEventListener('change', () => mutateDraft((d) => { d.canvas.stops[i].color = inp.value; delete d.canvas.stops[i].colorRole; }));
    });
    inspectorBody.querySelectorAll('[data-cv-stop-pos]').forEach((inp) => {
      const i = Number(inp.dataset.cvStopPos);
      inp.addEventListener('input', () => {
        const val = Number(inp.value);
        inp.nextElementSibling.textContent = `${val}%`;
        mutateDraft((d) => { d.canvas.stops[i].pos = val; }, { commit: false, rerenderInspector: false });
      });
      inp.addEventListener('change', () => mutateDraft((d) => { d.canvas.stops[i].pos = Number(inp.value); }));
    });
    inspectorBody.querySelectorAll('[data-cv-stop-del]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => { d.canvas.stops.splice(Number(btn.dataset.cvStopDel), 1); }));
    });
    document.getElementById('ts-cv-stop-add')?.addEventListener('click', () => {
      mutateDraft((d) => { d.canvas.stops.push({ color: d.tokens.accent, pos: 50 }); });
    });
    document.getElementById('ts-cv-img-upload')?.addEventListener('click', () => document.getElementById('ts-cv-img-file')?.click());
    document.getElementById('ts-cv-img-clear')?.addEventListener('click', () => mutateDraft((d) => { d.canvas.imageUrl = ''; }));
    document.getElementById('ts-cv-img-file')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const errBox = document.getElementById('ts-cv-img-error');
      try {
        if (errBox) { errBox.hidden = true; errBox.textContent = ''; }
        const opt = await optimizeRasterImageFile(file, TSH.validateRasterImageDataUrl);
        mutateDraft((d) => { d.canvas.mode = 'image'; d.canvas.imageUrl = opt.url; });
        setStatus(`Background image optimized (${opt.width}×${opt.height}) and embedded.`);
      } catch (err) {
        if (errBox) { errBox.hidden = false; errBox.textContent = err.message || 'Image upload failed.'; }
      }
    });
    inspectorBody.querySelectorAll('[data-cv-fit]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => { d.canvas.fit = btn.dataset.cvFit; }));
    });
    bindRange('ts-cv-img-x', '%', (v) => mutateDraft((d) => { d.canvas.imagePosX = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.imagePosX = v; }));
    bindRange('ts-cv-img-y', '%', (v) => mutateDraft((d) => { d.canvas.imagePosY = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.imagePosY = v; }));
    document.getElementById('ts-cv-ov-col')?.addEventListener('input', (e) => mutateDraft((d) => { d.canvas.overlayColor = e.target.value; }, { commit: false, rerenderInspector: false }));
    document.getElementById('ts-cv-ov-col')?.addEventListener('change', (e) => mutateDraft((d) => { d.canvas.overlayColor = e.target.value; }));
    bindRange('ts-cv-ov-op', '%', (v) => mutateDraft((d) => { d.canvas.overlayOpacity = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.overlayOpacity = v; }));
    bindRange('ts-cv-blur', 'px', (v) => mutateDraft((d) => { d.canvas.blur = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.canvas.blur = v; }));

    // PATTERNS & GRIDS
    inspectorBody.querySelectorAll('[data-pat-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.patKind;
        mutateDraft((d) => {
          if (kind === 'none') {
            d.pattern = 'solid';
          } else {
            d.pattern = 'custom';
            d.customPattern = PH.normalizeCustomPattern({ ...(d.customPattern || { color: d.tokens.ink }), kind });
          }
        });
      });
    });
    document.getElementById('ts-pat-color')?.addEventListener('input', (e) => mutateDraft((d) => { d.pattern = 'custom'; d.customPattern.color = e.target.value; }, { commit: false, rerenderInspector: false }));
    document.getElementById('ts-pat-color')?.addEventListener('change', (e) => mutateDraft((d) => { d.pattern = 'custom'; d.customPattern.color = e.target.value; }));
    bindRange('ts-pat-opacity', '%', (v) => mutateDraft((d) => { d.customPattern.opacity = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.customPattern.opacity = v; }));
    bindRange('ts-pat-size', 'px', (v) => mutateDraft((d) => { d.customPattern.size = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.customPattern.size = v; }));
    bindRange('ts-pat-spacing', 'px', (v) => mutateDraft((d) => { d.customPattern.spacing = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.customPattern.spacing = v; }));
    bindRange('ts-pat-angle', '°', (v) => mutateDraft((d) => { d.customPattern.angle = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.customPattern.angle = v; }));
    bindRange('ts-pat-weight', 'px', (v) => mutateDraft((d) => { d.customPattern.weight = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.customPattern.weight = v; }));

    document.getElementById('ts-grid-enabled')?.addEventListener('change', (e) => {
      mutateDraft((d) => { d.layoutGrid.enabled = e.target.checked; });
      syncPreviewChrome();
    });
    inspectorBody.querySelectorAll('[data-grid-kind]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => { d.layoutGrid.kind = btn.dataset.gridKind; d.layoutGrid.enabled = true; }));
    });
    bindRange('ts-grid-spacing', 'px', (v) => mutateDraft((d) => { d.layoutGrid.spacing = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.layoutGrid.spacing = v; }));
    bindRange('ts-grid-cols', '', (v) => mutateDraft((d) => { d.layoutGrid.columns = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.layoutGrid.columns = v; }));
    document.getElementById('ts-grid-color')?.addEventListener('input', (e) => mutateDraft((d) => { d.layoutGrid.color = e.target.value; }, { commit: false, rerenderInspector: false }));
    document.getElementById('ts-grid-color')?.addEventListener('change', (e) => mutateDraft((d) => { d.layoutGrid.color = e.target.value; }));
    bindRange('ts-grid-opacity', '%', (v) => mutateDraft((d) => { d.layoutGrid.opacity = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.layoutGrid.opacity = v; }));

    // DECORATIONS
    inspectorBody.querySelectorAll('[data-comp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const presetId = btn.dataset.compId;
        mutateDraft((d) => {
          d.decorations = TSH.instantiateComposition(presetId, d);
          state.selectedDecorId = d.decorations[0]?.id || null;
        });
        setStatus(`Applied editable "${btn.textContent}" composition.`);
      });
    });
    inspectorBody.querySelectorAll('[data-decor-cat]').forEach((btn) => {
      btn.addEventListener('click', () => { state.decorCategory = btn.dataset.decorCat; renderInspector(); });
    });
    inspectorBody.querySelectorAll('[data-add-decor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateDraft((d) => {
          if (d.decorations.length >= TSH.MAX_DECORATIONS) {
            setStatus(`Maximum ${TSH.MAX_DECORATIONS} decorative layers reached.`);
            return;
          }
          const layer = TSH.createDecorationLayer(btn.dataset.addDecor, d);
          d.decorations.push(layer);
          state.selectedDecorId = layer.id;
        });
      });
    });
    document.getElementById('ts-decor-clear')?.addEventListener('click', () => {
      mutateDraft((d) => { d.decorations = []; state.selectedDecorId = null; });
    });
    inspectorBody.querySelectorAll('[data-select-decor]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('.ts-layer-acts')) return;
        state.selectedDecorId = el.dataset.selectDecor;
        renderInspector();
      });
    });
    inspectorBody.querySelectorAll('[data-decor-up]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const i = Number(btn.dataset.decorUp);
        if (i < d.decorations.length - 1) [d.decorations[i], d.decorations[i + 1]] = [d.decorations[i + 1], d.decorations[i]];
      }));
    });
    inspectorBody.querySelectorAll('[data-decor-dn]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const i = Number(btn.dataset.decorDn);
        if (i > 0) [d.decorations[i], d.decorations[i - 1]] = [d.decorations[i - 1], d.decorations[i]];
      }));
    });
    inspectorBody.querySelectorAll('[data-decor-vis]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const l = d.decorations.find((x) => x.id === btn.dataset.decorVis);
        if (l) l.visible = !l.visible;
      }));
    });
    inspectorBody.querySelectorAll('[data-decor-lock]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const l = d.decorations.find((x) => x.id === btn.dataset.decorLock);
        if (l) l.locked = !l.locked;
      }));
    });
    inspectorBody.querySelectorAll('[data-decor-dup]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const l = d.decorations.find((x) => x.id === btn.dataset.decorDup);
        if (!l || d.decorations.length >= TSH.MAX_DECORATIONS) return;
        const copy = clone(l);
        copy.id = `dec-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
        copy.label = `${l.label} Copy`.slice(0, 60);
        copy.x = Math.min(110, l.x + 4);
        copy.y = Math.min(110, l.y + 4);
        copy.locked = false;
        d.decorations.push(copy);
        state.selectedDecorId = copy.id;
      }));
    });
    inspectorBody.querySelectorAll('[data-decor-del]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        const id = btn.dataset.decorDel;
        d.decorations = d.decorations.filter((x) => x.id !== id);
        if (state.selectedDecorId === id) state.selectedDecorId = d.decorations[0]?.id || null;
      }));
    });

    const editSel = (fn, commit = true, rerender = true) =>
      mutateDraft((d) => {
        const l = d.decorations.find((x) => x.id === state.selectedDecorId);
        if (l && !l.locked) fn(l, d);
      }, { commit, rerenderInspector: rerender });

    document.getElementById('ts-dl-label')?.addEventListener('change', (e) => editSel((l) => { l.label = e.target.value; }));
    bindRange('ts-dl-x', '%', (v) => editSel((l) => { l.x = v; }, false, false), (v) => editSel((l) => { l.x = v; }));
    bindRange('ts-dl-y', '%', (v) => editSel((l) => { l.y = v; }, false, false), (v) => editSel((l) => { l.y = v; }));
    bindRange('ts-dl-w', '%', (v) => editSel((l) => { l.w = v; }, false, false), (v) => editSel((l) => { l.w = v; }));
    bindRange('ts-dl-h', '%', (v) => editSel((l) => { l.h = v; }, false, false), (v) => editSel((l) => { l.h = v; }));
    bindRange('ts-dl-rot', '°', (v) => editSel((l) => { l.rotation = v; }, false, false), (v) => editSel((l) => { l.rotation = v; }));
    bindRange('ts-dl-op', '%', (v) => editSel((l) => { l.opacity = v; }, false, false), (v) => editSel((l) => { l.opacity = v; }));
    bindRange('ts-dl-blur', 'px', (v) => editSel((l) => { l.blur = v; }, false, false), (v) => editSel((l) => { l.blur = v; }));
    inspectorBody.querySelectorAll('[data-dl-fill]').forEach((btn) => {
      btn.addEventListener('click', () => editSel((l) => { l.fillMode = btn.dataset.dlFill; l.gradient.type = btn.dataset.dlFill === 'radial' ? 'radial' : 'linear'; }));
    });
    inspectorBody.querySelector('[data-dl-role]')?.addEventListener('change', (e) => {
      editSel((l, d) => {
        l.colorRole = e.target.value;
        if (e.target.value !== 'fixed') l.color = TH.resolveSemanticColorHex(e.target.value, d, l.color);
      });
    });
    document.getElementById('ts-dl-color')?.addEventListener('input', (e) => editSel((l) => { l.colorRole = 'fixed'; l.color = e.target.value; }, false, false));
    document.getElementById('ts-dl-color')?.addEventListener('change', (e) => editSel((l) => { l.colorRole = 'fixed'; l.color = e.target.value; }));
    bindRange('ts-dl-gangle', '°', (v) => editSel((l) => { l.gradient.angle = v; }, false, false), (v) => editSel((l) => { l.gradient.angle = v; }));
    inspectorBody.querySelectorAll('[data-dl-stop-col]').forEach((inp) => {
      const i = Number(inp.dataset.dlStopCol);
      inp.addEventListener('input', () => editSel((l) => { l.gradient.stops[i].color = inp.value; delete l.gradient.stops[i].colorRole; }, false, false));
      inp.addEventListener('change', () => editSel((l) => { l.gradient.stops[i].color = inp.value; delete l.gradient.stops[i].colorRole; }));
    });
    inspectorBody.querySelectorAll('[data-dl-stop-pos]').forEach((inp) => {
      const i = Number(inp.dataset.dlStopPos);
      inp.addEventListener('input', () => {
        const v = Number(inp.value);
        inp.nextElementSibling.textContent = `${v}%`;
        editSel((l) => { l.gradient.stops[i].pos = v; }, false, false);
      });
      inp.addEventListener('change', () => editSel((l) => { l.gradient.stops[i].pos = Number(inp.value); }));
    });
    inspectorBody.querySelectorAll('[data-dl-stop-del]').forEach((btn) => {
      btn.addEventListener('click', () => editSel((l) => { l.gradient.stops.splice(Number(btn.dataset.dlStopDel), 1); }));
    });
    document.getElementById('ts-dl-stop-add')?.addEventListener('click', () => {
      editSel((l, d) => { l.gradient.stops.push({ color: d.tokens.ink, pos: 50 }); });
    });
    bindRange('ts-dl-points', '', (v) => editSel((l) => { l.shapeConfig.points = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.points = v; }));
    bindRange('ts-dl-inner', '%', (v) => editSel((l) => { l.shapeConfig.innerRatio = v / 100; }, false, false), (v) => editSel((l) => { l.shapeConfig.innerRatio = v / 100; }));
    bindRange('ts-dl-stroke', 'px', (v) => editSel((l) => { l.shapeConfig.strokeWidth = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.strokeWidth = v; }));
    bindRange('ts-dl-sweep', '°', (v) => editSel((l) => { l.shapeConfig.sweep = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.sweep = v; }));
    bindRange('ts-dl-count', '', (v) => editSel((l) => { l.shapeConfig.count = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.count = v; }));
    document.getElementById('ts-details-shape-anim')?.addEventListener('toggle', (e) => {
      state.shapeAnimOpen = !!e.currentTarget.open;
    });
    document.getElementById('ts-dl-anim')?.addEventListener('change', (e) => {
      state.shapeAnimOpen = true;
      editSel((l) => {
        const nextPreset = e.target.value;
        l.animation = {
          duration: l.animation?.duration ?? 8,
          delay: l.animation?.delay ?? 0,
          ...l.animation,
          preset: nextPreset,
        };
      });
    });
    bindRange('ts-dl-anim-dur', 's', (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', delay: 0 }), duration: v }; }, false, false), (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', delay: 0 }), duration: v }; }));
    bindRange('ts-dl-anim-delay', 's', (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', duration: 8 }), delay: v }; }, false, false), (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', duration: 8 }), delay: v }; }));

    // MOTION
    document.getElementById('ts-mot-enabled')?.addEventListener('change', (e) => {
      mutateDraft((d) => {
        d.motion.enabled = e.target.checked;
        if (e.target.checked && d.motion.preset === 'none') d.motion.preset = 'aurora-flow';
      });
    });
    inspectorBody.querySelectorAll('[data-motion-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateDraft((d) => { d.motion.preset = btn.dataset.motionPreset; d.motion.enabled = true; });
        state.animatedMode = true;
        state.playing = true;
        syncPreviewChrome();
        renderPreview();
      });
    });
    document.getElementById('ts-mot-play')?.addEventListener('click', () => { state.animatedMode = true; state.playing = true; syncPreviewChrome(); renderPreview(); renderInspector(); });
    document.getElementById('ts-mot-pause')?.addEventListener('click', () => { state.animatedMode = true; state.playing = false; syncPreviewChrome(); renderPreview(); renderInspector(); });
    document.getElementById('ts-mot-static')?.addEventListener('click', () => { state.animatedMode = false; syncPreviewChrome(); renderPreview(); renderInspector(); });
    bindRange('ts-mot-speed', '×', (v) => mutateDraft((d) => { d.motion.speed = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.motion.speed = v; }));
    bindRange('ts-mot-intensity', '%', (v) => mutateDraft((d) => { d.motion.intensity = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.motion.intensity = v; }));
    bindRange('ts-mot-duration', 's', (v) => mutateDraft((d) => { d.motion.duration = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.motion.duration = v; }));
    document.getElementById('ts-mot-dir')?.addEventListener('change', (e) => mutateDraft((d) => { d.motion.direction = e.target.value; }));
    document.getElementById('ts-mot-style')?.addEventListener('change', (e) => mutateDraft((d) => { d.motion.style = e.target.value; }));

    // TYPOGRAPHY
    inspectorBody.querySelectorAll('[data-font-combo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const combo = TSH.FONT_COMBO_PRESETS.find((c) => c.id === btn.dataset.fontCombo);
        if (!combo) return;
        mutateDraft((d) => {
          d.typography = {
            ...d.typography,
            headingFont: combo.headingFont,
            bodyFont: combo.bodyFont,
            monoFont: combo.monoFont,
            headingWeight: combo.headingWeight,
            bodyWeight: combo.bodyWeight,
            lineHeight: combo.lineHeight,
            letterSpacing: combo.letterSpacing,
          };
        });
      });
    });
    document.getElementById('ts-ty-hfont')?.addEventListener('change', (e) => mutateDraft((d) => { d.typography.headingFont = e.target.value; }));
    document.getElementById('ts-ty-bfont')?.addEventListener('change', (e) => mutateDraft((d) => { d.typography.bodyFont = e.target.value; }));
    document.getElementById('ts-ty-mfont')?.addEventListener('change', (e) => mutateDraft((d) => { d.typography.monoFont = e.target.value; }));
    bindRange('ts-ty-hw', '', (v) => mutateDraft((d) => { d.typography.headingWeight = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.headingWeight = v; }));
    bindRange('ts-ty-bw', '', (v) => mutateDraft((d) => { d.typography.bodyWeight = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.bodyWeight = v; }));
    bindRange('ts-ty-hs', '×', (v) => mutateDraft((d) => { d.typography.headingScale = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.headingScale = v; }));
    bindRange('ts-ty-bs', '×', (v) => mutateDraft((d) => { d.typography.bodyScale = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.bodyScale = v; }));
    bindRange('ts-ty-lh', '', (v) => mutateDraft((d) => { d.typography.lineHeight = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.lineHeight = v; }));
    bindRange('ts-ty-ls', 'em', (v) => mutateDraft((d) => { d.typography.letterSpacing = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.typography.letterSpacing = v; }));

    // GEOMETRY
    bindRange('ts-geo-rad', 'px', (v) => mutateDraft((d) => { d.geometry.radius = v; d.radius = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.geometry.radius = v; d.radius = v; }));
    bindRange('ts-geo-bw', 'px', (v) => mutateDraft((d) => { d.geometry.borderWidth = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.geometry.borderWidth = v; }));
    inspectorBody.querySelectorAll('[data-geo-shadow]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((d) => {
        d.geometry.shadowStyle = btn.dataset.geoShadow;
        if (btn.dataset.geoShadow === 'none') d.shadow = 0;
        else if (d.geometry.shadowIntensity < 10) { d.geometry.shadowIntensity = 40; d.shadow = 3; }
      }));
    });
    bindRange('ts-geo-si', '%', (v) => mutateDraft((d) => { d.geometry.shadowIntensity = v; d.shadow = Math.round((v / 100) * 6); }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.geometry.shadowIntensity = v; d.shadow = Math.round((v / 100) * 6); }));
    document.getElementById('ts-geo-card')?.addEventListener('change', (e) => mutateDraft((d) => { d.geometry.cardStyle = e.target.value; }));
    document.getElementById('ts-geo-btn')?.addEventListener('change', (e) => mutateDraft((d) => { d.geometry.buttonStyle = e.target.value; }));
    document.getElementById('ts-geo-inp')?.addEventListener('change', (e) => mutateDraft((d) => { d.geometry.inputStyle = e.target.value; }));
    document.getElementById('ts-geo-div')?.addEventListener('change', (e) => mutateDraft((d) => { d.geometry.dividerStyle = e.target.value; }));
    bindRange('ts-geo-sp', '×', (v) => mutateDraft((d) => { d.geometry.spacingScale = v; }, { commit: false, rerenderInspector: false }), (v) => mutateDraft((d) => { d.geometry.spacingScale = v; }));
  }

  function openWithTheme(themeInput) {
    state.open = true;
    state.draft = normalizeDraft(themeInput || getActiveTheme());
    state.initialDraft = clone(state.draft);
    state.undoStack = [];
    state.redoStack = [];
    state.pendingSnap = null;
    state.expandedPreview = false;
    state.selectedDecorId = state.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.draft.name || '';
    modal.classList.add('open');
    renderNavAndTabs();
    renderSavedThemesList();
    syncUndoButtons();
    syncPreviewChrome();
    renderPreview();
    renderInspector();
    setStatus('');
  }

  function close() {
    state.open = false;
    modal.classList.remove('open');
    modal.classList.remove('is-expanded-preview');
  }

  // Header controls — route theme renaming through the existing pendingSnap/pushUndo history
  // mechanism so typing creates a single undo/redo step on commit (change/blur/Save/Apply).
  let nameStartSnap = null;
  const commitPendingRename = () => {
    if (!state.draft || !nameStartSnap) return;
    if (nameStartSnap.name !== state.draft.name) {
      pushUndo(nameStartSnap);
    }
    nameStartSnap = null;
  };
  listen(nameInput, 'focus', () => {
    if (!state.draft) return;
    if (!nameStartSnap) nameStartSnap = clone(state.draft);
  });
  listen(nameInput, 'input', () => {
    if (!state.draft) return;
    if (!nameStartSnap) nameStartSnap = clone(state.draft);
    state.draft.name = String(nameInput.value || '').slice(0, 80);
    if (state.previewSlide === 'title') renderPreview();
  });
  listen(nameInput, 'change', commitPendingRename);
  listen(nameInput, 'blur', commitPendingRename);
  listen(nameInput, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitPendingRename();
      nameInput?.blur();
    }
  });
  listen(document.getElementById('ts-btn-new'), 'click', () => {
    pushUndo(state.draft);
    state.draft = normalizeDraft({ ...clone(getActiveTheme()), id: `custom-${Date.now().toString(36)}`, name: 'New Theme' });
    state.selectedDecorId = state.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.draft.name;
    renderPreview(); renderInspector(); syncPreviewChrome();
    setStatus('Created a new draft from your active presentation theme.');
  });
  listen(document.getElementById('ts-btn-blank'), 'click', () => {
    pushUndo(state.draft);
    state.draft = normalizeDraft(TSH.createBlankTheme('Blank Theme'));
    state.selectedDecorId = null;
    if (nameInput) nameInput.value = state.draft.name;
    renderPreview(); renderInspector(); syncPreviewChrome();
    setStatus('Started a fresh blank theme.');
  });
  listen(document.getElementById('ts-btn-dup'), 'click', () => {
    if (!state.draft) return;
    pushUndo(state.draft);
    state.draft = normalizeDraft(TSH.duplicateThemeDraft(state.draft));
    if (nameInput) nameInput.value = state.draft.name;
    renderPreview(); renderInspector();
    setStatus(`Duplicated as "${state.draft.name}".`);
  });
  listen(btnUndo, 'click', () => {
    if (!state.undoStack.length) return;
    state.redoStack.push(clone(state.draft));
    state.draft = normalizeDraft(state.undoStack.pop());
    if (nameInput) nameInput.value = state.draft.name || '';
    syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
    setStatus('Undid last draft change.');
  });
  listen(btnRedo, 'click', () => {
    if (!state.redoStack.length) return;
    state.undoStack.push(clone(state.draft));
    state.draft = normalizeDraft(state.redoStack.pop());
    if (nameInput) nameInput.value = state.draft.name || '';
    syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
    setStatus('Redid draft change.');
  });
  listen(document.getElementById('ts-btn-reset'), 'click', () => {
    if (!state.initialDraft) return;
    pushUndo(state.draft);
    state.draft = normalizeDraft(state.initialDraft);
    state.selectedDecorId = state.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.draft.name || '';
    syncPreviewChrome(); renderPreview(); renderInspector();
    setStatus('Reset draft back to starting state.');
  });
  listen(btnPreviewExpand, 'click', () => {
    state.expandedPreview = !state.expandedPreview;
    syncPreviewChrome();
  });
  listen(btnModeStatic, 'click', () => { state.animatedMode = false; syncPreviewChrome(); renderPreview(); });
  listen(btnModeAnim, 'click', () => { state.animatedMode = true; syncPreviewChrome(); renderPreview(); });
  listen(btnPlayPause, 'click', () => { state.playing = !state.playing; syncPreviewChrome(); renderPreview(); });
  listen(btnGridToggle, 'click', () => {
    mutateDraft((d) => { d.layoutGrid.enabled = !d.layoutGrid.enabled; });
    syncPreviewChrome();
  });

  listen(document.getElementById('ts-btn-save'), 'click', () => {
    if (!state.draft) return;
    commitPendingRename();
    const rawName = String(nameInput?.value || state.draft.name || '').trim() || 'Custom Theme';
    state.draft.name = rawName;
    if (!state.draft.id) state.draft.id = `custom-${Date.now().toString(36)}`;
    const entry = TH.serializeCustomThemeEntry(rawName, state.draft);
    entry.themeStudio = true;
    const list = loadCustomThemes();
    const idx = list.findIndex((x) => (x.id && entry.id && x.id === entry.id) || String(x.name || '').toLowerCase() === rawName.toLowerCase());
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);
    if (saveCustomThemes(list) === false) return setStatus('Could not update saved themes. Check storage.', true);
    renderSavedThemesList();
    renderCustomThemesRail?.();
    setStatus(`Saved "${rawName}" to Custom Themes.`);
    showToast?.(`SAVED THEME: ${rawName.toUpperCase()}`);
  });

  listen(document.getElementById('ts-btn-apply'), 'click', () => {
    if (!state.draft) return;
    commitPendingRename();
    const entry = TH.serializeCustomThemeEntry(nameInput?.value || state.draft.name || 'Custom Theme', state.draft);
    entry.themeStudio = true;
    applyThemeToPresentation(entry);
    state.initialDraft = clone(state.draft);
    setStatus(`Applied "${entry.name}" to presentation (workspace chrome kept isolated; Undo reverses cleanly).`);
  });

  listen(document.getElementById('ts-btn-export'), 'click', () => {
    if (!state.draft) return;
    const json = TSH.exportThemeToJson(state.draft);
    const slug = String(state.draft.name || 'theme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'theme';
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}.theme.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported "${slug}.theme.json".`);
  });

  listen(document.getElementById('ts-btn-import'), 'click', () => importFileInput?.click());
  listen(importFileInput, 'change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = TSH.validateThemeImportJson(text);
      if (!res.ok) {
        setStatus(`Import rejected: ${res.error}`);
        showToast?.(res.error.toUpperCase());
        return;
      }
      pushUndo(state.draft);
      state.draft = normalizeDraft(res.theme);
      state.selectedDecorId = state.draft.decorations[0]?.id || null;
      if (nameInput) nameInput.value = state.draft.name || '';
      syncPreviewChrome();
      renderPreview();
      renderInspector();
      setStatus(`Imported "${state.draft.name}" safely.`);
    } catch (err) {
      setStatus(`Import failed: ${err.message || 'Could not read file.'}`);
    }
  });

  listen(document.getElementById('ts-btn-close'), 'click', close);
  listen(modal, 'click', (e) => {
    if (e.target === modal) close();
  });
  listen(document, 'keydown', (e) => {
    if (!state.open) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.target.matches?.('input,textarea,select')) {
      e.preventDefault();
      e.stopPropagation();
      if (e.shiftKey) btnRedo?.click();
      else btnUndo?.click();
    }
  });

  const api = Object.freeze({
    open: () => openWithTheme(getActiveTheme()),
    openWithTheme: (th) => openWithTheme(th),
    close,
    isOpen: () => state.open,
    getDraft: () => (state.draft ? clone(state.draft) : null),
  });
  window.KineticThemeStudio = api;
  lifecycle?.add(() => {
    close();
    modal.remove();
    if (window.KineticThemeStudio === api) delete window.KineticThemeStudio;
  });
  return api;
}
