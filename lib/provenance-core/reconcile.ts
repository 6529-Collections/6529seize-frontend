// Copied from 6529-Collections/6529-provenance-app src/reconcile.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, type Address, type Hex, type PublicClient } from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyGetReleaseAbi } from "./abi/legacy";
import { parseCidV1 } from "./cid";
import { decodeUtf8Strict, parseStrictJson, type JsonValue } from "./jcs";
import { blockFor, checkCount, MAX_VERSIONS_PER_CALL, multi, MULTICALL_CHUNK, multiSettled } from "./read";
import { readBuild, releaseHasSealedBy, revertErrorName, type Version } from "./registry";
import { canonicalizationAliasesFor } from "./config/registries";
import {
  canonicalizationKindFor,
  verifyBytes,
  type CanonicalizationAliases,
  type VerifyResult,
} from "./verify";

/**
 * Release-manifest reconciliation. Sealing a release checks only its record count (contract rule
 * REL-6), so a sealed release says how many records it holds, not which. A release manifest lists
 * them; reconciling the manifest with the chain shows that the release holds exactly those records.
 *
 * The manifest format, version 1, is specified in docs/release-manifest.md, the one place that
 * defines it: a JSON object with `kind` "6529-provenance release manifest v1" and `records`, one
 * row per record in sequence order, each with `subject_id` and `digest`, and optionally `version`
 * and `cid`. The Sepolia Museum registry's release 1 manifest has this form.
 */
export const RELEASE_MANIFEST_KIND = "6529-provenance release manifest v1";

/**
 * The row's `cid` compared with the version at its sequence.
 *
 * - `match`: the row's CID is the version's CID.
 * - `mismatch`: the version's CID in state is another CID.
 * - `unavailable`: the version is deleted, so its CID is no longer in state; the row's CID cannot
 *   be compared from current state. Membership still reconciles from the retained digest.
 * - `absent`: the row has no `cid`.
 * - `not-checked`: membership failed, so the locator was not compared.
 */
export type RowLocator = "match" | "mismatch" | "unavailable" | "absent" | "not-checked";

export interface ReconcileRow {
  index: number;
  /** The sequence the row names: the release's first sequence plus the row's index. */
  sequence: number;
  subjectId: Hex | undefined;
  /** The version found at that sequence, when one was. */
  version?: number | undefined;
  /** True when that version has been deleted. Its digest stays in state, so it still reconciles. */
  deleted?: boolean | undefined;
  /**
   * True when the row is well formed and names the subject, digest and, where given, the version at
   * its sequence in this release: the release holds this record.
   */
  member: boolean;
  locator: RowLocator;
  /** `member` and a locator that is not `mismatch`. */
  ok: boolean;
  problem?: string | undefined;
}

export interface ReconcileOptions {
  /** The block every read is made at; by default the finalized block when the check starts (`readBlockNumber`). */
  blockNumber?: bigint | undefined;
  /**
   * When the manifest bytes do not verify against the release header, reconciliation stops before
   * reading any subject, since the rows then describe bytes the release never committed to. Set a
   * row limit to compare that many rows anyway, as a diagnosis.
   */
  diagnosticRows?: number | undefined;
  /**
   * The registry's own meaning for canonicalization literals, for the manifest hash. Defaults to
   * `canonicalizationAliasesFor` for the client's chain and the registry.
   */
  aliases?: CanonicalizationAliases | undefined;
  /**
   * The most versions one eth_call reads when the rows' versions are read, across the `getVersions`
   * calls Multicall3 batches into it; 500 by default. Each `getVersions` call reads at most 50
   * versions, or this many when it is fewer. Below 50, a subject with more versions than this is read
   * outside the batch, by a search of sequential `getVersion` calls and paged reads, which takes many
   * more round trips on a release with many such subjects.
   */
  maxVersionsPerCall?: number | undefined;
}

export interface Reconciliation {
  releaseId: number;
  block: bigint;
  /** From the chain: the release is sealed and takes no more records. */
  sealed: boolean;
  firstSequence: number;
  recordCount: number;
  /** The manifest bytes checked against the release header's manifest hash and CID. */
  manifest: VerifyResult;
  /**
   * True when the manifest bytes are the bytes the header's hash commits to, in canonical form
   * (`manifest.contentVerified`).
   */
  manifestCommitted: boolean;
  /**
   * The header's manifest CID checked against the manifest bytes, apart from what the release
   * holds: `match`, `absent`, `not-checkable`, `mismatch` or `invalid`.
   */
  headerCid: VerifyResult["cid"]["status"];
  /**
   * True when the manifest is committed and its rows are exactly the release's records: one row
   * per record, each a `member`, and no row's CID names another location (`locator` `mismatch`).
   * A row whose locator is `unavailable` still counts. A screen says a release "holds its
   * manifest" only when `sealed` and `reconciled` are both true, and reports `headerCid` and any
   * `unavailable` locators beside it.
   */
  reconciled: boolean;
  /** True when the rows were compared only as a diagnosis, after the manifest failed its commitment. */
  diagnostic: boolean;
  rows: ReconcileRow[];
  problems: string[];
}

type Release = {
  isSealed: boolean;
  firstSequence: number;
  recordCount: number;
  manifestCid: Hex;
  manifestHash: { algorithm: number; digest: Hex; canonicalizationId: Hex };
};

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
const MAX_VERSION = 4294967295;

// Each subject's version count, or undefined for a subject the registry reverts UnknownSubject
// for. Any other failure throws.
async function versionCounts(
  client: PublicClient,
  registry: Address,
  ids: readonly Hex[],
  blockNumber: bigint,
): Promise<(number | undefined)[]> {
  const res = await multiSettled<{ versionCount: number }>(
    client,
    ids.map((id) => ({ address: registry, abi, functionName: "subject", args: [id] })),
    blockNumber,
  );
  return res.map((r) => {
    if (r.status === "success") return r.result.versionCount;
    if (revertErrorName(r.error) === "UnknownSubject") return undefined;
    throw r.error;
  });
}

function rowsOf(value: JsonValue): { rows: JsonValue[] } | { problem: string } {
  if (!value || typeof value !== "object" || Array.isArray(value))
    return { problem: "The manifest is not a JSON object." };
  if (value["kind"] !== RELEASE_MANIFEST_KIND)
    return {
      problem: `The manifest's kind is ${JSON.stringify(value["kind"])}, not "${RELEASE_MANIFEST_KIND}".`,
    };
  const records = value["records"];
  if (!Array.isArray(records)) return { problem: "The manifest has no records array." };
  return { rows: records };
}

/**
 * Reconciles release `releaseId` with its manifest, all at one block: `blockNumber`, or the
 * finalized block when the check starts. It checks the manifest bytes against the release header, then each
 * row against the version at the row's sequence. It sends nothing; reads only.
 *
 * Whatever the manifest holds, a problem with it is reported in `problems` and `rows`, never
 * thrown. A failed chain read, other than a subject the registry does not hold, throws.
 */
export async function reconcileRelease(
  client: PublicClient,
  registry: Address,
  releaseId: number,
  manifestBytes: Uint8Array,
  blockOrOptions?: bigint | ReconcileOptions,
): Promise<Reconciliation> {
  const o: ReconcileOptions =
    typeof blockOrOptions === "bigint" ? { blockNumber: blockOrOptions } : (blockOrOptions ?? {});
  if (o.diagnosticRows !== undefined && (!Number.isSafeInteger(o.diagnosticRows) || o.diagnosticRows < 0))
    throw new RangeError(`diagnosticRows must be a whole number of rows; it is ${o.diagnosticRows}.`);
  const perCall = checkCount("maxVersionsPerCall", o.maxVersionsPerCall ?? MAX_VERSIONS_PER_CALL, 1);
  const pageSize = Math.min(50, perCall);
  const block = await blockFor(client, o.blockNumber);
  const aliases = o.aliases ?? canonicalizationAliasesFor(await client.getChainId(), registry);
  const withSealedBy = releaseHasSealedBy(await readBuild(client, registry, block));
  const release = (await client.readContract({
    address: registry,
    abi: withSealedBy ? abi : legacyGetReleaseAbi,
    functionName: "getRelease",
    args: [releaseId],
    blockNumber: block,
  })) as Release;
  const canon = (await client.readContract({
    address: registry,
    abi,
    functionName: "canonicalization",
    args: [release.manifestHash.canonicalizationId],
    blockNumber: block,
  })) as { literal: string; specCid: Hex };
  // The manifest's canonicalization is read by the meaning the registry registered: a profile
  // literal with the profile's spec CID, or a literal the registry's alias map names.
  const manifest = verifyBytes(
    manifestBytes,
    {
      algorithm: release.manifestHash.algorithm,
      digest: release.manifestHash.digest,
      canonicalizationLiteral: canon.literal,
      cid: release.manifestCid,
    },
    { kind: canonicalizationKindFor(canon, aliases) },
  );
  const manifestCommitted = manifest.contentVerified;
  const base = {
    releaseId,
    block,
    sealed: release.isSealed,
    firstSequence: release.firstSequence,
    recordCount: release.recordCount,
    manifest,
    manifestCommitted,
    headerCid: manifest.cid.status,
  };
  const problems: string[] = [];
  if (!manifestCommitted)
    problems.push(`The manifest bytes are not the bytes the release header commits to: ${manifest.verdict}.`);
  if (manifest.cid.status === "mismatch" || manifest.cid.status === "invalid")
    problems.push(`The release header's manifest CID does not address these bytes: ${manifest.cid.status}.`);
  const diagnostic = !manifestCommitted;
  if (diagnostic && !o.diagnosticRows)
    return {
      ...base,
      reconciled: false,
      diagnostic,
      rows: [],
      problems: [...problems, "No row was compared; pass diagnosticRows to compare some anyway."],
    };

  let parsed: ReturnType<typeof rowsOf>;
  try {
    parsed = rowsOf(parseStrictJson(decodeUtf8Strict(manifestBytes)));
  } catch (e) {
    parsed = { problem: `The manifest is not I-JSON: ${(e as Error).message}` };
  }
  if ("problem" in parsed)
    return { ...base, reconciled: false, diagnostic, rows: [], problems: [...problems, parsed.problem] };
  const raw = diagnostic ? parsed.rows.slice(0, o.diagnosticRows) : parsed.rows;
  if (parsed.rows.length !== release.recordCount)
    problems.push(
      `The manifest lists ${parsed.rows.length} records; the release holds ${release.recordCount}.`,
    );

  // The versions of the release, found per subject the manifest names. A subject's versions are
  // in sequence order and a release's sequences are contiguous, so its versions in this release
  // are one run. A subject of up to 50 versions is read in one call; for a longer one, a binary
  // search finds the first version at or after the release's first sequence, and the run is read
  // from there. The calls per subject stay bounded by the log of its history plus the release's
  // records, whatever its version count.
  //
  // The manifest is untrusted input. The chain is read only for the subjects of rows inside the
  // release, so extra rows add no reads, and a subject the registry does not hold becomes a row
  // problem.
  const ids = [
    ...new Set(
      raw
        .slice(0, release.recordCount)
        .map((r) => (r && typeof r === "object" && !Array.isArray(r) ? r["subject_id"] : undefined))
        .filter((v): v is string => typeof v === "string" && HEX32.test(v))
        .map((v) => v.toLowerCase()),
    ),
  ] as Hex[];
  const lastSequence = release.firstSequence + release.recordCount - 1;
  const counts = await versionCounts(client, registry, ids, block);
  const unknown = new Set(ids.filter((_, k) => counts[k] === undefined));
  const bySequence = new Map<number, { subjectId: Hex; v: Version }>();
  const keep = (subjectId: Hex, versions: readonly Version[]) => {
    for (const v of versions)
      if (v.sequence >= release.firstSequence && v.sequence <= lastSequence)
        bySequence.set(v.sequence, { subjectId, v });
  };
  // A subject with at most one page of versions is read whole, in groups of calls that together
  // read at most `perCall` versions.
  const small = ids.flatMap((id, k) =>
    counts[k] !== undefined && counts[k] <= pageSize ? [{ id, count: counts[k] }] : [],
  );
  for (let i = 0; i < small.length;) {
    let end = i;
    let versions = 0;
    while (
      end < small.length &&
      end - i < MULTICALL_CHUNK &&
      (end === i || versions + small[end]!.count <= perCall)
    )
      versions += small[end++]!.count;
    const group = small.slice(i, end);
    const pages = await multi<readonly Version[]>(
      client,
      group.map(({ id }) => ({
        address: registry,
        abi,
        functionName: "getVersions",
        args: [id, 1, pageSize],
      })),
      block,
    );
    group.forEach(({ id }, k) => keep(id, pages[k]!));
    i = end;
  }
  const getVersion = async (id: Hex, n: number) =>
    (await client.readContract({
      address: registry,
      abi,
      functionName: "getVersion",
      args: [id, n],
      blockNumber: block,
    })) as Version;
  for (const [k, id] of ids.entries()) {
    const count = counts[k];
    if (count === undefined || count <= pageSize) continue;
    let lo = 1;
    let hi = count + 1;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if ((await getVersion(id, mid)).sequence < release.firstSequence) lo = mid + 1;
      else hi = mid;
    }
    for (let from = lo; from <= count; from += pageSize) {
      const page = (await client.readContract({
        address: registry,
        abi,
        functionName: "getVersions",
        args: [id, from, pageSize],
        blockNumber: block,
      })) as readonly Version[];
      keep(id, page);
      if (page.length === 0 || page.at(-1)!.sequence >= lastSequence) break;
    }
  }

  const rows: ReconcileRow[] = raw.map((r, index) => {
    const sequence = release.firstSequence + index;
    const fail = (problem: string, extra: Partial<ReconcileRow> = {}): ReconcileRow => ({
      index,
      sequence,
      subjectId: undefined,
      member: false,
      locator: "not-checked",
      ok: false,
      problem,
      ...extra,
    });
    if (!r || typeof r !== "object" || Array.isArray(r)) return fail("The row is not a JSON object.");
    // Every field the format defines is checked for type and syntax when present, before any
    // comparison, so a malformed field is never passed over.
    const subjectField = r["subject_id"];
    const digestField = r["digest"];
    const versionField = r["version"];
    const cidField = r["cid"];
    if (typeof subjectField !== "string" || !HEX32.test(subjectField))
      return fail("subject_id is not 32 bytes of hex.");
    const subjectId = subjectField.toLowerCase() as Hex;
    const at = { subjectId };
    if (typeof digestField !== "string" || !HEX32.test(digestField))
      return fail("digest is not 32 bytes of hex.", at);
    const digest = digestField.toLowerCase();
    if (
      versionField !== undefined &&
      (typeof versionField !== "number" ||
        !Number.isSafeInteger(versionField) ||
        versionField < 1 ||
        versionField > MAX_VERSION)
    )
      return fail(
        // JSON.stringify, because String() throws on the prototype-free objects the parser makes.
        `version ${JSON.stringify(versionField)} is not a version number from 1 to ${MAX_VERSION}.`,
        at,
      );
    // A present CID must be one the registry could hold, read as its CIDv1, before any comparison:
    // an invalid locator fails its row even when the version is deleted and there is nothing to
    // compare it with.
    let rowCid: Hex | undefined;
    if (cidField !== undefined) {
      if (typeof cidField !== "string") return fail(`cid ${JSON.stringify(cidField)} is not text.`, at);
      try {
        rowCid = bytesToHex(parseCidV1(cidField));
      } catch (e) {
        return fail(`The row's CID is not a CID the registry could hold: ${(e as Error).message}`, at);
      }
    }
    if (index >= release.recordCount)
      return fail(`The release holds ${release.recordCount} records; this row is past them.`, at);
    if (unknown.has(subjectId)) return fail("The registry holds no version of this subject.", at);
    const hit = bySequence.get(sequence);
    if (!hit || hit.subjectId.toLowerCase() !== subjectId)
      return fail(`The subject has no version at sequence ${sequence}.`, at);
    const v = hit.v;
    const found = { ...at, version: v.version, deleted: v.deleted };
    if (v.releaseId !== releaseId)
      return fail(`The version at sequence ${sequence} belongs to release ${v.releaseId}.`, found);
    if (v.contentHash.digest.toLowerCase() !== digest)
      return fail(`The digest at sequence ${sequence} is ${v.contentHash.digest}, not ${digest}.`, found);
    if (versionField !== undefined && versionField !== v.version)
      return fail(
        `The row says version ${versionField}; sequence ${sequence} holds version ${v.version}.`,
        found,
      );
    const member = { index, sequence, ...found, member: true };
    if (rowCid === undefined) return { ...member, locator: "absent", ok: true };
    if (v.deleted)
      return {
        ...member,
        locator: "unavailable",
        ok: true,
        problem: "The version is deleted, so its original CID is not in state to compare with the row's.",
      };
    if (rowCid.toLowerCase() !== v.cid.toLowerCase())
      return {
        ...member,
        locator: "mismatch",
        ok: false,
        problem: `The row's CID is not the CID at sequence ${sequence}.`,
      };
    return { ...member, locator: "match", ok: true };
  });
  const badRows = rows.filter((r) => !r.ok).length;
  if (badRows) problems.push(`${badRows} of ${rows.length} rows do not match the chain.`);
  const reconciled =
    manifestCommitted &&
    !diagnostic &&
    parsed.rows.length === release.recordCount &&
    rows.every((r) => r.member && r.locator !== "mismatch");
  return { ...base, reconciled, diagnostic, rows, problems };
}
