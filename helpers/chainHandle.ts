/** Canonical names accepted by the original identity creation operation. */
export function isOrdinaryHandle(value: string): boolean {
  return /^[a-z0-9_]{3,15}$/.test(value);
}

export function isTestnetHandle(value: string): boolean {
  return /^t-[a-z0-9_]{8,13}$/.test(value);
}

/** A lookup may reference either namespace. Claim eligibility depends on the active rule. */
export function isKnownHandle(value: string): boolean {
  return isOrdinaryHandle(value) || isTestnetHandle(value);
}

export function displayHandle(handle: string): string {
  return isTestnetHandle(handle.toLowerCase())
    ? `T-${handle.slice(2)}`
    : handle;
}
