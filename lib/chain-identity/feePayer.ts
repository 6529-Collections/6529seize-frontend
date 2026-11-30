import type { Hex } from "viem";
import type { ChainDraft } from "@/lib/chain-identity/gateway";

/**
 * From this rule version of the 6529 Network an identity holds no money of
 * its own: the chain refuses a transfer to an identity, and a change signed
 * for an identity is paid by what is left on the identity only when that
 * covers the whole fee, otherwise by the signing wallet (for this browser's
 * key, the wallet that gave the browser its key).
 */
export const WALLETS_PAY_FROM_RULE_VERSION = 7;

/** The payer a draft names. */
export interface ChainDraftPayer {
  readonly kind: "identity" | "wallet";
  readonly account: Hex;
}

/**
 * Who a fee line names: the identity, the signing wallet, another wallet
 * (the one that gave this browser its key), or no payer at all.
 */
export type ChainFeeLine = "identity" | "wallet" | "otherWallet" | "unnamed";

/**
 * Whether the chain still keeps money on identities: true or false when its
 * rule version is known, null while it isn't (loading, or a failed read).
 */
export function identityHoldsMoney(ruleVersion: number | null): boolean | null {
  if (ruleVersion === null) {
    return null;
  }
  return ruleVersion < WALLETS_PAY_FROM_RULE_VERSION;
}

/**
 * Which fee rules hold: identities paying their own changes, wallets paying
 * once identities hold no money, or unknown while the rule version is.
 */
export type ChainMoneyRules = "identity" | "wallets" | "unknown";

export function moneyRulesOf(ruleVersion: number | null): ChainMoneyRules {
  const holdsMoney = identityHoldsMoney(ruleVersion);
  if (holdsMoney === null) {
    return "unknown";
  }
  return holdsMoney ? "identity" : "wallets";
}

/** The payer a draft names, when the gateway names one. */
export function draftFeePayer(draft: ChainDraft): ChainDraftPayer | null {
  const payer = draft.feePayer;
  if (
    payer &&
    (payer.kind === "identity" || payer.kind === "wallet") &&
    typeof payer.account === "string"
  ) {
    return { kind: payer.kind, account: payer.account };
  }
  return null;
}

/**
 * Who the confirm step says pays.
 *
 * `payer` is what the change itself implies: "wallet" for changes with no
 * identity behind them (creating an identity, a wallet-only delegation, a
 * transfer from the wallet), which the signing wallet pays under every rule
 * version; "identity" for changes signed for an identity.
 *
 * - Rule version known and before the switch: the change's own payer.
 * - Changes with no identity behind them: the signing wallet.
 * - From the switch, with a payer named in the draft: that payer. A wallet
 *   payer for this browser's key is the wallet that gave the key, not
 *   necessarily this one, so it is named as another wallet.
 * - Otherwise no payer: never one that may be wrong.
 */
export function confirmFeeLine({
  payer,
  draftPayer,
  keyType,
  ruleVersion,
}: {
  readonly payer: "identity" | "wallet";
  readonly draftPayer: ChainDraftPayer | null;
  readonly keyType: 1 | 2;
  readonly ruleVersion: number | null;
}): ChainFeeLine {
  const holdsMoney = identityHoldsMoney(ruleVersion);
  if (holdsMoney === true || payer === "wallet") {
    return payer;
  }
  if (holdsMoney === false && draftPayer !== null) {
    if (draftPayer.kind === "identity") {
      return "identity";
    }
    return keyType === 1 ? "wallet" : "otherWallet";
  }
  return "unnamed";
}
