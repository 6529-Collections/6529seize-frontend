import {
  ChainMismatchError, ContractFunctionExecutionError, keccak256, toHex, TransactionExecutionError,
  type Address, type Hex, type TransactionReceipt,
} from "viem";

import {
  candidateProof, creationStatus, isHash, keepReplacement, resolveAttempt, type Attempt,
} from "@/lib/stream/creationStatus";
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

function validNonce(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

interface Entry extends Attempt {
  readonly reservation?: Hex;
}

function checked(value: unknown): Entry {
  if (typeof value !== "object" || !value || !("digest" in value) || !isHash(value.digest)) throw new StreamTxError("retryStorage");
  if (!("hash" in value)) {
    if ("candidate" in value || "replacedNonce" in value) throw new StreamTxError("retryStorage");
    if (!("reservation" in value)) return { digest: value.digest };
    if (!isHash(value.reservation)) throw new StreamTxError("retryStorage");
    return { digest: value.digest, reservation: value.reservation };
  }
  if ("reservation" in value || !isHash(value.hash)) throw new StreamTxError("retryStorage");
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

function storage<T>(operation: () => T): T {
  try {
    return operation();
  } catch {
    throw new StreamTxError("retryStorage");
  }
}

function read(key: string): Record<string, Entry> {
  const raw = localStorage.getItem(key);
  if (raw === null) return {};
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || !parsed || Array.isArray(parsed)) throw new StreamTxError("retryStorage");
  return Object.fromEntries(Object.entries(parsed).map(([id, attempt]) => [id, checked(attempt)]));
}

function persist(key: string, entries: Record<string, Entry>) {
  const payload = JSON.stringify(entries);
  localStorage.setItem(key, payload);
  if (localStorage.getItem(key) !== payload) throw new StreamTxError("retryStorage");
}

// Only a definite pre-send failure can schedule a rollback. Retry it under
// the same browser lock, preserving later sends and unrelated batch entries.
const rollbacks = new Map<string, {
  reservation: Hex;
  digest: Hex;
  previous: Map<string, Entry | undefined>;
}>();

function recover(key: string) {
  const entries = read(key);
  const rollback = rollbacks.get(key);
  if (!rollback) return entries;
  let changed = false;
  for (const [id, prior] of rollback.previous) {
    const current = entries[id];
    if (current?.reservation !== rollback.reservation || current.digest !== rollback.digest) continue;
    if (prior) entries[id] = prior;
    else delete entries[id];
    changed = true;
  }
  if (changed) persist(key, entries);
  rollbacks.delete(key);
  return entries;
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

async function checkPrior(account: Address, attempts: readonly Attempt[]) {
  const verified: TransactionReceipt[] = [];
  const seen = new Set<Hex>();
  for (const attempt of attempts) {
    if (attempt.hash && seen.has(attempt.hash)) continue;
    if (attempt.hash) seen.add(attempt.hash);
    const result = await resolveAttempt(account, attempt);
    if (result?.outcome === "success") throw new StreamTxError("batchStale", result.receipt.transactionHash);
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
  const entries = storage(() => recover(key));
  const verified = await checkPrior(args.account, ids.flatMap((id) => entries[id] ? [entries[id]] : []));

  const previous = new Map<string, Entry | undefined>();
  for (const id of ids) previous.set(id, entries[id]);
  function save(attempt: Entry) {
    storage(() => {
      for (const id of ids) entries[id] = attempt;
      // One atomic write for every call, including partially overlapping batches.
      persist(key, entries);
    });
  }
  function restore(reservation: Hex) {
    rollbacks.set(key, { reservation, digest, previous });
    storage(() => recover(key));
  }

  let submitted: Hex | undefined;
  const progress: { displaced: boolean; candidate?: NonNullable<Attempt["candidate"]> } = { displaced: false };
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
        const reservation = storage(() => toHex(crypto.getRandomValues(new Uint8Array(32))));
        try {
          save({ digest, reservation });
        } catch (error) {
          // setItem may have succeeded even if verifying it failed.
          restore(reservation);
          throw error;
        }
        try {
          submitted = await args.writeContractAsync(parameters);
        } catch (error) {
          // viem assertCurrentChain failed before sending. A transport error
          // or a similarly named error from the provider is still ambiguous.
          if (error instanceof ContractFunctionExecutionError &&
            error.cause instanceof TransactionExecutionError && error.cause.cause instanceof ChainMismatchError) {
            restore(reservation);
            throw new StreamTxError("chain");
          }
          const refused = rejected(error);
          if (!refused && !(await connectorRefused(error))) throw new StreamTxError("creationUnknown");
          restore(reservation);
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
        progress.candidate = unresolved.candidate;
        save(unresolved);
        const proof = await candidateProof(unresolved);
        if (!proof) return;
        const result = await creationStatus(args.account, proof);
        if (result?.outcome !== "reverted" && result?.outcome !== "cancelled") return;
        save(proof);
        progress.displaced = true;
      },
      checkReceipt: async (receipt, hash, reprice) => {
        // The same input may have been sent at a different nonce. A reverted
        // lookalike cannot prove that our original transaction was displaced.
        const replacedNonce = hash === submitted ? undefined : originalNonce(reprice, hash);
        if (replacedNonce === null) throw new StreamTxError("creationUnknown", submitted);
        if (replacedNonce !== undefined) {
          progress.candidate = { hash, nonce: replacedNonce, repriced: true };
          save({ digest, hash: submitted, candidate: progress.candidate });
        }
        const attempt = replacedNonce === undefined ? { digest, hash } : { digest, hash, replacedNonce };
        const result = await creationStatus(args.account, attempt, receipt).catch(() => null);
        if (!result) throw new StreamTxError("creationUnknown", submitted);
        // Return the verified result to the original run even if the wallet
        // changed during confirmation. Each later dispatch rechecks ownership.
        save(attempt);
      },
    });
  } catch (error) {
    if (!submitted || progress.displaced) throw error;
    if (error instanceof StreamTxError && !["replaced", "outcomeUnknown", "retryStorage", "creationUnknown"].includes(error.errorName)) throw error;
    const unknown = new StreamTxError("creationUnknown", submitted);
    if (progress.candidate) keepReplacement(unknown, progress.candidate);
    throw unknown;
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
