// Copied from 6529-Collections/6529-provenance-app src/simulate.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import {
  decodeErrorResult,
  hexToBigInt,
  numberToHex,
  pad,
  parseEventLogs,
  type Address,
  type Hex,
  type Log,
  type PublicClient,
} from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyErrorsAbi, legacyReleaseEventsAbi, legacyIndexEventsAbi } from "./abi/legacy";
import { describeAction, encodeAction, toCall, type Action } from "./actions";
import {
  approvedHashSignatures,
  encodeExecTransaction,
  SAFE_THRESHOLD_SLOT,
  safeAbi,
  safeTxFor,
  safeTxHash,
  type SafeTx,
} from "./safe";

/** Who sends the transactions of a plan. */
export type Actor =
  | { kind: "safe"; safe: Address; owners: readonly Address[]; nonce: bigint; chainId: number }
  | { kind: "key"; account: Address };

/** One transaction of a plan: the Safe sends all its actions in one execTransaction; a key sends one action. */
export interface PlannedTx {
  actions: Action[];
}

export interface SimCall {
  from: Address;
  to: Address;
  data: Hex;
  /** The transaction's gas limit. Under Glamsterdam a transaction can need a limit well above its gas used. */
  gas?: bigint | undefined;
}

export interface SimResult {
  ok: boolean;
  gasUsed: bigint;
  logs: Log[];
  returnData: Hex;
  error?: string | undefined;
}

export interface TxSimulation {
  index: number;
  ok: boolean;
  gasUsed: bigint;
  events: { name: string; args: Record<string, unknown> }[];
  error?: string | undefined;
  /** For a failed Safe transaction, the action that reverted when the calls ran one by one. */
  failedAction?: { index: number; description: string; error: string } | undefined;
  safeTx?: SafeTx | undefined;
  safeTxHash?: Hex | undefined;
}

export interface PlanSimulation {
  method: "eth_simulateV1";
  block: bigint;
  gasLimit?: bigint | undefined;
  txs: TxSimulation[];
}

interface RpcCallResult {
  status: Hex;
  gasUsed: Hex;
  returnData: Hex;
  logs: Log[];
  error?: { code: number; message: string; data?: Hex };
}

const RETRYABLE =
  /block not found|header not found|timeout|timed out|\b429\b|rate limit|ECONNRESET|fetch failed|\b50[234]\b/i;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

/**
 * Whether an error, or one in its cause chain, is a lagging, busy or unreachable endpoint. A viem
 * error's `message` also holds the request: its URL, its body and the call's arguments, where
 * calldata can hold "429" or "502" by chance. So for a viem error only its `shortMessage`,
 * `details` and HTTP `status` are read, and the whole `message` only for any other error.
 */
function isRetryable(e: unknown): boolean {
  let c: unknown = e;
  for (let depth = 0; depth < 8 && c !== undefined && c !== null; depth++) {
    if (typeof c !== "object") return RETRYABLE.test(String(c));
    const x = c as {
      name?: unknown;
      status?: unknown;
      shortMessage?: unknown;
      details?: unknown;
      message?: unknown;
    };
    if (x.name === "TimeoutError") return true;
    if (typeof x.status === "number" && RETRYABLE_STATUS.has(x.status)) return true;
    const text =
      typeof x.shortMessage === "string"
        ? `${x.shortMessage} ${typeof x.details === "string" ? x.details : ""}`
        : String(x.message ?? "");
    if (RETRYABLE.test(text)) return true;
    c = (c as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Retries a call that failed on a lagging, busy or unreachable endpoint, such as the public Sepolia
 * endpoint's "block not found" from a lagging server. A revert or any other error throws at once.
 */
export async function withRetry<T>(fn: () => Promise<T>, attempts = 4, delayMs = 800): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (!isRetryable(e) || i === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
    }
  }
  throw last;
}

/**
 * Runs calls in order with eth_simulateV1, one block per call so that each may use up to a
 * block's gas, with state carried from each call to the next. Validation is off, so `from` can
 * be any address, including a contract.
 */
export async function simulateSequence(
  client: PublicClient,
  calls: readonly SimCall[],
  stateOverrides?: Record<Address, { stateDiff?: Record<Hex, Hex>; code?: Hex }>,
  blockTag: bigint | "latest" = "latest",
): Promise<{ block: bigint; results: SimResult[] }> {
  // viem caches the block number for the client's polling interval; a plan made right after a
  // send must simulate on the block that holds it.
  const block =
    blockTag === "latest" ? await withRetry(() => client.getBlockNumber({ cacheTime: 0 })) : blockTag;
  const blockStateCalls = calls.map((c, i) => ({
    ...(i === 0 && stateOverrides ? { stateOverrides } : {}),
    calls: [{ from: c.from, to: c.to, data: c.data, ...(c.gas ? { gas: numberToHex(c.gas) } : {}) }],
  }));
  const raw = (await withRetry(() =>
    client.request({
      method: "eth_simulateV1" as never,
      params: [{ blockStateCalls, validation: false, traceTransfers: false }, numberToHex(block)] as never,
    }),
  )) as unknown;
  // One block per call, each with one call's result, or the results would pair with the wrong
  // calls, and a missing block would read as no gas and no revert.
  const blocks: unknown[] | undefined = Array.isArray(raw) ? raw : undefined;
  const oneCallEach =
    blocks?.every((b) => {
      const c = (b as { calls?: unknown } | null)?.calls;
      return Array.isArray(c) && c.length === 1;
    }) ?? false;
  if (blocks === undefined || blocks.length !== calls.length || !oneCallEach)
    throw new Error(
      `eth_simulateV1 answered ${blocks === undefined ? "with no list of blocks" : `${blocks.length} blocks${oneCallEach ? "" : ", not each with one call"}`}; the package sent ${calls.length} blocks of one call each.`,
    );
  const results = (raw as { calls: RpcCallResult[] }[]).map((b) => {
    const c = b.calls[0]!;
    return {
      ok: c.status === "0x1",
      gasUsed: hexToBigInt(c.gasUsed),
      logs: c.logs ?? [],
      returnData: c.returnData,
      error: c.status === "0x1" ? undefined : decodeRevert(c.error?.data ?? c.returnData, c.error?.message),
    };
  });
  return { block, results };
}

/**
 * Names a revert: a registry error of any known build with its arguments, a Safe GS code, or the
 * node's message.
 */
export function decodeRevert(data: Hex | undefined, fallback?: string): string {
  if (data && data !== "0x") {
    try {
      // viem also decodes Solidity's Error(string) and Panic(uint256) with any ABI.
      const d: { errorName: string; args?: readonly unknown[] | undefined } = decodeErrorResult({
        abi: [...abi, ...legacyErrorsAbi],
        data,
      });
      if (d.errorName === "Error") {
        const msg = String(d.args?.[0]);
        // An own property only: a revert reason such as `constructor` is not a Safe error code.
        return Object.prototype.hasOwnProperty.call(SAFE_ERRORS, msg) ? `${msg}: ${SAFE_ERRORS[msg]}` : msg;
      }
      const args = (d.args ?? []).map((a) => (typeof a === "bigint" ? a.toString() : String(a)));
      return `${d.errorName}(${args.join(", ")})`;
    } catch {
      return `revert data ${data.slice(0, 74)}${data.length > 74 ? "…" : ""}`;
    }
  }
  return fallback ?? "reverted without data";
}

const SAFE_ERRORS: Record<string, string> = {
  GS010: "not enough gas to execute the Safe transaction",
  GS013: "a call in the Safe transaction reverted",
  GS020: "signatures data too short",
  GS025: "hash not approved by an owner",
  GS026: "invalid owner, or owners not sorted",
};

function decodeEvents(logs: Log[]) {
  // The earlier test builds' events have their own topics, so one parse names the events of every
  // known build.
  const reg = parseEventLogs({
    abi: [...abi, ...legacyReleaseEventsAbi, ...legacyIndexEventsAbi],
    logs,
    strict: false,
  });
  const safe = parseEventLogs({ abi: safeAbi, logs, strict: false });
  return [...reg, ...safe].map((e) => ({
    name: e.eventName as string,
    args: (e.args ?? {}) as Record<string, unknown>,
  }));
}

/** The eth_simulateV1 calls that execute a plan as the actor would. */
export function planCalls(registry: Address, actor: Actor, plan: readonly PlannedTx[], gas?: bigint) {
  if (actor.kind === "key") {
    return {
      calls: plan.map((t): SimCall => {
        if (t.actions.length !== 1) throw new Error("A publisher key sends one action per transaction.");
        return { from: actor.account, to: registry, data: encodeAction(t.actions[0]!), gas };
      }),
      safeTxs: [] as SafeTx[],
      overrides: undefined,
    };
  }
  const owner = actor.owners[0];
  if (!owner) throw new Error("The Safe has no owners to simulate with.");
  const safeTxs = plan.map((t, i) =>
    safeTxFor(
      t.actions.map((a) => toCall(registry, a)),
      actor.nonce + BigInt(i),
    ),
  );
  const signatures = approvedHashSignatures([owner]);
  return {
    calls: safeTxs.map((tx): SimCall => ({
      from: owner,
      to: actor.safe,
      data: encodeExecTransaction(tx, signatures),
      gas,
    })),
    safeTxs,
    // Threshold 1, so one owner's approval (msg.sender, v = 1) satisfies execTransaction.
    overrides: {
      [actor.safe]: { stateDiff: { [SAFE_THRESHOLD_SLOT]: pad("0x01", { size: 32 }) } },
    } as Record<Address, { stateDiff: Record<Hex, Hex> }>,
  };
}

/**
 * The dry run. For a Safe it runs the real execTransaction of each planned transaction, in
 * order, from the first owner with the Safe's threshold overridden to 1 in the simulation only.
 * Gas therefore includes the Safe's own cost. Each transaction runs with `gasLimit`, the limit it
 * will be sent with, because under Glamsterdam the limit has to cover state gas as well and a
 * transaction can fail at a limit above its gas used. When a Safe transaction fails, the plan up to
 * it runs again with each action called directly from the Safe, to name the action that reverted.
 */
export async function simulatePlan(
  client: PublicClient,
  registry: Address,
  actor: Actor,
  plan: readonly PlannedTx[],
  gasLimit?: bigint,
  blockNumber?: bigint,
): Promise<PlanSimulation> {
  const { calls, safeTxs, overrides } = planCalls(registry, actor, plan, gasLimit);
  const { block, results } = await simulateSequence(client, calls, overrides, blockNumber ?? "latest");
  const txs: TxSimulation[] = results.map((r, i) => ({
    index: i,
    ok: r.ok,
    gasUsed: r.gasUsed,
    events: decodeEvents(r.logs),
    error: r.error,
    safeTx: safeTxs[i],
    safeTxHash:
      actor.kind === "safe" && safeTxs[i] ? safeTxHash(actor.chainId, actor.safe, safeTxs[i]) : undefined,
  }));
  const firstFail = txs.findIndex((t) => !t.ok);
  if (firstFail !== -1 && actor.kind === "safe") {
    const prior = plan.slice(0, firstFail).flatMap((t) => t.actions);
    const failing = plan[firstFail]!.actions;
    const direct = [...prior, ...failing].map((a): SimCall => ({
      from: actor.safe,
      to: registry,
      data: encodeAction(a),
      gas: gasLimit,
    }));
    try {
      const diag = await simulateSequence(client, direct, undefined, block);
      const k = diag.results.slice(prior.length).findIndex((r) => !r.ok);
      if (k !== -1) {
        txs[firstFail]!.failedAction = {
          index: k,
          description: describeAction(failing[k]!),
          error: diag.results[prior.length + k]!.error ?? "reverted",
        };
      }
    } catch {
      // The diagnosis is extra detail; the failed simulation above stands without it.
    }
  }
  return { method: "eth_simulateV1", block, gasLimit, txs };
}

/**
 * eth_estimateGas for the first planned transaction against current state. Later transactions
 * depend on the state the earlier ones leave, which eth_estimateGas cannot carry, so the dry run
 * gives their gas from the simulation.
 */
export async function estimateFirst(
  client: PublicClient,
  registry: Address,
  actor: Actor,
  plan: readonly PlannedTx[],
): Promise<bigint> {
  const { calls, overrides } = planCalls(registry, actor, plan.slice(0, 1));
  const c = calls[0]!;
  const params: unknown[] = [{ from: c.from, to: c.to, data: c.data }, "latest"];
  if (overrides) params.push(overrides);
  const res = await withRetry(() =>
    client.request({ method: "eth_estimateGas" as never, params: params as never }),
  );
  return hexToBigInt(res as Hex);
}
