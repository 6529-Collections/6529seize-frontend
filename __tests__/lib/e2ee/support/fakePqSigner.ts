import { keccak256 } from "viem";

import { concatBytes, hexToBytes, utf8Encode } from "@/lib/e2ee/bytes";
import { PQ_NO_WORKER } from "@/lib/e2ee/pq/protocol";
import { PQ_SIGNATURE_BYTES } from "@/lib/e2ee/pq/records";
import type { E2eePqSigner } from "@/lib/e2ee/types";

/**
 * A fast stand-in for the SLH-DSA signer in engine tests (the real one takes
 * about two seconds a signature). Keys and signatures have the real sizes:
 * a public key is keccak256 of its seed, and a signature carries
 * keccak256(publicKey || message) in its first 32 bytes, zeros after. Its
 * `verify` accepts exactly what its `sign` makes, so the engine and the fake
 * delivery service (`setPqVerify(fakePqVerify)`) check grants end to end.
 * Anyone who knows the public key can forge it: tests only.
 *
 * `{ worker: false }` acts as a signer whose worker can't run: background
 * signatures and key generation fail with `E2EE_PQ:NO_WORKER`, as the real
 * signer's do.
 */

const PK_TAG = utf8Encode("fake pq pk");
const ROOT_TAG = utf8Encode("fake pq root");
const ROOT_TAG_2 = utf8Encode("fake pq root 2");

const hash = (...parts: Uint8Array[]): Uint8Array =>
  hexToBytes(keccak256(concatBytes(...parts)));

const fakePublicKey = (seed: Uint8Array): Uint8Array => hash(PK_TAG, seed);

/** The fake signature check, shaped like `SlhDsaVerify`. */
export const fakePqVerify = (
  publicKey: Uint8Array,
  message: Uint8Array,
  signature: Uint8Array
): Promise<boolean> => {
  if (signature.length !== PQ_SIGNATURE_BYTES || publicKey.length !== 32) {
    return Promise.resolve(false);
  }
  const expected = hash(publicKey, message);
  const head = signature.subarray(0, 32);
  const tail = signature.subarray(32);
  return Promise.resolve(
    expected.every((byte, index) => byte === head[index]) &&
      tail.every((byte) => byte === 0)
  );
};

interface FakePqSigner extends E2eePqSigner {
  /** Signatures made so far. */
  readonly signatures: () => number;
  /** Background signatures made so far. */
  readonly backgroundSignatures: () => number;
  /** Whether a background signature can run (the worker is up). */
  setWorker(running: boolean): void;
}

export function createFakePqSigner(
  options: { readonly worker?: boolean } = {}
): FakePqSigner {
  let signatures = 0;
  let backgroundSignatures = 0;
  let worker = options.worker ?? true;
  return {
    signatures: () => signatures,
    backgroundSignatures: () => backgroundSignatures,
    setWorker: (running) => {
      worker = running;
    },
    canSignInBackground: () => Promise.resolve(worker),
    publicKeyFromSeed: (seed, callOptions) => {
      if (callOptions?.background === true && !worker) {
        return Promise.reject(
          new Error(`${PQ_NO_WORKER}: the signing worker is not running`)
        );
      }
      if (seed.length !== 48) {
        return Promise.reject(new Error("E2EE_PQ:SEED: 48 bytes"));
      }
      return Promise.resolve(fakePublicKey(seed));
    },
    sign: (seed, message, _context, callOptions) => {
      if (callOptions?.background === true) {
        if (!worker) {
          return Promise.reject(
            new Error(`${PQ_NO_WORKER}: the signing worker is not running`)
          );
        }
        backgroundSignatures += 1;
      }
      signatures += 1;
      const signature = new Uint8Array(PQ_SIGNATURE_BYTES);
      signature.set(hash(fakePublicKey(seed), message), 0);
      return Promise.resolve(signature);
    },
    verify: (publicKey, message, _context, signature) =>
      fakePqVerify(publicKey, message, signature),
    rootSeedFromRecoverySecret: (secret) =>
      Promise.resolve(
        concatBytes(
          hash(ROOT_TAG, secret),
          hash(ROOT_TAG_2, secret).subarray(0, 16)
        )
      ),
  };
}
