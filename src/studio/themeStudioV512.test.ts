import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyGuardedThemeMutation,
  deleteSavedThemeEntry,
  normalizeSavedThemeEntries,
  parseAndValidateCustomThemesRaw,
  validateCustomThemeRecord,
  type PartialThemeInput,
} from './theme.ts';

test('R5.1.2 Bug 1: mixed array with nameless recoverable record is rejected intact without filtering', () => {
  const raw = JSON.stringify([
    { name: 'A', id: 'dupe' },
    { name: 'B', id: 'dupe' },
    { id: 'recoverable', tokens: { accent: '#abcdef' } },
  ]);
  const res = parseAndValidateCustomThemesRaw(raw);
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'invalid-record');
  assert.equal(res.raw, raw);
  assert.equal(res.repairNeeded, false);
  assert.ok(res.error && res.error.includes('untouched'));

  // Write guard also blocks create, update, and delete on invalid payload
  assert.equal(applyGuardedThemeMutation(raw, { type: 'create', entry: { name: 'New' } }).ok, false);
  assert.equal(applyGuardedThemeMutation(raw, { type: 'delete', id: 'dupe', expectedRaw: raw }).ok, false);
  assert.equal(
    applyGuardedThemeMutation(raw, { type: 'update', id: 'dupe', entry: { name: 'A2', id: 'dupe' }, expectedRaw: raw }).ok,
    false,
  );
});

test('R5.1.2 Bug 1: malformed JSON, unexpected shapes, and invalid field types fail closed', () => {
  const badPayloads = [
    '{not json',
    '{}',
    '"hello"',
    '42',
    'true',
    '   ',
    JSON.stringify([null]),
    JSON.stringify([123]),
    JSON.stringify([{ name: '   ', id: 'blank-name' }]),
    JSON.stringify([{ name: 'Valid', id: 999 }]),
  ];
  for (const raw of badPayloads) {
    const res = parseAndValidateCustomThemesRaw(raw);
    assert.equal(res.ok, false, `expected failure for payload: ${raw}`);
    assert.equal(res.raw, raw);
  }
  assert.equal(validateCustomThemeRecord({ name: 'Good', id: 'good-1', tokens: { accent: '#123456' } }), true);
  assert.equal(validateCustomThemeRecord({ name: 'GoodNoId' }), true);
  assert.equal(validateCustomThemeRecord({ id: 'missing-name' }), false);
  assert.equal(validateCustomThemeRecord([]), false);
});

test('R5.1.2 Bug 1: two-pass legacy repair preserves every entry, field, and order without colliding with later IDs', () => {
  const legacy: Array<PartialThemeInput & Record<string, unknown>> = [
    { name: 'A', id: 'dupe', extra: 'keep-a' },
    { name: 'B', id: 'dupe', extra: 'keep-b' },
    { name: 'Later Owner', id: 'dupe-copy', extra: 'keep-owner' },
    { name: 'Reserved Builtin', id: 'lime-grove', extra: 'keep-reserved' },
  ];
  const raw = JSON.stringify(legacy);
  const first = parseAndValidateCustomThemesRaw(raw);
  assert.equal(first.ok, true);
  assert.equal(first.repairNeeded, true);
  assert.equal(first.list.length, 4);

  // Order and extra fields preserved verbatim
  assert.deepEqual(
    first.list.map((t) => [t.name, (t as any).extra]),
    [
      ['A', 'keep-a'],
      ['B', 'keep-b'],
      ['Later Owner', 'keep-owner'],
      ['Reserved Builtin', 'keep-reserved'],
    ],
  );
  // Later entry keeps its original 'dupe-copy' ID — earlier repair MUST NOT steal it
  assert.equal(first.list[0].id, 'dupe');
  assert.equal(first.list[2].id, 'dupe-copy');
  const ids = first.list.map((t) => String(t.id));
  assert.equal(new Set(ids).size, 4);
  assert.ok(!ids.includes('lime-grove'));

  // Re-reading committed repair is stable and needs no further repair
  const second = parseAndValidateCustomThemesRaw(JSON.stringify(first.list));
  assert.equal(second.ok, true);
  assert.equal(second.repairNeeded, false);
  assert.deepEqual(second.list, first.list);

  // Guard blocks mutations against uncommitted repair raw payload
  const blocked = applyGuardedThemeMutation(raw, { type: 'delete', id: 'dupe', expectedRaw: raw });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'uncommitted-repair');

  // normalizeSavedThemeEntries direct call matches
  assert.deepEqual(normalizeSavedThemeEntries(legacy), first.list);
});

test('R5.1.2 Bug 2: guarded mutations reject stale snapshots, replaced IDs, reordered lists, and deleted updates', () => {
  const initial = JSON.stringify([
    { name: 'A', id: 'id-a' },
    { name: 'B', id: 'id-b' },
  ]);
  const replacedB = JSON.stringify([
    { name: 'A', id: 'id-a' },
    { name: 'B', id: 'b-replacement' },
  ]);
  const reordered = JSON.stringify([
    { name: 'B', id: 'id-b' },
    { name: 'A', id: 'id-a' },
  ]);
  const deletedB = JSON.stringify([{ name: 'A', id: 'id-a' }]);

  // Stale delete after B was replaced with same name and position
  const staleDel = applyGuardedThemeMutation(replacedB, {
    type: 'delete',
    id: 'id-b',
    expectedRaw: initial,
  });
  assert.equal(staleDel.ok, false);
  assert.equal(staleDel.reason, 'stale-snapshot');
  assert.deepEqual(staleDel.list.map((t) => t.id), ['id-a', 'b-replacement']);

  // Stale delete after list reorder
  const staleReorderDel = applyGuardedThemeMutation(reordered, {
    type: 'delete',
    id: 'id-b',
    expectedRaw: initial,
  });
  assert.equal(staleReorderDel.ok, false);
  assert.equal(staleReorderDel.reason, 'stale-snapshot');
  assert.equal(staleReorderDel.list.length, 2);

  // Stale update after B was replaced or deleted
  const staleUpdateReplaced = applyGuardedThemeMutation(replacedB, {
    type: 'update',
    id: 'id-b',
    entry: { name: 'B Edited', id: 'id-b' },
    expectedRaw: initial,
  });
  assert.equal(staleUpdateReplaced.ok, false);
  assert.equal(staleUpdateReplaced.reason, 'stale-snapshot');
  assert.deepEqual(staleUpdateReplaced.list.map((t) => t.id), ['id-a', 'b-replacement']);

  // Even if expectedRaw matches deletedB, updating missing ID MUST NOT recreate it
  const updateDeleted = applyGuardedThemeMutation(deletedB, {
    type: 'update',
    id: 'id-b',
    entry: { name: 'B Resurrected', id: 'id-b' },
    expectedRaw: deletedB,
  });
  assert.equal(updateDeleted.ok, false);
  assert.equal(updateDeleted.reason, 'not-found');
  assert.equal(updateDeleted.list.length, 1);

  // Intentional creation appends with a fresh unique ID instead of overwriting
  const created = applyGuardedThemeMutation(replacedB, {
    type: 'create',
    entry: { name: 'B', id: 'b-replacement' },
    expectedRaw: initial,
  });
  assert.equal(created.ok, true);
  assert.equal(created.list.length, 3);
  assert.notEqual(created.saved?.id, 'b-replacement');
  assert.equal(created.duplicateNameCount, 1);

  // Ordinary delete with fresh snapshot removes strictly the intended record
  const freshDel = applyGuardedThemeMutation(initial, {
    type: 'delete',
    id: 'id-b',
    expectedRaw: initial,
  });
  assert.equal(freshDel.ok, true);
  assert.equal(freshDel.removed?.id, 'id-b');
  assert.deepEqual(freshDel.list.map((t) => t.id), ['id-a']);

  // deleteSavedThemeEntry rejects missing and ambiguous IDs without fallback
  assert.equal(deleteSavedThemeEntry([{ name: 'A', id: 'id-a' }], { id: '', name: 'A', index: 0 }).reason, 'missing-id');
  assert.equal(
    deleteSavedThemeEntry([{ name: 'A', id: 'dup' }, { name: 'B', id: 'dup' }], { id: 'dup', name: 'B', index: 1 }).reason,
    'ambiguous-id',
  );
});
