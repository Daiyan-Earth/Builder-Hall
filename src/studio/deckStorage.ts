// Each mutation includes the library index. A null value removes the key.
export type Changes = Map<string, string | null>;
type Guard = { key: string; expected: string | null };
export class StaleLibraryError extends Error {
  constructor() { super('Deck library changed in another tab'); }
}
export interface DeckStorage {
  read(key: string): Promise<string | null>;
  commit(changes: Changes, guard?: Guard): Promise<'IndexedDB' | 'Local'>;
}

const STORE = 'decks';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('kinetic-deck-studio-db', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Deck database blocked by another tab'));
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  });
}

function localCopy(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function newest(primary: string | null, fallback: string | null) {
  if (!primary) return fallback;
  return fallback && fallback !== primary && timestamp(fallback) > timestamp(primary) ? fallback : primary;
}

function writeTransaction(db: IDBDatabase, changes: Changes, guard?: Guard): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Deck write aborted'));
    const store = tx.objectStore(STORE);
    function write() {
      try {
        for (const [key, value] of changes) {
          if (value === null) store.delete(key);
          else store.put(value, key);
        }
      } catch (error) {
        tx.abort();
        reject(error);
      }
    }
    if (!guard) return write();
    // Compare and publish under the same IndexedDB write lock.
    const request = store.get(guard.key);
    request.onsuccess = () => {
      if (newest(request.result ?? null, localCopy(guard.key)) !== guard.expected) {
        reject(new StaleLibraryError());
        tx.abort();
        return;
      }
      write();
    };
  });
}

function setLocal(key: string, value: string | null) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
}

// localStorage has no transactions. Restore successful writes in reverse order on failure.
export function commitLocal(changes: Changes) {
  const previous: Changes = new Map();
  try {
    for (const [key, value] of changes) {
      const old = localStorage.getItem(key);
      if (old === value) continue;
      setLocal(key, value);
      previous.set(key, old);
    }
  } catch (error) {
    for (const [key, old] of [...previous].reverse()) {
      try { setLocal(key, old); } catch { /* Best effort when storage becomes unavailable. */ }
    }
    throw error;
  }
}

function timestamp(raw: string): number {
  try { return Number(JSON.parse(raw)?.savedAt) || 0; } catch { return -1; }
}

export function browserDeckStorage(): DeckStorage {
  let connection: Promise<IDBDatabase> | undefined;
  function database() {
    return connection ??= openDatabase().then(db => {
      db.onversionchange = () => { db.close(); connection = undefined; };
      db.onclose = () => { connection = undefined; };
      return db;
    }, error => { connection = undefined; throw error; });
  }
  return {
    async read(key) {
      let primary: string | null = null;
      let fallback: string | null = null;
      let readOk = false;
      try {
        const db = await database();
        primary = await new Promise<string | null>((resolve, reject) => {
          const tx = db.transaction(STORE, 'readonly');
          const get = tx.objectStore(STORE).get(key);
          tx.oncomplete = () => resolve(get.result ?? null);
          tx.onabort = () => reject(tx.error);
        });
        readOk = true;
      } catch { /* Try the local copy. */ }
      try { fallback = localStorage.getItem(key); }
      catch (error) { if (!readOk) throw error; }
      return newest(primary, fallback);
    },
    async commit(changes, guard) {
      // Serialize the fallback and mirror too when the browser supports Web Locks.
      const persist = () => publish(changes, guard);
      return guard && globalThis.navigator?.locks
        ? navigator.locks.request(guard.key, persist)
        : persist();
    },
  };

  async function publish(changes: Changes, guard?: Guard): Promise<'IndexedDB' | 'Local'> {
    try {
      await writeTransaction(await database(), changes, guard);
    } catch (error) {
      if (error instanceof StaleLibraryError) throw error;
      if (guard && localStorage.getItem(guard.key) !== guard.expected) throw new StaleLibraryError();
      commitLocal(changes);
      return 'Local';
    }
    // The primary commit is durable. Mirror small records when possible.
    for (const [key, value] of changes) {
      try {
        if (value && value.length >= 1_200_000) continue;
        const old = localStorage.getItem(key);
        // A newer synchronous pagehide snapshot may already be present.
        if (old && value && timestamp(old) > timestamp(value)) continue;
        setLocal(key, value);
      } catch { /* Optional mirror. */ }
    }
    return 'IndexedDB';
  }
}
