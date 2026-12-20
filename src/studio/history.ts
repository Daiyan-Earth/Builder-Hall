// Snapshots contain JSON objects, arrays and primitives. Copy containers while
// retaining immutable strings (especially large media) without JSON round trips.
export function snapshot<T>(value: T): T {
  if (Array.isArray(value)) return value.map(snapshot) as T;
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, snapshot(v)])) as T;
}

type Entry<T, C> = {label: string; state: T; componentChange?: C};
export class EditorHistory<T, C> {
  private past: Entry<T, C>[] = [];
  private future: Entry<T, C>[] = [];
  constructor(private readonly limit = 40) {}
  get canUndo() { return this.past.length !== 0; }
  get canRedo() { return this.future.length !== 0; }
  clear() { this.past = []; this.future = []; }
  discardLast() { this.past.pop(); }

  record(label: string, state: T, componentChange?: C) {
    this.past.push(snapshot({label, state, componentChange}));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  move(direction: 'undo' | 'redo', current: T, restore: (change: C) => void) {
    const [from, to] = direction === 'undo' ? [this.past, this.future] : [this.future, this.past];
    const entry = from.at(-1);
    if (!entry) return null;
    const reverse = { ...entry, state: snapshot(current) };
    // A failed template write must leave both history stacks and the live deck intact.
    if (entry.componentChange) restore(entry.componentChange);
    from.pop();
    to.push(reverse);
    return entry;
  }
}
