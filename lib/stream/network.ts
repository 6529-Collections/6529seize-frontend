import {
  BaseError,
  ContractFunctionRevertedError,
  ExecutionRevertedError,
  decodeAbiParameters,
  getAbiItem,
  keccak256,
  stringToHex,
  toBytes,
  toFunctionSelector,
  type Address,
  type Hex,
} from "viem";

import {
  accessManagerAbi,
  economicsAbi,
  editionAuctionAbi,
  englishAuctionAbi,
  independentEditionAuctionAbi,
  streamAbi,
  streamDirectoryAbi,
  streamEditionsAbi,
} from "./abis";
import { getStreamClient } from "./client";
import { getStreamInstance } from "./instances";
import { scanLogs } from "./reads";
import { isZeroAddress, sameAddress } from "./state";

/**
 * The network view: how a Stream instance is governed right now, read from the
 * chain. Ported from the Stream SDK's `reads/network.ts` (`readNetwork` and its
 * types) with the same names and shapes, because the SDK is not on npm. The
 * governance table it checks against is the SDK's generated table for
 * sepolia-r10: roles, genesis holders, governed functions, settings and module
 * slots. Here selectors are derived from the signatures, and each function's
 * wait is its role's execution delay. Both were checked against the SDK table
 * when this was ported. Nothing here sends a transaction.
 */

/** One module slot of one contract: what is installed, and what is waiting to replace it. */
export interface ModuleSlot {
  /** The contract that has the slot, and its address. */
  readonly on: "Stream6529" | "StreamEditions6529" | "StreamDirectory6529";
  readonly address: Address;
  /** The slot's name, for example `RENDERER`, and what it is for. */
  readonly slot: string;
  readonly what: string;
  /** The module in force, or null for an empty slot. */
  readonly module: Address | null;
  /** A proposed replacement and the Unix time from which it can take effect, or null. */
  readonly pending: { readonly module: Address; readonly readyAt: number } | null;
}

/** A role of the access manager and who holds it. */
export interface RoleState {
  readonly id: bigint;
  readonly name: string;
  /** Seconds between scheduling and executing a call with this role, as set at genesis. */
  readonly executionDelay: number;
  /**
   * The accounts checked, with whether each holds the role now and its own wait, in seconds.
   * `label` is the genesis file's name for the account; it is empty for an account found
   * only through a `RoleGranted` event.
   */
  readonly holders: readonly {
    readonly account: Address;
    readonly label: string;
    readonly isMember: boolean;
    readonly executionDelay: number;
  }[];
}

/** A governed function and the role that may call it now. */
export interface GovernedFunction {
  readonly contract: string;
  readonly address: Address;
  readonly signature: string;
  /** The role at genesis, and the role's wait in seconds. */
  readonly role: string;
  readonly delay: number;
  /** The role ID the access manager answers now. */
  readonly roleIdNow: bigint;
  /** False when the role now is not the one set at genesis. */
  readonly unchanged: boolean;
  readonly note: string | null;
}

/** A setting of the network: its value now and at genesis. */
export interface NetworkSetting {
  readonly contract: string;
  readonly address: Address;
  readonly getter: string;
  readonly now: bigint | null;
  readonly atGenesis: bigint;
  readonly changed: boolean;
}

/** A call scheduled in the access manager that has not run yet. */
export interface ScheduledCall {
  readonly operationId: Hex;
  readonly caller: Address;
  readonly target: Address;
  /** The contract and function, when the target and selector are in the governance table. */
  readonly what: string | null;
  readonly data: Hex;
  /** Unix seconds from which it can be executed. */
  readonly executableAt: number;
  /** True when it can be executed now. */
  readonly ready: boolean;
}

/** The state of an instance's governance, read from the chain. */
export interface NetworkState {
  /** The account that governs, as the access manager answers, and a proposed successor if any. */
  readonly network: Address;
  readonly pendingNetwork: Address | null;
  /** True when the network on chain is the one the instance's genesis file names. */
  readonly networkUnchanged: boolean;
  readonly accessManager: Address;
  /** Every module slot of the token contracts and the directory. */
  readonly modules: readonly ModuleSlot[];
  /** How long a proposed module waits on each contract, in seconds. */
  readonly moduleDelays: readonly { readonly on: ModuleSlot["on"]; readonly seconds: number }[];
  readonly roles: readonly RoleState[];
  readonly functions: readonly GovernedFunction[];
  readonly settings: readonly NetworkSetting[];
  /** Calls scheduled in the access manager that are still waiting or ready. */
  readonly scheduled: readonly ScheduledCall[];
  /** Whether new sales are paused on each auction (bids, settling and claims always work). */
  readonly paused: {
    readonly englishAuction: boolean;
    readonly editionAuction: boolean;
    readonly independentEditionAuction: boolean;
  };
  /** Whether each auction may mint on its token contract now. */
  readonly minters: { readonly englishAuctionOnStream: boolean; readonly editionAuctionOnEditions: boolean };
  /** The network's share and the royalty rate for new works of each product, out of 100,000. */
  readonly economics: readonly {
    readonly product: "stream" | "editions" | "independent";
    readonly feeRecipient: Address;
    readonly feeShare: number;
    readonly royaltyRate: number;
  }[];
  /** Where unsold curated works go. */
  readonly museum: Address;
  /** The chain's time when this was read, in Unix seconds. */
  readonly readAt: bigint;
}

// --- the sepolia-r10 governance table (the SDK's generated `governance` and `protocol.slots`)

/** Product identifiers (`EconomicsTypes.sol`), as the SDK's `PRODUCT`. */
const PRODUCT = {
  STREAM: keccak256(toBytes("PRODUCT_STREAM")),
  EDITIONS: keccak256(toBytes("PRODUCT_EDITIONS")),
  INDEPENDENT: keccak256(toBytes("PRODUCT_INDEPENDENT")),
} as const;

/** The account the genesis file names as the network (a disposable test multisig on the r10 instance). */
const R10_NETWORK: Address = "0x54a769fe591c3F47CF83d30b69e576497CE34454";

/** The module slots: each one's name, the kind of contract that has it, and what it is for. */
const R10_SLOTS: readonly { readonly name: string; readonly on: "token" | "directory"; readonly what: string }[] = [
  { name: "TERMS", on: "token", what: "the module that sets royalty receivers and rates." },
  { name: "RENDERER", on: "token", what: "the renderer of works that are not finalized." },
  { name: "RECORDS", on: "token", what: "the module that may change a work's record within `IWorkFacts`." },
  { name: "ACCOUNTS", on: "directory", what: "the accounts module (`IAccounts`)." },
  { name: "INDEPENDENT_STREAM", on: "directory", what: "the Independent Stream module (`IIndependentStreamGate`)." },
  { name: "INDEPENDENT_TERMS", on: "directory", what: "the TERMS module of every Independent Stream token." },
  { name: "INDEPENDENT_RECORDS", on: "directory", what: "the RECORDS module of every Independent Stream token." },
];

/** The roles of the access manager: ID, name, and execution delay in seconds. */
const R10_ROLES: readonly { readonly id: string; readonly name: string; readonly executionDelay: number }[] = [
  { id: "0", name: "ADMIN", executionDelay: 604_800 },
  { id: "1", name: "NETWORK", executionDelay: 0 },
  { id: "2", name: "PAUSER", executionDelay: 0 },
  { id: "4", name: "CURATION_SIGNER", executionDelay: 0 },
  { id: "5", name: "STORAGE_OPERATOR", executionDelay: 0 },
  { id: "6", name: "MINTER", executionDelay: 0 },
  { id: "7", name: "KEEPER", executionDelay: 0 },
  { id: "8", name: "PLATFORM", executionDelay: 0 },
  { id: "9", name: "PARAMETER_SETTER", executionDelay: 86_400 },
  { id: "10", name: "FUNDS_SETTER", executionDelay: 259_200 },
  { id: "11", name: "SUCCESSOR_SETTER", executionDelay: 604_800 },
  { id: "12", name: "CURATOR", executionDelay: 0 },
];

/** The accounts granted each role at genesis, besides the network. Later grants are not listed here. */
const R10_HOLDERS_AT_GENESIS: readonly { readonly role: string; readonly account: Address; readonly label: string }[] = [
  { role: "PAUSER", account: "0x521e65E87cECeb5BA4a494511507B3AAF6534Bd6", label: "Pauser key 1" },
  { role: "PAUSER", account: "0x81B9D0267d39Ef1f2E45Ab7d06d8CAE652287d17", label: "Pauser key 2" },
  { role: "PAUSER", account: "0x5F9e1473d99C1371397F2175191DEe84732C575d", label: "Pauser key 3" },
  { role: "CURATION_SIGNER", account: "0xa901A777C41e36B4Bd1caD3101140D8D12C5f9C9", label: "Curation signer key 1" },
  { role: "CURATION_SIGNER", account: "0x760088bD696444cF66b9Fa7dc9db2c0E449761D1", label: "Curation signer key 2" },
  { role: "STORAGE_OPERATOR", account: "0x738c6ffD3a57975FE0D79829267C674E177f00bD", label: "Storage operator key" },
  { role: "PLATFORM", account: "0x0a69CdD0d8De0680779237aFF610C90b61B83b2D", label: "Platform key" },
  { role: "CURATOR", account: "0x73FC598b7140e50d96Cb9C26A016f20B26f526E6", label: "Curator key" },
];

/**
 * The governed contracts by their name in the governance table, at the
 * instance's synced addresses (from the deployment record).
 */
function r10Contracts(a: ReturnType<typeof getStreamInstance>["addresses"]): Readonly<Record<string, Address | undefined>> {
  return {
    Stream6529: a.stream,
    StreamEditions6529: a.streamEditions,
    StreamDirectory6529: a.streamDirectory,
    WorkRules: a.workRules,
    WorkDelivery: a.workDelivery,
    StreamTerms: a.streamTerms,
    PackageRegistry: a.packageRegistry,
    CurationVerifier: a.curationVerifier,
    Accounts: a.accounts,
    StatementLog: a.statementLog,
    EnglishAuction: a.englishAuction,
    UniformEditionAuction: a.editionAuction,
    EconomicsResolver: a.economics,
    AssetAllowlist: a.assetAllowlist,
    RevenueEscrow: a.revenueEscrow,
    FeeRecipientVault: a.feeVault,
    MuseumVault: a.museumVault,
    DependencyRegistry: a.dependencyRegistry,
    EntropyModule: a.entropyModule,
    IndependentStreamRegistry: a.independentRegistry,
    IndependentEditionAuction: a.independentEditionAuction,
    StreamAccessManager: a.accessManager,
  };
}

/** Long tuple types some governed functions take, spelled once. */
const STATEMENT = "(address,uint256,bytes32,bytes32,(uint16,bytes32),string,bytes32,bytes32)";
const WORK_STATE =
  "(uint8,uint256,bytes32,bytes32,bytes32,(address,uint8)[],(uint256,address,uint32)[],(string,bytes32),uint8,bytes32,(bytes32,address,bytes),(uint32,address,bytes32,bytes))";
const EDITION_CONFIG = "(uint96,uint16,uint16,uint32,uint32,uint32)";
const MODULE_NOTE = "takes effect after moduleDelay, the contract's own setting";
const AT_ONCE = "at once";
const CANCEL_NOTE = "withdraws an announced module before it takes effect; at once";
const MARKET_OWNER = "the marketplace owner; no protocol power";
const ADOPT_NOTE = "opens the sale of an edition the network rebound to this auction";
const CLOSE_NOTE = "seals at zero an edition rebound to this auction that has no sale here";

/** Every governed function: contract, signature, role at genesis, and the genesis note. */
type FunctionRow = readonly [contract: string, signature: string, role: string, note?: string];

const R10_FUNCTIONS: readonly FunctionRow[] = [
  ["Stream6529", "createCollection(string,bytes32)", "PLATFORM"],
  ["Stream6529", "setContractURI(string)", "PARAMETER_SETTER"],
  ["Stream6529", "setOwner(address)", "FUNDS_SETTER", MARKET_OWNER],
  ["Stream6529", "proposeModule(bytes32,address)", "NETWORK", MODULE_NOTE],
  ["Stream6529", "removeModule(bytes32)", "NETWORK", AT_ONCE],
  ["Stream6529", "cancelModule(bytes32)", "NETWORK", CANCEL_NOTE],
  ["Stream6529", "setModuleDelay(uint48)", "NETWORK", "the network's setting, 7 days at launch; zero allowed"],
  ["Stream6529", "addMinter(address)", "NETWORK", "active after moduleDelay"],
  ["Stream6529", "removeMinter(address)", "NETWORK", AT_ONCE],
  ["Stream6529", "setRescueDelay(uint48)", "NETWORK", "the network's setting, 14 days at launch; zero allowed"],
  ["Stream6529", "rescue(uint256,address)", "NETWORK", "only a token a removed minter holds unsold, once rescueDelay has passed since the removal"],
  ["StreamEditions6529", "setContractURI(string)", "PARAMETER_SETTER"],
  ["StreamEditions6529", "setOwner(address)", "FUNDS_SETTER", MARKET_OWNER],
  ["StreamEditions6529", "proposeModule(bytes32,address)", "NETWORK", MODULE_NOTE],
  ["StreamEditions6529", "removeModule(bytes32)", "NETWORK", AT_ONCE],
  ["StreamEditions6529", "cancelModule(bytes32)", "NETWORK", CANCEL_NOTE],
  ["StreamEditions6529", "setModuleDelay(uint48)", "NETWORK", "the network's setting, 7 days at launch; zero allowed"],
  ["StreamEditions6529", "addMinter(address)", "NETWORK", "active after moduleDelay"],
  ["StreamEditions6529", "removeMinter(address)", "NETWORK", AT_ONCE],
  ["StreamEditions6529", "setRebindDelay(uint48)", "NETWORK", "the network's setting, 14 days at launch; zero allowed"],
  ["StreamEditions6529", "rebind(uint256,address)", "NETWORK", "only an edition with no seal, once rebindDelay has passed since its minter's removal"],
  ["StreamDirectory6529", "proposeModule(bytes32,address)", "NETWORK", MODULE_NOTE],
  ["StreamDirectory6529", "removeModule(bytes32)", "NETWORK", AT_ONCE],
  ["StreamDirectory6529", "cancelModule(bytes32)", "NETWORK", CANCEL_NOTE],
  ["StreamDirectory6529", "setModuleDelay(uint48)", "NETWORK", "the network's setting, 7 days at launch; zero allowed"],
  [
    "StreamDirectory6529",
    "setUnclaimedPeriod(uint48)",
    "NETWORK",
    "the network's setting, 180 days at launch; read by SplitLedger and RevenueEscrow; zero allowed",
  ],
  ["StreamDirectory6529", "setRescueDelay(uint48)", "NETWORK", "asked by every Independent Stream token for its own setting"],
  ["StreamDirectory6529", "rescue(uint256,address)", "NETWORK", "asked by every Independent Stream token"],
  ["StreamDirectory6529", "setRebindDelay(uint48)", "NETWORK", "asked by every Independent Stream Editions token for its own setting"],
  ["StreamDirectory6529", "rebind(uint256,address)", "NETWORK", "asked by every Independent Stream Editions token"],
  ["WorkRules", `relicense(address,uint256,(string,bytes32),${WORK_STATE},bytes32,uint64,bytes[])`, "FUNDS_SETTER"],
  ["WorkRules", `setRoyaltyRate(address,uint256,uint24,${WORK_STATE},bytes32,uint64,bytes[])`, "FUNDS_SETTER"],
  ["WorkRules", "repinRenderer(address,uint256,address,bytes32)", "SUCCESSOR_SETTER"],
  ["WorkRules", "renounce(address,uint256,uint16,bytes32,uint64,bytes)", "PARAMETER_SETTER"],
  ["WorkRules", "setDelivery(address,address)", "SUCCESSOR_SETTER"],
  ["WorkRules", "addStore(address,bytes32)", "SUCCESSOR_SETTER"],
  ["WorkRules", "retireStore(uint256)", "PARAMETER_SETTER"],
  ["WorkRules", "setFileStore(address,uint256,bytes32,uint256)", "STORAGE_OPERATOR", "or a wallet of the lead artist's account"],
  ["WorkDelivery", "setPreferredKind(address,uint8)", "STORAGE_OPERATOR"],
  ["WorkDelivery", "setCollectionPreferredKind(address,uint256,uint8)", "STORAGE_OPERATOR"],
  ["WorkDelivery", "setFilePreference(address,uint256,bytes32,uint256)", "STORAGE_OPERATOR"],
  ["WorkDelivery", "addLocator(address,uint256,bytes32,(uint8,string))", "PLATFORM"],
  ["WorkDelivery", "markLocatorDead(address,uint256,bytes32,uint256)", "STORAGE_OPERATOR"],
  ["StreamTerms", "lowerFeeShare(address,uint256,address,address,uint32,uint32)", "PARAMETER_SETTER", "lower only"],
  ["StreamTerms", "setEditions(address,address)", "SUCCESSOR_SETTER", "pairs a token with its editions contract"],
  ["PackageRegistry", "revokePackage(bytes32,bytes32)", "NETWORK"],
  ["PackageRegistry", "setVerifier(address,address,bytes32)", "SUCCESSOR_SETTER"],
  ["PackageRegistry", "killSignerApprovals(address)", "NETWORK"],
  ["PackageRegistry", "releaseContent(address,uint256,bytes32,uint256)", "PARAMETER_SETTER"],
  ["PackageRegistry", "setEntropyModule(address,address)", "SUCCESSOR_SETTER", "also set once at genesis"],
  ["CurationVerifier", "disableSigner(address)", "NETWORK"],
  ["CurationVerifier", "enableSigner(address)", "SUCCESSOR_SETTER"],
  ["Accounts", "setConsolidationSource(address,address,bytes32)", "SUCCESSOR_SETTER"],
  ["Accounts", "resolveContested(uint256,bool,bytes32)", "PARAMETER_SETTER"],
  ["Accounts", "freeze(uint256)", "NETWORK"],
  ["Accounts", "unfreeze(uint256)", "NETWORK"],
  ["Accounts", "cancelReplacement(uint256)", "NETWORK"],
  ["Accounts", "cancelOwnChange(uint256)", "NETWORK"],
  ["Accounts", "stageReplacement(uint256,(address,address,bytes32,bytes32),bytes32,uint64,bytes)", "PARAMETER_SETTER"],
  ["Accounts", "setPackageRegistry(address,address)", "SUCCESSOR_SETTER"],
  ["StatementLog", `appendCurator(${STATEMENT})`, "CURATOR"],
  ["StatementLog", `appendPlatform(${STATEMENT})`, "PLATFORM"],
  ["StatementLog", `appendGovernanceManifest(${STATEMENT})`, "SUCCESSOR_SETTER"],
  ["StatementLog", "setArtistResolver(address,address,bytes32)", "SUCCESSOR_SETTER"],
  ["EnglishAuction", "pause()", "PAUSER"],
  ["EnglishAuction", "unpause()", "NETWORK"],
  ["EnglishAuction", "pause(uint256,bytes32)", "PAUSER"],
  ["EnglishAuction", "resume(uint256)", "NETWORK"],
  ["EnglishAuction", "cancel(uint256,bytes32)", "NETWORK"],
  ["EnglishAuction", "setConfig((uint32,uint32,uint32,uint32),(uint32,uint32,uint32,uint32))", "PARAMETER_SETTER"],
  ["EnglishAuction", "setStreamPolicy(address,address)", "SUCCESSOR_SETTER", "the mint policy for 6529 Stream"],
  ["UniformEditionAuction", "pause()", "PAUSER"],
  ["UniformEditionAuction", "unpause()", "NETWORK"],
  ["UniformEditionAuction", `setConfig(${EDITION_CONFIG},${EDITION_CONFIG})`, "PARAMETER_SETTER"],
  ["UniformEditionAuction", "setTarget(address,bool)", "SUCCESSOR_SETTER"],
  ["UniformEditionAuction", "setLimits(uint256,uint256)", "PARAMETER_SETTER"],
  ["UniformEditionAuction", "adopt(address,uint256,bytes)", "NETWORK", ADOPT_NOTE],
  ["UniformEditionAuction", "closeEdition(address,uint256)", "NETWORK", CLOSE_NOTE],
  ["EconomicsResolver", "setFeeTerms(bytes32,uint64,address,uint32)", "FUNDS_SETTER"],
  ["EconomicsResolver", "setRoyaltyRate(bytes32,uint64,uint32)", "PARAMETER_SETTER"],
  ["EconomicsResolver", "setDefaultLicense(bytes32,uint64,(string,bytes32))", "PARAMETER_SETTER"],
  ["EconomicsResolver", "setMuseum(uint64,address)", "FUNDS_SETTER"],
  ["AssetAllowlist", "setIncrementFloor(address,uint64,uint256)", "PARAMETER_SETTER"],
  ["AssetAllowlist", "setOpeningBid(address,uint64,uint256)", "PARAMETER_SETTER"],
  ["RevenueEscrow", "recover(address,address,address)", "FUNDS_SETTER"],
  ["RevenueEscrow", "sweepExcess(address,address)", "FUNDS_SETTER"],
  ["FeeRecipientVault", "setDestination(uint64,address)", "FUNDS_SETTER"],
  ["MuseumVault", "setDestination(uint64,address)", "SUCCESSOR_SETTER"],
  ["DependencyRegistry", "register(bytes32,bytes32,bytes32)", "PARAMETER_SETTER"],
  ["DependencyRegistry", "deprecate(bytes32,bytes32)", "NETWORK"],
  ["EntropyModule", "setConfig((uint256,bytes32,uint32,uint16,bool),(uint256,bytes32,uint32,uint16,bool))", "PARAMETER_SETTER"],
  ["EntropyModule", "setCoordinator(address,address,bytes32)", "SUCCESSOR_SETTER"],
  ["EntropyModule", "lowerCallbackGasLimit(uint32,uint32)", "SUCCESSOR_SETTER"],
  ["EntropyModule", "setWrapper(address,address,bytes32)", "SUCCESSOR_SETTER"],
  ["IndependentStreamRegistry", "approveTemplate(address,uint32,uint8)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "revokeTemplate(address)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "setAdapter(address,uint8,bool)", "SUCCESSOR_SETTER"],
  ["IndependentStreamRegistry", "suspendTemplate(address)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "resumeTemplate(address)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "setStatus(address[],uint8,bytes32)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "reinstateTemplate(address)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "setAccountDelisted(uint256,bool,bytes32)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "lowerFeeShare(address,uint32)", "PARAMETER_SETTER", "lower only"],
  ["IndependentStreamRegistry", "releaseContent(address,uint256,bytes32,uint256)", "PARAMETER_SETTER"],
  ["IndependentStreamRegistry", "setEntropyModule(address)", "SUCCESSOR_SETTER", "also set once at genesis"],
  ["IndependentEditionAuction", "pause()", "PAUSER"],
  ["IndependentEditionAuction", "unpause()", "NETWORK"],
  ["IndependentEditionAuction", `setConfig(${EDITION_CONFIG},${EDITION_CONFIG})`, "PARAMETER_SETTER"],
  ["IndependentEditionAuction", "setLimits(uint256,uint256)", "PARAMETER_SETTER"],
  ["IndependentEditionAuction", "adopt(address,uint256,bytes)", "NETWORK", ADOPT_NOTE],
  ["IndependentEditionAuction", "closeEdition(address,uint256)", "NETWORK", CLOSE_NOTE],
  [
    "StreamAccessManager",
    "transferNetwork(address)",
    "ADMIN",
    "Proposes the next network address (zero withdraws); nothing changes until it accepts",
  ],
  ["StreamAccessManager", "setBrake(address)", "ADMIN", "Sets or removes (zero) the brake; none is installed at launch"],
];

/** The network's settings and their values at genesis. Each getter takes no arguments and answers one number. */
const R10_SETTINGS: readonly { readonly contract: string; readonly getter: string; readonly atGenesis: string }[] = [
  { contract: "Stream6529", getter: "moduleDelay()", atGenesis: "604800" },
  { contract: "Stream6529", getter: "rescueDelay()", atGenesis: "1209600" },
  { contract: "StreamEditions6529", getter: "moduleDelay()", atGenesis: "604800" },
  { contract: "StreamEditions6529", getter: "rebindDelay()", atGenesis: "1209600" },
  { contract: "StreamDirectory6529", getter: "moduleDelay()", atGenesis: "604800" },
  { contract: "StreamDirectory6529", getter: "unclaimedPeriod()", atGenesis: "15552000" },
];

/** A governed function as the SDK's `instance.governance.functions` states it. */
interface GovernanceFunctionEntry {
  readonly contract: string;
  readonly address: Address;
  readonly signature: string;
  readonly selector: Hex;
  readonly role: string;
  readonly delay: number;
  readonly note?: string | undefined;
}

/**
 * The governed functions with their addresses, selectors and waits. A contract
 * with no known address on this instance is left out rather than guessed.
 */
export function governedFunctions(
  rows: readonly FunctionRow[],
  contracts: Readonly<Record<string, Address | undefined>>,
  roles: readonly { readonly name: string; readonly executionDelay: number }[]
): GovernanceFunctionEntry[] {
  const delays = new Map(roles.map((role) => [role.name, role.executionDelay]));
  const out: GovernanceFunctionEntry[] = [];
  for (const [contract, signature, role, note] of rows) {
    const address = contracts[contract];
    if (!address) continue;
    out.push({ contract, address, signature, selector: toFunctionSelector(signature), role, delay: delays.get(role) ?? 0, note });
  }
  return out;
}

/** The contract and function a scheduled call runs, when its target and selector are in the table. */
export function describeScheduledCall(
  functions: readonly Pick<GovernanceFunctionEntry, "contract" | "address" | "signature" | "selector">[],
  target: Address,
  data: Hex
): string | null {
  const selector = data.slice(0, 10).toLowerCase();
  const governed = functions.find((entry) => sameAddress(entry.address, target) && entry.selector.toLowerCase() === selector);
  return governed ? `${governed.contract}.${governed.signature}` : null;
}

interface ScheduledEvent {
  readonly operationId: Hex;
  readonly nonce: number;
  readonly schedule: number;
  readonly caller: Address;
  readonly target: Address;
  readonly data: Hex;
}

/**
 * The latest scheduling of each operation that no `OperationExecuted` or
 * `OperationCanceled` with the same ID and nonce has closed. The access manager
 * reuses an operation ID with a higher nonce when a call is scheduled again.
 * Events are given in chain order.
 */
export function openOperations(
  scheduled: readonly ScheduledEvent[],
  closed: readonly { readonly operationId: Hex; readonly nonce: number }[]
): ScheduledEvent[] {
  const latest = new Map<string, ScheduledEvent>();
  for (const event of scheduled) latest.set(event.operationId.toLowerCase(), event);
  const done = new Set(closed.map((event) => `${event.operationId.toLowerCase()}:${event.nonce}`));
  return [...latest.values()].filter((event) => !done.has(`${event.operationId.toLowerCase()}:${event.nonce}`));
}

/** A setting's answer compared with its genesis value; an unreadable setting counts as changed. */
export function compareSetting(now: bigint | null, atGenesis: string): { readonly atGenesis: bigint; readonly changed: boolean } {
  const genesis = BigInt(atGenesis);
  return { atGenesis: genesis, changed: now !== genesis };
}

/** The bytes32 key of a module slot: its name, left-aligned (`bytes32("RENDERER")`). */
export function slotKey(name: string): Hex {
  return stringToHex(name, { size: 32 });
}

/** Runs a read and answers `fallback` when the contract reverts. Any other failure is thrown. */
async function orOnRevert<T, F>(read: Promise<T>, fallback: F): Promise<T | F> {
  try {
    return await read;
  } catch (error) {
    if (
      error instanceof BaseError &&
      error.walk((cause) => cause instanceof ContractFunctionRevertedError || cause instanceof ExecutionRevertedError)
    ) {
      return fallback;
    }
    throw error;
  }
}

const OPERATION_SCHEDULED = getAbiItem({ abi: accessManagerAbi, name: "OperationScheduled" });
const OPERATION_EXECUTED = getAbiItem({ abi: accessManagerAbi, name: "OperationExecuted" });
const OPERATION_CANCELED = getAbiItem({ abi: accessManagerAbi, name: "OperationCanceled" });
const ROLE_GRANTED = getAbiItem({ abi: accessManagerAbi, name: "RoleGranted" });

/** The instance this view's governance table belongs to. */
export const NETWORK_VIEW_INSTANCE = "r10";

type InstanceAddresses = ReturnType<typeof getStreamInstance>["addresses"];

/** Each module slot on the token contracts and the directory, and each contract's module wait. */
function readModules(a: InstanceAddresses) {
  const client = getStreamClient();
  const holdersOfSlots = [
    { on: "Stream6529", address: a.stream, kind: "token", abi: streamAbi },
    { on: "StreamEditions6529", address: a.streamEditions, kind: "token", abi: streamEditionsAbi },
    { on: "StreamDirectory6529", address: a.streamDirectory, kind: "directory", abi: streamDirectoryAbi },
  ] as const;
  const slotReads = holdersOfSlots.flatMap((holder) =>
    R10_SLOTS.filter((slot) => slot.on === holder.kind).map((slot) => ({ holder, slot, key: slotKey(slot.name) }))
  );
  const modulesPromise = Promise.all(
    slotReads.map(async ({ holder, slot, key }): Promise<ModuleSlot> => {
      // The token contracts and the directory answer the same two functions.
      const on = { address: holder.address, abi: streamDirectoryAbi } as const;
      const [module, pending] = await Promise.all([
        orOnRevert(client.readContract({ ...on, functionName: "moduleOf", args: [key] }), null),
        orOnRevert(client.readContract({ ...on, functionName: "pendingModule", args: [key] }), null),
      ]);
      return {
        on: holder.on,
        address: holder.address,
        slot: slot.name,
        what: slot.what,
        module: module && !isZeroAddress(module) ? module : null,
        pending: pending && !isZeroAddress(pending.module) ? { module: pending.module, readyAt: pending.readyAt } : null,
      };
    })
  );
  const moduleDelaysPromise = Promise.all(
    holdersOfSlots.map(async (holder) => ({
      on: holder.on,
      seconds: await client.readContract({ address: holder.address, abi: holder.abi, functionName: "moduleDelay" }),
    }))
  );

  return { modulesPromise, moduleDelaysPromise };
}

/** Each setting now, next to its value at genesis. */
function readSettings(contracts: Readonly<Record<string, Address | undefined>>): Promise<NetworkSetting[]> {
  const client = getStreamClient();
  // Read by raw selector, as the SDK does (some getters are not in the synced ABIs).
  return Promise.all(
    R10_SETTINGS.flatMap((setting) => {
      const address = contracts[setting.contract];
      if (!address) return [];
      return [
        (async (): Promise<NetworkSetting> => {
          const answer = await orOnRevert(client.call({ to: address, data: toFunctionSelector(setting.getter) }), null);
          const value = answer?.data && answer.data !== "0x" ? decodeAbiParameters([{ type: "uint256" }], answer.data)[0] : null;
          return { contract: setting.contract, address, getter: setting.getter, now: value, ...compareSetting(value, setting.atGenesis) };
        })(),
      ];
    })
  );

}

/**
 * A read-only view of how the instance is governed right now: the network
 * account, the modules in force and any waiting to replace them, each role and
 * who holds it, the role each governed function needs, the settings, and the
 * calls scheduled in the access manager with the time each can run.
 *
 * Role holders checked are the network, the genesis holders, the open gate,
 * every account a `RoleGranted` event names, and any `extraAccounts`: the access
 * manager cannot list a role's members, so `hasRole` confirms each one.
 * Unlike the SDK, this takes no client or block range: it reads through the
 * pages' shared Sepolia clients and log cache.
 */
export async function readNetwork(
  options: { readonly extraAccounts?: readonly { readonly account: Address; readonly label: string }[] } = {}
): Promise<NetworkState> {
  const instance = getStreamInstance();
  if (instance.name !== NETWORK_VIEW_INSTANCE) {
    throw new Error(`The network view reads ${NETWORK_VIEW_INSTANCE}, not ${instance.name}.`);
  }
  const a = instance.addresses;
  const accessManager = a.accessManager;
  if (!accessManager) throw new Error("This instance has no access manager address.");
  const client = getStreamClient();
  const manager = { address: accessManager, abi: accessManagerAbi } as const;
  const now = (await client.getBlock({ blockTag: "latest" })).timestamp;
  const contracts = r10Contracts(a);
  const functionsTable = governedFunctions(R10_FUNCTIONS, contracts, R10_ROLES);

  const { modulesPromise, moduleDelaysPromise } = readModules(a);

  // --- events of the access manager: scheduled calls and later role grants (one cached scan)
  const [scheduledLogs, executedLogs, canceledLogs, grantedLogs] = await Promise.all([
    scanLogs({ address: accessManager, event: OPERATION_SCHEDULED }),
    scanLogs({ address: accessManager, event: OPERATION_EXECUTED }),
    scanLogs({ address: accessManager, event: OPERATION_CANCELED }),
    scanLogs({ address: accessManager, event: ROLE_GRANTED }),
  ]);

  // --- roles
  const candidates = [
    { account: R10_NETWORK, label: "The network" },
    ...R10_HOLDERS_AT_GENESIS.map((holder) => ({ account: holder.account, label: holder.label })),
    ...(a.openGate ? [{ account: a.openGate, label: "The test-only open gate" }] : []),
    ...(options.extraAccounts ?? []),
    ...grantedLogs.map((log) => ({ account: log.args.account, label: "" })),
  ].filter((candidate, index, all) => all.findIndex((other) => sameAddress(other.account, candidate.account)) === index);
  const rolesPromise = Promise.all(
    R10_ROLES.map(async (role): Promise<RoleState> => {
      const id = BigInt(role.id);
      const checked = await Promise.all(
        candidates.map(async (candidate) => {
          const [isMember, executionDelay] = await client.readContract({ ...manager, functionName: "hasRole", args: [id, candidate.account] });
          return { ...candidate, isMember, executionDelay };
        })
      );
      return { id, name: role.name, executionDelay: role.executionDelay, holders: checked.filter((holder) => holder.isMember) };
    })
  );

  // --- governed functions
  const roleIds = new Map(R10_ROLES.map((role) => [role.name, BigInt(role.id)]));
  const functionsPromise = Promise.all(
    functionsTable.map(async (governed): Promise<GovernedFunction> => {
      // The manager's own functions are guarded inside it, not through a target role.
      const roleIdNow = sameAddress(governed.address, accessManager)
        ? (roleIds.get(governed.role) ?? 0n)
        : await client.readContract({ ...manager, functionName: "getTargetFunctionRole", args: [governed.address, governed.selector] });
      return {
        contract: governed.contract,
        address: governed.address,
        signature: governed.signature,
        role: governed.role,
        delay: governed.delay,
        roleIdNow,
        unchanged: roleIdNow === roleIds.get(governed.role),
        note: governed.note ?? null,
      };
    })
  );

  const settingsPromise = readSettings(contracts);

  // --- scheduled calls: every OperationScheduled not closed, confirmed by its schedule
  const open = openOperations(
    scheduledLogs.map((log) => ({ ...log.args })),
    [...executedLogs, ...canceledLogs].map((log) => ({ operationId: log.args.operationId, nonce: log.args.nonce }))
  );
  const scheduledPromise = Promise.all(
    open.map(async (operation): Promise<ScheduledCall | null> => {
      const executableAt = await client.readContract({ ...manager, functionName: "getSchedule", args: [operation.operationId] });
      // Zero: executed, canceled or expired.
      if (executableAt === 0) return null;
      return {
        operationId: operation.operationId,
        caller: operation.caller,
        target: operation.target,
        what: describeScheduledCall(functionsTable, operation.target, operation.data),
        data: operation.data,
        executableAt,
        ready: BigInt(executableAt) <= now,
      };
    })
  ).then((calls) => calls.filter((call): call is ScheduledCall => call !== null).sort((x, y) => x.executableAt - y.executableAt));

  // --- network and pending network, auction pauses, minter permissions, the museum
  const restPromise = Promise.all([
    client.readContract({ ...manager, functionName: "network" }),
    client.readContract({ ...manager, functionName: "pendingNetwork" }),
    client.readContract({ address: a.englishAuction, abi: englishAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.editionAuction, abi: editionAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.independentEditionAuction, abi: independentEditionAuctionAbi, functionName: "paused" }),
    client.readContract({ address: a.stream, abi: streamAbi, functionName: "isMinter", args: [a.englishAuction] }),
    client.readContract({ address: a.streamEditions, abi: streamEditionsAbi, functionName: "isMinter", args: [a.editionAuction] }),
    client.readContract({ address: a.economics, abi: economicsAbi, functionName: "museum" }),
  ] as const);
  const products = [
    ["stream", PRODUCT.STREAM],
    ["editions", PRODUCT.EDITIONS],
    ["independent", PRODUCT.INDEPENDENT],
  ] as const;
  const economicsPromise = Promise.all(
    products.map(async ([product, id]) => {
      const terms = await client.readContract({ address: a.economics, abi: economicsAbi, functionName: "economics", args: [id] });
      return { product, feeRecipient: terms.feeRecipient, feeShare: terms.feeShare, royaltyRate: terms.royaltyRate };
    })
  );

  const [modules, moduleDelays, roles, functions, settings, scheduled, rest, economics] = await Promise.all([
    modulesPromise,
    moduleDelaysPromise,
    rolesPromise,
    functionsPromise,
    settingsPromise,
    scheduledPromise,
    restPromise,
    economicsPromise,
  ]);
  const [network, pendingNetwork, englishPaused, editionPaused, independentPaused, auctionMints, editionMints, museum] = rest;
  return {
    network,
    pendingNetwork: isZeroAddress(pendingNetwork) ? null : pendingNetwork,
    networkUnchanged: sameAddress(network, R10_NETWORK),
    accessManager,
    modules,
    moduleDelays,
    roles,
    functions,
    settings,
    scheduled,
    paused: { englishAuction: englishPaused, editionAuction: editionPaused, independentEditionAuction: independentPaused },
    minters: { englishAuctionOnStream: auctionMints, editionAuctionOnEditions: editionMints },
    economics,
    museum,
    readAt: now,
  };
}

/** The table rows, exported for tests. */
export const R10_GOVERNANCE_TABLE = { functions: R10_FUNCTIONS, roles: R10_ROLES, settings: R10_SETTINGS, slots: R10_SLOTS } as const;
