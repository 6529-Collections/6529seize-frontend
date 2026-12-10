import "server-only";

import {
  decodeFunctionData,
  isAddress,
  multicall3Abi,
  zeroAddress,
  type Address,
  type Hex,
} from "viem";

import { getStreamRpcUrl } from "@/config/streamRpcEnv";
import { independentRegistryAbi } from "@/lib/stream/abis";
import { allStreamInstances } from "@/lib/stream/instances";

import { getStreamServerClient } from "./client";

/**
 * The relay behind /api/stream/rpc. It answers the Stream pages' Sepolia
 * reads and nothing else: read methods only; contract calls and log scans
 * only against the instances' own contracts (or tokens their Independent
 * registry lists); log scans in bounded block ranges; capped request and
 * response sizes; one request per call.
 */

/**
 * The read methods the Stream pages send through the relay, and no others.
 * Nothing that sends or signs. Add a method only with the page that needs it.
 */
export const STREAM_RPC_METHODS: readonly string[] = [
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_getLogs",
  "eth_getBlockByNumber",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_gasPrice",
];
const READ_METHODS = new Set(STREAM_RPC_METHODS);

/**
 * A block read by number must lie this close to the head. Viem's receipt wait
 * reads the newest block by number to spot a replaced transaction; every other
 * block read asks for "latest".
 */
const BLOCK_WINDOW_BEHIND = 64n;
const BLOCK_WINDOW_AHEAD = 16n;

/** A request body larger than this is refused (an art upload's eth_call is the largest). */
export const MAX_REQUEST_BYTES = 512 * 1024;
/** An answer larger than this is not relayed. */
export const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
/** The widest log scan, in blocks; the pages scan in windows of 45,000. */
export const MAX_LOG_RANGE = 50_000n;

const MULTICALL3: Address = "0xcA11bde05977b3631167028862bE2a173976CA11";

type RpcId = string | number | null;

export interface StreamRpcRequest {
  readonly id: RpcId;
  readonly method: string;
  readonly params: readonly unknown[];
}

type Parsed =
  | { readonly ok: true; readonly request: StreamRpcRequest }
  | { readonly ok: false; readonly id: RpcId; readonly message: string };

type Refusal = string | null;

function idOf(value: unknown): RpcId {
  return typeof value === "string" || typeof value === "number" ? value : null;
}

/** Every address that appears anywhere in an instance's description, lower-cased. */
function addressesIn(value: unknown, into: Set<string>): void {
  if (typeof value === "string") {
    if (isAddress(value, { strict: false })) into.add(value.toLowerCase());
  } else if (Array.isArray(value)) {
    for (const item of value) addressesIn(item, into);
  } else if (typeof value === "object" && value !== null) {
    for (const item of Object.values(value)) addressesIn(item, into);
  }
}

let knownTargets: ReadonlySet<string> | null = null;

/** The instances' own contracts (and Multicall3), read once from lib/stream/instances. */
function instanceTargets(): ReadonlySet<string> {
  if (!knownTargets) {
    const set = new Set<string>([MULTICALL3.toLowerCase()]);
    for (const instance of allStreamInstances()) addressesIn(instance.sdk, set);
    knownTargets = set;
  }
  return knownTargets;
}

/** Tokens an instance's Independent registry lists, remembered for ten minutes. */
const registryAnswers = new Map<string, { readonly listed: boolean; readonly until: number }>();
const REGISTRY_TTL_MS = 10 * 60_000;
const MAX_REGISTRY_ANSWERS = 2_000;

async function listedByRegistry(target: string): Promise<boolean> {
  const cached = registryAnswers.get(target);
  if (cached && cached.until > Date.now()) return cached.listed;
  let listed = false;
  for (const instance of allStreamInstances()) {
    const registry = instance.sdk.addresses.independentRegistry as Address | undefined;
    if (!registry) continue;
    const template = await getStreamServerClient()
      .readContract({
        address: registry,
        abi: independentRegistryAbi,
        functionName: "templateOf",
        args: [target as Address],
      })
      .catch(() => zeroAddress);
    if (template !== zeroAddress) {
      listed = true;
      break;
    }
  }
  if (registryAnswers.size >= MAX_REGISTRY_ANSWERS) registryAnswers.clear();
  registryAnswers.set(target, { listed, until: Date.now() + REGISTRY_TTL_MS });
  return listed;
}

/** Whether a contract call or log scan may read this address. */
async function isStreamTarget(address: unknown): Promise<boolean> {
  if (typeof address !== "string" || !isAddress(address, { strict: false })) return false;
  const target = address.toLowerCase();
  if (instanceTargets().has(target)) return true;
  return listedByRegistry(target);
}

/**
 * The targets inside a Multicall3 aggregate3 call; every one must itself be a
 * Stream target. Any other Multicall3 function (getEthBalance, aggregate,
 * tryAggregate and the rest) is refused.
 */
function multicallTargets(data: unknown): readonly Address[] | null {
  if (typeof data !== "string" || !data.startsWith("0x")) return null;
  try {
    const decoded = decodeFunctionData({ abi: multicall3Abi, data: data as Hex });
    if (decoded.functionName !== "aggregate3") return null;
    const calls = decoded.args[0];
    if (!Array.isArray(calls)) return null;
    return calls.map((call) => (call as { target: Address }).target);
  } catch {
    return null;
  }
}

async function refuseCall(params: readonly unknown[]): Promise<Refusal> {
  // [call, block tag] only: a third parameter (a state override) could replace a
  // Stream contract's code with the caller's own and run it on our RPC.
  if (params.length > 2) return "A call takes only { to, data } and a block tag; state overrides are refused.";
  if (params.length === 2 && typeof params[1] !== "string") return "A call's block must be a tag or a block number.";
  const raw: unknown = params[0];
  if (typeof raw !== "object" || raw === null) return "A call needs { to, data }.";
  const call = raw as { readonly to?: unknown; readonly data?: unknown; readonly input?: unknown };
  if (!(await isStreamTarget(call.to))) return "The call does not target a 6529 Stream contract.";
  if (typeof call.to === "string" && call.to.toLowerCase() === MULTICALL3.toLowerCase()) {
    const targets = multicallTargets(call.data ?? call.input);
    if (!targets) return "Multicall3 is relayed only for aggregate3 reads.";
    for (const target of targets) {
      // Multicall3 is a Stream target only at the top level: nested, it would relay any call again.
      if (typeof target === "string" && target.toLowerCase() === MULTICALL3.toLowerCase()) {
        return "A multicall may not call Multicall3 again.";
      }
      if (!(await isStreamTarget(target))) return "A call inside the multicall does not target a 6529 Stream contract.";
    }
  }
  return null;
}

function blockOf(value: unknown): bigint | "latest" | null {
  if (value === undefined || value === "latest" || value === "safe" || value === "finalized") return "latest";
  if (typeof value === "string" && /^0x[0-9a-fA-F]{1,16}$/.test(value)) return BigInt(value);
  return null;
}

let headCache: { readonly block: bigint; readonly until: number } | null = null;

async function headBlock(): Promise<bigint> {
  if (headCache && headCache.until > Date.now()) return headCache.block;
  const block = await getStreamServerClient().getBlockNumber();
  headCache = { block, until: Date.now() + 5_000 };
  return block;
}

/** The earliest block any instance starts at; scans before it read nothing of ours. */
function earliestStartBlock(): bigint {
  let earliest: bigint | null = null;
  for (const instance of allStreamInstances()) {
    const start = BigInt(instance.startBlock);
    if (earliest === null || start < earliest) earliest = start;
  }
  return earliest ?? 0n;
}

/** A block read: "latest", or a block number near the head (the 4 MiB answer cap limits the reply). */
async function refuseBlockRead(params: readonly unknown[]): Promise<Refusal> {
  if (params.length > 2) return "A block read takes a block and a transactions flag only.";
  if (params.length === 2 && typeof params[1] !== "boolean") return "A block read's second parameter must be true or false.";
  const tag: unknown = params[0];
  if (tag === "latest") return null;
  if (typeof tag !== "string" || !/^0x[0-9a-fA-F]{1,16}$/.test(tag)) return "A block read must ask for \"latest\" or a block number.";
  const block = BigInt(tag);
  const head = await headBlock();
  if (block < head - BLOCK_WINDOW_BEHIND || block > head + BLOCK_WINDOW_AHEAD) {
    return `A block read must be within ${BLOCK_WINDOW_BEHIND.toString()} blocks of the head.`;
  }
  return null;
}

async function refuseLogScan(params: readonly unknown[]): Promise<Refusal> {
  const raw: unknown = params[0];
  if (typeof raw !== "object" || raw === null) return "A log scan needs a filter.";
  const filter = raw as {
    readonly address?: unknown;
    readonly fromBlock?: unknown;
    readonly toBlock?: unknown;
    readonly blockHash?: unknown;
  };
  if (filter.blockHash !== undefined) return "A log scan must use a block range.";
  const addresses: readonly unknown[] = Array.isArray(filter.address) ? filter.address : [filter.address];
  if (addresses.length === 0 || addresses[0] === undefined) return "A log scan must name its contract address.";
  for (const address of addresses) {
    if (!(await isStreamTarget(address))) return "The log scan does not target a 6529 Stream contract.";
  }
  const from = blockOf(filter.fromBlock);
  const to = blockOf(filter.toBlock);
  if (from === null || to === null || from === "latest") return "A log scan needs a numeric fromBlock.";
  if (from < earliestStartBlock()) return "A log scan cannot start before the instances' first block.";
  const end = to === "latest" ? await headBlock() : to;
  if (end < from) return "A log scan's toBlock is before its fromBlock.";
  if (end - from > MAX_LOG_RANGE) return `A log scan may cover at most ${MAX_LOG_RANGE.toString()} blocks.`;
  return null;
}

/**
 * The request body as text, read no further than MAX_REQUEST_BYTES: a body
 * declaring a larger Content-Length is refused before reading, and a stream
 * that runs past the cap is cancelled there. Null means too large.
 */
export async function readStreamRpcBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_REQUEST_BYTES) return null;
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Parses one JSON-RPC request; arrays (batches), other methods and oversized bodies are refused. */
export function parseStreamRpcRequest(text: string): Parsed {
  if (text.length > MAX_REQUEST_BYTES) return { ok: false, id: null, message: "Request too large." };
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return { ok: false, id: null, message: "Not JSON." };
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return { ok: false, id: null, message: "One JSON-RPC request per call." };
  }
  const { id, method, params } = body as { readonly id?: unknown; readonly method?: unknown; readonly params?: unknown };
  const rpcId = idOf(id);
  if (typeof method !== "string" || !READ_METHODS.has(method)) {
    return { ok: false, id: rpcId, message: "Method not allowed." };
  }
  return { ok: true, request: { id: rpcId, method, params: Array.isArray(params) ? (params as unknown[]) : [] } };
}

/** Why a parsed request may not be relayed, or null when it may. */
export async function refuseStreamRpcRequest(request: StreamRpcRequest): Promise<Refusal> {
  if (request.method === "eth_call") return refuseCall(request.params);
  if (request.method === "eth_getLogs") return refuseLogScan(request.params);
  if (request.method === "eth_getBlockByNumber") return refuseBlockRead(request.params);
  return null;
}

/** A receipt, once mined, never changes: kept so a page waiting on it asks Sepolia once. */
const receipts = new Map<string, unknown>();
const MAX_RECEIPTS = 500;

/** Path segments and query values at least this long may be keys. */
const SECRET_PIECE_MIN = 9;

/**
 * The configured RPC URL's pieces that could identify or unlock it: its host,
 * and every path segment or query value longer than 8 characters. Some
 * providers echo the key alone ("invalid api key …") or the host without a
 * scheme, so these are removed wherever they appear.
 */
function secretPiecesOf(url: string): readonly string[] {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return [];
  }
  const pieces = [parsed.host, ...parsed.pathname.split("/"), ...[...parsed.searchParams.values()]];
  return pieces.filter((piece, index) => (index === 0 ? piece.length > 0 : piece.length >= SECRET_PIECE_MIN));
}

let secretPieces: readonly string[] | null = null;

function upstreamSecrets(): readonly string[] {
  // Longest first, so a piece that contains another is removed whole.
  secretPieces ??= [...secretPiecesOf(getStreamRpcUrl())].sort((a, b) => b.length - a.length);
  return secretPieces;
}

/**
 * Text relayed to the browser, without any URL (http, https, ws, wss) and
 * without any piece of the configured RPC URL: viem error text can carry the
 * upstream URL, and a keyed STREAM_RPC_URL holds its key in the path or query.
 */
function withoutUrls(text: string): string {
  let clean = text.replace(/(?:https?|wss?):\/\/[^\s"'<>]+/gi, "[rpc]");
  for (const piece of upstreamSecrets()) clean = clean.split(piece).join("[rpc]");
  return clean;
}

function errorOf(error: unknown): { readonly code: number; readonly message: string } {
  const { code, details, shortMessage, message } = error as {
    code?: unknown;
    details?: unknown;
    shortMessage?: unknown;
    message?: unknown;
  };
  // The RPC's own words ("insufficient funds…", "execution reverted…") come
  // first, so the page can say why, as it would talking to the RPC directly.
  let text = "Sepolia did not answer.";
  if (typeof details === "string" && details.length > 0) text = details;
  else if (typeof shortMessage === "string") text = shortMessage;
  else if (typeof message === "string") text = message;
  return { code: typeof code === "number" ? code : -32603, message: withoutUrls(text).slice(0, 300) };
}

export async function forwardStreamRpc(request: StreamRpcRequest): Promise<Record<string, unknown>> {
  const receiptKey =
    request.method === "eth_getTransactionReceipt" && typeof request.params[0] === "string"
      ? request.params[0].toLowerCase()
      : null;
  if (receiptKey && receipts.has(receiptKey)) {
    return { jsonrpc: "2.0", id: request.id, result: receipts.get(receiptKey) };
  }
  try {
    const result: unknown = await getStreamServerClient().request({
      method: request.method,
      params: request.params,
    } as never);
    if (JSON.stringify(result ?? null).length > MAX_RESPONSE_BYTES) {
      return { jsonrpc: "2.0", id: request.id, error: { code: -32603, message: "The answer is too large to relay." } };
    }
    if (receiptKey && result !== null) {
      if (receipts.size >= MAX_RECEIPTS) receipts.clear();
      receipts.set(receiptKey, result);
    }
    return { jsonrpc: "2.0", id: request.id, result };
  } catch (error) {
    // Reverts and RPC errors go back as JSON-RPC errors, so viem in the
    // browser decodes them as it would from any RPC.
    const failure = errorOf(error);
    const raw = (error as { cause?: { data?: unknown } }).cause?.data ?? (error as { data?: unknown }).data;
    // Only revert data (a hex string) is relayed; text, objects and arrays could carry the URL.
    const data = typeof raw === "string" && /^0x[0-9a-fA-F]*$/.test(raw) ? raw : undefined;
    return { jsonrpc: "2.0", id: request.id, error: data === undefined ? failure : { ...failure, data } };
  }
}
