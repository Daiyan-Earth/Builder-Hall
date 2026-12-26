import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DeckLibrary, noBackup } from './deckLibrary.ts';
import { browserDeckStorage, type Changes, type DeckStorage } from './deckStorage.ts';

const model = (title: string) => ({ title, slides: [{ title }] });
const backedUp = { lastBackupAt: 123, editsSinceBackup: 0 };

class MemoryStorage implements DeckStorage {
  records = new Map<string, string>();
  blocked = false;
  pause?: Promise<void>;
  async read(key: string) { return this.records.get(key) ?? null; }
  async commit(changes: Changes) {
    await this.pause;
    if (this.blocked) throw new Error('Quota exceeded');
    for (const [key, value] of changes) {
      if (value === null) this.records.delete(key);
      else this.records.set(key, value);
    }
    return 'IndexedDB' as const;
  }
  get(key: string) { return JSON.parse(this.records.get(key)!); }
}

function library(storage: DeckStorage) {
  let id = 0;
  return new DeckLibrary(storage, 'studio', input => {
    const deck = input as ReturnType<typeof model>;
    return deck.slides?.length ? deck : null;
  }, () => String(++id));
}

async function fixture() {
  const storage = new MemoryStorage();
  const decks = library(storage);
  await decks.restore(model('A'));
  await decks.save(model('A'), backedUp);
  await decks.create(model('B'));
  return { decks, storage };
}

describe('saved deck library', () => {
  it('serializes delayed saves and a switch with immutable snapshots', async () => {
    const { decks, storage } = await fixture();
    let release!: () => void;
    storage.pause = new Promise<void>(resolve => { release = resolve; });
    const edit = model('first');
    const first = decks.save(edit, noBackup());
    edit.title = 'latest';
    const second = decks.save(edit, noBackup());
    edit.title = 'outside the snapshot';
    const open = decks.open('1');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(decks.activeId, '2');
    assert.equal(storage.get('studio').title, 'B');
    release();
    await Promise.all([first, second, open]);
    assert.equal(storage.get('studio:deck:2').title, 'latest');
    assert.equal(storage.get('studio:deck:1').title, 'A');
    assert.equal(storage.get('studio').title, 'A');
    assert.equal(decks.activeId, '1');
  });

  it('leaves both decks untouched when the next deck cannot be read', async () => {
    for (const bad of [null, 'bad json', '{"slides":[]}']) {
      const { decks, storage } = await fixture();
      if (bad === null) storage.records.delete('studio:deck:1');
      else storage.records.set('studio:deck:1', bad);
      const before = new Map(storage.records);
      await assert.rejects(decks.remove('2', () => assert.fail('must not create fallback')));
      assert.deepEqual(storage.records, before);
      assert.equal(decks.activeId, '2');
      assert.equal(decks.entries.length, 2);
    }
  });

  it('activates an existing deck on delete and uses a fresh ID for the last replacement', async () => {
    const { decks, storage } = await fixture();
    assert.equal((await decks.remove('2', () => model('blank')))?.model.title, 'A');
    assert.equal(storage.records.has('studio:deck:2'), false);
    const blank = await decks.remove('1', () => model('blank'));
    assert.equal(blank?.id, '3');
    assert.deepEqual(blank?.backup, noBackup());
    assert.equal(storage.get('studio:library-index').activeId, '3');
  });

  it('does not publish unsuccessful saves, renames, copies, creations, switches or deletions', async () => {
    const { decks, storage } = await fixture();
    const before = structuredClone(decks.entries);
    const records = new Map(storage.records);
    storage.blocked = true;
    await assert.rejects(decks.save(model('lost'), noBackup()), /Quota/);
    await assert.rejects(decks.rename('1', 'lost'), /Quota/);
    await assert.rejects(decks.duplicate('2'), /Quota/);
    await assert.rejects(decks.create(model('lost')), /Quota/);
    await assert.rejects(decks.open('1'), /Quota/);
    await assert.rejects(decks.remove('2', () => model('blank')), /Quota/);
    assert.equal(decks.activeId, '2');
    assert.deepEqual(decks.entries, before);
    assert.deepEqual(storage.records, records);
    storage.blocked = false;
    await decks.save(model('recovered'), noBackup());
    assert.equal(storage.get('studio').title, 'recovered');
  });

  it('keeps backup and dirty status through rename, copy, switch and reload', async () => {
    const { decks, storage } = await fixture();
    assert.deepEqual((await decks.open('1')).backup, backedUp);
    await decks.duplicate('1');
    assert.deepEqual((await decks.open('3')).backup, noBackup());
    await decks.rename('1', 'revised');
    await decks.open('1');
    const restored = await library(storage).restore(model('starter'));
    assert.deepEqual(restored.backup, { ...backedUp, editsSinceBackup: 1 });
    assert.equal(restored.model.title, 'revised');
    assert.equal('_studio' in restored.model, false);
  });

  it('loads a legacy autosave without attributing another deck’s backup to it', async () => {
    const storage = new MemoryStorage();
    storage.records.set('studio', JSON.stringify(model('legacy')));
    const restored = await library(storage).restore(model('starter'));
    assert.deepEqual(restored.model, model('legacy'));
    assert.deepEqual(restored.backup, noBackup());
  });

  it('refuses to pair a stale global copy with a different active ID', async () => {
    const { storage } = await fixture();
    storage.records.set('studio', JSON.stringify({ ...storage.get('studio:deck:1'), savedAt: Date.now() + 1000 }));
    const restored = await library(storage).restore(model('starter'));
    assert.equal(restored.id, '2');
    assert.equal(restored.model.title, 'B');
  });

  it('recovers a newer pagehide snapshot for the active deck, including its dirty status', async () => {
    const { storage } = await fixture();
    const saved = storage.get('studio');
    storage.records.set('studio', JSON.stringify({
      ...saved, title: 'pagehide', savedAt: saved.savedAt + 1,
      _studio: { ...saved._studio, editsSinceBackup: 2 },
    }));
    const restored = await library(storage).restore(model('starter'));
    assert.equal(restored.id, '2');
    assert.equal(restored.model.title, 'pagehide');
    assert.equal(restored.backup.editsSinceBackup, 2);
    storage.records.delete('studio:library-index');
    assert.equal((await library(storage).restore(model('starter'))).model.title, 'pagehide');
  });

  it('keeps a save queued during a switch bound to the outgoing ID', async () => {
    const { decks, storage } = await fixture();
    const open = decks.open('1');
    const save = decks.save(model('late B'), noBackup());
    await Promise.all([open, save]);
    assert.ok(storage.get('studio:library-index').savedAt > storage.get('studio').savedAt);
    assert.equal(storage.get('studio:deck:2').title, 'late B');
    assert.equal(storage.get('studio:deck:1').title, 'A');
    assert.equal(storage.get('studio').title, 'A');
    assert.equal((await library(storage).restore(model('fallback'))).model.title, 'A');
  });

  it('rolls back partial localStorage writes when IndexedDB is unavailable and quota runs out', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const records = new Map<string, string>();
    let full = false;
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
      getItem: (key: string) => records.get(key) ?? null,
      setItem(key: string, value: string) {
        if (full && key === 'studio:library-index') throw new Error('Quota exceeded');
        records.set(key, value);
      },
      removeItem: (key: string) => records.delete(key),
    } });
    try {
      const decks = library(browserDeckStorage());
      await decks.restore(model('A'));
      await decks.save(model('A'), noBackup());
      assert.equal(decks.backend, 'Local');
      const before = new Map(records);
      full = true;
      await assert.rejects(decks.create(model('B')), /Quota/);
      assert.deepEqual(records, before);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});

it('distinguishes a genuine first visit from seeded, legacy and restored presentations before autosave', async () => {
  const storage = new MemoryStorage();
  const lib = library(storage);
  await lib.restore(model('Example'));
  assert.equal(lib.restoredStarter,true);
  await lib.restore(model('Example'), JSON.stringify(model('Editable HTML')));
  assert.equal(lib.restoredStarter,false);
  storage.records.set('studio', JSON.stringify(model('Legacy')));
  await lib.restore(model('Example'));
  assert.equal(lib.restoredStarter,false);
  storage.records.set('studio:library-index','bad');
  await assert.rejects(lib.restore(model('Example')));
  assert.equal(lib.restoredStarter,false);
});
