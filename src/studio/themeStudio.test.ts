import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CUSTOM_PATTERN_KINDS,
  LAYOUT_GRID_KINDS,
  normalizeCustomPattern,
  legacyPatternToCustomConfig,
  buildCustomPatternCss,
  normalizeLayoutGrid,
  buildLayoutGridCss,
} from './patterns.ts';
import { LIME_GROVE_THEME, resolveThemeConfig, serializeCustomThemeEntry } from './theme.ts';
import {
  DECOR_LIBRARY,
  DECOR_SHAPES,
  DECOR_COMPOSITIONS,
  DECOR_STAGE_W,
  DECOR_STAGE_H,
  MOTION_PRESETS,
  HARMONY_MODES,
  THEME_EXPORT_FORMAT,
  generateColorHarmony,
  checkThemeContrast,
  applyTokenWithLock,
  regenerateUnlockedTokens,
  resetTokenLock,
  isValidBgImageUrl,
  validateRasterImageDataUrl,
  normalizeCanvasBackground,
  buildCanvasBackgroundStyles,
  createDecorationLayer,
  normalizeDecorationLayer,
  renderDecorationsSvg,
  instantiateComposition,
  normalizeMotionConfig,
  buildMotionLayerData,
  normalizeTypography,
  normalizeGeometry,
  buildTypographyGeometryCssVars,
  createBlankTheme,
  duplicateThemeDraft,
  exportThemeToJson,
  validateThemeImportJson,
} from './themeStudio.ts';

describe('patterns & editor-only layout grids', () => {
  it('generates valid CSS pattern output for all 15 authoritative pattern kinds', () => {
    assert.equal(CUSTOM_PATTERN_KINDS.length, 15);
    const validBgRe = /^(url\("data:image\/svg\+xml,|repeating-linear-gradient\(|linear-gradient\(|radial-gradient\()/;
    for (const kind of CUSTOM_PATTERN_KINDS) {
      const cfg = normalizeCustomPattern({ kind, color: '#1F7A3E', opacity: 24, size: 32, spacing: 8, weight: 2, angle: 30 });
      assert.equal(cfg.kind, kind);
      const css = buildCustomPatternCss(cfg);
      assert.match(css.backgroundImage, validBgRe, `expected valid pattern backgroundImage for ${kind}`);
      assert.ok(css.backgroundSize.length > 0);
    }
  });

  it('maps legacy pattern names through the single authoritative generator', () => {
    const validBgRe = /^(url\("data:image\/svg\+xml,|repeating-linear-gradient\(|linear-gradient\(|radial-gradient\()/;
    const mapped = [
      ['dots', 'dots'],
      ['lines', 'grid'],
      ['cross', 'crosshatch'],
      ['diag', 'stripes'],
      ['iso', 'iso'],
      ['checker', 'checker'],
      ['ruled', 'hlines'],
    ] as const;
    for (const [legacy, expected] of mapped) {
      const cfg = legacyPatternToCustomConfig(legacy, '#17301C', '#1F7A3E');
      assert.ok(cfg, `expected legacy mapping for ${legacy}`);
      assert.equal(cfg.kind, expected);
      const css = buildCustomPatternCss(cfg);
      assert.match(css.backgroundImage, validBgRe);
    }
  });

  it('generates CSS for all 5 editor-only layout grid kinds', () => {
    assert.equal(LAYOUT_GRID_KINDS.length, 5);
    const disabled = buildLayoutGridCss(normalizeLayoutGrid({ enabled: false, kind: 'square' }));
    assert.equal(disabled.backgroundImage, 'none');

    for (const kind of LAYOUT_GRID_KINDS) {
      const lg = normalizeLayoutGrid({ enabled: true, kind, spacing: 36, columns: 6, opacity: 20 });
      assert.equal(lg.enabled, true);
      assert.equal(lg.kind, kind);
      const css = buildLayoutGridCss(lg);
      assert.notEqual(css.backgroundImage, 'none');
      assert.ok(css.backgroundRepeat === 'repeat' || css.backgroundRepeat === 'no-repeat');
    }
  });
});

describe('color harmony, contrast checks, and manual token locks', () => {
  it('generates all 4 harmony modes with all 16 semantic tokens', () => {
    for (const mode of HARMONY_MODES) {
      const res = generateColorHarmony('#1F7A3E', mode, '#F6FBF7');
      assert.equal(Object.keys(res.tokens).length, 16);
      assert.equal(res.vizPalette.length, 6);
      assert.match(res.tokens.accent, /^#[0-9A-F]{6}$/);
      assert.match(res.tokens.onAccent, /^#[0-9A-F]{6}$/);
    }
  });

  it('analyzes WCAG contrast and returns recommendations for failing pairs', () => {
    const base = resolveThemeConfig(LIME_GROVE_THEME);
    const badTokens = { ...base.tokens, muted: '#E8EEE9', onAccent: '#1F7A3E' };
    const results = checkThemeContrast(badTokens);
    assert.ok(results.length >= 4);
    const mutedRow = results.find((r) => r.label.includes('Muted'));
    assert.ok(mutedRow && mutedRow.ratio < mutedRow.target);
    assert.ok(mutedRow.recommendation.length > 0);
  });

  it('preserves manually locked tokens when regenerating unlocked palette tokens', () => {
    const initial = resolveThemeConfig(LIME_GROVE_THEME);
    const locked = applyTokenWithLock(initial, 'muted', '#7A3E1F');
    assert.ok(locked.lockedTokens?.includes('muted'));
    assert.equal(locked.tokens.muted, '#7A3E1F');

    const regenerated = regenerateUnlockedTokens(locked, 'complementary', '#2563EB');
    assert.equal(regenerated.tokens.muted, '#7A3E1F', 'manually locked token must not be overwritten');
    assert.notEqual(regenerated.tokens.accent, locked.tokens.accent, 'unlocked accent should update');

    const unlocked = resetTokenLock(regenerated, 'muted');
    assert.ok(!unlocked.lockedTokens?.includes('muted'));
  });
});

describe('canvas background & strict raster image validation', () => {
  it('builds solid, linear gradient, and radial gradient styles', () => {
    const solidCfg = normalizeCanvasBackground({ mode: 'solid', solidColor: '#FAF9F6', solidRole: 'fixed' });
    const solid = buildCanvasBackgroundStyles(solidCfg, LIME_GROVE_THEME);
    assert.equal(solid.baseColor, '#FAF9F6');
    assert.equal(solid.baseImage, 'none');

    const linearCfg = normalizeCanvasBackground({
      mode: 'gradient',
      gradientType: 'linear',
      angle: 135,
      intensity: 85,
      stops: [
        { color: '#F0F9F2', pos: 0, colorRole: 'fixed' },
        { color: '#B7E4C7', pos: 100, colorRole: 'fixed' },
      ],
    });
    const linear = buildCanvasBackgroundStyles(linearCfg, LIME_GROVE_THEME);
    assert.ok(linear.baseImage.startsWith('linear-gradient(135deg,'));

    const radialCfg = normalizeCanvasBackground({
      mode: 'gradient',
      gradientType: 'radial',
      posX: 25,
      posY: 75,
      intensity: 100,
      stops: [
        { color: '#111827', pos: 0, colorRole: 'fixed' },
        { color: '#1F2937', pos: 100, colorRole: 'fixed' },
      ],
    });
    const radial = buildCanvasBackgroundStyles(radialCfg, LIME_GROVE_THEME);
    assert.ok(radial.baseImage.startsWith('radial-gradient(circle at 25% 75%,'));
  });

  it('rejects SVG data URLs, javascript: URLs, and oversized raster data URLs', () => {
    assert.equal(isValidBgImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
    assert.equal(isValidBgImageUrl('javascript:alert(1)'), false);
    assert.equal(isValidBgImageUrl('https://example.com/bg.webp'), true);
    assert.equal(isValidBgImageUrl('data:image/png;base64,iVBORw0KGgo='), true);

    const svgRes = validateRasterImageDataUrl('data:image/svg+xml,<svg></svg>');
    assert.equal(svgRes.ok, false);

    const bigData = 'data:image/png;base64,' + 'A'.repeat(1_600_000);
    const bigRes = validateRasterImageDataUrl(bigData);
    assert.equal(bigRes.ok, false);

    const okRes = validateRasterImageDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4');
    assert.equal(okRes.ok, true);

    const normalized = normalizeCanvasBackground({ mode: 'image', imageUrl: 'data:image/svg+xml,<svg/>' });
    assert.equal(normalized.imageUrl, '');
  });
});

describe('decorations (resolution-independent 1280×720 SVG)', () => {
  it('supports all 23 decorative shapes with multi-stop gradients and extensible animation slot', () => {
    assert.equal(DECOR_SHAPES.length, 23);
    assert.equal(DECOR_LIBRARY.length, 23);

    const layers = DECOR_SHAPES.map((shape, idx) =>
      normalizeDecorationLayer(
        {
          ...createDecorationLayer(shape, LIME_GROVE_THEME),
          fillMode: idx % 2 === 0 ? 'linear' : 'radial',
          gradient: {
            type: idx % 2 === 0 ? 'linear' : 'radial',
            angle: 45,
            stops: [
              { color: '#1F7A3E', pos: 0, colorRole: 'fixed' },
              { color: '#86EFAC', pos: 100, colorRole: 'fixed' },
            ],
          },
          animation: { preset: 'float', duration: 8, delay: 0.5 },
        },
        idx,
      ),
    );
    assert.equal(layers[0].animation?.preset, 'float');

    const svg = renderDecorationsSvg(layers, LIME_GROVE_THEME, { scopeId: 'unit-test' });
    assert.ok(svg.includes(`viewBox="0 0 ${DECOR_STAGE_W} ${DECOR_STAGE_H}"`));
    assert.ok(svg.includes('<linearGradient') && svg.includes('<radialGradient'));
    assert.ok(!svg.includes('<script'));
  });

  it('instantiates all 9 decorative compositions as editable unlocked layers', () => {
    assert.equal(DECOR_COMPOSITIONS.length, 9);
    for (const comp of DECOR_COMPOSITIONS) {
      const layers = instantiateComposition(comp.id, LIME_GROVE_THEME);
      assert.ok(layers.length >= 1, `composition ${comp.id} should create layers`);
      assert.ok(layers.every((l) => l.locked === false), `composition ${comp.id} layers must be unlocked`);
      const svg = renderDecorationsSvg(layers, LIME_GROVE_THEME, { scopeId: comp.id });
      assert.ok(svg.includes('kds-decor-svg'));
    }
  });
});

describe('motion, typography, geometry, and strict theme import/export', () => {
  it('supports all 10 declarative motion presets and falls back safely on invalid preset names', () => {
    assert.equal(MOTION_PRESETS.length, 11); // 10 presets + 'none'
    const bad = normalizeMotionConfig({ enabled: true, preset: 'eval(1)' });
    assert.equal(bad.preset, 'none');

    const activePresets = MOTION_PRESETS.filter((p) => p !== 'none');
    assert.equal(activePresets.length, 10);
    for (const preset of activePresets) {
      const data = buildMotionLayerData({ enabled: true, preset, speed: 1.5, intensity: 60, duration: 12, direction: 'alternate', style: 'smooth' }, LIME_GROVE_THEME);
      assert.equal(data.active, true);
      assert.equal(data.preset, preset);
      assert.ok(data.html.length > 0);
      assert.ok(data.vars['--ts-motion-duration']);
    }
  });

  it('normalizes typography and geometry into scoped CSS variables', () => {
    const ty = normalizeTypography({ headingFont: 'playfair', bodyFont: 'inter', monoFont: 'jetbrains', headingWeight: 700, bodyScale: 1.1 });
    const geo = normalizeGeometry({ radius: 16, borderWidth: 2, shadowStyle: 'soft', shadowIntensity: 55, cardStyle: 'elevated' });
    const vars = buildTypographyGeometryCssVars(ty, geo, LIME_GROVE_THEME);
    assert.ok(vars['--ts-heading-font'].includes('Playfair Display'));
    assert.equal(vars['--ts-radius'], '16px');
    assert.ok(vars['--ts-shadow'].includes('rgba('));
  });

  it('round-trips exported theme JSON and blocks prototype pollution, code injection, and SVG payloads', () => {
    const blank = duplicateThemeDraft(createBlankTheme('Field Notes'));
    const entry = serializeCustomThemeEntry('Field Notes', blank);
    const json = exportThemeToJson(entry);
    const parsed = JSON.parse(json);
    assert.equal(parsed.format, THEME_EXPORT_FORMAT);

    const ok = validateThemeImportJson(json);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.theme.name, 'Field Notes');
      assert.equal(ok.theme.themeStudio, true);
    }

    assert.equal(validateThemeImportJson('{"__proto__":{"polluted":true}}').ok, false);
    assert.equal(validateThemeImportJson('{"name":"X","script":"alert(1)"}').ok, false);
    assert.equal(validateThemeImportJson('{"name":"X","css":"body{display:none}"}').ok, false);
    assert.equal(validateThemeImportJson('{"name":"X","keyframes":"@keyframes x{}"}' ).ok, false);
    assert.equal(
      validateThemeImportJson(JSON.stringify({ name: 'X', canvas: { mode: 'image', imageUrl: 'data:image/svg+xml,<svg/>' } })).ok,
      false,
    );
    assert.equal(validateThemeImportJson('{"name":"X","pad":"' + 'a'.repeat(2_300_000) + '"}').ok, false);
  });

  it('resets locked core tokens by regenerating coherently, preserving other locks, and syncing legacy aliases', () => {
    const initial = resolveThemeConfig(LIME_GROVE_THEME);
    const withDerivedLock = applyTokenWithLock(initial, 'muted', '#6B21A8');
    const withCoreLock = applyTokenWithLock(withDerivedLock, 'accent', '#B91C1C');
    assert.ok(withCoreLock.lockedTokens?.includes('accent'));
    assert.ok(withCoreLock.lockedTokens?.includes('muted'));

    const reset = resetTokenLock(withCoreLock, 'accent', initial);
    assert.ok(!reset.lockedTokens?.includes('accent'), 'accent lock should be removed');
    assert.ok(reset.lockedTokens?.includes('muted'), 'unrelated lock must be preserved');
    assert.equal(reset.tokens.muted, '#6B21A8', 'unrelated locked value must be preserved');
    assert.notEqual(reset.tokens.accent, '#B91C1C', 'core token accent should regenerate');
    assert.equal(reset.orange, reset.tokens.accent, 'legacy alias orange must sync with regenerated accent');

    // Resetting locked derived token also unlocks and regenerates it.
    const resetDerived = resetTokenLock(reset, 'muted', initial);
    assert.ok(!resetDerived.lockedTokens?.includes('muted'));
    assert.notEqual(resetDerived.tokens.muted, '#6B21A8');
  });

  it('renders nested per-layer decoration animations preserving static rotation and clamping duration/delay', () => {
    const layer = normalizeDecorationLayer(
      {
        ...createDecorationLayer('circle', LIME_GROVE_THEME),
        rotation: 27,
        animation: { preset: 'float', duration: 99, delay: -5 },
      },
      0,
    );
    const svg = renderDecorationsSvg([layer], LIME_GROVE_THEME, { scopeId: 'anim-test' });
    assert.ok(svg.includes('rotate(27'), 'outer static rotation must be preserved');
    assert.ok(svg.includes('class="kds-decor-anim-float"'), 'nested animation class must be present');
    assert.ok(svg.includes('data-layer-anim="float"'), 'animation preset attribute must be present');
    assert.ok(svg.includes('--kds-da-dur:30s'), 'duration must clamp to <=30s');
    assert.ok(svg.includes('--kds-da-delay:0s'), 'delay must clamp to >=0s');

    const badLayer = normalizeDecorationLayer(
      {
        ...createDecorationLayer('circle', LIME_GROVE_THEME),
        animation: { preset: 'javascript:evil', duration: 1, delay: 42 },
      },
      1,
    );
    const badSvg = renderDecorationsSvg([badLayer], LIME_GROVE_THEME, { scopeId: 'anim-bad' });
    assert.ok(!badSvg.includes('kds-decor-anim-'), 'invalid preset must fall back to none');
  });

  it('emits --ts-border-width (not --ts-border-w) and --ts-spacing-scale', () => {
    const ty = normalizeTypography({});
    const geo = normalizeGeometry({ borderWidth: 3, spacingScale: 1.25 });
    const vars = buildTypographyGeometryCssVars(ty, geo, LIME_GROVE_THEME);
    assert.equal(vars['--ts-border-width'], '3px');
    assert.equal((vars as Record<string, string>)['--ts-border-w'], undefined);
    assert.equal(vars['--ts-spacing-scale'], '1.25');
  });
});

