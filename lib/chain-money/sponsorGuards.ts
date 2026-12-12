import type { Hex } from "viem";

import { sortSetEntries } from "@/lib/chain/codec/ce";
import { u16 } from "@/lib/chain/codec/schema";
import type { ChainIdentity } from "@/lib/chain-identity/gateway";
import type { OpSchema } from "@/lib/chain-transactions/opSchema";
import { checksumOk } from "@/lib/chain-transactions/send";

import { fits, type Funds } from "./funds";
import { MEMBER, MEMBER_KIND, type FeeSponsorSetBody } from "./ops";
import type { Sponsorship } from "./reads";

/**
 * Fee sponsorships: which kinds of transaction one may pay for, which of a
 * wallet's sponsorships it can end, and the refusals the chain would give
 * that the page can see first (chain-tx `sponsor.rs` and chain-exec
 * `handlers/sponsor.rs`, release 0.31.12). A sponsor pays fees only: no
 * one it pays for can move its money.
 */

/**
 * The kinds of transaction no sponsorship pays for (sponsor.rs
 * NO_SPONSOR): the claims, which pay from what they claim; keeping or
 * leaving an identity, whose fee can be waived; a sponsorship's own
 * setting and ending; and 6529 AI's paid channels.
 */
export const NOT_SPONSORED: ReadonlySet<number> = new Set([
  0x0903, // PENDING_CLAIM
  0x0905, // AWARD_CLAIM
  0x010d, // IDENTITY_KEEP
  0x010e, // IDENTITY_LEAVE
  0x0a01, // FEE_SPONSOR_SET
  0x0a02, // FEE_SPONSOR_REVOKE
  0x1010, // CHANNEL_OPEN
  0x1012, // CHANNEL_CLAIM
  0x1013, // CHANNEL_CLOSE_COOP
]);

interface SponsorableOp {
  readonly code: number;
  /** Its name as GET /v1/ops lists it, for its record's label. */
  readonly name: string;
}

/**
 * What a sponsorship can pay for now: each operation the chain runs (GET
 * /v1/ops), once, less those none pays for, by code.
 */
export function sponsorableOps(
  schemas: readonly Pick<OpSchema, "opType" | "name">[]
): SponsorableOp[] {
  const byCode = new Map<number, string>();
  for (const s of schemas) {
    if (!NOT_SPONSORED.has(s.opType) && !byCode.has(s.opType)) {
      byCode.set(s.opType, s.name);
    }
  }
  return [...byCode.entries()]
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.code - b.code);
}

/** The chain's names for the refusals the page can see coming. */
type SponsorRefusal =
  | "NOT_FOUND"
  | "NOT_AUTHORIZED_FOR_OBJECT"
  | "TARGET_INACTIVE"
  | "INSUFFICIENT_BALANCE";

const same = (a: string, b: string): boolean =>
  a.toLowerCase() === b.toLowerCase();

/**
 * FEE_SPONSOR_REVOKE of sponsorship `s` (null: the read found none) by
 * `wallet`: only its sponsor ends it, and only while it stands.
 */
export function revokeRefusal(
  s: Sponsorship | null,
  wallet: Hex
): SponsorRefusal | null {
  if (s === null) {
    return "NOT_FOUND";
  }
  return same(s.sponsor, wallet) ? null : "NOT_AUTHORIZED_FOR_OBJECT";
}

/** The sponsorships in a list that `wallet` can end: its own. */
export function endChoices(
  list: readonly Sponsorship[],
  wallet: Hex
): Sponsorship[] {
  return list.filter((s) => revokeRefusal(s, wallet) === null);
}

/**
 * An identity a sponsorship would pay for, as its read says: a person's
 * identity or a shared wallet, active or on hold. Anything else the chain
 * refuses (TARGET_INACTIVE); null when it may be named.
 */
export function beneficiaryRefusal(
  identity: Pick<ChainIdentity, "kind" | "status">
): SponsorRefusal | null {
  const kind = identity.kind.toLowerCase();
  const status = identity.status.toLowerCase();
  return (kind === "person" || kind === "shared") &&
    (status === "active" || status === "held")
    ? null
    : "TARGET_INACTIVE";
}

/**
 * FEE_SPONSOR_SET with the wallet's `funds` read: the amount set aside
 * leaves the wallet at once, after the fee. No sponsorship pays a
 * sponsorship's own fee (fee mode 3 only, sponsor.rs), so `funds.fee` is
 * the draft's maxFee.
 */
export function setRefusal(
  body: Pick<FeeSponsorSetBody, "totalCap">,
  funds: Funds
): SponsorRefusal | null {
  return fits(body.totalCap, funds) ? null : "INSUFFICIENT_BALANCE";
}

/** A beneficiary as the body holds it: an identity's id, or a wallet's word. */
interface BeneficiaryInput {
  readonly kind: "identity" | "wallet";
  /** The identity's id, or the wallet's address. */
  readonly value: Hex;
}

const ADDRESS = /^0x[0-9a-f]{40}$/;
const WORD = /^0x[0-9a-f]{64}$/;

/**
 * The body's beneficiaries in the chain's set order (kind, then value),
 * each once; a wallet as its address word. Null when one isn't an id or
 * an address, or is a mixed-case address with its checksum wrong (as
 * Send checks one).
 */
export function beneficiariesOf(
  list: readonly BeneficiaryInput[]
): FeeSponsorSetBody["beneficiaries"] | null {
  const members: { kind: number; value: Hex }[] = [];
  for (const b of list) {
    const value = b.value.toLowerCase();
    if (b.kind === "wallet" && ADDRESS.test(value) && checksumOk(b.value)) {
      members.push({
        kind: MEMBER_KIND.ADDRESS,
        value: `0x${"0".repeat(24)}${value.slice(2)}`,
      });
    } else if (b.kind === "identity" && WORD.test(value)) {
      members.push({ kind: MEMBER_KIND.IDENTITY, value: value as Hex });
    } else {
      return null;
    }
  }
  const once = new Map(members.map((m) => [`${m.kind}:${m.value}`, m]));
  return sortSetEntries(MEMBER, [...once.values()]);
}

/** The body's operations in the chain's set order: ascending, each once. */
export const opsOf = (codes: readonly number[]): number[] =>
  sortSetEntries(u16, [...new Set(codes)]);
