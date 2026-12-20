// Each mutation includes the library index. A null value removes the key.
export type Changes = Map<string, string | null>;
export interface DeckStorage {
  read(key: string): Promise<string | null>;
  commit(changes: Changes): Promise<'IndexedDB' | 'Local'>;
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

function writeTransaction(db: IDBDatabase, changes: Changes): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || new Error('Deck write aborted'));
    try {
      const store = tx.objectStore(STORE);
      for (const [key, value] of changes) {
        if (value === null) store.delete(key);
        else store.put(value, key);
      }
    } catch (error) {
      tx.abort();
      reject(error);
    }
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
      if (!primary) return fallback;
      return fallback && fallback !== primary && timestamp(fallback) > timestamp(primary) ? fallback : primary;
    },
    async commit(changes) {
      try {
        await writeTransaction(await database(), changes);
      } catch {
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
    },
  };
}
