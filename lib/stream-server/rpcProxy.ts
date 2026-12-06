import "server-only";

import { getStreamServerClient } from "./client";

/** The read methods a Stream page may ask the server's RPC for. Nothing that sends or signs. */
const READ_METHODS = new Set([
  "eth_chainId",
  "eth_blockNumber",
  "eth_call",
  "eth_estimateGas",
  "eth_getBalance",
  "eth_getCode",
  "eth_getLogs",
  "eth_getBlockByNumber",
  "eth_getBlockByHash",
  "eth_getTransactionByHash",
  "eth_getTransactionReceipt",
  "eth_gasPrice",
  "eth_maxPriorityFeePerGas",
  "eth_feeHistory",
]);

/** A request body larger than this is refused (an SVG upload's eth_call can be large). */
const MAX_BODY_BYTES = 512 * 1024;

type RpcId = string | number | null;

interface StreamRpcRequest {
  readonly id: RpcId;
  readonly method: string;
  readonly params: readonly unknown[];
}

type Parsed =
  | { readonly ok: true; readonly request: StreamRpcRequest }
  | { readonly ok: false; readonly id: RpcId; readonly message: string };

function idOf(value: unknown): RpcId {
  return typeof value === "string" || typeof value === "number" ? value : null;
}

/** A log scan must name the contracts it reads; an open scan of the whole chain is refused. */
function logFilterNamesAddress(params: readonly unknown[]): boolean {
  const filter = params[0];
  if (typeof filter !== "object" || filter === null) return false;
  const address = (filter as { readonly address?: unknown }).address;
  return typeof address === "string" || (Array.isArray(address) && address.length > 0);
}

export function parseStreamRpcRequest(text: string): Parsed {
  if (text.length > MAX_BODY_BYTES) return { ok: false, id: null, message: "Request too large." };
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
  const list = Array.isArray(params) ? (params as unknown[]) : [];
  if (method === "eth_getLogs" && !logFilterNamesAddress(list)) {
    return { ok: false, id: rpcId, message: "A log scan must name its contract address." };
  }
  return { ok: true, request: { id: rpcId, method, params: list } };
}

/** A receipt, once mined, never changes: kept so a page waiting on it asks Sepolia once. */
const receipts = new Map<string, unknown>();
const MAX_RECEIPTS = 500;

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
  return { code: typeof code === "number" ? code : -32603, message: text.slice(0, 300) };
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
    const result = await getStreamServerClient().request({
      method: request.method,
      params: request.params,
    } as never);
    if (receiptKey && (result as unknown) !== null) {
      if (receipts.size >= MAX_RECEIPTS) receipts.clear();
      receipts.set(receiptKey, result);
    }
    return { jsonrpc: "2.0", id: request.id, result };
  } catch (error) {
    // Reverts and RPC errors go back as JSON-RPC errors, so viem in the
    // browser decodes them as it would from any RPC.
    const failure = errorOf(error);
    const data = (error as { cause?: { data?: unknown } }).cause?.data ?? (error as { data?: unknown }).data;
    return { jsonrpc: "2.0", id: request.id, error: data === undefined ? failure : { ...failure, data } };
  }
}
