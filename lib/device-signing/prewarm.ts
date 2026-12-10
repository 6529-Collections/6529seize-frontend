import { getWalletAddress } from "@/services/auth/auth.utils";
import { readUsableDeviceGrant } from "./device-key-store";
import { isEd25519Supported } from "./ed25519";
import { isSignedMessagesEnabled } from "./feature";

/** Warming the same wallet more often than this is skipped. */
const PREWARM_INTERVAL_MS = 30_000;

const lastPrewarmAt = new Map<string, number>();

/**
 * Loads this browser's key record (opening IndexedDB and restoring the
 * WebCrypto key), reads its grant and initializes Ed25519, so the next
 * write signs quickly. Called when a composer mounts or gains focus and when
 * the tab becomes visible. Never throws; repeated calls are throttled.
 */
export async function prewarmDeviceSigning(): Promise<void> {
  if (!isSignedMessagesEnabled()) {
    return;
  }
  try {
    const address = getWalletAddress()?.toLowerCase();
    if (!address) {
      return;
    }
    const startedAt = Date.now();
    const last = lastPrewarmAt.get(address);
    if (last !== undefined && startedAt - last < PREWARM_INTERVAL_MS) {
      return;
    }
    lastPrewarmAt.set(address, startedAt);
    // Writes load the signing code on demand; fetch it before the first one.
    void import("./sign-write").catch(() => undefined);
    if (!(await isEd25519Supported())) {
      return;
    }
    await readUsableDeviceGrant(address, startedAt);
  } catch {
    // Warming is an optimization; signing reads the record itself.
  }
}
