/**
 * 6529 Network signatures for 6529 Desktop: the operations a browser
 * wallet may sign through forwarding, and the canonical form of that table.
 *
 * Only operations the website signs with the connected wallet are listed
 * (rc.6 adds SettlementRequest, the Settle result button's count of a
 * decision's due result); everything else (transfers, joining wallets,
 * delegations, wave and group settings) continues in the browser. 6529 Desktop keeps the same table and
 * reports the SHA-256 of its canonical JSON as `networkSignatures` in its
 * capabilities; the website forwards these requests only when the two are
 * equal.
 */

import { sha256, type Hex } from "viem";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";
import { canonicalJson } from "@/lib/desktop/wallet-transactions/hash";

/** Format version of the canonical table. */
const NETWORK_TABLE_VERSION = 1;

export const NETWORK_DOMAIN_NAME = "6529 Network";
export const NETWORK_DOMAIN_VERSION = "1";

/** The operations (EIP-712 primary types) forwarded, with a header. */
export const NETWORK_OPERATIONS = [
  "IdentityCreate",
  "HandleClaim",
  "ProfileReplace",
  "RatingSet",
  "CapabilityGrant",
  "CapabilityRevoke",
  "VoteSet",
  "PollBallotSet",
  "SubmissionCreate",
  "SubmissionWithdraw",
  "SettlementRequest",
] as const;

export type NetworkOperation = (typeof NETWORK_OPERATIONS)[number];

/** A later profile document's signature (no header), as `profileDoc.ts`. */
export const PROFILE_DOCUMENT = "ProfileDocument";
const PROFILE_DOCUMENT_FIELDS = [
  { name: "principal", type: "bytes32" },
  { name: "version", type: "uint32" },
  { name: "docHash", type: "bytes32" },
] as const;

/** Operation codes a session-key grant may list (PROFILE_REPLACE, VOTE_SET, POLL_BALLOT_SET, RATING_SET). */
export const NETWORK_GRANT_OPS = [0x0102, 0x0606, 0x0608, 0x0701] as const;

/**
 * $fake6529, the token 6529 Network fees are paid in: `DerivedId(0, 1,
 * ASSET)` (chain spec P61 1.6, `ASSET_FAKE6529`), the network's
 * `currencyAsset` today. A session key's fee budget must name it, so the
 * amount the page shows as $fake6529 is $fake6529.
 */
export const NETWORK_FEE_ASSET: Hex =
  "0x805b35235135136ad5839eac3681ad25542413fad4eb1b6d19e9f491d047872e";

const UNIT = 10n ** 18n;

/** Bounds every forwarded operation must keep. */
export const NETWORK_LIMITS = {
  /** The most fee one signature allows: 10 $fake6529. */
  maxFee: 10n * UNIT,
  /** The most work a transaction carries, in RU. */
  maxWork: 6_000_000n,
  /** The longest header window the chain takes. */
  maxValidityMs: 86_400_000n,
  maxNonceLane: 15n,
  /** A session key's grant ends at most this long after its transaction. */
  grantLifetimeMs: 31n * 86_400_000n,
  /**
   * A session key's fee budget: at most 100 $fake6529. The website asks for
   * 400 times the grant's own fee, about 5 $fake6529 at the floor fees.
   */
  grantFeeBudget: 100n * UNIT,
  /** RATING_SET's own bound on REP and NIC budgets (2^59). */
  grantRatingBudget: 1n << 59n,
} as const;

/**
 * The nonce lanes a settle (SETTLEMENT_REQUEST) signs on, indexed by
 * keccak256 of the decision id's 32 bytes mod 5: lane 0 carries money, and
 * from rule version 9 a wallet with a policy keeps lanes 8 to 15 for its
 * recoveries, stops and locks. Every settle client uses this set.
 */
export const NETWORK_SETTLE_LANES = [1, 4, 5, 6, 7] as const;

/** The fee drip message, followed by the wallet's lower-case address. */
export const NETWORK_DRIP_PREFIX =
  "Send $fake6529 for fees to this wallet on the 6529 chain.\n\nWallet: ";

/** The exact types each forwarded operation is signed with. */
export function networkOperationTypes(primaryType: string): PinnedTypes | null {
  if (primaryType === PROFILE_DOCUMENT) {
    return {
      [PROFILE_DOCUMENT]: PROFILE_DOCUMENT_FIELDS.map((field) => ({
        ...field,
      })),
    };
  }
  if (!(NETWORK_OPERATIONS as readonly string[]).includes(primaryType)) {
    return null;
  }
  return pinnedTypes(primaryType);
}

/** The table as plain data, before canonical ordering. */
function networkTable(networkId: Hex) {
  const operations: Record<string, PinnedTypes> = {};
  for (const name of [...NETWORK_OPERATIONS, PROFILE_DOCUMENT]) {
    const types = networkOperationTypes(name);
    if (types !== null) operations[name] = types;
  }
  return {
    v: NETWORK_TABLE_VERSION,
    domain: {
      name: NETWORK_DOMAIN_NAME,
      version: NETWORK_DOMAIN_VERSION,
      salt: networkId.toLowerCase(),
    },
    operations,
    grantOps: [...NETWORK_GRANT_OPS],
    limits: Object.fromEntries(
      Object.entries(NETWORK_LIMITS).map(([key, value]) => [
        key,
        value.toString(),
      ])
    ),
    drip: NETWORK_DRIP_PREFIX,
    feeAsset: NETWORK_FEE_ASSET,
    settleLanes: [...NETWORK_SETTLE_LANES],
  };
}

/** Canonical JSON: keys sorted at every level, arrays in order. */
export const canonicalNetworkJson = (networkId: Hex): string =>
  canonicalJson(networkTable(networkId));

/** SHA-256 of the canonical JSON (64 lower-case hex). */
export const walletNetworkHash = (networkId: Hex): string =>
  sha256(new TextEncoder().encode(canonicalNetworkJson(networkId))).slice(2);
