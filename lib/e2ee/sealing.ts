import { randomBytes, toArrayBuffer, utf8Encode } from "./bytes";

/**
 * Sealing of local secrets with AES-256-GCM under a non-extractable key kept
 * in IndexedDB: the WASM state (`storage.ts`) and the post-quantum approval
 * keys (`pq/approval-key-store.ts`). Each ciphertext is bound to `aad`.
 */

/** AES-GCM ciphertext and its 12-byte IV. */
export interface SealedState {
  iv: Uint8Array;
  ciphertext: ArrayBuffer;
}

/** A new non-extractable AES-256-GCM key, as kept in IndexedDB. */
export const generateSealingKey = (): Promise<CryptoKey> =>
  globalThis.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );

/** Encrypts `plaintext` under `key` with a fresh IV, bound to `aad`. */
export async function sealBytes(
  key: CryptoKey,
  plaintext: Uint8Array,
  aad: string
): Promise<SealedState> {
  const iv = randomBytes(12);
  const ciphertext = await globalThis.crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(iv),
      additionalData: toArrayBuffer(utf8Encode(aad)),
    },
    key,
    toArrayBuffer(plaintext)
  );
  return { iv, ciphertext };
}

/** Decrypts what `sealBytes` sealed with the same key and `aad`; throws otherwise. */
export async function openSealedBytes(
  key: CryptoKey,
  sealed: SealedState,
  aad: string
): Promise<Uint8Array> {
  const plaintext = await globalThis.crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: toArrayBuffer(sealed.iv),
      additionalData: toArrayBuffer(utf8Encode(aad)),
    },
    key,
    sealed.ciphertext
  );
  return new Uint8Array(plaintext);
}
