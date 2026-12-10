/**
 * Whether 6529.io requires this device's signature for writes in waves that
 * moved, as this browser last learned it. 6529.io exposes no setting for it,
 * so its refusal of an unsigned write (DEVICE_SIGNATURE_REQUIRED) is the
 * signal. It lapses a while after the last refusal: if 6529.io stops
 * requiring signatures, writes go out unsigned again with no new build. The
 * time of the last refusal is kept across reloads, with the same limit.
 */
export const DEVICE_SIGNATURE_REQUIREMENT_TTL_MS = 15 * 60 * 1000;

const STORAGE_KEY = "6529-device-signature-required-at";

/** Undefined until read from storage. */
let refusedAtMs: number | null | undefined;
const listeners = new Set<() => void>();

const readStoredRefusal = (): number | null => {
  try {
    const stored = globalThis.localStorage.getItem(STORAGE_KEY) ?? null;
    const value = stored === null ? Number.NaN : Number(stored);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
};

const storeRefusal = (value: number | null): void => {
  try {
    if (value === null) {
      globalThis.localStorage.removeItem(STORAGE_KEY);
    } else {
      globalThis.localStorage.setItem(STORAGE_KEY, String(value));
    }
  } catch {
    // Storage is a convenience: the signal still holds for this page.
  }
};

/** When 6529.io last refused an unsigned write for this reason, or null. */
export const getDeviceSignatureRefusedAt = (): number | null => {
  if (refusedAtMs === undefined) {
    refusedAtMs = readStoredRefusal();
  }
  return refusedAtMs;
};

/** Records 6529.io refusing an unsigned write that this device must sign. */
export function noteDeviceSignatureRequired(nowMs: number = Date.now()): void {
  refusedAtMs = nowMs;
  storeRefusal(nowMs);
  for (const listener of listeners) {
    listener();
  }
}

/** A clock that lags by up to a minute still reads a fresh refusal. */
const CLOCK_SLACK_MS = 60_000;

/**
 * Whether a refusal at `refusedAt` still holds at `nowMs`. One stored in
 * the future (the device clock moved back) has lapsed.
 */
export const isRefusalRecent = (
  refusedAt: number | null,
  nowMs: number
): boolean =>
  refusedAt !== null &&
  refusedAt <= nowMs + CLOCK_SLACK_MS &&
  nowMs - refusedAt < DEVICE_SIGNATURE_REQUIREMENT_TTL_MS;

/** Whether a refusal within the last while says signatures are required. */
export function isDeviceSignatureRequiredNow(
  nowMs: number = Date.now()
): boolean {
  return isRefusalRecent(getDeviceSignatureRefusedAt(), nowMs);
}

export function subscribeToDeviceSignatureRequirement(
  listener: () => void
): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** For tests: forgets the last refusal, here and in storage. */
export function forgetDeviceSignatureRequirement(): void {
  refusedAtMs = null;
  storeRefusal(null);
}
