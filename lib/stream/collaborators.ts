import { DENOMINATOR as SHARE_DENOMINATOR, type Payee } from "@6529-collections/stream-sdk";
import { getAddress, isAddress, isAddressEqual, zeroAddress, type Address } from "viem";

import { CreateRunError } from "./createErrors";

/**
 * Collaborators and splits on a work: who is credited and who is paid what,
 * from the create form. The item rules the package registry applies at the
 * start of the sale are the SDK's `itemProblems`; the registry's `preview`
 * checks them on chain too.
 */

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

