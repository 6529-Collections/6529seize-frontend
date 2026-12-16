// Copied from 6529-Collections/6529-provenance-app src/dryrun.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Address, PublicClient } from "viem";
import type { Action } from "./actions";
import type { Measure } from "./pack";
import { safeAbi, safeTxHash } from "./safe";
import {
  planCalls,
  simulatePlan,
  withRetry,
  type Actor,
  type PlannedTx,
  type TxSimulation,
} from "./simulate";

/**
 * The calls a candidate transaction depends on, without the publish calls it does not.
 *
 * Simulating transaction k after all k - 1 before it costs the gas of all of them in one
 * eth_simulateV1 request, and some public endpoints cap a request at 50 million gas in total.
 * Publish calls depend on each other only through their subjects (expectedVersion, record type,
 * the unchanged-record rule), so the prefix keeps every call that is not a publish, and from the
 * publish calls only the records of subjects the candidate touches or a kept deletion names: a
 * deletion reverts with `UnknownSubject` or `UnknownVersion` without the versions it deletes. Each
 * prefix transaction keeps its own boundary, minus the calls it drops: a publisher key sends one
 * call per transaction, so merging calls would make a plan the key cannot send.
 *
 * One rule depends on every record: sealRelease checks the release's record count (REL-6). In a
 * compact run the seal's expected count is replaced with the count that run produces: the records
 * a release already holds on-chain, from `recordsSoFar`, plus the records the run publishes to it.
 * The plan's own count is checked by sealCountProblems and again by the in-sequence run when it
 * fits.
 */
export function compactPrefix(
  prefix: readonly PlannedTx[],
  candidate: PlannedTx,
  recordsSoFar: ReadonlyMap<number, number> = new Map(),
): { prefix: PlannedTx[]; candidate: PlannedTx } {
  const touched = new Set<string>();
  for (const a of candidate.actions) {
    if (a.kind === "publish") for (const r of a.records) touched.add(r.subjectId.toLowerCase());
    if (isDeletion(a)) touched.add(a.subjectId.toLowerCase());
  }
  // The prefix keeps every deletion, so it keeps the publish calls each one depends on as well.
  for (const t of prefix)
    for (const a of t.actions) if (isDeletion(a)) touched.add(a.subjectId.toLowerCase());
  const perRelease = new Map<number, number>(recordsSoFar);
  const fixSeal = (a: Action, extra = 0): Action => {
    if (a.kind !== "sealRelease") return a;
    return { ...a, expectedRecordCount: (perRelease.get(a.releaseId) ?? 0) + extra };
  };
  const keptTxs: PlannedTx[] = [];
  for (const t of prefix) {
    const kept: Action[] = [];
    for (const a of t.actions) {
      if (a.kind !== "publish") {
        kept.push(fixSeal(a));
        continue;
      }
      const records = a.records.filter((r) => touched.has(r.subjectId.toLowerCase()));
      if (records.length) {
        kept.push({ ...a, records });
        perRelease.set(a.releaseId, (perRelease.get(a.releaseId) ?? 0) + records.length);
      }
    }
    if (kept.length) keptTxs.push({ actions: kept });
  }
  let candidateCount = 0;
  const actions = candidate.actions.map((a) => {
    if (a.kind === "publish") {
      candidateCount += a.records.length;
      return a;
    }
    return a.kind === "sealRelease" ? fixSeal(a, candidateCount) : a;
  });
  return { prefix: keptTxs, candidate: { actions } };
}

function isDeletion(
  a: Action,
): a is Extract<Action, { kind: "deleteVersion" | "deleteVersions" | "deleteSubject" }> {
  return a.kind === "deleteVersion" || a.kind === "deleteVersions" || a.kind === "deleteSubject";
}

/**
 * Whether a release opened by this plan is sealed with a count that differs from the records the
 * plan publishes to it. The compact dry run cannot see this, so it is checked here directly.
 */
export function sealCountProblems(
  plan: readonly PlannedTx[],
  recordsSoFar: Map<number, number> = new Map(),
): string[] {
  const counts = new Map(recordsSoFar);
  const problems: string[] = [];
  for (const t of plan) {
    for (const a of t.actions) {
      if (a.kind === "publish") counts.set(a.releaseId, (counts.get(a.releaseId) ?? 0) + a.records.length);
      if (a.kind === "sealRelease" && (counts.get(a.releaseId) ?? 0) !== a.expectedRecordCount) {
        problems.push(
          `sealRelease(${a.releaseId}, ${a.expectedRecordCount}) but the release holds ${counts.get(a.releaseId) ?? 0} records at that point.`,
        );
      }
    }
  }
  return problems;
}

/**
 * The planner's measure: the candidate after its compact prefix, at the budget as gas limit.
 * `recordsSoFar` gives the records each existing release already holds, so a simulated seal of a
 * partly filled release expects the right count.
 */
export function chainMeasure(
  client: PublicClient,
  registry: Address,
  actor: Actor,
  gasLimit: bigint,
  recordsSoFar: ReadonlyMap<number, number> = new Map(),
  block?: bigint,
): Measure {
  return async (prefix, candidate) => {
    const c = compactPrefix(prefix, candidate, recordsSoFar);
    const sim = await simulatePlan(client, registry, actor, [...c.prefix, c.candidate], gasLimit, block);
    const last = sim.txs.at(-1)!;
    const firstFail = sim.txs.find((t) => !t.ok);
    if (firstFail && firstFail !== last) {
      return {
        ok: false,
        gasUsed: 0n,
        error: `a call it depends on failed: ${firstFail.failedAction?.error ?? firstFail.error}`,
      };
    }
    return {
      ok: last.ok,
      gasUsed: last.gasUsed,
      error: last.failedAction ? `${last.failedAction.description}: ${last.failedAction.error}` : last.error,
    };
  };
}

export interface DryRunTx extends TxSimulation {
  /** "compact": simulated after its compact prefix. */
  mode: "compact";
}

export interface DryRun {
  block: bigint;
  gasLimit: bigint;
  txs: DryRunTx[];
  /** The whole plan run in one request, in order. Undefined when it was not attempted. */
  sequence?:
    | {
        ok: boolean;
        stoppedAt?: number | undefined;
        cumulativeGas: bigint;
        error?: string | undefined;
        likelyCapped: boolean;
      }
    | undefined;
  sealProblems: string[];
}

/** Sum of gas used above which a failed in-sequence run is reported as possibly capped by the endpoint. */
export const ENDPOINT_CAP_HINT = 45_000_000n;

/**
 * The dry run shown before anything is proposed: every transaction after its compact prefix,
 * then the whole plan in sequence. The per-transaction results decide; the sequence run adds a
 * check of the order and of rules the compact run cannot see. Every run simulates on the same base
 * block, `block` or the latest block when the dry run starts, and the result reports that block.
 *
 * For a Safe, the dry run reads the Safe's nonce at that block. When it is above `actor.nonce`, the
 * SafeTxs carry nonces the Safe has used, and every transaction fails with an error that says so.
 */
export async function dryRun(
  client: PublicClient,
  registry: Address,
  actor: Actor,
  plan: readonly PlannedTx[],
  gasLimit: bigint,
  recordsSoFar?: Map<number, number>,
  onProgress?: (message: string) => void,
  block?: bigint,
): Promise<DryRun> {
  const txs: DryRunTx[] = [];
  const base = block ?? (await client.getBlockNumber({ cacheTime: 0 }));
  for (let k = 0; k < plan.length; k++) {
    onProgress?.(`Simulating transaction ${k + 1} of ${plan.length}`);
    const c = compactPrefix(plan.slice(0, k), plan[k]!, recordsSoFar);
    // The approved-hash signature does not cover the nonce, so the compact run's nonces do not
    // change the result; the real ones are filled in below.
    const sim = await simulatePlan(client, registry, actor, [...c.prefix, c.candidate], gasLimit, base);
    const last = sim.txs.at(-1)!;
    const prefixFail = sim.txs.slice(0, -1).find((t) => !t.ok);
    txs.push({
      ...last,
      index: k,
      mode: "compact",
      ...(prefixFail
        ? {
            ok: false,
            error: `a call it depends on failed: ${prefixFail.failedAction?.error ?? prefixFail.error}`,
          }
        : {}),
    });
  }
  // The displayed Safe transactions carry the real nonces and the plan's own seal counts.
  if (actor.kind === "safe") {
    const full = planCalls(registry, actor, plan, gasLimit);
    txs.forEach((t, k) => {
      t.safeTx = full.safeTxs[k];
      t.safeTxHash = full.safeTxs[k] ? safeTxHash(actor.chainId, actor.safe, full.safeTxs[k]) : undefined;
    });
    // execTransaction hashes the Safe's own nonce, and the approved-hash signature of the
    // simulation passes whatever nonce the displayed SafeTx carries. So the simulation cannot see
    // a used nonce, and signatures over one could never execute. A read at a fixed block can reach
    // an endpoint's lagging server, so it is retried as the simulation's reads are.
    const nonce = (await withRetry(() =>
      client.readContract({
        address: actor.safe,
        abi: safeAbi,
        functionName: "nonce",
        blockNumber: base,
      }),
    )) as bigint;
    if (nonce > actor.nonce)
      for (const t of txs) {
        t.ok = false;
        t.error = `The Safe's nonce at block ${base} is ${nonce}, and this plan's SafeTxs start at nonce ${actor.nonce}, which the Safe has used. Signatures over them could never execute: read the Safe again and plan again.`;
      }
  }

  let sequence: DryRun["sequence"];
  if (plan.length > 1) {
    onProgress?.("Simulating the whole plan in sequence");
    try {
      const sim = await simulatePlan(client, registry, actor, plan, gasLimit, base);
      const stop = sim.txs.findIndex((t) => !t.ok);
      const upTo = stop === -1 ? sim.txs : sim.txs.slice(0, stop + 1);
      const cumulativeGas = upTo.reduce((g, t) => g + t.gasUsed, 0n);
      sequence = {
        ok: stop === -1,
        stoppedAt: stop === -1 ? undefined : stop,
        cumulativeGas,
        error: stop === -1 ? undefined : (sim.txs[stop]!.failedAction?.error ?? sim.txs[stop]!.error),
        likelyCapped: stop !== -1 && cumulativeGas >= ENDPOINT_CAP_HINT && txs.every((t) => t.ok),
      };
    } catch (e) {
      const err = e as { details?: string; shortMessage?: string; message?: string };
      const msg = err.details ?? err.shortMessage ?? err.message ?? String(e);
      sequence = {
        ok: false,
        cumulativeGas: 0n,
        error: msg.split("\n")[0],
        likelyCapped: /intrinsic gas too low|gas cap|exceeds/i.test(msg),
      };
    }
  }
  return { block: base, gasLimit, txs, sequence, sealProblems: sealCountProblems(plan, recordsSoFar) };
}
