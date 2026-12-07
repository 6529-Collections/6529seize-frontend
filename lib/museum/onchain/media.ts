import { sha256 } from "viem";
import { cidFromText, cidToText, sha256FromRawCid } from "./cid";
import {
  verifyFileIndex,
  type FileIndexResult,
} from "@/lib/provenance-core/fileIndex";
import type { CidFetcher } from "./ipfs";
import type { RegistryRelease } from "./registry";

const PRESENTATION_MANIFEST =
  /^records\/(?:accessions\/6529NM\.\d{4}\.\d{3}|programs\/[A-Za-z0-9-]+)\/public\/presentation-manifest\.json$/u;
const HEX_64 = /^[0-9a-f]{64}$/u;
const decoder = new TextDecoder("utf-8", { fatal: true });

interface OnchainIndexedFile {
  readonly path: string;
  readonly cid: string;
  /** Lower-case hex, without a prefix. */
  readonly sha256: string;
  readonly bytes: number;
}

export interface OnchainFileIndexState {
  readonly state: "verified" | "mismatch" | "unavailable" | "absent";
  readonly releaseId: number | null;
  readonly cidText: string | null;
  readonly servedBy: string | null;
  readonly fileCount: number;
  /**
   * Entries withheld: a CID that does not decode, or a raw CID that names
   * another SHA-256 than the entry.
   */
  readonly cidMismatches: readonly string[];
}

export interface OnchainImageDerivative {
  readonly width: number;
  readonly height: number;
  readonly cid: string;
  readonly sha256: string;
  readonly byteSize: number;
}

/** One work's presentation images, from a verified presentation manifest. */
export interface OnchainWorkImage {
  /** `work_entity_id` in accession manifests, `record_id` in program ones. */
  readonly key: string;
  readonly mediaEntityId: string | null;
  readonly altText: string;
  readonly derivatives: readonly OnchainImageDerivative[];
  readonly rightsStatus: string | null;
  readonly rightsTerms: readonly string[];
  /** The manifest's delivery status, such as `approved_for_contextual_museum_display`. */
  readonly displayStatus: string;
  readonly manifestPath: string;
}

export interface OnchainManifestState {
  readonly path: string;
  readonly state: "verified" | "mismatch" | "unavailable";
  readonly items: number;
}

export interface OnchainMediaState {
  readonly index: OnchainFileIndexState;
  /**
   * Each repository path in the verified file index, to its CID text: the
   * IPFS copy a source link points to.
   */
  readonly fileCids: Readonly<Record<string, string>>;
  /**
   * The same paths to the SHA-256 their index entry states (lower-case hex),
   * so a page can check a file it reads by CID.
   */
  readonly fileSha256: Readonly<Record<string, string>>;
  readonly manifests: readonly OnchainManifestState[];
  /** Each work's image by its key; look a key up with `Object.hasOwn`. */
  readonly images: Readonly<Record<string, OnchainWorkImage>>;
}

const EMPTY_INDEX: OnchainFileIndexState = {
  state: "absent",
  releaseId: null,
  cidText: null,
  servedBy: null,
  fileCount: 0,
  cidMismatches: [],
};

function parseJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(decoder.decode(bytes));
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function bareSha256(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const hex = value.replace(/^sha256:/u, "").toLowerCase();
  return HEX_64.test(hex) ? hex : null;
}

/**
 * Whether a release is sealed and names a root content ID: a file index.
 * An open release can still change, so its index is never used.
 */
function namesIndex(release: RegistryRelease): boolean {
  return release.isSealed && release.rootCid !== "0x";
}

/** The latest sealed release that names a root content ID. */
function indexRelease(
  releases: readonly RegistryRelease[]
): RegistryRelease | null {
  return releases.filter(namesIndex).at(-1) ?? null;
}

interface VerifiedIndex {
  readonly state: OnchainFileIndexState;
  /** Entries whose raw CID, when the CID is raw, names their SHA-256. */
  readonly files: ReadonlyMap<string, OnchainIndexedFile>;
}

/** Keeps index entries whose raw CID, when the CID is raw, names their SHA-256. */
function checkEntries(entries: readonly OnchainIndexedFile[]): {
  files: Map<string, OnchainIndexedFile>;
  cidMismatches: string[];
} {
  const files = new Map<string, OnchainIndexedFile>();
  const cidMismatches: string[] = [];
  for (const entry of entries) {
    const cid = cidFromText(entry.cid);
    const rawDigest = cid === null ? null : sha256FromRawCid(cid);
    // An entry whose CID does not decode, or whose raw CID names other
    // bytes, is withheld. The toolkit's verifyFileIndex already refuses an
    // index with an undecodable entry CID, and ties a raw CID to its SHA-256
    // only for an entry of at most 1 MiB; for a larger entry with a raw CID,
    // this is the only check. A decodable CID that is not raw (UnixFS
    // dag-pb, used for files over 1 MiB) is kept: an image is still checked
    // against the entry's SHA-256 and size before it is shown, and a source
    // link fetches the file by that CID.
    if (
      cid === null ||
      (rawDigest !== null && rawDigest.slice(2).toLowerCase() !== entry.sha256)
    ) {
      cidMismatches.push(entry.path);
    } else {
      files.set(entry.path, entry);
    }
  }
  return { files, cidMismatches };
}

/** An index state with no files: the release's root could not be used. */
function unusedIndex(
  base: Pick<OnchainFileIndexState, "releaseId" | "cidText">,
  state: "mismatch" | "unavailable",
  servedBy: string | null
): VerifiedIndex {
  return {
    state: { ...EMPTY_INDEX, ...base, state, servedBy },
    files: new Map(),
  };
}

/**
 * Fetches the file index a release names in `rootCid` and accepts it only
 * as the toolkit's `verifyFileIndex` does: the bytes must give the root CID
 * (a single raw block, or a UnixFS file rebuilt with CIDv1, raw leaves and
 * 1 MiB chunks, as an index over 1 MiB is stored) and be a file index in
 * RFC 8785 form. Entries whose CID does not decode, or whose raw CID names
 * another SHA-256, are dropped.
 */
async function loadFileIndex(
  release: RegistryRelease | null,
  fetchCid: CidFetcher
): Promise<VerifiedIndex> {
  if (release === null) return { state: EMPTY_INDEX, files: new Map() };
  const rootCid = release.rootCid;
  const base = { releaseId: release.releaseId, cidText: cidToText(rootCid) };
  // A root the toolkit cannot check is never fetched.
  if (verifyFileIndex(new Uint8Array(), rootCid).status === "unsupported") {
    return unusedIndex(base, "mismatch", null);
  }
  let result: FileIndexResult | null = null;
  const fetched = await fetchCid(rootCid, (bytes) => {
    const checked = verifyFileIndex(bytes, rootCid);
    if (checked.status === "mismatch") return false;
    result = checked;
    return true;
  });
  if (fetched === null) return unusedIndex(base, "unavailable", null);
  const verified = fetched.accepted ? (result as FileIndexResult | null) : null;
  if (verified?.status !== "verified" || verified.index === undefined) {
    return unusedIndex(base, "mismatch", fetched.host);
  }
  const entries = Object.entries(verified.index.files).map(
    ([path, entry]): OnchainIndexedFile => ({
      path,
      cid: entry.cid,
      sha256: entry.sha256,
      bytes: entry.bytes,
    })
  );
  const { files, cidMismatches } = checkEntries(entries);
  return {
    state: {
      ...base,
      state: "verified",
      servedBy: fetched.host,
      fileCount: entries.length,
      cidMismatches,
    },
    files,
  };
}

function derivativesOf(
  presentation: Record<string, unknown>,
  files: ReadonlyMap<string, OnchainIndexedFile>
): OnchainImageDerivative[] {
  const list = presentation["derivatives"];
  if (!Array.isArray(list)) return [];
  const derivatives: OnchainImageDerivative[] = [];
  for (const derivative of list) {
    if (!isRecord(derivative) || derivative["mime_type"] !== "image/webp")
      continue;
    const path = text(derivative["repository_path"]);
    const file = path === null ? undefined : files.get(path);
    const width = positiveInteger(derivative["width"]);
    const height = positiveInteger(derivative["height"]);
    // The manifest's own hash must name the same bytes the index does;
    // otherwise the derivative is left out.
    if (
      file === undefined ||
      width === null ||
      height === null ||
      bareSha256(derivative["sha256"]) !== file.sha256
    ) {
      continue;
    }
    derivatives.push({
      width,
      height,
      cid: file.cid,
      sha256: file.sha256,
      byteSize: file.bytes,
    });
  }
  return derivatives.sort((left, right) => left.width - right.width);
}

function rightsOf(root: Record<string, unknown>): {
  status: string | null;
  terms: string[];
} {
  const rights = root["rights_boundary"];
  if (!isRecord(rights)) return { status: null, terms: [] };
  const reuse = text(rights["no_general_reuse"]);
  const terms = reuse === null ? [] : [reuse];
  return { status: text(rights["status"]), terms };
}

function imagesOf(
  path: string,
  root: unknown,
  files: ReadonlyMap<string, OnchainIndexedFile>
): OnchainWorkImage[] {
  if (!isRecord(root) || !Array.isArray(root["items"])) return [];
  const delivery = root["delivery"];
  const status = isRecord(delivery) ? delivery["status"] : null;
  if (
    status !== "approved_for_contextual_museum_display" &&
    status !== "approved_by_reviewed_display_authority"
  ) {
    return [];
  }
  const rights = rightsOf(root);
  const images: OnchainWorkImage[] = [];
  for (const item of root["items"]) {
    if (!isRecord(item) || !isRecord(item["presentation"])) continue;
    const key = text(item["work_entity_id"]) ?? text(item["record_id"]);
    const altText = text(item["presentation"]["alt_text"]);
    const derivatives = derivativesOf(item["presentation"], files);
    if (key === null || altText === null || derivatives.length === 0) continue;
    images.push({
      key,
      mediaEntityId: text(item["media_reference_entity_id"]),
      altText,
      derivatives,
      rightsStatus: rights.status,
      rightsTerms: rights.terms,
      displayStatus: status,
      manifestPath: path,
    });
  }
  return images;
}

async function loadManifest(
  file: OnchainIndexedFile,
  fetchCid: CidFetcher
): Promise<
  { state: "verified"; root: unknown } | { state: "mismatch" | "unavailable" }
> {
  const cid = cidFromText(file.cid);
  const fetched =
    cid === null
      ? null
      : await fetchCid(cid, (bytes) => sha256(bytes).slice(2) === file.sha256);
  if (fetched === null) return { state: "unavailable" };
  if (!fetched.accepted) return { state: "mismatch" };
  return { state: "verified", root: parseJson(fetched.bytes) };
}

/**
 * Each repository path to its CID and SHA-256 across every sealed release's
 * verified file index, a later release's entry replacing an earlier one's,
 * so a file a text cites resolves whichever release pinned it. An index
 * that cannot be read or verified adds nothing.
 */
async function sourceFileCids(
  releases: readonly RegistryRelease[],
  latest: RegistryRelease | null,
  latestIndex: VerifiedIndex,
  fetchCid: CidFetcher
): Promise<{
  fileCids: Record<string, string>;
  fileSha256: Record<string, string>;
}> {
  const earlier = releases.filter(
    (release) => namesIndex(release) && release !== latest
  );
  const indexes = await Promise.all(
    earlier.map((release) => loadFileIndex(release, fetchCid))
  );
  const fileCids: Record<string, string> = {};
  const fileSha256: Record<string, string> = {};
  for (const verified of [...indexes, latestIndex]) {
    for (const file of verified.files.values()) {
      fileCids[file.path] = file.cid;
      fileSha256[file.path] = file.sha256;
    }
  }
  return { fileCids, fileSha256 };
}

/**
 * Builds the verified media layer: the file index from the latest sealed
 * release that names one, then every presentation manifest it lists, fetched by CID
 * and checked by SHA-256. Images themselves are checked in the browser,
 * against the SHA-256 values this returns.
 */
export async function loadOnchainMedia(
  releases: readonly RegistryRelease[],
  fetchCid: CidFetcher
): Promise<OnchainMediaState> {
  const latest = indexRelease(releases);
  const index = await loadFileIndex(latest, fetchCid);
  const manifests: OnchainManifestState[] = [];
  const images = new Map<string, OnchainWorkImage>();
  for (const file of index.files.values()) {
    if (!PRESENTATION_MANIFEST.test(file.path)) continue;
    const loaded = await loadManifest(file, fetchCid);
    if (loaded.state !== "verified") {
      manifests.push({ path: file.path, state: loaded.state, items: 0 });
      continue;
    }
    const found = imagesOf(file.path, loaded.root, index.files);
    manifests.push({ path: file.path, state: "verified", items: found.length });
    for (const image of found) {
      if (!images.has(image.key)) images.set(image.key, image);
    }
  }
  const { fileCids, fileSha256 } = await sourceFileCids(
    releases,
    latest,
    index,
    fetchCid
  );
  // `Object.fromEntries` makes every key an own property, `__proto__` too;
  // readers look a work up with `Object.hasOwn`, never through the prototype.
  return {
    index: index.state,
    fileCids,
    fileSha256,
    manifests,
    images: Object.fromEntries(images),
  };
}
