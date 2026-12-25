import { AI_FAMILY } from "./ai";
import { ASSETS_FAMILY } from "./assets";
import { ASSETS_CONTENT_FAMILY } from "./assets-content";
import { IDENTITY_FAMILY } from "./identity";
import { IDENTITY_DELEGATION_FAMILY } from "./identity-delegation";
import { MONEY_FAMILY } from "./money";
import { TDH_FAMILY } from "./tdh";
import type { FamilyOp, OpFamily, PinnedField } from "./types";
import { VALIDATORS_FAMILY } from "./validators";
import { VOTES_FAMILY } from "./votes";
import { VOTES_PRIVATE_GROUPS_FAMILY } from "./votes-private-groups";
import { WALLET_FAMILY } from "./wallet";

/**
 * The operations the Transactions page signs beyond those in ../ops.ts,
 * one file per group of its page (lib/chain-transactions/rows.ts) or per
 * part of a group. Each adds its operations in its own file only:
 * SIGNED_OPS (lib/chain-transactions/signedOps.ts) and the pinned types
 * (lib/chain-identity/typedDataTypes.ts) read them from here.
 */
export const FAMILIES = {
  identity: IDENTITY_FAMILY,
  identityDelegation: IDENTITY_DELEGATION_FAMILY,
  tdh: TDH_FAMILY,
  money: MONEY_FAMILY,
  wallet: WALLET_FAMILY,
  assets: ASSETS_FAMILY,
  assetsContent: ASSETS_CONTENT_FAMILY,
  ai: AI_FAMILY,
  validators: VALIDATORS_FAMILY,
  votes: VOTES_FAMILY,
  votesPrivateGroups: VOTES_PRIVATE_GROUPS_FAMILY,
} as const satisfies Readonly<Record<string, OpFamily>>;

/** Every family's operations, by name. */
export const FAMILY_OPS = {
  ...IDENTITY_FAMILY.ops,
  ...IDENTITY_DELEGATION_FAMILY.ops,
  ...TDH_FAMILY.ops,
  ...MONEY_FAMILY.ops,
  ...WALLET_FAMILY.ops,
  ...ASSETS_FAMILY.ops,
  ...ASSETS_CONTENT_FAMILY.ops,
  ...AI_FAMILY.ops,
  ...VALIDATORS_FAMILY.ops,
  ...VOTES_FAMILY.ops,
  ...VOTES_PRIVATE_GROUPS_FAMILY.ops,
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
