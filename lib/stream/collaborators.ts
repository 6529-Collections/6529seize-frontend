import { getAddress, isAddress, isAddressEqual, zeroAddress, type Address } from "viem";

import { CreateRunError } from "./createErrors";
import type { PackageItem } from "./item";

/**
 * Collaborators and splits on a curated work: who is credited, who is paid
 * what, and the item rules the package registry applies at the start of the
 * sale. Same names and rules as the SDK (`itemProblems` in 6529-stream-sdk
 * `src/items.ts`); the registry's `preview` checks them on chain too.
 */

/** Shares are out of 100,000. */
const SHARE_DENOMINATOR = 100_000;
/** The most parties one item names (Limits.MAX_PARTIES). */
const MAX_PARTIES = 16;
const PARTY_ROLE = { ARTIST: 0, COLLABORATOR: 1 } as const;

type Payee = PackageItem["payees"][number];

export interface CollaboratorDraft {
  /** The collaborator's wallet, typed by the lead. */
  readonly address: string;
  /** Their share of the artist portion in percent, as typed. */
  readonly percent: string;
}

/** A percent typed as up to three decimals, as a share out of 100,000, or null. */
export function parseShare(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  const [whole = "", fraction = "", ...rest] = trimmed.split(".");
  const digits = (part: string) => [...part].every((character) => character >= "0" && character <= "9");
  if (rest.length > 0 || whole === "" || !digits(whole) || !digits(fraction) || fraction.length > 3) return null;
  if (trimmed.includes(".") && fraction === "") return null;
  const share = Math.round(Number(trimmed) * 1000);
  return share > 0 && share < SHARE_DENOMINATOR ? share : null;
}

/**
 * The collaborators and payees of an item: the lead is paid through its
 * account (by artist ID) and keeps what the collaborators do not take; each
 * collaborator is a party and is paid at its own address. Null for an invalid
 * address or share, a repeated address, the lead's own address, or shares that
 * take everything from the lead.
 */
export function splitOf(args: {
  readonly lead: Address;
  readonly leadArtistId: bigint;
  readonly collaborators: readonly CollaboratorDraft[];
}): { collaborators: Address[]; payees: Payee[] } | null {
  const collaborators: Address[] = [];
  const payees: Payee[] = [];
  let taken = 0;
  for (const entry of args.collaborators) {
    const share = parseShare(entry.percent);
    const typed = entry.address.trim();
    if (share === null || !isAddress(typed)) return null;
    const account = getAddress(typed);
    if (isAddressEqual(account, args.lead) || collaborators.some((other) => isAddressEqual(other, account))) return null;
    collaborators.push(account);
    payees.push({ artistId: 0n, account, share });
    taken += share;
  }
  if (taken >= SHARE_DENOMINATOR) return null;
  payees.push({ artistId: args.leadArtistId, account: zeroAddress, share: SHARE_DENOMINATOR - taken });
  return { collaborators, payees };
}

interface ItemProblem {
  readonly rule:
    | "PARTIES"
    | "LEAD_ARTIST_ROLE"
    | "PARTY_TWICE"
    | "PAYEE_COUNT"
    | "PAYEE_NAMED_ONE_WAY"
    | "PAYEE_SHARE_ZERO"
    | "PAYEE_ORDER"
    | "PAYEE_IS_LEAD_ADDRESS"
    | "PAYEE_NOT_A_PARTY"
    | "SHARES_TOTAL";
}

/**
 * The party and payee rules of a curated item that can be checked without the
 * chain (PackageRegistry `_checkParties` and Splits' payee order). An item that
 * breaks one is approved and accepted all the same and refused only when its
 * sale starts, after every party signed; so it is checked before anyone signs.
 */
export function itemProblems(item: Pick<PackageItem, "parties" | "payees">): ItemProblem[] {
  const problems: ItemProblem[] = [];
  const { parties, payees } = item;
  const lead = parties[0]?.account;
  if (parties.length === 0 || parties.length > MAX_PARTIES) problems.push({ rule: "PARTIES" });
  if (parties[0] && parties[0].role !== PARTY_ROLE.ARTIST) problems.push({ rule: "LEAD_ARTIST_ROLE" });
  if (new Set(parties.map((party) => party.account.toLowerCase())).size !== parties.length) problems.push({ rule: "PARTY_TWICE" });
  if (payees.length === 0 || payees.length > parties.length) problems.push({ rule: "PAYEE_COUNT" });
  payees.forEach((payee, index) => {
    const byAddress = payee.artistId === 0n;
    if (byAddress === isAddressEqual(payee.account, zeroAddress)) problems.push({ rule: "PAYEE_NAMED_ONE_WAY" });
    if (payee.share <= 0) problems.push({ rule: "PAYEE_SHARE_ZERO" });
    const previous = payees[index - 1];
    if (
      previous &&
      !(payee.artistId > previous.artistId || (payee.artistId === previous.artistId && BigInt(payee.account) > BigInt(previous.account)))
    ) {
      problems.push({ rule: "PAYEE_ORDER" });
    }
    if (byAddress && lead && isAddressEqual(payee.account, lead)) problems.push({ rule: "PAYEE_IS_LEAD_ADDRESS" });
    if (byAddress && !isAddressEqual(payee.account, zeroAddress) && !parties.some((party) => isAddressEqual(party.account, payee.account))) {
      problems.push({ rule: "PAYEE_NOT_A_PARTY" });
    }
  });
  if (payees.reduce((sum, payee) => sum + payee.share, 0) !== SHARE_DENOMINATOR) problems.push({ rule: "SHARES_TOTAL" });
  return problems;
}

/** A credited collaborator and its share of the artist portion (out of 100,000), paid at its address. */
export interface Collaborator {
  readonly account: Address;
  readonly share: number;
}

/**
 * The parties and payees for a work with collaborators: each collaborator is a
 * party paid at its address, the lead keeps the rest through its account.
 * Nothing extra for a work by one artist (the item builder's default).
 */
export function splitDraft(leadArtistId: bigint, collaborators: readonly Collaborator[] | undefined) {
  if (!collaborators || collaborators.length === 0) return {};
  const taken = collaborators.reduce((sum, entry) => sum + entry.share, 0);
  if (taken >= SHARE_DENOMINATOR) throw new CreateRunError("invalidSplit", "the collaborators' shares leave the artist nothing");
  return {
    collaborators: collaborators.map((entry) => entry.account),
    payees: [
      ...collaborators.map((entry) => ({ artistId: 0n, account: entry.account, share: entry.share })),
      { artistId: leadArtistId, account: zeroAddress, share: SHARE_DENOMINATOR - taken },
    ],
  };
}

