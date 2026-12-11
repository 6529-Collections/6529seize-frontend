import "server-only";

/**
 * A small in-process cache for the pieces the Stream route handlers share (a
 * work's metadata and art, the sale list, block times). Each key is read once
 * at a time: concurrent misses wait for the same read. A failed read is not
 * kept, so the next request reads again. The oldest entry goes first once the
 * cache holds `maxEntries`.
 */
export function memo<T>(ttlMs: number, maxEntries = 500) {
  const entries = new Map<string, { readonly value: T; readonly expires: number }>();
  const running = new Map<string, Promise<T>>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const hit = entries.get(key);
    if (hit && hit.expires > Date.now()) return Promise.resolve(hit.value);
    const pending = running.get(key);
    if (pending) return pending;
    const next = load()
      .then((value) => {
        entries.delete(key);
        if (entries.size >= maxEntries) {
          const oldest = entries.keys().next().value;
          if (oldest !== undefined) entries.delete(oldest);
        }
        entries.set(key, { value, expires: Date.now() + ttlMs });
        return value;
      })
      .finally(() => running.delete(key));
    running.set(key, next);
    return next;
  };
}
