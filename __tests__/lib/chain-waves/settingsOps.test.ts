import type { Hex } from "viem";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { digestOf, verifyDraft } from "@/lib/chain-identity/operation";
import { wavePolicyReplace } from "@/lib/chain-waves/settingsOps";

const ZERO: Hex = `0x${"00".repeat(32)}`;
const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const WAVE: Hex = `0x${"05".repeat(32)}`;
const ADMIN_GROUP = { groupId: `0x${"41".repeat(32)}` as Hex, version: 0 };
const CID: Hex = `0x01551220${"e5".repeat(32)}`;
const NO_GROUP = { groupId: ZERO, version: 0 };

const op = () =>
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
const ZERO_DECISION = {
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

const gatewayBody = (over: Readonly<Record<string, unknown>> = {}) => ({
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
function draftOf(body: Readonly<Record<string, unknown>>): ChainDraft {
  const typedData = {
    domain: { name: "6529 Network", version: "1", salt: `0x${"ab".repeat(32)}` as Hex },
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

const accepts = (body: Readonly<Record<string, unknown>>): boolean => {
  const { request, primaryType } = op();
  try {
    verifyDraft(draftOf(body), request, primaryType);
    return true;
  } catch {
    return false;
  }
};

describe("WAVE_POLICY_REPLACE at a wave's scope", () => {
  it("spells out every body field, the decision's scope absent or zero", () => {
    const { request, primaryType } = op();
    expect(primaryType).toBe("WavePolicyReplace");
    expect(request).toEqual({
      opType: "WAVE_POLICY_REPLACE",
      principal: PRINCIPAL,
      keyType: 1,
      signer: WALLET,
      body: {
        waveId: WAVE,
        expectedVersion: 1,
        decisionId: null,
        expectedConfigVersion: 0,
        newController: null,
        readGroup: NO_GROUP,
        postGroup: NO_GROUP,
        adminGroup: ADMIN_GROUP,
        submitGroup: NO_GROUP,
        voteGroup: NO_GROUP,
        metadataCid: CID,
        decision: null,
      },
    });
  });

  it("accepts the gateway's draft with a zero decision", () => {
    expect(accepts(gatewayBody())).toBe(true);
  });

  it.each([
    ["a decision", { decision: { ...ZERO_DECISION, kind: 1 } }],
    ["a rolling decision", { decision: { ...ZERO_DECISION, rolling: true } }],
    ["a decision id", { decisionId: WAVE }],
    ["a new controller", { newController: PRINCIPAL }],
    ["another admin group", { adminGroup: { ...ADMIN_GROUP, version: 2 } }],
    ["another read group", { readGroup: ADMIN_GROUP }],
    ["a submit group", { submitGroup: ADMIN_GROUP }],
    ["another document", { metadataCid: `0x01551220${"e6".repeat(32)}` }],
    ["another wave version", { expectedVersion: 2 }],
  ])("refuses a draft that adds %s", (_name, over) => {
    expect(accepts(gatewayBody(over))).toBe(false);
  });

  it("refuses inputs the chain can't take before any draft", () => {
    const build = (input: Partial<Parameters<typeof wavePolicyReplace>[2]>) =>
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
          ...input,
        }
      );
    expect(() => build({ expectedVersion: 0 })).toThrow(RangeError);
    expect(() => build({ metadataCid: "0x1234" })).toThrow(RangeError);
    expect(() => build({ waveId: "0x05" })).toThrow(RangeError);
    expect(() =>
      build({ adminGroup: { groupId: ADMIN_GROUP.groupId, version: -1 } })
    ).toThrow(RangeError);
  });
});
