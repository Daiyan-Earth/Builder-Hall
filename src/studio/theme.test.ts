import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWED_PATTERNS,
  BUILTIN_THEME_PRESETS,
  LIME_GROVE_THEME,
  SEMANTIC_TOKEN_KEYS,
  SWISS_BRUTALIST_THEME,
  contrastRatio,
  deriveSemanticTokens,
  inferSemanticRoleFromTheme,
  isValidHex,
  mapElementColorWithRole,
  pickAccessibleForeground,
  resolveSemanticColorHex,
  resolveThemeConfig,
  serializeCustomThemeEntry,
  themeToCssVars,
  computeSemanticVizPalette,
} from './theme.ts';
import { THEME_ROLE_CSS, resolveThemeRoleHex } from './visualBuilder.ts';
import { validateDeclarativeVisualModel } from './declarativeComponents.ts';

test('Lime Grove exposes the exact brand palette and accessible WCAG contrast', () => {
  assert.equal(LIME_GROVE_THEME.id, 'lime-grove');
  assert.equal(LIME_GROVE_THEME.name, 'Lime Grove');
  assert.equal(LIME_GROVE_THEME.tokens.accent, '#C7ED21');
  assert.equal(LIME_GROVE_THEME.tokens.ink, '#1E5B31');
  assert.equal(LIME_GROVE_THEME.tokens.muted, '#316E52');
  assert.equal(LIME_GROVE_THEME.tokens.surface, '#F6FAF2');
  assert.equal(LIME_GROVE_THEME.tokens.background, '#EDF6DE');
  assert.equal(LIME_GROVE_THEME.tokens.border, '#D4E2D2');

  // Forest Green on Electric Lime (~6.00:1) cleanly exceeds WCAG AA (4.5:1)
  assert.ok(contrastRatio('#1E5B31', '#C7ED21') >= 5.99);
  // Primary ink on main surface & backdrop
  assert.ok(contrastRatio('#1E5B31', '#F6FAF2') >= 7.0);
  assert.ok(contrastRatio('#1E5B31', '#EDF6DE') >= 6.5);
  // Muted ink (Deep Sage) on Soft Ivory
  assert.ok(contrastRatio('#316E52', '#F6FAF2') >= 5.0);
  // Semantic status tokens meet AA on Soft Ivory
  assert.ok(contrastRatio(LIME_GROVE_THEME.tokens.success, '#F6FAF2') >= 4.5);
  assert.ok(contrastRatio(LIME_GROVE_THEME.tokens.warning, '#F6FAF2') >= 4.5);
  assert.ok(contrastRatio(LIME_GROVE_THEME.tokens.danger, '#F6FAF2') >= 4.5);

  // Foreground selector chooses Forest Green over Electric Lime
  assert.equal(pickAccessibleForeground('#C7ED21', ['#1E5B31', '#F6FAF2']), '#1E5B31');
});

test('Lime Grove data visualization palette stays readable against Soft Ivory', () => {
  const palette = computeSemanticVizPalette(LIME_GROVE_THEME);
  assert.equal(palette.length, 6);
  for (const hex of palette) {
    assert.ok(isValidHex(hex));
    assert.ok(contrastRatio(hex, LIME_GROVE_THEME.tokens.surface) >= 3.2, `Expected >=3.2 contrast for ${hex}`);
  }
});

test('BUILTIN_THEME_PRESETS preserves all 5 original themes and adds Lime Grove', () => {
  const names = BUILTIN_THEME_PRESETS.map(t => t.name);
  assert.ok(names.includes('Swiss Brutalist'));
  assert.ok(names.includes('Lime Grove'));
  assert.ok(names.includes('Academic Clean'));
  assert.ok(names.includes('Editorial Warm'));
  assert.ok(names.includes('Midnight Pitch'));
  assert.ok(names.includes('Sage Studio'));
  assert.equal(BUILTIN_THEME_PRESETS.length, 6);
});

test('Legacy 4-color themes normalize cleanly into all 16 semantic tokens', () => {
  const legacy = resolveThemeConfig({
    cream: '#FAF6EF',
    black: '#292524',
    orange: '#B45309',
    border: '#E7DFD3',
    radius: 8,
    shadow: 2,
    pattern: 'solid',
  });
  assert.equal(legacy.cream, '#FAF6EF');
  assert.equal(legacy.black, '#292524');
  assert.equal(legacy.orange, '#B45309');
  assert.equal(legacy.border, '#E7DFD3');
  assert.equal(legacy.pattern, 'solid');
  for (const key of SEMANTIC_TOKEN_KEYS) {
    assert.ok(isValidHex(legacy.tokens[key]), `Missing valid hex for token ${key}`);
  }
  assert.ok(ALLOWED_PATTERNS.includes(legacy.pattern));
});

test('themeToCssVars emits legacy and semantic CSS variables with vibrant Lime Grove buttons', () => {
  const vars = themeToCssVars(LIME_GROVE_THEME);
  assert.equal(vars['--bg-cream'], '#F6FAF2');
  assert.equal(vars['--ink-black'], '#1E5B31');
  assert.equal(vars['--accent-orange'], '#C7ED21');
  assert.equal(vars['--surface-border'], '#D4E2D2');
  assert.equal(vars['--accent-fill-bg'], '#C7ED21');
  assert.equal(vars['--accent-fill-fg'], '#1E5B31');
  assert.equal(vars['--present-button-bg'], '#C7ED21');
  assert.equal(vars['--present-button-fg'], '#1E5B31');
  assert.equal(vars['--theme-is-dark'], '0');
  assert.equal(vars['--theme-bg'], '#EDF6DE');
  assert.equal(vars['--theme-surface-elevated'], '#FBFDF8');
  assert.equal(vars['--theme-border-strong'], '#8EAF8F');
  assert.equal(vars['--theme-focus-ring'], '#1E5B31');
  for (let i = 1; i <= 6; i++) {
    assert.ok(isValidHex(vars[`--viz-series-${i}`]));
  }

  // Dark theme properly sets --theme-is-dark = '1'
  const darkVars = themeToCssVars({
    cream: '#0F172A',
    black: '#F8FAFC',
    orange: '#38BDF8',
    border: '#1E293B',
  });
  assert.equal(darkVars['--theme-is-dark'], '1');
});

test('deriveSemanticTokens enforces readable muted and onAccent tokens for arbitrary themes', () => {
  const tokens = deriveSemanticTokens('#FFFFFF', '#1E293B', '#2563EB', '#E2E8F0');
  assert.ok(contrastRatio(tokens.muted, tokens.surface) >= 4.5);
  assert.ok(contrastRatio(tokens.onAccent, tokens.accent) >= 4.5);
  assert.ok(contrastRatio(tokens.focusRing, tokens.surface) >= 3.0);

  // Unreadable manual onAccent override gets corrected by resolveThemeConfig
  const fixed = resolveThemeConfig({
    cream: '#FFFFFF',
    black: '#111111',
    orange: '#111111',
    border: '#DDDDDD',
    tokens: { onAccent: '#121212' },
  });
  assert.ok(contrastRatio(fixed.tokens.onAccent, fixed.tokens.accent) >= 4.5);
});

test('mapElementColorWithRole preserves manual fixed overrides even on matching hexes', () => {
  // User manually painted an element #FF5500 (same hex as Swiss Brutalist accent) -> MUST stay #FF5500!
  const preserved = mapElementColorWithRole('#FF5500', 'fixed', SWISS_BRUTALIST_THEME, LIME_GROVE_THEME);
  assert.equal(preserved, '#FF5500');

  // Role-linked elements follow the new theme
  assert.equal(
    mapElementColorWithRole('#FF5500', 'accent', SWISS_BRUTALIST_THEME, LIME_GROVE_THEME),
    '#C7ED21',
  );
  assert.equal(
    mapElementColorWithRole('#121212', 'ink', SWISS_BRUTALIST_THEME, LIME_GROVE_THEME),
    '#1E5B31',
  );
  assert.equal(
    mapElementColorWithRole('#FBF7F0', 'surface-elevated', SWISS_BRUTALIST_THEME, LIME_GROVE_THEME),
    '#FBFDF8',
  );

  // Legacy untagged elements matching old core palette still migrate smoothly
  assert.equal(
    mapElementColorWithRole('#FF5500', undefined, SWISS_BRUTALIST_THEME, LIME_GROVE_THEME),
    '#C7ED21',
  );
  // Legacy untagged custom user color stays intact
  assert.equal(
    mapElementColorWithRole('#8A2BE2', undefined, SWISS_BRUTALIST_THEME, LIME_GROVE_THEME),
    '#8A2BE2',
  );

  // Role inference identifies exact theme tokens and ignores unrelated colors
  assert.equal(inferSemanticRoleFromTheme('#C7ED21', LIME_GROVE_THEME), 'accent');
  assert.equal(inferSemanticRoleFromTheme('#EDF6DE', LIME_GROVE_THEME), 'surface-soft');
  assert.equal(inferSemanticRoleFromTheme('#316E52', LIME_GROVE_THEME), 'muted');
  assert.equal(inferSemanticRoleFromTheme('#123456', LIME_GROVE_THEME), '');
});

test('serializeCustomThemeEntry persists semantic tokens and sanitizes invalid values', () => {
  const saved = serializeCustomThemeEntry('  Botanical Deck  ', {
    ...LIME_GROVE_THEME,
    radius: 999,
    shadow: -5,
    tokens: { ...LIME_GROVE_THEME.tokens, warning: 'not-a-color' as unknown as string },
  });
  assert.equal(saved.id, 'lime-grove');
  assert.equal(saved.name, 'Botanical Deck');
  assert.equal(saved.radius, 64);
  assert.equal(saved.shadow, 0);
  assert.ok(isValidHex(saved.tokens.warning));
  assert.equal(saved.tokens.accent, '#C7ED21');
  assert.equal(saved.vizPalette?.length, 6);
});

test('Visual Builder and declarative components support all extended semantic roles', () => {
  const extendedRoles = ['background', 'surface-elevated', 'border-strong', 'success', 'warning', 'danger'] as const;
  for (const role of extendedRoles) {
    assert.ok(THEME_ROLE_CSS[role], `Missing CSS mapping for ${role}`);
    assert.ok(
      isValidHex(resolveSemanticColorHex(role, LIME_GROVE_THEME)),
      `Missing hex for role ${role}`,
    );
    assert.ok(
      isValidHex(resolveThemeRoleHex(role, LIME_GROVE_THEME, '#000000')),
      `Visual Builder failed to resolve ${role}`,
    );
  }

  const check = validateDeclarativeVisualModel({
    type: 'lime-status-card',
    title: 'Status Card',
    width: 400,
    height: 180,
    variables: [],
    elements: [
      {
        id: 'card',
        type: 'card',
        x: 0,
        y: 0,
        w: 400,
        h: 180,
        bgRole: 'surface-elevated',
        borderRole: 'border-strong',
        colorRole: 'ink',
      },
      {
        id: 'badge',
        type: 'badge',
        x: 20,
        y: 20,
        w: 120,
        h: 32,
        text: 'Healthy',
        bgRole: 'success',
        colorRole: 'on-accent',
      },
    ],
  });
  assert.equal(check.ok, true);
});
