import "server-only";

import {
  decodeFunctionData,
  isAddress,
  multicall3Abi,
  parseAbi,
  zeroAddress,
  type Abi,
  type Address,
  type Hex,
} from "viem";

import { getStreamRpcUrl } from "@/config/streamRpcEnv";
import { independentDeployerAbi, independentRegistryAbi } from "@/lib/stream/abis";
import { allStreamInstances } from "@/lib/stream/instances";

import { abisForRecordName, LISTED_TOKEN_ABIS, refuseCalldata } from "./callRules";
import { getStreamServerClient } from "./client";

/**
 * The relay behind /api/stream/rpc. It answers the Stream pages' Sepolia
 * reads and nothing else: read methods only; contract calls and log scans
 * only against the instances' own contracts (or tokens their Independent
 * registry lists, or that an instance's deployer made and register would
 * list); log scans in bounded block ranges; capped request and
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
  // components/stream-sepolia/txWait.ts: whether a sent transaction's nonce has been used.
  "eth_getTransactionCount",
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

/**
 * The gas every relayed eth_call runs with, at most (a multicall counts as one
 * call). The heaviest page write on Sepolia r11 is a ContentStore writeChunk
 * at 38,356,636 gas (tx 0x7a7b5cf9…96d7, measured 2026-12-10); an Independent
 * deploy is next at 23,025,286. This bounds what any call, including a
 * receiver's callback, can compute.
 */
export const STREAM_CALL_GAS_CAP = 40_000_000n;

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

let knownTargets: ReadonlyMap<string, readonly Abi[]> | null = null;

/**
 * The instances' own contracts and Multicall3, read once from lib/stream/instances:
 * each instance's `addresses` (the deployment's contracts, from the Stream
 * module to the open gate) and nothing else. The governing multisig is not a
 * target: a Safe's simulateAndRevert would run any code it is given.
 */
function instanceTargets(): ReadonlyMap<string, readonly Abi[]> {
  if (!knownTargets) {
    const map = new Map<string, Abi[]>([[MULTICALL3.toLowerCase(), []]]);
    for (const instance of allStreamInstances()) {
      for (const [name, address] of Object.entries(instance.addresses)) {
        if (typeof address !== "string" || !isAddress(address, { strict: false })) continue;
        const abis = map.get(address.toLowerCase()) ?? [];
        const abi = abisForRecordName(name);
        if (abi && !abis.includes(abi)) abis.push(abi);
        map.set(address.toLowerCase(), abis);
      }
    }
    knownTargets = map;
  }
  return knownTargets;
}

/** The ABIs a Stream target's calldata is checked against: its record name's, or a listed token's. */
function abisAt(address: string): readonly Abi[] {
  return instanceTargets().get(address.toLowerCase()) ?? LISTED_TOKEN_ABIS;
}

/**
 * Independent Stream tokens: a token is one when an instance's Independent
 * registry has a listing for it (listingOf(token).status is not NONE, which
 * also covers a delisted token whose history the pages still read), or when
 * one of the instance's Independent deployers made it (deployed(token)) and it
 * passes the checks register makes before it lists a token, so the create run
 * can read and register a token it has just deployed. The deployers are
 * permissionless, so deployed() alone would admit a token built with a
 * caller-chosen directory, whose code its reads then run.
 *
 * Sources, 6529-stream at 83b9ac91 (the r13 source commit; from 75eb6977,
 * r12's, register's lines and IndependentStreamDeployer.sol are unchanged, and
 * the Status enum and the Listing struct are the same):
 * IIndependentStreamRegistry.sol Status { NONE, ACTIVE, DELISTED } and the
 * Listing struct; IndependentStreamRegistry.sol:530-535 listingOf;
 * IndependentStreamDeployer.sol:24 `deployed`, set by anyone's deploy (lines
 * 50-70); register's checks at IndependentStreamRegistry.sol:298-316.
 *
 * Answers are remembered: a yes for ten minutes, a no for fifteen seconds, so
 * a token deployed a moment ago is found on the next call.
 */
const tokenAnswers = new Map<string, { readonly listed: boolean; readonly until: number }>();
const LISTED_TTL_MS = 10 * 60_000;
const UNLISTED_TTL_MS = 15_000;
const MAX_TOKEN_ANSWERS = 2_000;
const LISTING_NONE = 0;
const LISTING_ACTIVE = 1;
const FORM_ERC721 = 0;
const TEMPLATE_APPROVED = 1;
const INDEPENDENT_DEPLOYER_NAMES = ["independent721Deployer", "independentEditionsDeployer"] as const;
/**
 * The token views register reads: IIndependentStreamMembership.directory and
 * artistId, IStream.facts, IEditions.stream. On a token a Stream deployer made
 * each is an immutable of the deployer's template code.
 */
const freshTokenAbi = parseAbi([
  "function directory() view returns (address)",
  "function artistId() view returns (uint256)",
  "function facts() view returns (address)",
  "function stream() view returns (address)",
]);

/**
 * Whether a token a Stream deployer made passes the checks register makes
 * before it lists a token (IndependentStreamRegistry.sol:298-316):
 * - the deployer's template is APPROVED (:299-301);
 * - the token's directory() is the registry's (:303);
 * - its artist's account is not delisted (:305-306);
 * - a 1/1's facts() is the registry's (:309);
 * - an editions contract's stream() is a 1/1 listed ACTIVE, as an ERC-721,
 *   under the same artist, whose account is not delisted, and with no editions
 *   yet (:311-316).
 * register's other checks are the consent signature and its deadline.
 */
async function passesRegisterChecks(
  registry: Address,
  deployerName: (typeof INDEPENDENT_DEPLOYER_NAMES)[number],
  deployer: Address,
  token: Address
): Promise<boolean> {
  const client = getStreamServerClient();
  const [template, directory, tokenDirectory, artistId] = await Promise.all([
    client.readContract({
      address: registry,
      abi: independentRegistryAbi,
      functionName: "templateOf",
      args: [deployer],
    }),
    client.readContract({ address: registry, abi: independentRegistryAbi, functionName: "directory" }),
    client.readContract({ address: token, abi: freshTokenAbi, functionName: "directory" }),
    client.readContract({ address: token, abi: freshTokenAbi, functionName: "artistId" }),
  ]);
  if (template.status !== TEMPLATE_APPROVED) return false;
  if (directory.toLowerCase() !== tokenDirectory.toLowerCase()) return false;
  const delisted = await client.readContract({
    address: registry,
    abi: independentRegistryAbi,
    functionName: "isAccountDelisted",
    args: [artistId],
  });
  if (delisted) return false;
  if (deployerName === "independent721Deployer") {
    const [facts, tokenFacts] = await Promise.all([
      client.readContract({ address: registry, abi: independentRegistryAbi, functionName: "facts" }),
      client.readContract({ address: token, abi: freshTokenAbi, functionName: "facts" }),
    ]);
    return facts.toLowerCase() === tokenFacts.toLowerCase();
  }
  const partner = await client.readContract({ address: token, abi: freshTokenAbi, functionName: "stream" });
  const listing = await client.readContract({
    address: registry,
    abi: independentRegistryAbi,
    functionName: "listingOf",
    args: [partner],
  });
  // The partner's account is the token's (same artistId), read above.
  return (
    listing.status === LISTING_ACTIVE &&
    listing.form === FORM_ERC721 &&
    listing.artistId === artistId &&
    listing.partner.toLowerCase() === zeroAddress
  );
}

async function listedInInstance(
  instance: ReturnType<typeof allStreamInstances>[number],
  target: Address
): Promise<boolean> {
  const client = getStreamServerClient();
  const registry = instance.sdk.addresses.independentRegistry as Address | undefined;
  const reads: Promise<boolean>[] = [];
  if (registry) {
    reads.push(
      client
        .readContract({ address: registry, abi: independentRegistryAbi, functionName: "listingOf", args: [target] })
        .then((listing) => listing.status !== LISTING_NONE)
    );
  }
  for (const name of INDEPENDENT_DEPLOYER_NAMES) {
    // An older instance's record may lack a deployer.
    const deployer: unknown = instance.addresses[name];
    if (!registry || typeof deployer !== "string" || !isAddress(deployer, { strict: false })) continue;
    reads.push(
      client
        .readContract({ address: deployer, abi: independentDeployerAbi, functionName: "deployed", args: [target] })
        .then((deployed) => deployed && passesRegisterChecks(registry, name, deployer, target))
    );
  }
  // A failed read counts as no: the token is refused, never let through.
  const answers = await Promise.all(reads.map((read) => read.catch(() => false)));
  return answers.includes(true);
}

async function isIndependentToken(target: string): Promise<boolean> {
  const cached = tokenAnswers.get(target);
  if (cached && cached.until > Date.now()) return cached.listed;
  let listed = false;
  for (const instance of allStreamInstances()) {
    if (await listedInInstance(instance, target as Address)) {
      listed = true;
      break;
    }
  }
  if (tokenAnswers.size >= MAX_TOKEN_ANSWERS) tokenAnswers.clear();
  tokenAnswers.set(target, { listed, until: Date.now() + (listed ? LISTED_TTL_MS : UNLISTED_TTL_MS) });
  return listed;
}

/** Whether a contract call or log scan may read this address. */
async function isStreamTarget(address: unknown): Promise<boolean> {
  if (typeof address !== "string" || !isAddress(address, { strict: false })) return false;
  const target = address.toLowerCase();
  if (instanceTargets().has(target)) return true;
  return isIndependentToken(target);
}

/** A Stream contract a call's argument may name: a Stream target other than Multicall3. */
async function isStreamContract(address: unknown): Promise<boolean> {
  if (typeof address === "string" && address.toLowerCase() === MULTICALL3.toLowerCase()) return false;
  return isStreamTarget(address);
}

/**
 * The calls inside a Multicall3 aggregate3 call; every one must itself be a
 * Stream read, or one of a create run's calls (callRules' BATCHED_WRITES).
 * Viem's multicall3Abi decodes only aggregate3, getEthBalance
 * and getCurrentBlockTimestamp; the last two carry no call list, and any other
 * selector does not decode, so both are refused.
 */
function multicallCalls(data: unknown): readonly { readonly target: unknown; readonly callData: unknown }[] | null {
  if (typeof data !== "string" || !data.startsWith("0x")) return null;
  try {
    const decoded = decodeFunctionData({ abi: multicall3Abi, data: data as Hex });
    // getCurrentBlockTimestamp has no inputs and decodes with no args at run time.
    const calls: unknown = (decoded.args as readonly unknown[] | undefined)?.[0];
    if (!Array.isArray(calls)) return null;
    return calls.map((call) => {
      const { target, callData } = call as { readonly target?: unknown; readonly callData?: unknown };
      return { target, callData };
    });
  } catch {
    return null;
  }
}

/** The fields of an eth_call object that are checked and relayed; every other field is dropped. */
interface CheckedCall {
  readonly to?: string;
  readonly data?: string;
  readonly from?: string;
  readonly value?: string;
  readonly gas?: string;
}

const HEX_DIGITS = /^0x[0-9a-fA-F]*$/;
const HEX_QUANTITY = /^0x[0-9a-fA-F]{1,64}$/;

/** Whole bytes of hex: 0x, then an even number of hex digits. */
function isHexData(value: string): boolean {
  return value.length % 2 === 0 && HEX_DIGITS.test(value);
}

function isHexQuantity(value: unknown): boolean {
  return value === undefined || (typeof value === "string" && HEX_QUANTITY.test(value));
}

/**
 * The call object that goes upstream, rebuilt from the fields checked here, or
 * why it is refused. `input` is accepted only as the same bytes as `data`, or
 * in its place: an RPC given both runs `input`, so a different `input` would
 * run calldata nobody checked.
 */
function checkedCall(raw: unknown): CheckedCall | string {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return "A call needs { to, data }.";
  const fields = raw as Readonly<Record<string, unknown>>;
  const problem = callFieldProblem(fields);
  if (problem) return problem;
  const { to, data, input, from, value, gas } = fields;
  const calldata = data ?? input;
  const checked: { to?: string; data?: string; from?: string; value?: string; gas?: string } = {};
  if (typeof to === "string") checked.to = to;
  if (typeof calldata === "string") checked.data = calldata;
  if (typeof from === "string") checked.from = from;
  if (typeof value === "string") checked.value = value;
  // Every call goes up with a gas limit, the caller's own if lower than the cap.
  const capped = typeof gas === "string" && BigInt(gas) < STREAM_CALL_GAS_CAP ? BigInt(gas) : STREAM_CALL_GAS_CAP;
  checked.gas = `0x${capped.toString(16)}`;
  return checked;
}

/** Why a call object's fields are refused, or null when they pass. */
function callFieldProblem({ data, input, from, value, gas }: Readonly<Record<string, unknown>>): string | null {
  if (input !== undefined && data !== undefined) {
    const same = typeof input === "string" && typeof data === "string" && input.toLowerCase() === data.toLowerCase();
    if (!same) return "A call's input must be the same as its data.";
  }
  const calldata = data ?? input;
  if (calldata !== undefined && (typeof calldata !== "string" || !isHexData(calldata))) {
    return "A call's data must be hex bytes.";
  }
  if (from !== undefined && (typeof from !== "string" || !isAddress(from, { strict: false }))) {
    return "A call's from must be an address.";
  }
  if (!isHexQuantity(value) || !isHexQuantity(gas)) return "A call's value and gas must be hex quantities.";
  return null;
}

async function refuseCall(params: readonly unknown[]): Promise<Refusal> {
  // [call, block tag] only: a third parameter (a state override) could replace a
  // Stream contract's code with the caller's own and run it on our RPC.
  if (params.length > 2) return "A call takes only { to, data } and a block tag; state overrides are refused.";
  const blockRefusal = await refuseCallBlock(params[1]);
  if (blockRefusal) return blockRefusal;
  const call = checkedCall(params[0]);
  if (typeof call === "string") return call;
  if (!(await isStreamTarget(call.to))) return "The call does not target a 6529 Stream contract.";
  if (call.to?.toLowerCase() !== MULTICALL3.toLowerCase()) {
    return refuseCalldata(abisAt(call.to ?? ""), call.data, false, isStreamContract, call.from);
  }
  const calls = multicallCalls(call.data);
  if (!calls) return "Multicall3 is relayed only for aggregate3.";
  for (const { target, callData } of calls) {
    // Multicall3 is a Stream target only at the top level: nested, it would relay any call again.
    if (typeof target === "string" && target.toLowerCase() === MULTICALL3.toLowerCase()) {
      return "A multicall may not call Multicall3 again.";
    }
    if (!(await isStreamTarget(target))) return "A call inside the multicall does not target a 6529 Stream contract.";
    const refusal = await refuseCalldata(abisAt(target as string), callData as string | undefined, true, isStreamContract);
    if (refusal) return `Inside the multicall: ${refusal}`;
  }
  return null;
}

/**
 * A call's block: "latest" (or none), or a block number from the instances'
 * first block to just past the head, the rule a block read follows ahead.
 * "earliest", "pending", other tags and EIP-1898 objects (a block hash) are
 * refused. The pages read "latest", and re-simulate a sent transaction at its
 * receipt's block.
 */
async function refuseCallBlock(block: unknown): Promise<Refusal> {
  if (block === undefined || block === "latest") return null;
  if (typeof block !== "string" || !/^0x[0-9a-fA-F]{1,16}$/.test(block)) {
    return "A call's block must be \"latest\" or a block number.";
  }
  const number = BigInt(block);
  if (number < earliestStartBlock()) return "A call cannot read before the instances' first block.";
  if (number > (await headBlock()) + BLOCK_WINDOW_AHEAD) return "A call's block is too far past the head.";
  return null;
}

/** A nonce read: one account's confirmed transaction count, at "latest" only. */
function refuseNonceRead(params: readonly unknown[]): Refusal {
  const [account, block] = params;
  if (params.length > 2 || typeof account !== "string" || !isAddress(account, { strict: false })) {
    return "A nonce read takes an address and a block tag.";
  }
  return block === undefined || block === "latest" ? null : "A nonce read must ask for \"latest\".";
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
  if (request.method === "eth_getTransactionCount") return refuseNonceRead(request.params);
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

/** The parameters sent upstream: an eth_call goes as the call object rebuilt from its checked fields. */
function relayedParams(request: StreamRpcRequest): readonly unknown[] {
  if (request.method !== "eth_call") return request.params;
  const call = checkedCall(request.params[0]);
  if (typeof call === "string") throw new TypeError(call);
  return [call, ...request.params.slice(1)];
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
      params: relayedParams(request),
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
    // Only revert data (a hex string, within the answer cap) is relayed; text,
    // objects and arrays could carry the URL.
    const data =
      typeof raw === "string" && raw.length <= MAX_RESPONSE_BYTES && /^0x[0-9a-fA-F]*$/.test(raw) ? raw : undefined;
    return { jsonrpc: "2.0", id: request.id, error: data === undefined ? failure : { ...failure, data } };
  }
}
