// One in-flight request per editor mount. Failed loads can be retried.
export function loadOnce<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  return () => pending ??= Promise.resolve().then(load).catch(error => {
    pending = undefined;
    throw error;
  });
}
