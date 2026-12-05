import type { Address, Hex } from "viem";

import * as r10 from "./generated/r10/addresses";
import * as r9 from "./generated/r9/addresses";

/**
 * 6529 Stream contract instances on Sepolia. Every address the Stream test
 * pages use comes from here, keyed by instance name. The addresses are
 * generated from each instance's deployment record in the contracts repository
 * (scripts/stream/sync-stream-abis.cjs --record), never copied by hand.
 */
interface StreamInstance {
  /** Short instance name, as the contracts repository calls it. */
  readonly name: StreamInstanceName;
  /** The deployment record file in the contracts repository. */
  readonly record: string;
  /** The first block to scan for this instance's events. */
  readonly startBlock: bigint;
  /** The 6529-stream commit the instance was deployed from (for links to the source). */
  readonly sourceCommit: string;
  /**
   * Whether the instance has the test gate (SepoliaOpenGate) that lets any
   * wallet create curated works. Whether the gate is open right now is read
   * from the chain before a run (curatedPreflight); on r8 curation approval
   * needs keys the website does not hold.
   */
  readonly curatedCreationOpen: boolean;
  /** EnglishAuction.sendRescuedToMuseum exists (added in r9). */
  readonly rescuedToMuseum: boolean;
  /**
   * PackageRegistry.preview runs every item check before any acceptance
   * (r10 on), so the page checks the item before anyone signs.
   */
  readonly itemPreview: boolean;
  /**
   * The names the instance's contracts sign and hash under. They change between
   * code versions (r10 renames "6529 Works" to "6529 Stream"), so they are set
   * per instance here and nowhere else.
   */
  readonly naming: StreamNaming;
  /**
   * The shared test collection's ID once it exists on this instance, so the
   * create page need not read every collection (anyone can add collections
   * through the gate). Checked by name before use.
   */
  readonly sharedCollectionId?: bigint | undefined;
  readonly addresses: {
    readonly accounts: Address;
    readonly contentStore: Address;
    readonly economics: Address;
    readonly englishAuction: Address;
    readonly editionAuction: Address;
    readonly independentEditionAuction: Address;
    readonly independentRegistry: Address;
    readonly independent721Deployer: Address;
    readonly independentEditionsDeployer: Address;
    readonly packageRegistry: Address;
    readonly renderer: Address;
    readonly saleStarter: Address;
    /** SplitLedger, recorded as SplitFactory in the deployment record. */
    readonly splitLedger: Address;
    readonly stream: Address;
    readonly streamDirectory: Address;
    readonly streamEditions: Address;
    readonly workFacts: Address;
    readonly museumVault: Address;
    /** RevenueEscrow: payments that could not be delivered, held until someone flushes them (synced from r9 on). */
    readonly revenueEscrow?: Address | undefined;
    /** WorkRules, the records module: record edits and finalizing (synced from r9 on). */
    readonly workRules?: Address | undefined;
    /** The network's fee vault (FeeRecipientVault; synced from r9 on). */
    readonly feeVault?: Address | undefined;
    /** The network's access manager: roles, governed functions and delayed operations (synced for r10). */
    readonly accessManager?: Address | undefined;
    /** Reads wallet consolidations from the 6529 delegation contract for Accounts (synced for r10). */
    readonly consolidationAdapter?: Address | undefined;
    readonly claimRouter?: Address | undefined;
    readonly governanceConfigurator?: Address | undefined;
    /** Governed contracts the network view lists (synced for r10). */
    readonly workDelivery?: Address | undefined;
    readonly streamTerms?: Address | undefined;
    readonly curationVerifier?: Address | undefined;
    readonly statementLog?: Address | undefined;
    readonly assetAllowlist?: Address | undefined;
    readonly dependencyRegistry?: Address | undefined;
    readonly entropyModule?: Address | undefined;
    /** The test-only open gate, where the instance has one. */
    readonly openGate?: Address | undefined;
  };
}

interface StreamNaming {
  /** EIP-712 domain name of PackageRegistry (acceptance and move signatures). */
  readonly packageRegistryDomain: string;
  /** EIP-712 domain name of Accounts (artist registration and consents). */
  readonly artistRegistryDomain: string;
  /** Prefix hashed into every package item hash (WorksHashing / StreamHashing). */
  readonly packageItemPrefix: string;
  /** Prefix hashed into every media-list hash. */
  readonly mediaPrefix: string;
  /** Label hashed into the subject an artist consents to when listing an Independent contract. */
  readonly independentListingLabel: string;
  /**
   * The tag of an Independent collaborator's consent (Core.independentConsent):
   * keccak256 of this label as one word from r10 on; null where the pages do not
   * offer Independent collaborators (r9 encoded the label as a string).
   */
  readonly independentConsentLabel: string | null;
  /**
   * EIP-712 domain name of SplitLedger (a payee's signed release), and the init
   * code hash every vault is created with, so a vault's address follows from its
   * payees alone. Null where the pages do not offer signed releases.
   */
  readonly releaseDomain: string | null;
  readonly vaultInitCodeHash: Hex | null;
}

/** The "6529 Works" names r8 and r9 were deployed with, before the contracts were renamed "6529 Stream". */
const WORKS_NAMING: StreamNaming = {
  packageRegistryDomain: "6529 Works Package Registry",
  artistRegistryDomain: "6529 Works Artist Registry",
  packageItemPrefix: "6529WORKS_PACKAGE_ITEM_V1",
  mediaPrefix: "6529WORKS_MEDIA_V1",
  independentListingLabel: "6529WORKS_INDEPENDENT_LISTING_V1",
  independentConsentLabel: null,
  releaseDomain: null,
  vaultInitCodeHash: null,
};

/** r10 on: the contracts are named "6529 Stream" (wallets show it when signing). */
const STREAM_NAMING: StreamNaming = {
  packageRegistryDomain: "6529 Stream Package Registry",
  artistRegistryDomain: "6529 Stream Artist Registry",
  packageItemPrefix: "6529STREAM_PACKAGE_ITEM_V1",
  mediaPrefix: "6529STREAM_MEDIA_V1",
  independentListingLabel: "6529STREAM_INDEPENDENT_LISTING_V1",
  independentConsentLabel: "6529STREAM_INDEPENDENT_CONSENT_V1",
  releaseDomain: "6529 Stream Release Verifier",
  vaultInitCodeHash: "0xb9eef1357f6b37574caf5dac663c3a2daa34e486366257eacc5c9cdba5eb5518",
};

type StreamInstanceName = "r10" | "r9";

const STREAM_INSTANCES: Record<StreamInstanceName, StreamInstance> = {
  r10: {
    name: "r10",
    record: r10.record,
    startBlock: r10.startBlock,
    sourceCommit: r10.sourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: true,
    naming: STREAM_NAMING,
    sharedCollectionId: 2n,
    addresses: r10.addresses,
  },
  r9: {
    name: "r9",
    record: r9.record,
    startBlock: r9.startBlock,
    sourceCommit: r9.sourceCommit,
    curatedCreationOpen: true,
    rescuedToMuseum: true,
    itemPreview: false,
    naming: WORKS_NAMING,
    sharedCollectionId: 4n,
    addresses: r9.addresses,
  },
};

/** The current instance. Older ones stay readable so works made there can still be seen. */
export const DEFAULT_STREAM_INSTANCE: StreamInstanceName = "r10";
export const OLDER_STREAM_INSTANCES: readonly StreamInstanceName[] = ["r9"];

const STORAGE_KEY = "stream-sepolia-instance";

export function isInstanceName(value: unknown): value is StreamInstanceName {
  return value === "r10" || value === "r9";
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

/** Switches instance and reloads, so no read of the other instance stays cached. */
export function switchStreamInstance(name: StreamInstanceName): void {
  try {
    if (name === DEFAULT_STREAM_INSTANCE) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, name);
  } catch {
    // Without storage the page stays on the default instance.
  }
  window.location.reload();
}
