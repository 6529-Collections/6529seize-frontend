// Copied from 6529-Collections/6529-provenance-app src/pin.ts at commit 2f7faf34fe3f5f915ec69ee93cb159127802606e.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
/**
 * Pinned references: `{registry, subject, version, digest}` names one version of a subject, and
 * resolves only to that version with that digest.
 */

/** The registry's hash algorithm codes, by the prefix the profile writes before a pinned digest. */
const PIN_ALGORITHMS: Readonly<Record<string, number>> = { keccak256: 1, sha256: 2 };

/**
 * Whether a pin's digest names a version's digest. The profile's schema writes a pin's digest
 * with its algorithm, `keccak256:0x…` or `sha256:0x…`, while the registry stores a bare 32-byte
 * digest and a numbered algorithm (1 = Keccak-256, 2 = SHA-256). The prefix must name the
 * version's algorithm whenever the caller knows it. A bare `0x…` digest, which the schema does not
 * allow but earlier callers passed, still compares by its bytes alone.
 */
export function pinMatchesDigest(pin: string, digest: string, algorithm?: number): boolean {
  const colon = pin.indexOf(":");
  let bytes = pin;
  if (colon !== -1) {
    const named = PIN_ALGORITHMS[pin.slice(0, colon).toLowerCase()];
    if (named === undefined) return false;
    if (algorithm !== undefined && named !== algorithm) return false;
    bytes = pin.slice(colon + 1);
  }
  return bytes.toLowerCase() === digest.toLowerCase();
}
