import {
  ChainMismatchError, ContractFunctionExecutionError, keccak256, toHex, TransactionExecutionError,
  type Address, type Hex, type TransactionReceipt,
} from "viem";

import { hasCanonicalBlock } from "@/lib/stream/receiptBlock";
import { callDigest, requestDigest } from "@/lib/stream/streamTx";
import { getStreamClient, STREAM_CHAIN } from "@/lib/stream/clientSource";

import { sendStreamTx, StreamTxError, type TxRequest } from "./sendStreamTx";
import type { Replacement } from "./txWait";

type Send = Parameters<typeof sendStreamTx>[0];

interface Run {
  readonly instance: Address;
  readonly calls: readonly string[] | undefined;
  readonly checkWallet: () => void;
}

interface Attempt {
  readonly digest: Hex;
  readonly hash?: Hex | undefined;
  /** A terminal replacement holds the same nonce as the original request. */
  readonly replacedNonce?: number;
  /** A hint only. Until verified, the explorer link stays on the original. */
  readonly candidate?: { readonly hash: Hex; readonly nonce: number; readonly repriced: boolean };
}

// The UI creates one master and one editions contract per artist. A fresh
// salt or signature must not make a second attempt look like a new operation.
function identity(request: TxRequest, digest: Hex): string {
  const target = request.address.toLowerCase();
  switch (request.functionName) {
    case "deploy":
      return "deploy:" + target;
    case "register":
      return "list:" + target + ":" + String(request.args?.[0]).toLowerCase();
    case "registerPackage":
      return "register:" + String(request.args?.[0]);
    case "acceptPackage":
      return "accept:" + String(request.args?.[0]);
    default:
      return digest;
  }
}

function isHash(value: unknown): value is Hex {
  return typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);
}

function validNonce(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function checked(value: unknown): Attempt {
  if (typeof value !== "object" || !value || !("digest" in value) || !isHash(value.digest)) throw new StreamTxError("retryStorage");
  if (!("hash" in value)) {
    if ("candidate" in value || "replacedNonce" in value) throw new StreamTxError("retryStorage");
    return { digest: value.digest };
  }
  if (!isHash(value.hash)) throw new StreamTxError("retryStorage");
  if ("candidate" in value) {
    const c = value.candidate;
    if (
      "replacedNonce" in value || c === null || typeof c !== "object" ||
      !("hash" in c) || !isHash(c.hash) || c.hash === value.hash ||
      !("nonce" in c) || !validNonce(c.nonce) ||
      !("repriced" in c) || typeof c.repriced !== "boolean"
    ) throw new StreamTxError("retryStorage");
    return { digest: value.digest, hash: value.hash, candidate: { hash: c.hash, nonce: c.nonce, repriced: c.repriced } };
  }
  if (!("replacedNonce" in value)) return { digest: value.digest, hash: value.hash };
  const nonce = value.replacedNonce;
  if (!validNonce(nonce)) throw new StreamTxError("retryStorage");
  return { digest: value.digest, hash: value.hash, replacedNonce: nonce };
}

// The RPC relay can retain orphaned receipts. Require the live transaction,
// not a nonce change, before considering a failed attempt retryable.
async function status(account: Address, attempt: Attempt, receipt?: TransactionReceipt) {
  const { hash, digest } = attempt;
  if (!hash) return null;
  const client = getStreamClient();
  const [chain, tx, result] = await Promise.all([
    client.getChainId(),
    client.getTransaction({ hash }),
    receipt ?? client.getTransactionReceipt({ hash }),
  ]);
  if (
    chain !== STREAM_CHAIN.id || tx.chainId !== chain || tx.hash !== hash ||
    tx.from.toLowerCase() !== account.toLowerCase() || !tx.to ||
    callDigest(tx.to, tx.value, tx.input) !== digest ||
    result.transactionHash !== hash || !isHash(result.blockHash) ||
    tx.blockHash !== result.blockHash || typeof result.blockNumber !== "bigint" || tx.blockNumber !== result.blockNumber ||
    result.from.toLowerCase() !== account.toLowerCase() || result.to?.toLowerCase() !== tx.to.toLowerCase()
  ) return null;
  // Recheck every fresh result and every outcome that could permit another prompt.
  // A previously successful original always blocks a retry, even outside the relay window.
  const needsBlock = receipt !== undefined || result.status !== "success" || attempt.replacedNonce !== undefined;
  if (needsBlock && !(await hasCanonicalBlock(client, result))) return null;
  if (attempt.replacedNonce !== undefined) {
    if (tx.nonce !== attempt.replacedNonce) return null;
    if (result.status === "success" && tx.input === "0x" && tx.value === 0n && tx.from.toLowerCase() === tx.to.toLowerCase()) {
      return { outcome: "cancelled", receipt: result };
    }
  }
  // A relay response can be incomplete even when the client type is narrow.
  const outcome: unknown = result.status;
  return outcome === "success" || outcome === "reverted" ? { outcome, receipt: result } : null;
}

function storage<T>(operation: () => T): T {
  try {
    return operation();
  } catch {
    throw new StreamTxError("retryStorage");
  }
}

function read(key: string): Record<string, Attempt> {
  const raw = localStorage.getItem(key);
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || !parsed || Array.isArray(parsed)) throw new StreamTxError("retryStorage");
  return Object.fromEntries(Object.entries(parsed).map(([id, attempt]) => [id, checked(attempt)]));
}

function rejected(error: unknown): boolean {
  let current = error;
  for (let i = 0; i < 8 && current !== null && typeof current === "object"; i++) {
    if ("code" in current && current.code === 4001) return true;
    current = "cause" in current ? current.cause : null;
  }
  return false;
}

// getConnectorClient fails before invoking the wallet. Never release a
// reservation for a provider error, a wrapped transport error or a stale nonce.
async function connectorRefused(error: unknown): Promise<boolean> {
  if (!(error instanceof Error)) return false;
  try {
    const core = await import("@wagmi/core");
    return (
      error instanceof core.ConnectorNotConnectedError ||
      error instanceof core.ConnectorUnavailableReconnectingError ||
      error instanceof core.ConnectorAccountNotFoundError ||
      error instanceof core.ConnectorChainMismatchError
    );
  } catch {
    return false;
  }
}

async function candidateProof(attempt: Attempt): Promise<Attempt> {
  const candidate = attempt.candidate;
  if (!candidate) return attempt;
  const { hash, nonce, repriced } = candidate;
  if (repriced) return { hash, digest: attempt.digest, replacedNonce: nonce };
  const tx = await getStreamClient().getTransaction({ hash });
  if (!tx.to) throw new StreamTxError("creationUnknown", attempt.hash);
  return { hash, digest: callDigest(tx.to, tx.value, tx.input), replacedNonce: nonce };
}

async function checkPrior(account: Address, attempts: readonly Attempt[]) {
  const verified: TransactionReceipt[] = [];
  const seen = new Set<Hex>();
  for (const attempt of attempts) {
    if (attempt.hash && seen.has(attempt.hash)) continue;
    if (attempt.hash) seen.add(attempt.hash);
    const proof = await candidateProof(attempt).catch(() => null);
    if (!proof) throw new StreamTxError("creationUnknown", attempt.hash);
    const result = await status(account, proof).catch(() => null);
    if (result?.outcome === "success" && (!attempt.candidate || attempt.candidate.repriced)) throw new StreamTxError("batchStale", proof.hash);
    if (result?.outcome !== "reverted" && result?.outcome !== "cancelled") throw new StreamTxError("creationUnknown", attempt.hash);
    verified.push(result.receipt);
  }
  return verified;
}

async function guarded(args: Send, run: Run, key: string): Promise<TransactionReceipt> {
  run.checkWallet();
  const digest = requestDigest(args.request);
  const calls = run.calls && run.calls.length > 0 ? run.calls : [identity(args.request, digest)];
  const ids = calls.map((call) => keccak256(toHex(call)));
  if (new Set(ids).size !== ids.length) throw new StreamTxError("notSent");
  const entries = storage(() => read(key));
  const verified = await checkPrior(args.account, ids.flatMap((id) => entries[id] ? [entries[id]] : []));

  const previous = { ...entries };
  function save(attempt?: Attempt) {
    storage(() => {
      for (const id of ids) {
        if (attempt) entries[id] = attempt;
        else if (previous[id]) entries[id] = previous[id];
        else delete entries[id];
      }
      // One atomic write for every call, including partially overlapping batches.
      const payload = JSON.stringify(entries);
      localStorage.setItem(key, payload);
      if (localStorage.getItem(key) !== payload) throw new StreamTxError("retryStorage");
    });
  }

  let submitted: Hex | undefined;
  const progress = { displaced: false };
  function originalNonce(replacement: Replacement | undefined, hash: Hex): number | null {
    const original = replacement?.replacedTransaction;
    if (!original?.to || original.hash !== submitted || hash === submitted || !isHash(hash) ||
      replacement?.transaction.hash !== hash || original.chainId !== STREAM_CHAIN.id ||
      original.from.toLowerCase() !== args.account.toLowerCase() ||
      callDigest(original.to, original.value, original.input) !== digest ||
      !validNonce(original.nonce)) return null;
    return original.nonce;
  }
  try {
    return await sendStreamTx({
      ...args,
      writeContractAsync: async (parameters) => {
        if (await getStreamClient().getChainId() !== STREAM_CHAIN.id) throw new StreamTxError("chain");
        // Simulation, fees and nonce reads can outlive the block authorizing a retry.
        await Promise.all(verified.map(async (result) => {
          if (!(await hasCanonicalBlock(getStreamClient(), result))) throw new StreamTxError("creationUnknown", result.transactionHash);
        }));
        run.checkWallet();
        save({ digest });
        try {
          submitted = await args.writeContractAsync(parameters);
        } catch (error) {
          // viem assertCurrentChain failed before sending. A transport error
          // or a similarly named error from the provider is still ambiguous.
          if (error instanceof ContractFunctionExecutionError &&
            error.cause instanceof TransactionExecutionError && error.cause.cause instanceof ChainMismatchError) {
            save();
            throw new StreamTxError("chain");
          }
          const refused = rejected(error);
          if (!refused && !(await connectorRefused(error))) throw new StreamTxError("creationUnknown");
          save();
          throw new StreamTxError(refused ? "rejected" : "notSent");
        }
        if (!isHash(submitted)) throw new StreamTxError("creationUnknown");
        save({ digest, hash: submitted });
        return submitted;
      },
      checkReplacement: async (replacement) => {
        const hash = replacement.transaction.hash;
        const replacedNonce = originalNonce(replacement, hash);
        if (replacedNonce === null) return;
        const unresolved = { digest, hash: submitted, candidate: { hash, nonce: replacedNonce, repriced: false } };
        save(unresolved);
        const proof = await candidateProof(unresolved);
        const result = await status(args.account, proof);
        if (result?.outcome !== "reverted" && result?.outcome !== "cancelled") return;
        save(proof);
        progress.displaced = true;
      },
      checkReceipt: async (receipt, hash, reprice) => {
        // The same input may have been sent at a different nonce. A reverted
        // lookalike cannot prove that our original transaction was displaced.
        const replacedNonce = hash === submitted ? undefined : originalNonce(reprice, hash);
        if (replacedNonce === null) throw new StreamTxError("creationUnknown", submitted);
        if (replacedNonce !== undefined) save({ digest, hash: submitted, candidate: { hash, nonce: replacedNonce, repriced: true } });
        const attempt = replacedNonce === undefined ? { digest, hash } : { digest, hash, replacedNonce };
        const result = await status(args.account, attempt, receipt).catch(() => null);
        if (!result) throw new StreamTxError("creationUnknown", submitted);
        // Return the verified result to the original run even if the wallet
        // changed during confirmation. Each later dispatch rechecks ownership.
        save(attempt);
      },
    });
  } catch (error) {
    if (!submitted || progress.displaced) throw error;
    if (error instanceof StreamTxError && !["replaced", "outcomeUnknown", "retryStorage"].includes(error.errorName)) throw error;
    throw new StreamTxError("creationUnknown", submitted);
  }
}

/** Creation only. Never queue an old plan behind a different tab's send. */
export async function sendCreation(args: Send, run: Run): Promise<TransactionReceipt> {
  const scope = [STREAM_CHAIN.id, run.instance.toLowerCase(), args.account.toLowerCase()].join(":");
  const key = "stream.creation.v1:" + keccak256(toHex(scope));
  const locks = storage<LockManager | undefined>(() => navigator.locks);
  if (!locks) throw new StreamTxError("retryStorage");
  const progress = { acquired: false };
  try {
    return await locks.request(key, { ifAvailable: true }, async (lock) => {
      progress.acquired = true;
      if (!lock) throw new StreamTxError("creationBusy");
      return guarded(args, run, key);
    });
  } catch (error) {
    if (!progress.acquired) throw new StreamTxError("retryStorage");
    throw error;
  }
}
