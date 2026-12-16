import type { Hex } from "viem";

import type { ChainDraft } from "@/lib/chain-identity/gateway";

import type { DraftAsk, DraftCheckContext } from "./draftAsk";
import { SIGNED_OPS } from "./signedOps";
import { lower, whole } from "./typedValues";

/**
 * A draft's header as checked (checkedDraft.ts): who signs, for whom and
 * who pays, its place in line, its fee and work limits, and its time
 * window and the clocks.
 *
 * Part of the draft check: only lib/chain-transactions/ imports it; a
 * screen imports checkedDraft or flow.
 */

export const ZERO32: Hex = `0x${"00".repeat(32)}`;

/** The window a draft has when none is asked (chain-api draft.rs VALID_MS). */
export const DRAFT_VALID_MS = 3_600_000;
/** How far the node's time may be from this computer's clock. */
export const CLOCK_ROOM_MS = 600_000;
/**
 * The node's fee limit is 2.25 times its worst case (node-api
 * transfer_most); the page takes up to FEE_ROOM times that.
 */
const FEE_ROOM = 4n;

export const wordOf = (address: Hex): Hex =>
  `0x${"00".repeat(12)}${lower(address).slice(2)}`;

/** Problems in words for a draft whose window isn't the one asked. */
export function windowProblems(
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const nb = whole(header["notBefore"]);
  const ex = whole(header["expiresAt"]);
  if (nb === null || ex === null || ex <= nb) {
    return ["its time window isn't one the chain takes"];
  }
  // The node's time, which placed the window: its end less the hour a draft
  // is valid for. The gateway gives no clock of its own.
  const nodeNow = ex - BigInt(DRAFT_VALID_MS);
  const clock = BigInt(Math.floor(ctx.clock));
  const apart = nodeNow > clock ? nodeNow - clock : clock - nodeNow;
  if (apart > BigInt(CLOCK_ROOM_MS)) {
    return [CLOCK_PROBLEM];
  }
  if (ex - nb > BigInt(ctx.maxValidityMs)) {
    return ["its time window is longer than the chain allows"];
  }
  if (nb > nodeNow + 60_000n) {
    return ["its start time isn't the one asked for"];
  }
  return [];
}

/** The problem a draft with the clocks apart has: words of its own. */
export const CLOCK_PROBLEM =
  "the network's clock is more than ten minutes from this computer's";

/** Problems with the fee and work limits. */
export function limitProblems(
  draft: ChainDraft,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const problems: string[] = [];
  const work = whole(header["maxWork"]);
  const quoted = whole(draft.fee.maxWork);
  if (
    work === null ||
    quoted === null ||
    work !== quoted ||
    ctx.mostWork === null ||
    work > ctx.mostWork
  ) {
    problems.push("its work limit isn't the one the network quoted");
  }
  const fee = whole(header["maxFee"]);
  const worst = whole(draft.fee.worst);
  if (fee === null || whole(draft.fee.maxFee) !== fee) {
    problems.push("its fee limit isn't the one asked for");
  } else if (ctx.mostFee === null) {
    problems.push("this page didn't show its fee limit");
  } else if (fee > ctx.mostFee) {
    problems.push("its fee limit is higher than this page showed");
  } else if (worst === null || fee > (worst * 9n * FEE_ROOM) / 4n + 1n) {
    problems.push("its fee limit is far above the network's fees");
  }
  return problems;
}

/** Problems with who signs, for whom, and who pays. */
export function headerProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  return [
    ...signerProblems(ask, header),
    ...lineProblems(ask, header),
    ...payProblems(ask, header, ctx),
  ];
}

const same = (a: unknown, b: string): boolean =>
  typeof a === "string" && lower(a) === lower(b);

/** Who signs, and for whom. */
function signerProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>
): string[] {
  const problems: string[] = [];
  if (
    !/^0x[0-9a-f]{40}$/.test(lower(ask.signer)) ||
    !same(header["keyId"], wordOf(ask.signer))
  ) {
    problems.push("it acts for another wallet");
  }
  if (ask.principal === null) {
    if (!same(header["principal"], ZERO32)) {
      problems.push("it acts for an identity, not this wallet");
    }
  } else if (
    !/^0x[0-9a-f]{64}$/.test(lower(ask.principal)) ||
    !same(header["principal"], ask.principal)
  ) {
    problems.push("it acts for another identity");
  }
  if (whole(header["keyType"]) !== 1n) {
    problems.push("it would be signed by another kind of signer");
  }
  if (!same(header["authRef"], ZERO32)) {
    problems.push("it would be signed with an Auto-approve key");
  }
  return problems;
}

/** Its place in line. */
function lineProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>
): string[] {
  const problems: string[] = [];
  if (!SIGNED_OPS[ask.opType].lanes.includes(ask.nonceLane)) {
    problems.push(
      "it would wait in another line than this kind of change uses"
    );
  }
  if (whole(header["nonceLane"]) !== BigInt(ask.nonceLane)) {
    problems.push("it would wait in another line than the one asked");
  }
  const nonce = whole(header["nonce"]);
  if (
    nonce === null ||
    (ask.nonce !== undefined && nonce !== whole(ask.nonce))
  ) {
    problems.push("its number isn't the one asked for");
  }
  return problems;
}

/** Who pays, and under which rules. */
function payProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const problems: string[] = [];
  const sponsored = ask.feeMode === 1 && ask.sponsorRef !== undefined;
  const mode = sponsored ? 1n : 3n;
  if (
    whole(header["feeMode"]) !== mode ||
    !same(header["sponsorRef"], sponsored ? (ask.sponsorRef ?? ZERO32) : ZERO32)
  ) {
    problems.push(
      sponsored
        ? "its fee isn't paid the way you chose"
        : "its fee isn't paid by this wallet"
    );
  }
  if (whole(header["tipPerRU"]) !== 0n) {
    problems.push("it adds a tip");
  }
  if (
    whole(header["ethRefNumber"]) !== 0n ||
    !same(header["ethRefHash"], ZERO32)
  ) {
    problems.push("it depends on Ethereum");
  }
  if (whole(header["ruleVersion"]) !== BigInt(ctx.ruleVersion)) {
    problems.push("it is for other rules than the chain's");
  }
  return problems;
}
