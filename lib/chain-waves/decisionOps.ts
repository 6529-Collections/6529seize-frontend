import type { Hex } from "viem";
import { objectId } from "@/lib/chain/codec/ids";
import type { DecisionConfig, GroupRef } from "@/lib/chain/codec/ops";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { LegacyObjectKind } from "./ids";
import { chainOperation, type ChainOperationRequest } from "./ops";

/**
 * Decisions on the 6529 Network: DECISION_CREATE (0x0610), which makes a
 * DRAFT, and DECISION_OPEN (0x0603), which publishes it (P61 1.16, rule
 * version 7 on). Both are signed by a bound wallet of a manager of the
 * wave: the chain takes neither from a session key. Field names follow
 * chain-tx `schema.rs`; 64-bit values go as decimal strings.
 */

const word = (value: Hex): Hex => value.toLowerCase() as Hex;

const groupRef = (ref: GroupRef) => ({
  groupId: word(ref.groupId),
  version: ref.version,
});

/** A DecisionConfig as the draft request's JSON body takes it. */
export const decisionConfigJson = (config: DecisionConfig) => ({
  kind: config.kind,
  creditSource: config.creditSource,
  creditParam: word(config.creditParam),
  creditor: word(config.creditor),
  creditScope: config.creditScope,
  creditMode: config.creditMode,
  minVote: config.minVote.toString(),
  maxVote: config.maxVote.toString(),
  perEntryCap: config.perEntryCap.toString(),
  participationStart: config.participationStart.toString(),
  participationEnd: config.participationEnd.toString(),
  votingStart: config.votingStart.toString(),
  votingEnd: config.votingEnd.toString(),
  firstResult: config.firstResult.toString(),
  gaps: config.gaps.map((gap) => gap.toString()),
  rolling: config.rolling,
  scheduleEnd: config.scheduleEnd.toString(),
  timeLock: config.timeLock.toString(),
  winnersPerResult: config.winnersPerResult,
  maxEntriesPerAuthor: config.maxEntriesPerAuthor,
  outcomeTemplateHash: word(config.outcomeTemplateHash),
  ballots: config.ballots,
  threshold: config.threshold.toString(),
  holdMs: config.holdMs.toString(),
  maxWinners: config.maxWinners,
});

/** DECISION_CREATE: a new decision in a wave, as a DRAFT. */
export const decisionCreate = (
  principal: Hex,
  actor: ChainActor,
  input: {
    readonly waveId: Hex;
    readonly expectedVersion: number;
    readonly submitGroup: GroupRef;
    readonly voteGroup: GroupRef;
    readonly metadataCid: Hex;
    readonly decision: DecisionConfig;
  }
): ChainOperationRequest =>
  chainOperation("DECISION_CREATE", "DecisionCreate", principal, actor, {
    waveId: word(input.waveId),
    expectedVersion: input.expectedVersion,
    submitGroup: groupRef(input.submitGroup),
    voteGroup: groupRef(input.voteGroup),
    metadataCid: word(input.metadataCid),
    decision: decisionConfigJson(input.decision),
  });

/** DECISION_OPEN: a DRAFT decision becomes PUBLISHED. Nothing is prepaid. */
export const decisionOpen = (
  principal: Hex,
  actor: ChainActor,
  input: { readonly decisionId: Hex; readonly expectedConfigVersion: number }
): ChainOperationRequest =>
  chainOperation("DECISION_OPEN", "DecisionOpen", principal, actor, {
    decisionId: word(input.decisionId),
    expectedConfigVersion: input.expectedConfigVersion,
    workCreditAU: "0",
    workFundTokens: "0",
  });

/** The decision a DECISION_CREATE makes: `ObjectId(txId, 0, 0x0601)`. */
export const createdDecisionId = (txId: Hex): Hex =>
  objectId(txId, 0, LegacyObjectKind.DECISION);
