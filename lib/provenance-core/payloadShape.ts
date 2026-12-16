// Copied from 6529-Collections/6529-provenance-app src/payloadShape.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The JSON types of the payload fields the exports read, checked before an export maps a payload.
// A payload whose bytes match the chain can still break the profile's schemas: the registry checks
// a digest, never a schema. The exports then skip it and say why, so no value of an unexpected type
// reaches a document. The package never imports the profile, so these checks restate the types its
// V1.0 to V1.3 schemas give. Of the patterns and limits the profile checker adds, only two are
// checked: language tags as language map keys, and the characters of a file's CID. A field only
// V1.3 defines, such as `date_as_recorded`, is checked wherever it appears.

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
// An own field with a value; `undefined`, which JSON cannot carry, counts as absent.
const has = (o: Json, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(o, key) && o[key] !== undefined;

// The profile's language tag (`lang_tag` in its schemas), for a language map's keys and `lang`.
const LANG_TAG = /^[a-z]{2,3}(-[A-Za-z0-9]{1,8})*$/;
// A file's `cid` is `b` and lowercase ASCII letters and digits, which every base32 CIDv1 text is,
// so a CID the exports put in a link or an identifier never carries a path, a scheme or markup.
const CONTENT_CID = /^b[a-z0-9]+$/;

class ShapeError extends Error {}

function fail(path: string, what: string): never {
  throw new ShapeError(`${path} is not ${what}`);
}

function str(v: unknown, path: string): void {
  if (typeof v !== "string") fail(path, "a string");
}

function int(v: unknown, path: string, min: number): void {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min) fail(path, `a whole number from ${min}`);
}

function obj(v: unknown, path: string): Json {
  if (!isObject(v)) fail(path, "an object");
  return v;
}

function arr(v: unknown, path: string): unknown[] {
  if (!Array.isArray(v)) fail(path, "an array");
  return v;
}

function strings(v: unknown, path: string): void {
  arr(v, path).forEach((s, i) => str(s, `${path}[${i}]`));
}

function langMap(v: unknown, path: string): void {
  for (const [tag, text] of Object.entries(obj(v, path))) {
    if (!LANG_TAG.test(tag)) fail(`${path} key ${JSON.stringify(tag.slice(0, 40))}`, "a language tag");
    str(text, `${path}.${tag}`);
  }
}

// `path` is the object's own path, or "" for the payload itself.
function optional(o: Json, key: string, path: string, check: (v: unknown, path: string) => void): void {
  if (has(o, key)) check(o[key], path === "" ? key : `${path}.${key}`);
}

const LOCAL_KEYS = new Set(["ns", "record_type", "local_id"]);
const CHAIN_KEYS = new Set(["registry", "subject", "version", "digest"]);

/** A reference: a URI, a record of the same institution, or a registry subject, maybe pinned. */
function ref(v: unknown, path: string): void {
  if (typeof v === "string") return;
  const o = obj(v, path);
  const keys = Object.keys(o);
  if (has(o, "local_id") || has(o, "record_type")) {
    if (!keys.every((k) => LOCAL_KEYS.has(k)))
      fail(path, "a record reference with only ns, record_type and local_id");
    str(o["record_type"], `${path}.record_type`);
    str(o["local_id"], `${path}.local_id`);
    optional(o, "ns", path, str);
    return;
  }
  if (!keys.every((k) => CHAIN_KEYS.has(k)))
    fail(path, "a subject reference with only registry, subject, version and digest");
  str(o["registry"], `${path}.registry`);
  str(o["subject"], `${path}.subject`);
  optional(o, "version", path, (x, p) => int(x, p, 1));
  optional(o, "digest", path, str);
}

function refs(v: unknown, path: string): void {
  arr(v, path).forEach((r, i) => ref(r, `${path}[${i}]`));
}

function agentRoles(v: unknown, path: string): void {
  arr(v, path).forEach((a, i) => {
    const p = `${path}[${i}]`;
    const o = obj(a, p);
    ref(o["agent"], `${p}.agent`);
    str(o["role"], `${p}.role`);
    optional(o, "role_classified_as", p, strings);
  });
}

function contentRef(v: unknown, path: string): void {
  const o = obj(v, path);
  str(o["cid"], `${path}.cid`);
  if (!CONTENT_CID.test(o["cid"] as string)) fail(`${path}.cid`, "b and lowercase letters and digits");
  str(o["sha256"], `${path}.sha256`);
  int(o["bytes"], `${path}.bytes`, 0);
  str(o["media_type"], `${path}.media_type`);
  str(o["canonicalization"], `${path}.canonicalization`);
}

// Each body field an export reads, by the type every family that has it gives it.
const BODY: Readonly<Record<string, (v: unknown, path: string) => void>> = {
  label: langMap,
  title: langMap,
  description: langMap,
  summary: langMap,
  text: langMap,
  terms: langMap,
  name: langMap,
  // V1.3: a date as its source wrote it, beside the EDTF date it goes with.
  date_as_recorded: langMap,
  when_as_recorded: langMap,
  valid_as_recorded: langMap,
  date: str,
  when: str,
  content_lang: str,
  jurisdiction: str,
  scope: str,
  valid: str,
  outcome: str,
  status: str,
  classified_as: strings,
  materials: strings,
  techniques: strings,
  source: ref,
  target: ref,
  where: ref,
  authority: ref,
  translation_of: ref,
  members: refs,
  objects: refs,
  created_by: agentRoles,
  decided_by: agentRoles,
  holders: agentRoles,
  authors: agentRoles,
  participants: agentRoles,
  content: contentRef,
  qualifier: obj,
  identifiers: (v, path) =>
    arr(v, path).forEach((x, i) => {
      const o = obj(x, `${path}[${i}]`);
      str(o["scheme"], `${path}[${i}].scheme`);
      str(o["value"], `${path}[${i}].value`);
    }),
  media: (v, path) =>
    arr(v, path).forEach((x, i) => {
      const o = obj(x, `${path}[${i}]`);
      str(o["role"], `${path}[${i}].role`);
      contentRef(o["content"], `${path}[${i}].content`);
    }),
  licence: (v, path) => {
    const o = obj(v, path);
    str(o["name"], `${path}.name`);
    optional(o, "uri", path, str);
  },
  vote: (v, path) => {
    const o = obj(v, path);
    for (const k of ["for", "against", "abstain"]) optional(o, k, path, (x, p) => int(x, p, 0));
  },
  // V1.3: the price paid in a sale or transfer.
  price: (v, path) => {
    const o = obj(v, path);
    str(o["amount"], `${path}.amount`);
    str(o["currency"], `${path}.currency`);
    optional(o, "amount_as_recorded", path, langMap);
  },
  // V1.3: the cultural protocol a `cultural_protocol` rights record cites.
  protocol: (v, path) => {
    const o = obj(v, path);
    str(o["name"], `${path}.name`);
    str(o["uri"], `${path}.uri`);
    optional(o, "labels", path, strings);
  },
};

function check(p: unknown): void {
  const o = obj(p, "the payload");
  str(o["profile"], "profile");
  str(o["record_type"], "record_type");
  str(o["kind"], "kind");
  const subject = obj(o["subject"], "subject");
  str(subject["ns"], "subject.ns");
  str(subject["local_id"], "subject.local_id");
  for (const k of ["effective_at", "status", "visibility"]) optional(o, k, "", str);
  optional(o, "lang", "", (v, path) => {
    str(v, path);
    if (!LANG_TAG.test(v as string)) fail(path, "a language tag");
  });
  optional(o, "about", "", (v, path) =>
    arr(v, path).forEach((a, i) => {
      const x = obj(a, `${path}[${i}]`);
      str(x["role"], `${path}[${i}].role`);
      ref(x["ref"], `${path}[${i}].ref`);
    }),
  );
  optional(o, "assertion", "", (v, path) => {
    const a = obj(v, path);
    optional(a, "mode", path, str);
    optional(a, "asserted_by", path, agentRoles);
  });
  optional(o, "superseded_by", "", ref);
  optional(o, "evidence", "", (v, path) => arr(v, path).forEach((e, i) => obj(e, `${path}[${i}]`)));
  // A sealed stub has no body; any body present is read.
  if (!has(o, "body")) return;
  const body = obj(o["body"], "body");
  for (const [key, checkField] of Object.entries(BODY))
    if (has(body, key)) checkField(body[key], `body.${key}`);
}

/**
 * Why a parsed payload cannot go to an export, or undefined when it can: a field the Linked Art,
 * IIIF, LIDO or PREMIS export reads that does not have the JSON type the profile's schemas give it.
 * A language map holds strings under language tags, a reference is a URI or a record or subject
 * reference with only its own fields, and a file's `cid` is `b` and lowercase letters and digits. Only types are
 * checked, never the profile's other rules: a payload that passes can still fail the profile
 * checker. Every export runs this on each payload and leaves out, with the reason, one that fails.
 */
export function payloadShapeProblem(payload: unknown): string | undefined {
  try {
    check(payload);
    return undefined;
  } catch (e) {
    if (e instanceof ShapeError) return `the payload does not have the profile's shape: ${e.message}`;
    throw e;
  }
}

// The two checks below read a payload that `payloadShapeProblem` refuses. An export maps nothing
// from such a payload. Where a rule needs every record of a kind, such as every rights statement
// about a work, leaving the payload out would let the export say more than the records do, so the
// rule counts it unless its readable fields rule it out. A `status`, `profile` or `visibility`
// that is missing or not text gives the export nothing to read, so it rules nothing out. Neither
// check copies a value into a document, and the main entry point does not export them.

/**
 * Whether a payload may be a statement the institution makes now: its `status` is `active` or not
 * text, and its `assertion.mode` is not `disputed`.
 */
export function mayBeStated(payload: unknown): boolean {
  if (!isObject(payload)) return false;
  const status = payload["status"];
  const assertion = payload["assertion"];
  return (
    (typeof status !== "string" || status === "active") &&
    !(isObject(assertion) && assertion["mode"] === "disputed")
  );
}

/**
 * Whether a payload may be a public record under one of `profiles` that an export would read: its
 * `profile` is one of them or not text, its `visibility` is `public` or not text, and its `body`
 * is an object.
 */
export function mayBePublic(payload: unknown, profiles: ReadonlySet<string>): boolean {
  if (!isObject(payload)) return false;
  const profile = payload["profile"];
  const visibility = payload["visibility"];
  return (
    (typeof profile !== "string" || profiles.has(profile)) &&
    (typeof visibility !== "string" || visibility === "public") &&
    isObject(payload["body"])
  );
}
