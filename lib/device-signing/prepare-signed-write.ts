import { getWalletAddress } from "@/services/auth/auth.utils";
import { readUsableDeviceGrant } from "./device-key-store";
import { isSignedMessagesEnabled } from "./feature";
import { DEVICE_EVENT_KIND_SCOPE, type DeviceEventKind } from "./interim-event";
import { isOwnProfileSession } from "./own-profile-session";
import {
  askToSetUp,
  isSignatureRequiredWave,
  SIGNING_BUDGET_MS,
} from "./sign-write";
import { isSignedWriteCancelled } from "./signing-decision";
import { withinTimeBudget } from "./time-budget";

// Only the composer uses this, so it stays out of the bundle every page
// loads with sign-write.ts.

/** Whether this browser has nothing to sign this kind of write with. */
async function hasNoGrantFor(
  address: string,
  kind: DeviceEventKind
): Promise<boolean> {
  const usable = await readUsableDeviceGrant(address, Date.now());
  if (usable === null) {
    return isOwnProfileSession(address, null);
  }
  return (
    isOwnProfileSession(address, usable.record.ownProfileId) &&
    !usable.grant.scopes.includes(DEVICE_EVENT_KIND_SCOPE[kind])
  );
}

/**
 * For a composer, before it clears a post: where the wave needs this
 * device's signature and this browser has nothing to sign it with, asks the
 * user to turn on signed posts here. Resolves false when the user chooses
 * not now (the composer keeps the draft and its reply), true otherwise.
 * Anything else goes on to the send, which asks for itself.
 */
export async function prepareDeviceSignedWrite(write: {
  readonly kind: DeviceEventKind;
  readonly wave: string;
}): Promise<boolean> {
  const address = getWalletAddress();
  if (
    !isSignedMessagesEnabled() ||
    !address ||
    !(await isSignatureRequiredWave(write.wave))
  ) {
    return true;
  }
  try {
    if (
      !(await withinTimeBudget(
        hasNoGrantFor(address, write.kind),
        SIGNING_BUDGET_MS
      ))
    ) {
      return true;
    }
    await askToSetUp(write);
    return true;
  } catch (error) {
    return !isSignedWriteCancelled(error);
  }
}
