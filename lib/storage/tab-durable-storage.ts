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
 * - With `reconcile`, a tab whose copy differs from the shared one may
 *   replace it: the callback returns the value to read and write back to
 *   localStorage for the other tabs (for example both copies combined when
 *   this tab's is newer because a shared write failed), or null to read the
 *   shared copy.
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

type Reconcile = (own: string, shared: string) => string | null;

/** The shared copy, or what `reconcile` makes of it with this tab's copy. */
function reconciled(key: string, shared: string, reconcile?: Reconcile): string {
  if (!reconcile) return shared;
  const own = attempt(() => sessionStorage.getItem(key), null);
  if (own === null || own === shared) return shared;
  const kept = attempt(() => reconcile(own, shared), null);
  if (kept === null || kept === shared) return shared;
  attempt(() => localStorage.setItem(key, kept), undefined);
  return kept;
}

export function readTabDurable(
  key: string,
  {
    adopt = false,
    reconcile,
  }: {
    readonly adopt?: boolean;
    readonly reconcile?: Reconcile;
  } = {}
): string | null {
  const stored = attempt(() => localStorage.getItem(key), null);
  if (stored !== null) {
    const value = reconciled(key, stored, reconcile);
    if (adopt) {
      attempt(() => {
        if (sessionStorage.getItem(key) !== value) {
          sessionStorage.setItem(key, value);
        }
      }, undefined);
    }
    return value;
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
