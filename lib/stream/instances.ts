import {
  defineInstance,
  sepoliaR10,
  signingDomains,
  type StreamGovernance,
  type StreamInstance as SdkStreamInstance,
  type StreamProtocol,
} from "@6529-collections/stream-sdk";
import type { Address } from "viem";

import {
  addresses as r9AddressesWithGate,
  record as r9Record,
  sourceCommit as r9SourceCommit,
  startBlock as r9StartBlock,
} from "./generated/r9/addresses";
import {
  addresses as r11AddressesWithGate,
  record as r11Record,
  sourceCommit as r11SourceCommit,
  startBlock as r11StartBlock,
} from "./generated/r11/addresses";
import {
  addresses as r12AddressesWithGate,
  record as r12Record,
  sourceCommit as r12SourceCommit,
  startBlock as r12StartBlock,
} from "./generated/r12/addresses";
import {
  addresses as r13AddressesWithGate,
  record as r13Record,
  sourceCommit as r13SourceCommit,
  startBlock as r13StartBlock,
} from "./generated/r13/addresses";

/**
 * 6529 Stream contract instances on Sepolia, keyed by the short name the pages
 * show. Each one wraps the Stream SDK's instance (addresses, start block,
 * protocol strings, governance table) and adds the flags the pages need. r10 is
 * the SDK's generated `sepoliaR10`. r9 is built with `defineInstance` from its
 * deployment record (generated/r9/addresses.ts, written by
 * scripts/stream/sync-stream-abis.cjs --record) and the strings its contracts
 * were compiled with.
 */
interface StreamInstance {
  /** Short instance name, as the pages show it. */
  readonly name: StreamInstanceName;
  /** The deployment record file in the contracts repository. */
  readonly record: string;
  /**
   * The contracts commit that holds the record, when it is not the source
   * commit (a record is committed after its deployment). Default: sourceCommit.
   */
  readonly recordCommit?: string | undefined;
  /** The first block to scan for this instance's events. */
  readonly startBlock: bigint;
  /** The contracts commit the instance was deployed from (for links to the source). */
  readonly sourceCommit: string;
  /**
   * Whether the instance has the test gate (SepoliaOpenGate) that lets any
   * wallet create curated works. Whether the gate is open right now is read
   * from the chain before a run (curatedPreflight).
   */
  readonly curatedCreationOpen: boolean;
  /** EnglishAuction.sendRescuedToMuseum exists (added in r9). */
  readonly rescuedToMuseum: boolean;
  /**
   * PackageRegistry.preview runs every item check before any acceptance
   * (r10 on), so the create flow checks the item before anyone signs.
   */
  readonly itemPreview: boolean;
  /** The pages offer a payee's signed release (SplitLedger.releaseWithAuthorization). */
  readonly signedReleases: boolean;
  /** The pages offer collaborators on Independent Stream works (each signs a consent). */
  readonly independentCollaborators: boolean;
  /**
   * StreamDirectory6529.setUnclaimedPeriod refuses a period under 30 days
   * (MIN_UNCLAIMED_PERIOD, r13 on). Earlier instances have no minimum.
   */
  readonly unclaimedPeriodFloor: boolean;
  /**
   * The shared test collection's ID once it exists on this instance, so the
   * create flow need not read every collection (anyone can add collections
   * through the gate). Checked by name before use.
   */
  readonly sharedCollectionId?: bigint | undefined;
  /** The Stream SDK's instance: what the SDK's reads, hashes and signing domains take. */
  readonly sdk: SdkStreamInstance;
  /** The SDK's addresses, plus the test-only open gate where the instance has one. */
  readonly addresses: SdkStreamInstance["addresses"] & { readonly openGate?: Address | undefined };
}

/**
 * The account that governs r9, from the genesis file the deployment record
 * names (6529-works config/sepolia-r9/genesis.json at 853c97433a).
 */
const R9_NETWORK: Address = "0x54a769fe591c3F47CF83d30b69e576497CE34454";

const { openGate: r9OpenGate, ...r9Addresses } = r9AddressesWithGate;

/**
 * r9 was deployed from 6529-works at 355a7a71, before the contracts were
 * renamed "6529 Stream". These are the names that commit compiles: the domain
 * names in Typehashes.sol, SplitLedger.sol, WorkRules.sol and StatementLog.sol,
 * the labels in WorksHashing.sol, IndependentStreamRegistry.sol, WorkRules.sol
 * and CoreTypes.sol (which encodes the consent label as a string). Its vault
 * init code hash is r10's (SplitLedger.walletInitCodeHash read on chain).
 * The ABIs stay r10's, as the SDK's defineInstance documents.
 */
const SEPOLIA_R9 = defineInstance(sepoliaR10, {
  name: "sepolia-r9",
  chainId: sepoliaR10.chainId,
  startBlock: r9StartBlock,
  network: R9_NETWORK,
  addresses: r9Addresses,
  openGate: r9OpenGate,
  sourceCommit: r9SourceCommit,
  protocol: {
    domainNames: {
      packageRegistry: "6529 Works Package Registry",
      curationVerifier: "6529 Works Curation Verifier",
      accounts: "6529 Works Artist Registry",
      workRules: "6529 Works Rules",
      splitLedger: "6529 Works Release Verifier",
      statementLog: "6529 Works Statement Log",
    },
    labels: {
      packageItem: "6529WORKS_PACKAGE_ITEM_V1",
      media: "6529WORKS_MEDIA_V1",
      independentListing: "6529WORKS_INDEPENDENT_LISTING_V1",
      workState: "6529WORKS_WORK_STATE_V2",
      independentConsent: "6529WORKS_INDEPENDENT_CONSENT_V1",
    },
    independentConsentTag: "string",
  },
});

const { openGate: r11OpenGate, ...r11Addresses } = r11AddressesWithGate;

/**
 * r11 was deployed from 6529-stream at aa6fa59b, which changes no ABI and no
 * signing domain from r10 (each contract's eip712Domain reads the same names
 * and versions on chain), and its vault init code hash equals r10's
 * (SplitLedger.walletInitCodeHash read on chain). So it is r10's SDK instance
 * at r11's addresses. Its network and delegation contract are r10's, as its
 * genesis file names them, and its genesis policy (roles, holders, settings,
 * wiring) is r10's file unchanged, so its governance table is r10's with each
 * contract's address moved to r11's. Its English auctions run 24 hours, read
 * from the chain like every other setting.
 */
/** r10's governance table with each r10 contract address replaced by the same contract's address on a later instance. */
function governanceAt(name: string, addresses: Readonly<Record<string, string>>): StreamGovernance {
  const moved = new Map<string, Address>();
  for (const [key, address] of Object.entries(sepoliaR10.addresses)) {
    const next = addresses[key];
    if (typeof address === "string" && typeof next === "string") moved.set(address.toLowerCase(), next as Address);
  }
  const at = (address: Address): Address => {
    const next = moved.get(address.toLowerCase());
    if (!next) throw new Error(`No ${name} address for r10's ${address}`);
    return next;
  };
  const governance = sepoliaR10.governance;
  return {
    ...governance,
    functions: governance.functions.map((entry) => ({ ...entry, address: at(entry.address) })),
    settings: governance.settings.map((entry) => ({ ...entry, address: at(entry.address) })),
  };
}

const SEPOLIA_R11 = defineInstance(sepoliaR10, {
  name: "sepolia-r11",
  chainId: sepoliaR10.chainId,
  startBlock: r11StartBlock,
  network: sepoliaR10.network,
  addresses: r11Addresses,
  openGate: r11OpenGate,
  sourceCommit: r11SourceCommit,
  governance: governanceAt("r11", r11Addresses),
});

const { openGate: r12OpenGate, ...r12Addresses } = r12AddressesWithGate;

/**
 * r12 was deployed from 6529-stream at 75eb6977. Against the SDK 0.2.0 ABIs
 * (r10's, which r11 kept) its ABIs add two errors
 * (StreamTerms.IndependentStreamModuleMissing and WorkRules.NotRecordsModule)
 * and change no function or event, and no signing domain changes (each
 * contract's eip712Domain reads r10's names and versions on chain); its vault
 * init code hash is r10's. Its source differs from r11's (aa6fa59b) in
 * ClaimRouter, RevenueEscrow, TokenTransfer, WorkRules, UniformEditionAuction
 * and StreamTerms, three of their interfaces and three READMEs. The pages show those two reverts
 * with the generic error text. Its network, delegation contract and deployer
 * are r11's, and its genesis file is r11's with only the description changed,
 * so like r11 it is r10's SDK instance and governance table at its own
 * addresses.
 */
const SEPOLIA_R12 = defineInstance(sepoliaR10, {
  name: "sepolia-r12",
  chainId: sepoliaR10.chainId,
  startBlock: r12StartBlock,
  network: sepoliaR10.network,
  addresses: r12Addresses,
  openGate: r12OpenGate,
  sourceCommit: r12SourceCommit,
  governance: governanceAt("r12", r12Addresses),
});

const { openGate: r13OpenGate, ...r13Addresses } = r13AddressesWithGate;

/**
 * r13 was deployed from 6529-stream at 83b9ac91, the code of v1.0.0-rc.5.
 * Against the SDK 0.2.0 ABIs (r10's) three shapes change, each by one field
 * added at the end: editionOf on the editions contracts returns
 * royaltyRateLocked, IndependentStreamRegistry.itemOf returns approver, and
 * the ItemApproval event gains an indexed wallet. The earlier shapes still
 * decode r13's answers to editionOf and itemOf, because both structs hold
 * only fixed-size fields and the new field comes last; the pages read no
 * ItemApproval event. r13 also adds four functions the pages do not call
 * (lockRoyaltyRate, StreamTerms.lockEditionRoyaltyRate,
 * pendingModuleAnnouncer and MIN_UNCLAIMED_PERIOD), the RoyaltyRateLocked
 * event and five errors (UnclaimedPeriodTooShort, AnnouncerNotArtist,
 * CollectionNameTooLong, NoEdition and RoyaltyRateNotLocked), which the pages
 * show with the generic error text. No signing domain changes (each
 * contract's eip712Domain reads r10's names and versions on chain), and its
 * vault init code hash is r10's (SplitLedger.walletInitCodeHash read on
 * chain). Its network, delegation contract and deployer are r12's, and its
 * genesis file is r12's with only the description changed, so like r12 it is
 * r10's SDK instance and governance table at its own addresses. Two things
 * the pages state differ from r12: the edition auctions' breadth margin
 * launches at zero (read from the chain like every other setting), and the
 * directory refuses an unclaimed period under 30 days.
 */
const SEPOLIA_R13 = defineInstance(sepoliaR10, {
  name: "sepolia-r13",
  chainId: sepoliaR10.chainId,
  startBlock: r13StartBlock,
  network: sepoliaR10.network,
  addresses: r13Addresses,
  openGate: r13OpenGate,
  sourceCommit: r13SourceCommit,
  governance: governanceAt("r13", r13Addresses),
});

function addressesOf(sdk: SdkStreamInstance): StreamInstance["addresses"] {
  return { ...sdk.addresses, openGate: sdk.openGate ?? undefined };
}

type StreamInstanceName = "r13" | "r12" | "r11" | "r10" | "r9";

const STREAM_INSTANCES: Record<StreamInstanceName, StreamInstance> = {
  r13: {
    name: "r13",
    record: r13Record,
    // The 6529-stream main commit that added the record (PR 199).
    recordCommit: "3fe85abc60f6c0b018bfa3bc3804d8770d2b15ed",
    startBlock: r13StartBlock,
    sourceCommit: r13SourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: true,
    signedReleases: true,
    independentCollaborators: true,
    unclaimedPeriodFloor: true,
    sdk: SEPOLIA_R13,
    addresses: addressesOf(SEPOLIA_R13),
  },
  r12: {
    name: "r12",
    record: r12Record,
    // The 6529-stream main commit that added the record (PR 176).
    recordCommit: "8aea15321d080b431456e74aa4d682dfa1f4ec17",
    startBlock: r12StartBlock,
    sourceCommit: r12SourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: true,
    signedReleases: true,
    independentCollaborators: true,
    unclaimedPeriodFloor: false,
    sdk: SEPOLIA_R12,
    addresses: addressesOf(SEPOLIA_R12),
  },
  r11: {
    name: "r11",
    record: r11Record,
    // The 6529-stream main commit that added the record (PR 166).
    recordCommit: "9b89829d087dc721ed4530af1873053533c4f860",
    startBlock: r11StartBlock,
    sourceCommit: r11SourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: true,
    signedReleases: true,
    independentCollaborators: true,
    unclaimedPeriodFloor: false,
    sdk: SEPOLIA_R11,
    addresses: addressesOf(SEPOLIA_R11),
  },
  r10: {
    name: "r10",
    record: sepoliaR10.record,
    startBlock: sepoliaR10.startBlock,
    sourceCommit: sepoliaR10.sourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: true,
    signedReleases: true,
    independentCollaborators: true,
    unclaimedPeriodFloor: false,
    sharedCollectionId: 2n,
    sdk: sepoliaR10,
    addresses: addressesOf(sepoliaR10),
  },
  r9: {
    name: "r9",
    record: r9Record,
    startBlock: r9StartBlock,
    sourceCommit: r9SourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: false,
    signedReleases: false,
    independentCollaborators: false,
    unclaimedPeriodFloor: false,
    sharedCollectionId: 4n,
    sdk: SEPOLIA_R9,
    addresses: addressesOf(SEPOLIA_R9),
  },
};

/** The current instance. Older ones stay readable so works made there can still be seen. */
export const DEFAULT_STREAM_INSTANCE: StreamInstanceName = "r13";

/** Every instance this site can read, current and older. */
export function allStreamInstances(): readonly StreamInstance[] {
  return Object.values(STREAM_INSTANCES);
}
export const OLDER_STREAM_INSTANCES: readonly StreamInstanceName[] = ["r12", "r11", "r10", "r9"];

const STORAGE_KEY = "stream-sepolia-instance";

export function isInstanceName(value: unknown): value is StreamInstanceName {
  return value === "r13" || value === "r12" || value === "r11" || value === "r10" || value === "r9";
}

/** The visitor's choice, kept per browser; anything unreadable means the default. */
export function chosenInstance(): StreamInstanceName {
  if (typeof window === "undefined") return DEFAULT_STREAM_INSTANCE;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return isInstanceName(stored) ? stored : DEFAULT_STREAM_INSTANCE;
  } catch {
    return DEFAULT_STREAM_INSTANCE;
  }
}

let active: StreamInstanceName | null = null;

export function getStreamInstance(): StreamInstance {
  active ??= chosenInstance();
  return STREAM_INSTANCES[active];
}

/** The strings the current instance's contracts hash and sign under. */
export function streamProtocol(): StreamProtocol {
  return getStreamInstance().sdk.protocol;
}

/** The EIP-712 domain of each signing contract of the current instance. */
export function streamSigningDomains(): ReturnType<typeof signingDomains> {
  return signingDomains(getStreamInstance().sdk);
}

/**
 * Switches instance and loads the page again (or the page at `to`), so no read of the
 * other instance stays cached.
 */
export function switchStreamInstance(name: StreamInstanceName, to?: string): void {
  try {
    if (name === DEFAULT_STREAM_INSTANCE) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // Without storage the site stays on the default instance.
  }
  if (to === undefined) window.location.reload();
  else window.location.assign(to);
}

/**
 * The older instance whose 6529 Stream token or editions token `token` is, or null.
 * Only the network's own two tokens of each instance are known here. An artist's own
 * contract from an older instance is in no list this site holds, so it answers null.
 */
export function olderInstanceOfToken(token: string): StreamInstanceName | null {
  const wanted = token.toLowerCase();
  const found = OLDER_STREAM_INSTANCES.find((name) => {
    const { stream, streamEditions } = STREAM_INSTANCES[name].addresses;
    return stream.toLowerCase() === wanted || streamEditions.toLowerCase() === wanted;
  });
  return found ?? null;
}
