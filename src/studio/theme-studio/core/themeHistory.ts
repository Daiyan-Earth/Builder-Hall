import { cloneThemeSnapshot } from './themeDraft.ts';

export interface HistoryStack<T> {
  undoStack: T[];
  redoStack: T[];
  pendingSnap: T | null;
  maxEntries: number;
  copy: (value: T) => T;
}

export function createHistoryStack<T>(maxEntries = 50, copy: (value: T) => T = cloneThemeSnapshot): HistoryStack<T> {
  return {
    copy,
    undoStack: [],
    redoStack: [],
    pendingSnap: null,
    maxEntries: Math.max(5, Math.min(200, maxEntries)),
  };
}

export function pushHistorySnapshot<T>(stack: HistoryStack<T>, snap: T | null | undefined): void {
  if (snap == null) return;
  stack.undoStack.push(stack.copy(snap));
  if (stack.undoStack.length > stack.maxEntries) {
    stack.undoStack.splice(0, stack.undoStack.length - stack.maxEntries);
  }
  stack.redoStack = [];
  stack.pendingSnap = null;
}

export function beginHistoryGesture<T>(stack: HistoryStack<T>, current: T): void {
  if (!stack.pendingSnap) {
    stack.pendingSnap = stack.copy(current);
  }
}

export function commitHistoryGesture<T>(
  stack: HistoryStack<T>,
  current: T,
  equals?: (a: T, b: T) => boolean,
): boolean {
  const snap = stack.pendingSnap;
  stack.pendingSnap = null;
  if (!snap) return false;
  if (equals && equals(snap, current)) return false;
  if (!equals && JSON.stringify(snap) === JSON.stringify(current)) return false;
  pushHistorySnapshot(stack, snap);
  return true;
}

export function cancelHistoryGesture<T>(stack: HistoryStack<T>): void {
  stack.pendingSnap = null;
}

export function undoHistory<T>(stack: HistoryStack<T>, current: T): T | null {
  stack.pendingSnap = null;
  if (!stack.undoStack.length) return null;
  stack.redoStack.push(stack.copy(current));
  return stack.copy(stack.undoStack.pop() as T);
}

export function redoHistory<T>(stack: HistoryStack<T>, current: T): T | null {
  stack.pendingSnap = null;
  if (!stack.redoStack.length) return null;
  stack.undoStack.push(stack.copy(current));
  return stack.copy(stack.redoStack.pop() as T);
}

export function clearHistory<T>(stack: HistoryStack<T>): void {
  stack.undoStack = [];
  stack.redoStack = [];
  stack.pendingSnap = null;
}
