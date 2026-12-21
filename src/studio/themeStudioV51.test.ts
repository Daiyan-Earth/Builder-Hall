import assert from 'node:assert/strict';
import test from 'node:test';
import {
  RESERVED_BUILTIN_THEME_IDS,
  generateUniqueThemeId,
  normalizeSavedThemeEntries,
  upsertSavedThemeById,
  type PartialThemeInput,
} from './theme.ts';
import {
  createBlankTheme,
  createDecorationLayer,
  duplicateThemeDraft,
  renderDecorationsSvg,
} from './themeStudio.ts';
import {
  getRoleBindingSelectors,
  hitTestDecorationsAtPoint,
  type HitTestableDecoration,
} from './theme-studio/preview/previewBindings.ts';

test('generateUniqueThemeId never collides with existing or reserved built-in IDs', () => {
  const existing = ['custom-a', 'custom-a-2'];
  const idFromExisting = generateUniqueThemeId(existing, 'custom-a');
  assert.equal(idFromExisting, 'custom-a-3');

  const firstReserved = [...RESERVED_BUILTIN_THEME_IDS][0];
  assert.ok(firstReserved, 'expected at least one reserved built-in theme ID');
  const idFromReserved = generateUniqueThemeId([], firstReserved);
  assert.notEqual(idFromReserved, firstReserved);
  assert.ok(!RESERVED_BUILTIN_THEME_IDS.has(idFromReserved));

  const generated = new Set<string>();
  for (let i = 0; i < 40; i += 1) {
    const next = generateUniqueThemeId(generated);
    assert.ok(!generated.has(next), `duplicate id generated: ${next}`);
    assert.ok(!RESERVED_BUILTIN_THEME_IDS.has(next));
    generated.add(next);
  }
});

test('upsertSavedThemeById preserves Theme A when Theme B is renamed to A', () => {
  const initialA: PartialThemeInput = { id: 'theme-a', name: 'Ocean Blue', orange: '#0EA5E9' };
  const initialB: PartialThemeInput = { id: 'theme-b', name: 'Sunset Orange', orange: '#FF5500' };

  const afterA = upsertSavedThemeById([], initialA);
  const afterB = upsertSavedThemeById(afterA.list, initialB);
  assert.equal(afterB.list.length, 2);

  // Rename Theme B to match Theme A's exact name (case-insensitive collision)
  const renamedB = upsertSavedThemeById(afterB.list, {
    ...afterB.saved,
    name: 'ocean blue',
    orange: '#10B981',
  });
  assert.equal(renamedB.updatedExisting, true);
  assert.equal(renamedB.duplicateNameCount, 1);
  assert.equal(renamedB.list.length, 2);

  const preservedA = renamedB.list.find((item) => item.id === 'theme-a');
  const updatedB = renamedB.list.find((item) => item.id === 'theme-b');
  assert.ok(preservedA, 'Theme A must still exist');
  assert.ok(updatedB, 'Theme B must still exist');
  assert.equal(preservedA.name, 'Ocean Blue');
  assert.equal(preservedA.orange, '#0EA5E9');
  assert.equal(updatedB.name, 'ocean blue');
  assert.equal(updatedB.orange, '#10B981');

  const ids = renamedB.list.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('upsertSavedThemeById never overwrites a built-in preset ID and inserts a unique copy', () => {
  const reserved = [...RESERVED_BUILTIN_THEME_IDS][0];
  const result = upsertSavedThemeById([], { id: reserved, name: 'My Custom', orange: '#7C3AED' });
  assert.equal(result.updatedExisting, false);
  assert.notEqual(result.saved.id, reserved);
  assert.ok(!RESERVED_BUILTIN_THEME_IDS.has(String(result.saved.id)));
});

test('normalizeSavedThemeEntries repairs duplicate and missing IDs without dropping themes', () => {
  const reserved = [...RESERVED_BUILTIN_THEME_IDS][0];
  const repaired = normalizeSavedThemeEntries([
    { id: 'dup', name: 'One', orange: '#111111' },
    { id: 'dup', name: 'Two', orange: '#222222' },
    { id: reserved, name: 'Reserved Copy', orange: '#333333' },
    { name: 'No ID', orange: '#444444' },
  ]);
  assert.equal(repaired.length, 4);
  const ids = repaired.map((item) => String(item.id || ''));
  assert.equal(new Set(ids).size, 4);
  assert.ok(ids.every((id) => id.length > 0 && !RESERVED_BUILTIN_THEME_IDS.has(id)));
  assert.deepEqual(repaired.map((item) => item.name), ['One', 'Two', 'Reserved Copy', 'No ID']);
});

test('createBlankTheme and duplicateThemeDraft respect existing IDs', () => {
  const first = createBlankTheme('Starter');
  const second = createBlankTheme('Starter', [String(first.id)]);
  assert.notEqual(first.id, second.id);

  const dup1 = duplicateThemeDraft(first, [String(first.id), String(second.id)]);
  const dup2 = duplicateThemeDraft(first, [String(first.id), String(second.id), String(dup1.id)]);
  const all = [first.id, second.id, dup1.id, dup2.id];
  assert.equal(new Set(all).size, 4);
  assert.equal(dup1.name, 'Starter Copy');
});

test('getRoleBindingSelectors includes both camelCase, kebab-case, and data-decor-role selectors', () => {
  const softSelectors = getRoleBindingSelectors('surfaceSoft');
  assert.ok(softSelectors.includes('[data-bind-role="surfaceSoft"]'));
  assert.ok(softSelectors.includes('[data-bind-role="surface-soft"]'));

  const accentSelectors = getRoleBindingSelectors('accent');
  assert.ok(accentSelectors.includes('[data-bind-role="accent"]'));
  assert.ok(accentSelectors.includes('[data-bind-role="accent-hover"]'));
  assert.ok(accentSelectors.includes('[data-decor-role="accent"]'));

  const borderSelectors = getRoleBindingSelectors('border');
  assert.ok(borderSelectors.includes('[data-bind-role="border"]'));
  assert.ok(borderSelectors.includes('[data-bind-role="border-strong"]'));
  assert.ok(borderSelectors.includes('[data-decor-role="border-strong"]'));
});

test('hitTestDecorationsAtPoint handles ordering, visibility, rotation, and border frames', () => {
  const layers: HitTestableDecoration[] = [
    { id: 'back-rect', label: 'Back Rect', shape: 'rect', x: 50, y: 50, w: 40, h: 40, visible: true },
    { id: 'hidden-rect', label: 'Hidden', shape: 'rect', x: 50, y: 50, w: 40, h: 40, visible: false },
    { id: 'top-ellipse', label: 'Top Glow', shape: 'glow-orb', x: 50, y: 50, w: 20, h: 20, visible: true },
    { id: 'rotated-bar', label: 'Rotated Bar', shape: 'rect', x: 20, y: 50, w: 20, h: 6, rotation: 90, visible: true },
    { id: 'frame', label: 'Frame', shape: 'border-frame', x: 80, y: 20, w: 30, h: 30, visible: true },
  ];

  // Overlapping center: top-most visible first, hidden skipped
  const centerHits = hitTestDecorationsAtPoint(layers, 50, 50).map((l) => l.id);
  assert.deepEqual(centerHits, ['top-ellipse', 'back-rect']);

  // Non-overlapping corner of back-rect hits only back-rect
  const cornerHits = hitTestDecorationsAtPoint(layers, 35, 35).map((l) => l.id);
  assert.deepEqual(cornerHits, ['back-rect']);

  // Rotated 90° bar (originally wide 20% = 256px, tall 6% = 43.2px):
  // rotated, it spans tall in Y (~±128px = ±17.8% of 720px) and narrow in X (~±21.6px = ±1.7% of 1280px).
  assert.deepEqual(hitTestDecorationsAtPoint(layers, 20, 64).map((l) => l.id), ['rotated-bar']);
  assert.deepEqual(hitTestDecorationsAtPoint(layers, 28, 50).map((l) => l.id), []);

  // Border frame matches edge but not hollow center
  assert.deepEqual(hitTestDecorationsAtPoint(layers, 80, 20).map((l) => l.id), []);
  assert.deepEqual(hitTestDecorationsAtPoint(layers, 66, 20).map((l) => l.id), ['frame']);
});

test('renderDecorationsSvg emits data-decor-role for theme-linked layers and omits it for fixed', () => {
  const linked = createDecorationLayer('glow-orb', undefined, {
    id: 'd-linked',
    colorRole: 'accent',
    color: '#0EA5E9',
    visible: true,
  });
  const fixed = createDecorationLayer('glow-orb', undefined, {
    id: 'd-fixed',
    colorRole: 'fixed',
    color: '#FF0088',
    visible: true,
  });
  const svg = renderDecorationsSvg([linked, fixed], {
    orange: '#0EA5E9',
    black: '#111111',
    cream: '#FFFFFF',
  });
  assert.match(svg, /data-decor-id="d-linked"[^>]*data-decor-role="accent"/);
  const fixedMatch = svg.match(/<g[^>]*data-decor-id="d-fixed"[^>]*>/);
  assert.ok(fixedMatch, 'expected fixed layer group in SVG');
  assert.ok(!fixedMatch[0].includes('data-decor-role='), 'fixed layer should not emit data-decor-role');
});
