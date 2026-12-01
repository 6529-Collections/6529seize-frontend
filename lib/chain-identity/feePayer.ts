import type { Hex } from "viem";
import type { ChainDraft } from "@/lib/chain-identity/gateway";

/**
 * From this rule version of the 6529 Network an identity holds no money of
 * its own: the chain refuses a transfer to an identity, and a change signed
 * for an identity is paid by what is left on the identity only when that
 * covers the whole fee, otherwise by the signing wallet (for this browser's
 * key, the identity's anchor wallet: its first wallet).
 */
export const WALLETS_PAY_FROM_RULE_VERSION = 7;

/** The payer a draft names. */
export interface ChainDraftPayer {
  readonly kind: "identity" | "wallet";
  readonly account: Hex;
  /** Whether the paying account is the wallet that signs the draft. */
  readonly signs: boolean;
}

/**
 * Who a fee line names: the identity, the signing wallet, another wallet
 * (for this browser's key, the identity's first wallet), or no payer.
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

const ACCOUNT_PATTERN = {
  identity: /^0x[0-9a-fA-F]{64}$/,
  wallet: /^0x[0-9a-fA-F]{40}$/,
} as const;

/** The payer a draft names, when the gateway names one in a usable form. */
export function draftFeePayer(draft: ChainDraft): ChainDraftPayer | null {
  const payer = draft.feePayer;
  if (!payer || (payer.kind !== "identity" && payer.kind !== "wallet")) {
    return null;
  }
  const { kind, account } = payer;
  if (typeof account !== "string" || !ACCOUNT_PATTERN[kind].test(account)) {
    return null;
  }
  const signer = draft.signatures.find((row) => row.role === 0)?.signer;
  return {
    kind,
    account,
    signs:
      typeof signer === "string" &&
      signer.toLowerCase() === account.toLowerCase(),
  };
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
 *   payer that isn't the signing wallet (for this browser's key, the
 *   identity's first wallet) is named by its address.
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
    return keyType === 1 && draftPayer.signs ? "wallet" : "otherWallet";
  }
  return "unnamed";
}
