/*
 * Reads from Ethereum and IPFS in the browser, for the room that runs #6529
 * from Ethereum and from the Museum's copies: a JSON-RPC `eth_call`, the ABI
 * decoding of a returned `string`, base64 and gzip, and SHA-256. The module
 * has no imports, so a plain script can run the same code against the chain.
 */

/** Bytes over a plain ArrayBuffer, as Web Crypto and Blob accept them. */
export type Bytes = Uint8Array<ArrayBuffer>;

/** 6529's Ethereum JSON-RPC endpoint; it answers POST from any origin. */
const ETHEREUM_RPC = "https://rpc1.6529.io";

/** How long a check waits for every read before it gives up. */
export const CHECK_TIMEOUT_MS = 20_000;

/** Four-byte selectors of the reads the room makes. */
export const SELECTORS = {
  /** `projectScriptByIndex(uint256,uint256)` on the original Art Blocks contract. */
  projectScriptByIndex: "0x8c3c9cdd",
  /** `getDependencyScriptCount(bytes32)` on Art Blocks' DependencyRegistry. */
  getDependencyScriptCount: "0x5668bc5e",
  /** `getDependencyScript(bytes32,uint256)` on Art Blocks' DependencyRegistry. */
  getDependencyScript: "0x518cb3df",
  /** `getTokenHtml(address,uint256)` on Art Blocks' on-chain generator. */
  getTokenHtml: "0x17a85465",
} as const;

/** A read that failed: a bad answer, a malformed value or a failed request. */
export class ChainReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChainReadError";
  }
}

function nibble(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 102) return code - 87;
  if (code >= 65 && code <= 70) return code - 55;
  return -1;
}

/** `0x`-prefixed hex, of even length, as bytes. */
export function hexToBytes(hex: string): Bytes {
  if (!hex.startsWith("0x") || hex.length % 2 !== 0) {
    throw new ChainReadError("Hex must start with 0x and have even length.");
  }
  const bytes = new Uint8Array((hex.length - 2) / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    const high = nibble(hex.charCodeAt(2 + index * 2));
    const low = nibble(hex.charCodeAt(3 + index * 2));
    if (high < 0 || low < 0) {
      throw new ChainReadError(`Not hex at character ${2 + index * 2}.`);
    }
    bytes[index] = high * 16 + low;
  }
  return bytes;
}

/** Bytes as lowercase hex, without a prefix. */
export function bytesToHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

/** One ABI word holding an unsigned integer. */
export function abiUint(value: number | bigint): string {
  const big = BigInt(value);
  if (big < 0n || big >= 2n ** 256n) {
    throw new ChainReadError("A uint256 must be between 0 and 2^256 - 1.");
  }
  return big.toString(16).padStart(64, "0");
}

/** One ABI word holding an address. */
export function abiAddress(address: string): string {
  if (!/^0x[0-9a-fA-F]{40}$/u.test(address)) {
    throw new ChainReadError("An address is 0x and 40 hex digits.");
  }
  return address.slice(2).toLowerCase().padStart(64, "0");
}

/** One ABI word holding short ASCII text as `bytes32`, padded on the right. */
export function abiBytes32Text(text: string): string {
  if (!/^[\x20-\x7e]{0,32}$/u.test(text)) {
    throw new ChainReadError(
      "bytes32 text is up to 32 printable ASCII characters."
    );
  }
  let hex = "";
  for (let index = 0; index < text.length; index += 1) {
    hex += text.charCodeAt(index).toString(16).padStart(2, "0");
  }
  return hex.padEnd(64, "0");
}

/** The word at `offset` as a number, when it is a safe integer. */
function wordAt(data: Uint8Array, offset: number): number {
  if (offset < 0 || offset + 32 > data.length) {
    throw new ChainReadError(`No ABI word at byte ${offset}.`);
  }
  let value = 0n;
  for (let index = offset; index < offset + 32; index += 1) {
    value = (value << 8n) | BigInt(data[index]!);
  }
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new ChainReadError(`ABI word at byte ${offset} is too large.`);
  }
  return Number(value);
}

/** A returned `uint256` that fits a safe integer. */
export function decodeAbiUint(data: Uint8Array): number {
  return wordAt(data, 0);
}

/**
 * A returned `string` or `bytes`: the head word gives the offset of the
 * length word, and the content follows it.
 */
export function decodeAbiBytes(data: Bytes): Bytes {
  const offset = wordAt(data, 0);
  const length = wordAt(data, offset);
  const start = offset + 32;
  if (start + length > data.length) {
    throw new ChainReadError(
      `ABI value of ${length} bytes runs past the ${data.length}-byte answer.`
    );
  }
  return data.slice(start, start + length);
}

/** Several byte arrays as one. */
function concatBytes(parts: readonly Uint8Array[]): Bytes {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const joined = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

const BASE64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_VALUE = new Int16Array(128).fill(-1);
for (let index = 0; index < BASE64.length; index += 1) {
  BASE64_VALUE[BASE64.charCodeAt(index)] = index;
}

/** How many "=" end the text: none, one or two. */
function base64Padding(text: Uint8Array): number {
  let padding = 0;
  if (text.length > 0 && text[text.length - 1] === 61) padding += 1;
  if (text.length > 1 && text[text.length - 2] === 61) padding += 1;
  return padding;
}

/** One base64 letter's six bits; -1 for anything else. */
function base64Sextet(code: number): number {
  return code < 128 ? BASE64_VALUE[code]! : -1;
}

/** The 24 bits of the four letters at `index`; padding counts as zeros. */
function base64Quad(text: Uint8Array, index: number, padding: number): number {
  const last = index + 4 === text.length;
  let quad = 0;
  for (let offset = 0; offset < 4; offset += 1) {
    const code = text[index + offset]!;
    const isPad = code === 61 && last && offset >= 4 - padding;
    const value = isPad ? 0 : base64Sextet(code);
    if (value < 0) {
      throw new ChainReadError(`Not base64 at byte ${index + offset}.`);
    }
    quad = (quad << 6) | value;
  }
  return quad;
}

/**
 * Standard base64, held as ASCII bytes (as the DependencyRegistry returns
 * it), decoded. Padding is required and nothing else is allowed: no
 * whitespace, no URL-safe letters.
 */
export function base64ToBytes(text: Uint8Array): Bytes {
  if (text.length % 4 !== 0) {
    throw new ChainReadError("Base64 length must be a multiple of four.");
  }
  const padding = base64Padding(text);
  const out = new Uint8Array((text.length / 4) * 3 - padding);
  let written = 0;
  for (let index = 0; index < text.length; index += 4) {
    const quad = base64Quad(text, index, padding);
    const triple = [(quad >> 16) & 0xff, (quad >> 8) & 0xff, quad & 0xff];
    for (const byte of triple) {
      if (written < out.length) out[written++] = byte;
    }
  }
  return out;
}

/** Gzip bytes, unzipped with the browser's own DecompressionStream. */
export async function gunzip(bytes: Bytes): Promise<Bytes> {
  const stream = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** A file's length and SHA-256, as lowercase hex. */
export interface Digest {
  readonly bytes: number;
  readonly sha256: string;
}

export async function digestOf(bytes: Bytes): Promise<Digest> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return { bytes: bytes.length, sha256: bytesToHex(new Uint8Array(hash)) };
}

/** Whether two reads hold the same bytes; `unread` when either failed. */
export type Comparison = "same" | "different" | "unread";

export function compareDigests(a: Digest | null, b: Digest | null): Comparison {
  if (a === null || b === null) return "unread";
  return a.bytes === b.bytes && a.sha256 === b.sha256 ? "same" : "different";
}

export interface ReadOptions {
  readonly signal?: AbortSignal;
  readonly rpc?: string;
  readonly fetcher?: typeof fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** `eth_call` at the latest block; the answer's bytes. */
export async function ethCall(
  to: string,
  data: string,
  { signal, rpc = ETHEREUM_RPC, fetcher = fetch }: ReadOptions = {}
): Promise<Bytes> {
  const response = await fetcher(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_call",
      params: [{ to, data }, "latest"],
    }),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: signal ?? null,
  });
  if (!response.ok) {
    throw new ChainReadError(`The RPC answered ${response.status}.`);
  }
  const body: unknown = await response.json();
  if (!isRecord(body) || typeof body["result"] !== "string") {
    const error = isRecord(body) ? body["error"] : undefined;
    const message =
      isRecord(error) && typeof error["message"] === "string"
        ? error["message"]
        : "no result";
    throw new ChainReadError(`eth_call failed: ${message}.`);
  }
  return hexToBytes(body["result"]);
}

/** A file over HTTPS, without cookies or a referrer. */
export async function fetchBytes(
  url: string,
  { signal, fetcher = fetch }: ReadOptions = {}
): Promise<Bytes> {
  const response = await fetcher(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: signal ?? null,
  });
  if (!response.ok) {
    throw new ChainReadError(`${url} answered ${response.status}.`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

/** A project's script, one part, from an Art Blocks core contract. */
export async function readProjectScript(
  contract: string,
  project: number,
  index: number,
  options?: ReadOptions
): Promise<Bytes> {
  const data = `${SELECTORS.projectScriptByIndex}${abiUint(project)}${abiUint(index)}`;
  return decodeAbiBytes(await ethCall(contract, data, options));
}

/** Upper bound on a dependency's chunk count, against a corrupt answer. */
const MAX_DEPENDENCY_CHUNKS = 256;

interface DependencyRead {
  /** How many chunks the registry holds. */
  readonly chunks: number;
  /** The chunks joined: base64 text of gzip, as stored. */
  readonly stored: Bytes;
  /** The script, base64-decoded and unzipped. */
  readonly script: Bytes;
}

/**
 * A library from Art Blocks' DependencyRegistry, stored as chunks of base64
 * text of gzip: every chunk, joined, decoded and unzipped.
 */
export async function readDependencyScript(
  registry: string,
  nameAndVersion: string,
  options?: ReadOptions
): Promise<DependencyRead> {
  const name = abiBytes32Text(nameAndVersion);
  const count = decodeAbiUint(
    await ethCall(
      registry,
      `${SELECTORS.getDependencyScriptCount}${name}`,
      options
    )
  );
  if (count < 1 || count > MAX_DEPENDENCY_CHUNKS) {
    throw new ChainReadError(`The registry holds ${count} chunks.`);
  }
  const parts = await Promise.all(
    Array.from({ length: count }, async (_, index) =>
      decodeAbiBytes(
        await ethCall(
          registry,
          `${SELECTORS.getDependencyScript}${name}${abiUint(index)}`,
          options
        )
      )
    )
  );
  const stored = concatBytes(parts);
  const script = await gunzip(base64ToBytes(stored));
  return { chunks: count, stored, script };
}

/** The page Art Blocks' on-chain generator returns for a token. */
export async function readTokenHtml(
  generator: string,
  contract: string,
  tokenId: number,
  options?: ReadOptions
): Promise<Bytes> {
  const data = `${SELECTORS.getTokenHtml}${abiAddress(contract)}${abiUint(tokenId)}`;
  return decodeAbiBytes(await ethCall(generator, data, options));
}

/** `d6e475f3…0390`: a digest's start and end, for a narrow column. */
export function digestPrefix(sha256: string): string {
  return sha256.length <= 13
    ? sha256
    : `${sha256.slice(0, 8)}…${sha256.slice(-4)}`;
}
