// Copied from 6529-Collections/6529-provenance-app src/freeze.ts at commit daa6df1bf80006638b022cdfe632ce7f4b62680f.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0

/**
 * Freezes `value` and everything it holds, in place, and returns it. The signing and sending
 * functions freeze the copies they check, so nothing changes them between the check and the
 * wallet. A typed array is left as it is, since freezing one with elements throws.
 */
export function freezeDeep<T>(value: T): T {
  if (value && typeof value === "object" && !ArrayBuffer.isView(value) && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) freezeDeep(v);
  }
  return value;
}
