import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadOnce } from './features.ts';
import { createJsonBackup, deckLimitError, IMPORT_LIMITS } from './deckLimits.js';
import { EditorHistory } from './history.ts';
import { openBlockStorage } from './blockStorage.ts';
import { createRegistry } from './createRegistry.js';

test('concurrent feature requests share initialization and retry a failed load', async () => {
  let calls = 0;
  const load = loadOnce(async () => {
    if (++calls === 1) throw new Error('offline');
    return {};
  });
  const first = load();
  assert.equal(first, load());
  await assert.rejects(first, /offline/);
  assert.equal(await load(), await load());
  assert.equal(calls, 2);
});

test('history isolates snapshots, survives failed restores and clears redo after branching', () => {
  const h = new EditorHistory<{slides:string[]}, string>(2);
  const deck = {slides:['before']};
  h.record('edit', deck, 'template');
  deck.slides[0] = 'after';
  assert.throws(() => h.move('undo', deck, () => { throw new Error('quota'); }), /quota/);
  assert.equal(h.canRedo,false);
  const previous = h.move('undo', deck, change => assert.equal(change, 'template'));
  assert.deepEqual(previous?.state.slides,['before']);
  h.record('branch', deck);
  assert.equal(h.canRedo,false);
  h.clear();
  assert.equal(h.canUndo,false);
});

test('component registration is isolated per mount and rejects duplicate types', () => {
  const create = () => createRegistry({deepClone: structuredClone, readComponentField: () => null, writeComponentField: () => {}});
  const registry = create();
  const block = {type:'demo-block', render() {}, defaultData:{answers:[]}};
  registry.registerComponent(block);
  assert.throws(() => registry.registerComponent(block), /already registered/);
  assert.equal(create().getComponentDefinition(block.type), null);
});

test('My Blocks refuses malformed, concurrent, oversized and failed writes without replacing data', () => {
  let raw = 'bad';
  let full = false;
  const storage = () => ({
    getItem: () => raw,
    setItem: (_key:string, next:string) => {
      if (full) throw new Error('quota');
      raw = next;
    },
  });
  const broken = openBlockStorage(storage);
  assert.throws(() => broken.commit([]), /preserved/);
  assert.equal(raw, 'bad');
  raw = '[{"name":"original"}]';
  const library = openBlockStorage(storage);
  full = true;
  assert.throws(() => library.commit([]), /storage/);
  assert.equal(raw,'[{"name":"original"}]');
  full = false;
  assert.throws(() => library.commit(Array(101)), /100/);
  library.commit([{name:'recovered'}]);
  assert.equal(JSON.parse(raw)[0].name,'recovered');
  raw = '[{"name":"other tab"}]';
  assert.throws(() => library.commit([]), /another tab/);
  assert.equal(JSON.parse(raw)[0].name,'other tab');
});


test('portable limits reject oversized batches instead of dropping elements or actions', () => {
  const deck = { slides: [{ elements: Array(2000).fill({ actions: Array(20).fill({ type: 'next' }) }) }] };
  assert.equal(deckLimitError(deck), '');
  deck.slides[0].elements.push({});
  assert.match(deckLimitError(deck), /elements/);
  deck.slides[0].elements = [{ actions: Array(21).fill({ type: 'next' }) }];
  assert.match(deckLimitError(deck), /actions/);
});

test('JSON backup checks encoded bytes including non-ASCII data', () => {
  const model = { slides: [], title: '' };
  const overhead = createJsonBackup(model).blob!.size;
  model.title = 'x'.repeat(IMPORT_LIMITS.bytes - overhead);
  assert.equal(createJsonBackup(model).blob!.size, IMPORT_LIMITS.bytes);
  model.title += 'é';
  assert.match(createJsonBackup(model).error!, /40 MiB/);
});
