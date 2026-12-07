// Copied from 6529-Collections/6529-provenance-app src/publish.ts at commit a26e9965d4b9d143a54e0cfe5bf5b14a6efd5981.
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
import { maxLabelBytesFor } from "./config/builds";
import { maxTransactionGas } from "./config/chains";
import { chainMeasure } from "./dryrun";
import { planRelease, PlanError } from "./pack";
import { readBuild, releaseHasSealedBy } from "./registry";
import { freezeDeep } from "./freeze";
import {
  ReceiptError,
  senderLimitProblem,
  type PublishSender,
  type SenderCapability,
  type SentTx,
} from "./senders";

/**
 * Publishing: openRelease, publish and sealRelease, sent by a publisher key (or the owner) as
 * ordinary transactions. The core plans and simulates the transactions and hands them to a sender;
 * how they reach the chain (a browser wallet, a phone wallet, 6529 Desktop, a script) is the
 * sender's business.
 */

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
  /**
   * The registry build's label limit in UTF-8 bytes, which every label in the plan is within.
   * `validatePublishPlan` checks the labels against it, or against `DEFAULT_MAX_LABEL_BYTES` when
   * it is absent.
   */
  maxLabelBytes?: number | undefined;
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

// A frozen copy of everything planPublish plans from, taken synchronously. The client and the
// progress callback are kept as they are: they are services, not plan data.
function snapshotPlanInput(p: PlanPublishInput): Readonly<PlanPublishInput> {
  const { client, onProgress } = p;
  const data = freezeDeep(
    structuredClone({
      chainId: p.chainId,
      registry: p.registry,
      from: p.from,
      target: p.target,
      records: p.records,
      seal: p.seal,
      gasLimit: p.gasLimit,
      capability: {
        maxCalldataBytes: p.capability.maxCalldataBytes,
        maxRecordsPerCall: p.capability.maxRecordsPerCall,
        maxOpenReleaseBytes: p.capability.maxOpenReleaseBytes,
        setsGas: p.capability.setsGas,
        ...(p.capability.setsChainId === undefined ? {} : { setsChainId: p.capability.setsChainId }),
      },
    }),
  );
  return Object.freeze({ ...data, client, onProgress });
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
 *
 * The input is copied and frozen before the first await, and every read, simulation and returned
 * transaction comes from that copy: a form edited while planning runs changes nothing in the plan.
 * Each returned transaction carries the exact actions the simulation measured.
 */
export async function planPublish(input: PlanPublishInput): Promise<PublishPlan> {
  const p = snapshotPlanInput(input);
  const chainId = await p.client.getChainId();
  if (chainId !== p.chainId)
    throw new PlanError(`The client is on chain ${chainId}; the plan is for chain ${p.chainId}.`);
  const cap = maxTransactionGas(p.chainId);
  if (cap !== undefined && p.gasLimit > cap)
    throw new PlanError(
      `Chain ${p.chainId} refuses a transaction with more than ${cap} gas; the limit is ${p.gasLimit}.`,
    );
  // Every read and simulation of this plan runs on one base block, the build and authorization
  // checks included, so a key revoked or a release opened during planning cannot give a plan whose
  // parts saw two states.
  const block = await p.client.getBlockNumber({ cacheTime: 0 });
  const build = await readBuild(p.client, p.registry, block);
  // One label over the build's limit reverts a whole publish call, so every label is checked
  // against the limit of the build at the registry before anything is simulated or sent.
  const limit = { maxLabelBytes: maxLabelBytesFor(build) };
  p.records.forEach((r, i) => {
    const problem = recordProblem(r, limit);
    if (problem) throw new PlanError(`Record ${i + 1}: ${problem}`);
  });
  if (p.target.kind === "open") {
    const problem = releaseHeaderProblem(p.target.header, limit);
    if (problem) throw new PlanError(`Release header: ${problem}`);
  }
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
    const withSealedBy = releaseHasSealedBy(build);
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
  // `packed` holds the frozen actions each simulation measured; the calldata is their encoding,
  // and the returned action is a copy the caller may change without touching the plan's calldata.
  return {
    chainId: p.chainId,
    registry: p.registry,
    from: p.from,
    releaseId,
    block,
    gasLimit: p.gasLimit,
    maxLabelBytes: limit.maxLabelBytes,
    capability: { ...p.capability },
    txs: packed.map((t, index) => {
      const measured = t.actions[0] as PublishAction;
      return {
        index,
        to: p.registry,
        data: encodeAction(measured),
        value: 0n,
        action: structuredClone(measured) as PublishAction,
        description: describeAction(measured),
        records: t.records,
        simulatedGasUsed: t.gasUsed,
      };
    }),
  };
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
 *   publish and seal for the plan's `releaseId`;
 * - carries labels within the plan's `maxLabelBytes`, or `DEFAULT_MAX_LABEL_BYTES` without it.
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
  if (
    plan.maxLabelBytes !== undefined &&
    (!Number.isSafeInteger(plan.maxLabelBytes) || plan.maxLabelBytes < 0)
  )
    throw new PlanError(`The plan's label limit ${String(plan.maxLabelBytes)} is not a number of bytes.`);
  const limit = { maxLabelBytes: plan.maxLabelBytes };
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
    const label =
      action.kind === "openRelease"
        ? releaseHeaderProblem(action.header, limit)
        : action.kind === "publish"
          ? action.records
              .map((r, k) => {
                const problem = recordProblem(r, limit);
                return problem && `record ${k + 1}: ${problem}`;
              })
              .find((p) => p !== undefined)
          : undefined;
    if (label) throw new PlanError(`${at}, ${label}`);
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
    ...(plan.maxLabelBytes === undefined ? {} : { maxLabelBytes: plan.maxLabelBytes }),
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
 * An observer that throws, `onSent` or a sender's `onSubmitted`, stops sending after the
 * transaction it observed. That transaction is already a step of the PublishError, with its hash,
 * and for an opener the error's release ID is the one read from the receipt.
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
    // The mined step and, for an opener, the release ID the registry gave are recorded before any
    // observer runs, so an observer that throws cannot lose them.
    const hash = typeof sent === "string" ? sent : sent?.hash;
    hashes.push(hash);
    steps.push({ index: tx.index, description: tx.description, hash });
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
    // Whether an observer threw is kept apart from what it threw, which can be `undefined`. A
    // sender that sets only `observerError` still counts as one whose observer threw.
    let observerFailed =
      typeof sent === "object" && (sent.observerFailed === true || sent.observerError !== undefined);
    let observerError = typeof sent === "object" ? sent.observerError : undefined;
    let observer = "the sender's onSubmitted callback";
    if (!observerFailed) {
      try {
        o.onSent?.(tx, hash);
      } catch (e) {
        observerFailed = true;
        observerError = e;
        observer = "the onSent callback";
      }
    }
    if (observerFailed) {
      const why = observerError instanceof Error ? observerError.message : String(observerError);
      throw new PublishError(
        `Transaction ${tx.index + 1} (${tx.description}) is mined${hash ? ` as ${hash}` : ""}, but ${observer} threw: ${why}. Nothing more was sent; this error carries every mined step and the release ID.`,
        steps,
        tx.index + 1,
        undefined,
        releaseId,
        { cause: observerError },
      );
    }
  }
  return { hashes, steps, releaseId };
}
