import { keccak256, toBytes } from "viem";

/**
 * The parts of the device grant formats that depend on nothing else: the
 * pre-genesis salt and the canonical suite set. Kept apart from grant.ts so
 * code outside the app (tests, workers) can use them without loading the
 * app's runtime configuration.
 */

export const E2EE_SALT = keccak256(
  toBytes("6529 Network pre-genesis interim 1")
);

const MAX_GRANT_SUITES = 4;
const MAX_UINT16 = 0xffff;

/** 1 to 4 code points, strictly ascending (one encoding per set). */
export function isCanonicalSuiteSet(value: unknown): value is number[] {
  if (!Array.isArray(value) || value.length < 1) {
    return false;
  }
  if (value.length > MAX_GRANT_SUITES) {
    return false;
  }
  let previous = 0;
  for (const suite of value) {
    if (!Number.isInteger(suite) || suite <= previous || suite > MAX_UINT16) {
      return false;
    }
    previous = suite as number;
  }
  return true;
}
