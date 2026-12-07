// Copied from 6529-Collections/6529-provenance-app src/tokenIndex.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The token index a release manifest may carry under profile V1.3: its optional
// `tokens` member maps each token the release's records name to the subjects of those records
// (profile/docs/token-index.md). A token is a CAIP-19 asset ID that ends in a token ID, or a
// Counterparty asset as `counterparty:` and its name, and the member keys each token on one form
// (`tokenKey`). These functions build the member from a release's payloads and check one a manifest
// carries, as the profile's checker does (`token_key`, `token_ids`, `token_map` and
// `token_map_errors` in profile/tools/check.py), against the same vectors
// (profile/vectors/tokens.json).
import type { Hex } from "viem";
import { PROFILE_RECORD_TYPES, PROFILE_V1_3, PROFILE_VERSIONS } from "./profileVersions";

// A CAIP-19 asset ID with a token ID, and the profile's reference to a Counterparty asset: a named
// asset, `A` and 17 to 20 digits, or a subasset, at most 250 characters after the prefix.
const CAIP19_ASSET_ID =
  /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}\/[-a-z0-9]{3,8}:[-.%a-zA-Z0-9]{1,128}\/[-.%a-zA-Z0-9]{1,78}$/;
const COUNTERPARTY_REF = /^counterparty:([B-Z][A-Z]{3,11}|A[1-9][0-9]{16,19})(\.[a-zA-Z0-9_@!-]+)*$/;
const COUNTERPARTY_REF_MAX = "counterparty:".length + 250;
// An eip155 ERC token as any profile version may write it, and the one form the index keys it on.
const ERC_ANY = /^eip155:([^/]*)\/(erc20|erc721|erc1155):([^/]*)\/(.*)$/;
const ERC_TOKEN = /^eip155:[1-9][0-9]{0,31}\/erc(?:721|1155):0x[0-9a-f]{40}\/(0|[1-9][0-9]{0,77})$/;
const UINT256_MAX = 2n ** 256n - 1n;
const SUBJECT_ID = /^0x[0-9a-f]{64}$/;

// The places each family's schema types as a URI reference (`uri_ref`), the same in V1.0 to V1.3
// but for the ones V1.3 adds. A segment ending in `[]` is an array whose items are read.
// test/tokenIndex.test.ts checks this table against every schema in profile/schemas/.
const CORE_URI_REFS = ["about[].ref", "assertion.asserted_by[].agent", "evidence[].ref", "superseded_by"];
const URI_REFS: Readonly<Record<string, readonly string[]>> = {
  PRV_REGISTRY: ["body.keys[].agent", "body.recognized_signers[].agent"],
  PRV_ENTITY: ["body.created_by[].agent", "body.members[]"],
  PRV_RELATION: ["body.source", "body.target"],
  PRV_EVENT: ["body.objects[]", "body.participants[].agent", "body.where"],
  PRV_DECISION: ["body.authority", "body.decided_by[].agent"],
  PRV_OBSERVATION: ["body.method.ref", "body.observer.agent", "body.target"],
  PRV_DOCUMENT: ["body.authors[].agent"],
  PRV_RIGHTS: ["body.holders[].agent", "body.licence.uri"],
  PRV_ATTESTATION: ["body.signature.signer", "body.statement.about[]"],
};
const URI_REFS_V1_3: Readonly<Record<string, readonly string[]>> = {
  PRV_RIGHTS: ["body.protocol.uri"],
};

/**
 * The places a payload's own schema types as a URI reference, as dotted paths from the payload,
 * `[]` marking an array's items. Empty for a profile or record type the package does not know.
 */
export function uriReferencePaths(profile: string, recordType: string): string[] {
  const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
  if (!own(PROFILE_VERSIONS, profile) || !PROFILE_RECORD_TYPES.includes(recordType)) return [];
  const extra = profile === PROFILE_V1_3 && own(URI_REFS_V1_3, recordType) ? URI_REFS_V1_3[recordType]! : [];
  return [...CORE_URI_REFS, ...URI_REFS[recordType]!, ...extra].sort();
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => v !== null && typeof v === "object" && !Array.isArray(v);
const has = (o: Json, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);

/** The values at one path: an object's own member for each name, every item for each `[]`. */
function valuesAt(value: unknown, path: string): unknown[] {
  let current: unknown[] = [value];
  for (const segment of path.split(".")) {
    const items = segment.endsWith("[]");
    const name = items ? segment.slice(0, -2) : segment;
    const next: unknown[] = [];
    for (const v of current) {
      if (!isObject(v) || !has(v, name)) continue;
      const member = v[name];
      if (!items) next.push(member);
      // One push per item: spreading a long array into arguments overflows the call stack.
      else if (Array.isArray(member)) for (const item of member as unknown[]) next.push(item);
    }
    current = next;
  }
  return current;
}

const isCounterpartyRef = (v: unknown): v is string =>
  typeof v === "string" && v.length <= COUNTERPARTY_REF_MAX && COUNTERPARTY_REF.test(v);

/** Whether a value is a token: a CAIP-19 asset ID with a token ID, or a `counterparty:` reference. */
export function isProfileToken(value: unknown): value is string {
  return typeof value === "string" && (CAIP19_ASSET_ID.test(value) || isCounterpartyRef(value));
}

/**
 * The one key a token takes in the token index, or undefined when the value names no token. An
 * `eip155` ERC-721 or ERC-1155 token is keyed with its address in lower case and its chain ID and
 * token ID in decimal without leading zeros, the token ID at most 2^256 - 1; one written otherwise,
 * and an ERC-20 with a token ID, names no token. A `counterparty:` reference, and a token of
 * another CAIP-19 namespace, is keyed as written.
 */
export function tokenKey(value: unknown): string | undefined {
  if (isCounterpartyRef(value)) return value;
  if (typeof value !== "string" || !CAIP19_ASSET_ID.test(value)) return undefined;
  const m = ERC_ANY.exec(value);
  if (m === null) return value;
  const [, chain, standard, address, token] = m as unknown as [string, string, string, string, string];
  if (
    standard === "erc20" ||
    !/^[1-9][0-9]{0,31}$/.test(chain) ||
    !/^0x[0-9a-fA-F]{40}$/.test(address) ||
    !/^(0|[1-9][0-9]{0,77})$/.test(token) ||
    BigInt(token) > UINT256_MAX
  )
    return undefined;
  return `eip155:${chain}/${standard}:${address.toLowerCase()}/${token}`;
}

/**
 * The tokens a payload names, sorted, each by its key (`tokenKey`), as profile/docs/token-index.md
 * defines them: each value its own schema types as a URI reference that is a token, and in a
 * `PRV_ENTITY` each `caip19` identifier whose value is a CAIP-19 asset ID with a token ID, and each
 * `counterparty` identifier, as `counterparty:` and the asset's name. Values under `ext`, and in
 * objects the schema leaves free, are never read. A sealed stub names only what it publishes. A
 * payload of no profile version the package knows names none.
 */
export function profileTokens(payload: unknown): string[] {
  if (!isObject(payload)) return [];
  const { profile, record_type: recordType } = payload;
  if (typeof profile !== "string" || typeof recordType !== "string") return [];
  const paths = uriReferencePaths(profile, recordType);
  // A payload whose profile or record type the package does not know follows no schema it knows.
  if (paths.length === 0) return [];
  const found = new Set<string>();
  for (const path of paths)
    for (const v of valuesAt(payload, path)) {
      const key = tokenKey(v);
      if (key !== undefined) found.add(key);
    }
  const body = payload["body"];
  if (recordType === "PRV_ENTITY" && isObject(body) && Array.isArray(body["identifiers"]))
    for (const item of body["identifiers"] as unknown[]) {
      if (!isObject(item) || typeof item["value"] !== "string" || typeof item["scheme"] !== "string")
        continue;
      const scheme = item["scheme"];
      const value =
        scheme === "caip19"
          ? item["value"]
          : scheme === "counterparty"
            ? `counterparty:${item["value"]}`
            : undefined;
      if (value === undefined || (scheme === "caip19" && !CAIP19_ASSET_ID.test(value))) continue;
      const key = tokenKey(value);
      if (key !== undefined) found.add(key);
    }
  return [...found].sort(byCodeUnit);
}

function byCodeUnit(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** One version a release holds: its subject ID and its parsed payload. */
export interface TokenIndexVersion {
  subjectId: string;
  payload: unknown;
}

/** A release manifest's `tokens` member: each token to the subject IDs that name it, ascending. */
export type TokenIndex = Record<string, Hex[]>;

/**
 * The `tokens` member for a release: every token the payloads of its versions name, in ascending
 * order, each with the lower-case subject IDs of the versions that name it, distinct and ascending.
 * A subject is listed when any of its versions in the release names the token. Pass every version
 * the release holds; a manifest with the member lists every token its records name.
 */
export function buildTokenIndex(versions: readonly TokenIndexVersion[]): TokenIndex {
  const subjects = new Map<string, Set<string>>();
  for (const v of versions)
    for (const t of profileTokens(v.payload)) {
      const list = subjects.get(t) ?? new Set<string>();
      list.add(v.subjectId.toLowerCase());
      subjects.set(t, list);
    }
  const out: TokenIndex = {};
  for (const t of [...subjects.keys()].sort(byCodeUnit))
    Object.defineProperty(out, t, {
      value: [...subjects.get(t)!].sort(byCodeUnit) as Hex[],
      enumerable: true,
      writable: true,
      configurable: true,
    });
  return out;
}

const shown = (v: unknown): string => {
  try {
    return JSON.stringify(v) ?? typeof v;
  } catch {
    return typeof v;
  }
};

/**
 * What is wrong with a release manifest's `tokens` member; empty when nothing is, or when the
 * manifest has none. Without `versions`, its form: each key a token, each value a non-empty array of
 * lower-case subject IDs in ascending order without repeats, each the `subject_id` of a row of the
 * manifest. With every version the release holds, also that the member is the one their payloads
 * give (`buildTokenIndex`): no token more, and no subject less. Check the manifest against its
 * release first (`reconcileRelease`), and the versions' bytes against their digests.
 */
export function tokenIndexProblems(manifest: unknown, versions?: readonly TokenIndexVersion[]): string[] {
  if (!isObject(manifest)) return ["the manifest is not a JSON object"];
  if (!has(manifest, "tokens")) return [];
  const tokens = manifest["tokens"];
  if (!isObject(tokens)) return ["tokens is not an object"];
  const rows = manifest["records"];
  const listed = new Set(
    (Array.isArray(rows) ? (rows as unknown[]) : [])
      .map((r) =>
        isObject(r) && typeof r["subject_id"] === "string" ? r["subject_id"].toLowerCase() : undefined,
      )
      .filter((s): s is string => s !== undefined),
  );
  const out: string[] = [];
  for (const [t, subjects] of Object.entries(tokens)) {
    const erc = ERC_TOKEN.exec(t);
    if (!isProfileToken(t))
      out.push(`tokens: ${shown(t)} is not a CAIP-19 asset ID or a counterparty: reference`);
    else if (erc !== null && BigInt(erc[1]!) > UINT256_MAX)
      out.push(`tokens: ${shown(t)} has a token ID above 2^256 - 1, the largest uint256`);
    else if (tokenKey(t) !== t)
      out.push(
        `tokens: ${shown(t)} is not in the one form the index keys a token on: ${tokenKey(t) ?? "it names no token"}`,
      );
    if (
      !Array.isArray(subjects) ||
      subjects.length === 0 ||
      !(subjects as unknown[]).every((s) => typeof s === "string" && SUBJECT_ID.test(s))
    ) {
      out.push(`tokens[${shown(t)}]: not a non-empty array of lower-case subject IDs`);
      continue;
    }
    const list = subjects as string[];
    if (list.some((s, i) => i > 0 && list[i - 1]! >= s))
      out.push(`tokens[${shown(t)}]: the subject IDs are not in ascending order, or one repeats`);
    const stray = list.find((s) => !listed.has(s));
    if (stray !== undefined)
      out.push(`tokens[${shown(t)}]: ${stray} is the subject of no row of the manifest`);
  }
  if (versions !== undefined) {
    const want = buildTokenIndex(versions);
    const keys = [...new Set([...Object.keys(want), ...Object.keys(tokens)])].sort(byCodeUnit);
    for (const t of keys) {
      const expected = has(want, t) ? want[t] : undefined;
      const given = has(tokens, t) ? tokens[t] : undefined;
      if (shown(expected) !== shown(given))
        out.push(
          `tokens[${shown(t)}]: the release's records give ${expected === undefined ? "no entry" : shown(expected)}`,
        );
    }
  }
  return out;
}

/**
 * The subjects a manifest's `tokens` member lists under a token, after the member's form check
 * (`tokenIndexProblems` without versions). When the form is wrong, the reader uses none of the
 * member: `subjects` is empty and `problems` says why. A token the member does not list gives no
 * subjects and no problem; a manifest without the member gives `indexed: false`, and the reader then
 * reads the release's records. Each subject listed is checked next (`tokenLookupProblems`). The
 * token is looked up by its key (`tokenKey`), so an ERC address in mixed case finds its subjects.
 */
export function findSubjectsByToken(
  manifest: unknown,
  token: string,
): { indexed: boolean; subjects: Hex[]; problems: string[] } {
  const indexed = isObject(manifest) && has(manifest, "tokens");
  const problems = tokenIndexProblems(manifest);
  if (!indexed || problems.length > 0) return { indexed, subjects: [], problems };
  const tokens = (manifest as Json)["tokens"] as Json;
  // The member keys each token on one form (`tokenKey`), so the query takes that form too.
  const key = tokenKey(token) ?? token;
  const listed = has(tokens, key) ? (tokens[key] as Hex[]) : [];
  return { indexed, subjects: [...listed], problems: [] };
}

/**
 * The reader's check of one lookup (profile/docs/token-index.md, step 3): every subject the member
 * lists under the token has at least one version among `versions` that names it. Pass the versions
 * of each listed subject that the release holds, fetched by their rows and checked against their
 * digests. A subject none of whose versions names the token makes the member wrong, and the reader
 * uses none of it.
 */
export function tokenLookupProblems(
  token: string,
  subjects: readonly string[],
  versions: readonly TokenIndexVersion[],
): string[] {
  const key = tokenKey(token) ?? token;
  const naming = new Set(
    versions.filter((v) => profileTokens(v.payload).includes(key)).map((v) => v.subjectId.toLowerCase()),
  );
  return subjects
    .filter((s) => !naming.has(s.toLowerCase()))
    .map((s) => `tokens[${shown(token)}] lists ${s}, and none of its versions given names the token`);
}
