// Copied from 6529-Collections/6529-provenance-app src/senders.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import { isAddress, isAddressEqual, numberToHex, size, type Address, type Hex, type Log } from "viem";
import type { Eip1193Provider } from "./governance";
import type { CallLimits } from "./pack";
import { validatePublishPlan, type PublishPlan, type PublishTx } from "./publish";

/**
 * Senders: how the transactions `planPublish` plans reach the chain. A sender's capability says
 * what the sending wallet can carry; `eip1193Sender` sends through a browser or phone wallet,
 * `callbackSender` through code you supply, and `collectingSender` and `exportForScript` hand the
 * transactions to a script.
 */

/** What the sending wallet can carry. */
export interface SenderCapability extends CallLimits {
  /** openRelease calldata limit. */
  maxOpenReleaseBytes: number;
  /** False when the wallet refuses gas fields from the page and estimates gas itself. */
  setsGas: boolean;
  /**
   * False when the wallet may refuse a `chainId` field in eth_sendTransaction. When true or absent,
   * `eip1193Sender` names the plan's chain in every transaction it sends, so a wallet that has moved
   * to another chain refuses it.
   */
  setsChainId?: boolean | undefined;
}

/** A browser or phone wallet, or a script: 64 KiB and 100 records per publish call. */
export const STANDARD_SENDER: SenderCapability = {
  maxCalldataBytes: 64 * 1024,
  maxRecordsPerCall: 100,
  maxOpenReleaseBytes: 4 * 1024,
  setsGas: true,
  setsChainId: true,
};

/**
 * A browser wallet forwarded by 6529 Desktop: at most 10 KiB of calldata and 20 records per
 * publish call, and no gas, fee or nonce fields (the wallet estimates gas). No `chainId` field is
 * sent either, since the forwarding does not document one; the sender reads the wallet's chain
 * again just before each send instead. Desktop reports its calldata cap through
 * wallet_getCapabilities; readSenderCapability reads it.
 */
export const DESKTOP_FORWARDED_SENDER: SenderCapability = {
  maxCalldataBytes: 10 * 1024,
  maxRecordsPerCall: 20,
  maxOpenReleaseBytes: 4 * 1024,
  setsGas: false,
  setsChainId: false,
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

/** A mined transaction: its hash, and its receipt's logs when the sender has them. */
export interface SentTx {
  hash: Hex;
  logs?: readonly Log[] | undefined;
  /**
   * True when a sender's own observer, such as `ReceiptWait.onSubmitted`, threw after the hash
   * existed. `sendPlan` records the mined step, then stops with a PublishError that carries
   * `observerError`. A sender sets it whenever the observer threw, because JavaScript lets code
   * throw `undefined`, so `observerError` alone cannot say whether it did.
   */
  observerFailed?: boolean | undefined;
  /** What the observer threw, which can be any value, `undefined` included. */
  observerError?: unknown;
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
   * if the wait then fails, the hash is the way to find what happened to the transaction. If the
   * callback throws, the send still waits for the receipt and returns the error with the hash
   * (`SentTx.observerFailed` and `observerError`), and `sendPlan` stops after that transaction.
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

// A transaction hash as eth_sendTransaction returns it: 32 bytes of hex.
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;

// A value a wallet answered, for a message: text as it is, anything else as JSON, cut short. A
// value JSON cannot write, such as undefined or a function, is named by its type.
function shown(v: unknown): string {
  if (typeof v === "string") return v.slice(0, 80);
  let text: string | undefined;
  try {
    text = JSON.stringify(v);
  } catch {
    text = undefined;
  }
  return (text ?? typeof v).slice(0, 80);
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

/** How long the sender waits for the wallet's eth_chainId after a receipt, in ms. */
const CHAIN_READ_MS = 30_000;

/**
 * Sends through any EIP-1193 provider: an injected browser wallet, WalletConnect, or 6529
 * Desktop's forwarding. When the wallet takes gas fields, gas comes from eth_estimateGas just
 * before each send, after the previous transaction is mined, and is never capped at 2^24.
 * Each send waits for its receipt, resolves with the hash and the receipt's logs, and throws on a
 * reverted transaction. An answer to eth_sendTransaction that is not 32 bytes of hex throws before
 * any wait, and a receipt counts only when its `transactionHash` is the hash sent and its `to` the
 * plan's registry. The wallet answers the receipt request on the chain it is on, so after the
 * receipt the sender reads the wallet's chain again, waiting up to 30 s and stopping on the signal:
 * a chain other than the plan's, or a chainChanged event that names another chain at any time from
 * the first chain check to that read, fails the send, and such an event during the receipt wait
 * stops it at the next poll. An event that names the plan's chain fails nothing. Every
 * failure after the wallet returned the hash throws a ReceiptError that carries it: no receipt
 * within the timeout, an aborted signal, a provider that rejects the receipt request, a receipt for
 * another transaction, or a chain change. The transaction may still be mined, dropped or replaced,
 * or mined on another chain, so read the subjects' version counts before sending again; a repeated
 * publish reverts on `expectedVersion`.
 */
export function eip1193Sender(
  provider: Eip1193Provider,
  capability: SenderCapability = STANDARD_SENDER,
  wait: number | ReceiptWait = 2000,
): PublishSender {
  const w: ReceiptWait = typeof wait === "number" ? { pollMs: wait } : wait;
  const pollMs = w.pollMs ?? 2000;
  const timeoutMs = w.timeoutMs ?? 600_000;

  // `moved` returns an error once the wallet has announced a chain change, and the wait stops
  // with it at the next poll instead of polling a chain that is not the plan's.
  async function waitForReceipt(
    hash: Hex,
    txIndex: number,
    to: Address,
    moved: () => ReceiptError | undefined,
  ): Promise<SentTx> {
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
      const before = moved();
      if (before) throw before;
      const receipt = (await withDeadline(
        provider.request({ method: "eth_getTransactionReceipt", params: [hash] }),
        deadline,
        w.signal,
        late,
      )) as { status: Hex; logs?: Log[]; transactionHash?: unknown; to?: unknown } | null;
      const after = moved();
      if (after) throw after;
      if (receipt) {
        // A wallet's receipt is believed only for the transaction it was asked about, so the logs
        // read from it, such as the opener's ReleaseOpened, are that transaction's.
        const got = receipt.transactionHash;
        if (typeof got !== "string" || got.toLowerCase() !== hash.toLowerCase())
          throw new ReceiptError(
            `The wallet's receipt is for transaction ${shown(got)}, not ${hash}; transaction ${txIndex + 1} may still be mined.`,
            hash,
            txIndex,
          );
        if (
          typeof receipt.to !== "string" ||
          !isAddress(receipt.to, { strict: false }) ||
          !isAddressEqual(receipt.to, to)
        )
          throw new ReceiptError(
            `The wallet's receipt for ${hash} is for a transaction to ${shown(receipt.to)}, not to the registry ${to}.`,
            hash,
            txIndex,
          );
        if (receipt.status !== "0x1")
          throw new ReceiptError(`Transaction ${txIndex + 1} (${hash}) reverted.`, hash, txIndex);
        return { hash, logs: receipt.logs ?? [] };
      }
      await withDeadline(new Promise((r) => setTimeout(r, pollMs)), deadline, w.signal, late);
    }
  }

  // Throws unless the wallet is on the plan's chain and has not announced a change since `moved`
  // started listening.
  async function checkChain(planChain: number, moved: { to?: unknown }, when: string) {
    const chain = Number(await provider.request({ method: "eth_chainId" }));
    if (chain !== planChain)
      throw new Error(`The wallet is on chain ${chain}${when}; the plan is for chain ${planChain}.`);
    if ("to" in moved)
      throw new Error(
        `The wallet changed chain to ${String(moved.to)}${when}; nothing was sent. Return the wallet to chain ${planChain} and send again.`,
      );
  }

  return {
    capability,
    returnsLogs: true,
    async send(tx, plan) {
      // The chain is checked before gas estimation, again just before the send and once more after
      // the receipt, and a chainChanged event that names another chain in between fails the send.
      // Where the wallet takes it, the transaction also names the plan's chain, so the wallet
      // refuses it on any other chain. Through Desktop forwarding it names none, so a chain change
      // during the wallet's prompt is caught only by the listener and the check after the receipt.
      // An event that names the plan's chain, such as one a provider sends again when its session
      // refreshes, moves nothing. A change away and back sends one that names another chain first.
      const moved: { to?: unknown } = {};
      const onChainChanged = (id: unknown) => {
        const n = typeof id === "number" ? id : typeof id === "string" ? Number(id) : Number.NaN;
        if (n !== plan.chainId) moved.to = id;
      };
      provider.on?.("chainChanged", onChainChanged);
      try {
        await checkChain(plan.chainId, moved, "");
        const base = { from: plan.from, to: tx.to, data: tx.data, value: "0x0" };
        const gas = capability.setsGas
          ? ((await provider.request({ method: "eth_estimateGas", params: [base] })) as Hex)
          : undefined;
        await checkChain(plan.chainId, moved, " after gas estimation");
        const request = {
          ...base,
          ...(gas ? { gas } : {}),
          ...(capability.setsChainId === false ? {} : { chainId: numberToHex(plan.chainId) }),
        };
        const answer: unknown = await provider.request({ method: "eth_sendTransaction", params: [request] });
        if (typeof answer !== "string" || !TX_HASH.test(answer))
          throw new Error(
            `The wallet answered eth_sendTransaction with ${shown(answer)}, which is not a transaction hash. It can have sent transaction ${tx.index + 1} all the same: check the wallet's activity before sending again.`,
          );
        const hash = answer as Hex;
        // The hash exists from here on: an onSubmitted that throws does not lose it. The send waits
        // for the receipt as usual and returns the callback's error with the hash, and sendPlan
        // stops with a PublishError that carries both.
        let observerFailed = false;
        let observerError: unknown;
        try {
          w.onSubmitted?.(hash, tx);
        } catch (e) {
          observerFailed = true;
          observerError = e;
        }
        // The receipt came from the chain the wallet is on. A wallet that changed chain, even one
        // that changed back, may have sent the transaction on another chain, where the registry's
        // address can hold no code and a call to it succeeds without running anything.
        const changed = (where: string) =>
          new ReceiptError(
            `The wallet ${where} while transaction ${tx.index + 1} (${hash}) was pending, so its receipt need not be from chain ${plan.chainId}. Nothing was recorded as mined: check the transaction on chain ${plan.chainId} and read the subjects' version counts before sending again.`,
            hash,
            tx.index,
          );
        const announced = () => ("to" in moved ? changed(`changed chain to ${String(moved.to)}`) : undefined);
        let sent: SentTx;
        try {
          sent = await waitForReceipt(hash, tx.index, plan.registry, announced);
        } catch (e) {
          if (e instanceof ReceiptError) throw e;
          throw new ReceiptError(
            `Transaction ${tx.index + 1} (${hash}) was submitted, but reading its receipt failed: ${(e as Error).message}`,
            hash,
            tx.index,
            { cause: e },
          );
        }
        // The chain read has its own bound and stops on the signal, so a wallet that answers the
        // receipt and then nothing cannot hold the send after the transaction is mined.
        const chainLate = () =>
          new ReceiptError(
            `Transaction ${tx.index + 1} (${hash}) has a receipt, but ${w.signal?.aborted ? "the wait was stopped" : `the wallet did not answer eth_chainId within ${CHAIN_READ_MS / 1000} s`} before its chain was read. Nothing was recorded as mined: check the transaction on chain ${plan.chainId} before sending again.`,
            hash,
            tx.index,
          );
        let chain: number;
        try {
          if (w.signal?.aborted) throw chainLate();
          chain = Number(
            await withDeadline(
              provider.request({ method: "eth_chainId" }),
              Date.now() + CHAIN_READ_MS,
              w.signal,
              chainLate,
            ),
          );
        } catch (e) {
          if (e instanceof ReceiptError) throw e;
          throw new ReceiptError(
            `Transaction ${tx.index + 1} (${hash}) has a receipt, but reading the wallet's chain after it failed: ${(e as Error).message}. Nothing was recorded as mined: check the transaction on chain ${plan.chainId} before sending again.`,
            hash,
            tx.index,
            { cause: e },
          );
        }
        const after = announced();
        if (after) throw after;
        if (chain !== plan.chainId) throw changed(`is on chain ${chain}`);
        return observerFailed ? { ...sent, observerFailed, observerError } : sent;
      } finally {
        // In its own try: a wallet whose removeListener throws must not lose the hash, nor replace
        // the error of a send that failed.
        try {
          provider.removeListener?.("chainChanged", onChainChanged);
        } catch {
          // The listener stays registered; it only records a chain change, and nothing reads it now.
        }
      }
    },
  };
}

/**
 * A sender built from a function, for a UI layer that already has one, such as wagmi's
 * sendTransaction plus waitForTransactionReceipt. The function resolves only once the transaction is
 * mined and throws when it reverted: `sendPlan` records whatever it returns as mined, and
 * waitForTransactionReceipt returns a reverted receipt without throwing.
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
 * the state the previous one leaves. The plan is checked first with `validatePublishPlan`, as
 * `sendPlan` checks it, and the export is made from the checked copy; a plan that fails throws
 * its PlanError.
 */
export function exportForScript(input: PublishPlan): ScriptExport {
  const plan = validatePublishPlan(input);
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
