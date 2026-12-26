import { themeDestinations } from './ui/workspaceState.ts';
import { openDialog, closeDialog, activeDialog } from './ui/modalManager.ts';
/**
 * Builder Hall Theme Studio (Release 5)
 * Modular 3-panel theme editor powered by pure modules under ./theme-studio/.
 * Preserves lazy-loading, security protections, CSP, offline exports, and legacy themes.
 */

import {
  DEFAULT_EDITOR_PREFS,
  STUDIO_NAV_SECTIONS,
  getDefaultPaletteConfig,
  loadEditorPrefs,
  normalizeCompatibleTheme,
  saveEditorPrefs,
} from './theme-studio/core/themeCompatibility.ts';
import {
  clearAllOverridesAndLocks,
  clearManualOverride,
  cloneThemeSnapshot,
  createDraftSession,
  isDraftDirtyVsApplied,
  isDraftDirtyVsSaved,
  markDraftApplied,
  markDraftSaved,
  recordManualOverride,
  themeSnapshotKey,
} from './theme-studio/core/themeDraft.ts';
import {
  beginHistoryGesture,
  commitHistoryGesture,
  createHistoryStack,
  pushHistorySnapshot,
  redoHistory,
  undoHistory,
} from './theme-studio/core/themeHistory.ts';
import {
  applyLinkedColorEdit,
  convertPaletteMode,
  generateSmartPalette,
} from './theme-studio/colors/oklchPalette.ts';
import { applyReadabilityFixes } from './theme-studio/colors/contrastGuard.ts';
import {
  CURATED_PALETTES,
  applyPartialStyle,
  buildThemeFromPreset,
} from './theme-studio/colors/palettePresets.ts';
import {
  classifyLayerLabel,
  detectAmbientEffects,
  getRoleBindingSelectors,
  hitTestDecorationsAtPoint,
  scanSlideFixedColors,
} from './theme-studio/preview/previewBindings.ts';
import {
  esc,
  renderAnimationPanel,
  renderBackgroundPanel,
  renderColorsPanel,
  renderDecorationsPanel,
  renderFontsPanel,
  renderMyThemesPanel,
  renderShapesPanel,
  renderStylesPanel,
} from './theme-studio/panels/renderPanels.ts';

const SAVED_PALETTES_KEY = 'kinetic-deck-saved-palettes:v1';
const MAX_RAW_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_OPT_WIDTH = 1600;
const MAX_OPT_HEIGHT = 900;

const SLIDE_PREVIEW_TABS = [
  ['title', 'Title'],
  ['content', 'Content'],
  ['image', 'Image'],
  ['charts', 'Charts'],
  ['dataviz', 'Data Viz'],
  ['cards', 'Cards'],
  ['table', 'Table'],
];

const clone = cloneThemeSnapshot;

function loadSavedPalettes() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SAVED_PALETTES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((p) => p && typeof p.name === 'string' && p.tokens) : [];
  } catch {
    return [];
  }
}

function writeSavedPalettes(list) {
  try {
    localStorage.setItem(SAVED_PALETTES_KEY, JSON.stringify(list.slice(0, 40)));
    return true;
  } catch {
    return false;
  }
}

async function optimizeRasterImageFile(file, validateDataUrl) {
  if (!file) throw new Error('No file selected.');
  const allowedMime = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
  if (!allowedMime.includes(String(file.type || '').toLowerCase())) {
    throw new Error('Unsupported file format. Please upload a PNG, JPEG, WebP, or GIF image.');
  }
  if (file.size > MAX_RAW_IMAGE_BYTES) throw new Error('Image file is larger than 5 MB.');
  const rawDataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File could not be decoded as a valid raster image.'));
    el.src = rawDataUrl;
  });
  const nw = img.naturalWidth || 0;
  const nh = img.naturalHeight || 0;
  if (nw <= 0 || nh <= 0 || nw > 8000 || nh > 8000) throw new Error('Invalid image dimensions.');
  if (file.type === 'image/gif' && rawDataUrl.length < 900_000 && nw <= MAX_OPT_WIDTH && nh <= MAX_OPT_HEIGHT) {
    const chk = validateDataUrl(rawDataUrl);
    if (!chk.ok) throw new Error(chk.error);
    return { url: chk.url, width: nw, height: nh };
  }
  const scale = Math.min(1, MAX_OPT_WIDTH / nw, MAX_OPT_HEIGHT / nh);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(nw * scale));
  canvas.height = Math.max(1, Math.round(nh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas optimization is unavailable.');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  for (const make of [
    () => canvas.toDataURL('image/webp', 0.82),
    () => canvas.toDataURL('image/webp', 0.65),
    () => canvas.toDataURL('image/jpeg', 0.8),
    () => canvas.toDataURL('image/jpeg', 0.6),
    () => canvas.toDataURL('image/png'),
  ]) {
    try {
      const candidate = make();
      if (candidate.startsWith('data:image/') && candidate.length <= 1_450_000) {
        const chk = validateDataUrl(candidate);
        if (chk.ok) return { url: chk.url, width: canvas.width, height: canvas.height };
      }
    } catch {}
  }
  throw new Error('Optimized image exceeds the 1.5 MB limit.');
}

function buildSlidePreviewMarkup(kind, t) {
  const viz = (t.vizPalette && t.vizPalette.length >= 6) ? t.vizPalette : [t.tokens.accent, t.tokens.ink, '#2563EB', '#16A34A', '#B45309', '#7C3AED'];
  const geom = t.geometry || { buttonStyle: 'brutal', cardStyle: 'bordered', inputStyle: 'bordered', dividerStyle: 'solid', borderWidth: 1.5 };
  const btnCls = `ts-pv-btn ts-pv-btn-${geom.buttonStyle}`;
  const cardCls = `ts-pv-card ts-pv-card-${geom.cardStyle}`;
  const inpCls = `ts-pv-input ts-pv-input-${geom.inputStyle}`;
  const divStyle = geom.dividerStyle === 'none' ? 'border-bottom:0' : `border-bottom:${geom.borderWidth}px ${geom.dividerStyle} var(--ts-border, var(--surface-border))`;

  if (kind === 'content') {
    return `<div class="ts-pv-content ts-pv-pad">
      <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Chapter 02 · Visual Identity</div>
      <h2 class="ts-pv-h2 ts-pv-divider" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0" style="padding-bottom:10px;${divStyle}">Consistent systems make every slide feel intentional</h2>
      <div class="ts-pv-cols">
        <div class="${cardCls}" data-bind-kind="card" data-bind-role="surfaceSoft" data-bind-label="Card" tabindex="0">
          <div class="ts-pv-card-title" data-bind-role="ink">Semantic Color Roles</div>
          <p class="ts-pv-body" data-bind-kind="body" data-bind-role="muted" data-bind-label="Paragraph" tabindex="0">Linked text, cards, borders, and highlights follow your theme automatically while manual choices stay protected.</p>
        </div>
        <div class="${cardCls}" data-bind-kind="card" data-bind-role="surfaceSoft" data-bind-label="Card" tabindex="0">
          <div class="ts-pv-card-title" data-bind-role="ink">Resolution-Independent Layers</div>
          <p class="ts-pv-body" data-bind-kind="body" data-bind-role="muted" data-bind-label="Paragraph" tabindex="0">Decorative shapes share a single 1280×720 coordinate space across the editor, preview, and offline exports.</p>
        </div>
      </div>
      <div class="ts-pv-row-actions">
        <button type="button" class="${btnCls}" data-bind-kind="button" data-bind-role="accent" data-bind-label="Primary Button">Primary Action</button>
        <input class="${inpCls}" data-bind-kind="card" data-bind-role="border" data-bind-label="Input Field" type="text" value="Sample input field" readonly aria-label="Sample input" />
        <span class="ts-pv-status-row"><b data-bind-role="success" style="color:var(--theme-success)">Ready</b> · <b data-bind-role="warning" style="color:var(--theme-warning)">Review</b> · <b data-bind-role="danger" style="color:var(--theme-danger)">Alert</b></span>
      </div>
    </div>`;
  }
  if (kind === 'image') {
    return `<div class="ts-pv-content ts-pv-pad ts-pv-split">
      <div>
        <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Featured Story</div>
        <h2 class="ts-pv-h2" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0">Calm visual framing with readable contrast</h2>
        <p class="ts-pv-body" data-bind-kind="body" data-bind-role="muted" data-bind-label="Paragraph" tabindex="0">Pair gradients, photography overlays, and subtle decorations behind focal media without crowding the message.</p>
        <button type="button" class="${btnCls}" data-bind-kind="button" data-bind-role="accent" data-bind-label="Primary Button" style="margin-top:14px">Explore Case Study</button>
      </div>
      <div class="${cardCls} ts-pv-media-frame" data-bind-kind="card" data-bind-role="surfaceSoft" data-bind-label="Media Card" tabindex="0">
        <div class="ts-pv-media-art" style="background:linear-gradient(135deg, ${esc(viz[0])}, ${esc(viz[2] || viz[1])});">
          <div class="ts-pv-media-sun" style="background:${esc(t.tokens.surfaceElevated)}"></div>
          <div class="ts-pv-media-hill" style="background:${esc(t.tokens.ink)}"></div>
        </div>
        <div class="ts-pv-caption" data-bind-role="muted">16:9 Framed Visual · Sample Caption</div>
      </div>
    </div>`;
  }
  if (kind === 'charts') {
    const bars = [['Q1', 54, viz[0]], ['Q2', 78, viz[1]], ['Q3', 66, viz[2]], ['Q4', 92, viz[3]], ['Q5', 84, viz[4]]];
    return `<div class="ts-pv-content ts-pv-pad">
      <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Performance Overview</div>
      <h2 class="ts-pv-h2" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0">Theme-aware Bar Chart</h2>
      <div class="${cardCls} ts-pv-chart-box" data-bind-kind="chart" data-bind-role="surfaceSoft" data-bind-label="Chart" tabindex="0">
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
    return `<div class="ts-pv-content ts-pv-pad ts-pv-split">
      <div class="${cardCls}" data-bind-kind="chart" data-bind-role="surfaceSoft" data-bind-label="Chart" tabindex="0" style="display:flex;align-items:center;justify-content:center;gap:22px;padding:18px">
        <svg viewBox="0 0 120 120" width="150" height="150" style="transform:rotate(-90deg)">${segs}</svg>
        <div class="ts-pv-legend">${['Design', 'Strategy', 'Research', 'Systems', 'QA'].map((l, i) => `<div><i style="background:${esc(viz[i % viz.length])}"></i><span>${l}</span><b>${vals[i]}%</b></div>`).join('')}</div>
      </div>
      <div class="${cardCls}" data-bind-kind="chart" data-bind-role="surfaceSoft" data-bind-label="Trend Chart" tabindex="0" style="padding:18px">
        <div class="ts-pv-card-title" data-bind-role="ink">Quarterly Trend</div>
        <svg viewBox="0 0 280 120" width="100%" height="130" aria-hidden="true">
          <polyline fill="none" stroke="${esc(viz[0])}" stroke-width="4" stroke-linecap="round" points="10,96 70,74 130,82 190,38 265,22" />
          <polyline fill="none" stroke="${esc(viz[1])}" stroke-width="3" stroke-dasharray="6 5" points="10,104 70,92 130,70 190,58 265,44" />
        </svg>
        <div class="ts-pv-caption" data-bind-role="muted">All 6 chart colors check contrast against Surface.</div>
      </div>
    </div>`;
  }
  if (kind === 'cards') {
    return `<div class="ts-pv-content ts-pv-pad">
      <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Interactive Components</div>
      <h2 class="ts-pv-h2" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0">Cards, Controls &amp; States</h2>
      <div class="ts-pv-cards-3">
        ${[['Discovery', 'Map goals and audience context cleanly.', 'Start'], ['Design System', 'Pair palette harmonies with crisp geometry.', 'Inspect'], ['Publish', 'Export self-contained offline HTML decks.', 'Export']]
          .map(([h, p, b], idx) => `<div class="${cardCls}" data-bind-kind="card" data-bind-role="surfaceSoft" data-bind-label="Card" tabindex="0">
            <div class="ts-pv-card-idx ts-pv-mono" data-bind-role="muted">0${idx + 1}</div>
            <div class="ts-pv-card-title" data-bind-role="ink">${h}</div>
            <p class="ts-pv-body" data-bind-kind="body" data-bind-role="muted" data-bind-label="Paragraph" tabindex="0">${p}</p>
            <button type="button" class="${btnCls}" data-bind-kind="button" data-bind-role="accent" data-bind-label="Button" style="margin-top:auto">${b}</button>
          </div>`).join('')}
      </div>
    </div>`;
  }
  if (kind === 'table') {
    return `<div class="ts-pv-content ts-pv-pad">
      <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Structured Data</div>
      <h2 class="ts-pv-h2" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0">Theme-styled Comparison Table</h2>
      <div class="${cardCls}" data-bind-kind="card" data-bind-role="surfaceSoft" data-bind-label="Table Card" tabindex="0" style="padding:0;overflow:hidden">
        <table class="ts-pv-table">
          <thead><tr><th>Token Group</th><th>Role</th><th>Coverage</th><th style="text-align:right">Status</th></tr></thead>
          <tbody>
            <tr><td>Core Palette</td><td>Surface, Ink, Accent, Border</td><td class="ts-pv-mono">4 tokens</td><td style="text-align:right;color:var(--theme-success);font-weight:700" data-bind-role="success">Synced</td></tr>
            <tr><td>Semantic States</td><td>Success, Warning, Danger</td><td class="ts-pv-mono">3 tokens</td><td style="text-align:right;color:var(--theme-success);font-weight:700" data-bind-role="success">AA+</td></tr>
            <tr><td>Data Series</td><td>Charts &amp; Diagrams</td><td class="ts-pv-mono">6 colors</td><td style="text-align:right;color:var(--theme-warning);font-weight:700" data-bind-role="warning">Auto</td></tr>
            <tr><td>Layout Grid</td><td>Editor-only Guides</td><td class="ts-pv-mono">5 modes</td><td style="text-align:right" class="ts-pv-mono">Hidden in Export</td></tr>
          </tbody>
        </table>
      </div>
    </div>`;
  }
  return `<div class="ts-pv-content ts-pv-title-layout ts-pv-pad">
    <div class="ts-pv-kicker" data-bind-kind="body" data-bind-role="muted" data-bind-label="Caption" tabindex="0">Presentation Theme Preview</div>
    <h1 class="ts-pv-h1" data-bind-kind="heading" data-bind-role="ink" data-bind-label="Heading" tabindex="0">${esc(t.name || 'Untitled Theme')}</h1>
    <p class="ts-pv-subtitle" data-bind-kind="body" data-bind-role="muted" data-bind-label="Subtitle" tabindex="0">Select any text, background, glow, or button to customize it directly.</p>
    <div class="ts-pv-row-actions">
      <button type="button" class="${btnCls}" data-bind-kind="button" data-bind-role="accent" data-bind-label="Primary Button">Get Started</button>
      <span class="ts-pv-mono ts-pv-meta" data-bind-role="muted">${esc(String(t.tokens.surface || '').toUpperCase())} · ${esc(String(t.tokens.ink || '').toUpperCase())} · ${esc(String(t.tokens.accent || '').toUpperCase())}</span>
    </div>
  </div>`;
}

export function mountThemeStudioUI(ctx) {
  const {
    lifecycle,
    themeHelpers: TH,
    patternHelpers: PH,
    themeStudioHelpers: TSH,
    getActiveTheme,
    getDeckSlidesSnapshot,
    getCurrentSlideIndex,
    renderSlideSnapshot,
    applyThemeToPresentation,
    applyPresentationLayers,
    loadCustomThemes,
    saveCustomThemes,
    readCustomThemesState,
    mutateCustomThemes,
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
            <div class="ts-identity"><span class="ts-brand-title">Theme Studio</span>
              <span id="ts-destinations" role="status"></span>
            </div>
            <input id="ts-theme-name" type="text" maxlength="80" class="ts-name-input" aria-label="Theme name" placeholder="Untitled Theme" />
            <span id="ts-dirty-dot" class="ts-dirty-dot" hidden title="Unsaved changes"></span>
          </div>
          <div class="ts-header-actions">
            <button type="button" id="ts-btn-undo" class="ts-btn" title="Undo (Ctrl+Z)">Undo</button>
            <button type="button" id="ts-btn-redo" class="ts-btn" title="Redo (Ctrl+Shift+Z)">Redo</button>
            <button type="button" id="ts-btn-preview-expand" class="ts-btn ts-hide-sm" title="Expand preview">Preview</button>
            <button type="button" id="ts-btn-save" class="ts-btn" title="Save to My Themes">Save<span class="ts-hide-sm"> to My themes</span></button>
            <button type="button" id="ts-btn-apply" class="ts-btn ts-btn-primary" title="Apply theme to presentation">Apply<span class="ts-hide-sm"> to deck</span></button>
            <div class="ts-overflow-wrap">
              <button type="button" id="ts-btn-overflow" class="ts-btn" aria-haspopup="menu" aria-expanded="false" aria-label="More actions" title="More actions">⋯</button>
              <div id="ts-overflow-menu" class="ts-overflow-menu" role="menu" hidden>
                <button type="button" id="ts-btn-new" role="menuitem">New from Active</button>
                <button type="button" id="ts-btn-blank" role="menuitem">Blank Theme</button>
                <button type="button" id="ts-btn-dup" role="menuitem">Duplicate</button>
                <button type="button" id="ts-btn-rename" role="menuitem">Rename</button>
                <button type="button" id="ts-btn-reset" role="menuitem">Reset to Opening</button>
                <hr />
                <button type="button" id="ts-btn-import" role="menuitem">Import JSON…</button>
                <button type="button" id="ts-btn-export" role="menuitem">Export JSON</button>
                <button type="button" id="ts-btn-delete-saved" role="menuitem" class="ts-danger-item" hidden>Delete Saved Theme</button>
              </div>
            </div>
            <button type="button" id="ts-btn-close" class="ts-btn" aria-label="Close Theme Studio">×</button>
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
              <div class="ts-seg" role="tablist" aria-label="Preview source">
                <button type="button" id="ts-src-my" class="ts-seg-btn" role="tab">My Slides</button>
                <button type="button" id="ts-src-sample" class="ts-seg-btn is-active" role="tab">Sample Slides</button>
              </div>
              <div id="ts-slide-tabs" class="ts-seg" role="tablist" aria-label="Slide preview examples"></div>
              <div class="ts-preview-toggles">
                <div class="ts-seg" aria-label="Compare view">
                  <button type="button" data-compare-view="edited" class="ts-seg-btn is-active">Edited</button>
                  <button type="button" data-compare-view="original" class="ts-seg-btn">Original</button>
                  <button type="button" data-compare-view="compare" class="ts-seg-btn">Compare</button>
                </div>

              </div>
            </div>
            <div class="ts-stage-wrap">
              <div id="ts-stage-compare-host" class="ts-stage-compare-host">
                <div class="ts-compare-pane" id="ts-orig-pane" hidden>
                  <span class="ts-pane-tag">Original</span>
                  <div id="kds-ts-original-stage" class="ts-preview-stage-orig"></div>
                </div>
                <div class="ts-compare-pane" id="ts-edited-pane">
                  <span class="ts-pane-tag" id="ts-edited-tag" hidden>Edited</span>
                  <div id="kds-ts-preview-stage" class="ts-preview-stage" data-preview-slide="title"></div>
                  <div id="ts-hover-badge" class="ts-hover-badge" hidden></div>
                </div>
              </div>
              <div id="ts-layer-chooser" class="ts-layer-chooser" hidden role="menu" aria-label="Choose overlapping layer"></div>
            </div>
            <div class="ts-preview-footer">
              <div class="ts-slide-pager">
                <button type="button" id="ts-slide-prev" class="ts-mini-btn" aria-label="Previous slide">←</button>
                <span id="ts-slide-counter" class="ts-mono">Slide 1 of 7</span>
                <button type="button" id="ts-slide-next" class="ts-mini-btn" aria-label="Next slide">→</button>
              </div>
              <div class="ts-seg" aria-label="Preview interaction mode">
                <button type="button" id="ts-pv-customize" class="ts-seg-btn is-active">Customize</button>
                <button type="button" id="ts-pv-interact" class="ts-seg-btn">Interact</button>
              </div>
              <details class="ts-playback">
                <summary class="ts-btn">Preview options</summary>
                <div class="ts-seg">
                <button type="button" id="ts-btn-grid-toggle" class="ts-btn ts-btn-sm" title="Toggle the theme layout grid">Grid</button>
                <button type="button" id="ts-mode-static" class="ts-seg-btn">Static</button>
                <button type="button" id="ts-mode-anim" class="ts-seg-btn is-active">Animated</button>
                <button type="button" id="ts-btn-play-pause" class="ts-seg-btn">Pause</button>
                </div>
              </details>
            </div>
            <div id="ts-fixed-note" class="ts-fixed-note" hidden></div>
            <div id="ts-stage-status" role="status" class="ts-stage-note">Draft changes stay here until applied.</div>
          </main>
          <aside class="ts-inspector" id="ts-inspector-pane" aria-label="Theme controls">
            <button type="button" id="ts-sheet-handle" class="ts-sheet-handle" aria-label="Toggle controls sheet"><span></span></button>
            <div id="ts-inspector-body" class="ts-inspector-body"></div>
          </aside>
        </div>
        <nav id="ts-mobile-bottom-nav" class="ts-mobile-bottom-nav" aria-label="Mobile sections">
          <button type="button" data-section="styles">Styles</button>
          <button type="button" data-section="colors" class="is-active">Colors</button>
          <button type="button" data-section="fonts">Fonts</button>
          <button type="button" data-section="decorations">Decor</button>
          <button type="button" id="ts-mobile-more">More</button>
        </nav>
        <div id="ts-unsaved-dialog" class="ts-confirm-backdrop" hidden role="alertdialog" aria-modal="true" aria-labelledby="ts-unsaved-title">
          <div class="ts-confirm-card">
            <h3 id="ts-unsaved-title">Unsaved theme changes</h3>
            <p>Your draft changes haven't been saved or applied yet. What would you like to do?</p>
            <div class="ts-row" style="justify-content:flex-end;gap:6px;margin-top:12px">
              <button type="button" id="ts-unsaved-discard" class="ts-btn">Discard</button>
              <button type="button" id="ts-unsaved-keep" class="ts-btn">Keep editing</button>
              <button type="button" id="ts-unsaved-save" class="ts-btn ts-btn-primary">Save Theme</button>
            </div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  const modal = document.getElementById('kds-theme-studio-modal');
  const nameInput = document.getElementById('ts-theme-name');
  const dirtyDot = document.getElementById('ts-dirty-dot');
  const navList = document.getElementById('ts-nav-list');
  const savedListHost = document.getElementById('ts-saved-themes-list');
  const slideTabsHost = document.getElementById('ts-slide-tabs');
  const previewStage = document.getElementById('kds-ts-preview-stage');
  const originalStage = document.getElementById('kds-ts-original-stage');
  const origPane = document.getElementById('ts-orig-pane');
  const editedTag = document.getElementById('ts-edited-tag');
  const compareHost = document.getElementById('ts-stage-compare-host');
  const hoverBadge = document.getElementById('ts-hover-badge');
  const layerChooser = document.getElementById('ts-layer-chooser');
  const inspectorBody = document.getElementById('ts-inspector-body');
  const inspectorPane = document.getElementById('ts-inspector-pane');
  const stageStatus = document.getElementById('ts-stage-status');
  const fixedNote = document.getElementById('ts-fixed-note');
  const slideCounter = document.getElementById('ts-slide-counter');
  const importFileInput = document.getElementById('ts-import-file');
  const overflowBtn = document.getElementById('ts-btn-overflow');
  const overflowMenu = document.getElementById('ts-overflow-menu');
  const btnDeleteSaved = document.getElementById('ts-btn-delete-saved');
  const unsavedDialog = document.getElementById('ts-unsaved-dialog');

  const btnUndo = document.getElementById('ts-btn-undo');
  const btnRedo = document.getElementById('ts-btn-redo');
  const btnModeStatic = document.getElementById('ts-mode-static');
  const btnModeAnim = document.getElementById('ts-mode-anim');
  const btnPlayPause = document.getElementById('ts-btn-play-pause');
  const btnGridToggle = document.getElementById('ts-btn-grid-toggle');
  const btnPreviewExpand = document.getElementById('ts-btn-preview-expand');

  const prefs = loadEditorPrefs();
  // Copy editable values, but share the save baseline within one opened draft.
  // A successful save advances that draft's baseline even for earlier edits.
  // Loading another theme (even the same ID) starts an independent baseline.
  const history = createHistoryStack(50, ({ draft, source }) => ({ draft: clone(draft), source }));

  const state = {
    open: false,
    section: prefs.lastSection || DEFAULT_EDITOR_PREFS.lastSection,
    colorMode: prefs.colorMode || 'simple',
    protectReadability: prefs.protectReadability !== false,
    matchRelatedColors: prefs.matchRelatedColors !== false,
    previewSource: 'sample', // 'sample' | 'my'
    previewSlide: 'title',
    mySlideIdx: 0,
    compareView: 'edited', // 'edited' | 'original' | 'compare'
    interactMode: false, // false = Customize, true = Interact
    animatedMode: true,
    playing: true,
    expandedPreview: false,
    sheetExpanded: false,
    selectedDecorId: null,
    focusedGlow: false,
    focusedStopIdx: null,
    decorCategory: 'atmospheric',
    shapeAnimOpen: false,
    styleFilter: 'all',
    styleCategory: 'All',
    partialScope: 'all',
    showReview: false,
    conflicts: [],
    session: null,
    mySlidesSnap: [],
    source: null,
    appliedSource: null,
    sidebarSnapshotRaw: null,
    myThemesSnapshotRaw: null,
    storageError: null,
  };

  let disposeMySlideEdited = null;
  let disposeMySlideOrig = null;
  let previewRaf = 0;

  const listen = (el, evt, fn, opts) => {
    if (!el) return;
    if (lifecycle && typeof lifecycle.on === 'function') lifecycle.on(el, evt, fn, opts);
    else el.addEventListener(evt, fn, opts);
  };

  const getDraft = () => state.session?.draft || null;

  function startDraftSource(id, raw) {
    state.source = { id, raw, saved: state.session.savedSnapshot };
  }

  function historyEntry(draft = getDraft()) {
    return { draft, source: state.source };
  }

  function restoreEntry({ draft, source }) {
    state.source = source;
    state.session.draft = normalizeDraft(draft);
    if (source.id) state.session.draft.id = source.id;
    markDraftSaved(state.session, source.saved);
    state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.session.draft.name || '';
    syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
  }

  function normalizeDraft(raw) {
    const base = normalizeCompatibleTheme(raw || {});
    base.canvas = TSH.normalizeCanvasBackground(base.canvas, base.tokens.surface, base.tokens.surfaceSoft);
    base.layoutGrid = PH.normalizeLayoutGrid(base.layoutGrid || { enabled: false, kind: 'square', spacing: 40, columns: 12, color: '#2563EB', opacity: 22 });
    base.decorations = TSH.normalizeDecorations(base.decorations || []);
    base.motion = TSH.normalizeMotionConfig(base.motion || { enabled: false, preset: 'none' });
    base.typography = TSH.normalizeTypography(base.typography || {});
    base.geometry = TSH.normalizeGeometry(base.geometry || {}, base.radius, base.shadow);
    base.paletteConfig = getDefaultPaletteConfig(base);
    return base;
  }

  function schedulePreviewRender() {
    if (previewRaf) return;
    previewRaf = requestAnimationFrame(() => {
      previewRaf = 0;
      renderPreview();
    });
  }

  function setStatus(msg, isError = false) {
    if (!stageStatus) return;
    stageStatus.classList.toggle('is-error', Boolean(isError));
    stageStatus.textContent = msg || 'Draft changes stay here until applied.';
  }

  function readSavedSnap() {
    if (typeof readCustomThemesState === 'function') return readCustomThemesState();
    const list = typeof loadCustomThemes === 'function' ? loadCustomThemes() : [];
    return {
      ok: true,
      raw: JSON.stringify(list),
      list,
      repairNeeded: false,
      reason: 'ok',
      error: null,
    };
  }

  function runThemeMutation(intent) {
    if (typeof mutateCustomThemes === 'function') return mutateCustomThemes(intent);
    return {
      ok: false,
      list: [],
      raw: null,
      saved: null,
      removed: null,
      reason: 'write-failed',
      message: 'Storage unavailable. Theme mutation guard is missing.',
    };
  }

  function syncDirtyUi() {
    if (!state.session) return;
    const unsaved = isDraftDirtyVsSaved(state.session);
    const unapplied = isDraftDirtyVsApplied(state.session);
    if (dirtyDot) dirtyDot.hidden = !unsaved && !unapplied;
    const snap = readSavedSnap();
    state.storageError = snap.ok ? null : snap.error;
    const record = state.source.id && state.source.id === state.session.draft.id
      ? snap.list.find((x) => x.id === state.source.id) : null;
    const hasSavedMatch = Boolean(record);
    const saved = hasSavedMatch && !unsaved && (snap.raw === state.source.raw ||
      themeSnapshotKey(normalizeDraft(record)) === state.session.savedKey);
    const destination = document.getElementById('ts-destinations');
    const message = themeDestinations(saved, !unapplied, snap.ok);
    if (destination.textContent !== message) destination.textContent = message;
    if (btnDeleteSaved) {
      btnDeleteSaved.hidden = !hasSavedMatch;
      btnDeleteSaved.disabled = !snap.ok;
    }
  }

  function syncUndoButtons() {
    if (btnUndo) btnUndo.disabled = history.undoStack.length === 0;
    if (btnRedo) btnRedo.disabled = history.redoStack.length === 0;
    syncDirtyUi();
  }

  function mutateDraft(fn, { commit = true, rerenderInspector = true, raf = false } = {}) {
    const d = getDraft();
    if (!d) return;
    beginHistoryGesture(history, historyEntry(d));
    fn(d);
    state.session.draft = normalizeDraft(d);
    if (commit) {
      commitHistoryGesture(history, historyEntry(), (a, b) => themeSnapshotKey(a.draft) === themeSnapshotKey(b.draft));
    }
    syncUndoButtons();
    if (raf && !commit) schedulePreviewRender();
    else renderPreview();
    if (rerenderInspector) renderInspector();
    if (nameInput && document.activeElement !== nameInput) nameInput.value = state.session.draft.name || '';
  }

  function cleanupMySlides() {
    if (disposeMySlideEdited) { try { disposeMySlideEdited(); } catch {} disposeMySlideEdited = null; }
    if (disposeMySlideOrig) { try { disposeMySlideOrig(); } catch {} disposeMySlideOrig = null; }
  }

  function syncPreviewChrome() {
    const d = getDraft();
    btnModeStatic?.classList.toggle('is-active', !state.animatedMode);
    btnModeAnim?.classList.toggle('is-active', state.animatedMode);
    if (btnPlayPause) {
      btnPlayPause.textContent = state.playing ? 'Pause' : 'Play';
      btnPlayPause.disabled = !state.animatedMode;
    }
    btnGridToggle?.classList.toggle('is-active', Boolean(d?.layoutGrid?.enabled));
    btnPreviewExpand?.classList.toggle('is-active', state.expandedPreview);
    modal?.classList.toggle('is-expanded-preview', state.expandedPreview);
    inspectorPane?.classList.toggle('is-sheet-open', state.sheetExpanded);

    document.getElementById('ts-src-my')?.classList.toggle('is-active', state.previewSource === 'my');
    document.getElementById('ts-src-sample')?.classList.toggle('is-active', state.previewSource === 'sample');
    for (const id of ['ts-src-my', 'ts-src-sample']) {
      const tab = document.getElementById(id);
      const selected = id === 'ts-src-' + state.previewSource;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    if (slideTabsHost) slideTabsHost.hidden = state.previewSource === 'my';

    document.getElementById('ts-pv-customize')?.classList.toggle('is-active', !state.interactMode);
    document.getElementById('ts-pv-interact')?.classList.toggle('is-active', state.interactMode);
    previewStage?.classList.toggle('is-customize-mode', !state.interactMode);
    previewStage?.classList.toggle('is-interact-mode', state.interactMode);
    previewStage?.querySelectorAll('.ts-myslide-el').forEach((node) => {
      if (state.interactMode) {
        node.removeAttribute('role');
        node.removeAttribute('aria-label');
        node.removeAttribute('tabindex');
      } else {
        node.tabIndex = 0;
        node.setAttribute('role', 'button');
        node.setAttribute('aria-label', `${node.dataset.bindLabel || 'Element'}: customize`);
      }
    });

    modal?.querySelectorAll('[data-compare-view]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.compareView === state.compareView);
    });
    modal.querySelectorAll('[data-compare-view], #ts-pv-customize, #ts-pv-interact, #ts-mode-anim, #ts-mode-static, #ts-btn-grid-toggle, #ts-btn-preview-expand')
      .forEach(button => button.setAttribute('aria-pressed', String(button.classList.contains('is-active'))));
    slideTabsHost?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.slideTab === state.previewSlide);
      b.setAttribute('aria-selected', String(b.dataset.slideTab === state.previewSlide));
      b.tabIndex = b.dataset.slideTab === state.previewSlide ? 0 : -1;
    });
    navList?.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.section === state.section);
      b.setAttribute('aria-current', b.dataset.section === state.section ? 'page' : 'false');
    });
    modal?.querySelectorAll('#ts-mobile-bottom-nav [data-section]').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.section === state.section);
    });

    if (slideCounter) {
      if (state.previewSource === 'my') {
        const total = Math.max(1, state.mySlidesSnap.length);
        slideCounter.textContent = `Slide ${state.mySlideIdx + 1} of ${total}`;
      } else {
        const idx = Math.max(0, SLIDE_PREVIEW_TABS.findIndex(([id]) => id === state.previewSlide));
        slideCounter.textContent = `Sample ${idx + 1} of ${SLIDE_PREVIEW_TABS.length}`;
      }
    }
  }

  function renderNavAndTabs() {
    if (navList) {
      navList.innerHTML = STUDIO_NAV_SECTIONS.map(
        (s) => `<button type="button" class="ts-nav-btn" data-section="${s.id}"><span class="ts-nav-ico" aria-hidden="true">${s.icon}</span><span>${esc(s.label)}</span></button>`,
      ).join('');
      navList.querySelectorAll('button').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.section = btn.dataset.section;
          state.focusedGlow = false;
          saveEditorPrefs({ lastSection: state.section });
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
          state.previewSource = 'sample';
          state.previewSlide = btn.dataset.slideTab;
          syncPreviewChrome();
          renderPreview();
        });
      });
    }
  }

  function renderSavedThemesList() {
    if (!savedListHost) return;
    const snap = readSavedSnap();
    state.sidebarSnapshotRaw = snap.raw;
    state.storageError = snap.ok ? null : snap.error;
    const list = snap.list;
    savedListHost.innerHTML = '';
    if (!snap.ok) {
      const warn = document.createElement('div');
      warn.setAttribute('role', 'alert');
      warn.className = 'ts-muted-note';
      warn.style.cssText = 'color:#b91c1c;border:1px solid #fca5a5;background:#fef2f2;padding:6px 8px;border-radius:8px;margin-bottom:6px;line-height:1.35';
      const msg = document.createElement('div');
      msg.textContent = `${snap.error || 'Saved themes cannot be read.'} Edits are paused.`;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'ts-btn ts-btn-sm';
      retry.style.marginTop = '4px';
      retry.textContent = 'Retry';
      retry.addEventListener('click', () => {
        refreshSavedThemes();
        renderCustomThemesRail?.();
      });
      warn.append(msg, retry);
      savedListHost.appendChild(warn);
      if (!list.length) return;
    }
    if (!list.length) {
      savedListHost.innerHTML = '<div class="ts-muted-note">No saved themes yet.</div>';
      return;
    }
    const capturedRaw = snap.raw;
    list.forEach((rawTh) => {
      const th = TH.serializeCustomThemeEntry(rawTh.name, rawTh);
      const row = document.createElement('div');
      row.className = 'ts-saved-row';
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'ts-saved-open';
      openBtn.dataset.savedId = String(rawTh.id || '');
      openBtn.innerHTML = `<span class="ts-saved-name">${esc(th.name)}</span><span class="ts-swatches"><i style="background:${esc(th.tokens.surface)}"></i><i style="background:${esc(th.tokens.ink)}"></i><i style="background:${esc(th.tokens.accent)}"></i></span>`;
      openBtn.addEventListener('click', () => {
        const latestSnap = readSavedSnap();
        const latestMatch = latestSnap.list.find((x) => x.id && rawTh.id && x.id === rawTh.id);
        const chosen = latestMatch || rawTh;
        pushHistorySnapshot(history, historyEntry());
        state.session.draft = normalizeDraft(chosen);
        markDraftSaved(state.session, state.session.draft);
        startDraftSource(latestSnap.ok && latestMatch ? state.session.draft.id : null, latestSnap.raw);
        state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
        if (nameInput) nameInput.value = state.session.draft.name || '';
        syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
        setStatus(`Loaded "${th.name}".`);
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ts-saved-del';
      delBtn.textContent = '×';
      delBtn.title = `Delete ${th.name}`;
      delBtn.dataset.savedId = String(rawTh.id || '');
      delBtn.disabled = !snap.ok;
      delBtn.addEventListener('click', () => {
        const res = runThemeMutation({ type: 'delete', id: rawTh.id, expectedRaw: capturedRaw });
        if (!res.ok) {
          refreshSavedThemes();
          renderCustomThemesRail?.();
          setStatus(res.message || 'Storage unavailable. Could not delete theme.', true);
          return;
        }
        refreshSavedThemes();
        renderCustomThemesRail?.();
        setStatus(`Deleted "${th.name}".`);
      });
      row.append(openBtn, delBtn);
      savedListHost.appendChild(row);
    });
  }

  function refreshSavedThemes() {
    renderSavedThemesList();
    if (state.open && state.section === 'my-themes') renderInspector();
    syncDirtyUi();
  }

  function renderStageInto(target, themeToUse, isOriginal = false) {
    if (!target || !themeToUse) return null;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const allowMotion = state.animatedMode && !reduced && !isOriginal;
    if (state.previewSource === 'my' && typeof renderSlideSnapshot === 'function' && state.mySlidesSnap[state.mySlideIdx]) {
      return renderSlideSnapshot(state.mySlidesSnap[state.mySlideIdx], themeToUse, target, {
        scopeId: isOriginal ? 'ts-orig-my' : 'ts-edit-my',
        slideIndex: state.mySlideIdx,
        slides: state.mySlidesSnap,
        includeLayoutGrid: !isOriginal,
        allowMotion,
        motionPaused: !state.playing,
        useThemeStudioStyles: !isOriginal,
        interactiveBindings: !isOriginal && !state.interactMode,
        onNavigate: (targetSlideId) => {
          const nextIdx = state.mySlidesSnap.findIndex((sl) => sl && sl.id === targetSlideId);
          if (nextIdx >= 0) {
            state.mySlideIdx = nextIdx;
            renderPreview();
            syncPreviewChrome();
          }
        },
      });
    }
    target.dataset.previewSlide = state.previewSlide;
    target.dataset.motionPaused = allowMotion && state.playing ? '0' : '1';
    target.dataset.staticPreview = state.animatedMode ? '0' : '1';
    let fg = target.querySelector('.ts-pv-fg');
    if (!fg) {
      fg = document.createElement('div');
      fg.className = 'ts-pv-fg';
      target.appendChild(fg);
    }
    fg.innerHTML = buildSlidePreviewMarkup(state.previewSlide, themeToUse);
    applyPresentationLayers(target, themeToUse, {
      scopeId: isOriginal ? 'ts-orig' : 'ts-preview',
      includeLayoutGrid: !isOriginal,
      allowMotion,
      motionPaused: !state.playing,
    });
    return null;
  }

  function renderPreview() {
    const d = getDraft();
    if (!previewStage || !d) return;
    cleanupMySlides();
    const isNarrow = window.innerWidth < 768;
    const effectiveCompare = state.compareView === 'compare' && isNarrow ? 'edited' : state.compareView;
    const showOrig = effectiveCompare === 'original' || effectiveCompare === 'compare';
    const showEdited = effectiveCompare !== 'original';

    if (origPane) origPane.hidden = !showOrig;
    const editedPane = document.getElementById('ts-edited-pane');
    if (editedPane) editedPane.hidden = !showEdited;
    if (editedTag) editedTag.hidden = effectiveCompare !== 'compare';
    compareHost?.classList.toggle('is-split', effectiveCompare === 'compare');

    if (showOrig && originalStage) {
      disposeMySlideOrig = renderStageInto(originalStage, state.session.appliedSnapshot, true);
    }
    if (showEdited) {
      disposeMySlideEdited = renderStageInto(previewStage, d, false);
    }

    if (fixedNote) {
      if (state.previewSource === 'my' && state.mySlidesSnap[state.mySlideIdx]) {
        const notes = scanSlideFixedColors(state.mySlidesSnap[state.mySlideIdx]);
        if (notes.length) {
          fixedNote.hidden = false;
          fixedNote.textContent = `Fixed colors on this slide (${notes.map((n) => `${n.count} ${n.label}`).join(', ')}) stay protected until manually changed on the slide.`;
        } else {
          fixedNote.hidden = true;
        }
      } else {
        fixedNote.hidden = true;
      }
    }
  }

  const bindingHint = document.createElement('span');
  bindingHint.id = 'ts-color-hint';
  bindingHint.hidden = true;
  bindingHint.setAttribute('role','status');
  previewStage.parentElement.append(bindingHint);
  function clearReverseHighlights() {
    bindingHint.hidden = true;
    previewStage?.querySelectorAll('.ts-reverse-hl').forEach((el) => el.classList.remove('ts-reverse-hl'));
  }

  function applyReverseHighlight(role, label) {
    clearReverseHighlights();
    if (!previewStage || !role || state.interactMode || state.compareView === 'original') return;
    for (const sel of getRoleBindingSelectors(role)) {
      previewStage.querySelectorAll(sel).forEach((el) => el.classList.add('ts-reverse-hl'));
    }
    const linked = previewStage.querySelector('.ts-reverse-hl');
    bindingHint.textContent = linked ? label : `${label} · No linked region in this view`;
    bindingHint.hidden = false;
  }

  function activatePreviewBinding(kind, opts = {}) {
    state.focusedGlow = false;
    state.focusedStopIdx = null;
    if (kind === 'heading' || kind === 'body') {
      state.section = 'fonts';
    } else if (kind === 'background' || kind === 'pattern') {
      state.section = 'background';
    } else if (kind === 'glow') {
      const effects = detectAmbientEffects(getDraft());
      if (opts.layerId) {
        state.selectedDecorId = opts.layerId;
        state.focusedGlow = true;
        state.section = 'decorations';
      } else if (opts.source === 'canvas-gradient') {
        state.focusedStopIdx = opts.stopIndex ?? 0;
        state.section = 'background';
      } else if (effects[0]?.source === 'decoration') {
        state.selectedDecorId = effects[0].layerId;
        state.focusedGlow = true;
        state.section = 'decorations';
      } else if (effects[0]?.source === 'canvas-gradient') {
        state.focusedStopIdx = effects[0].stopIndex ?? 0;
        state.section = 'background';
      } else {
        state.section = 'background';
      }
    } else if (kind === 'decoration') {
      if (opts.layerId) state.selectedDecorId = opts.layerId;
      state.section = 'decorations';
    } else if (kind === 'button' || kind === 'card' || kind === 'divider' || kind === 'shape') {
      state.section = 'shapes';
    } else if (kind === 'chart') {
      state.section = 'colors';
    }
    syncPreviewChrome();
    renderInspector();
    if (window.innerWidth > 1050 && opts.role && state.section !== 'colors') {
      const roles = { ink:'mainText', muted:'secondaryText', accent:'primary', surface:'background', surfaceSoft:'cards' };
      const key = roles[opts.role];
      if (key) {
        const shortcut = document.createElement('button');
        shortcut.className = 'ts-btn ts-link-color';
        shortcut.textContent = `Edit linked color · ${opts.label || kind}`;
        shortcut.onclick = () => {
          state.section = 'colors';
          syncPreviewChrome();
          renderInspector();
          const control = document.getElementById('ts-simple-' + key) || document.getElementById('ts-tok-' + opts.role);
          control?.focus();
        };
        inspectorBody.prepend(shortcut);
        inspectorBody.scrollTop = 0;
      }
    }
    if (window.innerWidth < 768) {
      state.sheetExpanded = true;
      inspectorPane?.classList.add('is-sheet-open');
    }
  }

  function renderInspector() {
    clearReverseHighlights();
    const d = getDraft();
    if (!inspectorBody || !d) return;
    if (state.section === 'styles') inspectorBody.innerHTML = renderStylesPanel(d, state.styleFilter, state.styleCategory, state.partialScope);
    else if (state.section === 'colors') inspectorBody.innerHTML = renderColorsPanel(d, {
      mode: state.colorMode,
      protectReadability: state.protectReadability,
      matchRelatedColors: state.matchRelatedColors,
      conflicts: state.conflicts,
      showReview: state.showReview,
      savedPalettes: loadSavedPalettes(),
    });
    else if (state.section === 'fonts') inspectorBody.innerHTML = renderFontsPanel(d, TSH);
    else if (state.section === 'background') inspectorBody.innerHTML = renderBackgroundPanel(d, PH, state.focusedStopIdx);
    else if (state.section === 'decorations') inspectorBody.innerHTML = renderDecorationsPanel(d, TSH, state.decorCategory, state.selectedDecorId, state.shapeAnimOpen, state.focusedGlow);
    else if (state.section === 'shapes') inspectorBody.innerHTML = renderShapesPanel(d);
    else if (state.section === 'animation') inspectorBody.innerHTML = renderAnimationPanel(d, TSH, state.animatedMode, state.playing);
    else if (state.section === 'my-themes') {
      const snap = readSavedSnap();
      state.myThemesSnapshotRaw = snap.raw;
      state.storageError = snap.ok ? null : snap.error;
      inspectorBody.innerHTML = renderMyThemesPanel(snap.list, TH, snap.ok ? null : snap.error);
    }
    bindInspectorEvents();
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
    el.addEventListener('change', () => onChange(Number(el.value)));
  }

  function runSmartGenerate({ nextSeed, targetMode, style } = {}) {
    const d = getDraft();
    if (!d) return;
    const pc = d.paletteConfig || getDefaultPaletteConfig(d);
    const primaryInput = document.getElementById('ts-primary-color');
    const primary = primaryInput?.value || pc.primaryColor || d.tokens.accent;
    const nextStyle = style || document.getElementById('ts-pal-style')?.value || pc.style;
    const res = generateSmartPalette({
      primaryColor: primary,
      style: nextStyle,
      mode: targetMode || pc.mode,
      seed: nextSeed ?? pc.seed,
      currentTokens: d.tokens,
      lockedTokens: d.lockedTokens,
      manualOverrides: d.manualOverrides,
      protectReadability: state.protectReadability,
    });
    state.conflicts = res.conflicts;
    mutateDraft((draft) => {
      draft.tokens = res.tokens;
      draft.cream = res.tokens.surface;
      draft.black = res.tokens.ink;
      draft.orange = res.tokens.accent;
      draft.border = res.tokens.border;
      draft.vizPalette = res.vizPalette;
      draft.paletteConfig = res.paletteConfig;
    });
    if (res.conflicts.length) setStatus(res.conflicts[0].message, true);
    else if (res.preservedKeys.length) setStatus(`Generated palette (preserved ${res.preservedKeys.length} protected color${res.preservedKeys.length === 1 ? '' : 's'}).`);
    else setStatus(`Generated ${nextStyle} ${res.paletteConfig.mode} palette.`);
  }

  function bindInspectorEvents() {
    if (!inspectorBody) return;
    const d = getDraft();
    if (!d) return;

    // Reverse highlighting on hover/focus of token controls
    inspectorBody.querySelectorAll('[data-bind-hover]').forEach((el) => {
      const role = el.dataset.bindHover;
      const label = el.querySelector('input')?.getAttribute('aria-label') || el.querySelector('.ts-token-name')?.textContent || role;
      el.addEventListener('mouseenter', () => applyReverseHighlight(role, label));
      el.addEventListener('focusin', () => applyReverseHighlight(role, label));
      el.addEventListener('mouseleave', clearReverseHighlights);
      el.addEventListener('focusout', clearReverseHighlights);
    });

    // STYLES
    document.getElementById('ts-partial-scope')?.addEventListener('change', (e) => { state.partialScope = e.target.value; });
    inspectorBody.querySelectorAll('[data-style-filter]').forEach((b) => {
      b.addEventListener('click', () => { state.styleFilter = b.dataset.styleFilter; renderInspector(); });
    });
    document.getElementById('ts-pal-category')?.addEventListener('change', (e) => { state.styleCategory = e.target.value; renderInspector(); });
    inspectorBody.querySelectorAll('[data-builtin-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const src = TH.BUILTIN_THEME_PRESETS.find((x) => (x.id || x.name) === b.dataset.builtinId);
        if (!src) return;
        mutateDraft((draft) => { Object.assign(draft, normalizeDraft(applyPartialStyle(draft, src, state.partialScope))); });
        setStatus(`Applied ${src.name} (${state.partialScope}).`);
      });
    });
    inspectorBody.querySelectorAll('[data-curated-id]').forEach((b) => {
      b.addEventListener('click', () => {
        const preset = CURATED_PALETTES.find((x) => x.id === b.dataset.curatedId);
        if (!preset) return;
        const src = buildThemeFromPreset(preset);
        mutateDraft((draft) => { Object.assign(draft, normalizeDraft(applyPartialStyle(draft, src, state.partialScope))); });
        setStatus(`Applied ${preset.name} (${state.partialScope}).`);
      });
    });

    // COLORS: Mode switch (NEVER regenerates or pushes history!)
    inspectorBody.querySelectorAll('[data-color-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        state.colorMode = b.dataset.colorMode;
        saveEditorPrefs({ colorMode: state.colorMode });
        renderInspector();
      });
    });
    document.getElementById('ts-primary-color')?.addEventListener('input', (e) => {
      const chip = e.target.nextElementSibling;
      if (chip) chip.textContent = e.target.value.toUpperCase();
    });
    document.getElementById('ts-pal-style')?.addEventListener('change', (e) => runSmartGenerate({ style: e.target.value }));
    inspectorBody.querySelectorAll('[data-pal-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        const targetMode = b.dataset.palMode;
        const res = convertPaletteMode(getDraft(), targetMode, state.protectReadability);
        state.conflicts = res.conflicts;
        mutateDraft((draft) => {
          draft.tokens = res.tokens;
          draft.cream = res.tokens.surface;
          draft.black = res.tokens.ink;
          draft.orange = res.tokens.accent;
          draft.border = res.tokens.border;
          draft.vizPalette = res.vizPalette;
          draft.paletteConfig = res.paletteConfig;
        });
        setStatus(`Converted to ${targetMode} palette.`);
      });
    });
    document.getElementById('ts-btn-gen-harmony')?.addEventListener('click', () => runSmartGenerate());
    document.getElementById('ts-btn-shuffle-pal')?.addEventListener('click', () => {
      const cur = getDraft()?.paletteConfig?.seed ?? 1;
      runSmartGenerate({ nextSeed: cur + 1 });
    });
    document.getElementById('ts-btn-browse-pal')?.addEventListener('click', () => {
      state.section = 'styles';
      saveEditorPrefs({ lastSection: 'styles' });
      syncPreviewChrome();
      renderInspector();
    });
    document.getElementById('ts-opt-match-related')?.addEventListener('change', (e) => {
      state.matchRelatedColors = e.target.checked;
      saveEditorPrefs({ matchRelatedColors: state.matchRelatedColors });
    });
    document.getElementById('ts-opt-protect-read')?.addEventListener('change', (e) => {
      state.protectReadability = e.target.checked;
      saveEditorPrefs({ protectReadability: state.protectReadability });
    });

    // Simple 6-control color editing
    inspectorBody.querySelectorAll('[data-simple-color]').forEach((inp) => {
      const ctrl = inp.dataset.simpleColor;
      const apply = (commit) => {
        mutateDraft((draft) => {
          const out = applyLinkedColorEdit(draft, ctrl, inp.value, state.matchRelatedColors);
          Object.assign(draft, out.theme);
          const mapRole = { background: 'surface', mainText: 'ink', secondaryText: 'muted', primary: 'accent', cards: 'surfaceSoft', decorations: 'selection' };
          const key = mapRole[ctrl];
          if (key) {
            recordManualOverride(draft, key);
            draft.lockedTokens = Array.from(new Set([...(draft.lockedTokens || []), key]));
          }
        }, { commit, rerenderInspector: commit, raf: !commit });
      };
      inp.addEventListener('input', () => apply(false));
      inp.addEventListener('change', () => apply(true));
    });

    // Advanced 16-role color & hex editing
    inspectorBody.querySelectorAll('[data-ts-token]').forEach((inp) => {
      const key = inp.dataset.tsToken;
      const apply = (val, commit) => {
        mutateDraft((draft) => {
          draft.tokens[key] = val;
          if (key === 'surface') draft.cream = val;
          if (key === 'ink') draft.black = val;
          if (key === 'accent') draft.orange = val;
          if (key === 'border') draft.border = val;
          recordManualOverride(draft, key);
          draft.lockedTokens = Array.from(new Set([...(draft.lockedTokens || []), key]));
        }, { commit, rerenderInspector: commit, raf: !commit });
      };
      inp.addEventListener('input', () => apply(inp.value, false));
      inp.addEventListener('change', () => apply(inp.value, true));
    });
    inspectorBody.querySelectorAll('[data-ts-hex]').forEach((inp) => {
      const key = inp.dataset.tsHex;
      inp.addEventListener('change', () => {
        const clean = inp.value.trim();
        if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(clean)) { inp.value = getDraft().tokens[key]; return setStatus('Enter a valid hex color like #2563EB.', true); }
        const norm = TH.normalizeHex(clean);
        mutateDraft((draft) => {
          draft.tokens[key] = norm;
          if (key === 'surface') draft.cream = norm;
          if (key === 'ink') draft.black = norm;
          if (key === 'accent') draft.orange = norm;
          if (key === 'border') draft.border = norm;
          recordManualOverride(draft, key);
          draft.lockedTokens = Array.from(new Set([...(draft.lockedTokens || []), key]));
        });
      });
    });
    inspectorBody.querySelectorAll('[data-ts-toggle-lock]').forEach((btn) => {
      const key = btn.dataset.tsToggleLock;
      btn.addEventListener('click', () => {
        mutateDraft((draft) => {
          const set = new Set(draft.lockedTokens || []);
          if (set.has(key)) set.delete(key);
          else set.add(key);
          draft.lockedTokens = Array.from(set);
        });
      });
    });
    inspectorBody.querySelectorAll('[data-ts-unlock]').forEach((btn) => {
      const key = btn.dataset.tsUnlock;
      btn.addEventListener('click', () => {
        mutateDraft((draft) => {
          clearManualOverride(draft, key);
          draft.lockedTokens = (draft.lockedTokens || []).filter((k) => k !== key);
          const pc = draft.paletteConfig || getDefaultPaletteConfig(draft);
          const regen = generateSmartPalette({
            primaryColor: key === 'accent' ? pc.primaryColor : draft.tokens.accent,
            style: pc.style,
            mode: pc.mode,
            seed: pc.seed,
            currentTokens: draft.tokens,
            lockedTokens: draft.lockedTokens,
            manualOverrides: draft.manualOverrides,
            protectReadability: state.protectReadability,
          });
          draft.tokens[key] = regen.tokens[key];
          if (key === 'surface') draft.cream = draft.tokens.surface;
          if (key === 'ink') draft.black = draft.tokens.ink;
          if (key === 'accent') draft.orange = draft.tokens.accent;
          if (key === 'border') draft.border = draft.tokens.border;
        });
        setStatus(`Reset ${key} to automatic.`);
      });
    });
    document.getElementById('ts-btn-reset-colors')?.addEventListener('click', () => {
      if (!state.session) return;
      const opening = state.session.appliedSnapshot;
      mutateDraft((draft) => {
        draft.tokens = clone(opening.tokens);
        draft.cream = opening.cream;
        draft.black = opening.black;
        draft.orange = opening.orange;
        draft.border = opening.border;
        draft.lockedTokens = [...(opening.lockedTokens || [])];
        draft.manualOverrides = [...(opening.manualOverrides || [])];
      });
      state.conflicts = [];
      setStatus('Reset colors to opening values.');
    });
    document.getElementById('ts-btn-unlock-all')?.addEventListener('click', () => {
      mutateDraft((draft) => {
        const cleared = clearAllOverridesAndLocks(draft);
        const pc = draft.paletteConfig || getDefaultPaletteConfig(draft);
        const res = generateSmartPalette({ primaryColor: pc.primaryColor, style: pc.style, mode: pc.mode, seed: pc.seed, protectReadability: state.protectReadability });
        draft.tokens = res.tokens;
        draft.cream = res.tokens.surface;
        draft.black = res.tokens.ink;
        draft.orange = res.tokens.accent;
        draft.border = res.tokens.border;
        draft.vizPalette = res.vizPalette;
        state.conflicts = res.conflicts;
        setStatus(`Restored automatic colors (${cleared.length} overrides cleared).`);
      });
    });
    document.getElementById('ts-btn-fix-contrast')?.addEventListener('click', () => {
      const fix = applyReadabilityFixes(getDraft());
      if (!fix.changedKeys.length) return setStatus('Remaining issues involve locked colors. Unlock one to adjust.', true);
      mutateDraft((draft) => {
        draft.tokens = fix.tokens;
        draft.cream = fix.tokens.surface;
        draft.black = fix.tokens.ink;
        draft.orange = fix.tokens.accent;
        draft.border = fix.tokens.border;
      });
      setStatus(`Improved readability (${fix.changedKeys.join(', ')} adjusted).`);
    });
    document.getElementById('ts-btn-review-contrast')?.addEventListener('click', () => {
      state.showReview = !state.showReview;
      renderInspector();
    });
    document.getElementById('ts-btn-save-palette')?.addEventListener('click', () => {
      const nm = String(document.getElementById('ts-palette-name')?.value || '').trim() || `Palette ${loadSavedPalettes().length + 1}`;
      const list = loadSavedPalettes();
      list.unshift({ name: nm, tokens: clone(getDraft().tokens) });
      if (!writeSavedPalettes(list)) return setStatus('Could not save palette. Check storage.', true);
      renderInspector();
      setStatus(`Saved palette "${nm}".`);
    });
    inspectorBody.querySelectorAll('[data-apply-pal]').forEach((b) => {
      b.addEventListener('click', () => {
        const pal = loadSavedPalettes()[Number(b.dataset.applyPal)];
        if (!pal) return;
        mutateDraft((draft) => {
          draft.tokens = clone(pal.tokens);
          draft.cream = pal.tokens.surface;
          draft.black = pal.tokens.ink;
          draft.orange = pal.tokens.accent;
          draft.border = pal.tokens.border;
        });
      });
    });
    inspectorBody.querySelectorAll('[data-del-pal]').forEach((b) => {
      b.addEventListener('click', () => {
        const list = loadSavedPalettes();
        list.splice(Number(b.dataset.delPal), 1);
        writeSavedPalettes(list);
        renderInspector();
      });
    });

    // BACKGROUND (Canvas + Patterns + Grid)
    inspectorBody.querySelectorAll('[data-canvas-mode]').forEach((btn) => {
      btn.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.mode = btn.dataset.canvasMode; }));
    });
    inspectorBody.querySelector('[data-cv-solid-role]')?.addEventListener('change', (e) => {
      mutateDraft((draft) => {
        draft.canvas.solidRole = e.target.value;
        if (e.target.value !== 'fixed') draft.canvas.solidColor = TH.resolveSemanticColorHex(e.target.value, draft, draft.tokens.surface);
      });
    });
    document.getElementById('ts-cv-solid')?.addEventListener('input', (e) => mutateDraft((draft) => { draft.canvas.solidColor = e.target.value; draft.canvas.solidRole = 'fixed'; }, { commit: false, rerenderInspector: false, raf: true }));
    document.getElementById('ts-cv-solid')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.canvas.solidColor = e.target.value; draft.canvas.solidRole = 'fixed'; }));
    inspectorBody.querySelectorAll('[data-cv-gtype]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.gradientType = btn.dataset.cvGtype; })));
    bindRange('ts-cv-angle', '°', (v) => mutateDraft((draft) => { draft.canvas.angle = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.angle = v; }));
    bindRange('ts-cv-px', '%', (v) => mutateDraft((draft) => { draft.canvas.posX = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.posX = v; }));
    bindRange('ts-cv-py', '%', (v) => mutateDraft((draft) => { draft.canvas.posY = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.posY = v; }));
    bindRange('ts-cv-intensity', '%', (v) => mutateDraft((draft) => { draft.canvas.intensity = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.intensity = v; }));
    inspectorBody.querySelectorAll('[data-cv-stop-color]').forEach((inp) => {
      const i = Number(inp.dataset.cvStopColor);
      inp.addEventListener('input', () => mutateDraft((draft) => { draft.canvas.stops[i].color = inp.value; delete draft.canvas.stops[i].colorRole; }, { commit: false, rerenderInspector: false, raf: true }));
      inp.addEventListener('change', () => mutateDraft((draft) => { draft.canvas.stops[i].color = inp.value; delete draft.canvas.stops[i].colorRole; }));
    });
    inspectorBody.querySelectorAll('[data-cv-stop-pos]').forEach((inp) => {
      const i = Number(inp.dataset.cvStopPos);
      inp.addEventListener('input', () => { const v = Number(inp.value); inp.nextElementSibling.textContent = `${v}%`; mutateDraft((draft) => { draft.canvas.stops[i].pos = v; }, { commit: false, rerenderInspector: false, raf: true }); });
      inp.addEventListener('change', () => mutateDraft((draft) => { draft.canvas.stops[i].pos = Number(inp.value); }));
    });
    inspectorBody.querySelectorAll('[data-cv-stop-del]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.stops.splice(Number(btn.dataset.cvStopDel), 1); })));
    document.getElementById('ts-cv-stop-add')?.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.stops.push({ color: draft.tokens.accent, pos: 50 }); }));
    document.getElementById('ts-cv-img-upload')?.addEventListener('click', () => document.getElementById('ts-cv-img-file')?.click());
    document.getElementById('ts-cv-img-clear')?.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.imageUrl = ''; draft.canvas.mode = 'solid'; }));
    document.getElementById('ts-cv-img-file')?.addEventListener('change', async (e) => {
      const errEl = document.getElementById('ts-cv-img-error');
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const res = await optimizeRasterImageFile(file, TSH.validateRasterImageDataUrl);
        if (errEl) errEl.hidden = true;
        mutateDraft((draft) => { draft.canvas.mode = 'image'; draft.canvas.imageUrl = res.url; });
      } catch (err) {
        if (errEl) { errEl.hidden = false; errEl.textContent = err.message || 'Image rejected.'; }
      }
    });
    inspectorBody.querySelectorAll('[data-cv-fit]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => { draft.canvas.fit = btn.dataset.cvFit; })));
    bindRange('ts-cv-img-x', '%', (v) => mutateDraft((draft) => { draft.canvas.imagePosX = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.imagePosX = v; }));
    bindRange('ts-cv-img-y', '%', (v) => mutateDraft((draft) => { draft.canvas.imagePosY = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.imagePosY = v; }));
    bindRange('ts-cv-ov-op', '%', (v) => mutateDraft((draft) => { draft.canvas.overlayOpacity = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.overlayOpacity = v; }));
    bindRange('ts-cv-blur', 'px', (v) => mutateDraft((draft) => { draft.canvas.blur = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.canvas.blur = v; }));

    // Patterns & Layout Grid
    inspectorBody.querySelectorAll('[data-pat-kind]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.patKind;
        mutateDraft((draft) => {
          if (kind === 'none') draft.pattern = 'solid';
          else {
            const cur = PH.normalizeCustomPattern(draft.customPattern || { color: draft.tokens.ink });
            draft.pattern = 'custom';
            draft.customPattern = PH.normalizeCustomPattern({ ...cur, kind });
          }
        });
      });
    });
    const editPat = (fn, commit = true, rerender = true) => mutateDraft((draft) => {
      draft.pattern = 'custom';
      const cur = PH.normalizeCustomPattern(draft.customPattern || { color: draft.tokens.ink });
      fn(cur);
      draft.customPattern = PH.normalizeCustomPattern(cur);
    }, { commit, rerenderInspector: rerender, raf: !commit });
    document.getElementById('ts-pat-color')?.addEventListener('input', (e) => editPat((p) => { p.color = e.target.value; }, false, false));
    document.getElementById('ts-pat-color')?.addEventListener('change', (e) => editPat((p) => { p.color = e.target.value; }));
    bindRange('ts-pat-opacity', '%', (v) => editPat((p) => { p.opacity = v; }, false, false), (v) => editPat((p) => { p.opacity = v; }));
    bindRange('ts-pat-size', 'px', (v) => editPat((p) => { p.size = v; }, false, false), (v) => editPat((p) => { p.size = v; }));
    bindRange('ts-pat-spacing', 'px', (v) => editPat((p) => { p.spacing = v; }, false, false), (v) => editPat((p) => { p.spacing = v; }));
    bindRange('ts-pat-angle', '°', (v) => editPat((p) => { p.angle = v; }, false, false), (v) => editPat((p) => { p.angle = v; }));
    bindRange('ts-pat-weight', 'px', (v) => editPat((p) => { p.weight = v; }, false, false), (v) => editPat((p) => { p.weight = v; }));
    document.getElementById('ts-grid-enabled')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.layoutGrid.enabled = e.target.checked; syncPreviewChrome(); }));
    inspectorBody.querySelectorAll('[data-grid-kind]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => { draft.layoutGrid.kind = btn.dataset.gridKind; draft.layoutGrid.enabled = true; syncPreviewChrome(); })));
    bindRange('ts-grid-spacing', 'px', (v) => mutateDraft((draft) => { draft.layoutGrid.spacing = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.layoutGrid.spacing = v; }));
    bindRange('ts-grid-cols', '', (v) => mutateDraft((draft) => { draft.layoutGrid.columns = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.layoutGrid.columns = v; }));
    document.getElementById('ts-grid-color')?.addEventListener('input', (e) => mutateDraft((draft) => { draft.layoutGrid.color = e.target.value; }, { commit: false, rerenderInspector: false, raf: true }));
    document.getElementById('ts-grid-color')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.layoutGrid.color = e.target.value; }));
    bindRange('ts-grid-opacity', '%', (v) => mutateDraft((draft) => { draft.layoutGrid.opacity = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.layoutGrid.opacity = v; }));

    // DECORATIONS & GLOW QUICK EDITOR
    document.getElementById('ts-decor-show-all')?.addEventListener('click', () => { state.focusedGlow = false; renderInspector(); });
    inspectorBody.querySelectorAll('[data-jump-ambient]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ref = btn.dataset.jumpAmbient;
        if (ref.startsWith('decor:')) {
          state.selectedDecorId = ref.slice(6);
          state.focusedGlow = true;
          renderInspector();
        } else if (ref.startsWith('cv-stop:')) {
          state.focusedStopIdx = Number(ref.slice(8));
          state.section = 'background';
          syncPreviewChrome();
          renderInspector();
        } else {
          state.section = 'background';
          syncPreviewChrome();
          renderInspector();
        }
      });
    });
    inspectorBody.querySelectorAll('[data-comp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateDraft((draft) => {
          draft.decorations = TSH.instantiateComposition(btn.dataset.compId, draft);
          state.selectedDecorId = draft.decorations[0]?.id || null;
          state.focusedGlow = false;
        });
      });
    });
    inspectorBody.querySelectorAll('[data-decor-cat]').forEach((btn) => btn.addEventListener('click', () => { state.decorCategory = btn.dataset.decorCat; renderInspector(); }));
    inspectorBody.querySelectorAll('[data-add-decor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mutateDraft((draft) => {
          const layer = TSH.createDecorationLayer(btn.dataset.addDecor, draft);
          draft.decorations = [...draft.decorations, layer];
          state.selectedDecorId = layer.id;
        });
      });
    });
    document.getElementById('ts-decor-clear')?.addEventListener('click', () => mutateDraft((draft) => { draft.decorations = []; state.selectedDecorId = null; state.focusedGlow = false; }));
    inspectorBody.querySelectorAll('[data-select-decor]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('[data-decor-up],[data-decor-dn],[data-decor-vis],[data-decor-lock],[data-decor-dup],[data-decor-del]')) return;
        state.selectedDecorId = el.dataset.selectDecor;
        renderInspector();
      });
    });
    inspectorBody.querySelectorAll('[data-decor-up]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      const i = Number(btn.dataset.decorUp);
      if (i < draft.decorations.length - 1) [draft.decorations[i], draft.decorations[i + 1]] = [draft.decorations[i + 1], draft.decorations[i]];
    })));
    inspectorBody.querySelectorAll('[data-decor-dn]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      const i = Number(btn.dataset.decorDn);
      if (i > 0) [draft.decorations[i], draft.decorations[i - 1]] = [draft.decorations[i - 1], draft.decorations[i]];
    })));
    inspectorBody.querySelectorAll('[data-decor-vis]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      const l = draft.decorations.find((x) => x.id === btn.dataset.decorVis);
      if (l) l.visible = !l.visible;
    })));
    inspectorBody.querySelectorAll('[data-decor-lock]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      const l = draft.decorations.find((x) => x.id === btn.dataset.decorLock);
      if (l) l.locked = !l.locked;
    })));
    inspectorBody.querySelectorAll('[data-decor-dup]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      const src = draft.decorations.find((x) => x.id === btn.dataset.decorDup);
      if (!src) return;
      const copy = { ...clone(src), id: `dec-${Date.now().toString(36)}`, x: Math.min(95, src.x + 4), y: Math.min(95, src.y + 4) };
      draft.decorations.push(copy);
      state.selectedDecorId = copy.id;
    })));
    inspectorBody.querySelectorAll('[data-decor-del]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      draft.decorations = draft.decorations.filter((x) => x.id !== btn.dataset.decorDel);
      if (state.selectedDecorId === btn.dataset.decorDel) { state.selectedDecorId = draft.decorations[0]?.id || null; state.focusedGlow = false; }
    })));

    const editSel = (fn, commit = true, rerender = true) => {
      if (!state.selectedDecorId) return;
      mutateDraft((draft) => {
        const l = draft.decorations.find((x) => x.id === state.selectedDecorId);
        if (l && !l.locked) fn(l, draft);
      }, { commit, rerenderInspector: rerender, raf: !commit });
    };
    document.getElementById('ts-dl-vis-toggle')?.addEventListener('change', (e) => editSel((l) => { l.visible = e.target.checked; }));
    document.getElementById('ts-dl-label')?.addEventListener('change', (e) => editSel((l) => { l.label = e.target.value; }));
    document.getElementById('ts-dl-follow-theme')?.addEventListener('change', (e) => editSel((l, draft) => {
      if (e.target.checked) {
        l.colorRole = 'accent';
        l.color = TH.resolveSemanticColorHex('accent', draft, draft.tokens.accent);
      } else {
        l.colorRole = 'fixed';
      }
    }));
    inspectorBody.querySelector('[data-dl-role]')?.addEventListener('change', (e) => editSel((l, draft) => {
      l.colorRole = e.target.value;
      if (e.target.value !== 'fixed') {
        l.color = TH.resolveSemanticColorHex(e.target.value, draft, draft.tokens.accent);
        if (l.gradient?.stops?.[0]) l.gradient.stops[0].color = l.color;
      }
    }));
    const applyLayerColor = (val, commit) => editSel((l) => {
      l.color = val;
      l.colorRole = 'fixed';
      if (l.gradient?.stops?.[0]) {
        l.gradient.stops[0].color = val;
        delete l.gradient.stops[0].colorRole;
      }
    }, commit, commit);
    document.getElementById('ts-dl-color')?.addEventListener('input', (e) => {
      const chip = e.target.nextElementSibling;
      if (chip) chip.textContent = e.target.value.toUpperCase();
      applyLayerColor(e.target.value, false);
    });
    document.getElementById('ts-dl-color')?.addEventListener('change', (e) => applyLayerColor(e.target.value, true));
    document.getElementById('ts-dl-reset')?.addEventListener('click', () => {
      const origLayer = state.session?.appliedSnapshot?.decorations?.find((x) => x.id === state.selectedDecorId);
      if (origLayer) editSel((l) => { Object.assign(l, clone(origLayer)); });
      else editSel((l, draft) => { l.opacity = 42; l.blur = 40; l.colorRole = 'accent'; l.color = draft.tokens.accent; });
      setStatus('Reset decoration layer.');
    });
    bindRange('ts-dl-x', '%', (v) => editSel((l) => { l.x = v; }, false, false), (v) => editSel((l) => { l.x = v; }));
    bindRange('ts-dl-y', '%', (v) => editSel((l) => { l.y = v; }, false, false), (v) => editSel((l) => { l.y = v; }));
    bindRange('ts-dl-w', '%', (v) => editSel((l) => { l.w = v; }, false, false), (v) => editSel((l) => { l.w = v; }));
    bindRange('ts-dl-h', '%', (v) => editSel((l) => { l.h = v; }, false, false), (v) => editSel((l) => { l.h = v; }));
    bindRange('ts-dl-size', '%', (v) => editSel((l) => { l.w = v; l.h = Math.min(180, Math.round(v * 1.15)); }, false, false), (v) => editSel((l) => { l.w = v; l.h = Math.min(180, Math.round(v * 1.15)); }));
    bindRange('ts-dl-rot', '°', (v) => editSel((l) => { l.rotation = v; }, false, false), (v) => editSel((l) => { l.rotation = v; }));
    bindRange('ts-dl-op', '%', (v) => editSel((l) => { l.opacity = v; }, false, false), (v) => editSel((l) => { l.opacity = v; }));
    bindRange('ts-dl-blur', 'px', (v) => editSel((l) => { l.blur = v; }, false, false), (v) => editSel((l) => { l.blur = v; }));
    inspectorBody.querySelectorAll('[data-dl-fill]').forEach((btn) => btn.addEventListener('click', () => editSel((l) => { l.fillMode = btn.dataset.dlFill; })));
    bindRange('ts-dl-gangle', '°', (v) => editSel((l) => { l.gradient.angle = v; }, false, false), (v) => editSel((l) => { l.gradient.angle = v; }));
    inspectorBody.querySelectorAll('[data-dl-stop-col]').forEach((inp) => {
      const i = Number(inp.dataset.dlStopCol);
      inp.addEventListener('input', () => editSel((l) => { l.gradient.stops[i].color = inp.value; delete l.gradient.stops[i].colorRole; }, false, false));
      inp.addEventListener('change', () => editSel((l) => { l.gradient.stops[i].color = inp.value; delete l.gradient.stops[i].colorRole; }));
    });
    inspectorBody.querySelectorAll('[data-dl-stop-pos]').forEach((inp) => {
      const i = Number(inp.dataset.dlStopPos);
      inp.addEventListener('input', () => { const v = Number(inp.value); inp.nextElementSibling.textContent = `${v}%`; editSel((l) => { l.gradient.stops[i].pos = v; }, false, false); });
      inp.addEventListener('change', () => editSel((l) => { l.gradient.stops[i].pos = Number(inp.value); }));
    });
    inspectorBody.querySelectorAll('[data-dl-stop-del]').forEach((btn) => btn.addEventListener('click', () => editSel((l) => { l.gradient.stops.splice(Number(btn.dataset.dlStopDel), 1); })));
    document.getElementById('ts-dl-stop-add')?.addEventListener('click', () => editSel((l, draft) => { l.gradient.stops.push({ color: draft.tokens.ink, pos: 50 }); }));
    bindRange('ts-dl-points', '', (v) => editSel((l) => { l.shapeConfig.points = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.points = v; }));
    bindRange('ts-dl-inner', '%', (v) => editSel((l) => { l.shapeConfig.innerRatio = v / 100; }, false, false), (v) => editSel((l) => { l.shapeConfig.innerRatio = v / 100; }));
    bindRange('ts-dl-stroke', 'px', (v) => editSel((l) => { l.shapeConfig.strokeWidth = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.strokeWidth = v; }));
    bindRange('ts-dl-sweep', '°', (v) => editSel((l) => { l.shapeConfig.sweep = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.sweep = v; }));
    bindRange('ts-dl-count', '', (v) => editSel((l) => { l.shapeConfig.count = v; }, false, false), (v) => editSel((l) => { l.shapeConfig.count = v; }));
    document.getElementById('ts-details-shape-anim')?.addEventListener('toggle', (e) => { state.shapeAnimOpen = Boolean(e.currentTarget.open); });
    document.getElementById('ts-dl-anim')?.addEventListener('change', (e) => {
      state.shapeAnimOpen = true;
      editSel((l) => { l.animation = { duration: l.animation?.duration ?? 8, delay: l.animation?.delay ?? 0, ...l.animation, preset: e.target.value }; });
    });
    bindRange('ts-dl-anim-dur', 's', (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', delay: 0 }), duration: v }; }, false, false), (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', delay: 0 }), duration: v }; }));
    bindRange('ts-dl-anim-delay', 's', (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', duration: 8 }), delay: v }; }, false, false), (v) => editSel((l) => { l.animation = { ...(l.animation || { preset: 'float', duration: 8 }), delay: v }; }));

    // FONTS
    inspectorBody.querySelectorAll('[data-font-combo]').forEach((btn) => btn.addEventListener('click', () => {
      const c = TSH.FONT_COMBO_PRESETS.find((x) => x.id === btn.dataset.fontCombo);
      if (!c) return;
      mutateDraft((draft) => { Object.assign(draft.typography, { headingFont: c.headingFont, bodyFont: c.bodyFont, monoFont: c.monoFont, headingWeight: c.headingWeight, bodyWeight: c.bodyWeight, lineHeight: c.lineHeight, letterSpacing: c.letterSpacing }); });
    }));
    document.getElementById('ts-ty-hfont')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.typography.headingFont = e.target.value; }));
    document.getElementById('ts-ty-bfont')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.typography.bodyFont = e.target.value; }));
    document.getElementById('ts-ty-mfont')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.typography.monoFont = e.target.value; }));
    inspectorBody.querySelectorAll('[data-font-scale]').forEach((btn) => btn.addEventListener('click', () => {
      const sc = btn.dataset.fontScale === 'sm' ? 0.88 : btn.dataset.fontScale === 'lg' ? 1.15 : 1.0;
      mutateDraft((draft) => { draft.typography.bodyScale = sc; draft.typography.headingScale = sc; });
    }));
    inspectorBody.querySelectorAll('[data-hweight]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => { draft.typography.headingWeight = Number(btn.dataset.hweight); })));
    bindRange('ts-ty-hw', '', (v) => mutateDraft((draft) => { draft.typography.headingWeight = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.headingWeight = v; }));
    bindRange('ts-ty-bw', '', (v) => mutateDraft((draft) => { draft.typography.bodyWeight = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.bodyWeight = v; }));
    bindRange('ts-ty-hs', '×', (v) => mutateDraft((draft) => { draft.typography.headingScale = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.headingScale = v; }));
    bindRange('ts-ty-bs', '×', (v) => mutateDraft((draft) => { draft.typography.bodyScale = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.bodyScale = v; }));
    bindRange('ts-ty-lh', '', (v) => mutateDraft((draft) => { draft.typography.lineHeight = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.lineHeight = v; }));
    bindRange('ts-ty-ls', 'em', (v) => mutateDraft((draft) => { draft.typography.letterSpacing = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.typography.letterSpacing = v; }));

    // SHAPES & CARDS
    bindRange('ts-geo-rad', 'px', (v) => mutateDraft((draft) => { draft.geometry.radius = v; draft.radius = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.geometry.radius = v; draft.radius = v; }));
    bindRange('ts-geo-bw', 'px', (v) => mutateDraft((draft) => { draft.geometry.borderWidth = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.geometry.borderWidth = v; }));
    inspectorBody.querySelectorAll('[data-geo-shadow]').forEach((btn) => btn.addEventListener('click', () => mutateDraft((draft) => {
      draft.geometry.shadowStyle = btn.dataset.geoShadow;
      if (btn.dataset.geoShadow === 'none') draft.shadow = 0;
      else if (draft.geometry.shadowIntensity < 10) { draft.geometry.shadowIntensity = 40; draft.shadow = 3; }
    })));
    bindRange('ts-geo-si', '%', (v) => mutateDraft((draft) => { draft.geometry.shadowIntensity = v; draft.shadow = Math.round((v / 100) * 6); }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.geometry.shadowIntensity = v; draft.shadow = Math.round((v / 100) * 6); }));
    document.getElementById('ts-geo-card')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.geometry.cardStyle = e.target.value; }));
    document.getElementById('ts-geo-btn')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.geometry.buttonStyle = e.target.value; }));
    document.getElementById('ts-geo-inp')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.geometry.inputStyle = e.target.value; }));
    document.getElementById('ts-geo-div')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.geometry.dividerStyle = e.target.value; }));
    bindRange('ts-geo-sp', '×', (v) => mutateDraft((draft) => { draft.geometry.spacingScale = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.geometry.spacingScale = v; }));

    // ANIMATION
    document.getElementById('ts-mot-enabled')?.addEventListener('change', (e) => mutateDraft((draft) => {
      draft.motion.enabled = e.target.checked;
      if (e.target.checked && draft.motion.preset === 'none') draft.motion.preset = 'aurora-flow';
    }));
    inspectorBody.querySelectorAll('[data-motion-preset]').forEach((btn) => btn.addEventListener('click', () => {
      mutateDraft((draft) => { draft.motion.preset = btn.dataset.motionPreset; draft.motion.enabled = true; });
      state.animatedMode = true; state.playing = true; syncPreviewChrome(); renderPreview();
    }));
    document.getElementById('ts-mot-play')?.addEventListener('click', () => { state.animatedMode = true; state.playing = true; syncPreviewChrome(); renderPreview(); renderInspector(); });
    document.getElementById('ts-mot-pause')?.addEventListener('click', () => { state.animatedMode = true; state.playing = false; syncPreviewChrome(); renderPreview(); renderInspector(); });
    document.getElementById('ts-mot-static')?.addEventListener('click', () => { state.animatedMode = false; syncPreviewChrome(); renderPreview(); renderInspector(); });
    bindRange('ts-mot-speed', '×', (v) => mutateDraft((draft) => { draft.motion.speed = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.motion.speed = v; }));
    bindRange('ts-mot-intensity', '%', (v) => mutateDraft((draft) => { draft.motion.intensity = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.motion.intensity = v; }));
    bindRange('ts-mot-duration', 's', (v) => mutateDraft((draft) => { draft.motion.duration = v; }, { commit: false, rerenderInspector: false, raf: true }), (v) => mutateDraft((draft) => { draft.motion.duration = v; }));
    document.getElementById('ts-mot-dir')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.motion.direction = e.target.value; }));
    document.getElementById('ts-mot-style')?.addEventListener('change', (e) => mutateDraft((draft) => { draft.motion.style = e.target.value; }));

    // MY THEMES
    inspectorBody.querySelectorAll('[data-mytheme-open]').forEach((b) => b.addEventListener('click', () => {
      const targetId = b.dataset.mythemeId || b.dataset.mythemeOpen || '';
      const snap = readSavedSnap();
      const th = snap.list.find((x) => x.id && x.id === targetId);
      if (!th) {
        refreshSavedThemes();
        renderCustomThemesRail?.();
        setStatus('That theme was already changed or removed. Please review the refreshed list.', true);
        return;
      }
      pushHistorySnapshot(history, historyEntry());
      state.session.draft = normalizeDraft(th);
      markDraftSaved(state.session, state.session.draft);
      startDraftSource(snap.ok ? state.session.draft.id : null, snap.raw);
      state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
      if (nameInput) nameInput.value = state.session.draft.name || '';
      syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
      setStatus(`Loaded "${state.session.draft.name}".`);
    }));
    const capturedMyThemesRaw = state.myThemesSnapshotRaw;
    inspectorBody.querySelectorAll('[data-mytheme-del]').forEach((b) => b.addEventListener('click', () => {
      const targetId = b.dataset.mythemeId || b.dataset.mythemeDel || '';
      const res = runThemeMutation({ type: 'delete', id: targetId, expectedRaw: capturedMyThemesRaw });
      if (!res.ok) {
        refreshSavedThemes();
        renderCustomThemesRail?.();
        setStatus(res.message || 'Storage unavailable. Could not delete theme.', true);
        return;
      }
      const nm = res.removed?.name || 'theme';
      refreshSavedThemes();
      renderCustomThemesRail?.();
      setStatus(`Deleted "${nm}".`);
    }));
  }

  // Click / hover / keyboard-to-customize directly inside preview stage
  listen(previewStage, 'mousemove', (e) => {
    if (state.interactMode || !hoverBadge) return;
    const hit = e.target.closest?.('[data-bind-kind]');
    if (hit && previewStage.contains(hit)) {
      const rect = previewStage.getBoundingClientRect();
      hoverBadge.hidden = false;
      hoverBadge.textContent = hit.dataset.bindLabel || hit.dataset.bindKind;
      hoverBadge.style.left = `${Math.min(rect.width - 110, Math.max(8, e.clientX - rect.left + 12))}px`;
      hoverBadge.style.top = `${Math.max(8, e.clientY - rect.top - 26)}px`;
    } else {
      hoverBadge.hidden = true;
    }
  });
  listen(previewStage, 'mouseleave', () => { if (hoverBadge) hoverBadge.hidden = true; });
  function clientPointToStagePct(clientX, clientY) {
    const canvas = previewStage?.querySelector?.('.ts-myslide-canvas');
    const rect = canvas ? canvas.getBoundingClientRect() : previewStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return { xPct: 50, yPct: 50 };
    return {
      xPct: ((clientX - rect.left) / rect.width) * 100,
      yPct: ((clientY - rect.top) / rect.height) * 100,
    };
  }

  listen(previewStage, 'click', (e) => {
    if (state.interactMode) return;
    if (layerChooser) layerChooser.hidden = true;
    const hit = e.target.closest?.('[data-bind-kind]');
    if (hit && previewStage.contains(hit)) {
      e.preventDefault();
      e.stopPropagation();
      activatePreviewBinding(hit.dataset.bindKind, { layerId: hit.dataset.bindLayerId, role: hit.dataset.bindRole, label: hit.dataset.bindLabel });
      return;
    }

    const draft = getDraft();
    const { xPct, yPct } = clientPointToStagePct(e.clientX, e.clientY);
    const decorHits = hitTestDecorationsAtPoint(draft?.decorations, xPct, yPct);
    const ambientNonDecor = detectAmbientEffects(draft).filter((ef) => ef.source !== 'decoration');

    if (decorHits.length === 1 && ambientNonDecor.length === 0) {
      const layer = decorHits[0];
      const kind = classifyLayerLabel(layer.shape, layer.label);
      activatePreviewBinding(kind, { layerId: layer.id, source: 'decoration' });
      return;
    }
    if (decorHits.length > 0 && layerChooser) {
      const choices = decorHits.map((layer) => ({
        kind: classifyLayerLabel(layer.shape, layer.label),
        id: `decor:${layer.id}`,
        layerId: layer.id,
        label: layer.label || layer.shape,
        source: 'decoration',
      }));
      ambientNonDecor.forEach((ef) => {
        choices.push({ kind: 'glow', id: ef.id, label: ef.label, source: ef.source, stopIndex: ef.stopIndex });
      });
      layerChooser.innerHTML = `<div class="ts-sec-label" style="padding:4px 8px;margin:0">Select layer</div>` +
        choices.map((ch) => `<button type="button" role="menuitem" data-pick-layer="${esc(ch.id)}">${esc(ch.label)}</button>`).join('') +
        `<button type="button" role="menuitem" data-pick-bg="1">Slide Background</button>`;
      layerChooser.hidden = false;
      layerChooser.querySelectorAll('[data-pick-layer]').forEach((b) => {
        b.addEventListener('click', () => {
          layerChooser.hidden = true;
          const ch = choices.find((x) => x.id === b.dataset.pickLayer);
          if (ch) activatePreviewBinding(ch.kind, ch);
        });
      });
      layerChooser.querySelector('[data-pick-bg]')?.addEventListener('click', () => {
        layerChooser.hidden = true;
        activatePreviewBinding('background');
      });
      layerChooser.querySelector('button')?.focus?.();
      return;
    }
    if (ambientNonDecor.length === 1) {
      activatePreviewBinding('glow', ambientNonDecor[0]);
      return;
    }
    if (ambientNonDecor.length > 1 && layerChooser) {
      layerChooser.innerHTML = `<div class="ts-sec-label" style="padding:4px 8px;margin:0">Select layer</div>` +
        ambientNonDecor.map((ef) => `<button type="button" role="menuitem" data-pick-ambient="${esc(ef.id)}">${esc(ef.label)}</button>`).join('') +
        `<button type="button" role="menuitem" data-pick-bg="1">Slide Background</button>`;
      layerChooser.hidden = false;
      layerChooser.querySelectorAll('[data-pick-ambient]').forEach((b) => {
        b.addEventListener('click', () => {
          layerChooser.hidden = true;
          const ef = ambientNonDecor.find((x) => x.id === b.dataset.pickAmbient);
          if (ef) activatePreviewBinding('glow', ef);
        });
      });
      layerChooser.querySelector('[data-pick-bg]')?.addEventListener('click', () => {
        layerChooser.hidden = true;
        activatePreviewBinding('background');
      });
      layerChooser.querySelector('button')?.focus?.();
      return;
    }
    activatePreviewBinding('background');
  }, { capture: true });

  listen(previewStage, 'keydown', (e) => {
    if (state.interactMode) return;
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    if (e.target.matches?.('input,textarea,select')) return;
    const hit = e.target.closest?.('[data-bind-kind]');
    if (!hit || !previewStage.contains(hit)) return;
    e.preventDefault();
    e.stopPropagation();
    activatePreviewBinding(hit.dataset.bindKind, { layerId: hit.dataset.bindLayerId, role: hit.dataset.bindRole, label: hit.dataset.bindLabel });
  });

  function closeNow() {
    options.open = false;
    if (previewRaf) { cancelAnimationFrame(previewRaf); previewRaf = 0; }
    cleanupMySlides();
    clearReverseHighlights();
    if (hoverBadge) hoverBadge.hidden = true;
    state.open = false;
    state.mySlidesSnap = [];
    state.focusedGlow = false;
    if (overflowMenu) overflowMenu.hidden = true;
    if (overflowBtn) overflowBtn.setAttribute('aria-expanded', 'false');
    if (layerChooser) layerChooser.hidden = true;
    hideUnsaved();
    modal.classList.remove('open', 'is-expanded-preview');
    closeDialog(modal);
  }

  function saveCurrentTheme() {
    const d = getDraft();
    if (!d) return false;
    commitPendingRename();
    const rawName = String(nameInput?.value || d.name || '').trim() || 'Custom Theme';
    const snap = readSavedSnap();
    if (!snap.ok) {
      setStatus(`${snap.error || 'Storage unavailable or full.'} Your draft is still open — retry once storage is healthy.`, true);
      refreshSavedThemes();
      renderCustomThemesRail?.();
      return false;
    }
    d.name = rawName;
    const isUpdate =
      state.source.id === state.session.draft.id &&
      Boolean(d.id) &&
      !TH.RESERVED_BUILTIN_THEME_IDS?.has(String(d.id).toLowerCase());
    const needsId = !isUpdate && (!d.id || TH.RESERVED_BUILTIN_THEME_IDS?.has(String(d.id).toLowerCase()));
    const id = needsId ? TH.generateUniqueThemeId(snap.list.map((x) => String(x?.id || ''))) : d.id;
    const entry = TH.serializeCustomThemeEntry(rawName, { ...d, id });
    entry.themeStudio = true;
    if (isUpdate && state.source.diverged && isDraftDirtyVsSaved(state.session) &&
        !window.confirm('The applied theme differs from the version in My Themes. Replace the saved version with this draft? Cancel to keep both and use Duplicate to save a copy.')) {
      setStatus('Saved theme unchanged. Load it from My Themes or duplicate this draft.');
      return false;
    }
    const intent = isUpdate
      ? { type: 'update', id: d.id, entry, expectedRaw: state.source.raw }
      : { type: 'create', entry, expectedRaw: snap.raw };
    const result = runThemeMutation(intent);
    if (!result.ok) {
      refreshSavedThemes();
      renderCustomThemesRail?.();
      const msg = result.reason === 'write-failed'
        ? 'Could not save theme (storage unavailable or full). Your draft is still open — click Save to retry.'
        : `${result.message || 'Could not save theme.'} Your draft is still open for review.`;
      setStatus(msg, true);
      return false;
    }
    // A library-assigned ID alone does not change the applied design.
    const alreadyApplied = !isDraftDirtyVsApplied(state.session);
    d.id = result.saved.id;
    if (alreadyApplied) markDraftApplied(state.session, d);
    markDraftSaved(state.session, d);
    Object.assign(state.source, { id: d.id, diverged: false, raw: result.raw, saved: state.session.savedSnapshot });
    refreshSavedThemes();
    renderCustomThemesRail?.();
    const note = result.duplicateNameCount > 0
      ? `Saved "${rawName}" with its own unique ID (existing theme with the same name was preserved).`
      : `Saved "${rawName}" to My Themes.`;
    setStatus(note);
    showToast?.(`SAVED THEME: ${rawName.toUpperCase()}`);
    return true;
  }

  function hideUnsaved() {
    if (!unsavedDialog) return;
    unsavedDialog.hidden = true;
    closeDialog(unsavedDialog);
  }

  const options = modal.querySelector('.ts-playback');
  listen(modal, 'pointerdown', e => { if (!options.contains(e.target)) options.open = false; });
  listen(modal, 'focusin', e => { if (!options.contains(e.target)) options.open = false; });
  function escapeStudio() {
    if (options.open) {
      options.open = false;
      options.querySelector('summary').focus();
      return;
    }
    if (layerChooser && !layerChooser.hidden) { layerChooser.hidden = true; return; }
    if (overflowMenu && !overflowMenu.hidden) {
      overflowMenu.hidden = true;
      overflowBtn?.setAttribute('aria-expanded', 'false');
      overflowBtn?.focus();
      return;
    }
    if (state.focusedGlow) { state.focusedGlow = false; renderInspector(); return; }
    requestClose();
  }

  function requestClose() {
    if (!state.session) return closeNow();
    if (isDraftDirtyVsSaved(state.session) && isDraftDirtyVsApplied(state.session) && unsavedDialog) {
      unsavedDialog.hidden = false;
      openDialog(unsavedDialog, { initial: document.getElementById('ts-unsaved-keep'), escape: hideUnsaved });
      return;
    }
    closeNow();
  }

  function loadSlideSnapshot() {
    if (state.mySlidesSnap.length) return;
    state.mySlidesSnap = typeof getDeckSlidesSnapshot === 'function' ? getDeckSlidesSnapshot() : [];
    state.mySlideIdx = typeof getCurrentSlideIndex === 'function' ? Math.max(0, Math.min(state.mySlidesSnap.length - 1, getCurrentSlideIndex())) : 0;
  }

  function openWithTheme(themeInput) {
    state.mySlidesSnap = [];
    state.open = true;
    const normalized = normalizeDraft(themeInput || getActiveTheme());
    const snap = readSavedSnap();
    const matchingSaved = snap.ok ? snap.list.find((x) => x.id && normalized.id && x.id === normalized.id) : null;
    state.storageError = snap.ok ? null : snap.error;
    state.session = createDraftSession(normalized, matchingSaved ? normalizeDraft(matchingSaved) : null);
    startDraftSource(matchingSaved?.id ?? null, snap.raw);
    state.source.diverged = Boolean(matchingSaved && isDraftDirtyVsSaved(state.session));
    state.appliedSource = state.source;
    nameStartSnap = null;
    history.undoStack = [];
    history.redoStack = [];
    history.pendingSnap = null;
    state.conflicts = [];
    state.expandedPreview = false;
    state.sheetExpanded = false;
    state.focusedGlow = false;
    state.focusedStopIdx = null;
    state.compareView = 'edited';
    if (state.previewSource === 'my') {
      loadSlideSnapshot();
      if (!state.mySlidesSnap[state.mySlideIdx] || typeof renderSlideSnapshot !== 'function') state.previewSource = 'sample';
    }
    state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.session.draft.name || '';
    modal.classList.add('open');
    openDialog(modal, { initial: document.getElementById('ts-btn-close'), escape: escapeStudio });
    renderNavAndTabs();
    renderSavedThemesList();
    syncUndoButtons();
    syncPreviewChrome();
    renderPreview();
    renderInspector();
    if (!snap.ok) {
      setStatus(`${snap.error} Your draft stays available, but saving and deleting are paused.`, true);
    } else {
      setStatus(state.source.diverged
        ? 'Showing the applied theme. My Themes contains a different saved version.'
        : 'Draft changes stay here until applied.');
    }
  }

  // Rename coalescing (single undo step)
  let nameStartSnap = null;
  const commitPendingRename = () => {
    const d = getDraft();
    if (!d || !nameStartSnap) return;
    if (nameStartSnap.name !== d.name) pushHistorySnapshot(history, historyEntry(nameStartSnap));
    nameStartSnap = null;
    syncUndoButtons();
  };
  listen(nameInput, 'focus', () => { if (!nameStartSnap && getDraft()) nameStartSnap = clone(getDraft()); });
  listen(nameInput, 'input', () => {
    const d = getDraft();
    if (!d) return;
    if (!nameStartSnap) nameStartSnap = clone(d);
    d.name = String(nameInput.value || '').slice(0, 80);
    if (state.previewSource === 'sample' && state.previewSlide === 'title') schedulePreviewRender();
    syncDirtyUi();
  });
  listen(nameInput, 'change', commitPendingRename);
  listen(nameInput, 'blur', commitPendingRename);
  listen(nameInput, 'keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commitPendingRename(); nameInput?.blur(); } });

  // Overflow menu
  listen(overflowBtn, 'click', (e) => {
    e.stopPropagation();
    const open = overflowMenu.hidden;
    overflowMenu.hidden = !open;
    overflowBtn.setAttribute('aria-expanded', String(open));
  });
  listen(modal, 'click', (e) => {
    if (overflowMenu && !overflowMenu.hidden && !e.target.closest?.('.ts-overflow-wrap')) {
      overflowMenu.hidden = true;
      overflowBtn?.setAttribute('aria-expanded', 'false');
    }
    if (e.target === modal) requestClose();
  });

  // Preview source, pager, compare, interact/customize
  listen(document.getElementById('ts-src-my'), 'click', () => {
    loadSlideSnapshot();
    if (!state.mySlidesSnap[state.mySlideIdx] || typeof renderSlideSnapshot !== 'function') {
      state.previewSource = 'sample';
      syncPreviewChrome();
      renderPreview();
      return setStatus('This slide is unavailable. Showing a sample instead.');
    }
    state.previewSource = 'my';
    syncPreviewChrome();
    renderPreview();
  });
  listen(document.getElementById('ts-src-sample'), 'click', () => { state.previewSource = 'sample'; syncPreviewChrome(); renderPreview(); });
  listen(document.getElementById('ts-slide-prev'), 'click', () => {
    if (state.previewSource === 'my') {
      const n = Math.max(1, state.mySlidesSnap.length);
      state.mySlideIdx = (state.mySlideIdx - 1 + n) % n;
    } else {
      const i = SLIDE_PREVIEW_TABS.findIndex(([id]) => id === state.previewSlide);
      state.previewSlide = SLIDE_PREVIEW_TABS[(i - 1 + SLIDE_PREVIEW_TABS.length) % SLIDE_PREVIEW_TABS.length][0];
    }
    syncPreviewChrome(); renderPreview();
  });
  listen(document.getElementById('ts-slide-next'), 'click', () => {
    if (state.previewSource === 'my') {
      const n = Math.max(1, state.mySlidesSnap.length);
      state.mySlideIdx = (state.mySlideIdx + 1) % n;
    } else {
      const i = SLIDE_PREVIEW_TABS.findIndex(([id]) => id === state.previewSlide);
      state.previewSlide = SLIDE_PREVIEW_TABS[(i + 1) % SLIDE_PREVIEW_TABS.length][0];
    }
    syncPreviewChrome(); renderPreview();
  });
  modal.querySelectorAll('[data-compare-view]').forEach((b) => listen(b, 'click', () => { state.compareView = b.dataset.compareView; syncPreviewChrome(); renderPreview(); }));
  listen(document.getElementById('ts-pv-customize'), 'click', () => { state.interactMode = false; syncPreviewChrome(); });
  listen(document.getElementById('ts-pv-interact'), 'click', () => { state.interactMode = true; if (hoverBadge) hoverBadge.hidden = true; syncPreviewChrome(); });

  // Mobile sheet & bottom nav
  listen(document.getElementById('ts-sheet-handle'), 'click', () => {
    state.sheetExpanded = !state.sheetExpanded;
    inspectorPane?.classList.toggle('is-sheet-open', state.sheetExpanded);
  });
  modal.querySelectorAll('#ts-mobile-bottom-nav [data-section]').forEach((b) => listen(b, 'click', () => {
    state.section = b.dataset.section;
    state.sheetExpanded = true;
    syncPreviewChrome();
    renderInspector();
  }));
  listen(document.getElementById('ts-mobile-more'), 'click', () => {
    state.section = state.section === 'background' ? 'shapes' : state.section === 'shapes' ? 'animation' : state.section === 'animation' ? 'my-themes' : 'background';
    state.sheetExpanded = true;
    syncPreviewChrome();
    renderInspector();
  });

  // Unsaved dialog buttons
  listen(document.getElementById('ts-unsaved-discard'), 'click', closeNow);
  listen(document.getElementById('ts-unsaved-keep'), 'click', () => { hideUnsaved(); });
  listen(document.getElementById('ts-unsaved-save'), 'click', () => {
    if (saveCurrentTheme()) closeNow();
    else hideUnsaved();
  });

  // Header & overflow actions
  listen(document.getElementById('ts-btn-new'), 'click', () => {
    overflowMenu.hidden = true;
    pushHistorySnapshot(history, historyEntry());
    const snap = readSavedSnap();
    const existingIds = snap.list.map((x) => String(x?.id || ''));
    state.session.draft = normalizeDraft({ ...clone(getActiveTheme()), id: TH.generateUniqueThemeId(existingIds), name: 'New Theme' });
    startDraftSource(null, snap.raw);
    state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
    if (nameInput) nameInput.value = state.session.draft.name;
    syncUndoButtons(); renderPreview(); renderInspector(); syncPreviewChrome();
    setStatus('Created a new draft from your active theme.');
  });
  listen(document.getElementById('ts-btn-blank'), 'click', () => {
    overflowMenu.hidden = true;
    pushHistorySnapshot(history, historyEntry());
    const snap = readSavedSnap();
    const existingIds = snap.list.map((x) => String(x?.id || ''));
    state.session.draft = normalizeDraft(TSH.createBlankTheme('Blank Theme', existingIds));
    startDraftSource(null, snap.raw);
    state.selectedDecorId = null;
    if (nameInput) nameInput.value = state.session.draft.name;
    syncUndoButtons(); renderPreview(); renderInspector(); syncPreviewChrome();
    setStatus('Started a blank theme.');
  });
  listen(document.getElementById('ts-btn-dup'), 'click', () => {
    overflowMenu.hidden = true;
    if (!getDraft()) return;
    pushHistorySnapshot(history, historyEntry());
    const snap = readSavedSnap();
    const existingIds = snap.list.map((x) => String(x?.id || ''));
    state.session.draft = normalizeDraft(TSH.duplicateThemeDraft(getDraft(), existingIds));
    startDraftSource(null, snap.raw);
    if (nameInput) nameInput.value = state.session.draft.name;
    syncUndoButtons(); renderPreview(); renderInspector();
    setStatus(`Duplicated as "${state.session.draft.name}".`);
  });
  listen(document.getElementById('ts-btn-rename'), 'click', () => { overflowMenu.hidden = true; nameInput?.focus(); nameInput?.select(); });
  listen(document.getElementById('ts-btn-reset'), 'click', () => {
    overflowMenu.hidden = true;
    if (!state.session) return;
    pushHistorySnapshot(history, historyEntry());
    restoreEntry({ draft: state.session.appliedSnapshot, source: state.appliedSource });
    setStatus('Reset draft to opening values.');
  });
  listen(btnDeleteSaved, 'click', () => {
    overflowMenu.hidden = true;
    const d = getDraft();
    if (!d?.id) return;
    const res = runThemeMutation({ type: 'delete', id: d.id, expectedRaw: state.source.raw });
    if (!res.ok) {
      refreshSavedThemes();
      renderCustomThemesRail?.();
      setStatus(res.message || 'Storage unavailable. Could not delete.', true);
      return;
    }
    Object.assign(state.source, { id: null, raw: res.raw });
    refreshSavedThemes();
    renderCustomThemesRail?.();
    setStatus('Deleted saved theme.');
  });
  listen(btnUndo, 'click', () => {
    const prev = undoHistory(history, historyEntry());
    if (!prev) return;
    restoreEntry(prev);
    setStatus('Undid last change.');
  });
  listen(btnRedo, 'click', () => {
    const next = redoHistory(history, historyEntry());
    if (!next) return;
    restoreEntry(next);
    setStatus('Redid change.');
  });
  listen(btnPreviewExpand, 'click', () => { state.expandedPreview = !state.expandedPreview; syncPreviewChrome(); });
  listen(btnModeStatic, 'click', () => { state.animatedMode = false; syncPreviewChrome(); renderPreview(); });
  listen(btnModeAnim, 'click', () => { state.animatedMode = true; syncPreviewChrome(); renderPreview(); });
  listen(btnPlayPause, 'click', () => { state.playing = !state.playing; syncPreviewChrome(); renderPreview(); });
  listen(btnGridToggle, 'click', () => { mutateDraft((d) => { d.layoutGrid.enabled = !d.layoutGrid.enabled; }); syncPreviewChrome(); });

  listen(document.getElementById('ts-btn-save'), 'click', saveCurrentTheme);
  listen(document.getElementById('ts-btn-apply'), 'click', () => {
    const d = getDraft();
    if (!d) return;
    commitPendingRename();
    const entry = TH.serializeCustomThemeEntry(nameInput?.value || d.name || 'Custom Theme', d);
    entry.themeStudio = true;
    applyThemeToPresentation(entry);
    markDraftApplied(state.session, d);
    state.appliedSource = state.source;
    syncDirtyUi();
    setStatus(`Applied "${entry.name}" to presentation (Undo reverses cleanly).`);
  });
  listen(document.getElementById('ts-btn-export'), 'click', () => {
    overflowMenu.hidden = true;
    const d = getDraft();
    if (!d) return;
    const json = TSH.exportThemeToJson(d);
    const slug = String(d.name || 'theme').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'theme';
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `${slug}.theme.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setStatus(`Exported "${slug}.theme.json".`);
  });
  listen(document.getElementById('ts-btn-import'), 'click', () => { overflowMenu.hidden = true; importFileInput?.click(); });
  listen(importFileInput, 'change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = TSH.validateThemeImportJson(await file.text());
      if (!res.ok) { setStatus(`Import rejected: ${res.error}`, true); showToast?.(res.error.toUpperCase()); return; }
      pushHistorySnapshot(history, historyEntry());
      const snap = readSavedSnap();
      const existingIds = snap.list.map((x) => String(x?.id || ''));
      const imported = normalizeDraft(res.theme);
      imported.id = TH.generateUniqueThemeId(existingIds, imported.id);
      state.session.draft = imported;
      startDraftSource(null, snap.raw);
      state.selectedDecorId = state.session.draft.decorations[0]?.id || null;
      if (nameInput) nameInput.value = state.session.draft.name || '';
      syncUndoButtons(); syncPreviewChrome(); renderPreview(); renderInspector();
      setStatus(`Imported "${state.session.draft.name}" safely.`);
    } catch (err) {
      setStatus(`Import failed: ${err.message || 'Could not read file.'}`, true);
    }
  });
  listen(document.getElementById('ts-btn-close'), 'click', requestClose);

  listen(document, 'keydown', (e) => {
    if (activeDialog() !== modal) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.target.matches?.('input,textarea,select')) {
      e.preventDefault(); e.stopPropagation();
      if (e.shiftKey) btnRedo?.click();
      else btnUndo?.click();
    }
  });

  const api = Object.freeze({
    open: () => openWithTheme(getActiveTheme()),
    openWithTheme: (th) => openWithTheme(th),
    close: closeNow,
    isOpen: () => state.open,
    getDraft: () => (getDraft() ? clone(getDraft()) : null),
    refreshSavedThemes,
  });
  window.KineticThemeStudio = api;
  lifecycle?.add(() => {
    closeNow();
    if (previewRaf) cancelAnimationFrame(previewRaf);
    modal.remove();
    if (window.KineticThemeStudio === api) delete window.KineticThemeStudio;
  });
  return api;
}
