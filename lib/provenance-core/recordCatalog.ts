// Copied from 6529-Collections/6529-provenance-app src/recordCatalog.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The record model the LIDO and PREMIS exports read: profile V1.1 to V1.3 payloads, each with the chain facts
// of the version it came from, and an index that resolves the references between them. The package
// never imports the profile, so the payload types here hold only the fields the exports use.
import type { Address, Hex } from "viem";
import { lookupText } from "./lang";
import { payloadShapeProblem } from "./payloadShape";
import { subjectDerives } from "./subjectId";
import { pinMatchesDigest } from "./pin";
import { daysIn, edtfDay } from "./edtfDays";
import { subYearGrouping } from "./edtfGroups";
import { entityTokens } from "./tokenKeys";

/** A language map: an IETF language tag to text. */
export type LangMap = Readonly<Record<string, string>>;

/** A reference to a record of the same institution, by its record type and local ID. */
export interface LocalRef {
  ns?: string;
  record_type: string;
  local_id: string;
}

/** A reference to a subject of a registry, optionally pinned to a version by digest. */
export interface ChainRef {
  registry: string;
  subject: Hex;
  version?: number;
  digest?: string;
}

/** A profile reference: a URI, a local reference, or a registry subject. */
export type ProfileRef = string | LocalRef | ChainRef;

/** An agent with a role, as `created_by`, `decided_by` and `holders` list them. */
export interface AgentRole {
  agent: ProfileRef;
  role: string;
  /** V1.2: vocabulary terms for the role, such as a Getty AAT URI. */
  role_classified_as?: string[];
}

/** A file a record names by content: `body.media[].content` in `PRV_ENTITY`. */
export interface ContentRef {
  cid: string;
  sha256: string;
  bytes: number;
  media_type: string;
  canonicalization: string;
}

/** The fields of a profile V1.1 to V1.3 payload the exports read. Other fields are carried and ignored. */
export interface ProfileRecord {
  profile: string;
  record_type: string;
  kind: string;
  subject: { ns: string; local_id: string };
  about?: readonly { role: string; ref: ProfileRef }[];
  effective_at: string;
  status?: string;
  visibility?: string;
  lang?: string;
  /** Who states the record and how: `disputed` records a claim the institution disputes. */
  assertion?: { mode?: string; asserted_by?: readonly AgentRole[] };
  /** The family's fields. A sealed stub has none: its body is held off-chain. */
  body?: Readonly<Record<string, unknown>>;
}

/**
 * One version of a record: its payload, which the caller has already checked against the registry's
 * digest, and the chain facts read with it. Only `subjectId`, `version` and `payload` are required;
 * an export leaves out what a missing fact would fill.
 */
export interface CatalogRecord {
  /** The registry's subject ID. */
  subjectId: Hex;
  /** The version number, from 1. */
  version: number;
  /** The payload, parsed from bytes that match the version's digest. */
  payload: ProfileRecord;
  /** The version's content hash: algorithm 1 is Keccak-256, 2 is SHA-256. */
  contentHash?: { algorithm: number; digest: Hex };
  /** The version's CID, as base32 CIDv1 text. */
  cid?: string;
  /** The payload's size in bytes. */
  size?: number;
  /** The account that published the version. */
  publisher?: Address;
  /** The version's `publishedAt`: the block time, in seconds. */
  publishedAt?: number;
  /** The transaction that published the version, from its `RecordPublished` event. */
  transactionHash?: Hex;
  /** Whether the version is deleted. */
  deleted?: boolean;
  /** The deletion's time, in seconds, when the caller read it. */
  deletedAt?: number;
  /** The transaction that deleted the version, when the caller read it. */
  deletionTransactionHash?: Hex;
}

/** The hash algorithm names the registry defines, by number. */
export const HASH_ALGORITHM_NAMES: Readonly<Record<number, string>> = { 1: "Keccak-256", 2: "SHA-256" };

const SEP = "\u0000";

/** A record's body, or an empty one for a sealed stub, which publishes none. */
export function bodyOf(record: CatalogRecord): Readonly<Record<string, unknown>> {
  const b = record.payload.body;
  return b !== null && typeof b === "object" && !Array.isArray(b) ? b : {};
}

const shapes = new WeakMap<CatalogRecord, string | null>();
/** Why a record's payload lacks the types the exports read (`payloadShapeProblem`); cached per record. */
function shapeProblem(record: CatalogRecord): string | undefined {
  let problem = shapes.get(record);
  if (problem === undefined) {
    problem = payloadShapeProblem(record.payload) ?? null;
    shapes.set(record, problem);
  }
  return problem ?? undefined;
}

const derivation = new WeakMap<CatalogRecord, boolean>();
/** Whether a record's payload derives to the subject ID it was published under; cached per record. */
function subjectMatches(record: CatalogRecord): boolean {
  let ok = derivation.get(record);
  if (ok === undefined) {
    const p = record.payload;
    ok = subjectDerives(p.subject, p.record_type, record.subjectId);
    derivation.set(record, ok);
  }
  return ok;
}

/**
 * Why a version's statement cannot feed a descriptive or rights mapping, or `undefined` when it can:
 * its payload lacks the profile's types (`payloadShapeProblem`), it is deleted, sealed (no public
 * body), withdrawn or superseded, or a claim the institution disputes. Such a version keeps its
 * identity and fixity in a preservation export, unless its payload lacks the profile's types.
 */
export function unusableReason(record: CatalogRecord): string | undefined {
  const shape = shapeProblem(record);
  if (shape !== undefined) return shape;
  const p = record.payload;
  if (!subjectMatches(record))
    return "the payload's subject does not derive to the version's subject ID, so the payload does not conform";
  if (record.deleted) return "the version is deleted";
  const b = p.body;
  if (p.visibility !== undefined && p.visibility !== "public")
    return `visibility ${p.visibility}: no public body`;
  if (b === null || typeof b !== "object" || Array.isArray(b)) return "the payload has no body";
  if (p.status !== undefined && p.status !== "active")
    return `status ${p.status}: the institution no longer states it as current`;
  if (p.assertion?.mode === "disputed") return "assertion mode disputed: the institution disputes the claim";
  return undefined;
}

/** A version left out of an export's mappings, and why. */
export interface CatalogOmission {
  subjectId: Hex;
  version: number;
  reason: string;
}
// A subject's preimage lowercases the record type's ASCII letters, so a reference that writes
// `PRV_Entity` names the subject of `PRV_ENTITY`; the key folds the case the same way. The key is a
// JSON array, so no part can run into the next, whatever a reference holds.
const localKey = (ns: string, recordType: string, localId: string): string =>
  JSON.stringify([ns, recordType.replace(/[a-z]+/g, (run) => run.toUpperCase()), localId]);

/** True for a local reference. */
export function isLocalRef(ref: ProfileRef): ref is LocalRef {
  return typeof ref === "object" && ref !== null && "local_id" in ref && "record_type" in ref;
}

/** True for a registry subject reference. */
export function isChainRef(ref: ProfileRef): ref is ChainRef {
  return typeof ref === "object" && ref !== null && "registry" in ref && "subject" in ref;
}

/**
 * The records of one registry, indexed for the references between them. An unpinned reference
 * resolves to its subject's newest version that is not deleted, and only when that version can be
 * mapped (`unusableReason`). A pinned reference, `{registry, subject, version, digest}`, resolves only
 * to that exact version, and only when the catalog holds it with that digest.
 *
 * A version whose payload lacks the types the exports read (`payloadShapeProblem`) is in no
 * mapping and not in `records`, and `omitted()` lists it with the reason. It still counts as its
 * subject's newest version, so an older version never stands in for it.
 */
export class RecordCatalog {
  readonly registry: string;
  /** The versions given whose payloads have the profile's types, in the order given. */
  readonly records: readonly CatalogRecord[];
  /** The versions whose payloads lack the profile's types, and why. */
  readonly #malformed: CatalogOmission[] = [];
  readonly #bySubject = new Map<string, CatalogRecord>();
  readonly #byLocal = new Map<string, CatalogRecord>();
  /** Every subject given, deleted or not, by its local key; to the newest version given. */
  readonly #anyByLocal = new Map<string, CatalogRecord>();
  readonly #anyBySubject = new Map<string, CatalogRecord>();
  /** Every version given, by subject and version number. */
  readonly #byVersion = new Map<string, CatalogRecord>();
  /** Pinned references that named a version the catalog does not hold with that digest, and why. */
  readonly #unresolvedPins = new Map<string, string>();

  /**
   * @param records Versions of the registry's records, in any order.
   * @param registry The registry as a CAIP-10 account ID, such as `eip155:11155111:0x10e1…`.
   */
  constructor(records: readonly CatalogRecord[], registry: string) {
    this.registry = registry.toLowerCase();
    this.records = records.filter((r) => {
      const reason = shapeProblem(r);
      if (reason !== undefined) this.#malformed.push({ subjectId: r.subjectId, version: r.version, reason });
      return reason === undefined;
    });
    for (const r of records) this.#byVersion.set(`${r.subjectId.toLowerCase()}${SEP}${r.version}`, r);
    for (const r of records) {
      const key = r.subjectId.toLowerCase();
      const any = this.#anyBySubject.get(key);
      if (any === undefined || r.version > any.version) this.#anyBySubject.set(key, r);
    }
    // A payload published under another subject never answers for the subject it claims.
    for (const r of this.#anyBySubject.values()) {
      if (shapeProblem(r) !== undefined || !subjectMatches(r)) continue;
      const p = r.payload;
      this.#anyByLocal.set(localKey(p.subject.ns, p.record_type, p.subject.local_id), r);
    }
    for (const r of records) {
      if (r.deleted) continue;
      const key = r.subjectId.toLowerCase();
      const seen = this.#bySubject.get(key);
      if (seen === undefined || r.version > seen.version) this.#bySubject.set(key, r);
    }
    for (const r of this.#bySubject.values()) {
      if (shapeProblem(r) !== undefined || !subjectMatches(r)) continue;
      const p = r.payload;
      this.#byLocal.set(localKey(p.subject.ns, p.record_type, p.subject.local_id), r);
    }
  }

  /**
   * The newest live version of every subject that can be mapped, in the order the records were
   * given. `omitted()` lists the newest live versions left out, and why.
   */
  current(): CatalogRecord[] {
    const live = new Set([...this.#bySubject.values()].filter((r) => unusableReason(r) === undefined));
    return this.records.filter((r) => live.has(r));
  }

  /**
   * The version of each subject that `current()` leaves out, with the reason: the newest live
   * version, or the newest version given when every version is deleted. Then every other version
   * whose payload lacks the profile's types.
   */
  omitted(): CatalogOmission[] {
    const out: CatalogOmission[] = [];
    const listed = new Set<string>();
    for (const [key, any] of this.#anyBySubject) {
      const r = this.#bySubject.get(key) ?? any;
      const reason = unusableReason(r);
      if (reason === undefined) continue;
      out.push({ subjectId: r.subjectId, version: r.version, reason });
      listed.add(`${key}${SEP}${r.version}`);
    }
    for (const m of this.#malformed)
      if (!listed.has(`${m.subjectId.toLowerCase()}${SEP}${m.version}`)) out.push(m);
    return out;
  }

  /** Pinned references that resolved to nothing, each as `subject/version` with the reason. */
  unresolvedPins(): { pin: string; reason: string }[] {
    return [...this.#unresolvedPins].map(([pin, reason]) => ({ pin, reason }));
  }

  /**
   * The exact version a pinned reference names, when the catalog holds it with the pinned digest.
   * `undefined` for an unpinned reference; `null` for a pin that does not resolve, which is recorded.
   */
  #pinned(ref: ProfileRef): CatalogRecord | null | undefined {
    if (!RecordCatalog.isPinned(ref) || !isChainRef(ref)) return undefined;
    const pin = `${ref.subject.toLowerCase()}/${String(ref.version)}`;
    const fail = (reason: string): null => {
      this.#unresolvedPins.set(pin, reason);
      return null;
    };
    if (ref.registry.toLowerCase() !== this.registry) return fail("the pin names another registry");
    if (ref.version === undefined || ref.digest === undefined)
      return fail("a pin needs both version and digest");
    const hit = this.#byVersion.get(`${ref.subject.toLowerCase()}${SEP}${ref.version}`);
    if (hit === undefined) return fail("the export does not hold that version");
    if (hit.contentHash === undefined)
      return fail("the version's digest is not known, so the pin cannot be checked");
    if (!pinMatchesDigest(ref.digest, hit.contentHash.digest, hit.contentHash.algorithm))
      return fail("the version's digest or hash algorithm differs from the pin's");
    return hit;
  }

  /**
   * The record a reference names, or `undefined` for a URI, a record not in the catalog, a version
   * that cannot be mapped (`unusableReason`), or a pin that does not resolve.
   */
  resolve(ref: ProfileRef, from: CatalogRecord): CatalogRecord | undefined {
    const pinned = this.#pinned(ref);
    if (pinned === null) return undefined;
    if (pinned !== undefined) return unusableReason(pinned) === undefined ? pinned : undefined;
    let hit: CatalogRecord | undefined;
    if (isLocalRef(ref))
      hit = this.#byLocal.get(localKey(ref.ns ?? from.payload.subject.ns, ref.record_type, ref.local_id));
    else if (isChainRef(ref) && ref.registry.toLowerCase() === this.registry)
      hit = this.#bySubject.get(ref.subject.toLowerCase());
    return hit !== undefined && unusableReason(hit) === undefined ? hit : undefined;
  }

  /**
   * The version a reference names, whether or not it is deleted, sealed or withdrawn: for a pin,
   * that exact version when its digest matches; otherwise the newest version given of the subject.
   * A rights record still covers a subject whose versions are all deleted, and a preservation record
   * still describes those versions.
   */
  resolveAny(ref: ProfileRef, from: CatalogRecord): CatalogRecord | undefined {
    const pinned = this.#pinned(ref);
    if (pinned === null) return undefined;
    let hit: CatalogRecord | undefined = pinned;
    if (hit === undefined && isLocalRef(ref))
      hit = this.#anyByLocal.get(localKey(ref.ns ?? from.payload.subject.ns, ref.record_type, ref.local_id));
    else if (hit === undefined && isChainRef(ref) && ref.registry.toLowerCase() === this.registry)
      hit = this.#anyBySubject.get(ref.subject.toLowerCase());
    // A version whose payload lacks the profile's types, or whose subject breaks the profile's
    // rules, answers for nothing, by either form of reference.
    return hit !== undefined && shapeProblem(hit) === undefined && subjectMatches(hit) ? hit : undefined;
  }

  /** True when the reference pins a version: a record reference with `version` or `digest`. */
  static isPinned(ref: ProfileRef): boolean {
    return isChainRef(ref) && (ref.version !== undefined || ref.digest !== undefined);
  }

  /**
   * A key that names the same subject whatever the reference's form or property order: the subject
   * ID when the catalog holds the subject, with the version for a pin; otherwise the reference's own
   * fields.
   */
  refKey(ref: ProfileRef, from: CatalogRecord): string {
    const hit = this.resolveAny(ref, from);
    if (hit !== undefined && RecordCatalog.isPinned(ref))
      return `subject${SEP}${hit.subjectId.toLowerCase()}${SEP}${hit.version}`;
    if (hit !== undefined) return `subject${SEP}${hit.subjectId.toLowerCase()}`;
    if (typeof ref === "string") return `uri${SEP}${ref}`;
    if (isLocalRef(ref))
      return `local${SEP}${localKey(ref.ns ?? from.payload.subject.ns, ref.record_type, ref.local_id)}`;
    return `chain${SEP}${ref.registry.toLowerCase()}${SEP}${ref.subject.toLowerCase()}`;
  }

  /** The current records of a record type, and of the given kinds when listed. */
  ofType(recordType: string, kinds?: readonly string[]): CatalogRecord[] {
    return this.current().filter(
      (r) => r.payload.record_type === recordType && (kinds === undefined || kinds.includes(r.payload.kind)),
    );
  }

  /** The records a record's `about` list names in a role, or in any role. */
  about(record: CatalogRecord, role?: string): CatalogRecord[] {
    const out: CatalogRecord[] = [];
    for (const a of record.payload.about ?? []) {
      if (role !== undefined && a.role !== role) continue;
      const hit = this.resolve(a.ref, record);
      if (hit !== undefined) out.push(hit);
    }
    return out;
  }

  /**
   * The current `PRV_RELATION` records of a kind whose `body.source` or `body.target` resolves to
   * the given record.
   */
  relations(kind: string, end: "source" | "target", record: CatalogRecord): CatalogRecord[] {
    return this.ofType("PRV_RELATION", [kind]).filter((rel) => {
      const ref = bodyOf(rel)[end] as ProfileRef | undefined;
      return ref !== undefined && this.resolve(ref, rel) === record;
    });
  }

  /**
   * The entity itself and the other current entities that name the same thing: they share a token
   * or an accession number in `body.identifiers`. A token is one the token index lists the entity
   * under (`entityTokens`): a `caip19` identifier that names a token, keyed as the index keys it, or
   * a `counterparty` identifier. A work and the object an accession lists are often two subjects for
   * one token.
   */
  sameThing(entity: CatalogRecord): CatalogRecord[] {
    const keysOf = (r: CatalogRecord): string[] => [
      ...entityTokens(r.payload).map((t) => `token${SEP}${t}`),
      ...identifiers(r)
        .filter((i) => i.scheme === "accession_number")
        .map((i) => `accession_number${SEP}${i.value}`),
    ];
    const keys = new Set(keysOf(entity));
    if (keys.size === 0) return [entity];
    return this.ofType("PRV_ENTITY").filter((r) => r === entity || keysOf(r).some((k) => keys.has(k)));
  }
}

/** A record's `body.identifiers`, or an empty list. */
export function identifiers(record: CatalogRecord): { scheme: string; value: string }[] {
  const list = bodyOf(record)["identifiers"];
  return Array.isArray(list) ? (list as { scheme: string; value: string }[]) : [];
}

/**
 * The text of a language map for a language tag, by RFC 4647 lookup: `pt-BR` falls back to `pt`,
 * then to the first language in tag order ([lang.ts](./lang.ts)).
 */
export function pickText(map: unknown, lang: string): string | undefined {
  return lookupText(map, lang);
}

/** A language map's entries, in tag order. */
export function langEntries(map: unknown): [string, string][] {
  if (map === null || typeof map !== "object") return [];
  return Object.entries(map as Record<string, string>)
    .filter(([, v]) => typeof v === "string" && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The label of a record in a language, else its local ID. */
export function labelOf(record: CatalogRecord, lang: string): string {
  return pickText(bodyOf(record)["label"], lang) ?? record.payload.subject.local_id;
}

const VOCAB_URI: Readonly<Record<string, (v: string) => string | undefined>> = {
  ulan: (v) => (/^\d+$/.test(v) ? `http://vocab.getty.edu/ulan/${v}` : undefined),
  aat: (v) => (/^\d+$/.test(v) ? `http://vocab.getty.edu/aat/${v}` : undefined),
  tgn: (v) => (/^\d+$/.test(v) ? `http://vocab.getty.edu/tgn/${v}` : undefined),
  wikidata: (v) => (/^Q\d+$/.test(v) ? `http://www.wikidata.org/entity/${v}` : undefined),
  viaf: (v) => (/^\d+$/.test(v) ? `http://viaf.org/viaf/${v}` : undefined),
  doi: (v) => (/^10\.\S+$/.test(v) ? `https://doi.org/${v}` : undefined),
};

/**
 * The URI an identifier names: a value that is already an `http` or `https` URI, or a Getty ULAN,
 * AAT or TGN number, a Wikidata Q-number, a VIAF number or a DOI under its scheme. Otherwise
 * `undefined`.
 */
export function identifierUri(scheme: string, value: string): string | undefined {
  if (/^https?:\/\/\S+$/.test(value)) return value;
  // An own property only: a scheme such as `constructor` or `toString` names no vocabulary.
  return Object.prototype.hasOwnProperty.call(VOCAB_URI, scheme) ? VOCAB_URI[scheme]!(value) : undefined;
}

/** A link to a CID: the gateway prefix followed by the CID, or `ipfs://` and the CID. */
export function ipfsLink(cid: string, gateway?: string): string {
  return gateway === undefined ? `ipfs://${cid}` : `${gateway.replace(/\/?$/, "/")}${cid}`;
}

/** An ISO 8601 UTC time, to the second, for a time in seconds. */
export function isoTime(seconds: number): string {
  return new Date(seconds * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
}

function edtfBound(text: string, side: "low" | "high"): string | undefined {
  const m = /^(-?)([0-9X]{4})(?:-([0-9X]{2})(?:-([0-9X]{2})(?:T[0-9:]+Z)?)?)?$/.exec(
    text.replace(/[?~%]/g, ""),
  );
  if (m === null) return undefined;
  const fill = (digits: string, low: string, high: string): string =>
    digits.includes("X") ? (side === "low" ? digits.replace(/X/g, low) : digits.replace(/X/g, high)) : digits;
  // Before year 0 the larger number is the earlier year, so `-199X` runs from -1999 to -1990.
  const year = signedYear(edtfDay(m[1]!, m[2]!, undefined, undefined, side)!.year);
  if (m[3] === undefined) return year;
  // A season, 21 to 24 in the month's place (profile V1.2), fixes no months, since they depend on
  // the hemisphere: its range is its year, and winter's runs on to the next February.
  if (/^2[1-4]$/.test(m[3])) {
    if (m[4] !== undefined) return undefined;
    if (side === "low" || m[3] !== "24") return year;
    return `${signedYear(Number(year) + 1)}-02`;
  }
  // Each unspecified digit stands for any digit, and only a real date counts: `199X-02-29` runs from
  // 29 February 1992 to 29 February 1996.
  const exact = edtfDay(m[1]!, m[2]!, m[3], m[4], side);
  if (exact !== undefined) {
    const parts = [signedYear(exact.year)];
    for (const n of [exact.month, exact.day]) if (n !== undefined) parts.push(String(n).padStart(2, "0"));
    return parts.join("-");
  }
  // No real date matches, such as `2026-02-30`, or before V1.3 a code from 25 to 41: the month and
  // day are clamped to the calendar's limits, as before.
  const month = String(
    Math.min(12, Math.max(1, Number(m[3] === "XX" ? (side === "low" ? "01" : "12") : fill(m[3], "0", "9")))),
  ).padStart(2, "0");
  if (m[4] === undefined) return `${year}-${month}`;
  const last = daysIn(Number(year), Number(month));
  const day = String(
    Math.min(
      last,
      Math.max(1, Number(m[4] === "XX" ? (side === "low" ? "01" : String(last)) : fill(m[4], "0", "9"))),
    ),
  ).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const signedYear = (y: number): string => `${y < 0 ? "-" : ""}${String(Math.abs(y)).padStart(4, "0")}`;

/**
 * The earliest and latest dates an EDTF date or interval allows, as ISO 8601 dates at the precision
 * the EDTF gives. Unspecified digits (`X`) widen the range to the earliest and latest real dates
 * they allow, so `199X-02-29` gives 1992-02-29 to 1996-02-29; a date no real day matches, such as
 * `2026-02-30`, is clamped to the calendar. Qualifiers (`?`, `~`, `%`) are dropped,
 * and an open end (`..`) is left `undefined`. With `groupings`, the default, a V1.3 sub-year
 * grouping from 25 to 41, a whole value such as `2021-33`, gives its first and last month
 * (src/edtfGroups.ts). An export reading a record of an earlier version passes false, so the record
 * reads as it did before V1.3.
 */
export function edtfRange(edtf: string, groupings = true): { earliest?: string; latest?: string } {
  const group = groupings ? subYearGrouping(edtf) : undefined;
  if (group !== undefined) {
    const { year, months } = group;
    const month = (m: number): string => String(m).padStart(2, "0");
    return {
      earliest: `${signedYear(year)}-${month(months.first)}`,
      latest: `${signedYear(months.nextYear ? year + 1 : year)}-${month(months.last)}`,
    };
  }
  const [a, b] = edtf.includes("/") ? (edtf.split("/", 2) as [string, string]) : [edtf, edtf];
  const earliest = a === ".." || a === "" ? undefined : edtfBound(a, "low");
  const latest = b === ".." || b === "" ? undefined : edtfBound(b, "high");
  return { ...(earliest === undefined ? {} : { earliest }), ...(latest === undefined ? {} : { latest }) };
}

/**
 * Whether an edge holds at `at`, by its `when`: the EDTF time the edge held in the world. A relation
 * with no `when`, or with a single date, says nothing of an end, so it holds. An interval holds
 * unless it closed before `at`'s date or opens after it, each end compared at its own precision.
 * An open end (`..`) bounds nothing on its side. A qualifier (`?`, `~`, `%`) is dropped and the end
 * still counts: `2005/2020?` closed in 2020. An end that is not a year, month or day even then,
 * such as `2020-W05`, `Y20200` or `[2019,2020]`, is ignored and bounds nothing, so the edge can hold.
 */
export function edgeHoldsAt(when: unknown, at: Date): boolean {
  if (typeof when !== "string" || !when.includes("/")) return true;
  const { earliest, latest } = edtfRange(when);
  // Each bound is a year, a month or a day; `at` is compared at the same precision, as numbers, so
  // years before year 0 order correctly too.
  const atParts = [at.getUTCFullYear(), at.getUTCMonth() + 1, at.getUTCDate()];
  const compare = (bound: string): number | undefined => {
    const m = /^(-?\d+)(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(bound);
    if (m === null) return undefined;
    const parts = [m[1], m[2], m[3]].filter((p) => p !== undefined).map(Number);
    for (let i = 0; i < parts.length; i++)
      if (parts[i] !== atParts[i]) return parts[i]! < atParts[i]! ? -1 : 1;
    return 0;
  };
  if (latest !== undefined && compare(latest) === -1) return false;
  if (earliest !== undefined && compare(earliest) === 1) return false;
  return true;
}
