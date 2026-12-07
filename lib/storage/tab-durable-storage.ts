/**
 * localStorage mirrored in this tab's sessionStorage, for small records
 * that must outlive a wipe of localStorage: the website's "Clear Storage &
 * Reload" (it reloads the same tab), or another tab clearing it.
 *
 * - Every write goes to both. When the session write fails, this tab's
 *   older copy is removed, so it can never come back in place of a newer
 *   value. When the localStorage write fails, the older shared copy is
 *   removed, so it cannot hide this tab's newer one; with `keepShared` it
 *   stays, for records where an older copy still errs on the safe side and
 *   other tabs rely on it (the browser page's wallet prompts).
 * - A read prefers localStorage, which every tab shares. When localStorage
 *   lost the key, this tab's copy is used and written back, so the other
 *   tabs see it again.
 * - Only with `adopt` does a read also copy what it finds into this tab:
 *   for records that only ever grow towards "may have sent" (the browser
 *   page's wallet prompts) and for lists whose entries leave only by age or
 *   size (late reports, released trades), where the newest copy read errs
 *   on the safe side. Without it, a tab restores only what it wrote itself.
 * - With `preferOwn`, this tab's copy wins over the shared one when the
 *   callback says so (for example when it is newer because a shared write
 *   failed), and is written back to localStorage for the other tabs.
 *
 * Nothing here throws. A deliberate removal must use `removeTabDurable`.
 */

function attempt<T>(run: () => T, fallback: T): T {
  try {
    return run();
  } catch {
    return fallback;
  }
}

export function readTabDurable(
  key: string,
  {
    adopt = false,
    preferOwn,
  }: {
    readonly adopt?: boolean;
    readonly preferOwn?: (own: string, shared: string) => boolean;
  } = {}
): string | null {
  const shared = attempt(() => localStorage.getItem(key), null);
  if (shared !== null) {
    const own = preferOwn
      ? attempt(() => sessionStorage.getItem(key), null)
      : null;
    if (own !== null && own !== shared && preferOwn?.(own, shared)) {
      attempt(() => localStorage.setItem(key, own), undefined);
      return own;
    }
    if (adopt) {
      attempt(() => {
        if (sessionStorage.getItem(key) !== shared) {
          sessionStorage.setItem(key, shared);
        }
      }, undefined);
    }
    return shared;
  }
  const own = attempt(() => sessionStorage.getItem(key), null);
  if (own !== null) attempt(() => localStorage.setItem(key, own), undefined);
  return own;
}

/** Whether either store kept the value. */
export function writeTabDurable(
  key: string,
  value: string,
  { keepShared = false }: { readonly keepShared?: boolean } = {}
): boolean {
  const shared = attempt(() => {
    localStorage.setItem(key, value);
    return true;
  }, false);
  const own = attempt(() => {
    sessionStorage.setItem(key, value);
    return true;
  }, false);
  if (!own) attempt(() => sessionStorage.removeItem(key), undefined);
  if (!shared && !keepShared) {
    attempt(() => localStorage.removeItem(key), undefined);
  }
  return shared || own;
}

export function removeTabDurable(key: string): void {
  attempt(() => localStorage.removeItem(key), undefined);
  attempt(() => sessionStorage.removeItem(key), undefined);
}
