/**
 * localStorage mirrored in this tab's sessionStorage, for records that must
 * outlive a wipe of localStorage: the website's "Clear Storage & Reload"
 * (it reloads the same tab), or another tab clearing it. A read prefers
 * localStorage, which every tab shares, and keeps a copy in this tab; when
 * localStorage no longer has the key, this tab's copy is used and written
 * back, so the other tabs see it again. Nothing here throws.
 *
 * For a few small records only (forwarded market sends and the browser
 * page's wallet prompts); a deliberate removal must use
 * `removeTabDurable`.
 */

function attempt<T>(run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    return fallback;
  }
}

export function readTabDurable(key: string): string | null {
  const shared = attempt(() => localStorage.getItem(key), null);
  if (shared !== null) {
    attempt(() => {
      if (sessionStorage.getItem(key) !== shared) {
        sessionStorage.setItem(key, shared);
      }
    }, undefined);
    return shared;
  }
  const own = attempt(() => sessionStorage.getItem(key), null);
  if (own !== null) attempt(() => localStorage.setItem(key, own), undefined);
  return own;
}

/** Whether either store kept the value. */
export function writeTabDurable(key: string, value: string): boolean {
  const shared = attempt(() => {
    localStorage.setItem(key, value);
    return true;
  }, false);
  const own = attempt(() => {
    sessionStorage.setItem(key, value);
    return true;
  }, false);
  return shared || own;
}

export function removeTabDurable(key: string): void {
  attempt(() => localStorage.removeItem(key), undefined);
  attempt(() => sessionStorage.removeItem(key), undefined);
}
