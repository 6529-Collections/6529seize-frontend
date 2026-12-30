// Copied from 6529-Collections/6529-provenance-app src/iiif.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// Optional entry point `@6529-collections/provenance-core/iiif`: IIIF Presentation API 3.0 manifests
// and collections built from profile V1.1 to V1.3 records. Nothing here fetches or checks bytes; the caller
// passes payloads whose bytes already matched their registry digest, and the pixel size of each
// image it wants painted. docs/standards/iiif.md gives the mapping field by field.
import { pinMatchesDigest } from "./pin";
import { edgeHoldsAt } from "./recordCatalog";
import { profileSubjectProblem, subjectDerives, subjectHashMatches } from "./subjectId";
import { mayBePublic, mayBeStated, payloadShapeProblem } from "./payloadShape";
import { EXPORT_PROFILES, isProfileV13 } from "./profileVersions";

export { imageSize, type ImageSize } from "./imageSize";

export const IIIF_PRESENTATION_3_CONTEXT = "http://iiif.io/api/presentation/3/context.json";

/** A profile reference to a subject in the same registry; `ns` defaults to the referring record's. */
export interface ProfileSubjectRef {
  ns?: string;
  record_type: string;
  local_id: string;
}
/** A profile reference to a subject in any registry, by CAIP-10 registry and subject ID. */
export interface ProfileRecordRef {
  registry: string;
  subject: string;
  version?: number;
  digest?: string;
}
/** A profile reference: a URI or chain identifier, a record reference or a subject reference. */
export type ProfileRef = string | ProfileSubjectRef | ProfileRecordRef;

/** The core fields of a profile payload this module reads. `body` is read field by field. */
export interface ProfilePayload {
  profile: string;
  record_type: string;
  kind: string;
  subject: { ns: string; local_id: string };
  about?: { role: string; ref: ProfileRef }[];
  status: string;
  visibility: string;
  /** How the institution stands behind the statement; `disputed` means it records and disputes it. */
  assertion?: { mode?: string } | undefined;
  body?: Record<string, unknown>;
}

/** One version of a subject: its parsed payload and the chain facts the caller already holds. */
export interface IiifSourceRecord {
  /** The payload of a version whose bytes matched the registry's digest. */
  payload: ProfilePayload;
  /** The version's subject ID, from the registry. */
  subjectId: string;
  /** The version number, from the registry. */
  version: number;
  /** The version's CID as text, where the payload can be fetched; linked from `seeAlso`. */
  cid?: string | undefined;
  /**
   * The registry's digest of the version's content. A reference pinned to a version, `{registry,
   * subject, version, digest}`, speaks for the entity only when it pins this version and digest.
   */
  digest?: string | undefined;
  /**
   * The registry's hash algorithm for `digest`: 1 = Keccak-256, 2 = SHA-256. When given, a pin's
   * `keccak256:` or `sha256:` prefix must name it.
   */
  digestAlgorithm?: number | undefined;
}

export interface IiifOptions {
  /** Where the output will be served, an http(s) URI ending in "/". Every id starts with it. */
  baseUri: string;
  /** The registry the records come from, as a CAIP-10 account ID. It is listed in `metadata`. */
  registry: string;
  /** Width and height of each image to paint, by the file's CID as the record gives it. */
  imageSizes: ReadonlyMap<string, { width: number; height: number }>;
  /** The IPFS gateway image and record URLs use, ending in "/". Default `https://media.6529.io/ipfs/`. */
  gateway?: string | undefined;
  /** The language of the field names this module writes, such as "Creator". Default `en`. */
  fieldLanguage?: string | undefined;
  /**
   * An http(s) URI that identifies the publishing institution, written as the `id` of the
   * `provider` Agent. The registry declaration names the institution but carries no such URI, so
   * without this option the build writes no `provider`.
   */
  providerId?: string | undefined;
  /** An http(s) web page about the publishing institution, added as the provider's homepage. Needs `providerId`. */
  providerHomepage?: string | undefined;
  /** The moment a rights statement's `valid` interval is judged at. Default: when `buildIiif` runs. */
  asOf?: Date | undefined;
  /** How deep Collections may nest, the Collection itself counted. Default 32. */
  maxCollectionDepth?: number | undefined;
  /**
   * How many member and documenting records the Collection walk may look up in total, repeats
   * included. Default 1,000,000. It bounds the work and the output an untrusted catalog can cause.
   */
  maxCollectionSteps?: number | undefined;
}

/** A IIIF language map: values per BCP 47 tag, or under `none`. */
export type LanguageMap = Record<string, string[]>;
export interface IiifLabelValue {
  label: LanguageMap;
  value: LanguageMap;
}
export interface IiifImage {
  id: string;
  type: "Image";
  format: string;
  width: number;
  height: number;
}
export interface IiifAnnotation {
  id: string;
  type: "Annotation";
  motivation: "painting";
  body: IiifImage;
  target: string;
}
export interface IiifAnnotationPage {
  id: string;
  type: "AnnotationPage";
  items: IiifAnnotation[];
}
export interface IiifCanvas {
  id: string;
  type: "Canvas";
  label: LanguageMap;
  width: number;
  height: number;
  items: IiifAnnotationPage[];
}
/** A linked resource: a record, a documentation image, a web page or a containing Collection. */
export interface IiifLink {
  id: string;
  type: string;
  label?: LanguageMap;
  format?: string;
}
export interface IiifAgent {
  id: string;
  type: "Agent";
  label: LanguageMap;
  homepage?: IiifLink[];
}
interface IiifDescriptive {
  "@context": typeof IIIF_PRESENTATION_3_CONTEXT;
  id: string;
  label: LanguageMap;
  summary?: LanguageMap;
  metadata: IiifLabelValue[];
  requiredStatement?: IiifLabelValue;
  rights?: string;
  provider?: IiifAgent[];
  thumbnail?: IiifImage[];
  seeAlso?: IiifLink[];
  partOf?: IiifLink[];
}
export interface IiifManifest extends IiifDescriptive {
  type: "Manifest";
  items: IiifCanvas[];
}
export interface IiifReference {
  id: string;
  type: "Manifest" | "Collection";
  label: LanguageMap;
}
export interface IiifCollection extends IiifDescriptive {
  type: "Collection";
  items: IiifReference[];
}

/** A document to write: `path` is relative to `baseUri`, so `baseUri + path` is its `id`. */
export interface IiifFile<T> {
  path: string;
  localId: string;
  subjectId: string;
  json: T;
}
/** Something the mapping left out, and why. */
export interface IiifSkip {
  localId: string;
  cid?: string;
  reason: string;
}
export interface IiifBuild {
  manifests: IiifFile<IiifManifest>[];
  collections: IiifFile<IiifCollection>[];
  /** The top Collection: every non-empty Collection, then every Manifest. */
  index: { path: string; json: IiifCollection };
  skipped: IiifSkip[];
}

/** An image the build would paint, which needs its pixel size first. */
export interface IiifImageNeed {
  localId: string;
  cid: string;
  sha256: string;
  bytes: number;
  mediaType: string;
}

// Media roles. A component or a manifestation is the work or a carrier of it, and a derivative is a
// copy made from it, such as an access image: these are painted. A documentation image shows the
// work in a setting, and the profile says a reader never treats it as the work: it is linked, never
// painted (profile/docs/families/PRV_ENTITY.md).
const PAINTED_ROLES = new Set(["component", "manifestation", "derivative"]);
const DOCUMENTATION_ROLE = "documentation";
// The profile versions the manifests read. V1.2 adds vocabulary terms, listed in the metadata, and
// V1.3 a date as recorded and two rights kinds.
const PROFILES: ReadonlySet<string> = new Set(EXPORT_PROFILES);
// The rights scope that covers the images a Manifest paints. PRV_RIGHTS.md names it for image
// reproduction, and spectrum.md maps Spectrum's Reproduction procedure to it. A statement with this
// scope decides `rights` when there is one. Another scope, such as `display` or `all_listed_uses`,
// names a use the record or the institution defines. A statement of such a scope still sets
// `rights` when it is the only one with a Creative Commons or RightsStatements.org URI: that
// licence, tool or statement says by its own terms which uses it covers, copying the images
// included.
const REPRODUCTION_SCOPE = "image_reproduction";
// Kinds that can withhold the images whatever their scope, so any one of them blocks `rights`.
const BLOCKING_KINDS = new Set(["restriction", "takedown"]);
// V1.3 kinds the profile does not say limit a use: an author's moral rights, and a community's
// protocol, which the record says the institution follows and whose own page says what it asks
// (profile/docs/families/PRV_RIGHTS.md). In a payload that names V1.3 they are listed in `metadata`,
// and neither set nor stop `rights`, whatever their status, scope or licence; docs/standards/iiif.md
// says why. Under any other profile the kind means nothing the build knows, so the record counts as
// any statement does: one under a profile the build does not read stops `rights`.
const NEUTRAL_KINDS = new Set(["moral_rights", "cultural_protocol"]);
// The statuses under which a licence's URI can set `rights`.
const GRANTING_STATUSES = new Set(["licensed", "public_domain"]);
const DEFAULT_MAX_COLLECTION_DEPTH = 32;
const DEFAULT_MAX_COLLECTION_STEPS = 1_000_000;

type Rec = Record<string, unknown>;
const isRec = (v: unknown): v is Rec => v !== null && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === "string" && v.length > 0 ? v : undefined);

function langMap(v: unknown): Record<string, string> | undefined {
  if (!isRec(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, s] of Object.entries(v)) if (typeof s === "string" && s.length > 0) out[k] = s;
  return Object.keys(out).length > 0 ? out : undefined;
}

const toIiif = (m: Record<string, string>): LanguageMap =>
  Object.fromEntries(Object.entries(m).map(([k, s]) => [k, [s]]));

function addTo(target: LanguageMap, m: LanguageMap): void {
  for (const [k, values] of Object.entries(m)) {
    // An own property only, defined rather than assigned: a key such as `constructor` or
    // `__proto__` is a language tag here, never a property the object inherits.
    if (Object.prototype.hasOwnProperty.call(target, k)) target[k]!.push(...values);
    else
      Object.defineProperty(target, k, {
        value: [...values],
        enumerable: true,
        writable: true,
        configurable: true,
      });
  }
}

/**
 * Text that IIIF clients would read as HTML, kept as text. Presentation 3.0, section 4.5, has a
 * client treat a `summary`, `metadata` or `requiredStatement` value that starts with `<` and ends
 * with `>` as HTML, and recommends a space at the end of such a value that is text.
 */
const asText = (s: string): string => (s.startsWith("<") && s.endsWith(">") ? `${s} ` : s);
const textValues = (m: LanguageMap): LanguageMap =>
  Object.fromEntries(Object.entries(m).map(([k, values]) => [k, values.map(asText)]));

const shapes = new WeakMap<IiifSourceRecord, string | null>();
/** Why a record's payload lacks the types the exports read (`payloadShapeProblem`); cached per record. */
function shapeProblem(rec: IiifSourceRecord): string | undefined {
  let problem = shapes.get(rec);
  if (problem === undefined) {
    problem = payloadShapeProblem(rec.payload) ?? null;
    shapes.set(rec, problem);
  }
  return problem ?? undefined;
}

interface ContentRef {
  cid: string;
  sha256: string;
  bytes: number;
  mediaType: string;
}
function contentRef(v: unknown): ContentRef | undefined {
  if (!isRec(v)) return undefined;
  const cid = str(v["cid"]);
  const sha256 = str(v["sha256"]);
  const mediaType = str(v["media_type"]);
  const bytes = v["bytes"];
  if (!cid || !sha256 || !mediaType || typeof bytes !== "number") return undefined;
  return { cid, sha256, bytes, mediaType };
}

interface Media {
  role: string;
  content: ContentRef;
}
function mediaOf(body: Rec): Media[] {
  const list = body["media"];
  if (!Array.isArray(list)) return [];
  const out: Media[] = [];
  for (const m of list) {
    if (!isRec(m)) continue;
    const role = str(m["role"]);
    const content = contentRef(m["content"]);
    if (role && content) out.push({ role, content });
  }
  return out;
}

// A subject's preimage lowercases the record type's ASCII letters, so `PRV_Rights` names the same
// subject as `PRV_RIGHTS`. The key folds them the same way, so a record or reference that writes
// the type in another case still lands on that subject. The key is a JSON array, so no part can
// run into the next: a record type that ends in NUL never shares a key with a local ID that
// starts with one, and a malformed record never displaces another.
const asciiUpper = (text: string): string => text.replace(/[a-z]+/g, (run) => run.toUpperCase());
const keyOf = (ns: string, recordType: string, localId: string): string =>
  JSON.stringify([ns, asciiUpper(recordType), localId]);
/** The namespace, folded record type and local ID a key holds. */
const keyParts = (key: string): [string, string, string] => JSON.parse(key) as [string, string, string];

function refKey(ref: unknown, ns: string): string | undefined {
  if (!isRec(ref)) return undefined;
  const recordType = str(ref["record_type"]);
  const localId = str(ref["local_id"]);
  if (!recordType || !localId) return undefined;
  return keyOf(str(ref["ns"]) ?? ns, recordType, localId);
}

interface Entry {
  rec: IiifSourceRecord;
  key: string;
  body: Rec;
}

/**
 * The latest version of each subject, whatever its visibility or profile, by the profile key of its
 * payload. The newest version of each registry subject ID is chosen first, whatever its payload,
 * so an older version never stands in for a newer one that is broken. A subject whose newest
 * payload is not an object, or does not pass `matches`, has no latest version: such a payload never
 * answers for the subject it claims. A mapping passes `subjectDerives`. The rules that need every
 * rights statement about an entity, or every entity a record documents, pass `subjectHashMatches`,
 * so a record whose subject breaks the profile's rules still counts there; they keep a newest
 * version whose payload lacks the profile's types too, and copy nothing from either.
 */
function latestVersions(
  records: readonly IiifSourceRecord[],
  matches: (subject: unknown, recordType: unknown, subjectId: string) => boolean,
): Map<string, IiifSourceRecord> {
  const newest = new Map<string, IiifSourceRecord>();
  for (const rec of records) {
    const id = rec.subjectId.toLowerCase();
    const seen = newest.get(id);
    if (!seen || rec.version > seen.version) newest.set(id, rec);
  }
  const out = new Map<string, IiifSourceRecord>();
  for (const rec of newest.values()) {
    const p = rec.payload;
    if (!isRec(p) || !matches(p.subject, p.record_type, rec.subjectId)) continue;
    out.set(keyOf(p.subject.ns, p.record_type, p.subject.local_id), rec);
  }
  return out;
}

const readable = (p: ProfilePayload): p is ProfilePayload & { body: Rec } =>
  PROFILES.has(p.profile) && p.visibility === "public" && isRec(p.body);

function normalize(records: readonly IiifSourceRecord[]): Map<string, Entry> {
  // The latest version of each subject, when it is public, under V1.1 to V1.3, and has the
  // profile's types. An older public version of a subject whose latest version is sealed is
  // superseded, so it has no say here.
  const out = new Map<string, Entry>();
  for (const [key, rec] of latestVersions(records, subjectDerives))
    if (shapeProblem(rec) === undefined && readable(rec.payload))
      out.set(key, { rec, key, body: rec.payload.body });
  return out;
}

/**
 * Whether the institution states a record as current: it is active and not disputed. A disputed
 * record is the institution's account of a claim it does not hold, as in the other exports.
 */
const stated = (p: ProfilePayload): boolean => p.status === "active" && p.assertion?.mode !== "disputed";
const active = (e: Entry): boolean => stated(e.rec.payload);
/**
 * Whether a rights statement or relation may be in force. One whose payload lacks the profile's
 * types counts unless its status is text other than `active` or its assertion mode is `disputed`
 * (`mayBeStated`): a status the build cannot read rules nothing out.
 */
const mayBeInForce = (rec: IiifSourceRecord): boolean =>
  shapeProblem(rec) === undefined &&
  subjectDerives(rec.payload.subject, rec.payload.record_type, rec.subjectId)
    ? stated(rec.payload)
    : mayBeStated(rec.payload);
/** Whether the build reads a record's body: the payload has the profile's types and is `readable`. */
// A statement whose subject breaks the profile's rules is not read either: it still stops `rights`.
const bodyRead = (rec: IiifSourceRecord): boolean =>
  shapeProblem(rec) === undefined &&
  readable(rec.payload) &&
  subjectDerives(rec.payload.subject, rec.payload.record_type, rec.subjectId);

/** Turns a profile reference into the key of the subject it names, or undefined. */
type KeyOfRef = (ref: unknown, ns: string) => string | undefined;

/** The keys of the subjects a record's `about` names in the primary role. */
function primaryAbout(p: ProfilePayload, keyOfRef: KeyOfRef): Set<string> {
  const out = new Set<string>();
  const about: unknown = p.about;
  if (!Array.isArray(about)) return out;
  for (const a of about) {
    if (!isRec(a) || a["role"] !== "primary") continue;
    const key = keyOfRef(a["ref"], p.subject.ns);
    if (key) out.add(key);
  }
  return out;
}

function endsInSlash(uri: string, what: string): string {
  // No whitespace, control characters, query or fragment: every id is this prefix plus a path.
  const control = [...uri].some((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f);
  if (control || !/^https?:\/\/[^\s?#]+\/$/.test(uri))
    throw new Error(`${what} must be an http(s) URI ending in "/", got "${uri}"`);
  return uri;
}

/** An http(s) URI with a host, printable ASCII only, without the characters RFC 3986 excludes. */
function httpUri(uri: string, what: string): string {
  const ascii = [...uri].every((c) => c.charCodeAt(0) > 0x20 && c.charCodeAt(0) < 0x7f);
  const m = /^https?:\/\/([^/?#<>"{}|\\^`]+)([/?#][^<>"{}|\\^`]*)?$/.exec(uri);
  // The authority after any user information and before any port must name a host.
  const host = m?.[1]?.replace(/^[^@]*@/, "").replace(/:\d*$/, "");
  if (!ascii || !host || host.startsWith(":"))
    throw new Error(`${what} must be an http(s) URI with a host, got "${uri}"`);
  return uri;
}

function positiveInteger(n: number | undefined, fallback: number, what: string): number {
  if (n === undefined) return fallback;
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${what} must be a positive integer, got ${n}`);
  return n;
}

/** The IIIF type of a linked file, from its media type. */
function linkType(mediaType: string): string {
  if (mediaType.startsWith("image/")) return "Image";
  if (mediaType.startsWith("video/")) return "Video";
  if (mediaType.startsWith("audio/")) return "Sound";
  if (mediaType.startsWith("text/") || mediaType === "application/pdf") return "Text";
  return "Dataset";
}

/**
 * A Creative Commons licence or public-domain tool, or a RightsStatements.org statement, written as
 * the http URI those specifications define. These are the values IIIF's `rights` takes without a
 * registered extension.
 */
function rightsUri(uri: string): string | undefined {
  const m =
    /^https?:\/\/(creativecommons\.org\/(?:licenses|publicdomain)\/[^\s?#<>"{}|\\^`]+|rightsstatements\.org\/vocab\/[^\s?#<>"{}|\\^`]+)$/.exec(
      uri,
    );
  return m ? `http://${m[1]}` : undefined;
}

/** Milliseconds since 1970 for a UTC date; `Date.UTC` would read years 0 to 99 as 1900 to 1999. */
function utc(year: number, month: number, day: number, h = 0, m = 0, s = 0): number {
  const d = new Date(Date.UTC(2000, 0, 1, h, m, s));
  d.setUTCFullYear(year, month - 1, day);
  return d.getTime();
}

/**
 * The span one EDTF date covers, as [first millisecond, first millisecond after]. Only an exact
 * year, month, day or UTC second counts. An uncertain, approximate or unspecified date (`?`, `~`,
 * `%`, `X`), a season or a year before 0000 gives undefined: it does not say whether a given moment
 * falls inside it.
 */
function exactSpan(s: string): [number, number] | undefined {
  const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})Z)?)?)?$/.exec(s);
  if (!m) return undefined;
  const year = Number(m[1]);
  if (m[2] === undefined) return [utc(year, 1, 1), utc(year + 1, 1, 1)];
  const month = Number(m[2]);
  if (month < 1 || month > 12) return undefined;
  if (m[3] === undefined) return [utc(year, month, 1), utc(year, month + 1, 1)];
  const day = Number(m[3]);
  if (day < 1 || day > (utc(year, month + 1, 1) - utc(year, month, 1)) / 86_400_000) return undefined;
  if (m[4] === undefined) return [utc(year, month, day), utc(year, month, day + 1)];
  const [h, min, sec] = [Number(m[4]), Number(m[5]), Number(m[6])];
  if (h > 23 || min > 59 || sec > 59) return undefined;
  const t = utc(year, month, day, h, min, sec);
  return [t, t + 1000];
}

/**
 * Whether an EDTF date or interval, as a rights statement's `valid` gives it, covers the moment
 * `at`. Undefined when the value is not one this module can decide: see `exactSpan`. An open end
 * (`..`) has no limit on its side; a lone `..` decides nothing.
 */
function edtfCovers(valid: string, at: Date): boolean | undefined {
  const sides = valid.split("/");
  if (sides.length > 2) return undefined;
  const [a, b] = sides.length === 2 ? (sides as [string, string]) : [valid, valid];
  if (sides.length === 1 && valid === "..") return undefined;
  const start = a === ".." ? -Infinity : exactSpan(a)?.[0];
  const end = b === ".." ? Infinity : exactSpan(b)?.[1];
  if (start === undefined || end === undefined || start >= end) return undefined;
  const t = at.getTime();
  return start <= t && t < end;
}

/**
 * The images a build over these records would paint, so a caller can fetch and measure them first
 * (with `imageSize`) and pass their sizes as `imageSizes`.
 */
export function iiifImageNeeds(records: readonly IiifSourceRecord[]): IiifImageNeed[] {
  const out: IiifImageNeed[] = [];
  for (const e of normalize(records).values()) {
    if (e.rec.payload.record_type !== "PRV_ENTITY" || !active(e)) continue;
    for (const m of mediaOf(e.body))
      if (PAINTED_ROLES.has(m.role) && m.content.mediaType.startsWith("image/"))
        out.push({ localId: e.rec.payload.subject.local_id, ...m.content });
  }
  return out;
}

/**
 * Builds IIIF Presentation 3.0 Manifests and Collections from profile V1.1 to V1.3 records:
 *
 * - a Manifest for each active `PRV_ENTITY` whose own `media` holds an image to paint (role
 *   `component`, `manifestation` or `derivative`), one Canvas per image;
 * - a Collection for each active entity with members, from `body.members` and from active
 *   `member_of` relations that point to it, listing its members' Manifests and Collections and the
 *   Manifests of entities that `documents` it or a member;
 * - one top Collection listing every non-empty Collection and every Manifest.
 *
 * Only the latest public version of each subject counts, and only active records. Every rights
 * statement about an entity is listed in its `metadata`. A Manifest whose entity has none, and that
 * `documents` exactly one entity, lists that entity's statements instead: a digital object's images
 * reproduce the work it documents. A Manifest's `rights` is set only when one of the statements it
 * lists passes the rule in docs/standards/iiif.md. The result is plain JSON, ready to write at each
 * file's `path`. It never fetches. It throws only on an invalid option; a field it cannot read
 * is left out, and `skipped` lists what was left out and why.
 */
export function buildIiif(records: readonly IiifSourceRecord[], options: IiifOptions): IiifBuild {
  const base = endsInSlash(options.baseUri, "baseUri");
  const gateway = endsInSlash(options.gateway ?? "https://media.6529.io/ipfs/", "gateway");
  const providerId = options.providerId === undefined ? undefined : httpUri(options.providerId, "providerId");
  const homepage =
    options.providerHomepage === undefined
      ? undefined
      : httpUri(options.providerHomepage, "providerHomepage");
  if (homepage !== undefined && providerId === undefined)
    throw new Error("providerHomepage needs providerId: the homepage belongs to the provider Agent");
  const asOf = options.asOf ?? new Date();
  if (Number.isNaN(asOf.getTime())) throw new Error("asOf must be a valid Date");
  const maxDepth = positiveInteger(
    options.maxCollectionDepth,
    DEFAULT_MAX_COLLECTION_DEPTH,
    "maxCollectionDepth",
  );
  const maxSteps = positiveInteger(
    options.maxCollectionSteps,
    DEFAULT_MAX_COLLECTION_STEPS,
    "maxCollectionSteps",
  );
  const fl = options.fieldLanguage ?? "en";
  const field = (s: string): LanguageMap => ({ [fl]: [s] });
  const plain = (s: string): LanguageMap => ({ none: [s] });

  const entries = normalize(records);
  const all = [...entries.values()].filter(active);
  const declaration = all.find((e) => e.rec.payload.record_type === "PRV_REGISTRY");
  const institution = declaration ? langMap(declaration.body["name"]) : undefined;

  // A record reference into this registry, `{registry, subject}`, names the same subject as a
  // subject reference. One pinned to a version speaks for the entity only when it pins the latest
  // version, with that version's digest.
  const registry = options.registry.toLowerCase();
  // The latest version of every subject, whatever its payload or the form of its subject: the
  // references, the rights statements and the unread relations below all read it.
  const latest = latestVersions(records, subjectHashMatches);
  // A reference by subject ID resolves to the latest version whatever its subject's form, so a
  // `documents` relation to a record whose subject breaks the profile's rules still names a second
  // entity, as one by local ID does.
  const bySubject = new Map<string, { key: string; rec: IiifSourceRecord }>();
  for (const [key, rec] of latest) bySubject.set(rec.subjectId.toLowerCase(), { key, rec });
  // The subject ID of each such record, by its key. No label comes from one: a reference to it
  // writes the registry and the subject ID (`keyLabel`).
  const outside = new Map<string, string>();
  for (const [key, rec] of latest)
    if (!subjectDerives(rec.payload.subject, rec.payload.record_type, rec.subjectId))
      outside.set(key, rec.subjectId);
  const keyOfRef: KeyOfRef = (ref, ns) => {
    const local = refKey(ref, ns);
    if (local !== undefined || !isRec(ref)) return local;
    const subject = str(ref["subject"]);
    if (str(ref["registry"])?.toLowerCase() !== registry || !subject) return undefined;
    const hit = bySubject.get(subject.toLowerCase());
    if (!hit) return undefined;
    if (ref["version"] === undefined && ref["digest"] === undefined) return hit.key;
    const digest = str(ref["digest"]);
    const pinned =
      ref["version"] === hit.rec.version &&
      digest !== undefined &&
      hit.rec.digest !== undefined &&
      pinMatchesDigest(digest, hit.rec.digest, hit.rec.digestAlgorithm);
    return pinned ? hit.key : undefined;
  };

  const labelOf = (key: string | undefined): LanguageMap | undefined => {
    const e = key ? entries.get(key) : undefined;
    const label = e ? langMap(e.body["label"]) : undefined;
    return label ? toIiif(label) : undefined;
  };
  /**
   * The label of the entry a key names, or else the key's local ID. A subject outside the profile's
   * rules is named by the registry and its subject ID instead, so no text comes from its record.
   */
  const keyLabel = (key: string): LanguageMap => {
    const label = labelOf(key);
    if (label) return label;
    const id = outside.get(key);
    return plain(id === undefined ? keyParts(key)[2] : `${options.registry} ${id}`);
  };
  const refLabel = (ref: unknown, ns: string): LanguageMap | undefined => {
    if (typeof ref === "string") return plain(ref);
    const key = keyOfRef(ref, ns);
    if (key) return keyLabel(key);
    if (isRec(ref) && str(ref["registry"]) && str(ref["subject"]))
      return plain(`${String(ref["registry"])} ${String(ref["subject"])}`);
    return undefined;
  };

  // Relations: who documents whom, and who is a member of what. Rights by the subject they are about.
  const documents = new Map<string, string[]>(); // source -> targets
  const documentedBy = new Map<string, string[]>(); // target -> sources
  const memberOf = new Map<string, string[]>(); // container -> members
  const memberOrder = new Map<string, number>(); // container + member -> the relation's display_order
  const push = (m: Map<string, string[]>, k: string, v: string): void => {
    const list = m.get(k) ?? [];
    if (!list.includes(v)) list.push(v);
    m.set(k, list);
  };
  for (const e of all) {
    const p = e.rec.payload;
    if (p.record_type === "PRV_RELATION" && stated(p)) {
      // A membership whose `when` has closed is past: a Collection lists its members now. The test
      // is the one LIDO and Linked Art use, so the exports agree on every record.
      if (p.kind === "member_of" && !edgeHoldsAt(e.body["when"], asOf)) continue;
      const source = keyOfRef(e.body["source"], p.subject.ns);
      const target = keyOfRef(e.body["target"], p.subject.ns);
      if (!source || !target) continue;
      if (p.kind === "documents") {
        push(documents, source, target);
        push(documentedBy, target, source);
      } else if (p.kind === "member_of") {
        push(memberOf, target, source);
        const qualifier = e.body["qualifier"];
        const order = isRec(qualifier) ? qualifier["display_order"] : undefined;
        // Two memberships of the same member can give two orders; the smaller wins, so the
        // order does not depend on which record comes last.
        const pair = `${target} ${source}`;
        const seen = memberOrder.get(pair);
        if (typeof order === "number" && Number.isFinite(order) && (seen === undefined || order < seen))
          memberOrder.set(pair, order);
      }
    }
  }
  // A container's related members in display order: those with a `display_order` first, by it, then
  // the rest. Ties go by local ID, members the build does not hold after those it does, and then by
  // key, so the order never depends on how records arrive.
  const cmp = (x: string, y: string): number => (x < y ? -1 : x > y ? 1 : 0);
  const inDisplayOrder = (container: string, members: readonly string[]): string[] =>
    [...members].sort((a, b) => {
      const oa = memberOrder.get(`${container} ${a}`);
      const ob = memberOrder.get(`${container} ${b}`);
      if (oa !== ob) {
        if (oa === undefined) return 1;
        if (ob === undefined) return -1;
        return oa - ob;
      }
      const la = entries.get(a)?.rec.payload.subject.local_id;
      const lb = entries.get(b)?.rec.payload.subject.local_id;
      if (la !== lb) {
        if (la === undefined) return 1;
        if (lb === undefined) return -1;
        return cmp(la, lb);
      }
      // The parts in 0.7.2's order, which compared keys joined with NUL: JSON quoting would put
      // `A!B` before `A`.
      return cmp(keyParts(a).join("\u0000"), keyParts(b).join("\u0000"));
    });
  // Every rights statement about an entity that may be in force, by the entity's key, readable or
  // not. A sealed stub, a record under another profile, or a payload that lacks the profile's types
  // still says that a statement exists; its body is unread, and it stops `rights` (`rightsOf`).
  // Leaving out a takedown whose body the build cannot read would let a licence beside it set
  // `rights`.
  const rightsFor = new Map<string, IiifSourceRecord[]>();
  for (const rec of latest.values()) {
    const p = rec.payload;
    if (asciiUpper(p.record_type) !== "PRV_RIGHTS" || !mayBeInForce(rec)) continue;
    for (const key of primaryAbout(p, keyOfRef)) {
      const list = rightsFor.get(key);
      if (list) list.push(rec);
      else rightsFor.set(key, [rec]);
    }
  }
  // The `documents` relations whose payloads lack the profile's types, by the key of their source:
  // each one's target key, or undefined when the target cannot be read. A relation whose kind is not
  // text counts on purpose: that kind could be `documents`, so testing only for the text `documents`
  // would let such a relation fail open. Nothing else reads them. They only keep a Manifest from
  // reading the statements of the entity its own entity documents, when it may document another
  // (`manifestStatements`).
  const unreadDocuments = new Map<string, (string | undefined)[]>();
  for (const rec of latest.values()) {
    const p = rec.payload;
    if (
      (shapeProblem(rec) === undefined && subjectDerives(p.subject, p.record_type, rec.subjectId)) ||
      asciiUpper(p.record_type) !== "PRV_RELATION"
    )
      continue;
    const kind: unknown = p.kind;
    if ((typeof kind === "string" && kind !== "documents") || !mayBeStated(p) || !mayBePublic(p, PROFILES))
      continue;
    const body = p.body as Rec;
    const source = keyOfRef(body["source"], p.subject.ns);
    if (source === undefined) continue;
    // An undefined target is kept: it stops the Manifest from reading another entity's statements.
    const target = keyOfRef(body["target"], p.subject.ns);
    const list = unreadDocuments.get(source);
    if (list) list.push(target);
    else unreadDocuments.set(source, [target]);
  }

  const indexPath = "collection/index.json";
  const indexId = base + indexPath;
  const skipped: IiifSkip[] = [];
  for (const rec of records) {
    const localId = ((id) => (typeof id === "string" ? id : ""))(
      (rec.payload?.subject as { local_id?: unknown } | null | undefined)?.local_id,
    );
    const shape = shapeProblem(rec);
    if (shape !== undefined)
      skipped.push({ localId, reason: `version ${rec.version} under subject ID ${rec.subjectId}: ${shape}` });
    else if (!subjectHashMatches(rec.payload.subject, rec.payload.record_type, rec.subjectId))
      skipped.push({
        localId,
        reason: `version ${rec.version} under subject ID ${rec.subjectId}: the payload's subject does not derive to it`,
      });
    else if (!subjectDerives(rec.payload.subject, rec.payload.record_type, rec.subjectId))
      skipped.push({
        localId,
        reason: `version ${rec.version} under subject ID ${rec.subjectId}: the payload's subject breaks the profile's rules: ${profileSubjectProblem(rec.payload.subject.ns, rec.payload.record_type, rec.payload.subject.local_id)}`,
      });
  }
  const provider: IiifAgent[] | undefined =
    institution && providerId
      ? [
          {
            id: providerId,
            type: "Agent",
            label: toIiif(institution),
            ...(homepage
              ? {
                  homepage: [{ id: homepage, type: "Text", label: toIiif(institution), format: "text/html" }],
                }
              : {}),
          },
        ]
      : undefined;
  const requiredStatement: IiifLabelValue | undefined = institution
    ? { label: field("Published by"), value: textValues(toIiif(institution)) }
    : undefined;

  const recordUrl = (rec: IiifSourceRecord): string | undefined => (rec.cid ? gateway + rec.cid : undefined);
  const recordLink = (e: Entry): IiifLink[] => {
    const url = recordUrl(e.rec);
    return url
      ? [
          {
            id: url,
            type: "Dataset",
            format: "application/json",
            label: field(`${e.rec.payload.record_type} record, version ${e.rec.version}`),
          },
        ]
      : [];
  };

  // The rights statements a Manifest reads, for `rights` and for its "Rights statement" entries:
  // those about its entity. An entity with none that `documents` exactly one entity reads that
  // entity's, since a digital object's images reproduce the work it documents. A `documents`
  // relation whose payload lacks the profile's types never names that entity, but it can rule it
  // out: unless its target reads as the same entity or as a record that is not an entity, it may
  // document a second one, and the Manifest reads none.
  const isEntityKey = (k: string): boolean => keyParts(k)[1] === "PRV_ENTITY";
  const manifestStatements = (e: Entry): readonly IiifSourceRecord[] => {
    const own = rightsFor.get(e.key) ?? [];
    if (own.length > 0) return own;
    const documented = (documents.get(e.key) ?? []).filter(isEntityKey);
    if (documented.length !== 1) return [];
    const work = documented[0]!;
    const unread = unreadDocuments.get(e.key) ?? [];
    if (unread.some((t) => t === undefined || (isEntityKey(t) && t !== work))) return [];
    return rightsFor.get(work) ?? [];
  };
  // Rights statements in local ID order, each listed with its qualifiers. A statement whose body is
  // not read is listed by its kind, visibility and profile; one whose payload lacks the profile's
  // types is listed by its kind, when that is text.
  const inLocalIdOrder = (statements: readonly IiifSourceRecord[]): IiifSourceRecord[] =>
    [...statements].sort((a, b) => {
      const [x, y] = [a.payload.subject, b.payload.subject];
      return x.local_id !== y.local_id
        ? x.local_id < y.local_id
          ? -1
          : 1
        : x.ns < y.ns
          ? -1
          : x.ns > y.ns
            ? 1
            : 0;
    });
  const statementText = (rec: IiifSourceRecord): string => {
    const p = rec.payload;
    // A payload without the profile's types may hold an object where text belongs, which a
    // template literal cannot convert when it has no prototype, as `parseProfileJson` makes them.
    const kind: unknown = p.kind;
    const parts = [`kind ${typeof kind === "string" ? kind : "not read"}`];
    if (shapeProblem(rec) !== undefined) parts.push("payload without the profile's types", "body not read");
    else if (!subjectDerives(p.subject, p.record_type, rec.subjectId))
      parts.push("subject outside the profile's rules", "body not read");
    else if (readable(p)) {
      const b = p.body;
      const licence = isRec(b["licence"]) ? b["licence"] : undefined;
      const named = [licence ? str(licence["name"]) : undefined, licence ? str(licence["uri"]) : undefined];
      parts.push(`scope ${str(b["scope"]) ?? "not given"}`, `status ${str(b["status"]) ?? "not given"}`);
      if (named.some((s) => s !== undefined)) parts.push(`licence ${named.filter((s) => s).join(", ")}`);
      // V1.3: the cultural protocol the statement cites, with the labels applied.
      const protocol = isRec(b["protocol"]) ? b["protocol"] : undefined;
      if (protocol) {
        const cited = [str(protocol["name"]), str(protocol["uri"])].filter((s) => s !== undefined);
        const labels = Array.isArray(protocol["labels"])
          ? protocol["labels"].filter((l): l is string => typeof l === "string" && l !== "")
          : [];
        if (cited.length > 0) parts.push(`protocol ${cited.join(", ")}`);
        if (labels.length > 0) parts.push(`labels ${labels.join(", ")}`);
      }
      const valid = str(b["valid"]);
      if (valid) parts.push(`valid ${valid}`);
      const jurisdiction = str(b["jurisdiction"]);
      if (jurisdiction) parts.push(`jurisdiction ${jurisdiction}`);
    } else parts.push(`visibility ${p.visibility}`, `profile ${p.profile}`, "body not read");
    const url = recordUrl(rec);
    parts.push(`record ${p.subject.local_id} version ${rec.version}${url ? `, ${url}` : ""}`);
    return parts.join("; ");
  };

  /** The http form of a statement's licence `uri`, when it is a Creative Commons or RightsStatements.org URI. */
  const statementUri = (r: IiifSourceRecord): string | undefined => {
    const b = r.payload.body ?? {};
    const licence = isRec(b["licence"]) ? b["licence"] : undefined;
    const uri = licence ? str(licence["uri"]) : undefined;
    return uri ? rightsUri(uri) : undefined;
  };

  /**
   * The `rights` of a Manifest, from the statements it reads: the http form of the URI of the one
   * statement that applies to its images now, everywhere. Undefined when no statement, or more than
   * one, could set it. docs/standards/iiif.md states the rule.
   */
  const rightsOf = (all: readonly IiifSourceRecord[]): string | undefined => {
    // A V1.3 moral rights or cultural protocol statement takes no part in the rule, read or not:
    // its kind alone says it neither grants nor withholds a use of the images. Only a payload that
    // names V1.3 gets this; under an unknown profile the kind is unread and the record still stops
    // `rights` below.
    const statements = all.filter((r) => !(isProfileV13(r.payload) && NEUTRAL_KINDS.has(r.payload.kind)));
    // A statement whose body is not read could conflict, and so could a restriction or a takedown.
    if (statements.some((r) => !bodyRead(r) || BLOCKING_KINDS.has(r.payload.kind))) return undefined;
    // The one statement on image reproduction is the candidate. Without one, the one statement with
    // a Creative Commons or RightsStatements.org URI is, whatever its scope.
    const scoped = statements.filter((r) => r.payload.body?.["scope"] === REPRODUCTION_SCOPE);
    const candidates = scoped.length > 0 ? scoped : statements.filter((r) => statementUri(r) !== undefined);
    if (candidates.length !== 1) return undefined;
    const r = candidates[0]!;
    const b = r.payload.body ?? {};
    const mapped = statementUri(r);
    if (!mapped) return undefined;
    // A licence counts when it grants the use or dedicates the work to the public domain. A copyright
    // status counts with a RightsStatements.org statement, which names the status itself.
    const status = b["status"];
    const counts =
      typeof status === "string" &&
      (r.payload.kind === "licence"
        ? GRANTING_STATUSES.has(status)
        : r.payload.kind === "copyright_status" &&
          status !== "restricted" &&
          mapped.startsWith("http://rightsstatements.org/"));
    if (!counts) return undefined;
    if (b["valid"] !== undefined && (typeof b["valid"] !== "string" || edtfCovers(b["valid"], asOf) !== true))
      return undefined;
    if (b["jurisdiction"] !== undefined && b["jurisdiction"] !== "international") return undefined;
    return mapped;
  };

  /** The metadata of a Manifest or Collection, with an entry for each of the rights statements given. */
  const commonMetadata = (e: Entry, statements: readonly IiifSourceRecord[]): IiifLabelValue[] => {
    const p = e.rec.payload;
    const md: IiifLabelValue[] = [{ label: field("Kind"), value: plain(p.kind) }];
    const creators: LanguageMap = {};
    const createdBy = e.body["created_by"];
    if (Array.isArray(createdBy))
      for (const c of createdBy) {
        if (!isRec(c)) continue;
        const name = refLabel(c["agent"], p.subject.ns);
        const role = str(c["role"]);
        if (!name) continue;
        addTo(
          creators,
          Object.fromEntries(
            Object.entries(name).map(([k, v]) => [k, v.map((s) => (role ? `${s} (${role})` : s))]),
          ),
        );
      }
    if (Object.keys(creators).length > 0) md.push({ label: field("Creator"), value: creators });
    const date = str(e.body["date"]);
    if (date) md.push({ label: field("Date"), value: plain(date) });
    // V1.3: the date as its source wrote it, in that source's languages.
    const recorded = date ? langMap(e.body["date_as_recorded"]) : undefined;
    if (recorded) md.push({ label: field("Date as recorded"), value: toIiif(recorded) });
    const ids = e.body["identifiers"];
    if (Array.isArray(ids)) {
      const values = ids
        .filter(isRec)
        .map((i) =>
          str(i["scheme"]) && str(i["value"]) ? `${String(i["scheme"])}: ${String(i["value"])}` : undefined,
        )
        .filter((s): s is string => s !== undefined);
      if (values.length > 0) md.push({ label: field("Identifier"), value: { none: values } });
    }
    // V1.2: the institution's classification, materials and techniques, as their vocabulary URIs.
    for (const [key, name] of [
      ["classified_as", "Classification"],
      ["materials", "Material"],
      ["techniques", "Technique"],
    ] as const) {
      const list = e.body[key];
      const uris = Array.isArray(list) ? list.filter((t): t is string => typeof t === "string") : [];
      if (uris.length > 0) md.push({ label: field(name), value: { none: uris } });
    }
    const documented: LanguageMap = {};
    for (const t of documents.get(e.key) ?? []) addTo(documented, keyLabel(t));
    if (Object.keys(documented).length > 0) md.push({ label: field("Documents"), value: documented });
    for (const r of inLocalIdOrder(statements))
      md.push({ label: field("Rights statement"), value: field(statementText(r)) });
    md.push({ label: field("Record"), value: plain(`${p.subject.local_id}, version ${e.rec.version}`) });
    md.push({ label: field("Registry"), value: plain(options.registry) });
    return md.map(({ label, value }) => ({ label, value: textValues(value) }));
  };

  const describe = <T extends "Manifest" | "Collection">(
    e: Entry,
    id: string,
    type: T,
    rights?: string,
  ): Omit<IiifDescriptive, "metadata"> & { type: T } => {
    const label = langMap(e.body["label"]);
    const summary = langMap(e.body["description"]);
    return {
      "@context": IIIF_PRESENTATION_3_CONTEXT,
      id,
      type,
      label: label ? toIiif(label) : plain(e.rec.payload.subject.local_id),
      ...(summary ? { summary: textValues(toIiif(summary)) } : {}),
      ...(requiredStatement ? { requiredStatement } : {}),
      ...(rights ? { rights } : {}),
      ...(provider ? { provider } : {}),
    };
  };

  // Manifests.
  const manifestByKey = new Map<string, IiifFile<IiifManifest>>();
  for (const e of all) {
    const p = e.rec.payload;
    if (p.record_type !== "PRV_ENTITY") continue;
    const localId = p.subject.local_id;
    const media = mediaOf(e.body);
    if (media.length === 0) continue;
    const subjectId = e.rec.subjectId.toLowerCase();
    const path = `manifest/${subjectId}.json`;
    const manifestId = base + path;
    const canvases: IiifCanvas[] = [];
    const documentation: IiifLink[] = [];
    for (const m of media) {
      const url = gateway + m.content.cid;
      if (m.role === DOCUMENTATION_ROLE) {
        documentation.push({
          id: url,
          type: linkType(m.content.mediaType),
          format: m.content.mediaType,
          label: field("Documentation"),
        });
        continue;
      }
      if (!PAINTED_ROLES.has(m.role)) {
        skipped.push({
          localId,
          cid: m.content.cid,
          reason: `media role "${m.role}" is not one this mapping paints`,
        });
        continue;
      }
      if (!m.content.mediaType.startsWith("image/")) {
        skipped.push({ localId, cid: m.content.cid, reason: `${m.content.mediaType} is not an image` });
        continue;
      }
      const size = options.imageSizes.get(m.content.cid);
      if (!size) {
        skipped.push({ localId, cid: m.content.cid, reason: "no width and height given for this image" });
        continue;
      }
      // IIIF dimensions are positive integers; a safe integer also survives a JSON round trip.
      const { width, height } = size;
      if (!Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1) {
        skipped.push({
          localId,
          cid: m.content.cid,
          reason: `width and height must be positive safe integers, got ${width} x ${height}`,
        });
        continue;
      }
      const n = canvases.length + 1;
      const canvasId = `${base}manifest/${subjectId}/canvas/${n}`;
      const body: IiifImage = { id: url, type: "Image", format: m.content.mediaType, width, height };
      canvases.push({
        id: canvasId,
        type: "Canvas",
        label: field(`Image ${n} (${m.role})`),
        width,
        height,
        items: [
          {
            id: `${canvasId}/page`,
            type: "AnnotationPage",
            items: [
              {
                id: `${canvasId}/page/painting`,
                type: "Annotation",
                motivation: "painting",
                body,
                target: canvasId,
              },
            ],
          },
        ],
      });
    }
    if (canvases.length === 0) {
      skipped.push({ localId, reason: "no image to paint, so no Manifest (a Manifest needs a Canvas)" });
      continue;
    }
    const first = canvases[0]?.items[0]?.items[0]?.body;
    const seeAlso = [...recordLink(e), ...documentation];
    const statements = manifestStatements(e);
    const manifest: IiifManifest = {
      ...describe(e, manifestId, "Manifest", rightsOf(statements)),
      metadata: commonMetadata(e, statements),
      ...(first ? { thumbnail: [first] } : {}),
      ...(seeAlso.length > 0 ? { seeAlso } : {}),
      partOf: [{ id: indexId, type: "Collection" }],
      items: canvases,
    };
    manifestByKey.set(e.key, { path, localId, subjectId, json: manifest });
  }

  // Collections: any entity with members, nested where a member has members of its own.
  const containers = new Map<string, string[]>();
  for (const e of all) {
    if (e.rec.payload.record_type !== "PRV_ENTITY") continue;
    const members: string[] = [];
    const seen = new Set<string>();
    const addMember = (k: string | undefined): void => {
      if (k === undefined || seen.has(k)) return;
      seen.add(k);
      members.push(k);
    };
    const listed = e.body["members"];
    if (Array.isArray(listed)) for (const m of listed) addMember(keyOfRef(m, e.rec.payload.subject.ns));
    for (const k of inDisplayOrder(e.key, memberOf.get(e.key) ?? [])) addMember(k);
    if (members.length > 0) containers.set(e.key, members);
  }
  const ref = (f: IiifFile<IiifManifest> | IiifFile<IiifCollection>): IiifReference => ({
    id: f.json.id,
    type: f.json.type,
    label: f.json.label,
  });
  const localIdOf = (key: string): string => entries.get(key)?.rec.payload.subject.local_id ?? "";

  // The walk keeps its own stack, so a deep or looping catalog cannot exhaust the call stack. Each
  // Collection is built once, after the Collections nested in it. A container met again while it is
  // still being built (a membership loop) is listed by its Manifests at that point.
  interface Frame {
    key: string;
    members: string[];
    next: number;
    items: IiifReference[];
    ids: Set<string>;
    thumbnail?: IiifImage[] | undefined;
    depth: number; // how deep the Collections nested in this one go, itself counted
    tooDeep: boolean;
    pending?: string | undefined; // a member whose Collection is being built
  }
  const collectionByKey = new Map<string, IiifFile<IiifCollection> | null>();
  const depthOf = new Map<string, number>();
  const tooDeep = new Set<string>();
  const building = new Set<string>();
  let steps = 0;
  let spent = false;
  const step = (): boolean => {
    if (steps >= maxSteps) spent = true;
    else steps++;
    return !spent;
  };
  const budgetReason = `the Collection walk reached its limit of ${maxSteps} lookups before this Collection was complete`;
  const add = (f: Frame, file: IiifFile<IiifManifest> | IiifFile<IiifCollection>): void => {
    if (f.ids.has(file.json.id)) return;
    if (f.items.length === 0) f.thumbnail = file.json.thumbnail;
    f.ids.add(file.json.id);
    f.items.push(ref(file));
  };
  // The member's Collection when it has one, else the Manifests of records that document it. A
  // Collection that nests one left out for depth is too deep itself.
  const listMember = (f: Frame, m: string, nested: IiifFile<IiifCollection> | null): void => {
    if (nested) {
      add(f, nested);
      f.depth = Math.max(f.depth, 1 + (depthOf.get(m) ?? 1));
      return;
    }
    if (tooDeep.has(m)) f.tooDeep = true;
    for (const d of documentedBy.get(m) ?? []) {
      if (!step()) return;
      const doc = manifestByKey.get(d);
      if (doc) add(f, doc);
    }
  };
  const frame = (key: string): Frame => {
    building.add(key);
    return {
      key,
      members: containers.get(key) ?? [],
      next: 0,
      items: [],
      ids: new Set(),
      depth: 1,
      tooDeep: false,
    };
  };
  const finish = (f: Frame): void => {
    building.delete(f.key);
    const e = entries.get(f.key);
    if (!e) {
      collectionByKey.set(f.key, null); // unreachable: every container key comes from an entry
      return;
    }
    const localId = e.rec.payload.subject.local_id;
    if (f.tooDeep || f.depth > maxDepth) {
      tooDeep.add(f.key);
      skipped.push({ localId, reason: `its Collections would nest more than ${maxDepth} deep` });
      collectionByKey.set(f.key, null);
      return;
    }
    if (f.items.length === 0) {
      skipped.push({
        localId,
        reason: "no member, and no record documenting it or a member, has a Manifest",
      });
      collectionByKey.set(f.key, null);
      return;
    }
    const subjectId = e.rec.subjectId.toLowerCase();
    const path = `collection/${subjectId}.json`;
    const seeAlso = recordLink(e);
    depthOf.set(f.key, f.depth);
    collectionByKey.set(f.key, {
      path,
      localId,
      subjectId,
      json: {
        // A Collection paints nothing, so no statement sets its `rights`, and it lists only the
        // statements about its own entity.
        ...describe(e, base + path, "Collection"),
        metadata: commonMetadata(e, rightsFor.get(e.key) ?? []),
        ...(f.thumbnail ? { thumbnail: f.thumbnail } : {}),
        ...(seeAlso.length > 0 ? { seeAlso } : {}),
        partOf: [{ id: indexId, type: "Collection" }],
        items: f.items,
      },
    });
  };
  for (const root of containers.keys()) {
    if (collectionByKey.has(root)) continue;
    if (spent) {
      skipped.push({ localId: localIdOf(root), reason: budgetReason });
      collectionByKey.set(root, null);
      continue;
    }
    const stack: Frame[] = [frame(root)];
    while (stack.length > 0 && !spent) {
      const f = stack[stack.length - 1]!;
      if (f.pending !== undefined) {
        const m = f.pending;
        f.pending = undefined;
        listMember(f, m, collectionByKey.get(m) ?? null);
        continue;
      }
      if (f.next < f.members.length) {
        const m = f.members[f.next++]!;
        if (!step()) break;
        const own = manifestByKey.get(m);
        if (own) add(f, own);
        if (containers.has(m) && !collectionByKey.has(m) && !building.has(m)) {
          f.pending = m;
          stack.push(frame(m));
        } else listMember(f, m, collectionByKey.get(m) ?? null);
        continue;
      }
      // After the members, the Manifests of records that document the container itself.
      let complete = true;
      for (const d of documentedBy.get(f.key) ?? []) {
        if (!step()) {
          complete = false;
          break;
        }
        const doc = manifestByKey.get(d);
        if (doc) add(f, doc);
      }
      if (!complete) break;
      stack.pop();
      finish(f);
    }
    // Out of steps: every Collection still open is incomplete, so none of them is written.
    for (const f of stack.reverse()) {
      building.delete(f.key);
      skipped.push({ localId: localIdOf(f.key), reason: budgetReason });
      collectionByKey.set(f.key, null);
    }
  }

  const byLocalId = <T extends { localId: string }>(a: T, b: T): number =>
    a.localId < b.localId ? -1 : a.localId > b.localId ? 1 : 0;
  const manifests = [...manifestByKey.values()].sort(byLocalId);
  const collections = [...collectionByKey.values()]
    .filter((c): c is IiifFile<IiifCollection> => c !== null)
    .sort(byLocalId);
  const index: IiifCollection = {
    "@context": IIIF_PRESENTATION_3_CONTEXT,
    id: indexId,
    type: "Collection",
    label: institution ? toIiif(institution) : field("Collections and manifests"),
    metadata: [{ label: field("Registry"), value: textValues(plain(options.registry)) }],
    ...(requiredStatement ? { requiredStatement } : {}),
    ...(provider ? { provider } : {}),
    items: [...collections.map(ref), ...manifests.map(ref)],
  };
  return { manifests, collections, index: { path: indexPath, json: index }, skipped };
}
