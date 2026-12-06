import "client-only";
import type { Address, Hex, PublicClient } from "viem";
import { provenanceRegistryAbi } from "@/lib/provenance-core/abi/provenanceRegistry";
import { readBlockNumber } from "@/lib/provenance-core/client";
import { isSupportedChainId } from "@/lib/provenance-core/config/chains";
import { canonicalizationAliasesFor } from "@/lib/provenance-core/config/registries";
import {
  fetchContent,
  type FetchAttempt,
} from "@/lib/provenance-core/fetchContent";
import { isRevert } from "@/lib/provenance-core/read";
import {
  assertChain,
  ChainMismatchError,
  checkRegistry,
  readOverview,
  iterateReleases,
  readRegistrations,
  readSubjectSummaries,
  revertErrorName,
  type Overview,
  type Registrations,
  type RegistryCheck,
  type Release,
  type SubjectSummary,
  type Version,
} from "@/lib/provenance-core/registry";
import { safeAbi } from "@/lib/provenance-core/safe";
import {
  canonicalizationKindFor,
  hashBytes,
  verifyBytes,
  type CanonicalizationKind,
} from "@/lib/provenance-core/verify";
import { makeClient } from "@/lib/provenance-governance/browserClient";
import { presetFor } from "./networks";

/** Records per page of the explorer's record list. */
export const RECORDS_PER_PAGE = 25;

/**
 * The most the explorer reads of each list an endpoint gives a count for. The counts come from the
 * endpoint, so a page that looped over them could be held by a count of billions. Releases and
 * versions are read newest first; registrations from the first.
 */
export const MAX_RELEASES = 200;
export const MAX_REGISTRATIONS = 500;
export const MAX_HISTORY = 500;

/** Versions per `getVersions` call. */
const VERSION_PAGE = 50;

/** `count` cut to `max`, and to 0 for a count that is not a whole number. */
export function capped(count: number, max: number): number {
  if (!Number.isSafeInteger(count) || count <= 0) return 0;
  return Math.min(count, max);
}

/** The largest record the explorer fetches to check, 4 MiB, the Museum route's own limit. */
export const MAX_CHECK_BYTES = 4 * 1024 * 1024;

/** How long one gateway gets to answer before the next is tried. */
const CHECK_TIMEOUT_MS = 20_000;

/** Characters of a checked text record shown as a preview. */
const PREVIEW_CHARS = 1_500;

/** Multicall3, at the same address on every network preset (each had code there on 6 December 2026). */
const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

/**
 * A read client for one network. The toolkit knows Multicall3 for Sepolia and Ethereum; the other
 * presets get the canonical address. A network typed by hand is read one call at a time, since
 * nothing says it has Multicall3.
 */
export function explorerClient(chainId: number, rpcUrl: string): PublicClient {
  const multicall =
    presetFor(chainId) !== undefined && !isSupportedChainId(chainId);
  return makeClient(
    chainId,
    rpcUrl,
    multicall ? { multicall3: MULTICALL3 } : {}
  );
}

/** The block every read of one view uses, and whether the endpoint called it finalized. */
export interface ReadBlock {
  readonly number: bigint;
  readonly finalized: boolean;
}

/** The finalized block, or the latest one from an endpoint that has no finalized tag. */
export async function readExplorerBlock(
  client: PublicClient
): Promise<ReadBlock> {
  try {
    return { number: await readBlockNumber(client), finalized: true };
  } catch {
    return {
      number: await client.getBlockNumber({ cacheTime: 0 }),
      finalized: false,
    };
  }
}

/** What the registry's owner address is, from its code and the Safe read functions. */
export type OwnerKind =
  | {
      readonly kind: "safe";
      readonly owners: readonly Address[];
      readonly threshold: number;
    }
  | { readonly kind: "contract" }
  | { readonly kind: "wallet" };

async function readOwnerKind(
  client: PublicClient,
  owner: Address,
  blockNumber: bigint
): Promise<OwnerKind> {
  const code = await client.getCode({ address: owner, blockNumber });
  if (code === undefined || code === "0x") return { kind: "wallet" };
  try {
    const [owners, threshold] = await Promise.all([
      client.readContract({
        address: owner,
        abi: safeAbi,
        functionName: "getOwners",
        blockNumber,
      }),
      client.readContract({
        address: owner,
        abi: safeAbi,
        functionName: "getThreshold",
        blockNumber,
      }),
    ]);
    return { kind: "safe", owners: [...owners], threshold: Number(threshold) };
  } catch (e) {
    // A revert or an empty answer means the contract has no Safe functions; a transport error
    // throws, so the visitor retries instead of seeing a Safe described as something else.
    if (isRevert(e)) return { kind: "contract" };
    throw e;
  }
}

export interface RegistryView {
  readonly chainId: number;
  readonly registry: Address;
  readonly block: ReadBlock;
  readonly check: RegistryCheck;
  readonly overview: Overview;
  readonly owner: OwnerKind;
  readonly registrations: Registrations;
  readonly releases: readonly Release[];
}

export type RegistryRead =
  | { readonly status: "no-code"; readonly block: ReadBlock }
  | {
      readonly status: "not-registry";
      readonly block: ReadBlock;
      readonly check: RegistryCheck;
    }
  | { readonly status: "ok"; readonly view: RegistryView };

/** The newest `MAX_RELEASES` releases, oldest of them first. */
async function readNewestReleases(
  client: PublicClient,
  registry: Address,
  total: number,
  blockNumber: bigint
): Promise<Release[]> {
  const shown = capped(total, MAX_RELEASES);
  const releases: Release[] = [];
  if (shown === 0) return releases;
  for await (const page of iterateReleases(client, registry, shown, {
    from: total - shown + 1,
    blockNumber,
  })) {
    releases.push(...page.slice(0, shown - releases.length));
  }
  return releases;
}

/**
 * Reads a registry at one block: the chain the endpoint serves, the code and its build, the
 * counters, the owner, the registrations and the releases, each list capped (`MAX_RELEASES`,
 * `MAX_REGISTRATIONS`). Code that matches no known build and answers none of the known interface
 * IDs is not read further.
 */
export async function readRegistryView(
  client: PublicClient,
  chainId: number,
  registry: Address
): Promise<RegistryRead> {
  await assertChain(client, chainId);
  const block = await readExplorerBlock(client);
  const blockNumber = block.number;
  const check = await checkRegistry(client, registry, { blockNumber });
  if (!check.hasCode) return { status: "no-code", block };
  if (
    check.build === undefined &&
    !check.interfaces.some((entry) => entry.supported === true)
  ) {
    return { status: "not-registry", block, check };
  }
  const overview = await readOverview(client, registry, { blockNumber });
  const [owner, registrations, releases] = await Promise.all([
    readOwnerKind(client, overview.owner, blockNumber),
    readRegistrations(
      client,
      registry,
      {
        ...overview,
        canonicalizationCount: capped(
          overview.canonicalizationCount,
          MAX_REGISTRATIONS
        ),
        recordTypeCount: capped(overview.recordTypeCount, MAX_REGISTRATIONS),
        schemaCount: capped(overview.schemaCount, MAX_REGISTRATIONS),
      },
      blockNumber
    ),
    readNewestReleases(client, registry, overview.releaseCount, blockNumber),
  ]);
  return {
    status: "ok",
    view: {
      chainId,
      registry,
      block,
      check,
      overview,
      owner,
      registrations,
      releases,
    },
  };
}

/** The number of record pages for a registry's subject count; at least 1. */
export function pageCount(subjectCount: number): number {
  return Math.max(1, Math.ceil(subjectCount / RECORDS_PER_PAGE));
}

/** One page of records, in the order the registry first published them, with each latest version. */
export async function readRecordPage(
  client: PublicClient,
  registry: Address,
  page: number,
  subjectCount: number,
  blockNumber: bigint
): Promise<SubjectSummary[]> {
  const offset = page * RECORDS_PER_PAGE;
  const limit = Math.min(RECORDS_PER_PAGE, subjectCount - offset);
  if (limit <= 0) return [];
  const ids = (await client.readContract({
    address: registry,
    abi: provenanceRegistryAbi,
    functionName: "subjects",
    args: [BigInt(offset), BigInt(limit)],
    blockNumber,
  })) as readonly Hex[];
  // An endpoint that answers with more IDs than asked for gets no more reads than a page.
  return readSubjectSummaries(
    client,
    registry,
    ids.slice(0, limit),
    blockNumber
  );
}

/** One record by its subject ID, or null when the registry has no record with that ID. */
export async function readRecordById(
  client: PublicClient,
  registry: Address,
  subjectId: Hex,
  blockNumber: bigint
): Promise<SubjectSummary | null> {
  try {
    const [summary] = await readSubjectSummaries(
      client,
      registry,
      [subjectId],
      blockNumber
    );
    return summary ?? null;
  } catch (e) {
    if (revertErrorName(e) === "UnknownSubject") return null;
    throw e;
  }
}

/**
 * The newest `MAX_HISTORY` versions of one record, oldest of them first, in calls of
 * `VERSION_PAGE`. The count comes from the endpoint, so the number of calls has a bound of its own.
 */
export async function readHistory(
  client: PublicClient,
  registry: Address,
  subjectId: Hex,
  versionCount: number,
  blockNumber: bigint
): Promise<Version[]> {
  const shown = capped(versionCount, MAX_HISTORY);
  const versions: Version[] = [];
  let from = versionCount - shown + 1;
  // Each call adds at least one version or ends the loop, so it runs at most `shown` times.
  while (versions.length < shown) {
    const limit = Math.min(VERSION_PAGE, shown - versions.length);
    const page = (await client.readContract({
      address: registry,
      abi: provenanceRegistryAbi,
      functionName: "getVersions",
      args: [subjectId, from, limit],
      blockNumber,
    })) as readonly Version[];
    const taken = page.slice(0, limit);
    if (taken.length === 0) break;
    versions.push(...taken);
    from += taken.length;
  }
  return versions;
}

/** A 32-byte subject ID typed by a visitor, or null. */
export function parseSubjectId(text: string): Hex | null {
  const trimmed = text.trim();
  return /^0x[0-9a-fA-F]{64}$/u.test(trimmed)
    ? (trimmed.toLowerCase() as Hex)
    : null;
}

/** The outcome of checking one version's content; the page maps each to its own words. */
export type CheckStatus =
  | "matches"
  | "mismatch"
  | "unfetchable"
  | "uncheckable";

export type CheckReason =
  /** The bytes hash to the digest, are in canonical form, and the CID addresses them. */
  | "match"
  /** The same, for a version with an Arweave ID and no CID. */
  | "match-no-cid"
  /** The registry deleted the version, so it names no location. */
  | "deleted"
  /** The version names neither a CID nor an Arweave ID. */
  | "no-location"
  /** The content is over MAX_CHECK_BYTES. */
  | "too-large"
  /** The bytes hash to the digest, but the page does not know the canonicalization. */
  | "unknown-form"
  /** The bytes hash to the digest and are canonical; the CID's form cannot be checked here. */
  | "cid-unchecked"
  /** The digest's hash algorithm is neither Keccak-256 nor SHA-256. */
  | "unknown-algorithm"
  /** The bytes at the version's CID do not hash to its digest. */
  | "digest-mismatch"
  /** The bytes hash to the digest, but the CID does not address them. */
  | "cid-mismatch"
  /** The bytes hash to the digest, but they are not in the canonical form the record names. */
  | "not-canonical"
  /** The bytes cannot be read under the record's canonicalization. */
  | "invalid"
  /** No gateway returned the content. */
  | "no-copy";

export interface CheckOutcome {
  readonly status: CheckStatus;
  readonly reason: CheckReason;
  /** The gateway URL whose bytes were checked, when one answered. */
  readonly url?: string | undefined;
  readonly size?: number | undefined;
  /** The start of the content as text, for a match whose bytes decode as UTF-8. */
  readonly preview?: string | undefined;
}

const DIGEST_MISMATCH = "digest mismatch";

function textPreview(bytes: Uint8Array): string | undefined {
  const text = new TextDecoder("utf-8", { fatal: false }).decode(
    bytes.subarray(0, PREVIEW_CHARS * 4)
  );
  if (text.includes("�")) return undefined;
  return text.length > PREVIEW_CHARS
    ? `${text.slice(0, PREVIEW_CHARS)}…`
    : text;
}

function failureOutcome(attempts: readonly FetchAttempt[]): CheckOutcome {
  const errors = attempts.map((attempt) => attempt.error ?? "");
  if (errors.some((error) => error.startsWith(DIGEST_MISMATCH))) {
    return { status: "mismatch", reason: "digest-mismatch" };
  }
  if (errors.some((error) => error.includes("-byte limit"))) {
    return { status: "uncheckable", reason: "too-large" };
  }
  return { status: "unfetchable", reason: "no-copy" };
}

const VERDICT_OUTCOMES = {
  "cid-unchecked": { status: "uncheckable", reason: "cid-unchecked" },
  "unknown-form": { status: "uncheckable", reason: "unknown-form" },
  "cid-mismatch": { status: "mismatch", reason: "cid-mismatch" },
  "not-canonical": { status: "mismatch", reason: "not-canonical" },
  invalid: { status: "mismatch", reason: "invalid" },
} as const satisfies Record<
  string,
  { status: CheckStatus; reason: CheckReason }
>;

/**
 * Fetches one version's content from the toolkit's fixed IPFS and Arweave gateways and checks it
 * against the version: the digest under its hash algorithm, the canonical form its canonicalization
 * names, and its CID. A gateway whose bytes the CID refuses, or whose bytes miss the digest, is
 * passed over for the next one. The canonicalization's meaning comes from the registry's own
 * registration (`canonicalizationKindFor`), with the toolkit's aliases for that registry.
 */
export async function checkVersion(
  version: Version,
  registrations: Registrations,
  chainId: number,
  registry: Address
): Promise<CheckOutcome> {
  if (version.deleted) return { status: "uncheckable", reason: "deleted" };
  const hasCid = version.cid !== "0x";
  const hasArweave = !/^0x0*$/u.test(version.arweaveId);
  if (!hasCid && !hasArweave) {
    return { status: "uncheckable", reason: "no-location" };
  }
  const { algorithm, digest, canonicalizationId } = version.contentHash;
  if (algorithm !== 1 && algorithm !== 2) {
    return { status: "uncheckable", reason: "unknown-algorithm" };
  }
  const registration = registrations.canonicalizations.find(
    (entry) => entry.id.toLowerCase() === canonicalizationId.toLowerCase()
  );
  const kind: CanonicalizationKind =
    registration === undefined
      ? "unknown"
      : canonicalizationKindFor(
          registration,
          canonicalizationAliasesFor(chainId, registry)
        );
  const want = digest.toLowerCase();

  let fetched;
  try {
    fetched = await fetchContent(
      {
        cid: hasCid ? version.cid : undefined,
        arweaveId: hasArweave ? version.arweaveId : undefined,
      },
      {
        maxBytes: MAX_CHECK_BYTES,
        timeoutMs: CHECK_TIMEOUT_MS,
        // Only bytes that hash to the digest go on to the full check, so a wrong copy on one
        // gateway does not hide a right copy on the next.
        accept: (bytes) =>
          hashBytes(algorithm, bytes).toLowerCase() === want
            ? undefined
            : DIGEST_MISMATCH,
      }
    );
  } catch (e) {
    const attempts = (e as { attempts?: FetchAttempt[] }).attempts ?? [];
    return failureOutcome(attempts);
  }

  const result = verifyBytes(
    fetched.bytes,
    {
      algorithm,
      digest,
      canonicalizationLiteral: registration?.literal,
      cid: hasCid ? version.cid : undefined,
    },
    { kind }
  );
  const base = { url: fetched.url, size: fetched.bytes.length };
  if (result.verdict === "match") {
    return {
      ...base,
      status: "matches",
      reason: hasCid ? "match" : "match-no-cid",
      preview: textPreview(fetched.bytes),
    };
  }
  const mapped =
    result.verdict in VERDICT_OUTCOMES
      ? VERDICT_OUTCOMES[result.verdict as keyof typeof VERDICT_OUTCOMES]
      : ({ status: "mismatch", reason: "digest-mismatch" } as const);
  return { ...base, ...mapped };
}

/** How a read failed, for the page's error message. */
export type ReadErrorKind =
  | { readonly kind: "wrong-chain"; readonly actual: number }
  | { readonly kind: "failed"; readonly message: string };

export function classifyReadError(e: unknown): ReadErrorKind {
  if (e instanceof ChainMismatchError) {
    return { kind: "wrong-chain", actual: e.actual };
  }
  const message =
    e instanceof Error
      ? ((e as { shortMessage?: string }).shortMessage ?? e.message)
      : String(e);
  return { kind: "failed", message };
}
