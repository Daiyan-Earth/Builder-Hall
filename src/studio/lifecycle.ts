export interface Lifecycle {
  on<T extends EventTarget>(
    target: T | null | undefined,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): () => void;
  setInterval(fn: () => void, ms: number): number;
  clearInterval(id: number | null | undefined): void;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(id: number | null | undefined): void;
  raf(fn: FrameRequestCallback): number;
  cancelRaf(id: number | null | undefined): void;
  observe<T extends { disconnect(): void }>(observer: T): T;
  add(cleanup: () => void): () => void;
  dispose(): void;
  readonly disposed: boolean;
}

export function createLifecycle(): Lifecycle {
  let isDisposed = false;
  const cleanups = new Set<() => void>();
  const intervals = new Set<number>();
  const timeouts = new Set<number>();
  const rafs = new Set<number>();
  const observers = new Set<{ disconnect(): void }>();

  const api: Lifecycle = {
    get disposed() {
      return isDisposed;
    },

    on(target, type, listener, options) {
      if (!target || isDisposed || typeof target.addEventListener !== 'function') {
        return () => {};
      }
      target.addEventListener(type, listener, options);
      let active = true;
      const off = () => {
        if (!active) return;
        active = false;
        cleanups.delete(off);
        target.removeEventListener(type, listener, options);
      };
      cleanups.add(off);
      return off;
    },

    setInterval(fn, ms) {
      if (isDisposed) return 0;
      const id = globalThis.setInterval(fn, ms) as unknown as number;
      intervals.add(id);
      return id;
    },

    clearInterval(id) {
      if (id == null || !intervals.delete(id)) return;
      globalThis.clearInterval(id);
    },

    setTimeout(fn, ms) {
      if (isDisposed) return 0;
      const id = globalThis.setTimeout(() => {
        timeouts.delete(id);
        if (!isDisposed) fn();
      }, ms) as unknown as number;
      timeouts.add(id);
      return id;
    },

    clearTimeout(id) {
      if (id == null || !timeouts.delete(id)) return;
      globalThis.clearTimeout(id);
    },

    raf(fn) {
      if (isDisposed || typeof globalThis.requestAnimationFrame !== 'function') return 0;
      const id = globalThis.requestAnimationFrame((ts) => {
        rafs.delete(id);
        if (!isDisposed) fn(ts);
      });
      rafs.add(id);
      return id;
    },

    cancelRaf(id) {
      if (id == null || !rafs.delete(id)) return;
      if (typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(id);
      }
    },

    observe(observer) {
      if (!observer) return observer;
      if (isDisposed) {
        observer.disconnect();
        return observer;
      }
      observers.add(observer);
      return observer;
    },

    add(cleanup) {
      if (isDisposed) {
        cleanup();
        return () => {};
      }
      let active = true;
      const run = () => {
        if (!active) return;
        active = false;
        cleanups.delete(run);
        cleanup();
      };
      cleanups.add(run);
      return run;
    },

    dispose() {
      if (isDisposed) return;
      isDisposed = true;
      for (const id of intervals) globalThis.clearInterval(id);
      intervals.clear();
      for (const id of timeouts) globalThis.clearTimeout(id);
      timeouts.clear();
      if (typeof globalThis.cancelAnimationFrame === 'function') {
        for (const id of rafs) globalThis.cancelAnimationFrame(id);
      }
      rafs.clear();
      for (const obs of observers) {
        try {
          obs.disconnect();
        } catch {
          // ignore disconnect errors during teardown
        }
      }
      observers.clear();
      const pending = Array.from(cleanups);
      cleanups.clear();
      for (const fn of pending) {
        try {
          fn();
        } catch {
          // ignore cleanup errors during teardown
        }
      }
    },
  };

  return api;
}
