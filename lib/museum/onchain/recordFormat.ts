import type { OnchainMuseumRecord } from "./museum";
import { asRecord, museumExt } from "./fields";

/**
 * Pure parsers for values the record pages show in reading form: chain
 * identifiers, dates, file facts and a decision's machine-assembled
 * statement. They return parts, not copy; the route words them.
 */

/** A CAIP-19 asset ID, such as `eip155:1/erc721:0x…/100000031`. */
export interface Caip19Asset {
  readonly namespace: string;
  readonly chainId: string;
  readonly assetNamespace: string;
  readonly contract: string;
  readonly tokenId: string | null;
}

const CAIP_CHAIN = /^([-a-z0-9]{3,8}):([-_a-zA-Z0-9]{1,32})$/u;
const CAIP_ASSET = /^([-a-z0-9]{3,8}):([-.%a-zA-Z0-9]{1,128})$/u;
const CAIP_TOKEN = /^[-.%a-zA-Z0-9]{1,78}$/u;

export function parseCaip19(value: unknown): Caip19Asset | null {
  if (typeof value !== "string") return null;
  const [chainPart = "", assetPart = "", tokenId, ...extra] = value.split("/");
  const chain = CAIP_CHAIN.exec(chainPart);
  const asset = CAIP_ASSET.exec(assetPart);
  if (
    chain === null ||
    asset === null ||
    extra.length > 0 ||
    (tokenId !== undefined && !CAIP_TOKEN.test(tokenId))
  ) {
    return null;
  }
  return {
    namespace: chain[1] ?? "",
    chainId: chain[2] ?? "",
    assetNamespace: asset[1] ?? "",
    contract: asset[2] ?? "",
    tokenId: tokenId ?? null,
  };
}

/** A CAIP-10 account ID, such as `eip155:11155111:0x…`. */
export interface Caip10Account {
  readonly namespace: string;
  readonly chainId: string;
  readonly address: string;
}

const CAIP10 =
  /^([-a-z0-9]{3,8}):([-_a-zA-Z0-9]{1,32}):([-.%a-zA-Z0-9]{1,128})$/u;

export function parseCaip10(value: unknown): Caip10Account | null {
  if (typeof value !== "string") return null;
  const match = CAIP10.exec(value);
  if (match === null) return null;
  const [, namespace, chainId, address] = match;
  return {
    namespace: namespace ?? "",
    chainId: chainId ?? "",
    address: address ?? "",
  };
}

/** A long hex value cut to its first four and last four digits. */
export function shortHex(value: string): string {
  return /^0x[0-9a-fA-F]{12,}$/u.test(value)
    ? `${value.slice(0, 6)}…${value.slice(-4)}`
    : value;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u;
const ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}[\d:.]*(?:Z|[+-]\d{2}:\d{2})$/u;

/** Whether a value is an ISO 8601 date or instant a page can format. */
export function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    (ISO_DAY.test(value) || ISO_INSTANT.test(value)) &&
    !Number.isNaN(Date.parse(value))
  );
}

export type MediaKind =
  | "image"
  | "video"
  | "audio"
  | "text"
  | "model"
  | "font"
  | "data"
  | "webPage"
  | "file";

export interface MediaTypeParts {
  readonly kind: MediaKind;
  /** The file format's common name, such as `WebP` or `Markdown`. */
  readonly format: string;
}

const FORMAT_NAMES: Readonly<Record<string, string>> = {
  webp: "WebP",
  png: "PNG",
  jpeg: "JPEG",
  jpg: "JPEG",
  gif: "GIF",
  avif: "AVIF",
  tiff: "TIFF",
  svg: "SVG",
  mp4: "MP4",
  webm: "WebM",
  quicktime: "QuickTime",
  mpeg: "MPEG",
  ogg: "Ogg",
  wav: "WAV",
  markdown: "Markdown",
  plain: "plain text",
  html: "HTML",
  json: "JSON",
  pdf: "PDF",
  zip: "ZIP",
  gltf: "glTF",
  "gltf-binary": "glTF",
};

/** `image/webp` as a kind and a format name; null when it is not a media type. */
export function mediaTypeParts(mediaType: unknown): MediaTypeParts | null {
  if (typeof mediaType !== "string") return null;
  const match = /^([a-z]+)\/([-.+a-z0-9]+)$/iu.exec(mediaType.trim());
  if (match === null) return null;
  const top = (match[1] ?? "").toLowerCase();
  const subtype = (match[2] ?? "").toLowerCase();
  const base = subtype.replace(/^(?:x-|vnd\.)/u, "").split("+")[0] ?? "";
  const format = FORMAT_NAMES[base] ?? base.toUpperCase();
  if (subtype === "html") return { kind: "webPage", format };
  if (top === "application" && (base === "json" || subtype.endsWith("+json")))
    return { kind: "data", format: FORMAT_NAMES["json"] ?? "JSON" };
  const kinds: Readonly<Record<string, MediaKind>> = {
    image: "image",
    video: "video",
    audio: "audio",
    text: "text",
    model: "model",
    font: "font",
  };
  return { kind: kinds[top] ?? "file", format };
}

export interface ByteSize {
  readonly unit: "bytes" | "KB" | "MB" | "GB";
  readonly value: number;
  readonly fractionDigits: number;
}

/** A byte count in the largest binary unit it fills, rounded for reading. */
export function byteSize(bytes: number): ByteSize {
  const units = ["KB", "MB", "GB"] as const;
  if (!Number.isFinite(bytes) || bytes < 1024) {
    return { unit: "bytes", value: Math.max(0, bytes), fractionDigits: 0 };
  }
  let value = bytes;
  let unit: ByteSize["unit"] = "KB";
  for (const next of units) {
    value /= 1024;
    unit = next;
    if (value < 1024) break;
  }
  return { unit, value, fractionDigits: unit === "KB" ? 0 : 1 };
}

/** The first letter capitalized when a stored fragment starts in lower case. */
export function sentenceStart(text: string): string {
  const first = text.charAt(0);
  return /^\p{Ll}$/u.test(first)
    ? first.toLocaleUpperCase("en") + text.slice(1)
    : text;
}

/** A snake_case code as words: `pass_with_conditions` is "pass with conditions". */
export function codeWords(code: string): string {
  return code.replaceAll("_", " ").trim();
}

/**
 * A stored value in reading form: a code such as `WINNER` or
 * `pass_with_conditions` (alone, or leading a sentence before a colon) as
 * words in sentence case; any other text with its first letter capitalized.
 */
export function valueWords(value: string): string {
  const text = value.trim();
  const colon = text.indexOf(":");
  const code = colon === -1 ? text : text.slice(0, colon);
  const rest = colon === -1 ? "" : text.slice(colon);
  const isCode =
    /^[A-Za-z0-9]+$/u.test(code.replaceAll("_", "")) &&
    !/^_|_$|__/u.test(code) &&
    (code.includes("_") || /^[A-Z0-9]+$/u.test(code) || rest === "");
  if (!isCode) return sentenceStart(text);
  const words = /^[A-Z0-9_]+$/u.test(code)
    ? codeWords(code).toLocaleLowerCase("en")
    : codeWords(code);
  return sentenceStart(words) + rest;
}

/** `PRV_PROFILE_V1.1` as `1.1`. */
export function profileVersionNumber(literal: unknown): string | null {
  if (typeof literal !== "string") return null;
  const version = /^PRV_PROFILE_V([\d.]+)$/u.exec(literal)?.[1];
  const valid = version?.split(".").every((part) => /^\d+$/u.test(part));
  return valid === true && version !== undefined ? version : null;
}

export interface AccessionStatement {
  readonly accession: string;
  readonly count: number;
  readonly objects: readonly string[];
  readonly institution: string;
  readonly method: string;
  readonly acceptedAt: string;
}

const ACCESSION_STATEMENT =
  /^Accession (\S+): (\d+) objects? \(([^)]*)\) accessioned by (.+?); acquisition method: ([^;]+); acceptance date: (\S+?)\.?$/u;

/**
 * The parts of a statement the Museum's tooling assembles for an accession
 * decision: "Accession A: N objects (…) accessioned by I; acquisition
 * method: M; acceptance date: D." Null for any other wording, which is
 * shown as stored.
 */
export function parseAccessionStatement(
  text: string | null
): AccessionStatement | null {
  const match = ACCESSION_STATEMENT.exec(text?.trim() ?? "");
  if (match === null) return null;
  const [, accession, count, list, institution, method, acceptedAt] = match;
  const objects = (list ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "");
  if (!isIsoDate(acceptedAt) || objects.length !== Number(count)) return null;
  return {
    accession: accession ?? "",
    count: Number(count),
    objects,
    institution: institution ?? "",
    method: (method ?? "").trim(),
    acceptedAt,
  };
}

export type IdRange =
  | { readonly kind: "single"; readonly id: string }
  /** `last` is the part after the shared prefix, such as `.07`. */
  | { readonly kind: "range"; readonly first: string; readonly last: string }
  | { readonly kind: "list"; readonly ids: readonly string[] };

/**
 * Consecutive IDs that differ only in a final number of fixed width, such as
 * 6529NM.2026.001.01 to 6529NM.2026.001.07, as a range; anything else as a
 * list.
 */
export function compactIdRange(ids: readonly string[]): IdRange | null {
  const [first] = ids;
  if (first === undefined) return null;
  if (ids.length === 1) return { kind: "single", id: first };
  const parts = ids.map((id) => /^(.*?)(\d+)$/u.exec(id));
  const prefix = parts[0]?.[1];
  const width = parts[0]?.[2]?.length;
  const consecutive = parts.every(
    (part, index) =>
      part !== null &&
      part[1] === prefix &&
      part[2]?.length === width &&
      Number(part[2]) === Number(parts[0]?.[2]) + index
  );
  if (!consecutive || prefix === undefined) return { kind: "list", ids };
  const lastId = ids.at(-1) ?? first;
  const separator = /[.\-/]$/u.exec(prefix)?.[0] ?? "";
  return {
    kind: "range",
    first,
    last: `${separator}${lastId.slice(prefix.length)}`,
  };
}

/** An https URL's host, for a link's text; null for anything else. */
export function httpsHost(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("https://")) return null;
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

/**
 * Uses the Museum's rights record refuses, in its order: the grants its
 * `ext` lists with the status `denied`. A display detail; the rights
 * statement itself stays the record of what is permitted.
 */
export function refusedUses(record: OnchainMuseumRecord): string[] {
  const grants = asRecord(museumExt(record)?.["grants"]);
  if (grants === null) return [];
  return Object.entries(grants)
    .filter(([, grant]) => asRecord(grant)?.["grant_status"] === "denied")
    .map(([use]) => use);
}

/** The `ext` media profile of a digital object, a display detail. */
export function mediaProfile(
  record: OnchainMuseumRecord
): Readonly<Record<string, unknown>> | null {
  return asRecord(asRecord(museumExt(record)?.["profile"])?.["media"]);
}

/** SHA-256 digests (bare lower-case hex) of the files `body.media` names. */
export function publishedFileDigests(media: unknown): string[] {
  return (Array.isArray(media) ? media : [])
    .map((item) => asRecord(asRecord(item)?.["content"])?.["sha256"])
    .filter((digest): digest is string => typeof digest === "string")
    .map((digest) => digest.replace(/^0x/u, "").toLowerCase());
}
