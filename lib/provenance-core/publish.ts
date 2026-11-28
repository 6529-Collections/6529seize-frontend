// Copied from 6529-Collections/6529-provenance-app src/publish.ts at commit ab4f137ec192ec92bda661e78c3214994571c8b9.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import {
  isAddress,
  isAddressEqual,
  parseEventLogs,
  size,
  type Address,
  type Hex,
  type Log,
  type PublicClient,
} from "viem";
import { provenanceRegistryAbi as abi } from "./abi/provenanceRegistry";
import { legacyGetReleaseAbi } from "./abi/legacy";
import {
  describeAction,
  encodeAction,
  recordProblem,
  releaseHeaderProblem,
  type Action,
  type RecordInput,
  type ReleaseInput,
} from "./actions";
import { maxTransactionGas } from "./config/chains";
import { chainMeasure } from "./dryrun";
import type { Eip1193Provider } from "./governance";
import { planRelease, PlanError, type CallLimits } from "./pack";
import { readBuild, releaseHasSealedBy } from "./registry";
import { freezeDeep } from "./freeze";

/**
 * Publishing: openRelease, publish and sealRelease, sent by a publisher key (or the owner) as
 * ordinary transactions. The core plans and simulates the transactions and hands them to a sender;
 * how they reach the chain (a browser wallet, a phone wallet, 6529 Desktop, a script) is the
 * sender's business.
 */

/** What the sending wallet can carry. */
export interface SenderCapability extends CallLimits {
  /** openRelease calldata limit. */
  maxOpenReleaseBytes: number;
  /** False when the wallet refuses gas fields from the page and estimates gas itself. */
  setsGas: boolean;
}

/** A browser or phone wallet, or a script: 64 KiB and 100 records per publish call. */
export const STANDARD_SENDER: SenderCapability = {
  maxCalldataBytes: 64 * 1024,
  maxRecordsPerCall: 100,
  maxOpenReleaseBytes: 4 * 1024,
  setsGas: true,
};

/**
 * A browser wallet forwarded by 6529 Desktop: at most 10 KiB of calldata and 20 records per
 * publish call, and no gas, fee or nonce fields (the wallet estimates gas). Desktop reports its
 * calldata cap through wallet_getCapabilities; readSenderCapability reads it.
 */
export const DESKTOP_FORWARDED_SENDER: SenderCapability = {
  maxCalldataBytes: 10 * 1024,
  maxRecordsPerCall: 20,
  maxOpenReleaseBytes: 4 * 1024,
  setsGas: false,
};

/**
 * The sending wallet's limits. 6529 Desktop's forwarding connector answers wallet_getCapabilities
 * with {"0xaa36a7": {desktopForwarding: {maxTransactionDataBytes: 10240}}}; any other wallet, or a
 * wallet that does not support the method, is a standard sender.
 */
export async function readSenderCapability(
  provider: Eip1193Provider,
  chainId: number,
): Promise<SenderCapability> {
  let caps: unknown;
  try {
    caps = await provider.request({ method: "wallet_getCapabilities" });
  } catch {
    return STANDARD_SENDER;
  }
  const chain = (caps as Record<string, unknown> | null)?.[`0x${chainId.toString(16)}`] as
    { desktopForwarding?: { maxTransactionDataBytes?: unknown } } | undefined;
  const max = chain?.desktopForwarding?.maxTransactionDataBytes;
  if (typeof max !== "number" || !Number.isInteger(max) || max <= 0) return STANDARD_SENDER;
  return { ...DESKTOP_FORWARDED_SENDER, maxCalldataBytes: max };
}

/** The three calls a publisher key sends. Governance calls go through the owner Safe instead. */
export type PublishAction = Extract<Action, { kind: "openRelease" | "publish" | "sealRelease" }>;

export interface PublishTx {
  index: number;
  to: Address;
  data: Hex;
  value: 0n;
  action: PublishAction;
  description: string;
  records: number;
  /** Gas used in the eth_simulateV1 run that sized this transaction. */
  simulatedGasUsed: bigint;
}

export interface PublishPlan {
  chainId: number;
  registry: Address;
  from: Address;
  /**
   * The release the plan publishes to. For a plan that opens a release, the ID the registry is
   * expected to give it; `sendPlan` reads the ID it actually gives from the opener's receipt.
   */
  releaseId: number;
  /** The block every read and simulation of the plan ran on. */
  block: bigint;
  /** The gas limit each transaction was simulated with and must succeed at. */
  gasLimit: bigint;
  capability: SenderCapability;
  txs: PublishTx[];
}

export interface PlanPublishInput {
  client: PublicClient;
  chainId: number;
  registry: Address;
  from: Address;
  target: { kind: "open"; header: ReleaseInput } | { kind: "existing"; releaseId: number };
  records: readonly RecordInput[];
  seal: boolean;
  gasLimit: bigint;
  capability: SenderCapability;
  onProgress?: ((message: string) => void) | undefined;
}

/**
 * Throws unless `from` is an authorized publisher key or the owner (rule REL-1), at `blockNumber`
 * or the latest block.
 */
export async function checkPublisher(
  client: PublicClient,
  registry: Address,
  from: Address,
  blockNumber?: bigint,
): Promise<"publisher" | "owner"> {
  const at = blockNumber === undefined ? {} : { blockNumber };
  const [isPublisher, owner] = await Promise.all([
    client.readContract({ address: registry, abi, functionName: "isPublisher", args: [from], ...at }),
    client.readContract({ address: registry, abi, functionName: "owner", ...at }),
  ]);
  if (isPublisher) return "publisher";
  if (isAddressEqual(owner as Address, from)) return "owner";
  throw new PlanError(
    `${from} is neither a publisher key nor the owner of ${registry}; the registry would revert with NotPublisher.`,
  );
}

/**
 * Splits a release into transactions for one sending account. Each publish call stays within the
 * sender's calldata and record limits, then within the gas limit, measured with eth_simulateV1
 * after the calls it depends on. Under Glamsterdam a transaction can fail at a limit above its gas
 * used, so a call fits only when it succeeds at the limit.
 */
export async function planPublish(p: PlanPublishInput): Promise<PublishPlan> {
  const chainId = await p.client.getChainId();
  if (chainId !== p.chainId)
    throw new PlanError(`The client is on chain ${chainId}; the plan is for chain ${p.chainId}.`);
  const cap = maxTransactionGas(p.chainId);
  if (cap !== undefined && p.gasLimit > cap)
    throw new PlanError(
      `Chain ${p.chainId} refuses a transaction with more than ${cap} gas; the limit is ${p.gasLimit}.`,
    );
  p.records.forEach((r, i) => {
    const problem = recordProblem(r);
    if (problem) throw new PlanError(`Record ${i + 1}: ${problem}`);
  });
  if (p.target.kind === "open") {
    const problem = releaseHeaderProblem(p.target.header);
    if (problem) throw new PlanError(`Release header: ${problem}`);
  }
  // Every read and simulation of this plan runs on one base block, the authorization check
  // included, so a key revoked or a release opened during planning cannot give a plan whose parts
  // saw two states.
  const block = await p.client.getBlockNumber({ cacheTime: 0 });
  await checkPublisher(p.client, p.registry, p.from, block);
  let releaseId: number;
  let recordsSoFar = 0;
  if (p.target.kind === "open") {
    const count = (await p.client.readContract({
      address: p.registry,
      abi,
      functionName: "releaseCount",
      blockNumber: block,
    })) as number;
    releaseId = count + 1;
    const bytes = size(encodeAction({ kind: "openRelease", header: p.target.header }));
    if (bytes > p.capability.maxOpenReleaseBytes) {
      throw new PlanError(
        `openRelease is ${bytes} bytes of calldata, over the sender's ${p.capability.maxOpenReleaseBytes}.`,
      );
    }
  } else {
    releaseId = p.target.releaseId;
    const withSealedBy = releaseHasSealedBy(await readBuild(p.client, p.registry, block));
    const release = (await p.client.readContract({
      address: p.registry,
      abi: withSealedBy ? abi : legacyGetReleaseAbi,
      functionName: "getRelease",
      args: [releaseId],
      blockNumber: block,
    })) as {
      firstSequence: number;
      isSealed: boolean;
    };
    if (release.isSealed) throw new PlanError(`Release ${releaseId} is sealed.`);
    const sequenceCount = (await p.client.readContract({
      address: p.registry,
      abi,
      functionName: "sequenceCount",
      blockNumber: block,
    })) as number;
    recordsSoFar = sequenceCount + 1 - release.firstSequence;
  }
  const packed = await planRelease(
    {
      target:
        p.target.kind === "open"
          ? { kind: "open", releaseId, header: p.target.header }
          : { kind: "existing", releaseId, recordsSoFar },
      records: p.records,
      seal: p.seal,
      budget: p.gasLimit,
      sender: "key",
      limits: p.capability,
      onProgress: p.onProgress,
    },
    chainMeasure(
      p.client,
      p.registry,
      { kind: "key", account: p.from },
      p.gasLimit,
      new Map([[releaseId, recordsSoFar]]),
      block,
    ),
  );
  return {
    chainId: p.chainId,
    registry: p.registry,
    from: p.from,
    releaseId,
    block,
    gasLimit: p.gasLimit,
    capability: p.capability,
    txs: packed.map((t, index) => {
      const action = t.actions[0] as PublishAction;
      return {
        index,
        to: p.registry,
        data: encodeAction(action),
        value: 0n,
        action,
        description: describeAction(action),
        records: t.records,
        simulatedGasUsed: t.gasUsed,
      };
    }),
  };
}

/** A mined transaction: its hash, and its receipt's logs when the sender has them. */
export interface SentTx {
  hash: Hex;
  logs?: readonly Log[] | undefined;
}

/**
 * Sends one planned transaction and resolves when it is mined, with its hash, or with its hash
 * and receipt logs. `sendPlan` passes it only transactions it has validated, frozen.
 */
export interface PublishSender {
  readonly capability: SenderCapability;
  /** True when `send` resolves with the receipt's logs, as `eip1193Sender` does. */
  readonly returnsLogs?: boolean | undefined;
  /** True for a sender that sends nothing, such as `collectingSender`. */
  readonly sendsNothing?: boolean | undefined;
  send(tx: Readonly<PublishTx>, plan: Readonly<PublishPlan>): Promise<Hex | SentTx | undefined>;
}

export interface ReceiptWait {
  /** Time between eth_getTransactionReceipt polls. Default 2,000 ms. */
  pollMs?: number;
  /**
   * How long to wait for a receipt before throwing, counted from submission. Default 600,000 ms. It
   * holds while a receipt request is still outstanding: a provider that never answers does not
   * extend the wait.
   */
  timeoutMs?: number;
  /** Stops the wait; the send throws with the transaction hash. */
  signal?: AbortSignal;
  /**
   * Called with the hash as soon as the wallet returns it, before the receipt wait. Store it here:
   * if the wait then fails, the hash is the way to find what happened to the transaction.
   */
  onSubmitted?: (hash: Hex, tx: PublishTx) => void;
}

/** Thrown when a submitted transaction has no usable receipt; `hash` names it. */
export class ReceiptError extends Error {
  constructor(
    message: string,
    readonly hash: Hex,
    readonly txIndex: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ReceiptError";
  }
}

// Resolves with the request's answer, or rejects when the deadline passes or the signal aborts,
// whichever comes first. The request itself cannot be cancelled through EIP-1193; it is abandoned.
function withDeadline<T>(
  request: Promise<T>,
  deadline: number,
  signal: AbortSignal | undefined,
  onLate: () => Error,
) {
  return new Promise<T>((resolve, reject) => {
    const ms = Math.max(0, deadline - Date.now());
    const timer = setTimeout(() => reject(onLate()), ms);
    const abort = () => {
      clearTimeout(timer);
      reject(onLate());
    };
    signal?.addEventListener("abort", abort, { once: true });
    request.then(
      (v) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", abort);
        reject(e);
      },
    );
  });
}

/**
 * Sends through any EIP-1193 provider: an injected browser wallet, WalletConnect, or 6529
 * Desktop's forwarding. When the wallet takes gas fields, gas comes from eth_estimateGas just
 * before each send, after the previous transaction is mined, and is never capped at 2^24.
 * Each send waits for its receipt, resolves with the hash and the receipt's logs, and throws on a
 * reverted transaction. Every failure after the wallet returned the hash throws a ReceiptError
 * that carries it: no receipt within the timeout, an aborted signal, or a provider that rejects
 * the receipt request. The transaction may still be mined, dropped or replaced, so read the
 * subjects' version counts before sending again; a repeated publish reverts on `expectedVersion`.
 */
export function eip1193Sender(
  provider: Eip1193Provider,
  capability: SenderCapability = STANDARD_SENDER,
  wait: number | ReceiptWait = 2000,
): PublishSender {
  const w: ReceiptWait = typeof wait === "number" ? { pollMs: wait } : wait;
  const pollMs = w.pollMs ?? 2000;
  const timeoutMs = w.timeoutMs ?? 600_000;

  async function waitForReceipt(hash: Hex, txIndex: number): Promise<SentTx> {
    const deadline = Date.now() + timeoutMs;
    const late = () =>
      w.signal?.aborted
        ? new ReceiptError(
            `Stopped waiting for transaction ${txIndex + 1} (${hash}); it may still be mined.`,
            hash,
            txIndex,
          )
        : new ReceiptError(
            `No receipt for transaction ${txIndex + 1} (${hash}) after ${timeoutMs / 1000} s; it may still be mined, dropped or replaced.`,
            hash,
            txIndex,
          );
    for (;;) {
      if (w.signal?.aborted || Date.now() > deadline) throw late();
      const receipt = (await withDeadline(
        provider.request({ method: "eth_getTransactionReceipt", params: [hash] }),
        deadline,
        w.signal,
        late,
      )) as { status: Hex; logs?: Log[] } | null;
      if (receipt) {
        if (receipt.status !== "0x1")
          throw new ReceiptError(`Transaction ${txIndex + 1} (${hash}) reverted.`, hash, txIndex);
        return { hash, logs: receipt.logs ?? [] };
      }
      await withDeadline(new Promise((r) => setTimeout(r, pollMs)), deadline, w.signal, late);
    }
  }

  return {
    capability,
    returnsLogs: true,
    async send(tx, plan) {
      const chain = Number(await provider.request({ method: "eth_chainId" }));
      if (chain !== plan.chainId)
        throw new Error(`The wallet is on chain ${chain}; the plan is for chain ${plan.chainId}.`);
      const base = { from: plan.from, to: tx.to, data: tx.data, value: "0x0" };
      const gas = capability.setsGas
        ? ((await provider.request({ method: "eth_estimateGas", params: [base] })) as Hex)
        : undefined;
      const hash = (await provider.request({
        method: "eth_sendTransaction",
        params: [gas ? { ...base, gas } : base],
      })) as Hex;
      w.onSubmitted?.(hash, tx);
      try {
        return await waitForReceipt(hash, tx.index);
      } catch (e) {
        if (e instanceof ReceiptError) throw e;
        throw new ReceiptError(
          `Transaction ${tx.index + 1} (${hash}) was submitted, but reading its receipt failed: ${(e as Error).message}`,
          hash,
          tx.index,
          { cause: e },
        );
      }
    },
  };
}

/**
 * A sender built from a function, for a UI layer that already has one, such as wagmi's
 * sendTransaction plus waitForTransactionReceipt.
 */
export function callbackSender(
  capability: SenderCapability,
  send: (
    tx: { to: Address; data: Hex; value: 0n },
    plan: Readonly<PublishPlan>,
    index: number,
  ) => Promise<Hex | SentTx>,
  o: { returnsLogs?: boolean } = {},
): PublishSender {
  return {
    capability,
    returnsLogs: o.returnsLogs,
    send: (tx, plan) => send({ to: tx.to, data: tx.data, value: 0n }, plan, tx.index),
  };
}

export interface ScriptExport {
  chainId: number;
  registry: Address;
  from: Address;
  gasLimit: string;
  note: string;
  transactions: {
    index: number;
    to: Address;
    value: "0";
    data: Hex;
    description: string;
    records: number;
    simulatedGasUsed: string;
  }[];
}

/**
 * The plan as JSON for a script to send, in order, from `from`: calldata and simulated gas per
 * transaction. A script estimates gas again before each send, since each transaction depends on
 * the state the previous one leaves.
 */
export function exportForScript(plan: PublishPlan): ScriptExport {
  return {
    chainId: plan.chainId,
    registry: plan.registry,
    from: plan.from,
    gasLimit: plan.gasLimit.toString(),
    note: "Send in order from `from`, waiting for each receipt. Estimate gas before each send; simulatedGasUsed is from eth_simulateV1 at planning time.",
    transactions: plan.txs.map((t) => ({
      index: t.index,
      to: t.to,
      value: "0",
      data: t.data,
      description: t.description,
      records: t.records,
      simulatedGasUsed: t.simulatedGasUsed.toString(),
    })),
  };
}

/** A sender that sends nothing and collects the transactions, for exportForScript-style output. */
export function collectingSender(
  capability: SenderCapability = STANDARD_SENDER,
): PublishSender & { collected: Readonly<PublishTx>[] } {
  const collected: Readonly<PublishTx>[] = [];
  return {
    capability,
    sendsNothing: true,
    collected,
    async send(tx) {
      collected.push(tx);
      return undefined;
    },
  };
}

/**
 * Why a planned transaction does not fit a sender's limits, or undefined when it does. The limits
 * apply to the transaction's own calldata: openRelease against `maxOpenReleaseBytes`, every call
 * against `maxCalldataBytes`, and a publish call's records against `maxRecordsPerCall`.
 */
export function senderLimitProblem(tx: Readonly<PublishTx>, c: SenderCapability): string | undefined {
  const bytes = size(tx.data);
  if (tx.action.kind === "openRelease" && bytes > c.maxOpenReleaseBytes)
    return `openRelease is ${bytes} bytes of calldata, over the sender's ${c.maxOpenReleaseBytes}.`;
  if (bytes > c.maxCalldataBytes)
    return `${tx.description} is ${bytes} bytes of calldata, over the sender's ${c.maxCalldataBytes}.`;
  if (tx.action.kind === "publish" && tx.action.records.length > c.maxRecordsPerCall)
    return `${tx.description} holds ${tx.action.records.length} records, over the sender's ${c.maxRecordsPerCall}.`;
  return undefined;
}

const PUBLISH_KINDS = new Set(["openRelease", "publish", "sealRelease"]);

/**
 * Checks a plan and returns a frozen copy of it, the only thing `sendPlan` hands to a sender. The
 * plan names one chain, one sender and one registry. Every transaction:
 *
 * - is at its index and sends nothing but calldata to the plan's registry;
 * - is openRelease, publish or sealRelease, and nothing else: governance calls go through the
 *   owner Safe;
 * - has calldata that is the encoding of its action;
 * - keeps the order a release needs: openRelease only first, sealRelease only last, and every
 *   publish and seal for the plan's `releaseId`.
 *
 * The copy's descriptions and record counts are derived again from the actions, so what a screen
 * shows is what is sent. Throws PlanError at the first problem.
 */
export function validatePublishPlan(plan: PublishPlan): Readonly<PublishPlan> {
  const chainId = plan.chainId;
  if (!Number.isSafeInteger(chainId) || chainId <= 0)
    throw new PlanError(`The plan's chain ID ${String(chainId)} is not a chain ID.`);
  if (!isAddress(plan.registry, { strict: false }) || !isAddress(plan.from, { strict: false }))
    throw new PlanError("The plan's registry or sender is not an address.");
  if (!Number.isSafeInteger(plan.releaseId) || plan.releaseId < 1)
    throw new PlanError(`The plan's release ID ${String(plan.releaseId)} is not a release ID.`);
  const txs: PublishTx[] = plan.txs.map((tx, i) => {
    const at = `Transaction ${i + 1}`;
    if (tx.index !== i) throw new PlanError(`${at} says it is transaction ${tx.index + 1}.`);
    if (!isAddress(tx.to, { strict: false }) || !isAddressEqual(tx.to, plan.registry))
      throw new PlanError(`${at} is to ${tx.to}, not the plan's registry ${plan.registry}.`);
    if (tx.value !== 0n) throw new PlanError(`${at} sends value; a publish transaction sends none.`);
    const action = tx.action as Action;
    if (!PUBLISH_KINDS.has(action.kind))
      throw new PlanError(
        `${at} is ${action.kind}; a publish plan holds openRelease, publish and sealRelease only.`,
      );
    const data = encodeAction(action);
    if (data.toLowerCase() !== String(tx.data).toLowerCase())
      throw new PlanError(`${at}: its calldata is not the encoding of its action.`);
    if (action.kind === "openRelease" && i !== 0)
      throw new PlanError(`${at} opens a release; only the first transaction may.`);
    if (action.kind === "sealRelease" && i !== plan.txs.length - 1)
      throw new PlanError(`${at} seals the release; only the last transaction may.`);
    if ((action.kind === "publish" || action.kind === "sealRelease") && action.releaseId !== plan.releaseId)
      throw new PlanError(
        `${at} is for release ${action.releaseId}; the plan is for release ${plan.releaseId}.`,
      );
    if (typeof tx.simulatedGasUsed !== "bigint" || tx.simulatedGasUsed < 0n)
      throw new PlanError(`${at} has no simulated gas.`);
    return {
      index: i,
      to: plan.registry,
      data,
      value: 0n,
      action: structuredClone(action) as PublishAction,
      description: describeAction(action),
      records: action.kind === "publish" ? action.records.length : 0,
      simulatedGasUsed: tx.simulatedGasUsed,
    };
  });
  return freezeDeep({
    chainId,
    registry: plan.registry,
    from: plan.from,
    releaseId: plan.releaseId,
    block: plan.block,
    gasLimit: plan.gasLimit,
    capability: { ...plan.capability },
    txs,
  });
}

/** A transaction `sendPlan` has seen mined. */
export interface CompletedStep {
  index: number;
  description: string;
  hash: Hex | undefined;
}

export interface PublishResult {
  /** Each transaction's hash, in order; undefined for a sender that sends nothing. */
  hashes: (Hex | undefined)[];
  steps: CompletedStep[];
  /**
   * The release the records went to. For a plan that opens a release, the ID read from the
   * opener's ReleaseOpened event; otherwise the plan's.
   */
  releaseId: number;
}

/**
 * Thrown by `sendPlan` when a transaction fails or the release it opened is not the one planned.
 * It carries what happened so far, so the operator can find every submitted transaction and
 * resume or close the release (docs/publishing.md, "When sending stops").
 */
export class PublishError extends Error {
  constructor(
    message: string,
    /** The transactions mined before the failure, in order. */
    readonly steps: CompletedStep[],
    /** The index of the transaction that failed. */
    readonly failedIndex: number,
    /** The failed transaction's hash, when it was submitted. */
    readonly hash: Hex | undefined,
    /** The release the plan's records were going to, as far as it is known. */
    readonly releaseId: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "PublishError";
  }
}

export interface SendPlanOptions {
  /** Called after each transaction is mined. */
  onSent?: ((tx: Readonly<PublishTx>, hash: Hex | undefined) => void) | undefined;
  /**
   * Reads the opener's receipt when the sender does not return logs, to find the release ID the
   * registry gave. Needed for a plan that opens a release, unless the sender returns logs.
   */
  client?: PublicClient | undefined;
}

function releaseOpenedId(logs: readonly Log[], registry: Address): number | undefined {
  const events = parseEventLogs({ abi, logs: logs as Log[], eventName: "ReleaseOpened", strict: true });
  const mine = events.filter((e) => isAddressEqual(e.address, registry));
  return mine.length === 1 ? Number((mine[0]!.args as { releaseId: number }).releaseId) : undefined;
}

/**
 * Sends a plan in order and stops at the first failure. Before the first wallet prompt it checks
 * the whole plan with `validatePublishPlan` and every transaction against the sender's limits, and
 * from then on reads only the frozen copy, so a plan changed while sending changes nothing sent.
 *
 * When the plan opens a release, the release ID is read from the opener's ReleaseOpened event
 * (from the sender's logs, or from `options.client`). If another publisher opened a release first,
 * the registry gives this one another ID; sending then stops before any publish, and the
 * PublishError names the release that was opened.
 *
 * Any failure after the first transaction was sent throws a PublishError that carries the mined
 * steps and, when the wallet returned it, the failed transaction's hash.
 *
 * The third argument may also be just an `onSent` callback.
 */
export async function sendPlan(
  plan: PublishPlan,
  sender: PublishSender,
  options?: SendPlanOptions | ((tx: Readonly<PublishTx>, hash: Hex | undefined) => void),
): Promise<PublishResult> {
  const o: SendPlanOptions = typeof options === "function" ? { onSent: options } : (options ?? {});
  const checked = validatePublishPlan(plan);
  for (const tx of checked.txs) {
    const problem = senderLimitProblem(tx, sender.capability);
    if (problem) throw new PlanError(`Transaction ${tx.index + 1}: ${problem} Plan again for this sender.`);
  }
  const opens = checked.txs[0]?.action.kind === "openRelease";
  if (opens && !sender.sendsNothing && !sender.returnsLogs && !o.client)
    throw new PlanError(
      "The plan opens a release, and this sender returns no receipt logs: pass `client` so the release ID can be read from the receipt.",
    );
  const hashes: (Hex | undefined)[] = [];
  const steps: CompletedStep[] = [];
  let releaseId = checked.releaseId;
  for (const tx of checked.txs) {
    let sent: Hex | SentTx | undefined;
    try {
      sent = await sender.send(tx, checked);
    } catch (e) {
      const hash = e instanceof ReceiptError ? e.hash : undefined;
      throw new PublishError(
        `Transaction ${tx.index + 1} (${tx.description}) failed after ${steps.length} of ${checked.txs.length} were mined: ${(e as Error).message}`,
        steps,
        tx.index,
        hash,
        releaseId,
        { cause: e },
      );
    }
    const hash = typeof sent === "string" ? sent : sent?.hash;
    hashes.push(hash);
    steps.push({ index: tx.index, description: tx.description, hash });
    o.onSent?.(tx, hash);
    if (tx.action.kind === "openRelease" && hash !== undefined) {
      let logs = typeof sent === "object" ? sent.logs : undefined;
      if (!logs && o.client) {
        try {
          logs = (await o.client.getTransactionReceipt({ hash })).logs;
        } catch (e) {
          throw new PublishError(
            `The opener ${hash} is mined, but reading its receipt failed: ${(e as Error).message}. Nothing more was sent.`,
            steps,
            tx.index,
            hash,
            releaseId,
            { cause: e },
          );
        }
      }
      const opened = logs ? releaseOpenedId(logs, checked.registry) : undefined;
      if (opened === undefined)
        throw new PublishError(
          `The opener ${hash} is mined, but its receipt has no ReleaseOpened event from ${checked.registry}; nothing more was sent.`,
          steps,
          tx.index,
          hash,
          releaseId,
        );
      if (opened !== checked.releaseId) {
        throw new PublishError(
          `The registry opened release ${opened}, not ${checked.releaseId}: another release was opened and sealed after this plan was made. Nothing more was sent; plan the records again with target { kind: "existing", releaseId: ${opened} }.`,
          steps,
          tx.index + 1,
          undefined,
          opened,
        );
      }
      releaseId = opened;
    }
  }
  return { hashes, steps, releaseId };
}
