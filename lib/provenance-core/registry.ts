// Copied from 6529-Collections/6529-provenance-app src/registry.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
// Reads a registry from contract state. readCurrentVersion is in current.ts and the label readers
// in labels.ts; the multicall helpers they share are in read.ts.
import {
  ContractFunctionRevertedError,
  keccak256,
  zeroAddress,
  type Address,
  type ContractFunctionReturnType,
  type Hex,
  type PublicClient,
} from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyGetReleaseAbi } from "./abi/legacy";
import {
  buildForCodeHash,
  ERC165_ID,
  ERC165_INVALID_ID,
  knownBuilds,
  type KnownBuild,
} from "./config/builds";
import {
  append,
  blockFor,
  checkCount,
  isRevert,
  MAX_VERSIONS_PER_CALL,
  multi,
  multiRange,
  MULTICALL_CHUNK,
  type Call,
} from "./read";

export type Version = ContractFunctionReturnType<typeof abi, "view", "current">;
export type Subject = ContractFunctionReturnType<typeof abi, "view", "subject">;
export type Release = ContractFunctionReturnType<typeof abi, "view", "getRelease">;
export type Schema = ContractFunctionReturnType<typeof abi, "view", "schema">;
export type Deletion = ContractFunctionReturnType<typeof abi, "view", "deletion">;
export type PublisherChange = ContractFunctionReturnType<typeof abi, "view", "publisherChangeAt">;
export type OwnerRecord = ContractFunctionReturnType<typeof abi, "view", "ownerAt">;
export type HashRef = Version["contentHash"];

/** Thrown when a client is on another chain than the one a registry or pin names. */
export class ChainMismatchError extends Error {
  constructor(
    readonly expected: number,
    readonly actual: number,
  ) {
    super(`The RPC endpoint is on chain ${actual}, not chain ${expected}.`);
    this.name = "ChainMismatchError";
  }
}

/**
 * Throws ChainMismatchError unless the client's endpoint answers eth_chainId with `expected`. A
 * registry and a Safe can sit at the same addresses on two chains, so the address alone does not
 * say which chain a read came from.
 */
export async function assertChain(client: PublicClient, expected: number): Promise<void> {
  const actual = await client.getChainId();
  if (actual !== expected) throw new ChainMismatchError(expected, actual);
}

/**
 * The custom error a contract call reverted with, such as "UnknownSubject", found through the
 * error's causes. Undefined for a transport error, a revert without data, or an error the ABI does
 * not name.
 */
export function revertErrorName(e: unknown): string | undefined {
  let cur: unknown = e;
  for (let depth = 0; depth < 8 && cur instanceof Error; depth++) {
    if (cur instanceof ContractFunctionRevertedError) return cur.data?.errorName;
    cur = cur.cause;
  }
  return undefined;
}

export interface RegistryCheck {
  hasCode: boolean;
  codeHash?: Hex | undefined;
  codeBytes: number;
  build?: KnownBuild | undefined;
  /** supportsInterface results; undefined when the call reverted. */
  erc165?: boolean | undefined;
  invalidIdRejected?: boolean | undefined;
  interfaces: { build: KnownBuild; supported?: boolean | undefined }[];
}

/**
 * Checks an address the way the contract's integrator guide describes: ERC-165 detection, then the
 * runtime code hash, all at one block: `blockNumber`, or the finalized block (`readBlockNumber`).
 * With `chainId`, it first throws ChainMismatchError when the client is on another chain. A
 * transport error throws; only a revert counts as "not supported".
 */
export async function checkRegistry(
  client: PublicClient,
  address: Address,
  options: { chainId?: number; blockNumber?: bigint } = {},
): Promise<RegistryCheck> {
  if (options.chainId !== undefined) await assertChain(client, options.chainId);
  const blockNumber = await blockFor(client, options.blockNumber);
  const code = await client.getCode({ address, blockNumber });
  if (!code || code === "0x") return { hasCode: false, codeBytes: 0, interfaces: [] };
  const codeHash = keccak256(code);
  const call = async (id: Hex) => {
    try {
      return await client.readContract({
        address,
        abi,
        functionName: "supportsInterface",
        args: [id],
        blockNumber,
      });
    } catch (e) {
      if (isRevert(e)) return undefined;
      throw e;
    }
  };
  const [erc165, invalid, ...ifaces] = await Promise.all([
    call(ERC165_ID),
    call(ERC165_INVALID_ID),
    ...knownBuilds.map((b) => call(b.interfaceId)),
  ]);
  return {
    hasCode: true,
    codeHash,
    codeBytes: (code.length - 2) / 2,
    build: buildForCodeHash(codeHash),
    erc165,
    invalidIdRejected: invalid === undefined ? undefined : !invalid,
    interfaces: knownBuilds.map((build, i) => ({ build, supported: ifaces[i] })),
  };
}

export interface Overview {
  owner: Address;
  pendingOwner: Address;
  frozen: boolean;
  frozenAt: number;
  successor: Address;
  subjectCount: number;
  sequenceCount: number;
  releaseCount: number;
  openReleaseId: number;
  deletionCount: number;
  schemaCount: number;
  recordTypeCount: number;
  canonicalizationCount: number;
  ownerCount: number;
  publisherChangeCount: number;
}

const OVERVIEW_FIELDS = [
  "owner",
  "pendingOwner",
  "frozen",
  "frozenAt",
  "successor",
  "subjectCount",
  "sequenceCount",
  "releaseCount",
  "openReleaseId",
  "deletionCount",
  "schemaCount",
  "recordTypeCount",
  "canonicalizationCount",
  "ownerCount",
  "publisherChangeCount",
] as const;

/**
 * Reads the registry's counters and state at one block: `blockNumber`, or the finalized block
 * (`readBlockNumber`). With `chainId`, throws ChainMismatchError first on another chain.
 */
export async function readOverview(
  client: PublicClient,
  address: Address,
  options: { chainId?: number; blockNumber?: bigint } = {},
): Promise<Overview> {
  if (options.chainId !== undefined) await assertChain(client, options.chainId);
  const values = await multi<unknown>(
    client,
    OVERVIEW_FIELDS.map((functionName) => ({ address, abi, functionName })),
    options.blockNumber,
  );
  const o: Record<string, unknown> = {};
  OVERVIEW_FIELDS.forEach((k, i) => {
    const v = values[i];
    o[k] = typeof v === "bigint" ? Number(v) : v;
  });
  return o as unknown as Overview;
}

export interface Registration {
  id: Hex;
  literal: string;
  registeredAt: number;
}
export interface SchemaRegistration extends Registration {
  documentHash: HashRef;
  cid: Hex;
  chunkCount: number;
  documentLength: number;
}
export interface CanonicalizationRegistration extends Registration {
  specCid: Hex;
}

export interface Registrations {
  canonicalizations: CanonicalizationRegistration[];
  recordTypes: Registration[];
  schemas: SchemaRegistration[];
}

export async function readRegistrations(
  client: PublicClient,
  address: Address,
  o: Overview,
  block?: bigint,
): Promise<Registrations> {
  const blockNumber = await blockFor(client, block);
  const [canonIds, typeIds, schemaIds] = await Promise.all([
    multiRange<Hex>(
      client,
      o.canonicalizationCount,
      (i) => ({ address, abi, functionName: "canonicalizationAt", args: [BigInt(i)] }),
      blockNumber,
    ),
    multiRange<Hex>(
      client,
      o.recordTypeCount,
      (i) => ({ address, abi, functionName: "recordTypeAt", args: [BigInt(i)] }),
      blockNumber,
    ),
    multiRange<Hex>(
      client,
      o.schemaCount,
      (i) => ({ address, abi, functionName: "schemaAt", args: [BigInt(i)] }),
      blockNumber,
    ),
  ]);
  type C = { literal: string; specCid: Hex; registeredAt: number };
  type T = { literal: string; registeredAt: number };
  const [canons, types, schemas] = await Promise.all([
    multi<C>(
      client,
      canonIds.map((id) => ({ address, abi, functionName: "canonicalization", args: [id] })),
      blockNumber,
    ),
    multi<T>(
      client,
      typeIds.map((id) => ({ address, abi, functionName: "recordType", args: [id] })),
      blockNumber,
    ),
    multi<Schema>(
      client,
      schemaIds.map((id) => ({ address, abi, functionName: "schema", args: [id] })),
      blockNumber,
    ),
  ]);
  return {
    canonicalizations: canons.map((c, i) => ({
      id: canonIds[i]!,
      literal: c.literal,
      specCid: c.specCid,
      registeredAt: Number(c.registeredAt),
    })),
    recordTypes: types.map((t, i) => ({
      id: typeIds[i]!,
      literal: t.literal,
      registeredAt: Number(t.registeredAt),
    })),
    schemas: schemas.map((s, i) => ({
      id: schemaIds[i]!,
      literal: s.literal,
      registeredAt: Number(s.registeredAt),
      documentHash: s.documentHash,
      cid: s.cid,
      chunkCount: s.chunks.length,
      documentLength: Number(s.documentLength),
    })),
  };
}

/** Maps an ID to its literal across the three registries, for display. */
export function literalIndex(r: Registrations | undefined): Map<string, string> {
  const m = new Map<string, string>();
  if (!r) return m;
  for (const x of [...r.canonicalizations, ...r.recordTypes, ...r.schemas])
    m.set(x.id.toLowerCase(), x.literal);
  return m;
}

export interface SubjectSummary {
  id: Hex;
  subject: Subject;
  latest?: Version | undefined;
}

export async function readSubjectPage(
  client: PublicClient,
  address: Address,
  offset: number,
  limit: number,
  blockNumber?: bigint,
): Promise<SubjectSummary[]> {
  const block = await blockFor(client, blockNumber);
  const ids = (await client.readContract({
    address,
    abi,
    functionName: "subjects",
    args: [BigInt(offset), BigInt(limit)],
    blockNumber: block,
  })) as readonly Hex[];
  return readSubjectSummaries(client, address, ids, block);
}

export async function readSubjectSummaries(
  client: PublicClient,
  address: Address,
  ids: readonly Hex[],
  blockNumber?: bigint,
): Promise<SubjectSummary[]> {
  const block = await blockFor(client, blockNumber);
  const subjects = await multi<Subject>(
    client,
    ids.map((id) => ({ address, abi, functionName: "subject", args: [id] })),
    block,
  );
  const latest = await multi<Version>(
    client,
    ids.map((id) => ({ address, abi, functionName: "latest", args: [id] })),
    block,
  );
  return ids.map((id, i) => ({ id, subject: subjects[i]!, latest: latest[i] }));
}

export async function readVersions(
  client: PublicClient,
  address: Address,
  subjectId: Hex,
  versionCount: number,
  blockNumber?: bigint,
): Promise<Version[]> {
  const block = await blockFor(client, blockNumber);
  const out: Version[] = [];
  const page = 50;
  for (let from = 1; from <= versionCount; from += page) {
    const res = (await client.readContract({
      address,
      abi,
      functionName: "getVersions",
      args: [subjectId, from, page],
      blockNumber: block,
    })) as readonly Version[];
    out.push(...res);
  }
  return out;
}

/**
 * The known build at `address`, from its runtime code hash, or undefined for unknown code.
 */
export async function readBuild(
  client: PublicClient,
  address: Address,
  blockNumber?: bigint,
): Promise<KnownBuild | undefined> {
  const code = await client.getCode({ address, blockNumber: await blockFor(client, blockNumber) });
  return code ? buildForCodeHash(keccak256(code)) : undefined;
}

/**
 * Whether `getRelease` at a registry of this build returns `sealedBy`. Test builds 1 and 2 do not;
 * unknown code is read with the pinned ABI.
 */
export function releaseHasSealedBy(build: KnownBuild | undefined): boolean {
  return build === undefined || build.sealedBy;
}

/**
 * Releases `from` to `from + count - 1`, a page of `pageSize` (500 by default) at a time, all read
 * at one block: `blockNumber`, or the finalized block when the first page is read. Memory holds one
 * page. `from` and `pageSize` must be at least 1 and `count` at least 0, or it throws a RangeError
 * before any read. A registry of test build 1 or 2 does not record who sealed a release,
 * so `sealedBy` reads as the zero address there.
 */
export async function* iterateReleases(
  client: PublicClient,
  address: Address,
  count: number,
  o: { from?: number | undefined; pageSize?: number | undefined; blockNumber?: bigint | undefined } = {},
): AsyncGenerator<Release[]> {
  checkCount("count", count, 0);
  const first = checkCount("from", o.from ?? 1, 1);
  const pageSize = checkCount("pageSize", o.pageSize ?? 500, 1);
  const blockNumber = await blockFor(client, o.blockNumber);
  const withSealedBy = releaseHasSealedBy(await readBuild(client, address, blockNumber));
  for (let start = 0; start < count; start += pageSize) {
    const n = Math.min(pageSize, count - start);
    const page = await multiRange<Release>(
      client,
      n,
      (k) => ({
        address,
        abi: withSealedBy ? abi : legacyGetReleaseAbi,
        functionName: "getRelease",
        args: [first + start + k],
      }),
      blockNumber,
    );
    yield withSealedBy ? page : page.map((r) => ({ ...r, sealedBy: zeroAddress }));
  }
}

/** Releases 1 to `count`, read at one block. `iterateReleases` reads them a page at a time. */
export async function readReleases(
  client: PublicClient,
  address: Address,
  count: number,
  blockNumber?: bigint,
): Promise<Release[]> {
  const out: Release[] = [];
  for await (const page of iterateReleases(client, address, count, { blockNumber })) append(out, page);
  return out;
}

export async function readDeletions(
  client: PublicClient,
  address: Address,
  count: number,
  blockNumber?: bigint,
): Promise<Deletion[]> {
  const block = await blockFor(client, blockNumber);
  return multiRange<Deletion>(
    client,
    count,
    (i) => ({ address, abi, functionName: "deletion", args: [i + 1] }),
    block,
  );
}

export async function readPublisherLog(
  client: PublicClient,
  address: Address,
  count: number,
  blockNumber?: bigint,
): Promise<{ log: PublisherChange[]; current: Map<Address, boolean> }> {
  const block = await blockFor(client, blockNumber);
  const log = await multiRange<PublisherChange>(
    client,
    count,
    (i) => ({ address, abi, functionName: "publisherChangeAt", args: [BigInt(i)] }),
    block,
  );
  const keys = [...new Set(log.map((c) => c.publisher))];
  const flags = await multi<boolean>(
    client,
    keys.map((k) => ({ address, abi, functionName: "isPublisher", args: [k] })),
    block,
  );
  return { log, current: new Map(keys.map((k, i) => [k, flags[i]!])) };
}

export async function readOwnerLog(
  client: PublicClient,
  address: Address,
  count: number,
  blockNumber?: bigint,
): Promise<OwnerRecord[]> {
  const block = await blockFor(client, blockNumber);
  return multiRange<OwnerRecord>(
    client,
    count,
    (i) => ({ address, abi, functionName: "ownerAt", args: [BigInt(i)] }),
    block,
  );
}

export interface IndexedVersion extends Version {
  subjectId: Hex;
  /**
   * The record type the version was published under, where state shows it, and otherwise
   * undefined. State holds only the subject's current type, `subjectRecordType`. From
   * v1.0.0-beta.2 on, the owner can publish a version of another type while no version of the
   * subject is live, and the type changes for the subject; the earlier versions, all deleted by
   * then, keep theirs only in their `RecordPublished` events (topic 2). A deleted version is never
   * live again, so every version from the subject's oldest live version on was published under the
   * current type. For an earlier version, and for every version of a subject with none live, state
   * cannot tell, so `recordType` is undefined here.
   */
  recordType: Hex | undefined;
  /** The subject's record type at the block read. */
  subjectRecordType: Hex;
}

/** Versions per `getVersions` call. */
const VERSIONS_PER_CALL = 50;

export interface ReadAllVersionsOptions {
  /**
   * The most versions one eth_call reads, across the `getVersions` calls Multicall3 batches into it;
   * 500 by default. Each `getVersions` call reads at most 50 versions, or this many when it is
   * fewer. Lower it for an endpoint whose gas cap per call is below 50 million.
   */
  maxVersionsPerCall?: number | undefined;
}

export interface IterateAllVersionsOptions extends ReadAllVersionsOptions {
  blockNumber?: bigint | undefined;
  /** Subject IDs read per `subjects` call; 100 by default. */
  subjectsPerPage?: number | undefined;
  /**
   * The most versions one yield holds; 5,000 by default. A subject with more versions than this
   * spans several yields.
   */
  maxVersionsPerYield?: number | undefined;
  /** Called after each page of subjects, with the subjects done and the total. */
  onProgress?: ((done: number, total: number) => void) | undefined;
}

/**
 * Every version of every subject, from state, in subject order, in chunks of at most
 * `maxVersionsPerYield` versions. Memory holds one page of subject IDs and one chunk, however many
 * versions a subject has. Every call reads the same block, `blockNumber` or the finalized block when
 * the first page is read, so a publish during the read cannot mix two states. A chunk's versions
 * are in subject order, not sequence order. Each version carries the subject's current record type,
 * `subjectRecordType`, and the type it was published under, `recordType`, where state shows it. No
 * eth_call reads more than `maxVersionsPerCall` versions. `subjectCount` must be at least 0 and the
 * sizes at least 1, or it throws a RangeError before any read.
 */
export async function* iterateAllVersions(
  client: PublicClient,
  address: Address,
  subjectCount: number,
  o: IterateAllVersionsOptions = {},
): AsyncGenerator<IndexedVersion[]> {
  checkCount("subjectCount", subjectCount, 0);
  const perPage = checkCount("subjectsPerPage", o.subjectsPerPage ?? 100, 1);
  const maxPerYield = checkCount("maxVersionsPerYield", o.maxVersionsPerYield ?? 5000, 1);
  const perCall = checkCount("maxVersionsPerCall", o.maxVersionsPerCall ?? MAX_VERSIONS_PER_CALL, 1);
  const block = await blockFor(client, o.blockNumber);
  let out: IndexedVersion[] = [];
  // getVersions calls not yet made, each sized so that together they fill `out` to `maxPerYield`
  // at most and read `perCall` versions at most.
  let calls: Call[] = [];
  let owners: { id: Hex; recordType: Hex }[] = [];
  let pending = 0;
  // A subject's versions arrive in order, across flushes. `liveSeen` says whether one of them so far
  // is live: from then on each version's type is the subject's (see IndexedVersion.recordType).
  let lastSubject: Hex | undefined;
  let liveSeen = false;
  const flush = async () => {
    if (!calls.length) return;
    const pages = await multi<readonly Version[]>(client, calls, block);
    pages.forEach((page, k) => {
      const { id, recordType } = owners[k]!;
      if (id !== lastSubject) {
        lastSubject = id;
        liveSeen = false;
      }
      for (const v of page) {
        if (!v.deleted) liveSeen = true;
        out.push({
          ...v,
          subjectId: id,
          recordType: liveSeen ? recordType : undefined,
          subjectRecordType: recordType,
        });
      }
    });
    calls = [];
    owners = [];
    pending = 0;
  };
  for (let off = 0; off < subjectCount; off += perPage) {
    const chunk = (await client.readContract({
      address,
      abi,
      functionName: "subjects",
      args: [BigInt(off), BigInt(Math.min(perPage, subjectCount - off))],
      blockNumber: block,
    })) as readonly Hex[];
    const subjects = await multi<Subject>(
      client,
      chunk.map((id) => ({ address, abi, functionName: "subject", args: [id] })),
      block,
    );
    for (let k = 0; k < chunk.length; k++) {
      const id = chunk[k]!;
      const { versionCount, recordType } = subjects[k]!;
      for (let from = 1; from <= versionCount;) {
        const room = maxPerYield - out.length - pending;
        const limit = Math.min(VERSIONS_PER_CALL, versionCount - from + 1, room, perCall - pending);
        calls.push({ address, abi, functionName: "getVersions", args: [id, from, limit] });
        owners.push({ id, recordType });
        pending += limit;
        from += limit;
        if (out.length + pending >= maxPerYield || calls.length === MULTICALL_CHUNK || pending >= perCall)
          await flush();
        if (out.length >= maxPerYield) {
          yield out;
          out = [];
        }
      }
    }
    o.onProgress?.(Math.min(off + perPage, subjectCount), subjectCount);
  }
  await flush();
  if (out.length) yield out;
}

/**
 * Every version of every subject, from state, sorted by sequence. A release's records are the
 * versions whose sequence falls in its range; no read function lists them directly, so this reads
 * the whole registry and holds it in memory. For a registry too large for that, use
 * `iterateAllVersions`. Pass the block `subjectCount` was read at.
 */
export async function readAllVersions(
  client: PublicClient,
  address: Address,
  subjectCount: number,
  onProgress?: (done: number, total: number) => void,
  blockNumber?: bigint,
  options: ReadAllVersionsOptions = {},
): Promise<IndexedVersion[]> {
  const out: IndexedVersion[] = [];
  const o = { blockNumber, onProgress, maxVersionsPerCall: options.maxVersionsPerCall };
  for await (const chunk of iterateAllVersions(client, address, subjectCount, o)) append(out, chunk);
  out.sort((a, b) => a.sequence - b.sequence);
  return out;
}

/** The fields of a version `catalogVersions` reads. */
export interface CatalogVersionFields {
  subjectId: Hex;
  version: number;
  sequence: number;
  releaseId: number;
  deleted: boolean;
}

export interface CatalogVersionsOptions {
  /** Take the versions this release published, deleted ones included, in place of the catalog. */
  releaseId?: number | undefined;
}

/**
 * The versions an export reads, in sequence order. By default the current catalog: each subject's
 * current version, the newest one not deleted, whatever release published it, as the registry's
 * `current` and `findCurrent` define it. A subject whose versions are all deleted has none. So a
 * correction published in a later release stands in for the version it corrects, and the records
 * it refers to, from earlier releases, are there to resolve its references. With `releaseId`, the
 * versions that one release published, deleted ones included.
 *
 * Pass every version of the registry read at one block, such as `readAllVersions` returns.
 */
export function catalogVersions<V extends CatalogVersionFields>(
  versions: readonly V[],
  o: CatalogVersionsOptions = {},
): V[] {
  if (o.releaseId !== undefined) {
    if (!Number.isSafeInteger(o.releaseId) || o.releaseId < 1)
      throw new RangeError(`releaseId must be a release number from 1, not ${o.releaseId}.`);
    return versions.filter((v) => v.releaseId === o.releaseId).sort((a, b) => a.sequence - b.sequence);
  }
  const current = new Map<string, V>();
  for (const v of versions) {
    if (v.deleted) continue;
    const key = v.subjectId.toLowerCase();
    const seen = current.get(key);
    if (!seen || v.version > seen.version) current.set(key, v);
  }
  return [...current.values()].sort((a, b) => a.sequence - b.sequence);
}

export async function readSchemaDocument(
  client: PublicClient,
  address: Address,
  schemaId: Hex,
  blockNumber?: bigint,
): Promise<Hex> {
  return (await client.readContract({
    address,
    abi,
    functionName: "schemaDocument",
    args: [schemaId],
    blockNumber: await blockFor(client, blockNumber),
  })) as Hex;
}
