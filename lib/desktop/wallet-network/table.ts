/**
 * 6529 Network signatures for 6529 Desktop: the operations a browser
 * wallet may sign through forwarding, and the canonical form of that table.
 *
 * Only operations the website signs with the connected wallet are listed
 * (rc.6 adds SettlementRequest, which counts a decision's due result,
 * BalanceTransfer, the move of $fake6529 from the wallet to its identity,
 * IdentityRemove, a wallet leaving its identity, IdentityJoin, the
 * identity's wallet signing first to add another wallet, DelegationSet
 * and DelegationRevoke, the Delegation Center on the 6529 Network,
 * WavePolicyReplace, a moved wave's settings that live in its document, and
 * PolicyCancel, the cancel of one of the identity's waiting changes; then
 * SubmissionEdit, the author's edit of an entry in its first 15 minutes,
 * from rule version 17; then WavePauseSet, WavePauseRemove and
 * DecisionArchive, a wave manager pausing, resuming and archiving a
 * decision; then GroupCreate, GroupReplace, ModerationDecide and WaveCreate,
 * and proxy TDH grants, revocations, expiry changes and ratings);
 * everything else (other transfers, the joining wallet's own signature,
 * other cancels, a wave's groups or controller, decision settings)
 * continues in the browser. 6529 Desktop keeps the same
 * table
 * and reports the SHA-256 of its canonical JSON as `networkSignatures` in
 * its capabilities; the website forwards these requests only when the two
 * are equal.
 */

import { sha256, type Hex } from "viem";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";
import { canonicalJson } from "@/lib/desktop/wallet-transactions/hash";
import { NETWORK_SETTLE_LANES } from "./rules";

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
  "BalanceTransfer",
  "IdentityRemove",
  "IdentityJoin",
  "DelegationSet",
  "DelegationRevoke",
  "WavePolicyReplace",
  "PolicyCancel",
  "SubmissionEdit",
  "WavePauseSet",
  "WavePauseRemove",
  "DecisionArchive",
  "GroupCreate",
  "GroupReplace",
  "ModerationDecide",
  "WaveCreate",
  "PtdhGrant",
  "PtdhRevoke",
  "PtdhEndSet",
  "PtdhRate",
] as const;

export type NetworkOperation = (typeof NETWORK_OPERATIONS)[number];

/**
 * The nonce lane each of these operations signs on: the lane the website
 * drafts it on, and no other. A transfer and a wallet leaving take lane 0,
 * so neither takes the nonce of a held join (lane 1), a settle (lanes 1 and
 * 4 to 7) or a recovery, stop or lock (lanes 8 to 15). A join takes lane 1,
 * where the website holds it (`joins.ts`) while the other wallet signs. The
 * cancel of a waiting change takes lane 0, where the identity page drafts
 * it (`controlChanges.ts`), and so do a decision's pause, resume and archive
 * (`decisionAdminWriters.ts`). Making or changing a group,
 * disqualifying an entry and making a wave and proxy TDH changes take lane 0 too.
 * The table hash covers these lanes.
 */
export const NETWORK_OPERATION_LANES: Readonly<
  Partial<Record<NetworkOperation, number>>
> = {
  BalanceTransfer: 0,
  IdentityRemove: 0,
  IdentityJoin: 1,
  DelegationSet: 0,
  DelegationRevoke: 0,
  WavePolicyReplace: 0,
  PolicyCancel: 0,
  WavePauseSet: 0,
  WavePauseRemove: 0,
  DecisionArchive: 0,
  GroupCreate: 0,
  GroupReplace: 0,
  ModerationDecide: 0,
  WaveCreate: 0,
  // Proxy TDH: the lane `lib/chain-ptdh/ops.ts` drafts each on (none set: 0).
  PtdhGrant: 0,
  PtdhRevoke: 0,
  PtdhEndSet: 0,
  PtdhRate: 0,
};

/**
 * The delegations the browser page signs, as the Delegation Center on the
 * 6529 Network writes them (`ChainDelegations.tsx`): its collections (any
 * collection, The Memes, Meme Lab, 6529 Gradient) and use cases (1 to 17,
 * primary address 997, delegation management 998), lower case. The
 * high-impact use cases (all, minting, airdrops, voting and governance,
 * manage access, mint to address, primary address, delegation management)
 * get a warning on the page. An expiry is 0
 * (never) or a time in seconds up to `maxExpiry` (the year 3000, the
 * NFTDelegation "never" the transaction rules use). A revoke may name any
 * collection and use cases 1 to 998, so imported records can be revoked.
 * Part of the canonical table.
 */
export const NETWORK_DELEGATION = {
  collections: [
    "0x8888888888888888888888888888888888888888",
    "0x33fd426905f149f8376e227d0c9d3340aad17af1",
    "0x4db52a61dc491e15a2f78f5ac001c14ffe3568cb",
    "0x0c58ef43ff3032005e472cb5709f8908acb00205",
  ],
  useCases: [...Array.from({ length: 17 }, (_, index) => index + 1), 997, 998],
  highImpactUseCases: [1, 2, 3, 4, 16, 17, 997, 998],
  maxExpiry: 64_060_588_800n,
  maxRevokeUseCase: 998,
} as const;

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
  /**
   * The most $fake6529 one transfer moves: 10,000. A cap on what one
   * signature can move; the browser page also checks that the identity it
   * goes to is the one this wallet belongs to.
   */
  transferCap: 10_000n * UNIT,
} as const;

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
    opLanes: { ...NETWORK_OPERATION_LANES },
    delegation: {
      collections: [...NETWORK_DELEGATION.collections],
      useCases: [...NETWORK_DELEGATION.useCases],
      highImpactUseCases: [...NETWORK_DELEGATION.highImpactUseCases],
      maxExpiry: NETWORK_DELEGATION.maxExpiry.toString(),
      maxRevokeUseCase: NETWORK_DELEGATION.maxRevokeUseCase,
    },
  };
}

/** Canonical JSON: keys sorted at every level, arrays in order. */
export const canonicalNetworkJson = (networkId: Hex): string =>
  canonicalJson(networkTable(networkId));

/** SHA-256 of the canonical JSON (64 lower-case hex). */
export const walletNetworkHash = (networkId: Hex): string =>
  sha256(new TextEncoder().encode(canonicalNetworkJson(networkId))).slice(2);
