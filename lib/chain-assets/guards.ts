import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import type { Say } from "@/lib/chain-transactions/send";

/**
 * The burn screens' checks, before any draft: the refusals the chain
 * would give that the page can already see in what it read, in the
 * records' own words. Pure: the screen reads and passes what it read.
 */

/** The record's own words for the chain refusing `op` with result `name`. */
const refused = (op: string, name: string): Say => ({
  tone: "bad",
  key: `transactions.records.${op}.refused.${name}` as MessageKey,
});

/** An amount to burn past what the wallet holds, as the chain refuses it. */
export function tokenBurnAmountGuard(held: bigint, units: bigint): Say | null {
  return units > held ? refused("ASSET_BURN", "INSUFFICIENT_BALANCE") : null;
}

/**
 * Burning `quantity` alike NFTs of one class, where `free` is what the
 * wallet holds of it that isn't in a listing (nftPicks.ts `freeUnits`):
 * the chain refuses more than that. Null when it covers them.
 */
export function nftBurnQuantityGuard(
  free: bigint,
  quantity: bigint
): Say | null {
  return quantity > free ? refused("NFT_BURN", "INSUFFICIENT_HOLDING") : null;
}
