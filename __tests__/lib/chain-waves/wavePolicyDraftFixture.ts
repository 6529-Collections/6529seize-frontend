import type { Hex } from "viem";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { digestOf, verifyDraft } from "@/lib/chain-identity/operation";
import { wavePolicyReplace } from "@/lib/chain-waves/settingsOps";

/**
 * A WAVE_POLICY_REPLACE at a wave's scope as this site requests it, and the
 * draft the gateway answers, its txId from the pinned types: shared by the
 * operation and draft-check tests.
 */

export const ZERO: Hex = `0x${"00".repeat(32)}`;
export const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
export const WALLET: Hex = "0x1111111111111111111111111111111111111111";
export const WAVE: Hex = `0x${"05".repeat(32)}`;
export const ADMIN_GROUP = {
  groupId: `0x${"41".repeat(32)}` as Hex,
  version: 0,
};
export const CID: Hex = `0x01551220${"e5".repeat(32)}`;
export const NO_GROUP = { groupId: ZERO, version: 0 };

export const op = () =>
  wavePolicyReplace(
    PRINCIPAL,
    { kind: "wallet", address: WALLET },
    {
      waveId: WAVE,
      expectedVersion: 1,
      readGroup: NO_GROUP,
      postGroup: NO_GROUP,
      adminGroup: ADMIN_GROUP,
      metadataCid: CID,
    }
  );

// An absent optional is its zero value in EIP-712 (chain-spec 2.8): the
// gateway's message carries a DecisionConfig of zeros.
export const ZERO_DECISION = {
  kind: 0,
  creditSource: 0,
  creditParam: ZERO,
  creditor: ZERO,
  creditScope: 0,
  creditMode: 0,
  minVote: "0",
  maxVote: "0",
  perEntryCap: "0",
  participationStart: "0",
  participationEnd: "0",
  votingStart: "0",
  votingEnd: "0",
  firstResult: "0",
  gaps: [],
  rolling: false,
  scheduleEnd: "0",
  timeLock: "0",
  winnersPerResult: 0,
  maxEntriesPerAuthor: 0,
  outcomeTemplateHash: ZERO,
  ballots: 0,
  threshold: "0",
  holdMs: "0",
  maxWinners: 0,
};

export const gatewayBody = (over: Readonly<Record<string, unknown>> = {}) => ({
  waveId: WAVE,
  expectedVersion: 1,
  decisionId: ZERO,
  expectedConfigVersion: 0,
  newController: ZERO,
  readGroup: NO_GROUP,
  postGroup: NO_GROUP,
  adminGroup: ADMIN_GROUP,
  submitGroup: NO_GROUP,
  voteGroup: NO_GROUP,
  metadataCid: CID,
  decision: ZERO_DECISION,
  ...over,
});

/** A draft as the gateway answers it, its txId from the pinned types. */
export function draftOf(body: Readonly<Record<string, unknown>>): ChainDraft {
  const typedData = {
    domain: {
      name: "6529 Network",
      version: "1",
      salt: `0x${"ab".repeat(32)}` as Hex,
    },
    primaryType: "WavePolicyReplace",
    types: {},
    message: {
      header: {
        ruleVersion: 12,
        principal: PRINCIPAL,
        keyType: 1,
        keyId: `0x${"00".repeat(12)}${WALLET.slice(2)}`,
        authRef: ZERO,
        nonceLane: 0,
        nonce: "4",
        notBefore: "0",
        expiresAt: "1796630000000",
        ethRefNumber: "0",
        ethRefHash: ZERO,
        feeMode: 0,
        sponsorRef: ZERO,
        maxFee: "1000",
        maxWork: "500000",
        tipPerRU: "0",
      },
      body,
    },
  };
  return {
    txId: digestOf(typedData),
    typedData,
    fee: { maxFee: "1000", maxWork: "500000", worst: "1000", sizeBytes: 300 },
  } as unknown as ChainDraft;
}

export const accepts = (body: Readonly<Record<string, unknown>>): boolean => {
  const { request, primaryType } = op();
  try {
    verifyDraft(draftOf(body), request, primaryType);
    return true;
  } catch {
    return false;
  }
};
