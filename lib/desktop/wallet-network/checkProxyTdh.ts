/**
 * Body rules of proxy TDH (P65, from rule version 10): an identity's grant
 * and the end of grants, as `lib/chain-ptdh/ops.ts` drafts them
 * (`ptdhGrantRequest` and `ptdhRevokeRequest`). The limits are the rule
 * set's (`PTDH_PARAMS` in `lib/chain/codec/rules.ts`) and the drafting
 * code's, written here so the page's checks load no chain codec; a test
 * compares them.
 */

import type { Address, Hex } from "viem";
import { ratingSet } from "./checkIdentity";
import {
  fail,
  int64,
  isZeroWord,
  list,
  struct,
  uint,
  word,
  type BodyResult,
  type Json,
  type NetworkHeader,
  type NetworkProxyTdhHolder,
  type NetworkProxyTdhScope,
} from "./checkValues";

export const NETWORK_PROXY_TDH = {
  /** maxGranteesPerTx: the most holders one grant names. */
  maxHolders: 20,
  /**
   * The most once any holder is a wallet (the drafting code's
   * MAX_HOLDERS_WITH_WALLETS: more wallet holders don't fit one
   * transaction's work).
   */
  maxHoldersWithWallets: 18,
  /** maxScopeItems: the most ids a scope lists, its four lists together. */
  maxScopeItems: 8,
  /** maxRevokesPerTx: the most grants one end names. */
  maxGrantIds: 16,
  /** minGrantAmount: the least TDH a holder is granted. */
  minAmount: 1n,
  /** The latest end day: the TDH day in force plus 366. */
  maxEndDays: 366,
} as const;

/** GrantScope.flags. UNLIMITED stands alone; bits 5 to 7 are reserved. */
const SCOPE_FLAG = {
  UNLIMITED: 1,
  NIC: 2,
  REP: 4,
  DECISIONS: 8,
  WAVE_REP: 16,
  RESERVED: 0xe0,
} as const;

const SCOPE_FIELDS = [
  "flags",
  "categories",
  "repWaves",
  "waves",
  "decisions",
] as const;

/** A REP category id of all ones stands for every category: never listed. */
const ALL_ONES: Hex = `0x${"ff".repeat(32)}`;

const HOLDER_IDENTITY = 1n;
const HOLDER_WALLET = 2n;
const ADDRESS_WORD_PREFIX = `0x${"00".repeat(12)}`;
const UINT64_BITS = 64;
const DAY_MS = 86_400_000;

/** Each id non-zero and above the one before it, as the chain takes them. */
const ascending = (ids: readonly Hex[]): boolean =>
  ids.every((id, index) => {
    const before = index === 0 ? undefined : ids[index - 1];
    return !isZeroWord(id) && (before === undefined || id > before);
  });

/**
 * A grant's scope as the chain takes it (chain-tx `ptdh_ops.rs`
 * check_scope): no reserved flag; UNLIMITED alone; no list beside the flag
 * that covers all of it (REP and categories, wave REP and waves, all
 * decisions and waves or decisions); not empty; at most maxScopeItems ids
 * in all, each list ascending with no zero id, and no category of all ones.
 */
function scopeOf(value: unknown): NetworkProxyTdhScope {
  const scope = struct(value, SCOPE_FIELDS);
  const flags = Number(uint(scope["flags"], 8));
  const ids = (name: (typeof SCOPE_FIELDS)[number]): Hex[] =>
    list(scope[name]).map((id) => word(id));
  const categories = ids("categories");
  const repWaves = ids("repWaves");
  const waves = ids("waves");
  const decisions = ids("decisions");
  const count =
    categories.length + repWaves.length + waves.length + decisions.length;
  const has = (flag: number): boolean => (flags & flag) !== 0;
  const ok =
    (flags & SCOPE_FLAG.RESERVED) === 0 &&
    !(
      has(SCOPE_FLAG.UNLIMITED) &&
      (flags !== SCOPE_FLAG.UNLIMITED || count > 0)
    ) &&
    !(has(SCOPE_FLAG.REP) && categories.length > 0) &&
    !(has(SCOPE_FLAG.WAVE_REP) && repWaves.length > 0) &&
    !(has(SCOPE_FLAG.DECISIONS) && waves.length + decisions.length > 0) &&
    (flags !== 0 || count > 0) &&
    count <= NETWORK_PROXY_TDH.maxScopeItems &&
    [categories, repWaves, waves, decisions].every(ascending) &&
    !categories.includes(ALL_ONES);
  if (!ok) return fail();
  return { flags, categories, repWaves, waves, decisions };
}

/**
 * A grant's holders: 1 to maxHolders (maxHoldersWithWallets once any is a
 * wallet), each an identity (a non-zero id other than the grantor's) or a
 * wallet (a non-zero address word other than the signing wallet's), none
 * named twice. Their amounts come later.
 */
function holdersOf(
  value: unknown,
  principal: Hex,
  wallet: Address
): Omit<NetworkProxyTdhHolder, "amount">[] {
  const holders = list(value).map((entry) => {
    const holder = struct(entry, ["kind", "id"]);
    const kind = uint(holder["kind"], 8);
    const id = word(holder["id"]);
    if (isZeroWord(id)) return fail();
    if (kind === HOLDER_IDENTITY) {
      return id === principal ? fail() : { kind: "identity" as const, id };
    }
    const address: Hex = `0x${id.slice(ADDRESS_WORD_PREFIX.length)}`;
    if (
      kind !== HOLDER_WALLET ||
      !id.startsWith(ADDRESS_WORD_PREFIX) ||
      address === wallet.toLowerCase()
    ) {
      return fail();
    }
    return { kind: "wallet" as const, id: address };
  });
  const most = holders.some((holder) => holder.kind === "wallet")
    ? NETWORK_PROXY_TDH.maxHoldersWithWallets
    : NETWORK_PROXY_TDH.maxHolders;
  const named = new Set(holders.map((holder) => `${holder.kind}:${holder.id}`));
  if (
    holders.length === 0 ||
    holders.length > most ||
    named.size !== holders.length
  ) {
    return fail();
  }
  return holders;
}

/**
 * A grant's end day: a uint32 day number. With the page's clock, also from
 * tomorrow to 366 days ahead (UTC): the chain takes 2 to 366 days after the
 * TDH day in force, which is today or yesterday.
 */
function endDayOf(value: unknown, nowMs: number | null, minDays = 1n): number {
  const endDay = uint(value, 32);
  const today = nowMs === null ? null : BigInt(Math.floor(nowMs / DAY_MS));
  const ok =
    endDay >= 1n &&
    (today === null ||
      (endDay >= today + minDays &&
        endDay <= today + BigInt(NETWORK_PROXY_TDH.maxEndDays)));
  return ok ? Number(endDay) : fail();
}

/**
 * PTDH_GRANT (0x0801) as `ptdhGrantRequest` drafts it: the identity
 * (principal p, never zero) grants proxy TDH to each holder, signed by one
 * of its wallets. One amount for every holder, or one each, each from
 * minAmount to the largest uint64. The 6529 Network checks the end day
 * against the TDH day in force and that no holder is another of the
 * grantor's wallets.
 */
export function ptdhGrant(
  body: Json,
  header: NetworkHeader,
  wallet: Address,
  nowMs: number | null
): BodyResult {
  const principal = header.principal ?? fail();
  const scope = scopeOf(body["scope"]);
  const endDay = endDayOf(body["endDay"], nowMs);
  const named = holdersOf(body["grantees"], principal, wallet);
  const amounts = list(body["amounts"]).map((amount) =>
    uint(amount, UINT64_BITS)
  );
  if (
    (amounts.length !== 1 && amounts.length !== named.length) ||
    amounts.some((amount) => amount < NETWORK_PROXY_TDH.minAmount)
  ) {
    return fail();
  }
  const holders = named.map((holder, index) => ({
    ...holder,
    amount: amounts[amounts.length === 1 ? 0 : index] ?? fail(),
  }));
  const proxyTdh = { kind: "grant", holders, scope, endDay } as const;
  const [only] = holders;
  if (holders.length === 1 && only !== undefined) {
    return {
      title:
        only.kind === "identity" ? "PtdhGrant.identity" : "PtdhGrant.wallet",
      summary: { amount: only.amount.toString(), holder: only.id },
      proxyTdh,
    };
  }
  return {
    title: "PtdhGrant.many",
    summary: { holders: String(holders.length) },
    proxyTdh,
  };
}

/**
 * PTDH_REVOKE (0x0802) as `ptdhRevokeRequest` drafts it: 1 to maxGrantIds
 * grant ids, each non-zero, ascending and named once. The grantor's
 * identity ends grants it made, a holder's identity grants it holds, and a
 * wallet that holds grants on its own signs with principal zero. The 6529
 * Network checks that each grant is live and that the signer may end it.
 */
export function ptdhRevoke(body: Json): BodyResult {
  const grantIds = list(body["grantIds"]).map((id) => word(id));
  const [only] = grantIds;
  if (
    only === undefined ||
    grantIds.length > NETWORK_PROXY_TDH.maxGrantIds ||
    !ascending(grantIds)
  ) {
    return fail();
  }
  const proxyTdh = { kind: "end", grantIds } as const;
  return grantIds.length === 1
    ? { title: "PtdhRevoke.one", summary: { grant: only }, proxyTdh }
    : {
        title: "PtdhRevoke",
        summary: { grants: String(grantIds.length) },
        proxyTdh,
      };
}

function grantIdOf(body: Json): Hex {
  const id = word(body["grantId"]);
  return isZeroWord(id) ? fail() : id;
}

/** Either party may shorten a grant. Only its creator can extend it.
 * A new end day can be one day after the network's current TDH day,
 * which may still be yesterday in UTC. */
export function ptdhEndSet(body: Json, nowMs: number | null): BodyResult {
  const grantId = grantIdOf(body);
  const endDay = endDayOf(body["endDay"], nowMs, 0n);
  return {
    title: "PtdhEndSet",
    summary: { grant: grantId },
    proxyTdh: { kind: "expiry", grantId, endDay },
  };
}

const PROXY_TITLES = {
  "RatingSet.nic": "PtdhRate.nic",
  "RatingSet.rep": "PtdhRate.rep",
  "RatingSet.waveRep": "PtdhRate.waveRep",
  "RatingSet.waveRepNoCategory": "PtdhRate.waveRepNoCategory",
} as const;

/** Proxy ratings have the same target and category rules as direct ratings.
 * The network checks the grant, its scope and the grantor's rating budget. */
export function ptdhRate(body: Json, principal: Hex | null): BodyResult {
  const grantId = grantIdOf(body);
  const rating = ratingSet(body, principal);
  const value = int64(body["value"]);
  if (
    value < BigInt(Number.MIN_SAFE_INTEGER) ||
    value > BigInt(Number.MAX_SAFE_INTEGER)
  )
    return fail();
  return {
    title: PROXY_TITLES[rating.title],
    summary: rating.summary,
    proxyTdh: { kind: "rate", grantId, target: word(body["target"]) },
  };
}
