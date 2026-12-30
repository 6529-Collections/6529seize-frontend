import type { Hex } from "viem";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { isRepCategoryName } from "@/lib/chain/codec/rules";
import {
  addressWord,
  GroupMemberKind,
  GroupMetric,
  GroupPredicateMode,
  MAX_GROUP_LIST,
  NO_BOUND,
  type ChainGroupClause,
  type ChainGroupDefinition,
  type ChainGroupMember,
} from "./groupOps";

/**
 * 6529.io's group form in the 6529 Network's terms (P40 5.1): the limits
 * the chain carries and the people listed in and out. What it can't carry
 * yet is refused with a sentence before anything is read or signed:
 * xTDH, levels, NFTs, grants, REP given rather than received, one
 * person's NIC, a group that hides its criteria and members, and lists
 * over 16. The same mapping as
 * 6529.io's mirror reads back (`waves-chain-mirror.groups.ts`): an open
 * end is NO_BOUND, a list is wallets, and with no limit the list alone
 * is the group.
 */

const ZERO: Hex = `0x${"0".repeat(64)}`;
const WALLET = /^0x[0-9a-f]{40}$/i;

const refuse = (sentence: string): never => {
  throw new ChainOperationError("rejected", sentence);
};

const XTDH =
  "On the 6529 Network a group's TDH limit counts TDH alone. Choose Count TDH alone, then try again.";
const LEVEL =
  "The 6529 Network can't hold a level limit in a group yet. Remove it, then try again.";
const NFTS =
  "The 6529 Network can’t verify current NFT ownership in a group yet. Keep the holder rule in place if access depends on it.";
const GRANT =
  "The 6529 Network can't hold an xTDH grant in a group yet. Remove it, then try again.";
const REP_GIVEN =
  "On the 6529 Network a REP limit counts REP received, not given. Change it, then try again.";
const NIC_FROM =
  "On the 6529 Network a NIC limit counts everyone's NIC, not one person's. Remove the person, then try again.";
const RATER_CATEGORY =
  "On the 6529 Network a REP limit from one person needs a category. Add one, then try again.";
const REP_BOUNDS =
  "Give the REP limit a minimum or a maximum, or remove its category and person.";
const CATEGORY =
  "On the 6529 Network a category uses only letters A-Z, numbers, spaces and & ' . - _ , ! ? ( ), and starts with a letter or number.";
const PRIVATE =
  "The 6529 Network shows every group's criteria and members, so it can't hold a group that hides them. Turn off hiding, then try again.";
const LONG_LIST = `A group on the 6529 Network lists at most ${MAX_GROUP_LIST} people, and leaves out at most ${MAX_GROUP_LIST}.`;
const BOTH_LISTS =
  "Someone is both listed and left out. Take them off one of the lists.";
const EMPTY = "Give the group a limit, or list at least one person.";
const BAD_WALLET = "A listed person has no wallet address this site can read.";
const RANGE = "A limit's minimum is above its maximum.";

/** An integer bound of 6529.io's form, or the open end. */
function bound(value: number | null, open: bigint): bigint {
  if (value === null) {
    return open;
  }
  if (!Number.isSafeInteger(value)) {
    refuse("A limit isn't a whole number the 6529 Network takes.");
  }
  return BigInt(value);
}

function limit(
  metric: GroupMetric,
  range: { readonly min: number | null; readonly max: number | null },
  extra: { readonly category?: Hex; readonly rater?: Hex } = {}
): ChainGroupClause | null {
  if (range.min === null && range.max === null) {
    return null;
  }
  const min = bound(range.min, -NO_BOUND);
  const max = bound(range.max, NO_BOUND);
  if (min > max) {
    refuse(RANGE);
  }
  return {
    metric,
    category: extra.category ?? ZERO,
    rater: extra.rater ?? ZERO,
    min,
    max,
  };
}

function members(addresses: readonly string[] | null): ChainGroupMember[] {
  const wallets = [...new Set((addresses ?? []).map((a) => a.toLowerCase()))];
  if (wallets.length > MAX_GROUP_LIST) {
    refuse(LONG_LIST);
  }
  return wallets.map((wallet) => {
    if (!WALLET.test(wallet)) {
      refuse(BAD_WALLET);
    }
    return {
      kind: GroupMemberKind.ADDRESS,
      value: addressWord(wallet as Hex),
    };
  });
}

/** A REP category's chain id from 6529.io's name; zero for any category. */
function categoryOf(name: string | null): Hex {
  const category = name?.trim() ?? "";
  if (category === "") {
    return ZERO;
  }
  if (!isRepCategoryName(category)) {
    refuse(CATEGORY);
  }
  return repCategoryId(category);
}

/**
 * Whether the form names one person whose REP counts: 6529.io's handle or
 * wallet, which the writer resolves to a principal before it calls
 * `groupDefinitionOf`.
 */
export function repRaterOf(group: ApiCreateGroupDescription): string | null {
  const named = group.rep.user_identity?.trim() ?? "";
  return named === "" ? null : named;
}

/**
 * Refuses, in this order, what a group on the 6529 Network can't hold:
 * hidden criteria and members, levels, NFTs, grants, xTDH, one person's
 * NIC and REP given.
 */
function refuseWhatTheChainCantHold(
  group: ApiCreateGroupDescription,
  isPrivate: boolean | undefined
): void {
  if (isPrivate === true) {
    refuse(PRIVATE);
  }
  if (group.level.min !== null || group.level.max !== null) {
    refuse(LEVEL);
  }
  if (group.owns_nfts.length > 0) {
    refuse(NFTS);
  }
  if (group.is_beneficiary_of_grant_id) {
    refuse(GRANT);
  }
  const tdhSet = group.tdh.min !== null || group.tdh.max !== null;
  if (
    tdhSet &&
    group.tdh.inclusion_strategy !== ApiGroupTdhInclusionStrategy.Tdh
  ) {
    refuse(XTDH);
  }
  if (group.cic.user_identity?.trim()) {
    refuse(NIC_FROM);
  }
  if (
    repRaterOf(group) !== null &&
    group.rep.direction === ApiGroupFilterDirection.Sent
  ) {
    refuse(REP_GIVEN);
  }
}

/**
 * The chain definition of 6529.io's group form. `rater` is the principal
 * of `repRaterOf(group)`, or null when the form names none. `defHash` is
 * the commitment to the group's description document, or null.
 */
export function groupDefinitionOf(
  group: ApiCreateGroupDescription,
  options: {
    readonly isPrivate?: boolean | undefined;
    readonly rater: Hex | null;
    readonly defHash: Hex | null;
  }
): ChainGroupDefinition {
  refuseWhatTheChainCantHold(group, options.isPrivate);
  const repNamed = repRaterOf(group) !== null;
  const category = categoryOf(group.rep.category);
  if (options.rater !== null && category === ZERO) {
    refuse(RATER_CATEGORY);
  }
  const rep = limit(GroupMetric.REP, group.rep, {
    category,
    ...(options.rater === null ? {} : { rater: options.rater }),
  });
  if (rep === null && (repNamed || category !== ZERO)) {
    refuse(REP_BOUNDS);
  }
  const clauses = [
    limit(GroupMetric.TDH, group.tdh),
    rep,
    limit(GroupMetric.NIC, group.cic),
  ].filter((clause): clause is ChainGroupClause => clause !== null);
  const includes = members(group.identity_addresses);
  const excludes = members(group.excluded_identity_addresses);
  const listed = new Set(includes.map((m) => m.value));
  if (excludes.some((m) => listed.has(m.value))) {
    refuse(BOTH_LISTS);
  }
  if (clauses.length === 0 && includes.length === 0) {
    refuse(EMPTY);
  }
  return {
    predicateMode:
      clauses.length === 0
        ? GroupPredicateMode.LIST_ONLY
        : GroupPredicateMode.ALL_CLAUSES,
    clauses,
    includes,
    excludes,
    defHash: options.defHash,
  };
}
