import {
  BaseError,
  ContractFunctionRevertedError,
  decodeErrorResult,
  keccak256,
  parseAbi,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
  type HttpTransportConfig,
} from "viem";
import { PROVENANCE_REGISTRY_READ_ABI as abi } from "./abi";
import {
  ERC165_INTERFACE_ID,
  ERC165_INVALID_INTERFACE_ID,
  ONCHAIN_MUSEUM_NETWORK,
  ONCHAIN_MUSEUM_SOURCE,
} from "./constants";
import type { OnchainHashRef } from "./verify";

/** Calls per `eth_call` to Multicall3; sized well under RPC gas caps. */
const MULTICALL_BATCH = 120;
/**
 * Subject IDs per `subjects(offset, limit)` call. Each page is its own
 * `eth_call`, so no call grows with the registry.
 */
const SUBJECT_PAGE = 1_000;
const RPC_TIMEOUT_MS = 15_000;
const RPC_RETRIES = 4;

/**
 * The reverts with which `current` says a subject has no live version: the
 * whole subject is deleted, or every one of its versions is.
 */
const NO_LIVE_VERSION_ERRORS = parseAbi([
  "error SubjectIsDeleted(bytes32 subjectId)",
  "error NoCurrentVersion(bytes32 subjectId)",
]);
const NO_LIVE_VERSION_NAMES = new Set<string>([
  "SubjectIsDeleted",
  "NoCurrentVersion",
]);

export interface RegistryVersion {
  readonly version: number;
  readonly sequence: number;
  readonly releaseId: number;
  readonly schemaId: Hex;
  readonly contentHash: OnchainHashRef;
  readonly effectiveAt: number;
  readonly publishedAt: number;
  readonly publisher: Address;
  readonly deleted: boolean;
  readonly deletionId: number;
  readonly cid: Hex;
  readonly arweaveId: Hex;
  readonly label: string;
}

export interface RegistrySubject {
  readonly subjectId: Hex;
  readonly recordType: Hex;
  readonly versionCount: number;
  /** The sequence of the subject's first version, which places it in a release. */
  readonly firstSequence: number;
  readonly liveVersionCount: number;
  readonly deleted: boolean;
  readonly deletionId: number;
  /** `current`, or `latest` when the subject has no live version. */
  readonly version: RegistryVersion;
}

export interface RegistryRelease {
  readonly releaseId: number;
  readonly isSealed: boolean;
  readonly openedAt: number;
  readonly sealedAt: number;
  readonly firstSequence: number;
  readonly recordCount: number;
  readonly openedBy: Address;
  readonly manifestCid: Hex;
  readonly manifestHash: OnchainHashRef;
  /** Optional root content ID; `0x` when the release has none. */
  readonly rootCid: Hex;
  readonly sourceCommit: Hex;
  readonly label: string;
}

export interface RegistryDeletion {
  readonly deletionId: number;
  readonly subjectId: Hex;
  readonly reasonDigest: Hex;
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly wholeSubject: boolean;
  readonly deletedAt: number;
}

export interface RegistrySchema {
  readonly schemaId: Hex;
  readonly literal: string;
  readonly documentHash: OnchainHashRef;
  readonly cid: Hex;
  readonly documentLength: number;
}

export interface RegistryChecks {
  readonly chainId: number;
  readonly codeHash: Hex | null;
  readonly codeHashMatches: boolean;
  readonly supportsRegistryInterface: boolean;
  readonly erc165Conforms: boolean;
  readonly owner: Address;
  readonly ownerMatches: boolean;
  readonly frozen: boolean;
  readonly successor: Address;
}

/**
 * Which pin the contract at the configured address failed: the runtime code
 * hash of the build, the registry and ERC-165 interfaces, or the owner.
 */
export type RegistryTrustFailure = "code" | "interface" | "owner";

/**
 * Thrown before any record is read when the contract at the configured
 * address is not the registry `ONCHAIN_MUSEUM_SOURCE` names. The server then
 * shows the Museum as unavailable, and Verify reports the failure.
 */
export class RegistryTrustError extends Error {
  readonly failure: RegistryTrustFailure;

  constructor(failure: RegistryTrustFailure) {
    super(`registry_wrong_${failure}`);
    this.name = "RegistryTrustError";
    this.failure = failure;
  }
}

/** The first pin the checks fail, in the order they are read; null when none. */
export function registryTrustFailure(
  checks: Pick<
    RegistryChecks,
    | "codeHashMatches"
    | "supportsRegistryInterface"
    | "erc165Conforms"
    | "ownerMatches"
  >
): RegistryTrustFailure | null {
  if (!checks.codeHashMatches) return "code";
  if (!checks.supportsRegistryInterface || !checks.erc165Conforms) {
    return "interface";
  }
  if (!checks.ownerMatches) return "owner";
  return null;
}

/**
 * The successor a frozen registry names, or null. The registry checks only
 * that the successor address holds code (rule AUT-5), so this is the owner's
 * statement, not a checked registry.
 */
export function registrySuccessor(
  checks: Pick<RegistryChecks, "frozen" | "successor">
): Address | null {
  return checks.frozen && checks.successor.toLowerCase() !== zeroAddress
    ? checks.successor
    : null;
}

/** A frozen registry: it takes no new records. */
export interface RegistryFreeze {
  /** The successor its owner named; null when it names none. */
  readonly successor: Address | null;
}

/** The freeze, with the successor the registry names; null while it is open. */
export function registryFreeze(
  checks: Pick<RegistryChecks, "frozen" | "successor">
): RegistryFreeze | null {
  return checks.frozen ? { successor: registrySuccessor(checks) } : null;
}

export interface RegistrySnapshot {
  readonly registry: Address;
  readonly blockNumber: number;
  /**
   * The hash of the block the snapshot was read at, so a reader can compare
   * this answer with another RPC or an explorer. Null for a saved fixture.
   */
  readonly blockHash: Hex | null;
  readonly blockTimestamp: number;
  readonly checks: RegistryChecks;
  /**
   * The sealed releases. A read from the chain leaves out a release that is
   * still open, and its versions and subjects with it (`sealedReleasesOnly`).
   */
  readonly releases: readonly RegistryRelease[];
  readonly recordTypes: Readonly<Record<Hex, string>>;
  readonly canonicalizations: Readonly<Record<Hex, string>>;
  readonly schemas: Readonly<Record<Hex, RegistrySchema>>;
  /**
   * Every deletion in the registry's log, including those of versions and
   * subjects an open release added, which `subjects` leaves out.
   */
  readonly deletions: readonly RegistryDeletion[];
  readonly subjects: readonly RegistrySubject[];
  readonly rpc: { readonly httpRequests: number; readonly ethCalls: number };
}

type Version = {
  version: number;
  sequence: number;
  releaseId: number;
  schemaId: Hex;
  contentHash: { algorithm: number; digest: Hex; canonicalizationId: Hex };
  effectiveAt: bigint;
  publishedAt: number;
  publisher: Address;
  deleted: boolean;
  deletionId: number;
  cid: Hex;
  arweaveId: Hex;
  label: string;
};

function toVersion(raw: Version): RegistryVersion {
  return {
    version: raw.version,
    sequence: raw.sequence,
    releaseId: raw.releaseId,
    schemaId: raw.schemaId,
    contentHash: { ...raw.contentHash },
    effectiveAt: Number(raw.effectiveAt),
    publishedAt: raw.publishedAt,
    publisher: raw.publisher,
    deleted: raw.deleted,
    deletionId: raw.deletionId,
    cid: raw.cid,
    arweaveId: raw.arweaveId,
    label: raw.label,
  };
}

interface Counter {
  httpRequests: number;
  ethCalls: number;
}

function countRequest(counter: Counter, body: unknown): void {
  counter.httpRequests += 1;
  if (typeof body !== "string") return;
  try {
    const parsed: unknown = JSON.parse(body);
    counter.ethCalls += Array.isArray(parsed) ? parsed.length : 1;
  } catch {
    counter.ethCalls += 1;
  }
}

type RegistryClientFactory = (options: {
  readonly chain: typeof ONCHAIN_MUSEUM_NETWORK.chain;
  readonly rpcUrl: string;
  readonly retryCount: number;
  readonly retryDelay: number;
  readonly timeoutMs: number;
  readonly onFetchRequest: NonNullable<HttpTransportConfig["onFetchRequest"]>;
}) => PublicClient;

function createOnchainMuseumClient(
  createClient: RegistryClientFactory,
  counter: Counter,
  rpcUrl: string = ONCHAIN_MUSEUM_SOURCE.rpcUrl
): PublicClient {
  return createClient({
    chain: ONCHAIN_MUSEUM_NETWORK.chain,
    rpcUrl,
    retryCount: RPC_RETRIES,
    retryDelay: 250,
    timeoutMs: RPC_TIMEOUT_MS,
    onFetchRequest: (request, init) => {
      countRequest(counter, init.body ?? request.body);
    },
  });
}

type Call = {
  readonly address: Address;
  readonly abi: typeof abi;
  readonly functionName: string;
  readonly args?: readonly unknown[];
};

type ReadResult =
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly error: unknown };
type MulticallEntry = {
  readonly status: string;
  readonly result?: unknown;
  readonly error?: unknown;
};

/**
 * Reads many calls at one block through Multicall3, `batch` calls per
 * `eth_call`. A failed call stays a failure with the error viem gave it, such
 * as a revert of `current` on a deleted subject. A batch the transport could
 * not deliver after its retries fails every call in it.
 */
async function readMany(
  client: PublicClient,
  blockNumber: bigint,
  calls: readonly Call[],
  batch: number = MULTICALL_BATCH
): Promise<ReadResult[]> {
  const results: ReadResult[] = [];
  for (let start = 0; start < calls.length; start += batch) {
    const chunk = calls.slice(start, start + batch);
    const entries = (await client.multicall({
      contracts: chunk as never,
      allowFailure: true,
      blockNumber,
      batchSize: 0,
    })) as readonly MulticallEntry[];
    for (const entry of entries) {
      results.push(
        entry.status === "success"
          ? { ok: true, value: entry.result }
          : { ok: false, error: entry.error }
      );
    }
  }
  return results;
}

function required(entry: ReadResult | undefined, what: string): unknown {
  if (!entry?.ok) throw new Error(`registry_read_failed:${what}`);
  return entry.value;
}

/** Splits a flat result list back into the groups it was requested in. */
function splitter(results: readonly ReadResult[]) {
  let offset = 0;
  return (count: number): ReadResult[] => {
    const slice = results.slice(offset, offset + count);
    offset += count;
    return slice;
  };
}

const call = (functionName: string, args?: readonly unknown[]): Call => ({
  address: ONCHAIN_MUSEUM_SOURCE.registry,
  abi,
  functionName,
  ...(args === undefined ? {} : { args }),
});

function range(count: number, from = 0): number[] {
  return Array.from({ length: count }, (_, index) => index + from);
}

interface HeadReads {
  readonly supportsRegistryInterface: boolean;
  readonly erc165Conforms: boolean;
  readonly owner: Address;
  readonly frozen: boolean;
  readonly successor: Address;
  readonly subjectCount: number;
  readonly releaseCount: number;
  readonly deletionCount: number;
  readonly recordTypeCount: number;
  readonly schemaCount: number;
  readonly canonicalizationCount: number;
}

async function readHead(
  rpc: PublicClient,
  blockNumber: bigint
): Promise<HeadReads> {
  const head = await readMany(rpc, blockNumber, [
    call("supportsInterface", [ONCHAIN_MUSEUM_SOURCE.build.interfaceId]),
    call("supportsInterface", [ERC165_INTERFACE_ID]),
    call("supportsInterface", [ERC165_INVALID_INTERFACE_ID]),
    call("owner"),
    call("frozen"),
    call("successor"),
    call("subjectCount"),
    call("releaseCount"),
    call("deletionCount"),
    call("recordTypeCount"),
    call("schemaCount"),
    call("canonicalizationCount"),
  ]);
  const count = (index: number, what: string) =>
    Number(required(head[index], what) as bigint | number);
  return {
    supportsRegistryInterface: required(head[0], "interface") === true,
    erc165Conforms:
      required(head[1], "erc165") === true &&
      required(head[2], "erc165_invalid") === false,
    owner: required(head[3], "owner") as Address,
    frozen: required(head[4], "frozen") === true,
    successor: required(head[5], "successor") as Address,
    subjectCount: count(6, "subjectCount"),
    releaseCount: count(7, "releaseCount"),
    deletionCount: count(8, "deletionCount"),
    recordTypeCount: count(9, "recordTypeCount"),
    schemaCount: count(10, "schemaCount"),
    canonicalizationCount: count(11, "canonicalizationCount"),
  };
}

interface Listing {
  readonly subjectIds: readonly Hex[];
  readonly releases: readonly RegistryRelease[];
  readonly deletions: readonly RegistryDeletion[];
  readonly recordTypeIds: readonly Hex[];
  readonly schemaIds: readonly Hex[];
  readonly canonicalizationIds: readonly Hex[];
}

function toRelease(raw: RegistryRelease): RegistryRelease {
  return {
    releaseId: raw.releaseId,
    isSealed: raw.isSealed,
    openedAt: raw.openedAt,
    sealedAt: raw.sealedAt,
    firstSequence: raw.firstSequence,
    recordCount: raw.recordCount,
    openedBy: raw.openedBy,
    manifestCid: raw.manifestCid,
    manifestHash: { ...raw.manifestHash },
    rootCid: raw.rootCid,
    sourceCommit: raw.sourceCommit,
    label: raw.label,
  };
}

function toDeletion(
  raw: Omit<RegistryDeletion, "deletionId">,
  deletionId: number
): RegistryDeletion {
  return {
    deletionId,
    subjectId: raw.subjectId,
    reasonDigest: raw.reasonDigest,
    fromVersion: raw.fromVersion,
    toVersion: raw.toVersion,
    wholeSubject: raw.wholeSubject,
    deletedAt: raw.deletedAt,
  };
}

/**
 * Every subject ID, `SUBJECT_PAGE` per call. Each page must hold the number
 * of IDs `subjectCount` leaves for it, or the read fails.
 */
async function readSubjectIds(
  rpc: PublicClient,
  blockNumber: bigint,
  count: number
): Promise<Hex[]> {
  const offsets = range(Math.ceil(count / SUBJECT_PAGE)).map(
    (page) => page * SUBJECT_PAGE
  );
  const pages = await readMany(
    rpc,
    blockNumber,
    offsets.map((offset) =>
      call("subjects", [BigInt(offset), BigInt(SUBJECT_PAGE)])
    ),
    1
  );
  return offsets.flatMap((offset, page) => {
    const ids = required(pages[page], "subjects") as readonly Hex[];
    if (ids.length !== Math.min(SUBJECT_PAGE, count - offset)) {
      throw new Error("registry_read_failed:subjects");
    }
    return ids;
  });
}

async function readListing(
  rpc: PublicClient,
  blockNumber: bigint,
  head: HeadReads
): Promise<Listing> {
  const [subjectIds, listed] = await Promise.all([
    readSubjectIds(rpc, blockNumber, head.subjectCount),
    readMany(rpc, blockNumber, [
      ...range(head.releaseCount, 1).map((id) => call("getRelease", [id])),
      ...range(head.deletionCount, 1).map((id) => call("deletion", [id])),
      ...range(head.recordTypeCount).map((i) =>
        call("recordTypeAt", [BigInt(i)])
      ),
      ...range(head.schemaCount).map((i) => call("schemaAt", [BigInt(i)])),
      ...range(head.canonicalizationCount).map((i) =>
        call("canonicalizationAt", [BigInt(i)])
      ),
    ]),
  ]);
  const take = splitter(listed);
  const ids = (entries: ReadResult[], what: string) =>
    entries.map((entry) => required(entry, what) as Hex);
  const releases = take(head.releaseCount).map((entry, index) =>
    toRelease(required(entry, `release_${index + 1}`) as RegistryRelease)
  );
  const deletions = take(head.deletionCount).map((entry, index) =>
    toDeletion(
      required(entry, `deletion_${index + 1}`) as Omit<
        RegistryDeletion,
        "deletionId"
      >,
      index + 1
    )
  );
  return {
    subjectIds,
    releases,
    deletions,
    recordTypeIds: ids(take(head.recordTypeCount), "recordTypeAt"),
    schemaIds: ids(take(head.schemaCount), "schemaAt"),
    canonicalizationIds: ids(
      take(head.canonicalizationCount),
      "canonicalizationAt"
    ),
  };
}

type SubjectRaw = {
  recordType: Hex;
  versionCount: number;
  firstSequence: number;
  liveVersionCount: number;
  deleted: boolean;
  deletionId: number;
};

function toSubject(
  subjectId: Hex,
  raw: SubjectRaw,
  version: Version
): RegistrySubject {
  return {
    subjectId,
    recordType: raw.recordType,
    versionCount: raw.versionCount,
    firstSequence: raw.firstSequence,
    liveVersionCount: raw.liveVersionCount,
    deleted: raw.deleted,
    deletionId: raw.deletionId,
    version: toVersion(version),
  };
}

interface Registrations {
  readonly recordTypes: Record<Hex, string>;
  readonly schemas: Record<Hex, RegistrySchema>;
  readonly canonicalizations: Record<Hex, string>;
}

function toRegistrations(
  listing: Listing,
  take: (count: number) => ReadResult[]
): Registrations {
  const { recordTypeIds, schemaIds, canonicalizationIds } = listing;
  const recordTypes: Record<Hex, string> = {};
  take(recordTypeIds.length).forEach((entry, index) => {
    const raw = required(entry, "recordType") as { literal: string };
    recordTypes[recordTypeIds[index] as Hex] = raw.literal;
  });
  const schemas: Record<Hex, RegistrySchema> = {};
  take(schemaIds.length).forEach((entry, index) => {
    const id = schemaIds[index] as Hex;
    const raw = required(entry, "schema") as Omit<RegistrySchema, "schemaId">;
    schemas[id] = {
      schemaId: id,
      literal: raw.literal,
      documentHash: { ...raw.documentHash },
      cid: raw.cid,
      documentLength: raw.documentLength,
    };
  });
  const canonicalizations: Record<Hex, string> = {};
  take(canonicalizationIds.length).forEach((entry, index) => {
    const raw = required(entry, "canonicalization") as { literal: string };
    canonicalizations[canonicalizationIds[index] as Hex] = raw.literal;
  });
  return { recordTypes, schemas, canonicalizations };
}

/**
 * Whether a failed `current(subjectId)` reverted with `SubjectIsDeleted` or
 * `NoCurrentVersion` for this subject. A transport failure, an empty answer
 * or any other revert is not that.
 */
function hasNoLiveVersion(
  entry: ReadResult | undefined,
  subjectId: Hex
): boolean {
  if (entry === undefined || entry.ok || !(entry.error instanceof BaseError)) {
    return false;
  }
  const reverted = entry.error.walk(
    (cause) => cause instanceof ContractFunctionRevertedError
  );
  if (!(reverted instanceof ContractFunctionRevertedError)) return false;
  if (reverted.raw === undefined) return false;
  try {
    const { errorName, args } = decodeErrorResult({
      abi: NO_LIVE_VERSION_ERRORS,
      data: reverted.raw,
    });
    const [revertedId]: readonly unknown[] = args;
    return (
      NO_LIVE_VERSION_NAMES.has(errorName) &&
      typeof revertedId === "string" &&
      revertedId.toLowerCase() === subjectId.toLowerCase()
    );
  } catch {
    return false;
  }
}

async function readDetails(
  rpc: PublicClient,
  blockNumber: bigint,
  listing: Listing
): Promise<Registrations & { readonly subjects: RegistrySubject[] }> {
  const { recordTypeIds, schemaIds, canonicalizationIds, subjectIds } = listing;
  const take = splitter(
    await readMany(rpc, blockNumber, [
      ...recordTypeIds.map((id) => call("recordType", [id])),
      ...schemaIds.map((id) => call("schema", [id])),
      ...canonicalizationIds.map((id) => call("canonicalization", [id])),
      ...subjectIds.flatMap((id) => [
        call("subject", [id]),
        call("current", [id]),
      ]),
    ])
  );
  const registrations = toRegistrations(listing, take);

  // `current` reverts for a subject with no live version; read `latest` then.
  // Any other failure of `current` fails the read: `latest` can be a deleted
  // version of a subject that still has a live one.
  const pairs = take(subjectIds.length * 2);
  const missing = subjectIds
    .map((_, index) => index)
    .filter((index) => !pairs[index * 2 + 1]?.ok);
  for (const index of missing) {
    if (!hasNoLiveVersion(pairs[index * 2 + 1], subjectIds[index] as Hex)) {
      throw new Error("registry_read_failed:current");
    }
  }
  const latest = await readMany(
    rpc,
    blockNumber,
    missing.map((index) => call("latest", [subjectIds[index]]))
  );
  const latestByIndex = new Map(
    missing.map((subjectIndex, position) => [
      subjectIndex,
      required(latest[position], "latest") as Version,
    ])
  );
  const subjects = subjectIds.map((subjectId, index) => {
    const current = pairs[index * 2 + 1];
    const version = current?.ok
      ? (current.value as Version)
      : (latestByIndex.get(index) as Version);
    const raw = required(pairs[index * 2], "subject") as SubjectRaw;
    return toSubject(subjectId, raw, version);
  });
  return { ...registrations, subjects };
}

/**
 * The first sequence of the open release, or null when no release is open or
 * the open one holds no version yet (`getRelease` counts an open release's
 * versions live). At most one release is open, and it is the newest (rules
 * REL-2 and REL-4), so it holds every version from that sequence on.
 */
function openReleaseStart(releases: readonly RegistryRelease[]): number | null {
  const open = releases.filter((release) => !release.isSealed);
  return open.every((release) => release.recordCount === 0)
    ? null
    : Math.min(...open.map((release) => release.firstSequence));
}

/**
 * A subject whose newest versions may be in the open release, read from the
 * top down to the newest version a sealed release holds. That is a subject
 * whose live version is in the open release, which is read on down to the
 * newest sealed live version; one with no live version whose latest is in
 * the open release; and one whose live version is sealed with deleted
 * versions above it, which may be sealed or open.
 */
interface SealedWalk {
  readonly subject: RegistrySubject;
  /** Whether the newest sealed live version is still to be found. */
  readonly seeksCurrent: boolean;
  /** The next version to read, going down; 0 once version 1 is read. */
  next: number;
  /** Live versions read so far that the open release holds. */
  openLive: number;
  /** The newest version a sealed release holds, once read. */
  latest: RegistryVersion | null;
  /** The newest live version a sealed release holds, once known. */
  current: RegistryVersion | null;
}

/**
 * The walk a subject needs, or null when its versions are all sealed.
 * `subject.version` is `current`, every version above which is deleted, or
 * `latest` when no version is live.
 */
function startWalk(
  subject: RegistrySubject,
  openFrom: number
): SealedWalk | null {
  const { version, versionCount } = subject;
  const walk = { subject, openLive: 0, latest: null, current: null };
  if (version.deleted) {
    // No version is live, and `version` is the latest.
    return version.sequence < openFrom
      ? null
      : { ...walk, seeksCurrent: false, next: version.version - 1 };
  }
  if (version.sequence >= openFrom) {
    return {
      ...walk,
      seeksCurrent: true,
      next: version.version - 1,
      openLive: 1,
    };
  }
  // The live version is sealed; any version above it is deleted, and only
  // the sealed version count is unknown.
  return version.version === versionCount
    ? null
    : { ...walk, seeksCurrent: false, next: versionCount, current: version };
}

function step(walk: SealedWalk, version: RegistryVersion, openFrom: number) {
  if (version.version !== walk.next) {
    throw new Error("registry_read_failed:getVersion");
  }
  walk.next -= 1;
  if (walk.latest === null) {
    if (version.sequence >= openFrom) {
      if (!version.deleted) walk.openLive += 1;
      return;
    }
    walk.latest = version;
  }
  if (walk.seeksCurrent && walk.current === null && !version.deleted) {
    walk.current = version;
  }
}

function walkDone(walk: SealedWalk): boolean {
  if (walk.latest === null) {
    // Version 1 is sealed, since the subject's first sequence is.
    if (walk.next === 0) throw new Error("registry_read_failed:getVersion");
    return false;
  }
  return !walk.seeksCurrent || walk.current !== null || walk.next === 0;
}

/**
 * Reads each walk's next version, one `getVersion` per subject per round,
 * until every walk is done. An open release usually adds one version to a
 * subject, so most walks end in the first round.
 */
async function walkToSealed(
  rpc: PublicClient,
  blockNumber: bigint,
  walks: readonly SealedWalk[],
  openFrom: number
): Promise<void> {
  let pending = walks.filter((walk) => !walkDone(walk));
  while (pending.length > 0) {
    // The live version already read needs no second read.
    for (const walk of pending) {
      if (walk.next === walk.subject.version.version) {
        step(walk, walk.subject.version, openFrom);
      }
    }
    pending = pending.filter((walk) => !walkDone(walk));
    const read = await readMany(
      rpc,
      blockNumber,
      pending.map((walk) =>
        call("getVersion", [walk.subject.subjectId, walk.next])
      )
    );
    pending.forEach((walk, index) => {
      step(
        walk,
        toVersion(required(read[index], "getVersion") as Version),
        openFrom
      );
    });
    pending = pending.filter((walk) => !walkDone(walk));
  }
}

/**
 * A walked subject as the sealed releases leave it. One field can still
 * come from the open release: the owner can republish a subject with no
 * live version under a new record type (rule PUB-6), and versions carry no
 * record type, so such a subject keeps the new one while its sealed versions
 * are all deleted.
 */
function sealedSubject(
  walk: SealedWalk,
  deletions: readonly RegistryDeletion[]
): RegistrySubject {
  const { subject, current } = walk;
  const latest = walk.latest as RegistryVersion;
  // Publishing to a deleted subject restores it and keeps its deletion ID.
  // So the subject is deleted here if its last whole-subject deletion came
  // after every sealed version and no sealed version is live.
  const whole = deletions.find(
    (deletion) => deletion.deletionId === subject.deletionId
  );
  return {
    ...subject,
    versionCount: latest.version,
    liveVersionCount: subject.liveVersionCount - walk.openLive,
    deleted:
      current === null &&
      whole?.wholeSubject === true &&
      whole.toVersion >= latest.version,
    version: current ?? latest,
  };
}

/**
 * The registry as its sealed releases leave it. While a release is open, the
 * Museum is midway through publishing it, over several transactions, so the
 * pages, their counts and Verify leave out that release, the subjects it
 * adds and the versions it adds to others, until it is sealed. A deletion
 * takes effect at once: it clears the deleted version's content on chain, so
 * no reader can show that version again.
 */
async function sealedReleasesOnly(
  rpc: PublicClient,
  blockNumber: bigint,
  listing: Listing,
  subjects: readonly RegistrySubject[]
): Promise<{
  readonly releases: readonly RegistryRelease[];
  readonly subjects: readonly RegistrySubject[];
}> {
  const releases = listing.releases.filter((release) => release.isSealed);
  const openFrom = openReleaseStart(listing.releases);
  if (openFrom === null) return { releases, subjects };
  const sealed = subjects.filter((subject) => subject.firstSequence < openFrom);
  const walks = new Map<Hex, SealedWalk>();
  for (const subject of sealed) {
    const walk = startWalk(subject, openFrom);
    if (walk !== null) walks.set(subject.subjectId, walk);
  }
  await walkToSealed(rpc, blockNumber, [...walks.values()], openFrom);
  return {
    releases,
    subjects: sealed.map((subject) => {
      const walk = walks.get(subject.subjectId);
      return walk === undefined
        ? subject
        : sealedSubject(walk, listing.deletions);
    }),
  };
}

/**
 * Reads the whole registry from state at the latest finalized block, named
 * by its number and hash: the code and interface checks, every sealed
 * release, every registration and deletion, and every subject with its
 * current version, as the sealed releases leave them (`sealedReleasesOnly`).
 * It reads no subject from a contract whose code hash, interfaces or owner
 * differ from `ONCHAIN_MUSEUM_SOURCE`: it throws `RegistryTrustError` once
 * the head is read.
 */
export async function readRegistrySnapshot(
  client: PublicClient | RegistryClientFactory
): Promise<RegistrySnapshot> {
  const {
    registry,
    chainId: expectedChainId,
    owner,
    build,
  } = ONCHAIN_MUSEUM_SOURCE;
  const counter: Counter = { httpRequests: 0, ethCalls: 0 };
  const rpc =
    typeof client === "function"
      ? createOnchainMuseumClient(client, counter)
      : client;

  const block = await rpc.getBlock({ blockTag: "finalized" });
  const blockNumber = block.number;
  const [chainId, code] = await Promise.all([
    rpc.getChainId(),
    rpc.getCode({ address: registry, blockNumber }),
  ]);
  if (chainId !== expectedChainId) {
    throw new Error("registry_wrong_chain");
  }
  const codeHash = code === undefined || code === "0x" ? null : keccak256(code);
  const codeHashMatches =
    codeHash?.toLowerCase() === build.runtimeCodeHash.toLowerCase();
  // Other code answers nothing this reader can trust, so its head is not read.
  if (!codeHashMatches) throw new RegistryTrustError("code");
  const head = await readHead(rpc, blockNumber);
  const checks: RegistryChecks = {
    chainId,
    codeHash,
    codeHashMatches,
    supportsRegistryInterface: head.supportsRegistryInterface,
    erc165Conforms: head.erc165Conforms,
    owner: head.owner,
    ownerMatches: head.owner.toLowerCase() === owner.toLowerCase(),
    frozen: head.frozen,
    successor: head.successor,
  };
  const failure = registryTrustFailure(checks);
  if (failure !== null) throw new RegistryTrustError(failure);
  const listing = await readListing(rpc, blockNumber, head);
  const details = await readDetails(rpc, blockNumber, listing);
  const sealed = await sealedReleasesOnly(
    rpc,
    blockNumber,
    listing,
    details.subjects
  );

  return {
    registry,
    blockNumber: Number(blockNumber),
    blockHash: block.hash,
    blockTimestamp: Number(block.timestamp),
    checks,
    releases: sealed.releases,
    recordTypes: details.recordTypes,
    canonicalizations: details.canonicalizations,
    schemas: details.schemas,
    deletions: listing.deletions,
    subjects: sealed.subjects,
    rpc: { httpRequests: counter.httpRequests, ethCalls: counter.ethCalls },
  };
}
