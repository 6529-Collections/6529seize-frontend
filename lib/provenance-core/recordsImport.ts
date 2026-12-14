// Copied from 6529-Collections/6529-provenance-app src/recordsImport.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, isHex, keccak256, toHex, type Hex } from "viem";
import type { RecordInput } from "./actions";
import { literalId, MAX_EFFECTIVE_AT, recordProblem } from "./actions";
import { arweaveIdFromString, parseCidV1, unixfsFileCidV1, UNIXFS_MAX_FILE_BYTES, ZERO32 } from "./cid";
import { checkMaxLabelBytes, DEFAULT_MAX_LABEL_BYTES } from "./config/builds";
import { parseStrictJson } from "./jcs";
import { canonicalize, canonicalizationKind, hashBytes, type CanonicalizationAliases } from "./verify";

/**
 * A record as a release file lists it.
 *
 * - `subjectId` is exactly 32 bytes of hex. `subject` is the text a subject ID is the keccak256 of.
 *   Give one, or both when they agree; a row whose two forms disagree is refused, so a mistyped ID
 *   never becomes another subject.
 * - `recordType`, `schema` and `canonicalization` are literals ("PUBLIC_ENTITY") or 32 bytes of hex;
 *   a value that starts with "0x" must be the full 32 bytes.
 * - `effectiveAt` is Unix seconds, as a positive integer or a string of digits, or an RFC 3339
 *   date-time with a time zone ("2026-11-23T00:00:00Z", "2026-11-23T09:00:00+09:00"). A date-time
 *   without a zone is refused, because two importers could read it in two zones.
 * - A CID is text or hex. A CIDv0 ("Qm...") is converted to its CIDv1, which the registry takes.
 * - expectedVersion may be left out: the package then reads each subject's version count from the
 *   registry when it builds the batch.
 * - Every field has one JSON type, and nothing is converted: text fields are strings, `algorithm`
 *   and `expectedVersion` are numbers. An optional text field, or `expectedVersion`, may be `null`,
 *   which counts as left out; `subjectId` and `subject` may not.
 */
export interface RecordRow {
  subjectId?: string;
  subject?: string;
  recordType: string;
  schema?: string;
  schemaId?: string;
  algorithm: number;
  digest: string;
  canonicalization?: string;
  canonicalizationId?: string;
  effectiveAt: number | string;
  cid?: string;
  arweaveId?: string;
  label?: string;
  expectedVersion?: number | undefined;
}

export interface ParsedRecord {
  input: Omit<RecordInput, "expectedVersion"> & { expectedVersion?: number | undefined };
  row: number;
}

const HEX32 = /^0x[0-9a-fA-F]{64}$/;
// The text form of a 32-byte Arweave ID: 43 base64url characters, unpadded.
const ARWEAVE_TEXT = /^[A-Za-z0-9_-]{43}$/;
// `0x` and 41 hex digits is 43 characters, but far more likely a 32-byte hex ID cut short than an
// Arweave ID: a random one has odds of about (22/64)^41 of looking like it.
const CUT_HEX = /^0x[0-9a-fA-F]{41}$/i;

// In a `u` regular expression a surrogate pair is one code point, so this finds only a surrogate
// without its pair. UTF-8 encodes that as U+FFFD, so two texts would give the same bytes.
const LONE_SURROGATE = /\p{Cs}/u;

/** The text unchanged, or a throw when it holds a lone surrogate: `what` names it in the message. */
function wellFormed(text: string, what: string): string {
  if (LONE_SURROGATE.test(text))
    throw new Error(
      `${what} holds a lone surrogate, which UTF-8 cannot carry; two such texts could give one ID.`,
    );
  return text;
}

const shown = (v: unknown): string => JSON.stringify(v)?.slice(0, 60) ?? String(v);

/** A row's optional text field: a string, or undefined when left out or `null`. */
function textField(r: Record<string, unknown>, field: string, row: number): string | undefined {
  const v = r[field];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string") throw new Error(`Row ${row}: ${field} is text, not ${shown(v)}.`);
  return v;
}

const idOf = (v: string | undefined, what: string, row: number): Hex => {
  if (!v) throw new Error(`Row ${row}: ${what} is missing.`);
  if (HEX32.test(v)) return v as Hex;
  if (/^0x/i.test(v))
    throw new Error(`Row ${row}: ${what} "${v}" starts with 0x but is not 32 bytes of hex.`);
  if (/^[\x21-\x7e]{1,128}$/.test(v)) return literalId(v);
  throw new Error(`Row ${row}: ${what} "${v}" is neither a 32-byte hex ID nor a literal.`);
};

/**
 * The ID of a field a row may give in two forms, such as `schemaId` and `schema`. When it gives both,
 * they must name one ID, as subjectId and subject must: the ID would otherwise be published for good
 * while the text a reader checks names another.
 */
function pairedId(id: string | undefined, text: string | undefined, what: string, row: number): Hex {
  const fromId = idOf(id ?? text, what, row);
  if (id != null && text != null) {
    const fromText = idOf(text, what, row);
    if (fromText.toLowerCase() !== fromId.toLowerCase())
      throw new Error(
        `Row ${row}: ${what}Id ${fromId} is not the ID of ${what} "${text}", which is ${fromText}.`,
      );
  }
  return fromId;
}

// RFC 3339 date-time with a required zone: Z or a numeric offset.
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/;

// Date.parse rolls an impossible date over (2026-02-30 becomes 2 March), so each field is checked.
function calendarProblem(m: RegExpExecArray): boolean {
  const [year, month, day, hour, minute, second] = [1, 2, 3, 4, 5, 6].map((k) => Number(m[k]));
  const daysInMonth = new Date(Date.UTC(year!, month!, 0)).getUTCDate();
  const offsetBad = m[9] !== undefined && (Number(m[9]) > 23 || Number(m[10]) > 59);
  return (
    month! < 1 ||
    month! > 12 ||
    day! < 1 ||
    day! > daysInMonth ||
    hour! > 23 ||
    minute! > 59 ||
    second! > 59 ||
    offsetBad
  );
}

function effectiveSeconds(v: unknown, row: number): bigint {
  const bad = () =>
    new Error(
      `Row ${row}: effectiveAt ${JSON.stringify(v)} is neither Unix seconds nor an RFC 3339 date-time with a time zone.`,
    );
  let seconds: bigint;
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v)) throw bad();
    seconds = BigInt(v);
  } else if (typeof v === "string" && /^\d+$/.test(v)) {
    seconds = BigInt(v);
  } else if (typeof v === "string" && DATE_TIME.test(v)) {
    if (calendarProblem(DATE_TIME.exec(v)!))
      throw new Error(`Row ${row}: effectiveAt ${JSON.stringify(v)} is not a date and time that exists.`);
    const ms = Date.parse(v);
    if (!Number.isFinite(ms)) throw bad();
    seconds = BigInt(Math.floor(ms / 1000));
  } else {
    throw bad();
  }
  if (seconds <= 0n)
    throw new Error(
      `Row ${row}: effectiveAt ${JSON.stringify(v)} is ${seconds} Unix seconds; the registry takes Unix seconds from 1, so 0 and times before 1970 cannot be published.`,
    );
  if (seconds > MAX_EFFECTIVE_AT)
    throw new Error(
      `Row ${row}: effectiveAt ${JSON.stringify(v)} is above 2^40 - 1 Unix seconds (MAX_EFFECTIVE_AT), the latest the package publishes; a time in milliseconds from November 2004 on is this large.`,
    );
  return seconds;
}

function subjectIdOf(r: RecordRow, row: number): Hex {
  if (r.subjectId === undefined && r.subject === undefined)
    throw new Error(
      `Row ${row}: give subjectId (32 bytes of hex), or subject (the text its ID is the keccak256 of).`,
    );
  let fromId: Hex | undefined;
  if (r.subjectId !== undefined) {
    if (typeof r.subjectId !== "string" || !HEX32.test(r.subjectId))
      throw new Error(`Row ${row}: subjectId ${JSON.stringify(r.subjectId)} is not 32 bytes of hex.`);
    fromId = r.subjectId.toLowerCase() as Hex;
  }
  let fromText: Hex | undefined;
  if (r.subject !== undefined) {
    if (typeof r.subject !== "string" || r.subject === "")
      throw new Error(`Row ${row}: subject is the non-empty text a subject ID is the keccak256 of.`);
    fromText = keccak256(toHex(utf8.encode(wellFormed(r.subject, `Row ${row}: subject`))));
  }
  if (fromId && fromText && fromId !== fromText)
    throw new Error(
      `Row ${row}: subjectId ${fromId} is not the keccak256 of subject ${JSON.stringify(r.subject)}, which is ${fromText}.`,
    );
  return (fromId ?? fromText)!;
}

const utf8 = new TextEncoder();

/**
 * Reads a records file into publish inputs, refusing a row that breaks a rule the package can check
 * offline, `recordProblem`'s included. A label is refused over `o.maxLabelBytes` UTF-8 bytes, the
 * limit of the registry's build (`maxLabelBytesFor`); without it, over `DEFAULT_MAX_LABEL_BYTES`.
 */
export function parseRecordRows(
  text: string,
  o: { maxLabelBytes?: number | undefined } = {},
): ParsedRecord[] {
  const maxLabelBytes = checkMaxLabelBytes(o.maxLabelBytes ?? DEFAULT_MAX_LABEL_BYTES);
  let json: unknown;
  try {
    // The strict parser refuses a member named twice, which JSON.parse reads as the last one, and a
    // lone surrogate in any string.
    json = parseStrictJson(text);
  } catch (e) {
    throw new Error(`The records file is not JSON: ${(e as Error).message}`, { cause: e });
  }
  const rows = Array.isArray(json) ? json : (json as { records?: unknown } | null)?.records;
  if (!Array.isArray(rows))
    throw new Error('The records file is a JSON array, or an object with a "records" array.');
  return rows.map((raw: unknown, i) => {
    const row = i + 1;
    if (raw === null || typeof raw !== "object" || Array.isArray(raw))
      throw new Error(`Row ${row} is not an object.`);
    const fields = raw as Record<string, unknown>;
    for (const field of [
      "recordType",
      "schema",
      "schemaId",
      "canonicalization",
      "canonicalizationId",
      "cid",
      "arweaveId",
      "label",
    ])
      textField(fields, field, row);
    if (typeof fields["recordType"] !== "string")
      throw new Error(`Row ${row}: recordType is text, not ${shown(fields["recordType"])}.`);
    const ev = fields["expectedVersion"];
    if (ev !== undefined && ev !== null && !(typeof ev === "number" && Number.isSafeInteger(ev) && ev >= 0))
      throw new Error(`Row ${row}: expectedVersion ${shown(ev)} is not a whole number from 0.`);
    const r = raw as RecordRow;
    const subjectId = subjectIdOf(r, row);
    if (subjectId.toLowerCase() === ZERO32) throw new Error(`Row ${row}: the subject ID is zero.`);
    if (r.algorithm !== 1 && r.algorithm !== 2)
      throw new Error(`Row ${row}: algorithm is 1 (Keccak-256) or 2 (SHA-256).`);
    if (!(isHex(r.digest) && r.digest.length === 66))
      throw new Error(`Row ${row}: digest is 32 bytes of hex.`);
    // The registry reverts with InvalidHash on a zero digest (rule PUB-2).
    if (r.digest.toLowerCase() === ZERO32) throw new Error(`Row ${row}: the digest is zero.`);
    const effectiveAt = effectiveSeconds(r.effectiveAt, row);
    let cid: Hex = "0x";
    if (r.cid) {
      // The same reading as a manifest row's CID (parseCidV1); a records file may pad it with spaces.
      try {
        cid = bytesToHex(parseCidV1(r.cid.trim()));
      } catch (e) {
        throw new Error(`Row ${row}: ${(e as Error).message}`, { cause: e });
      }
    }
    // An Arweave ID is 32 bytes of hex or the 43 base64url characters Arweave writes. About 1 in
    // 2,048 of those start with `0x` or `0X`, so only text that is neither is refused as hex.
    if (
      r.arweaveId &&
      /^0x/i.test(r.arweaveId) &&
      !HEX32.test(r.arweaveId) &&
      (!ARWEAVE_TEXT.test(r.arweaveId) || CUT_HEX.test(r.arweaveId))
    )
      throw new Error(`Row ${row}: the Arweave ID ${r.arweaveId} is not 32 bytes.`);
    let arweaveId: Hex = ZERO32;
    if (r.arweaveId && HEX32.test(r.arweaveId)) arweaveId = r.arweaveId as Hex;
    else if (r.arweaveId) {
      try {
        arweaveId = arweaveIdFromString(r.arweaveId);
      } catch (e) {
        throw new Error(
          `Row ${row}: the Arweave ID ${r.arweaveId} is not 32 bytes of hex or base64url (${(e as Error).message}).`,
          { cause: e },
        );
      }
    }
    if (cid === "0x" && arweaveId === ZERO32)
      throw new Error(`Row ${row}: a record needs a CID or an Arweave ID.`);
    const label = wellFormed(r.label ?? "", `Row ${row}: the label`);
    const labelBytes = utf8.encode(label).length;
    if (labelBytes > maxLabelBytes)
      throw new Error(
        `Row ${row}: the label is ${labelBytes} bytes, over the ${maxLabelBytes} the registry's build takes.`,
      );
    const input = {
      subjectId,
      recordType: idOf(r.recordType, "recordType", row),
      schemaId: pairedId(r.schemaId, r.schema, "schema", row),
      contentHash: {
        algorithm: r.algorithm,
        digest: r.digest as Hex,
        canonicalizationId: pairedId(r.canonicalizationId, r.canonicalization, "canonicalization", row),
      },
      effectiveAt,
      cid,
      arweaveId,
      label,
      expectedVersion: r.expectedVersion ?? undefined,
    };
    // The planner's check as well, so a row this function returns is one recordProblem accepts.
    const problem = recordProblem(
      { ...input, expectedVersion: input.expectedVersion ?? 0 },
      { maxLabelBytes },
    );
    if (problem) throw new Error(`Row ${row}: ${problem}`);
    return { row, input };
  });
}

/**
 * Fills in expectedVersion from the registry's version counts. A subject listed twice gets
 * consecutive values, so its versions publish in order within the release.
 */
export function assignExpectedVersions(
  records: ParsedRecord[],
  versionCounts: Map<string, number>,
): RecordInput[] {
  const next = new Map(versionCounts);
  return records.map(({ input }) => {
    const key = input.subjectId.toLowerCase();
    const current = next.get(key) ?? 0;
    const expectedVersion = input.expectedVersion ?? current;
    next.set(key, expectedVersion + 1);
    return { ...input, expectedVersion };
  });
}

export interface FileRecordOptions {
  recordType: string;
  schema: string;
  canonicalization: string;
  algorithm: 1 | 2;
  /**
   * The text a subject ID is the keccak256 of, with each {name} replaced by the file name. It must
   * hold {name}, so two file names never give one subject ID.
   */
  subjectTemplate: string;
  effectiveAt: bigint;
  /**
   * "name" uses the file name; "heading" uses a Markdown file's first heading, else the name. The
   * label is cut, at a code point, to `maxLabelBytes` UTF-8 bytes.
   */
  label: "name" | "heading" | "none";
  /** The registry build's label limit (`maxLabelBytesFor`); `DEFAULT_MAX_LABEL_BYTES` by default. */
  maxLabelBytes?: number | undefined;
  pointer?: string | undefined;
  /**
   * The registry's own meaning for `canonicalization` when it is not one of the profile's literals,
   * such as `{ LF_NORMALIZED: "lf" }`; see `canonicalizationAliasesFor`.
   */
  aliases?: CanonicalizationAliases | undefined;
}

export interface FileRecord {
  name: string;
  input: Omit<RecordInput, "expectedVersion">;
  /**
   * The canonical bytes the record commits to. Pin exactly these bytes, with the UnixFS settings of
   * `unixfsFileCidV1`, so the pinned CID equals `input.cid`.
   */
  canonical: Uint8Array;
  /** The length of `canonical`. */
  canonicalLength: number;
}

/**
 * Builds a record from a file's bytes: canonical form, digest, CIDv1 and subject ID. The CID is the
 * one IPFS gives the canonical bytes with the settings `unixfsFileCidV1` documents: a raw block up
 * to 1 MiB, a dag-pb root over 1 MiB raw leaves above it. Throws for a canonicalization the package
 * does not know, since it cannot say what bytes to commit to, for a file over
 * `UNIXFS_MAX_FILE_BYTES`, and for a subject template without `{name}`.
 */
export function recordFromFile(name: string, bytes: Uint8Array, o: FileRecordOptions): FileRecord {
  wellFormed(name, `${JSON.stringify(name)}: the file name`);
  wellFormed(o.subjectTemplate, `${JSON.stringify(name)}: the subject template`);
  if (!o.subjectTemplate.includes("{name}"))
    throw new Error(
      `${name}: the subject template ${JSON.stringify(o.subjectTemplate)} has no {name}, so every file would get the same subject ID.`,
    );
  const kind = canonicalizationKind(o.canonicalization, o.aliases);
  if (kind === "unknown")
    throw new Error(`${name}: the package does not know the canonicalization ${o.canonicalization}.`);
  const canonical = canonicalize(kind, bytes, o.pointer ?? "");
  if (canonical.bytes.length > UNIXFS_MAX_FILE_BYTES)
    throw new Error(
      `${name}: ${canonical.bytes.length} bytes is over the ${UNIXFS_MAX_FILE_BYTES} this package can address with one UnixFS root.`,
    );
  const digest = hashBytes(o.algorithm, canonical.bytes);
  let label = "";
  if (o.label === "name") label = name;
  if (o.label === "heading") {
    const m = /^#{1,6}\s+(.+?)\s*#*\s*$/m.exec(new TextDecoder().decode(canonical.bytes));
    label = m?.[1] ?? name;
  }
  // Drops whole code points, so a surrogate pair is never split.
  const points = Array.from(label);
  const max = checkMaxLabelBytes(o.maxLabelBytes ?? DEFAULT_MAX_LABEL_BYTES);
  while (utf8.encode(points.join("")).length > max) points.pop();
  label = points.join("");
  return {
    name,
    canonical: canonical.bytes,
    canonicalLength: canonical.bytes.length,
    input: {
      // A replacement function, so `$'`, `$&` and `$$` in the name are text, never patterns.
      subjectId: keccak256(toHex(utf8.encode(o.subjectTemplate.replaceAll("{name}", () => name)))),
      recordType: literalId(o.recordType),
      schemaId: literalId(o.schema),
      contentHash: { algorithm: o.algorithm, digest, canonicalizationId: literalId(o.canonicalization) },
      effectiveAt: o.effectiveAt,
      cid: bytesToHex(unixfsFileCidV1(canonical.bytes)),
      arweaveId: ZERO32,
      label,
    },
  };
}
