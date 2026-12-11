import { decodeErrorResult, toFunctionSelector, type Abi, type Hex } from "viem";

import * as abis from "./abis";

type AbiError = Extract<Abi[number], { type: "error" }>;

/**
 * Every error of every Stream contract the pages know, once each. viem names a
 * revert only from the ABI of the contract called, but a call can revert inside
 * another contract (SaleStarter.start reverts with PackageRegistry's
 * MoveNonceUsed, EnglishAuction.start with Stream6529's ContentAlreadyMinted).
 */
const ALL_ERRORS: Abi = (() => {
  const seen = new Set<string>();
  const errors: AbiError[] = [];
  for (const abi of Object.values(abis) as readonly Abi[]) {
    for (const entry of abi) {
      if (entry.type !== "error") continue;
      const selector = toFunctionSelector(`${entry.name}(${entry.inputs.map((input) => input.type).join(",")})`);
      if (seen.has(selector)) continue;
      seen.add(selector);
      errors.push(entry);
    }
  }
  return errors;
})();

/** The error name in revert data, from any Stream contract's errors; null if none matches. */
export function streamErrorName(data: Hex | undefined): string | null {
  if (!data || data.length < 10) return null;
  try {
    return decodeErrorResult({ abi: ALL_ERRORS, data }).errorName;
  } catch {
    return null;
  }
}
