// Copied from 6529-Collections/6529-provenance-app src/verify.ts at commit f1349a4383b699dbcc6237e5faedb69796044acf.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { bytesToHex, hexToBytes, keccak256, sha256, type Hex } from "viem";
import {
  blockDecodeProblem,
  cidCoversBytes,
  cidMatchesBytes,
  decodeCidBytes,
  MAX_CID_BYTES,
  SINGLE_BLOCK_CODECS,
  unixfsFileCidV1,
  UNIXFS_MAX_FILE_BYTES,
  type DecodedCid,
} from "./cid";
import {
  canonicalizeValue,
  decodeUtf8Strict,
  parseStrictJson,
  resolvePointer,
  type JsonValue,
} from "./jcs";

export const ALGORITHMS: Record<number, string> = { 1: "Keccak-256", 2: "SHA-256" };

export function hashBytes(algorithm: number, bytes: Uint8Array): Hex {
  if (algorithm === 1) return keccak256(bytes);
  if (algorithm === 2) return sha256(bytes);
  throw new Error(`hash algorithm ${algorithm} is not defined by the registry`);
}

/** How a canonicalization literal defines canonical bytes, as far as this package knows it. */
export type CanonicalizationKind = "jcs" | "lf" | "raw" | "unknown";

/**
 * A registry's own meaning for canonicalization literals, keyed by literal. A literal is a name a
 * registry's owner registers (contract rule REG-2); two registries can give one name two meanings.
 * Pass a map only for the registry the version belongs to, from a source you trust for that
 * registry, such as `canonicalizationAliasesFor`.
 */
export type CanonicalizationAliases = Readonly<
  Record<string, CanonicalizationKind | { kind: CanonicalizationKind; specCid: Hex }>
>;

/**
 * The profile's three canonicalization literals, by the meaning the draft provenance profile
 * gives them, with the raw CIDv1 of each one's specification page and the hash algorithm the page
 * names, as `profile/profile.json` lists them. A registry that registered a literal with that CID
 * registered the profile's meaning. The pages are frozen, so the CIDs do not change.
 */
export const PROFILE_CANONICALIZATIONS: Readonly<
  Record<string, { kind: CanonicalizationKind; specCid: Hex; algorithm: number }>
> = {
  RFC8785_JCS: {
    kind: "jcs",
    specCid: "0x0155122049ff684091e74d19f3bd8093b6fef4839c3d95ae4bd15da40b9eb9eea4fb73aa",
    algorithm: 1,
  },
  RAW_BYTES_LF: {
    kind: "lf",
    specCid: "0x015512203fd7e61961456b7ad13f3098e0e4de376b0b9da0a2f0ecc23407ebbfeadee367",
    algorithm: 2,
  },
  RAW_BYTES: {
    kind: "raw",
    specCid: "0x01551220d2e12d61413892064c68f708156fb55f3ac99c1012f0d4d0ee79dd082d33dba6",
    algorithm: 2,
  },
};

/**
 * The hash algorithm each known canonicalization's page names: `RFC8785_JCS` Keccak-256 (1),
 * `RAW_BYTES_LF` and `RAW_BYTES` SHA-256 (2). A registry's alias for one of them names the same.
 */
export const CANONICALIZATION_ALGORITHMS: Readonly<Record<Exclude<CanonicalizationKind, "unknown">, number>> =
  {
    jcs: 1,
    lf: 2,
    raw: 2,
  };

/**
 * Whether a content hash pairs its canonicalization with the algorithm the canonicalization's page
 * names. `named`: it does. `not-named`: the page names another algorithm, such as SHA-256 under
 * `RFC8785_JCS`; the registry accepts any pair (rule PUB-2), and the profile does not. `unknown`:
 * the package does not know the canonicalization.
 */
export type AlgorithmPairing = "named" | "not-named" | "unknown";

/** The pairing of a hash algorithm with a canonicalization kind (`AlgorithmPairing`). */
export function algorithmPairing(kind: CanonicalizationKind, algorithm: number): AlgorithmPairing {
  if (kind === "unknown") return "unknown";
  return CANONICALIZATION_ALGORITHMS[kind] === algorithm ? "named" : "not-named";
}

/**
 * The kind of a canonicalization literal. The profile's literals (`PROFILE_CANONICALIZATIONS`)
 * are read by their profile meaning; any other literal is `unknown` unless `aliases`, a map for
 * the version's own registry, names it. Names such as `RAW`, `IDENTITY` or `LF_NORMALIZED` have no
 * meaning outside the registry that registered them, so they are never read by name alone.
 *
 * Reading a profile literal by name assumes the registry registered the profile's meaning. To
 * check that against the registry's registration, use `canonicalizationKindFor`.
 */
export function canonicalizationKind(
  literal: string | undefined,
  aliases?: CanonicalizationAliases,
): CanonicalizationKind {
  if (literal === undefined) return "unknown";
  if (aliases && Object.prototype.hasOwnProperty.call(aliases, literal)) {
    const a = aliases[literal]!;
    return typeof a === "string" ? a : a.kind;
  }
  return Object.prototype.hasOwnProperty.call(PROFILE_CANONICALIZATIONS, literal)
    ? PROFILE_CANONICALIZATIONS[literal]!.kind
    : "unknown";
}

/**
 * The kind of a canonicalization as one registry registered it: its literal and the spec CID it
 * registered with (contract function `canonicalization(id)`). A profile literal counts only when
 * its spec CID is the profile's. Any other registration counts only through `aliases`, the
 * registry's own map; an alias entry may also pin the spec CID. Everything else is `unknown`.
 */
export function canonicalizationKindFor(
  registration: { literal: string; specCid: Hex },
  aliases?: CanonicalizationAliases,
): CanonicalizationKind {
  const { literal } = registration;
  const spec = (registration.specCid || "0x").toLowerCase();
  if (aliases && Object.prototype.hasOwnProperty.call(aliases, literal)) {
    const a = aliases[literal]!;
    if (typeof a === "string") return a;
    return a.specCid.toLowerCase() === spec ? a.kind : "unknown";
  }
  if (Object.prototype.hasOwnProperty.call(PROFILE_CANONICALIZATIONS, literal)) {
    const p = PROFILE_CANONICALIZATIONS[literal]!;
    return p.specCid.toLowerCase() === spec ? p.kind : "unknown";
  }
  return "unknown";
}

/** CRLF and lone CR become LF. The bytes are not decoded, so any encoding passes through. */
export function normalizeLf(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i] as number;
    if (b === 0x0d) {
      out[n++] = 0x0a;
      if (bytes[i + 1] === 0x0a) i++;
    } else {
      out[n++] = b;
    }
  }
  return out.slice(0, n);
}

const utf8 = new TextEncoder();

function withoutBom(bytes: Uint8Array): Uint8Array {
  return bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? bytes.subarray(3) : bytes;
}

/**
 * Whether bytes are in the canonical form of their canonicalization.
 *
 * - `canonical`: they are.
 * - `not-canonical`: they can be read but are not in canonical form, such as pretty-printed JSON, a
 *   CR byte or a byte order mark.
 * - `unknown`: the package does not know the canonicalization, so it did not check the form.
 * - `invalid`: they cannot be read under it: not UTF-8, or not I-JSON.
 */
export type FormCheck = "canonical" | "not-canonical" | "unknown" | "invalid";

export interface CanonicalResult {
  /** The canonical form of the fetched bytes, or of the JSON value at `pointer`. For `unknown`, the bytes as fetched. */
  bytes: Uint8Array;
  /** The JSON Pointer used to select the value, for JCS. */
  pointer?: string | undefined;
  /** Whether the fetched bytes were already the canonical bytes. False for a non-empty pointer and for `unknown`. */
  alreadyCanonical: boolean;
  /** The form of the fetched bytes. */
  form: FormCheck;
  note?: string | undefined;
}

/**
 * Converts fetched bytes into the canonical form of their canonicalization. A leading UTF-8 byte
 * order mark is dropped for JCS and LF text, since neither canonical form has one. Throws a
 * JcsError when JCS bytes are not I-JSON, or when JCS or LF text is not valid UTF-8: the profile's
 * RAW_BYTES_LF, and any literal a registry maps to `lf`, is UTF-8 text. An unknown canonicalization returns the bytes
 * as fetched with form `unknown`: the package cannot say what their canonical form is.
 */
export function canonicalize(kind: CanonicalizationKind, fetched: Uint8Array, pointer = ""): CanonicalResult {
  if (kind === "jcs") {
    const value = parseStrictJson(decodeUtf8Strict(withoutBom(fetched)));
    const selected = resolvePointer(value, pointer);
    const bytes = utf8.encode(canonicalizeValue(selected));
    const alreadyCanonical = pointer === "" && equalBytes(bytes, fetched);
    return { bytes, pointer, alreadyCanonical, form: alreadyCanonical ? "canonical" : "not-canonical" };
  }
  if (kind === "lf") {
    const text = withoutBom(fetched);
    decodeUtf8Strict(text);
    const bytes = normalizeLf(text);
    const alreadyCanonical = equalBytes(bytes, fetched);
    return { bytes, alreadyCanonical, form: alreadyCanonical ? "canonical" : "not-canonical" };
  }
  if (kind === "raw") return { bytes: fetched, alreadyCanonical: true, form: "canonical" };
  return {
    bytes: fetched,
    alreadyCanonical: false,
    form: "unknown",
    note: "The package does not know this canonicalization; it hashed the bytes as fetched and did not check their form.",
  };
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export interface Expected {
  algorithm: number;
  digest: Hex;
  canonicalizationLiteral?: string | undefined;
  cid?: Hex | undefined;
}

/**
 * The CID check. `match` and `mismatch` come only from a CID the package can check from the bytes:
 * one of a single-block codec (raw, dag-cbor, dag-json, json) over SHA-256, Keccak-256 or identity,
 * or a dag-pb CID that the 1 MiB raw-leaf UnixFS import reproduces. A single-block CID matches only
 * when its multihash names the bytes and they decode under its codec (`blockDecodeProblem`).
 * `computed` is the digest the CID's hash function gives the bytes; for the identity multihash it
 * is the bytes, when they are at most 64 bytes. `not-checkable` is any other CID: dag-pb from other
 * import settings, another hash function, another codec, or a single-block CID whose multihash
 * names the bytes while they do not decode under its codec.
 */
export type CidCheck =
  | { status: "match"; cid: DecodedCid }
  | { status: "mismatch"; cid: DecodedCid; computed?: Hex | undefined }
  | { status: "not-checkable"; cid: DecodedCid; reason: string }
  | { status: "absent" }
  | { status: "invalid"; reason: string };

/**
 * What the check covers. `whole`: the fetched file. `member`: only the JSON value at
 * `canonical.pointer`; the rest of the file, such as an envelope around a payload, is not checked.
 */
export type VerifyScope = "whole" | "member";

/**
 * The outcome of a check. Only `match` means that the fetched bytes are the published bytes, in
 * their canonical form, and that the version's CID, when it has one, addresses them; `verified`
 * is true for `match` only.
 *
 * - `match`: the fetched bytes hash to the digest, are in canonical form, and the version's CID
 *   either addresses them or is absent (an Arweave-only version). `cid.status` says which.
 * - `cid-unchecked`: the fetched bytes hash to the digest and are canonical, but the package cannot
 *   check the version's CID from the bytes (`cid.status` `not-checkable`): a dag-pb CID from other
 *   import settings than 1 MiB raw-leaf chunks, a hash function other than SHA-256, Keccak-256 or
 *   identity, or a codec the package does not know. The content is the published content
 *   (`contentVerified`); whether the CID's location holds it is unknown.
 * - `unknown-form`: the fetched bytes hash to the digest, but the package does not know the
 *   canonicalization, so their form is unchecked.
 * - `cid-mismatch`: the fetched bytes hash to the digest and are canonical, but the version's CID
 *   does not address them, or is not a valid CID. The version names a location that does not hold
 *   these bytes.
 * - `not-canonical`: the fetched bytes, or their canonical form, hash to the digest, but the
 *   fetched bytes are not in canonical form: pretty-printed JSON, a CR byte, a byte order mark.
 * - `canonical-match`: only with `acceptCanonicalForm`. The fetched bytes are not canonical, and
 *   their canonical form hashes to the digest.
 * - `member-match`: only with `pointer` or `tryMembers`. The canonical form of one JSON member
 *   hashes to the digest. Nothing else in the file is checked.
 * - `mismatch`: neither the fetched bytes nor their canonical form hash to the digest.
 * - `invalid`: the bytes cannot be read under the canonicalization (not UTF-8, not I-JSON), or the
 *   algorithm is not 1 or 2.
 */
export type Verdict =
  | "match"
  | "cid-unchecked"
  | "unknown-form"
  | "cid-mismatch"
  | "not-canonical"
  | "canonical-match"
  | "member-match"
  | "mismatch"
  | "invalid";

export interface VerifyOptions {
  /**
   * An RFC 6901 JSON Pointer, for RFC8785_JCS. The check then covers only the value at that
   * pointer, and a hit is a `member-match`.
   */
  pointer?: string | undefined;
  /**
   * For RFC8785_JCS with no pointer: when the whole file does not match, try each top-level member
   * whose value is a JSON object, in document order. Off by default.
   */
  tryMembers?: boolean | undefined;
  /**
   * Give `canonical-match` when the fetched bytes are not canonical but their canonical form hashes
   * to the digest. Off by default, and such bytes then give `not-canonical`.
   */
  acceptCanonicalForm?: boolean | undefined;
  /**
   * The version's registry's own meaning for canonicalization literals; see
   * `CanonicalizationAliases` and `canonicalizationAliasesFor`. Without it, only the profile's
   * literals are known.
   */
  aliases?: CanonicalizationAliases | undefined;
  /**
   * The canonicalization's kind, when the caller decided it from the registry's registration, as
   * `canonicalizationKindFor` does. It takes precedence over the literal and `aliases`.
   */
  kind?: CanonicalizationKind | undefined;
}

export interface VerifyResult {
  /**
   * True for verdict `match` only: the digest matches, the bytes are canonical, and the CID
   * addresses them or is absent. A screen shows content as verified when, and only when, this is
   * true. Every other verdict needs its own wording; `member-match` covers one JSON member, not the file.
   */
  verified: boolean;
  /**
   * True when the fetched bytes, as fetched, hash to the digest and are in canonical form (scope
   * `whole`), whatever the CID: verdicts `match`, `cid-unchecked` and `cid-mismatch`. It says the
   * bytes are the published bytes. It says nothing about the CID, so a screen that shows it must
   * not say the version's IPFS location holds them.
   */
  contentVerified: boolean;
  verdict: Verdict;
  /** The form of the fetched bytes (scope `whole`); for scope `member`, `not-canonical`, since a member is never the file. */
  form: FormCheck;
  /** True when the fetched bytes, exactly as fetched, hash to the registry's digest. */
  digestMatch: boolean;
  /**
   * True when `canonical.bytes` hash to the registry's digest: the canonical form of the whole file,
   * or of the member for scope `member`.
   */
  canonicalDigestMatch: boolean;
  scope: VerifyScope;
  /** The digest of the fetched bytes as fetched, or "0x" when the algorithm is unknown. */
  computedDigest: Hex;
  /** The digest of `canonical.bytes`, or "0x" when there are none. */
  canonicalDigest: Hex;
  expectedDigest: Hex;
  algorithm: number;
  kind: CanonicalizationKind;
  /**
   * Whether the canonicalization's page names `algorithm` (`algorithmPairing`). It does not change
   * the verdict: bytes that hash to the digest are the published bytes whatever the pair. A screen
   * shows `not-named` beside the verdict as a record that does not follow its canonicalization.
   */
  pairing: AlgorithmPairing;
  canonical: CanonicalResult;
  /** The CID checked against the fetched bytes, or against the member's canonical bytes for scope `member`. */
  cid: CidCheck;
  /** For scope `whole`, the CID checked against the canonical bytes when they differ from the fetched bytes. */
  canonicalCid?: CidCheck | undefined;
  fetchedLength: number;
  canonicalLength: number;
  /** The JSON Pointers tried, in order. "" is the whole file. */
  pointersTried: string[];
  error?: string | undefined;
}

function checkCid(cidHex: Hex | undefined, bytes: Uint8Array): CidCheck {
  if (!cidHex || cidHex === "0x") return { status: "absent" };
  let cid: DecodedCid;
  try {
    cid = decodeCidBytes(cidHex);
  } catch (e) {
    return { status: "invalid", reason: (e as Error).message };
  }
  if (cidCoversBytes(cid)) {
    if (cidMatchesBytes(cid, bytes)) {
      // A dag-cbor, dag-json or json CID names a block that decodes under its codec. Bytes that
      // hash to its digest without decoding, such as plain JSON under a dag-cbor CID, are not the
      // block it describes, and no node can say more.
      const problem = blockDecodeProblem(cid.codec, bytes);
      if (problem === undefined) return { status: "match", cid };
      return {
        status: "not-checkable",
        cid,
        reason: `The bytes hash to the CID's ${cid.hashName} digest, but ${problem}, so the CID does not address them as a ${cid.codecName} block.`,
      };
    }
    // An identity multihash embeds its bytes; the fetched bytes can be megabytes, so they are
    // given only when they would fit in a CID the registry accepts.
    const computed =
      cid.hashCode === 0x12
        ? sha256(bytes)
        : cid.hashCode === 0x1b
          ? keccak256(bytes)
          : bytes.length <= MAX_CID_BYTES
            ? bytesToHex(bytes)
            : undefined;
    return { status: "mismatch", cid, computed };
  }
  // A dag-pb CID over SHA-256 is checked by rebuilding the file's graph with the import settings
  // unixfsFileCidV1 reproduces. Another chunker gives another CID for the same bytes, so a
  // difference makes the CID uncheckable here, not wrong.
  if (
    cid.version === 1 &&
    cid.codec === 0x70 &&
    cid.hashCode === 0x12 &&
    bytes.length <= UNIXFS_MAX_FILE_BYTES
  ) {
    const rebuilt = bytesToHex(unixfsFileCidV1(bytes));
    if (rebuilt === bytesToHex(cid.bytes)) return { status: "match", cid };
    return {
      status: "not-checkable",
      cid,
      reason: `The dag-pb CID is not the one ${rebuilt} that 1 MiB raw-leaf chunks give; other import settings need an IPFS node to check.`,
    };
  }
  return {
    status: "not-checkable",
    cid,
    reason:
      cid.codec === 0x70
        ? `A dag-pb CID with the ${cid.hashName} multihash addresses a block graph; checking it needs an IPFS node.`
        : SINGLE_BLOCK_CODECS.has(cid.codec)
          ? `The package does not compute the ${cid.hashName} multihash; checking the CID needs an IPFS node.`
          : `The package does not know the codec ${cid.codecName}; checking the CID needs an IPFS node.`,
  };
}

/**
 * Checks fetched bytes against a version's content hash and CID, by the rule of the contract's
 * integrator guide: hash the bytes as fetched, compare the result with the digest, then check that
 * the bytes are in canonical form, then check the CID. The three answers are separate fields:
 * `digestMatch`, `form` and `cid`. Only verdict `match`, and so `verified`, means the bytes are the
 * published bytes in canonical form and the version's CID addresses them or is absent. A CID the
 * package cannot check gives `cid-unchecked`, and `verified` is false. `contentVerified` is true
 * for the digest and form alone.
 *
 * A JSON Pointer is read from the file after a leading UTF-8 byte order mark, as `tryMembers` and
 * the whole-file check read it.
 *
 * Member checks are opt-in. With `pointer` or `tryMembers`, a JSON member whose canonical form
 * hashes to the digest gives `member-match`, and `digestMatch` stays false. Only that member is
 * verified: a file with a genuine payload and a forged envelope still gives `member-match`, so a
 * caller that shows the envelope's fields must not present them as verified.
 *
 * The third argument may be a JSON Pointer string, the same as `{ pointer }`.
 *
 * Bytes whose digest does not match are still canonicalized, to tell `not-canonical` and
 * `canonical-match` from `mismatch`, and with `tryMembers` each member is tried. For JSON that costs
 * many times the bytes' size in memory. Bytes from a host you do not trust go through
 * `acceptVerified` first, which refuses a mismatch on its hash.
 */
export function verifyBytes(
  fetched: Uint8Array,
  expected: Expected,
  options?: string | VerifyOptions,
): VerifyResult {
  const o: VerifyOptions = typeof options === "string" ? { pointer: options } : (options ?? {});
  const kind = o.kind ?? canonicalizationKind(expected.canonicalizationLiteral, o.aliases);
  const want = expected.digest.toLowerCase();
  const tried: string[] = [];
  const hash = (bytes: Uint8Array): Hex => hashBytes(expected.algorithm, bytes);

  let computedDigest: Hex = "0x";
  let algorithmError: string | undefined;
  try {
    computedDigest = hash(fetched);
  } catch (e) {
    algorithmError = (e as Error).message;
  }
  const digestMatch = computedDigest.toLowerCase() === want;

  const result = (
    verdict: Verdict,
    scope: VerifyScope,
    canonical: CanonicalResult | undefined,
    form: FormCheck,
    error?: string,
  ): VerifyResult => {
    const c = canonical ?? { bytes: new Uint8Array(), alreadyCanonical: false, form };
    const canonicalDigest: Hex = canonical && !algorithmError ? hash(c.bytes) : "0x";
    const whole = scope === "whole";
    return {
      verified: verdict === "match",
      contentVerified: whole && digestMatch && form === "canonical",
      verdict,
      form,
      digestMatch,
      canonicalDigestMatch: canonicalDigest !== "0x" && canonicalDigest.toLowerCase() === want,
      scope,
      computedDigest,
      canonicalDigest,
      expectedDigest: expected.digest,
      algorithm: expected.algorithm,
      kind,
      pairing: algorithmPairing(kind, expected.algorithm),
      canonical: c,
      cid: checkCid(expected.cid, whole ? fetched : c.bytes),
      canonicalCid:
        whole && canonical && !equalBytes(c.bytes, fetched) ? checkCid(expected.cid, c.bytes) : undefined,
      fetchedLength: fetched.length,
      canonicalLength: c.bytes.length,
      pointersTried: tried,
      ...(error === undefined ? {} : { error }),
    };
  };

  if (algorithmError) {
    tried.push(o.pointer ?? "");
    return result("invalid", o.pointer ? "member" : "whole", undefined, "invalid", algorithmError);
  }

  const member = (pointer: string, value: JsonValue): VerifyResult => {
    const bytes = utf8.encode(canonicalizeValue(value));
    const canonical: CanonicalResult = { bytes, pointer, alreadyCanonical: false, form: "not-canonical" };
    const hit = hash(bytes).toLowerCase() === want;
    return result(hit ? "member-match" : "mismatch", "member", canonical, "not-canonical");
  };

  if (o.pointer !== undefined && o.pointer !== "") {
    tried.push(o.pointer);
    if (kind !== "jcs") {
      return result(
        "invalid",
        "member",
        undefined,
        "invalid",
        "a JSON Pointer needs the RFC8785_JCS canonicalization",
      );
    }
    try {
      const value = parseStrictJson(decodeUtf8Strict(withoutBom(fetched)));
      return member(o.pointer, resolvePointer(value, o.pointer));
    } catch (e) {
      return result("invalid", "member", undefined, "invalid", (e as Error).message);
    }
  }

  tried.push("");
  let canonical: CanonicalResult;
  try {
    canonical = canonicalize(kind, fetched);
  } catch (e) {
    // Bytes that hash to the digest but cannot be read under the canonicalization were published
    // that way. They are still not in canonical form, so they are not a match.
    return result(
      digestMatch ? "not-canonical" : "invalid",
      "whole",
      undefined,
      "invalid",
      (e as Error).message,
    );
  }
  if (canonical.form === "unknown") {
    return result(digestMatch ? "unknown-form" : "mismatch", "whole", canonical, "unknown");
  }
  const canonicalMatch = hash(canonical.bytes).toLowerCase() === want;
  if (canonical.form === "canonical") {
    if (digestMatch) {
      const r = result("match", "whole", canonical, "canonical");
      if (r.cid.status === "mismatch" || r.cid.status === "invalid") {
        return { ...r, verdict: "cid-mismatch", verified: false };
      }
      if (r.cid.status === "not-checkable") return { ...r, verdict: "cid-unchecked", verified: false };
      return r;
    }
  } else if (digestMatch) {
    return result("not-canonical", "whole", canonical, "not-canonical");
  } else if (canonicalMatch) {
    return result(
      o.acceptCanonicalForm ? "canonical-match" : "not-canonical",
      "whole",
      canonical,
      "not-canonical",
    );
  }

  const whole = result("mismatch", "whole", canonical, canonical.form);
  if (!o.tryMembers || kind !== "jcs") return whole;
  const parsed = parseStrictJson(decodeUtf8Strict(withoutBom(fetched)));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return whole;
  for (const [key, value] of Object.entries(parsed)) {
    // Only object members are tried: a short scalar, such as a string, is easy to plant in a file
    // next to forged content.
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const pointer = `/${key.replace(/~/g, "~0").replace(/\//g, "~1")}`;
    tried.push(pointer);
    const r = member(pointer, value);
    if (r.verdict === "member-match") return r;
  }
  return { ...whole, pointersTried: tried };
}

/**
 * An `accept` check for `fetchContent` and `fetchFirst` that takes a body only when `verifyBytes`
 * gives it `verified` true, verdict `match`. Any other verdict counts as a failed attempt, with the
 * verdict as its error, and the fetch goes on to the next location. For a record checked by a JSON
 * member (`member-match`), write the check with `verifyBytes` and the member's pointer instead.
 *
 * A body whose digest does not match is refused on its hash alone, with verdict `mismatch`, before
 * anything decodes or parses it, so a host that serves other bytes costs their size and one hash.
 */
export function acceptVerified(
  expected: Expected,
  options: VerifyOptions = {},
): (bytes: Uint8Array, url: string) => string | undefined {
  const want = expected.digest.toLowerCase();
  return (bytes) => {
    // Only a body whose digest matches can be `match`. Canonicalizing JSON costs many times its
    // size in memory, so other bodies never reach verifyBytes.
    let digest: Hex;
    try {
      digest = hashBytes(expected.algorithm, bytes);
    } catch (e) {
      return `verdict invalid: ${(e as Error).message}`;
    }
    if (digest.toLowerCase() !== want)
      return "verdict mismatch: the bytes do not hash to the version's digest";
    const r = verifyBytes(bytes, expected, options);
    return r.verified ? undefined : `verdict ${r.verdict}${r.error ? `: ${r.error}` : ""}`;
  };
}

export function hexOf(bytes: Uint8Array): Hex {
  return bytesToHex(bytes);
}

export function bytesOf(h: Hex): Uint8Array {
  return hexToBytes(h);
}
