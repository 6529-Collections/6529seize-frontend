import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import type { Hex } from "viem";
import { GRANT_SCOPE_FLAG, type GrantScope } from "@/lib/chain/codec/ops";
import { normalizeHandle } from "@/lib/chain-identity/identityOps";
import type { PtdhGrant, PtdhHolder, PtdhScope } from "./gateway";
import { PTDH_END_DAYS } from "./ops";

/**
 * The rules the Grant proxy TDH form and Change when a proxy ends check
 * before a wallet is asked to sign, ported from the validator's own screens
 * (node-ui `ptdh.js`: scopeBody, familiesOf, lendRoom, narrowOf, tooMany,
 * endRange, parseTdh). The chain refuses a grant past them only after it
 * has charged the fee.
 */

/** What a grant covers, one kind at a time, narrow kinds first. */
export type PtdhScopeKind =
  | "wave"
  | "decision"
  | "rep"
  | "nic"
  | "waveRep"
  | "votes"
  | "everything";

export const PTDH_SCOPE_KINDS_FIRST: readonly PtdhScopeKind[] = [
  "wave",
  "decision",
  "rep",
  "nic",
  "waveRep",
];
export const PTDH_SCOPE_KINDS_MORE: readonly PtdhScopeKind[] = [
  "votes",
  "everything",
];

/** The kinds that name one wave or one decision. */
export const scopeKindNamesObject = (
  kind: PtdhScopeKind | null
): kind is "wave" | "decision" => kind === "wave" || kind === "decision";

/** maxGrantsPerGrantor (0x0681) and maxNarrowScopes (0x0683). */
const MAX_GRANTS = 4096;
const MAX_NARROW = 64;
const UINT64_MAX = (1n << 64n) - 1n;
const DAY_MS = 86_400_000;

const EMPTY_SCOPE: GrantScope = {
  flags: 0,
  categories: [],
  repWaves: [],
  waves: [],
  decisions: [],
};

/**
 * A kind's GrantScope: one wave's decisions or one decision (`id`), REP in
 * any category, NIC, wave REP in any wave, votes in every wave decision,
 * or everything. Null for a wave or a decision without its id.
 */
export function scopeOfKind(
  kind: PtdhScopeKind,
  id: Hex | null = null
): GrantScope | null {
  switch (kind) {
    case "wave":
      return id === null
        ? null
        : { ...EMPTY_SCOPE, waves: [id.toLowerCase() as Hex] };
    case "decision":
      return id === null
        ? null
        : { ...EMPTY_SCOPE, decisions: [id.toLowerCase() as Hex] };
    case "rep":
      return { ...EMPTY_SCOPE, flags: GRANT_SCOPE_FLAG.REP };
    case "nic":
      return { ...EMPTY_SCOPE, flags: GRANT_SCOPE_FLAG.NIC };
    case "waveRep":
      return { ...EMPTY_SCOPE, flags: GRANT_SCOPE_FLAG.WAVE_REP };
    case "votes":
      return { ...EMPTY_SCOPE, flags: GRANT_SCOPE_FLAG.DECISIONS };
    case "everything":
      return { ...EMPTY_SCOPE, flags: GRANT_SCOPE_FLAG.UNLIMITED };
  }
}

const has = (scope: GrantScope, flag: number): boolean =>
  (scope.flags & flag) !== 0;

/** The families a scope counts in (P65 2): REP, NIC, wave REP, decisions. */
export function familiesOfScope(scope: GrantScope): PtdhScope["families"] {
  const all = has(scope, GRANT_SCOPE_FLAG.UNLIMITED);
  return {
    rep: all || has(scope, GRANT_SCOPE_FLAG.REP) || scope.categories.length > 0,
    nic: all || has(scope, GRANT_SCOPE_FLAG.NIC),
    waveRep:
      all || has(scope, GRANT_SCOPE_FLAG.WAVE_REP) || scope.repWaves.length > 0,
    decisions:
      all ||
      has(scope, GRANT_SCOPE_FLAG.DECISIONS) ||
      scope.waves.length > 0 ||
      scope.decisions.length > 0,
  };
}

/** A scope being chosen in the form the network reads one, for its words. */
export function scopeViewOf(scope: GrantScope): PtdhScope {
  return {
    scopeId: `0x${"00".repeat(32)}`,
    flags: scope.flags,
    unlimited: has(scope, GRANT_SCOPE_FLAG.UNLIMITED),
    nic: has(scope, GRANT_SCOPE_FLAG.NIC),
    repAnyCategory: has(scope, GRANT_SCOPE_FLAG.REP),
    repCategories: scope.categories.map((id) => ({ id, name: null })),
    waveRepAnyWave: has(scope, GRANT_SCOPE_FLAG.WAVE_REP),
    waveRepWaves: scope.repWaves,
    allDecisions: has(scope, GRANT_SCOPE_FLAG.DECISIONS),
    waves: scope.waves,
    decisions: scope.decisions,
    families: familiesOfScope(scope),
  };
}

const amountOf = (value: string | number | undefined): bigint => {
  try {
    return value === undefined ? 0n : BigInt(value);
  } catch {
    return 0n;
  }
};

const lower = (value: string): string => value.toLowerCase();

/**
 * narrow(d) of P65 4 for the scope's decision keys, the largest over them,
 * from the grants the identity made (their amounts and held amounts). For
 * every wave decision or everything, the largest narrow total, never above
 * the chain's own bound `peak`; for a wave, its key plus the largest
 * decision key; for a decision, the largest wave key plus its own. An upper
 * bound throughout.
 */
function narrowOf(
  scope: GrantScope,
  granted: readonly PtdhGrant[],
  peak: bigint
): bigint {
  const waves = new Map<string, bigint>();
  const decisions = new Map<string, bigint>();
  const add = (map: Map<string, bigint>, key: string, value: bigint) =>
    map.set(key, (map.get(key) ?? 0n) + value);
  for (const grant of granted) {
    const { scope: held } = grant;
    if (held.unlimited || held.allDecisions || grant.votesEnded) {
      continue;
    }
    const value = amountOf(grant.amount) + amountOf(grant.held);
    if (value === 0n) {
      continue;
    }
    held.waves.forEach((wave) => add(waves, lower(wave), value));
    held.decisions.forEach((decision) =>
      add(decisions, lower(decision), value)
    );
  }
  const largest = (map: Map<string, bigint>): bigint =>
    [...map.values()].reduce(
      (most, value) => (value > most ? value : most),
      0n
    );
  if (!familiesOfScope(scope).decisions) {
    return 0n;
  }
  const wide =
    has(scope, GRANT_SCOPE_FLAG.UNLIMITED) ||
    has(scope, GRANT_SCOPE_FLAG.DECISIONS);
  if (wide) {
    const total = largest(waves) + largest(decisions);
    return total < peak ? total : peak;
  }
  let most = 0n;
  for (const wave of scope.waves) {
    const total = (waves.get(lower(wave)) ?? 0n) + largest(decisions);
    most = total > most ? total : most;
  }
  for (const decision of scope.decisions) {
    const total = largest(waves) + (decisions.get(lower(decision)) ?? 0n);
    most = total > most ? total : most;
  }
  return most;
}

/** What the granting identity gives in its own name, by family. */
export interface PtdhOwnSpent {
  readonly rep: bigint;
  readonly nic: bigint;
  readonly waveRep: bigint;
}

/**
 * The most TDH a new grant of `scope` can carry for all its proxies
 * together, by P65 4's caps: the identity's TDH (`cap`), less what it
 * grants already and, for ratings, what it gives in its own name. Never
 * below 0.
 */
export function grantRoom(
  scope: GrantScope,
  input: {
    readonly cap: bigint;
    readonly holder: PtdhHolder;
    readonly spent: PtdhOwnSpent;
    readonly granted: readonly PtdhGrant[];
  }
): bigint {
  const families = familiesOfScope(scope);
  const { gave } = input.holder;
  const left = (spent: bigint, used: string, out: string): bigint =>
    input.cap - (spent - amountOf(used)) - amountOf(out);
  const room: bigint[] = [];
  if (families.rep) {
    room.push(left(input.spent.rep, gave.used.rep, gave.rep));
  }
  if (families.nic) {
    room.push(left(input.spent.nic, gave.used.nic, gave.nic));
  }
  if (families.waveRep) {
    room.push(left(input.spent.waveRep, gave.used.waveRep, gave.waveRep));
  }
  if (families.decisions) {
    const wide =
      amountOf(gave.unlimited) +
      amountOf(gave.unlimitedHeld) +
      amountOf(gave.allDecisions) +
      amountOf(gave.allDecisionsHeld);
    room.push(
      input.cap -
        wide -
        narrowOf(scope, input.granted, amountOf(gave.decisionPeak))
    );
  }
  const most = room.reduce(
    (least, value) => (value < least ? value : least),
    input.cap
  );
  return most < 0n ? 0n : most;
}

/**
 * Why the chain would refuse a new grant as one too many (0x280B), or
 * null: grants past maxGrantsPerGrantor, or waves and decisions named past
 * maxNarrowScopes across the grants that still count.
 */
export function tooManyOf(
  scope: GrantScope,
  holder: PtdhHolder,
  granted: readonly PtdhGrant[],
  count: number
):
  | { readonly kind: "grants"; readonly have: number; readonly most: number }
  | { readonly kind: "narrow"; readonly have: number; readonly most: number }
  | null {
  const { gave } = holder;
  if (gave.grants + count > MAX_GRANTS) {
    return { kind: "grants", have: gave.grants, most: MAX_GRANTS };
  }
  const fresh = [...scope.waves, ...scope.decisions].map(lower);
  if (fresh.length === 0) {
    return null;
  }
  const named = new Set<string>();
  for (const grant of granted) {
    const counts =
      !grant.votesEnded &&
      (amountOf(grant.amount) > 0n || amountOf(grant.held) > 0n);
    if (counts) {
      [...grant.scope.waves, ...grant.scope.decisions].forEach((key) =>
        named.add(lower(key))
      );
    }
  }
  const adds = fresh.filter((key) => !named.has(key)).length;
  return adds > 0 && gave.narrowKeys + adds > MAX_NARROW
    ? { kind: "narrow", have: gave.narrowKeys, most: MAX_NARROW }
    : null;
}

/**
 * The end days a change may set on TDH day `tdhDay`: a new grant's from 3
 * to 366 days ahead, a new end date's from 2. Each is one day more than the
 * chain takes, so a TDH day that turns while the wallet signs never makes
 * the chain refuse it and keep its fee. The proxy's new date only makes
 * the grant end sooner: at most a day before its end now (`endNow`).
 */
export function endRangeOf(
  tdhDay: number,
  kind: "grant" | "endSet",
  endNow: number | null = null
): { readonly least: number; readonly most: number } {
  const least =
    tdhDay +
    (kind === "grant" ? PTDH_END_DAYS.grantLeast : PTDH_END_DAYS.endSetLeast) +
    1;
  const most = tdhDay + PTDH_END_DAYS.most;
  return {
    least,
    most: endNow !== null && endNow - 1 < most ? endNow - 1 : most,
  };
}

/** A TDH day as a date input writes it: yyyy-mm-dd. */
export function dateOfDay(day: number): string {
  const date = new Date(day * DAY_MS);
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : "";
}

/** A date input's yyyy-mm-dd as a TDH day, or null. */
export function dayOfDate(text: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return null;
  }
  const ms = Date.parse(`${text}T00:00:00Z`);
  return Number.isFinite(ms) && dateOfDay(ms / DAY_MS) === text
    ? ms / DAY_MS
    : null;
}

/** An amount of TDH as typed: a whole number, localized grouping allowed. */
export function parseTdhAmount(
  text: string,
  locale: SupportedLocale = DEFAULT_LOCALE
):
  | { readonly value: bigint }
  | { readonly problem: "empty" | "format" | "least" | "most" } {
  const typed = text.trim();
  if (typed === "") {
    return { problem: "empty" };
  }
  const separator = new Intl.NumberFormat(locale)
    .formatToParts(10000)
    .find((part) => part.type === "group")?.value;
  const groups = separator ? typed.split(separator) : [typed];
  if (
    !groups.every((part, index) => {
      if (groups.length === 1) return /^\d+$/.test(part);
      return index === 0 ? /^\d{1,3}$/.test(part) : /^\d{3}$/.test(part);
    })
  ) {
    return { problem: "format" };
  }
  const value = BigInt(groups.join(""));
  if (value < 1n) {
    return { problem: "least" };
  }
  return value > UINT64_MAX ? { problem: "most" } : { value };
}

/** Who the form names: a wallet by its address, or an identity by handle. */
export function recipientOf(
  text: string
):
  | { readonly kind: "wallet"; readonly wallet: Hex }
  | { readonly kind: "handle"; readonly handle: string }
  | { readonly kind: "invalid" }
  | null {
  const typed = text.trim();
  if (typed === "") {
    return null;
  }
  if (/^0x[0-9a-fA-F]{40}$/.test(typed)) {
    return { kind: "wallet", wallet: lower(typed) as Hex };
  }
  const handle = normalizeHandle(typed.replace(/^@/, ""));
  return handle === null ? { kind: "invalid" } : { kind: "handle", handle };
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const CHAIN_ID = /^0x[0-9a-f]{64}$/i;

/**
 * A wave or a decision as typed: its 6529.io link or UUID, or its id on
 * the 6529 Network. Null when the text names neither.
 */
export function objectRefOf(text: string): string | null {
  const typed = text.trim();
  if (CHAIN_ID.test(typed)) {
    return lower(typed);
  }
  return UUID.exec(typed)?.[0]?.toLowerCase() ?? null;
}
