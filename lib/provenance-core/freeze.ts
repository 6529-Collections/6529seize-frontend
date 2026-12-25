// Copied from 6529-Collections/6529-provenance-app src/freeze.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0

/**
 * Freezes `value` and everything it holds, in place, and returns it. The signing and sending
 * functions freeze the copies they check, so nothing changes them between the check and the
 * wallet. An object that is already frozen is still walked, since `Object.freeze` is shallow and
 * its children can be mutable. A typed array is left as it is, since freezing one with elements
 * throws.
 */
export function freezeDeep<T>(value: T): T {
  freezeAll(value, new WeakSet());
  return value;
}

// `seen` ends the walk on a cycle and visits an object reached twice once.
function freezeAll(value: unknown, seen: WeakSet<object>): void {
  if (!value || typeof value !== "object" || ArrayBuffer.isView(value) || seen.has(value)) return;
  seen.add(value);
  Object.freeze(value);
  for (const v of Object.values(value as Record<string, unknown>)) freezeAll(v, seen);
}
