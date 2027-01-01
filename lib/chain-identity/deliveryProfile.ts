import { keccak256, toBytes } from "viem";

// Keep the wallet list out of the link. This only guards against switching
// profiles during navigation. The connected wallet still signs each change.
export function deliveryProfile(key: string) {
  return keccak256(toBytes(key.toLowerCase().split("-").sort().join("-")));
}
