const key = 'kds_component_extensions_v1';

// Retain the original bytes until a validated edit commits. Refuse a stale
// writer if another tab changed the library since this editor loaded it.
export function openBlockStorage(storage: () => Pick<Storage, 'getItem' | 'setItem'> = () => localStorage) {
  let snapshot: string | null;
  let items: unknown[] = [];
  let locked = false;
  try {
    snapshot = storage().getItem(key);
    const parsed = JSON.parse(snapshot ?? '[]');
    if (!Array.isArray(parsed)) throw new Error();
    items = parsed;
  } catch {
    locked = true;
  }
  return {
    items,
    get locked() { return locked; },
    protect() { locked = true; },
    commit(next: unknown[]) {
      if (locked) throw new Error('Unreadable My Blocks records. The original library was preserved.');
      if (next.length > 100) throw new Error('My Blocks supports up to 100 records. Export a backup first.');
      const encoded = JSON.stringify(next);
      try {
        const store = storage();
        if (store.getItem(key) !== snapshot) {
          locked = true;
          throw new Error();
        }
        store.setItem(key, encoded);
        snapshot = encoded;
      } catch {
        throw new Error(locked ? 'My Blocks changed in another tab. Reload before editing.'
          : 'My Blocks could not be saved. Check browser storage and retry.');
      }
    },
  };
}
