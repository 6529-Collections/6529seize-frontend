import { keccak256, toBytes } from "viem";

// Keep the wallet list out of the link. This only guards against switching
// profiles during navigation. The connected wallet still signs each change.
export function deliveryProfile(key: string) {
  return keccak256(toBytes(deliveryKey(key.split("-"))));
}

export function deliveryKey(wallets: readonly string[]) {
  return wallets
    .map((w) => w.toLowerCase())
    .sort((a, b) => a.localeCompare(b, "en"))
    .join("-");
}
