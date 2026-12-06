import type { Hex } from "viem";
import { keccakUtf8 } from "./verify";

/**
 * Reading 6529 provenance profile v1.1, v1.2 and v1.3 payloads: the core
 * fields every family shares, subject IDs, references and the checks a reader
 * makes against the registry version that holds the payload. A payload names
 * its profile version, and its registry version must name that version's
 * schema for the payload's family. V1.2 adds optional vocabulary terms
 * (`classified_as`, `materials`, `techniques`, `role_classified_as`) and exact
 * EDTF dates, which this reader shows as stored or leaves aside.
 *
 * V1.3 (toolkit v0.7.0, `profile/docs/README.md`) keeps the core fields and
 * the subject derivation. Every field it adds is optional: a decision's EDTF
 * date in `body.when`, dates as recorded beside EDTF dates, the rights kinds
 * `moral_rights` and `cultural_protocol`, accounts on other chains and more
 * signature schemes for attestations. An observation that ended before 1970
 * takes `effective_at` as the time of the institution's statement, which this
 * reader does not compare with `observed_to`. The nine `PRV_*_V1.3` schemas
 * are registered on the Museum's Sepolia registry.
 */
const SCHEMA_SUFFIX_BY_PROFILE: Readonly<Record<string, string>> = {
  "PRV_PROFILE_V1.1": "_V1.1",
  "PRV_PROFILE_V1.2": "_V1.2",
  "PRV_PROFILE_V1.3": "_V1.3",
};

/** Whether a profile version string is one this reader reads. */
function isSupportedProfileVersion(value: unknown): value is string {
  return (
    typeof value === "string" && Object.hasOwn(SCHEMA_SUFFIX_BY_PROFILE, value)
  );
}

const RFC3339_SECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/u;

/**
 * The revision reasons the V1.1, V1.2 and V1.3 schemas allow; each requires
 * `revision.reason` (the profile's core.md, Revision).
 */
const REVISION_REASONS: ReadonlySet<string> = new Set([
  "initial",
  "update",
  "correction",
  "redaction",
  "migration",
]);

/**
 * The Unix time of a profile time, or null when it names no real time. A
 * profile time is a real UTC calendar time, `YYYY-MM-DDTHH:MM:SSZ` with
 * seconds from 00 to 59 (core.md, Times), and the toolkit's checker reports
 * any other, such as `2026-02-30T10:00:00Z`, as `TIME`. `Date.parse` rolls
 * such a date or an hour 24 into the next day or month, so the value must
 * also survive the round trip.
 */
function profileUnixTime(value: string): number | null {
  if (!RFC3339_SECONDS.test(value)) return null;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString() === `${value.slice(0, -1)}.000Z`
    ? ms / 1000
    : null;
}

export interface ProfileAbout {
  readonly role: string;
  readonly ref: unknown;
}

/** The core fields of a profile payload. */
export interface ProfileCore {
  /** The payload's `profile`, such as `PRV_PROFILE_V1.2`. */
  readonly profileVersion: string;
  readonly recordType: string;
  readonly kind: string;
  readonly ns: string;
  readonly localId: string;
  readonly effectiveAt: string;
  readonly status: string;
  readonly revisionReason: string | null;
  readonly assertionMode: string | null;
  readonly lang: string;
  readonly about: readonly ProfileAbout[];
  readonly body: Readonly<Record<string, unknown>>;
}

/** Why a verified payload does not belong to the registry version holding it. */
type ProfileMismatch =
  | "profile"
  | "subject_id"
  | "record_type"
  | "schema"
  | "effective_at"
  | "revision";

export function isPlainObject(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonEmpty(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

/** The core of a profile payload, or null when it is not one. */
export function readProfileCore(payload: unknown): ProfileCore | null {
  if (
    !isPlainObject(payload) ||
    !isSupportedProfileVersion(payload["profile"])
  ) {
    return null;
  }
  const profileVersion = payload["profile"];
  const subject = payload["subject"];
  const recordType = nonEmpty(payload["record_type"]);
  const kind = nonEmpty(payload["kind"]);
  const effectiveAt = nonEmpty(payload["effective_at"]);
  const status = nonEmpty(payload["status"]);
  if (
    !isPlainObject(subject) ||
    recordType === null ||
    kind === null ||
    effectiveAt === null ||
    status === null
  ) {
    return null;
  }
  const ns = nonEmpty(subject["ns"]);
  const localId = nonEmpty(subject["local_id"]);
  if (ns === null || localId === null) return null;
  const revision = payload["revision"];
  const assertion = payload["assertion"];
  const about = Array.isArray(payload["about"])
    ? payload["about"].filter(isPlainObject).map((item) => ({
        role: typeof item["role"] === "string" ? item["role"] : "",
        ref: item["ref"],
      }))
    : [];
  return {
    profileVersion,
    recordType,
    kind,
    ns,
    localId,
    effectiveAt,
    status,
    revisionReason: isPlainObject(revision)
      ? nonEmpty(revision["reason"])
      : null,
    assertionMode: isPlainObject(assertion)
      ? nonEmpty(assertion["mode"])
      : null,
    lang: nonEmpty(payload["lang"]) ?? "en",
    about,
    body: isPlainObject(payload["body"]) ? payload["body"] : {},
  };
}

/** `keccak256(ns + ".subject." + lower(record_type) + ".v1:" + local_id)`. */
export function profileSubjectId(
  ns: string,
  recordType: string,
  localId: string
): Hex {
  return keccakUtf8(
    `${ns}.subject.${recordType.toLowerCase()}.v1:${localId}`
  ).toLowerCase() as Hex;
}

/** What the registry holds for the version a payload was read from. */
interface ProfileVersionFacts {
  readonly subjectId: Hex;
  readonly recordType: string | null;
  readonly schemaLiteral: string | null;
  readonly effectiveAt: number;
  readonly version: number;
}

/**
 * The checks of the profile's core: the subject ID derives from the payload,
 * and the record type, schema, effective time and revision agree with the
 * registry version. Null when every check passes.
 */
export function checkProfileVersion(
  core: ProfileCore | null,
  facts: ProfileVersionFacts
): ProfileMismatch | null {
  if (core === null) return "profile";
  if (
    profileSubjectId(core.ns, core.recordType, core.localId) !==
    facts.subjectId.toLowerCase()
  ) {
    return "subject_id";
  }
  if (facts.recordType !== core.recordType) return "record_type";
  const suffix = SCHEMA_SUFFIX_BY_PROFILE[core.profileVersion];
  if (
    suffix === undefined ||
    facts.schemaLiteral !== `${core.recordType}${suffix}`
  ) {
    return "schema";
  }
  if (profileUnixTime(core.effectiveAt) !== facts.effectiveAt) {
    return "effective_at";
  }
  // Every version states one of the profile's revision reasons. Version 1 is
  // `initial`, or `migration` for a subject carried into a successor registry;
  // no later version is `initial` (the profile's core.md).
  const reason = core.revisionReason;
  const reasonFits =
    reason !== null &&
    REVISION_REASONS.has(reason) &&
    (facts.version === 1
      ? reason === "initial" || reason === "migration"
      : reason !== "initial");
  if (!reasonFits) return "revision";
  return null;
}

/**
 * The subject ID a reference names inside this registry: a subject
 * reference `{record_type, local_id, ns?}`, or a record reference whose
 * registry is this one. Null for a URI or another registry's record.
 */
export function referencedSubjectId(
  ref: unknown,
  ns: string,
  registryId: string
): Hex | null {
  if (!isPlainObject(ref)) return null;
  // A reference with `registry` is a record reference (core.md, References),
  // so the registry it names decides, whatever other fields it carries.
  if (Object.hasOwn(ref, "registry")) {
    const registry = nonEmpty(ref["registry"]);
    const subject = nonEmpty(ref["subject"]);
    return registry?.toLowerCase() === registryId.toLowerCase() &&
      subject !== null &&
      /^0x[0-9a-fA-F]{64}$/u.test(subject)
      ? (subject.toLowerCase() as Hex)
      : null;
  }
  const recordType = nonEmpty(ref["record_type"]);
  const localId = nonEmpty(ref["local_id"]);
  return recordType !== null && localId !== null
    ? profileSubjectId(nonEmpty(ref["ns"]) ?? ns, recordType, localId)
    : null;
}

/** The text of a language map: the language asked for, else the first. */
export function languageText(
  value: unknown,
  lang: string = "en"
): string | null {
  if (typeof value === "string") return nonEmpty(value);
  if (!isPlainObject(value)) return null;
  const preferred = nonEmpty(value[lang]);
  if (preferred !== null) return preferred;
  for (const item of Object.values(value)) {
    const text = nonEmpty(item);
    if (text !== null) return text;
  }
  return null;
}

/** The registry as a CAIP-10 account ID, the form the declaration uses. */
export function registryCaip10(chainId: number, registry: string): string {
  return `eip155:${chainId}:${registry.toLowerCase()}`;
}
