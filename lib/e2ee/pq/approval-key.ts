import { bytesToHex, keccak256 } from "viem";
import { randomBytes } from "../bytes";
import { PQ_SEED_BYTES, type PqApprovalKeyStore } from "./approval-key-store";
import type { PqPublicKey } from "./records";
import type { PqCallOptions, PqSigner } from "./signer";

/**
 * Loading and making this device's post-quantum approval key (D258(b),
 * contract 1) from its store (`approval-key-store.ts`). The engine's only:
 * the stores load with the page for "Remove encrypted messages", this does
 * not.
 */

/** An approval key ready to sign: its seed, public key and key hash. */
interface PqApprovalKey extends PqPublicKey {
  readonly seed: Uint8Array;
}

/** 48 bytes from `crypto.getRandomValues`. */
export const generateApprovalSeed = (): Uint8Array =>
  randomBytes(PQ_SEED_BYTES);

/**
 * The key with its public key: the one kept beside the seed, else derived
 * (in the worker only, for a `background` call) and kept. A kept key that
 * does not match its seed fails safe: `signKeyGrant` derives the key again
 * and refuses a grant whose signer hash differs.
 */
async function withPublicKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  ids: { readonly profileId: string; readonly deviceKey: string },
  seed: Uint8Array,
  options: PqCallOptions
): Promise<PqApprovalKey> {
  let publicKey = await store.getPublicKey(ids.profileId, ids.deviceKey);
  if (publicKey === null) {
    publicKey = await signer.publicKeyFromSeed(seed, options);
    await store.setPublicKey(ids.profileId, ids.deviceKey, publicKey);
  }
  return {
    seed,
    publicKey: bytesToHex(publicKey),
    keyHash: keccak256(publicKey),
  };
}

/**
 * This device's approval key, or null when it has none. A `background` load
 * of a key with no public key kept derives it only in the signing worker
 * (signer.ts).
 */
export async function loadApprovalKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  profileId: string,
  deviceKey: string,
  options: PqCallOptions = {}
): Promise<PqApprovalKey | null> {
  const seed = await store.get(profileId, deviceKey);
  return seed === null
    ? null
    : await withPublicKey(
        store,
        signer,
        { profileId, deviceKey },
        seed,
        options
      );
}

/**
 * This device's approval key, made and stored first when it has none (F1).
 * Announcing it to the server is the caller's next step. A `background`
 * call derives the public key only in the signing worker (signer.ts).
 */
export async function loadOrCreateApprovalKey(
  store: PqApprovalKeyStore,
  signer: Pick<PqSigner, "publicKeyFromSeed">,
  profileId: string,
  deviceKey: string,
  options: PqCallOptions = {}
): Promise<PqApprovalKey> {
  const existing = await loadApprovalKey(
    store,
    signer,
    profileId,
    deviceKey,
    options
  );
  if (existing !== null) {
    return existing;
  }
  const fresh = generateApprovalSeed();
  const seed = await store.putIfAbsent(profileId, deviceKey, fresh);
  if (seed !== fresh) {
    fresh.fill(0);
  }
  return await withPublicKey(
    store,
    signer,
    { profileId, deviceKey },
    seed,
    options
  );
}
