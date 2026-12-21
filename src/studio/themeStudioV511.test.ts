import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  deleteSavedThemeEntry,
  normalizeSavedThemeEntries,
  type PartialThemeInput,
} from './theme.ts';

test('Bug 1: normalizeSavedThemeEntries deterministically repairs exact duplicate legacy IDs', () => {
  const legacy: PartialThemeInput[] = [
    { name: 'Theme A', id: 'custom-legacy' },
    { name: 'Theme B', id: 'custom-legacy' },
    { name: 'Theme C', id: 'custom-legacy' },
  ];
  const first = normalizeSavedThemeEntries(legacy);
  const second = normalizeSavedThemeEntries(legacy);
  assert.deepEqual(first, second, 'legacy repair must be deterministic across reloads');
  assert.equal(first.length, 3);
  const ids = first.map((t) => String(t.id));
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(first.map((t) => t.name), ['Theme A', 'Theme B', 'Theme C']);
});

test('Bug 1: normalizeSavedThemeEntries deterministically repairs missing IDs without dropping records', () => {
  const missing: PartialThemeInput[] = [
    { name: 'No ID One' },
    { name: 'No ID One' },
    { name: '' },
  ];
  const repaired = normalizeSavedThemeEntries(missing);
  const repairedAgain = normalizeSavedThemeEntries(missing);
  assert.deepEqual(repaired, repairedAgain);
  const ids = repaired.map((t) => String(t.id || ''));
  assert.equal(new Set(ids).size, 3);
  assert.ok(ids.every((id) => id.length > 0));
});

test('Bug 1: repaired duplicate legacy IDs delete strictly Theme B, while raw ambiguous IDs are rejected', () => {
  const raw: PartialThemeInput[] = [
    { name: 'Theme A', id: 'custom-legacy' },
    { name: 'Theme B', id: 'custom-legacy' },
  ];
  // Raw un-normalized ambiguous IDs MUST be rejected without falling back to name or index
  const ambiguous = deleteSavedThemeEntry(raw, { id: 'custom-legacy', name: 'Theme B', index: 1 });
  assert.equal(ambiguous.removed, null);
  assert.equal(ambiguous.reason, 'ambiguous-id');
  assert.equal(ambiguous.list.length, 2);

  // After deterministic two-pass ID repair, deleting Theme B by its repaired unique ID removes strictly Theme B
  const repaired = normalizeSavedThemeEntries(raw);
  const res = deleteSavedThemeEntry(repaired, { id: repaired[1]?.id });
  assert.equal(res.list.length, 1);
  assert.equal(res.removed?.name, 'Theme B');
  assert.equal(res.list[0]?.name, 'Theme A');
});

test('Bug 1: deleteSavedThemeEntry deletes strictly by unique ID and leaves list unchanged if unmatched', () => {
  const list: PartialThemeInput[] = [
    { name: 'Theme A', id: 'id-a' },
    { name: 'Theme B', id: 'id-b' },
  ];
  // Even with a stale index pointing at Theme A, unique ID match removes strictly Theme B
  const res = deleteSavedThemeEntry(list, { id: 'id-b', name: 'Theme B', index: 0 });
  assert.equal(res.list.length, 1);
  assert.equal(res.list[0]?.id, 'id-a');

  const noMatch = deleteSavedThemeEntry(list, { id: 'does-not-exist', name: 'Ghost' });
  assert.equal(noMatch.list.length, 2);
  assert.equal(noMatch.removed, null);
});

test('Bug 2: standalone export template script exposes every themeHelpers member from engine.ts', () => {
  const root = process.cwd();
  const engineSrc = fs.readFileSync(path.join(root, 'src/studio/engine.ts'), 'utf8');
  const syncSrc = fs.readFileSync(path.join(root, 'scripts/sync-export-template.mjs'), 'utf8');

  const extractKeys = (src: string, key: string): string[] => {
    const match = src.match(new RegExp(`${key}:\\s*\\{([\\s\\S]*?)\\},`));
    assert.ok(match, `missing ${key} block`);
    return match[1]
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
  };

  const engineKeys = extractKeys(engineSrc, 'themeHelpers');
  const syncKeys = extractKeys(syncSrc, 'themeHelpers');
  assert.ok(engineKeys.length > 0);

  const missingInSync = engineKeys.filter((k) => !syncKeys.includes(k));
  assert.deepEqual(
    missingInSync,
    [],
    `scripts/sync-export-template.mjs is missing themeHelpers: ${missingInSync.join(', ')}`,
  );
});
