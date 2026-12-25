import type { Hex } from "viem";
import { objectId } from "@/lib/chain/codec/ids";
import { DECISION_CONFIG, DECISION_CREATE_BODY } from "@/lib/chain/codec/ops";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import {
  createdDecisionId,
  decisionCreate,
  decisionOpen,
} from "@/lib/chain-waves/decisionOps";

const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const WALLET: Hex = `0x${"aa".repeat(20)}`;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const GROUP: Hex = `0x${"33".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const TX: Hex = `0x${"7e".repeat(32)}`;

const config = {
  kind: 1,
  creditSource: 1,
  creditParam: ZERO,
  creditor: ZERO,
  creditScope: 1,
  creditMode: 1,
  minVote: -(2n ** 53n - 1n),
  maxVote: 2n ** 53n - 1n,
  perEntryCap: 0n,
  participationStart: 1_800_000_000_000n,
  participationEnd: 0n,
  votingStart: 1_800_000_000_000n,
  votingEnd: 0n,
  firstResult: 1_800_086_400_000n,
  gaps: [86_400_000n],
  rolling: true,
  scheduleEnd: 0n,
  timeLock: 3_600_000n,
  winnersPerResult: 1,
  maxEntriesPerAuthor: 255,
  outcomeTemplateHash: ZERO,
  ballots: 1,
  threshold: 0n,
  holdMs: 0n,
  maxWinners: 0,
};

const fieldNames = (fields: readonly (readonly [string, unknown])[]) =>
  fields.map(([name]) => name);

describe("decision operations", () => {
  const create = decisionCreate(
    PRINCIPAL,
    { kind: "wallet", address: WALLET },
    {
      waveId: WAVE,
      expectedVersion: 4,
      submitGroup: { groupId: GROUP, version: 0 },
      voteGroup: { groupId: ZERO, version: 0 },
      metadataCid: `0x01551220${"44".repeat(32)}`,
      decision: config,
    }
  );

  it("drafts DECISION_CREATE with the wallet as signer", () => {
    expect(create.primaryType).toBe("DecisionCreate");
    expect(create.request).toMatchObject({
      opType: "DECISION_CREATE",
      principal: PRINCIPAL,
      keyType: 1,
      signer: WALLET,
    });
  });

  it("names the body's and the config's fields as the codec and the pinned typed data do", () => {
    const body = create.request.body as Record<string, unknown>;
    const decision = body["decision"] as Record<string, unknown>;
    const types = pinnedTypes("DecisionCreate");
    expect(Object.keys(body)).toEqual(fieldNames(DECISION_CREATE_BODY.fields));
    expect(Object.keys(decision)).toEqual(fieldNames(DECISION_CONFIG.fields));
    expect(Object.keys(body)).toEqual(
      types?.["DecisionCreateBody"]?.map((field) => field.name)
    );
    expect(Object.keys(decision)).toEqual(
      types?.["DecisionConfig"]?.map((field) => field.name)
    );
  });

  it("writes 64-bit values as decimal strings and keeps small ones as numbers", () => {
    const decision = (create.request.body as Record<string, unknown>)[
      "decision"
    ] as Record<string, unknown>;
    expect(decision).toMatchObject({
      kind: 1,
      minVote: "-9007199254740991",
      maxVote: "9007199254740991",
      firstResult: "1800086400000",
      gaps: ["86400000"],
      rolling: true,
      timeLock: "3600000",
      winnersPerResult: 1,
      maxEntriesPerAuthor: 255,
      threshold: "0",
      holdMs: "0",
      maxWinners: 0,
    });
    expect(create.request.body).toMatchObject({
      waveId: WAVE,
      expectedVersion: 4,
      submitGroup: { groupId: GROUP, version: 0 },
    });
  });

  it("drafts DECISION_OPEN with nothing prepaid", () => {
    const open = decisionOpen(
      PRINCIPAL,
      { kind: "wallet", address: WALLET },
      { decisionId: TX, expectedConfigVersion: 1 }
    );
    expect(open.primaryType).toBe("DecisionOpen");
    expect(open.request.body).toEqual({
      decisionId: TX,
      expectedConfigVersion: 1,
      workCreditAU: "0",
      workFundTokens: "0",
    });
    expect(Object.keys(open.request.body)).toEqual(
      pinnedTypes("DecisionOpen")?.["DecisionOpenBody"]?.map(
        (field) => field.name
      )
    );
  });

  it("names the decision step 1 makes: ObjectId(txId, 0, 0x0601)", () => {
    expect(createdDecisionId(TX)).toBe(objectId(TX, 0, 0x0601));
  });
});
