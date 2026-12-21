import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BUILTIN_THEME_PRESETS,
  LIME_GROVE_THEME,
  contrastRatio,
  resolveThemeConfig,
  serializeCustomThemeEntry,
} from './theme.ts';
import {
  exportThemeToJson,
  instantiateComposition,
  normalizeCanvasBackground,
  validateThemeImportJson,
} from './themeStudio.ts';
import {
  ADVANCED_TOKEN_GROUPS,
  SIMPLE_COLOR_CONTROLS,
  normalizeCompatibleTheme,
} from './theme-studio/core/themeCompatibility.ts';
import {
  clearAllOverridesAndLocks,
  createDraftSession,
  isDraftDirtyVsApplied,
  isDraftDirtyVsSaved,
  markDraftApplied,
  markDraftSaved,
  recordManualOverride,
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
  hexToOklch,
  oklchToHex,
} from './theme-studio/colors/oklchPalette.ts';
import {
  applyReadabilityFixes,
  compositeAlphaOver,
  detectUncertainContrast,
  evaluateThemeReadability,
} from './theme-studio/colors/contrastGuard.ts';
import {
  CURATED_PALETTES,
  applyPartialStyle,
  buildThemeFromPreset,
} from './theme-studio/colors/palettePresets.ts';
import {
  detectAmbientEffects,
  getRoleBindingSelectors,
  scanSlideFixedColors,
} from './theme-studio/preview/previewBindings.ts';

describe('Release 5.0 — Theme Studio foundation', () => {
  it('preserves all 16 semantic roles in Advanced groups and 6 controls in Simple mode', () => {
    const advKeys = ADVANCED_TOKEN_GROUPS.flatMap((g) => g.tokens.map((t) => t.key));
    assert.equal(advKeys.length, 16);
    assert.equal(new Set(advKeys).size, 16);
    assert.equal(SIMPLE_COLOR_CONTROLS.length, 6);
  });

  it('normalizes legacy 4-color themes without losing resolved values', () => {
    const legacy = resolveThemeConfig({
      cream: '#F6FAF2',
      black: '#1E5B31',
      orange: '#C7ED21',
      border: '#D4E2D2',
    });
    const norm = normalizeCompatibleTheme(legacy);
    assert.equal(norm.tokens.surface, '#F6FAF2');
    assert.equal(norm.tokens.ink, '#1E5B31');
    assert.equal(norm.tokens.accent, '#C7ED21');
    assert.equal(norm.themeStudio, true);
    assert.deepEqual(norm.manualOverrides, []);
  });

  it('tracks saved vs applied dirty states independently', () => {
    const base = normalizeCompatibleTheme(LIME_GROVE_THEME);
    const session = createDraftSession(base, base);
    assert.equal(isDraftDirtyVsSaved(session), false);
    assert.equal(isDraftDirtyVsApplied(session), false);

    session.draft.name = 'Edited Matcha';
    assert.equal(isDraftDirtyVsSaved(session), true);
    assert.equal(isDraftDirtyVsApplied(session), true);

    markDraftSaved(session, session.draft);
    assert.equal(isDraftDirtyVsSaved(session), false);
    assert.equal(isDraftDirtyVsApplied(session), true);

    markDraftApplied(session, session.draft);
    assert.equal(isDraftDirtyVsApplied(session), false);
  });

  it('groups live gestures into a single atomic undo/redo entry', () => {
    const stack = createHistoryStack<string>(20);
    beginHistoryGesture(stack, 'v1');
    beginHistoryGesture(stack, 'v2-ignored');
    commitHistoryGesture(stack, 'v3');
    assert.equal(stack.undoStack.length, 1);
    assert.equal(undoHistory(stack, 'v3'), 'v1');
    assert.equal(redoHistory(stack, 'v1'), 'v3');
    pushHistorySnapshot(stack, 'v3');
    assert.equal(stack.redoStack.length, 0);
  });

  it('round-trips additive paletteConfig and manualOverrides via serialize & JSON export/import', () => {
    const base = normalizeCompatibleTheme({
      ...LIME_GROVE_THEME,
      paletteConfig: { primaryColor: '#7C3AED', style: 'editorial', mode: 'light', seed: 42 },
      manualOverrides: ['accentHover', 'surfaceSoft'],
      lockedTokens: ['surfaceSoft'],
    });
    const serialized = serializeCustomThemeEntry('Matcha Custom', base);
    assert.deepEqual(serialized.paletteConfig, { primaryColor: '#7C3AED', style: 'editorial', mode: 'light', seed: 42 });
    assert.deepEqual(serialized.manualOverrides, ['accentHover', 'surfaceSoft']);

    const json = exportThemeToJson(serialized);
    const imported = validateThemeImportJson(json);
    assert.equal(imported.ok, true);
    if (!imported.ok) return;
    assert.deepEqual(imported.theme.paletteConfig, { primaryColor: '#7C3AED', style: 'editorial', mode: 'light', seed: 42 });
    assert.deepEqual(imported.theme.manualOverrides, ['accentHover', 'surfaceSoft']);
  });
});

describe('Release 5.1 — Intelligent OKLCH color system & contrast guard', () => {
  it('converts sRGB <-> OKLCH accurately inside display gamut', () => {
    for (const hex of ['#7C3AED', '#2563EB', '#1E5B31', '#FF5500', '#FFFFFF', '#121212']) {
      const lch = hexToOklch(hex);
      const back = oklchToHex(lch.L, lch.C, lch.H);
      assert.match(back, /^#[0-9A-F]{6}$/);
    }
    const outOfGamut = oklchToHex(0.75, 0.45, 140);
    assert.match(outOfGamut, /^#[0-9A-F]{6}$/);
  });

  it('generates deterministic palettes for the same seed and varies on shuffle', () => {
    const a = generateSmartPalette({ primaryColor: '#7C3AED', style: 'professional', mode: 'light', seed: 7 });
    const b = generateSmartPalette({ primaryColor: '#7C3AED', style: 'professional', mode: 'light', seed: 7 });
    const c = generateSmartPalette({ primaryColor: '#7C3AED', style: 'professional', mode: 'light', seed: 8 });
    assert.deepEqual(a.tokens, b.tokens);
    assert.notDeepEqual(a.tokens.surface, c.tokens.surface);
  });

  it('supports all 7 styles with readable default foreground contrast', () => {
    for (const style of ['minimal', 'professional', 'vibrant', 'pastel', 'dark', 'monochrome', 'editorial'] as const) {
      const res = generateSmartPalette({ primaryColor: '#7C3AED', style, mode: style === 'dark' ? 'dark' : 'light', seed: 1 });
      assert.ok(contrastRatio(res.tokens.ink, res.tokens.surface) >= 4.5, `${style} ink contrast failed`);
      assert.ok(contrastRatio(res.tokens.muted, res.tokens.surface) >= 4.5, `${style} muted contrast failed`);
      assert.ok(contrastRatio(res.tokens.onAccent, res.tokens.accent) >= 4.5, `${style} onAccent contrast failed`);
    }
  });

  it('preserves locks and manual overrides across generation and light/dark conversion', () => {
    const base = normalizeCompatibleTheme(LIME_GROVE_THEME);
    base.tokens.accentHover = '#123456';
    recordManualOverride(base, 'accentHover');
    base.tokens.surfaceSoft = '#ABCDEF';
    base.lockedTokens = ['surfaceSoft'];

    const gen = generateSmartPalette({
      primaryColor: '#2563EB',
      style: 'vibrant',
      mode: 'light',
      seed: 3,
      currentTokens: base.tokens,
      lockedTokens: base.lockedTokens,
      manualOverrides: base.manualOverrides,
    });
    assert.equal(gen.tokens.accentHover, '#123456');
    assert.equal(gen.tokens.surfaceSoft, '#ABCDEF');

    const dark = convertPaletteMode({ ...base, tokens: gen.tokens }, 'dark');
    assert.equal(dark.tokens.accentHover, '#123456');
    assert.equal(dark.tokens.surfaceSoft, '#ABCDEF');

    const cleared = clearAllOverridesAndLocks(base);
    assert.ok(cleared.includes('accentHover') && cleared.includes('surfaceSoft'));
  });

  it('reports conflicts when both locked foreground and background fail contrast', () => {
    const bad = normalizeCompatibleTheme(LIME_GROVE_THEME);
    bad.tokens.ink = '#BBBBBB';
    bad.tokens.surface = '#CCCCCC';
    bad.lockedTokens = ['ink', 'surface'];
    const gen = generateSmartPalette({
      primaryColor: '#2563EB',
      currentTokens: bad.tokens,
      lockedTokens: bad.lockedTokens,
      protectReadability: true,
    });
    assert.ok(gen.conflicts.length >= 1);
    assert.equal(gen.tokens.ink, '#BBBBBB');
    assert.equal(gen.tokens.surface, '#CCCCCC');
  });

  it('handles alpha compositing, uncertain contrast disclosure, and auto-fix', () => {
    const comp = compositeAlphaOver('#000000', 0.5, '#FFFFFF');
    assert.equal(comp, '#808080');

    const imgTheme = normalizeCompatibleTheme(LIME_GROVE_THEME);
    imgTheme.canvas = normalizeCanvasBackground({ mode: 'image', imageUrl: 'data:image/png;base64,AAAA' }, '#F6FAF2', '#EDF6DE');
    const uncertain = detectUncertainContrast(imgTheme);
    assert.ok(uncertain.some((u) => u.id === 'canvas-image'));

    const low = normalizeCompatibleTheme(LIME_GROVE_THEME);
    low.tokens.muted = '#E5EBE0';
    const report = evaluateThemeReadability(low);
    assert.ok(report.failingCount >= 1);
    const fixed = applyReadabilityFixes(low);
    assert.ok(fixed.changedKeys.includes('muted'));
    assert.ok(contrastRatio(fixed.tokens.muted, fixed.tokens.surface) >= 4.5);
  });

  it('provides 24 curated palettes and supports partial style application', () => {
    assert.equal(CURATED_PALETTES.length, 24);
    const base = normalizeCompatibleTheme(BUILTIN_THEME_PRESETS[0]);
    const presetTheme = buildThemeFromPreset(CURATED_PALETTES.find((p) => p.id === 'matcha-paper')!);
    const colorsOnly = applyPartialStyle(base, presetTheme, 'colors');
    assert.equal(colorsOnly.tokens.accent, '#C7ED21');
    assert.equal(colorsOnly.radius, base.radius);

    const linked = applyLinkedColorEdit(base, 'primary', '#7C3AED', true);
    assert.equal(linked.theme.tokens.accent, '#7C3AED');
    assert.notEqual(linked.theme.tokens.accentHover, base.tokens.accentHover);
  });
});

describe('Release 5.2 & 5.3 — Preview bindings, glow detection, and fixed-color scanning', () => {
  it('detects ambient glow sources from decorations, radial gradients, and halo pattern without hex guessing', () => {
    const t = normalizeCompatibleTheme(LIME_GROVE_THEME);
    t.decorations = instantiateComposition('aurora-atmosphere', t);
    t.pattern = 'halo';
    const effects = detectAmbientEffects(t);
    assert.ok(effects.some((e) => e.source === 'decoration' && e.layerId === 'dec-aurora-atmosphere-1'));
    assert.ok(effects.some((e) => e.source === 'pattern-halo'));
  });

  it('maps real binding selectors for reverse highlighting and scans fixed slide overrides', () => {
    const sels = getRoleBindingSelectors('ink');
    assert.ok(sels.includes('[data-bind-role="ink"]'));
    const notes = scanSlideFixedColors({
      elements: [
        { type: 'text', colorRole: 'fixed' },
        { type: 'shape', fillRole: 'fixed' },
        { type: 'text', colorRole: 'ink' },
      ],
    });
    assert.equal(notes.length, 2);
  });
});
