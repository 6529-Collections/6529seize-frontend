import { AI_FAMILY } from "./ai";
import { ASSETS_FAMILY } from "./assets";
import { IDENTITY_FAMILY } from "./identity";
import { MONEY_FAMILY } from "./money";
import { TDH_FAMILY } from "./tdh";
import type { FamilyOp, OpFamily, PinnedField } from "./types";
import { VALIDATORS_FAMILY } from "./validators";
import { VOTES_FAMILY } from "./votes";
import { WALLET_FAMILY } from "./wallet";

/**
 * The operations the Transactions page signs beyond those in ../ops.ts,
 * one file per group of its page (lib/chain-transactions/rows.ts). A group
 * adds its operations in its own file only: SIGNED_OPS
 * (lib/chain-transactions/signedOps.ts) and the pinned types
 * (lib/chain-identity/typedDataTypes.ts) read them from here.
 */
export const FAMILIES = {
  identity: IDENTITY_FAMILY,
  tdh: TDH_FAMILY,
  money: MONEY_FAMILY,
  wallet: WALLET_FAMILY,
  assets: ASSETS_FAMILY,
  ai: AI_FAMILY,
  validators: VALIDATORS_FAMILY,
  votes: VOTES_FAMILY,
} as const satisfies Readonly<Record<string, OpFamily>>;

/** Every family's operations, by name. */
export const FAMILY_OPS = {
  ...IDENTITY_FAMILY.ops,
  ...TDH_FAMILY.ops,
  ...MONEY_FAMILY.ops,
  ...WALLET_FAMILY.ops,
  ...ASSETS_FAMILY.ops,
  ...AI_FAMILY.ops,
  ...VALIDATORS_FAMILY.ops,
  ...VOTES_FAMILY.ops,
} as const;

const families: readonly OpFamily[] = Object.values(FAMILIES);
const familyOps: Readonly<Record<string, FamilyOp>> = FAMILY_OPS;

/** Every family operation's pinned body, by its EIP-712 primary type. */
export const FAMILY_BODIES: Readonly<Record<string, readonly PinnedField[]>> =
  Object.fromEntries(
    Object.values(familyOps).map((op) => [op.codec.primaryType, op.pinned])
  );

/** Every family's nested structs' pinned fields, by EIP-712 type name. */
export const FAMILY_NESTED: Readonly<Record<string, readonly PinnedField[]>> =
  Object.fromEntries(
    families.flatMap((family) => Object.entries(family.nested ?? {}))
  );
