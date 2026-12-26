import type { Changes, DeckStorage } from './deckStorage';

type Model = { title: string; slides: unknown[] };
type Entry = { id: string; title: string; slideCount: number; updatedAt: number };
export type Backup = { lastBackupAt: number; editsSinceBackup: number };
export const noBackup = (): Backup => ({ lastBackupAt: 0, editsSinceBackup: 0 });
type RecordData<T> = { id: string; model: T; backup: Backup };

function metadata<T extends Model>({ id, model }: RecordData<T>, updatedAt: number): Entry {
  return { id, title: model.title.trim() || 'Untitled Deck', slideCount: model.slides.length, updatedAt };
}

// Keep the deck itself at the top level for pre-library readers. Never export
// local identity or backup status into a portable deck.
function encode<T>(record: RecordData<T>, savedAt: number) {
  return JSON.stringify({ ...record.model, savedAt, _studio: { ...record.backup, id: record.id } });
}

export class DeckLibrary<T extends Model> {
  entries: Entry[] = [];
  activeId = '';
  backend = 'Local';
  restoredStarter = false;
  private indexSnapshot: string | null = null;
  private clock = 0;
  private tail = Promise.resolve();

  constructor(
    private readonly storage: DeckStorage,
    private readonly key: string,
    private readonly normalize: (input: unknown) => T | null,
    private readonly newId: () => string,
  ) {}

  private get indexKey() { return this.key + ':library-index'; }
  private itemKey(id: string) { return this.key + ':deck:' + id; }
  private stamp() { return this.clock = Math.max(Date.now(), this.clock + 1); }

  // Fail the caller's promise, but keep later operations runnable after a failed write.
  private enqueue<R>(work: () => Promise<R>): Promise<R> {
    const result = this.tail.then(work);
    this.tail = result.then(() => {}, () => {});
    return result;
  }

  private decode(raw: string | null, id: string): RecordData<T> {
    if (!raw) throw new Error('Missing deck');
    const { _studio, savedAt, ...input } = JSON.parse(raw);
    if (_studio?.id && _studio.id !== id) throw new Error('Deck identity mismatch');
    const model = this.normalize(input);
    if (!model) throw new Error('Unreadable deck');
    const backup = {
      lastBackupAt: Number(_studio?.lastBackupAt) || 0,
      editsSinceBackup: Number(_studio?.editsSinceBackup) || 0,
    };
    return { id, model, backup };
  }

  private async readItem(id: string) {
    if (!this.entries.some(entry => entry.id === id)) throw new Error('Unknown deck');
    return this.decode(await this.storage.read(this.itemKey(id)), id);
  }

  async restore(initial: T, seed?: string): Promise<RecordData<T>> {
    this.restoredStarter = false;
    const rawIndex = await this.storage.read(this.indexKey);
    this.indexSnapshot = rawIndex;
    const index = rawIndex ? JSON.parse(rawIndex) : { decks: [] };
    if (!Array.isArray(index.decks)) throw new Error('Unreadable deck library');
    this.entries = index.decks.filter((entry: Entry) => typeof entry?.id === 'string');
    const raw = await this.storage.read(this.key);
    let current;
    try { current = raw && JSON.parse(raw); } catch { /* Recover from named item below. */ }
    this.clock = Math.max(Number(index.savedAt) || 0, Number(current?.savedAt) || 0);
    let id = index.activeId;
    // A first pagehide can complete synchronously before the first index write.
    if (!rawIndex && typeof current?._studio?.id === 'string' && current._studio.id) {
      this.activeId = current._studio.id;
      return this.decode(raw, this.activeId);
    }
    if (!id) {
      try { id = localStorage.getItem(this.key + ':active-deck-id'); } catch { /* Legacy pointer. */ }
    }
    const trustedPointer = this.entries.some(entry => entry.id === id);
    if (!trustedPointer) id = this.entries[0]?.id;
    if (id) {
      this.activeId = id;
      // Old versions kept only the active pointer in localStorage. Prefer the
      // named record when the global snapshot belongs to a different deck.
      const item = await this.storage.read(this.itemKey(id));
      let itemTime = -1;
      try { if (item) itemTime = Number(JSON.parse(item).savedAt) || 0; } catch { /* Try current. */ }
      if (current && (current._studio?.id === id || (trustedPointer && !current._studio && !index.activeId)) &&
          (Number(current.savedAt) || 0) >= itemTime) {
        try { return this.decode(raw, id); } catch { /* Try named copy. */ }
      }
      return this.decode(item, id);
    }
    this.activeId = this.newId();
    // Only the initial, empty library takes this path. Never infer first use from
    // the absence of a preference or from the deck name.
    this.restoredStarter = rawIndex === null && raw === null && !seed;
    return raw || seed ? this.decode(raw || seed || null, this.activeId)
      : { id: this.activeId, model: initial, backup: noBackup() };
  }

  // Publish in-memory changes only after the entire batch has succeeded.
  private async commit(changes: Changes, entries: Entry[], activeId: string) {
    // Snapshot time can predate an intervening switch. Stamp the index in
    // commit order so a stale mirror cannot win on reload.
    const savedAt = this.stamp();
    const nextIndex = JSON.stringify({ savedAt, activeId, decks: entries });
    changes.set(this.indexKey, nextIndex);
    this.backend = await this.storage.commit(changes, { key: this.indexKey, expected: this.indexSnapshot });
    this.indexSnapshot = nextIndex;
    this.entries = entries;
    this.activeId = activeId;
    try { localStorage.setItem(this.key + ':active-deck-id', activeId); } catch { /* Legacy only. */ }
  }

  private async write(entry: Entry, json: string, activate: boolean, removeId?: string) {
    const entries = this.entries.filter(row => row.id !== removeId);
    const position = entries.findIndex(row => row.id === entry.id);
    if (position === -1) entries.unshift(entry);
    else entries[position] = entry;
    const changes: Changes = new Map();
    if (removeId) changes.set(this.itemKey(removeId), null);
    changes.set(this.itemKey(entry.id), json);
    if (activate) changes.set(this.key, json);
    await this.commit(changes, entries, activate ? entry.id : this.activeId);
  }

  save(model: T, backup: Backup, flush = false) {
    const record = { id: this.activeId, model, backup };
    const now = this.stamp();
    const json = encode(record, now);
    const entry = metadata(record, now);
    if (flush) {
      try {
        // A stale pagehide must not shadow a newer active deck on restore.
        if (localStorage.getItem(this.indexKey) === this.indexSnapshot) localStorage.setItem(this.key, json);
      } catch { /* Still attempt IndexedDB. */ }
    }
    return this.enqueue(async () => {
      if (!this.entries.some(row => row.id === entry.id) && entry.id !== this.activeId) {
        throw new Error('Deck was deleted');
      }
      await this.write(entry, json, entry.id === this.activeId);
    });
  }

  private async activate(record: RecordData<T>, removeId?: string) {
    const now = this.stamp();
    await this.write(metadata(record, now), encode(record, now), true, removeId);
    return record;
  }

  open(id: string) {
    return this.enqueue(async () => this.activate(await this.readItem(id)));
  }

  create(model: T) {
    const record = { id: this.newId(), model, backup: noBackup() };
    return this.enqueue(() => this.activate(record));
  }

  duplicate(id: string) {
    return this.enqueue(async () => {
      const record = await this.readItem(id);
      record.id = this.newId();
      record.model.title += ' Copy';
      record.backup = noBackup();
      const now = this.stamp();
      await this.write(metadata(record, now), encode(record, now), false);
    });
  }

  rename(id: string, title: string) {
    return this.enqueue(async () => {
      const record = await this.readItem(id);
      record.model.title = title;
      record.backup.editsSinceBackup++;
      const now = this.stamp();
      await this.write(metadata(record, now), encode(record, now), id === this.activeId);
      return record;
    });
  }

  remove(id: string, blank: () => T) {
    return this.enqueue(async () => {
      const remaining = this.entries.filter(entry => entry.id !== id);
      if (remaining.length === this.entries.length) throw new Error('Unknown deck');
      if (id !== this.activeId) {
        await this.commit(new Map([[this.itemKey(id), null]]), remaining, this.activeId);
        return null;
      }
      // Validate the next deck before deleting anything. Only an empty library
      // gets a blank replacement, always under a fresh ID.
      const next = remaining.length ? await this.readItem(remaining[0].id)
        : { id: this.newId(), model: blank(), backup: noBackup() };
      return this.activate(next, id);
    });
  }
}
