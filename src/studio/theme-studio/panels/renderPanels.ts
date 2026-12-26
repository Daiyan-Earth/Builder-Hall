import { BUILTIN_THEME_PRESETS, contrastRatio, type SemanticTokenKey, type ThemeConfig } from '../../theme.ts';
import {
  ADVANCED_TOKEN_GROUPS,
  PALETTE_STYLE_LABELS,
  SIMPLE_COLOR_CONTROLS,
  type ColorEditorMode,
} from '../core/themeCompatibility.ts';
import {
  applyReadabilityFixes,
  evaluateThemeReadability,
} from '../colors/contrastGuard.ts';
import {
  CURATED_PALETTES,
  PALETTE_CATEGORIES,
  buildThemeFromPreset,
  type PaletteCategory,
} from '../colors/palettePresets.ts';
import { classifyLayerLabel, describePosition, detectAmbientEffects } from '../preview/previewBindings.ts';
import { listProtectedTokens } from '../core/themeDraft.ts';

export const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const ROLE_OPTIONS: ReadonlyArray<[string, string]> = [
  ['fixed', 'Custom color'],
  ['background', 'Background'],
  ['surface', 'Surface'],
  ['surface-soft', 'Cards & Panels'],
  ['surface-elevated', 'Elevated Surface'],
  ['ink', 'Main Text'],
  ['muted', 'Secondary Text'],
  ['accent', 'Primary Color'],
  ['border', 'Border'],
  ['border-strong', 'Strong Border'],
  ['selection', 'Selection / Glow'],
  ['success', 'Success'],
  ['warning', 'Warning'],
  ['danger', 'Danger'],
];

export function buildRoleSelect(dataAttr: string, currentRole: string | undefined, id = ''): string {
  return `<select ${id ? `id="${esc(id)}"` : ''} ${dataAttr} class="ts-input">
    ${ROLE_OPTIONS.map(([val, label]) => `<option value="${esc(val)}"${(currentRole || 'fixed') === val ? ' selected' : ''}>${esc(label)}</option>`).join('')}
  </select>`;
}

export function renderSlider(id: string, label: string, value: number, min: number, max: number, step: number, unit: string): string {
  return `<label class="ts-slider-field" for="${id}">
    <span class="ts-slider-top"><span>${esc(label)}</span><b class="ts-mono" id="${id}-val">${value}${esc(unit)}</b></span>
    <input id="${id}" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
  </label>`;
}

export function renderStylesPanel(
  t: ThemeConfig,
  filter: string,
  category: string,
  partialScope: string,
): string {
  const builtinFiltered = BUILTIN_THEME_PRESETS.filter((p) => {
    const dark = p.id === 'midnight-pitch';
    if (filter === 'light' && dark) return false;
    if (filter === 'dark' && !dark) return false;
    if (filter === 'professional' && !['academic-clean', 'swiss-brutalist', 'sage-studio'].includes(p.id || '')) return false;
    if (filter === 'creative' && !['lime-grove', 'editorial-warm', 'midnight-pitch'].includes(p.id || '')) return false;
    return true;
  });

  const curatedFiltered = CURATED_PALETTES.filter((p) => {
    if (category && category !== 'All' && p.category !== category) return false;
    if (filter === 'light' && p.mode !== 'light') return false;
    if (filter === 'dark' && p.mode !== 'dark') return false;
    if (filter === 'professional' && !['Professional', 'Education', 'Minimal', 'High contrast'].includes(p.category)) return false;
    if (filter === 'creative' && !['Creative', 'Pastel', 'Nature', 'Technology', 'Dark'].includes(p.category)) return false;
    return true;
  });

  const renderCard = (id: string, name: string, subtitle: string, colors: string[], isDark: boolean, isCurated: boolean, passOk: boolean) => `
    <div class="ts-style-card${t.id === id ? ' is-active' : ''}" data-style-card="${esc(id)}">
      <button type="button" class="ts-style-apply" data-${isCurated ? 'curated-id' : 'builtin-id'}="${esc(id)}" title="Apply ${esc(name)}">
        <div class="ts-style-mini" style="background:${esc(colors[0])};color:${esc(colors[1])};border-color:${esc(colors[3])}">
          <span class="ts-style-mini-h" style="color:${esc(colors[1])}">Aa</span>
          <span class="ts-style-mini-btn" style="background:${esc(colors[2])};color:${contrastRatio('#FFFFFF', colors[2]) >= 3 ? '#FFFFFF' : '#121212'}">Btn</span>
        </div>
        <div class="ts-style-meta">
          <b>${esc(name)}</b>
          <span>${esc(subtitle)}</span>
        </div>
        <div class="ts-style-foot">
          <span class="ts-swatches">${colors.slice(0, 4).map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</span>
          <span class="ts-style-badge">${isDark ? 'Dark' : 'Light'} · ${passOk ? 'AA' : 'Review'}</span>
        </div>
      </button>
    </div>`;

  return `
    <div class="ts-sec">
      <div class="ts-row ts-row-between">
        <div class="ts-sec-label" style="margin:0">Styles &amp; Presets</div>
        <select id="ts-partial-scope" class="ts-input ts-input-sm" aria-label="Style apply scope">
          ${[
            ['all', 'Apply: All'],
            ['colors', 'Colors only'],
            ['fonts', 'Fonts only'],
            ['background', 'Background only'],
            ['decorations', 'Decorations only'],
            ['shapes', 'Shapes only'],
            ['animation', 'Animation only'],
          ].map(([v, l]) => `<option value="${v}"${partialScope === v ? ' selected' : ''}>${l}</option>`).join('')}
        </select>
      </div>
      <div class="ts-seg ts-seg-wrap" style="margin-top:8px" role="group" aria-label="Filter styles">
        ${[['all', 'All'], ['light', 'Light'], ['dark', 'Dark'], ['professional', 'Professional'], ['creative', 'Creative']]
          .map(([v, l]) => `<button type="button" class="ts-seg-btn${filter === v ? ' is-active' : ''}" data-style-filter="${v}">${l}</button>`).join('')}
      </div>
      <div class="ts-style-grid" style="margin-top:8px">
        ${builtinFiltered.map((p) => renderCard(p.id || p.name || '', p.name || '', p.use || 'Preset', [p.tokens.surface, p.tokens.ink, p.tokens.accent, p.tokens.border], p.id === 'midnight-pitch', false, contrastRatio(p.tokens.ink, p.tokens.surface) >= 4.5)).join('')}
      </div>
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-row ts-row-between">
        <div class="ts-sec-label" style="margin:0">Curated Palettes (${curatedFiltered.length})</div>
        <select id="ts-pal-category" class="ts-input ts-input-sm" aria-label="Filter palette category">
          <option value="All">All categories</option>
          ${PALETTE_CATEGORIES.map((c) => `<option value="${esc(c)}"${category === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
        </select>
      </div>
      <div class="ts-style-grid" style="margin-top:8px">
        ${curatedFiltered.map((p) => {
          const built = buildThemeFromPreset(p);
          return renderCard(p.id, p.name, p.category, [p.cream, p.black, p.orange, p.border], p.mode === 'dark', true, contrastRatio(built.tokens.ink, built.tokens.surface) >= 4.5);
        }).join('')}
      </div>
    </div>`;
}

export interface ColorsPanelOptions {
  mode: ColorEditorMode;
  protectReadability: boolean;
  matchRelatedColors: boolean;
  conflicts: Array<{ message: string; fgKey: SemanticTokenKey; bgKey: SemanticTokenKey }>;
  showReview: boolean;
  savedPalettes: Array<{ name: string; tokens: ThemeConfig['tokens'] }>;
}

export function renderColorsPanel(t: ThemeConfig, opts: ColorsPanelOptions): string {
  const lockedSet = new Set<SemanticTokenKey>(t.lockedTokens || []);
  const manualSet = new Set<SemanticTokenKey>(t.manualOverrides || []);
  const protectedList = listProtectedTokens(t);
  const report = evaluateThemeReadability(t);
  const pc = t.paletteConfig || { primaryColor: t.tokens.accent, style: 'professional' as const, mode: 'light' as const, seed: 1 };
  const styleKeys = Object.keys(PALETTE_STYLE_LABELS) as Array<keyof typeof PALETTE_STYLE_LABELS>;
  const swatchKeys: SemanticTokenKey[] = ['surface', 'ink', 'muted', 'accent', 'surfaceSoft', 'selection'];

  const reviewHtml = (opts.showReview || opts.conflicts.length > 0)
    ? `<div class="ts-contrast-list" style="margin-top:6px">
        ${opts.conflicts.map((c) => `<div class="ts-contrast-row is-fail"><div class="ts-contrast-top"><span>Locked conflict</span><b class="ts-mono">${esc(c.fgKey)} / ${esc(c.bgKey)}</b></div><div class="ts-contrast-tip">${esc(c.message)}</div></div>`).join('')}
        ${report.items.filter((i) => opts.showReview || i.severity === 'fail').map((c) => `
          <div class="ts-contrast-row ${c.severity === 'fail' ? 'is-fail is-low' : 'is-pass'}">
            <div class="ts-contrast-top"><span>${esc(c.label)}</span><b class="ts-mono">${c.ratio.toFixed(2)}:1${c.lockedConflict ? ' · Locked' : ''}</b></div>
            ${c.severity === 'fail' ? `<div class="ts-contrast-tip">${esc(c.note)}</div>` : ''}
          </div>`).join('')}
        ${report.uncertain.map((u) => `
          <div class="ts-contrast-row is-review">
            <div class="ts-contrast-top"><span>${esc(u.label)}</span><b class="ts-mono">Review</b></div>
            <div class="ts-contrast-tip">${esc(u.reason)}</div>
          </div>`).join('')}
      </div>`
    : '';

  const simpleControlsHtml = `
    <div class="ts-token-grid">
      ${SIMPLE_COLOR_CONTROLS.map((ctrl) => {
        const val = t.tokens[ctrl.primaryRole];
        const protectedRoles = ctrl.relatedRoles.filter((k) => lockedSet.has(k) || manualSet.has(k));
        const isMixed = ctrl.relatedRoles.length > 1 && protectedRoles.length > 0 && protectedRoles.length < ctrl.relatedRoles.length;
        const isLocked = lockedSet.has(ctrl.primaryRole);
        return `<div class="ts-token-row${isLocked ? ' is-locked' : ''}" data-bind-hover="${esc(ctrl.primaryRole)}">
          <label class="ts-token-info" for="ts-simple-${ctrl.id}">
            <span class="ts-token-name">${esc(ctrl.label)}${isMixed ? ' <em class="ts-mixed-tag">Mixed</em>' : isLocked ? ' <em class="ts-lock-tag">Locked</em>' : ''}</span>
            <span class="ts-token-desc">${esc(ctrl.desc)}${isLocked ? ' · Unlock to edit' : isMixed ? ' · Some colors protected' : ''}</span>
          </label>
          <div class="ts-token-ctrl">
            <span class="ts-mono ts-hex-sm">${esc(val)}</span>
            <input type="color" id="ts-simple-${ctrl.id}" data-simple-color="${ctrl.id}" value="${esc(val)}" aria-label="${esc(ctrl.label)}" />
            <button type="button" class="ts-mini-btn" data-ts-toggle-lock="${ctrl.primaryRole}" title="${isLocked ? 'Unlock' : 'Lock'} ${esc(ctrl.label)}" aria-pressed="${isLocked}">${isLocked ? '🔒' : '○'}</button>
          </div>
        </div>`;
      }).join('')}
    </div>
    <div class="ts-simple-opts">
      <label class="ts-toggle"><input type="checkbox" id="ts-opt-match-related"${opts.matchRelatedColors ? ' checked' : ''} /><span>Match related colors</span></label>
      <label class="ts-toggle"><input type="checkbox" id="ts-opt-protect-read"${opts.protectReadability ? ' checked' : ''} /><span>Protect readability</span></label>
    </div>`;

  const advancedGroupsHtml = ADVANCED_TOKEN_GROUPS.map((group) => `
    <div class="ts-adv-group">
      <div class="ts-sec-label">${esc(group.label)}</div>
      <div class="ts-token-grid">
        ${group.tokens.map((tok) => {
          const val = t.tokens[tok.key];
          const isLocked = lockedSet.has(tok.key);
          const isManual = manualSet.has(tok.key);
          const pairRatio = tok.pairBg ? contrastRatio(val, t.tokens[tok.pairBg]) : null;
          return `<div class="ts-token-row${isLocked ? ' is-locked' : ''}" data-bind-hover="${esc(tok.key)}">
            <label class="ts-token-info" for="ts-tok-${tok.key}">
              <span class="ts-token-name">${esc(tok.label)} ${isLocked ? '<em class="ts-lock-tag">Locked</em>' : isManual ? '<em class="ts-manual-tag">Manual</em>' : '<em class="ts-auto-tag">Auto</em>'}</span>
              <span class="ts-token-desc">${esc(tok.desc)}${pairRatio != null ? ` · <b class="ts-mono">${pairRatio.toFixed(1)}:1</b>` : ''}</span>
            </label>
            <div class="ts-token-ctrl">
              <input type="text" class="ts-hex-input ts-mono" data-ts-hex="${tok.key}" value="${esc(val)}" maxlength="7" aria-label="${esc(tok.label)} hex" />
              <input type="color" id="ts-tok-${tok.key}" data-ts-token="${tok.key}" value="${esc(val)}" aria-label="${esc(tok.label)} color" />
              ${isLocked || isManual
                ? `<button type="button" class="ts-mini-btn" data-ts-unlock="${tok.key}" title="Reset ${esc(tok.label)} to auto">↺</button>`
                : `<button type="button" class="ts-mini-btn" data-ts-toggle-lock="${tok.key}" title="Lock ${esc(tok.label)}">○</button>`}
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>`).join('');

  const fixPreview = report.failingCount > 0 ? applyReadabilityFixes(t) : null;

  return `
    <div class="ts-sec">
      <div class="ts-row ts-row-between">
        <div class="ts-sec-label" style="margin:0">Colors</div>
        <div class="ts-seg" role="tablist" aria-label="Color editor mode">
          <button type="button" role="tab" aria-selected="${opts.mode === 'simple'}" class="ts-seg-btn${opts.mode === 'simple' ? ' is-active' : ''}" data-color-mode="simple">Simple</button>
          <button type="button" role="tab" aria-selected="${opts.mode === 'advanced'}" class="ts-seg-btn${opts.mode === 'advanced' ? ' is-active' : ''}" data-color-mode="advanced">Advanced</button>
        </div>
      </div>

      <button type="button" id="ts-btn-browse-pal" class="ts-btn ts-choose" title="Browse curated styles">Choose a palette</button>
      <div class="ts-sec-label ts-generator-heading">Generate from one color</div>
      <div class="ts-palette-strip" aria-label="Active palette swatches">
        ${swatchKeys.map((k) => `<span class="ts-pal-dot" data-bind-hover="${k}" title="${k}: ${esc(t.tokens[k])}" style="background:${esc(t.tokens[k])}"></span>`).join('')}
      </div>

      <div class="ts-row" style="margin-top:8px">
        <label class="ts-field-lbl" for="ts-primary-color" style="flex:1">Starting color</label>
        <div class="ts-color-chip">
          <input type="color" id="ts-primary-color" value="${esc(pc.primaryColor || t.tokens.accent)}" aria-label="Starting color" />
          <span class="ts-mono">${esc(pc.primaryColor || t.tokens.accent)}</span>
        </div>
      </div>

      <div class="ts-row-2" style="margin-top:6px">
        <select id="ts-pal-style" class="ts-input" aria-label="Palette style">
          ${styleKeys.map((s) => `<option value="${s}"${pc.style === s ? ' selected' : ''}>${PALETTE_STYLE_LABELS[s]}</option>`).join('')}
        </select>
        <div class="ts-seg">
          <button type="button" class="ts-seg-btn${pc.mode !== 'dark' ? ' is-active' : ''}" data-pal-mode="light">Light</button>
          <button type="button" class="ts-seg-btn${pc.mode === 'dark' ? ' is-active' : ''}" data-pal-mode="dark">Dark</button>
        </div>
      </div>

      <div class="ts-row" style="margin-top:8px;gap:5px">
        <button type="button" id="ts-btn-gen-harmony" class="ts-btn ts-btn-primary" style="flex:1">Generate</button>
        <button type="button" id="ts-btn-shuffle-pal" class="ts-btn" title="Shuffle palette variation">Shuffle</button>

      </div>
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-row ts-row-between">
        <span class="ts-read-badge ${report.allPassing ? 'is-pass' : 'is-fail'}">
          ${report.allPassing ? '✓ Text is readable' : `⚠ ${report.failingCount} readability issue${report.failingCount === 1 ? '' : 's'}`}
          ${report.uncertain.length ? ` · ${report.uncertain.length} review` : ''}
        </span>
        <div class="ts-row" style="gap:4px">

          <button type="button" id="ts-btn-review-contrast" class="ts-btn ts-btn-sm">${opts.showReview ? 'Hide' : 'Review'}</button>
        </div>
      </div>
      ${fixPreview?.changedKeys.length ? `<details class="ts-fix-summary">
        <summary>Preview contrast fixes (${fixPreview.changedKeys.length})</summary>
        ${fixPreview.changedKeys.map(key => `<div class="ts-fix-pair"><span>${esc(key)}</span>
          <span><i style="background:${esc(t.tokens[key])}"></i>${esc(t.tokens[key])}</span> →
          <span><i style="background:${esc(fixPreview.tokens[key])}"></i>${esc(fixPreview.tokens[key])}</span></div>`).join('')}
        <button type="button" id="ts-btn-fix-contrast" class="ts-btn ts-btn-sm ts-btn-primary">Apply suggested colors</button>
      </details>` : ''}
      ${reviewHtml}
    </div>

    <div class="ts-sec ts-sec-divider">
      ${opts.mode === 'simple' ? simpleControlsHtml : advancedGroupsHtml}
      <div class="ts-row" style="margin-top:8px;gap:5px;flex-wrap:wrap">
        <button type="button" id="ts-btn-reset-colors" class="ts-btn ts-btn-sm">Reset colors</button>
        ${protectedList.length ? `<button type="button" id="ts-btn-unlock-all" class="ts-btn ts-btn-sm" title="Clears locks/overrides on: ${esc(protectedList.join(', '))}">Restore automatic (${protectedList.length})</button>` : ''}
      </div>
    </div>

    <details class="ts-details ts-sec-divider">
      <summary>Saved Color Palettes (${opts.savedPalettes.length})</summary>
      <div class="ts-row" style="margin-top:6px">
        <input id="ts-palette-name" type="text" class="ts-input" placeholder="Palette name..." maxlength="40" />
        <button type="button" id="ts-btn-save-palette" class="ts-btn ts-btn-sm">Save</button>
      </div>
      <div id="ts-saved-palettes" class="ts-pal-list">
        ${opts.savedPalettes.length ? opts.savedPalettes.map((p, i) => `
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
          </div>`).join('') : '<div class="ts-muted-note">Save favorite combinations to reuse.</div>'}
      </div>
    </details>`;
}

export function renderBackgroundPanel(t: ThemeConfig, PH: any, focusedStopIdx: number | null): string {
  const c = t.canvas!;
  const p = PH.normalizeCustomPattern(t.customPattern || { color: t.tokens.ink });
  const g = PH.normalizeLayoutGrid(t.layoutGrid);
  const activeKind = t.pattern === 'solid' ? 'none' : t.pattern === 'custom' ? p.kind : (PH.legacyPatternToCustomConfig(t.pattern, t.tokens.ink, t.tokens.accent)?.kind || 'dots');

  return `
    <div class="ts-sec">
      <div class="ts-sec-label">Canvas Background</div>
      <div class="ts-seg">
        ${[['solid', 'Solid'], ['gradient', 'Gradient'], ['image', 'Image']].map(([m, l]) =>
          `<button type="button" class="ts-seg-btn${c.mode === m ? ' is-active' : ''}" data-canvas-mode="${m}">${l}</button>`
        ).join('')}
      </div>
    </div>

    ${c.mode === 'solid' ? `
      <div class="ts-sec">
        <label class="ts-field"><span>Color Link</span>${buildRoleSelect('data-cv-solid-role', c.solidRole || 'surface')}</label>
        <div class="ts-row ts-row-between">
          <label class="ts-field-lbl" for="ts-cv-solid">Solid Color</label>
          <div class="ts-color-chip">
            <input type="color" id="ts-cv-solid" value="${esc(c.solidColor)}" />
            <span class="ts-mono">${esc(c.solidColor)}</span>
          </div>
        </div>
      </div>` : ''}

    ${c.mode === 'gradient' ? `
      <div class="ts-sec">
        <div class="ts-seg">
          <button type="button" class="ts-seg-btn${c.gradientType === 'linear' ? ' is-active' : ''}" data-cv-gtype="linear">Linear</button>
          <button type="button" class="ts-seg-btn${c.gradientType === 'radial' ? ' is-active' : ''}" data-cv-gtype="radial">Radial</button>
        </div>
        ${c.gradientType === 'linear' ? renderSlider('ts-cv-angle', 'Direction', c.angle, 0, 360, 1, '°') : `
          ${renderSlider('ts-cv-px', 'Center X', c.posX, 0, 100, 1, '%')}
          ${renderSlider('ts-cv-py', 'Center Y', c.posY, 0, 100, 1, '%')}`}
        ${renderSlider('ts-cv-intensity', 'Intensity', c.intensity, 10, 100, 1, '%')}
        <div class="ts-sec-label" style="margin-top:8px">Color Stops</div>
        <div class="ts-stops-list">
          ${c.stops.map((s, idx) => `
            <div class="ts-stop-row${focusedStopIdx === idx ? ' is-highlight' : ''}">
              <input type="color" data-cv-stop-color="${idx}" value="${esc(s.color)}" aria-label="Gradient stop ${idx + 1} color" />
              <input type="range" min="0" max="100" value="${s.pos}" data-cv-stop-pos="${idx}" aria-label="Gradient stop ${idx + 1} position" />
              <span class="ts-mono">${s.pos}%</span>
              ${c.stops.length > 2 ? `<button type="button" class="ts-mini-btn" data-cv-stop-del="${idx}" title="Remove stop">×</button>` : ''}
            </div>`).join('')}
        </div>
        ${c.stops.length < 6 ? '<button type="button" id="ts-cv-stop-add" class="ts-btn ts-btn-sm" style="width:100%;margin-top:6px">Add Color Stop</button>' : ''}
      </div>` : ''}

    ${c.mode === 'image' ? `
      <div class="ts-sec">
        <div class="ts-row">
          <button type="button" id="ts-cv-img-upload" class="ts-btn ts-btn-primary" style="flex:1">Upload Raster Image</button>
          ${c.imageUrl ? '<button type="button" id="ts-cv-img-clear" class="ts-btn">Remove</button>' : ''}
          <input type="file" id="ts-cv-img-file" accept="image/png,image/jpeg,image/webp,image/gif" hidden />
        </div>
        <p class="ts-hint">PNG, JPEG, WebP, or GIF up to 5 MB. Embedded offline safely.</p>
        <div id="ts-cv-img-error" class="ts-error" hidden></div>
        <div class="ts-seg" style="margin-top:6px">
          <button type="button" class="ts-seg-btn${c.fit === 'cover' ? ' is-active' : ''}" data-cv-fit="cover">Cover</button>
          <button type="button" class="ts-seg-btn${c.fit === 'contain' ? ' is-active' : ''}" data-cv-fit="contain">Contain</button>
        </div>
        ${renderSlider('ts-cv-img-x', 'Position X', c.imagePosX, 0, 100, 1, '%')}
        ${renderSlider('ts-cv-img-y', 'Position Y', c.imagePosY, 0, 100, 1, '%')}
        ${renderSlider('ts-cv-ov-op', 'Overlay Opacity', c.overlayOpacity, 0, 100, 1, '%')}
        ${renderSlider('ts-cv-blur', 'Image Blur', c.blur, 0, 24, 1, 'px')}
      </div>` : ''}

    <div class="ts-sec ts-sec-divider">
      <div class="ts-sec-label">Patterns</div>
      <div class="ts-pat-grid">
        <button type="button" class="ts-pat-card${activeKind === 'none' ? ' is-active' : ''}" data-pat-kind="none">
          <span class="ts-pat-thumb" style="background:${esc(t.tokens.surface)}"></span>
          <span>None</span>
        </button>
        ${PH.CUSTOM_PATTERN_KINDS.map((kind: string) => {
          const css = PH.buildCustomPatternCss({ kind, color: t.tokens.ink, opacity: 44, size: 16, weight: 1.4, angle: kind === 'stripes' ? 45 : 0 });
          const bgCss = `background-color:${esc(t.tokens.surface)};background-image:${esc(css.backgroundImage)};background-size:${esc(css.backgroundSize)};`;
          return `<button type="button" class="ts-pat-card${activeKind === kind ? ' is-active' : ''}" data-pat-kind="${kind}">
            <span class="ts-pat-thumb" style="${bgCss}"></span>
            <span>${esc(PH.PATTERN_LABELS[kind] || kind)}</span>
          </button>`;
        }).join('')}
      </div>
      ${activeKind !== 'none' ? `
        <div class="ts-row ts-row-between" style="margin-top:8px">
          <label class="ts-field-lbl" for="ts-pat-color">Pattern Color</label>
          <div class="ts-color-chip">
            <input type="color" id="ts-pat-color" value="${esc(p.color)}" />
            <span class="ts-mono">${esc(p.color)}</span>
          </div>
        </div>
        ${renderSlider('ts-pat-opacity', 'Opacity', p.opacity, 4, 50, 1, '%')}
        ${renderSlider('ts-pat-size', 'Density / Size', p.size, 12, 80, 1, 'px')}
        ${renderSlider('ts-pat-spacing', 'Spacing', p.spacing ?? 0, 0, 64, 1, 'px')}
        ${renderSlider('ts-pat-angle', 'Rotation', p.angle, 0, 180, 5, '°')}
        ${renderSlider('ts-pat-weight', 'Thickness', p.weight, 1, 8, 0.5, 'px')}
      ` : ''}
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-row ts-row-between">
        <span class="ts-sec-label" style="margin:0">Editor Layout Grid</span>
        <label class="ts-toggle"><input type="checkbox" id="ts-grid-enabled"${g.enabled ? ' checked' : ''} /><span>Show</span></label>
      </div>
      <p class="ts-hint">Editor guides only — stripped from exports automatically.</p>
      <div class="ts-seg ts-seg-wrap" style="margin-top:6px">
        ${PH.LAYOUT_GRID_KINDS.map((k: string) => `<button type="button" class="ts-seg-btn${g.kind === k ? ' is-active' : ''}" data-grid-kind="${k}">${k.charAt(0).toUpperCase() + k.slice(1)}</button>`).join('')}
      </div>
      ${renderSlider('ts-grid-spacing', 'Spacing', g.spacing, 12, 160, 4, 'px')}
      ${g.kind === 'columns' ? renderSlider('ts-grid-cols', 'Columns', g.columns, 2, 24, 1, '') : ''}
      <div class="ts-row ts-row-between" style="margin-top:4px">
        <label class="ts-field-lbl" for="ts-grid-color">Guide Color</label>
        <input type="color" id="ts-grid-color" value="${esc(g.color)}" />
      </div>
      ${renderSlider('ts-grid-opacity', 'Guide Opacity', g.opacity, 4, 80, 2, '%')}
    </div>`;
}

export function renderDecorationsPanel(
  t: ThemeConfig,
  TSH: any,
  decorCategory: string,
  selectedDecorId: string | null,
  shapeAnimOpen: boolean,
  focusedGlow: boolean,
): string {
  const layers = t.decorations || [];
  const sel = layers.find((l) => l.id === selectedDecorId) || null;
  const catShapes = TSH.DECOR_LIBRARY.filter((m: any) => m.category === decorCategory);
  const ambient = detectAmbientEffects(t);

  // Focused Glow / Layer quick-editor card matching the Release 5 reference interaction
  const selIsGlow = sel ? classifyLayerLabel(sel.shape, sel.label) === 'glow' : false;
  const focusedHeader = sel && (focusedGlow || selIsGlow)
    ? `<button type="button" class="ts-back-link" id="ts-decor-show-all">← Decorations</button>
       <div class="ts-focused-title">${esc(sel.label || 'Background glow')}</div>
       <div class="ts-row ts-row-between">
         <span>Visible</span>
         <label class="ts-toggle"><input type="checkbox" id="ts-dl-vis-toggle"${sel.visible ? ' checked' : ''} /><span>${sel.visible ? 'On' : 'Off'}</span></label>
       </div>
       <div class="ts-row ts-row-between" style="margin-top:6px">
         <label class="ts-field-lbl" for="ts-dl-color">Color</label>
         <div class="ts-color-chip">
           <input type="color" id="ts-dl-color" value="${esc(sel.color)}" aria-label="Layer color" />
           <span class="ts-mono">${esc(sel.color)}</span>
         </div>
       </div>
       <div class="ts-row ts-row-between" style="margin-top:6px">
         <span>Follow theme color</span>
         <label class="ts-toggle"><input type="checkbox" id="ts-dl-follow-theme"${sel.colorRole && sel.colorRole !== 'fixed' ? ' checked' : ''} /><span>${sel.colorRole && sel.colorRole !== 'fixed' ? 'On' : 'Custom'}</span></label>
       </div>
       ${sel.colorRole && sel.colorRole !== 'fixed' ? `<label class="ts-field" style="margin-top:4px"><span>Linked Role</span>${buildRoleSelect('data-dl-role', sel.colorRole)}</label>` : ''}
       ${renderSlider('ts-dl-op', 'Opacity', sel.opacity, 0, 100, 1, '%')}
       ${renderSlider('ts-dl-blur', 'Blur', sel.blur, 0, 80, 1, 'px')}
       ${renderSlider('ts-dl-size', 'Size', Math.round((sel.w + sel.h) * 0.5), 10, 160, 1, '%')}
       <div class="ts-row ts-row-between" style="margin-top:6px"><span>Position</span><span class="ts-mono">${esc(describePosition(sel.x, sel.y))}</span></div>
       <div class="ts-row" style="margin-top:8px;gap:5px">
         <button type="button" class="ts-btn ts-btn-sm" id="ts-dl-reset">Reset</button>
         <button type="button" class="ts-btn ts-btn-sm" data-decor-vis="${esc(sel.id)}">${sel.visible ? 'Hide' : 'Show'}</button>
         <button type="button" class="ts-btn ts-btn-sm" data-decor-del="${esc(sel.id)}">Remove</button>
       </div>`
    : '';

  return `
    ${focusedGlow && sel ? `<div class="ts-sec">${focusedHeader}</div>` : ''}

    ${!focusedGlow ? `
      <div class="ts-sec">
        <div class="ts-sec-label">Ready-Made Compositions</div>
        <div class="ts-comp-grid">
          ${TSH.DECOR_COMPOSITIONS.map((comp: any) =>
            `<button type="button" class="ts-comp-btn" data-comp-id="${esc(comp.id)}" title="${esc(comp.description)}">${esc(comp.name)}</button>`
          ).join('')}
        </div>
      </div>

      ${ambient.length > 0 ? `
        <div class="ts-sec ts-sec-divider">
          <div class="ts-sec-label">Ambient Glows &amp; Gradients (${ambient.length})</div>
          <div class="ts-layer-list">
            ${ambient.map((ef) => `
              <button type="button" class="ts-layer-row ts-ambient-row" data-jump-ambient="${esc(ef.id)}">
                <i class="ts-dot" style="background:${esc(ef.color)}"></i>
                <span class="ts-layer-name">${esc(ef.label)}</span>
                <span class="ts-auto-tag">${ef.source === 'decoration' ? 'Layer' : ef.source === 'canvas-gradient' ? 'Gradient' : 'Halo'}</span>
              </button>`).join('')}
          </div>
        </div>` : ''}

      <div class="ts-sec ts-sec-divider">
        <div class="ts-sec-label">Add Shape or Glow</div>
        <div class="ts-seg ts-seg-wrap">
          ${TSH.DECOR_CATEGORIES.map((cat: string) => `<button type="button" class="ts-seg-btn${decorCategory === cat ? ' is-active' : ''}" data-decor-cat="${cat}">${cat.charAt(0).toUpperCase() + cat.slice(1)}</button>`).join('')}
        </div>
        <div class="ts-shape-grid" style="margin-top:8px">
          ${catShapes.map((m: any) => `<button type="button" class="ts-shape-btn" data-add-decor="${m.shape}">${esc(m.label)}</button>`).join('')}
        </div>
      </div>

      <div class="ts-sec ts-sec-divider">
        <div class="ts-row ts-row-between">
          <span class="ts-sec-label" style="margin:0">Layers (${layers.length})</span>
          ${layers.length ? '<button type="button" id="ts-decor-clear" class="ts-mini-btn">Clear</button>' : ''}
        </div>
        <div class="ts-layer-list" role="listbox" aria-label="Decoration layers">
          ${layers.length ? [...layers].reverse().map((l) => {
            const realIdx = layers.findIndex((x) => x.id === l.id);
            return `<div class="ts-layer-row${sel && sel.id === l.id ? ' is-active' : ''}" role="option" aria-selected="${Boolean(sel && sel.id === l.id)}" data-select-decor="${esc(l.id)}">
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
          }).join('') : '<div class="ts-muted-note">No decoration layers yet. Pick a composition or add a glow above.</div>'}
        </div>
      </div>` : ''}

    ${sel && !focusedGlow ? `
      <div class="ts-sec ts-sec-divider">
        <div class="ts-sec-label">Edit: ${esc(sel.label)}</div>
        ${sel.locked ? '<div class="ts-hint">Locked. Click L in the layer list to edit.</div>' : `
          <label class="ts-field"><span>Layer Name</span><input type="text" id="ts-dl-label" class="ts-input" value="${esc(sel.label)}" maxlength="60" /></label>
          <div class="ts-row ts-row-between">
            <span>Follow theme color</span>
            <label class="ts-toggle"><input type="checkbox" id="ts-dl-follow-theme"${sel.colorRole && sel.colorRole !== 'fixed' ? ' checked' : ''} /><span>${sel.colorRole && sel.colorRole !== 'fixed' ? 'On' : 'Custom'}</span></label>
          </div>
          <div class="ts-row" style="margin-top:4px">
            ${sel.colorRole && sel.colorRole !== 'fixed' ? buildRoleSelect('data-dl-role', sel.colorRole) : '<span class="ts-hint" style="flex:1;margin:0">Fixed custom color</span>'}
            <input type="color" id="ts-dl-color" value="${esc(sel.color)}" aria-label="Layer color" />
          </div>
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
          <div class="ts-seg" style="margin-top:6px">
            ${[['solid', 'Solid'], ['linear', 'Linear'], ['radial', 'Radial']].map(([m, l]) =>
              `<button type="button" class="ts-seg-btn${sel.fillMode === m ? ' is-active' : ''}" data-dl-fill="${m}">${l}</button>`
            ).join('')}
          </div>
          ${sel.fillMode !== 'solid' ? `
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
            ${sel.gradient.stops.length < 4 ? '<button type="button" id="ts-dl-stop-add" class="ts-btn ts-btn-sm" style="width:100%;margin-top:4px">Add Gradient Stop</button>' : ''}
          ` : ''}
          <details class="ts-details" id="ts-details-shape-anim" style="margin-top:8px"${shapeAnimOpen || (sel.animation?.preset && sel.animation.preset !== 'none') ? ' open' : ''}>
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
            ${sel.animation?.preset && sel.animation.preset !== 'none' ? `
              ${renderSlider('ts-dl-anim-dur', 'Duration', Math.round(sel.animation?.duration || 8), 2, 30, 1, 's')}
              ${renderSlider('ts-dl-anim-delay', 'Delay', Math.round(sel.animation?.delay || 0), 0, 10, 1, 's')}
            ` : ''}
          </details>
        `}
      </div>` : ''}
    ${focusedGlow && sel ? `
      <details class="ts-details ts-sec-divider" id="ts-details-shape-anim">
        <summary>Shape &amp; Layer Animation</summary>
        <label class="ts-field" style="margin-top:6px">
          <span>Layer Animation</span>
          <select id="ts-dl-anim" class="ts-input">
            ${['none', 'float', 'pulse', 'spin', 'twinkle', 'drift'].map((p) => `<option value="${p}"${(sel.animation?.preset || 'none') === p ? ' selected' : ''}>${p.charAt(0).toUpperCase() + p.slice(1)}</option>`).join('')}
          </select>
        </label>
      </details>` : ''}`;
}

export function renderFontsPanel(t: ThemeConfig, TSH: any): string {
  const ty = t.typography!;
  const fontOpts = (val: string, kinds: string[]) =>
    TSH.FONT_REGISTRY.filter((f: any) => kinds.includes(f.kind))
      .map((f: any) => `<option value="${f.id}"${val === f.id ? ' selected' : ''}>${esc(f.label)}</option>`)
      .join('');
  const sizeMode = ty.bodyScale <= 0.92 ? 'sm' : ty.bodyScale >= 1.12 ? 'lg' : 'md';
  const weightMode = ty.headingWeight >= 800 ? 800 : ty.headingWeight >= 700 ? 700 : 500;

  return `
    <div class="ts-sec">
      <div class="ts-sec-label">Font Pairings</div>
      <div class="ts-pairing-list">
        ${TSH.FONT_COMBO_PRESETS.map((c: any) => `
          <button type="button" class="ts-pairing-card${ty.headingFont === c.headingFont && ty.bodyFont === c.bodyFont ? ' is-active' : ''}" data-font-combo="${c.id}">
            <b style="font-family:${esc(TSH.resolveFontFamily(c.headingFont, 'sans'))}">${esc(c.name)}</b>
            <span style="font-family:${esc(TSH.resolveFontFamily(c.bodyFont, 'sans'))}">Readable headings paired with clean body text.</span>
          </button>`).join('')}
      </div>
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-sec-label">Simple Typography</div>
      <label class="ts-field"><span>Heading Font</span><select id="ts-ty-hfont" class="ts-input">${fontOpts(ty.headingFont, ['sans', 'serif'])}</select></label>
      <label class="ts-field"><span>Body Font</span><select id="ts-ty-bfont" class="ts-input">${fontOpts(ty.bodyFont, ['sans', 'serif'])}</select></label>
      <div class="ts-field">
        <span>Text Scale</span>
        <div class="ts-seg">
          <button type="button" class="ts-seg-btn${sizeMode === 'sm' ? ' is-active' : ''}" data-font-scale="sm">Small</button>
          <button type="button" class="ts-seg-btn${sizeMode === 'md' ? ' is-active' : ''}" data-font-scale="md">Normal</button>
          <button type="button" class="ts-seg-btn${sizeMode === 'lg' ? ' is-active' : ''}" data-font-scale="lg">Large</button>
        </div>
      </div>
      <div class="ts-field">
        <span>Heading Style</span>
        <div class="ts-seg">
          <button type="button" class="ts-seg-btn${weightMode === 500 ? ' is-active' : ''}" data-hweight="500">Regular</button>
          <button type="button" class="ts-seg-btn${weightMode === 700 ? ' is-active' : ''}" data-hweight="700">Bold</button>
          <button type="button" class="ts-seg-btn${weightMode === 800 ? ' is-active' : ''}" data-hweight="800">Extra</button>
        </div>
      </div>
    </div>

    <details class="ts-details ts-sec-divider">
      <summary>Advanced Typography</summary>
      <label class="ts-field" style="margin-top:6px"><span>Code / Mono Font</span><select id="ts-ty-mfont" class="ts-input">${fontOpts(ty.monoFont, ['mono'])}</select></label>
      ${renderSlider('ts-ty-hw', 'Heading Weight', ty.headingWeight, 400, 800, 100, '')}
      ${renderSlider('ts-ty-bw', 'Body Weight', ty.bodyWeight, 400, 700, 100, '')}
      ${renderSlider('ts-ty-hs', 'Heading Scale', ty.headingScale, 0.75, 1.5, 0.05, '×')}
      ${renderSlider('ts-ty-bs', 'Body Scale', ty.bodyScale, 0.8, 1.35, 0.05, '×')}
      ${renderSlider('ts-ty-lh', 'Line Height', ty.lineHeight, 1.1, 2.0, 0.05, '')}
      ${renderSlider('ts-ty-ls', 'Letter Spacing', ty.letterSpacing, -0.05, 0.15, 0.01, 'em')}
    </details>`;
}

export function renderShapesPanel(t: ThemeConfig): string {
  const g = t.geometry!;
  return `
    <div class="ts-sec">
      <div class="ts-sec-label">Corners &amp; Borders</div>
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
      <label class="ts-field"><span>Cards</span><select id="ts-geo-card" class="ts-input">${['bordered', 'elevated', 'soft', 'flat'].map((v) => `<option value="${v}"${g.cardStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}</select></label>
      <label class="ts-field"><span>Buttons</span><select id="ts-geo-btn" class="ts-input">${['brutal', 'solid', 'outline', 'soft'].map((v) => `<option value="${v}"${g.buttonStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}</select></label>
      <label class="ts-field"><span>Inputs</span><select id="ts-geo-inp" class="ts-input">${['bordered', 'filled', 'underline'].map((v) => `<option value="${v}"${g.inputStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}</select></label>
      <label class="ts-field"><span>Dividers</span><select id="ts-geo-div" class="ts-input">${['solid', 'dashed', 'dotted', 'none'].map((v) => `<option value="${v}"${g.dividerStyle === v ? ' selected' : ''}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`).join('')}</select></label>
      ${renderSlider('ts-geo-sp', 'Spacing Scale', g.spacingScale, 0.75, 1.4, 0.05, '×')}
    </div>`;
}

export function renderAnimationPanel(t: ThemeConfig, TSH: any, animatedMode: boolean, playing: boolean): string {
  const m = t.motion!;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return `
    <div class="ts-sec">
      <div class="ts-row ts-row-between">
        <span class="ts-sec-label" style="margin:0">Ambient Animation</span>
        <label class="ts-toggle"><input type="checkbox" id="ts-mot-enabled"${m.enabled ? ' checked' : ''} /><span>Enabled</span></label>
      </div>
      ${reduced ? '<p class="ts-hint">Reduced motion is active on your device — animations remain paused.</p>' : ''}
      <div class="ts-motion-grid" style="margin-top:8px">
        ${TSH.MOTION_PRESETS.filter((p: string) => p !== 'none').map((preset: string) =>
          `<button type="button" class="ts-comp-btn${m.preset === preset ? ' is-active' : ''}" data-motion-preset="${preset}">${esc(TSH.MOTION_PRESET_LABELS[preset])}</button>`
        ).join('')}
      </div>
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-sec-label">Playback</div>
      <div class="ts-seg">
        <button type="button" class="ts-seg-btn${animatedMode && playing ? ' is-active' : ''}" id="ts-mot-play">Play</button>
        <button type="button" class="ts-seg-btn${animatedMode && !playing ? ' is-active' : ''}" id="ts-mot-pause">Pause</button>
        <button type="button" class="ts-seg-btn${!animatedMode ? ' is-active' : ''}" id="ts-mot-static">Static</button>
      </div>
    </div>

    <div class="ts-sec ts-sec-divider">
      <div class="ts-sec-label">Timing</div>
      ${renderSlider('ts-mot-speed', 'Speed', m.speed, 0.25, 3, 0.05, '×')}
      ${renderSlider('ts-mot-intensity', 'Intensity', m.intensity, 0, 100, 1, '%')}
      ${renderSlider('ts-mot-duration', 'Cycle Duration', m.duration, 2, 40, 1, 's')}
      <div class="ts-row-2" style="margin-top:4px">
        <label class="ts-field"><span>Direction</span><select id="ts-mot-dir" class="ts-input">${['normal', 'reverse', 'alternate'].map((d) => `<option value="${d}"${m.direction === d ? ' selected' : ''}>${d.charAt(0).toUpperCase() + d.slice(1)}</option>`).join('')}</select></label>
        <label class="ts-field"><span>Style</span><select id="ts-mot-style" class="ts-input">${['smooth', 'linear', 'stepped'].map((s) => `<option value="${s}"${m.style === s ? ' selected' : ''}>${s.charAt(0).toUpperCase() + s.slice(1)}</option>`).join('')}</select></label>
      </div>
    </div>`;
}

export function renderMyThemesPanel(savedThemes: ThemeConfig[], TH: any, errorMsg?: string | null): string {
  const safeError = errorMsg ? `<div class="ts-hint" role="alert" style="margin-top:8px;color:#b91c1c;border:1px solid #fca5a5;background:#fef2f2;padding:8px;border-radius:8px">${esc(errorMsg)} Saved theme changes are paused until storage is repaired or writable again.</div>` : '';
  return `
    <div class="ts-sec">
      <div class="ts-sec-label">My Themes (${savedThemes.length})</div>
      <p class="ts-hint">Saved, duplicated, and imported themes stay local in this browser.</p>
      ${safeError}
      <div class="ts-saved-list" style="margin-top:8px">
        ${savedThemes.length ? savedThemes.map((rawTh) => {
          const th = TH.serializeCustomThemeEntry(rawTh.name || 'Custom Theme', rawTh);
          const idAttr = esc(String(rawTh.id || ''));
          const disabledAttr = errorMsg ? ' disabled' : '';
          return `<div class="ts-saved-row">
            <button type="button" class="ts-saved-open" data-mytheme-open="${idAttr}" data-mytheme-id="${idAttr}">
              <span class="ts-saved-name">${esc(th.name)}</span>
              <span class="ts-swatches">
                <i style="background:${esc(th.tokens.surface)}"></i>
                <i style="background:${esc(th.tokens.ink)}"></i>
                <i style="background:${esc(th.tokens.accent)}"></i>
              </span>
            </button>
            <button type="button" class="ts-saved-del" data-mytheme-del="${idAttr}" data-mytheme-id="${idAttr}" title="Delete ${esc(th.name)}"${disabledAttr}>×</button>
          </div>`;
        }).join('') : (errorMsg ? '' : '<div class="ts-muted-note">No saved themes yet. Click Save in the toolbar to keep your design.</div>')}
      </div>
    </div>`;
}
