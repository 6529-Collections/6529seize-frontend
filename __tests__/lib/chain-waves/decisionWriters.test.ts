import type { Hex } from "viem";
import type { Config } from "wagmi";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import { ApiCompetitionRulesInputTypeEnum } from "@/generated/models/ApiCompetitionRulesInput";
import { ApiWaveCreditScope } from "@/generated/models/ApiWaveCreditScope";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { derivedId } from "@/lib/chain/codec/ids";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
  runOperation,
} from "@/lib/chain-identity/operation";
import { createdDecisionId } from "@/lib/chain-waves/decisionOps";
import {
  chainDecisionNow,
  openChainDecision,
  sentStepOne,
  writeChainDecision,
} from "@/lib/chain-waves/decisionWriters";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { VOTER, WALLET } from "./wavesDraftFixture";
import { echoDraft } from "../chain-identity/echoDraftFixture";
import { chainWavesErrorMessage } from "@/components/chain-waves/chainWavesErrorMessage";
import type { ChainDraftRequest } from "@/lib/chain-identity/gateway";
import { walletSigner } from "@/lib/chain-identity/signers";
import { sentStepOneOf } from "@/lib/chain-waves/decisionNote";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    // The node is ready: each writer reads that first.
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    getIdentity: jest.fn(),
    uploadDoc: jest.fn(),
    readTx: jest.fn(),
    draft: jest.fn(),
    submit: jest.fn(),
    getTx: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getWave: jest.fn(),
    getWaveRights: jest.fn(),
    getGroup: jest.fn(),
    getDecision: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followInBlock: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));

const config = {} as Config;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const GROUP_UUID = "5c0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const GROUP = derivedId(
  `0x${GROUP_UUID.replace(/-/g, "")}${"00".repeat(16)}`,
  0n,
  0x0401
);
const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
const OPEN_TX: Hex = `0x${"c2".repeat(32)}`;
const DECISION = createdDecisionId(CREATE_TX);
const DAY = 86_400_000;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const run = runOperation as jest.Mock;

const inBlock = (txId: Hex, primaryType: string) => ({
  draft: {
    txId,
    typedData: {
      primaryType,
      message: { header: { expiresAt: "1896410000000" } },
    },
  },
  status: { status: "in_block" as const, height: 57_100 },
});

const draft = (): ApiCompetitionDraftInput =>
  ({
    title: "Pick of the week",
    description: null,
    participation: {
      scope: { group_id: GROUP_UUID },
      no_of_applications_allowed_per_participant: 1,
      required_media: [],
      required_metadata: [],
      signature_required: false,
      terms: null,
      period: { min: null, max: null },
    },
    voting: {
      scope: { group_id: null },
      credit_type: ApiWaveCreditType.Tdh,
      credit_scope: ApiWaveCreditScope.Wave,
      credit_category: null,
      creditor_id: null,
      signature_required: false,
      period: { min: null, max: null },
      forbid_negative_votes: true,
    },
    rules: {
      type: ApiCompetitionRulesInputTypeEnum.Rank,
      winning_threshold: null,
      winning_threshold_min_duration_ms: null,
      max_winners: null,
      max_votes_per_identity_to_drop: null,
      time_lock_ms: null,
      decisions_strategy: {
        first_decision_time: Date.now() + 7 * DAY,
        subsequent_decisions: [],
        is_rolling: false,
      },
    },
    outcomes: [],
    presentation: [],
  }) as ApiCompetitionDraftInput;

const draftDecision = (overrides: Record<string, unknown> = {}) =>
  ({
    decisionId: DECISION,
    legacyId: null,
    waveId: WAVE,
    configVersion: 1,
    status: "draft",
    kind: "rank",
    due: false,
    config: { firstResult: String(Date.now() + 7 * DAY) },
    ...overrides,
  }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  uploadDoc.mockResolvedValue({});
  gateway.getWave.mockResolvedValue({
    waveId: WAVE,
    legacyId: WAVE_UUID,
    version: 4,
    controller: VOTER,
    status: "open",
    policyVersion: 1,
  });
  gateway.getWaveRights.mockResolvedValue({
    waveId: WAVE,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    isManager: true,
  });
  gateway.getGroup.mockResolvedValue({
    groupId: GROUP,
    legacyId: GROUP_UUID,
    version: 2,
  });
  gateway.getDecision.mockResolvedValue(draftDecision());
  run.mockReset();
  run
    .mockResolvedValueOnce(inBlock(CREATE_TX, "DecisionCreate"))
    .mockResolvedValueOnce(inBlock(OPEN_TX, "DecisionOpen"));
});

const publish = (onProgress = jest.fn(), onCreated = jest.fn()) =>
  writeChainDecision(config, WALLET, {
    waveId: WAVE,
    scope: WAVE_UUID,
    draft: draft(),
    onProgress,
    onCreated,
  });

describe("writeChainDecision", () => {
  it("creates the decision, then opens it, both signed by the wallet", async () => {
    const onProgress = jest.fn();
    const onCreated = jest.fn();
    const receipt = await publish(onProgress, onCreated);

    expect(receipt).toEqual({
      decisionId: DECISION,
      createTxId: CREATE_TX,
      waveId: WAVE,
      openTxId: OPEN_TX,
    });
    expect(run).toHaveBeenCalledTimes(2);
    const [create, open] = run.mock.calls.map((call) => call[0]);
    expect(run.mock.calls.map((call) => call[1])).toEqual([
      "DecisionCreate",
      "DecisionOpen",
    ]);
    expect(create).toMatchObject({
      opType: "DECISION_CREATE",
      principal: VOTER,
      keyType: 1,
      signer: WALLET,
      body: {
        waveId: WAVE,
        expectedVersion: 4,
        submitGroup: { groupId: GROUP, version: 0 },
        voteGroup: { groupId: `0x${"00".repeat(32)}`, version: 0 },
        decision: { kind: 1, minVote: "0", maxEntriesPerAuthor: 1 },
      },
    });
    expect(open).toMatchObject({
      opType: "DECISION_OPEN",
      keyType: 1,
      body: { decisionId: DECISION, expectedConfigVersion: 1 },
    });
    // The decision document is stored before step 1 is signed.
    expect(uploadDoc).toHaveBeenCalledTimes(1);
    expect(create.body.metadataCid).toBe(uploadDoc.mock.calls[0]?.[1]);
    expect(onCreated).toHaveBeenCalledWith({
      decisionId: DECISION,
      createTxId: CREATE_TX,
      waveId: WAVE,
    });
    expect(onProgress.mock.calls).toEqual([
      [1, "preparing"],
      [2, "preparing"],
    ]);
  });

  it("refuses a signer who doesn't manage the wave before anything is stored or signed", async () => {
    gateway.getWaveRights.mockResolvedValue({
      waveId: WAVE,
      principalId: VOTER,
      active: true,
      waveOpen: true,
      isManager: false,
    });
    await expect(publish()).rejects.toThrow(
      "Only a wave manager can create or open a decision here."
    );
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a group that isn't on the 6529 Network before signing", async () => {
    gateway.getGroup.mockResolvedValue(null);
    await expect(publish()).rejects.toThrow(
      "A group this decision uses isn't on the 6529 Network yet."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps step 1's decision when step 2 is refused, and doesn't say done", async () => {
    run.mockReset();
    run
      .mockResolvedValueOnce(inBlock(CREATE_TX, "DecisionCreate"))
      .mockRejectedValueOnce(
        new ChainOperationError("failed", "refused", "STALE_VERSION")
      );
    const onCreated = jest.fn();
    await expect(publish(jest.fn(), onCreated)).rejects.toBeInstanceOf(
      ChainOperationError
    );
    expect(onCreated).toHaveBeenCalledWith({
      decisionId: DECISION,
      createTxId: CREATE_TX,
      waveId: WAVE,
    });
  });

  it("tells the page step 1 as soon as the wallet signs it, and carries its expiresAt when no block holds it in time", async () => {
    run.mockReset();
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock(CREATE_TX, "DecisionCreate").draft);
        throw new ChainOperationError("timeout", "Stopped waiting.");
      }
    );
    const onSigned = jest.fn();
    const onCreated = jest.fn();
    const failure: unknown = await writeChainDecision(config, WALLET, {
      waveId: WAVE,
      scope: WAVE_UUID,
      draft: draft(),
      onSigned,
      onCreated,
    }).catch((error: unknown) => error);

    expect(onSigned).toHaveBeenCalledWith({
      decisionId: DECISION,
      createTxId: CREATE_TX,
      expiresAt: 1_896_410_000_000,
    });
    expect(onCreated).not.toHaveBeenCalled();
    expect(failure).toMatchObject({
      reason: "timeout",
      step: 1,
      receipt: { decisionId: DECISION, createTxId: CREATE_TX, waveId: WAVE },
      expiresAt: 1_896_410_000_000,
    });
  });

  const signedThen = (error: Error) => {
    run.mockReset();
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock(CREATE_TX, "DecisionCreate").draft);
        throw error;
      }
    );
    return writeChainDecision(config, WALLET, {
      waveId: WAVE,
      scope: WAVE_UUID,
      draft: draft(),
    }).catch((caught: unknown) => caught);
  };

  it.each([500, 501])(
    "reads a %s from the gateway after step 1 is signed as pending",
    async (status) => {
      const failure = await signedThen(
        new ChainGatewayError(status, "ERROR", "The gateway failed.")
      );
      expect(failure).toMatchObject({
        reason: "timeout",
        step: 1,
        receipt: { decisionId: DECISION, createTxId: CREATE_TX },
        expiresAt: 1_896_410_000_000,
      });
    }
  );

  it("keeps a 422 from the gateway after step 1 is signed a refusal", async () => {
    const failure = await signedThen(
      new ChainGatewayError(422, "ERROR", "The gateway refused it.")
    );
    expect(failure).toBeInstanceOf(ChainGatewayError);
  });

  const signThenSend = (mayStillSend: () => boolean) => {
    run.mockReset();
    const sent = jest.fn();
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock(CREATE_TX, "DecisionCreate").draft);
        sent();
        throw new Error("The send failed.");
      }
    );
    const onSigned = jest.fn();
    const failure = writeChainDecision(config, WALLET, {
      waveId: WAVE,
      scope: WAVE_UUID,
      draft: draft(),
      onSigned,
      mayStillSend,
    }).catch((error: unknown) => error);
    return { failure, sent, onSigned };
  };

  it("keeps step 1 unsent when another tab sent its own while the wallet asked", async () => {
    const { failure, sent, onSigned } = signThenSend(() => false);
    expect(await failure).toMatchObject({ sentElsewhere: true });
    expect(sent).not.toHaveBeenCalled();
    expect(onSigned).not.toHaveBeenCalled();
  });

  it("sends step 1 when no other tab sent one while the wallet asked", async () => {
    const { failure, sent, onSigned } = signThenSend(() => true);
    expect(await failure).toMatchObject({ message: "The send failed." });
    expect(sent).toHaveBeenCalledTimes(1);
    expect(onSigned).toHaveBeenCalledTimes(1);
  });

  it("ends step 1 when another device took the nonce asked for: one signature, the reason, and no step 1 to follow", async () => {
    // The real write path, after a write this browser sent is still held.
    const operation = jest.requireActual<
      typeof import("@/lib/chain-identity/operation")
    >("@/lib/chain-identity/operation");
    run.mockReset();
    run.mockImplementation(operation.runOperation);
    const keyId = `0x${"00".repeat(12)}${WALLET.slice(2)}`;
    localStorage.setItem(
      "6529.chainIdentity.sentNonces.v1",
      JSON.stringify({
        [`${VOTER.toLowerCase()}:${keyId.toLowerCase()}:0`]: [
          {
            nonce: "41",
            txId: `0x${"0e".repeat(32)}`,
            expiresAt: Date.now() + 600_000,
          },
        ],
      })
    );
    (chainGateway.getTx as jest.Mock).mockResolvedValue({ status: "pending" });
    (chainGateway.draft as jest.Mock).mockImplementation(
      async (request: ChainDraftRequest) =>
        echoDraft(request, "DecisionCreate", 41n, {
          expiresAt: Date.now() + 3_600_000,
        })
    );
    (chainGateway.submit as jest.Mock).mockRejectedValue(
      new ChainGatewayError(422, "inadmissible", "0x0301 NONCE, detail 41")
    );
    const sign = jest.fn(async () => `0x${"12".repeat(65)}`);
    (walletSigner as jest.Mock).mockReturnValueOnce({ keyType: 1, sign });
    // As the page does: the signature writes a note, and a note already
    // there means another tab sent step 1.
    let noted = false;
    const failure: unknown = await writeChainDecision(config, WALLET, {
      waveId: WAVE,
      scope: WAVE_UUID,
      draft: draft(),
      onSigned: () => {
        noted = true;
      },
      mayStillSend: () => !noted,
    }).catch((error: unknown) => error);

    expect((chainGateway.draft as jest.Mock).mock.calls[0][0]).toMatchObject({
      nonce: "42",
    });
    expect(sign).toHaveBeenCalledTimes(1);
    expect(chainGateway.draft).toHaveBeenCalledTimes(1);
    expect(chainWavesErrorMessage("en-US", failure, "decision")).toBe(
      "Another change from this wallet went first. Try again."
    );
    // The page drops the note it made at the signature.
    expect(sentStepOneOf(failure)).toBeNull();
    expect(isRefusedNotFinal(failure)).toBe(false);
    localStorage.clear();
  });

  it("keeps a 500 before any signature a plain failure", async () => {
    run.mockReset();
    run.mockRejectedValueOnce(
      new ChainGatewayError(500, "ERROR", "The gateway failed.")
    );
    const failure: unknown = await writeChainDecision(config, WALLET, {
      waveId: WAVE,
      scope: WAVE_UUID,
      draft: draft(),
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainGatewayError);
  });
});

describe("chainDecisionNow", () => {
  it.each([
    ["a draft that can still be opened", draftDecision(), "draft"],
    [
      "a draft past its first result time",
      draftDecision({ config: { firstResult: String(Date.now() - DAY) } }),
      "too_late",
    ],
    [
      "a published decision",
      draftDecision({ status: "published" }),
      "published",
    ],
    ["no decision", null, null],
  ])("says where %s stands", async (_name, decision, now) => {
    gateway.getDecision.mockResolvedValue(decision);
    await expect(chainDecisionNow(DECISION)).resolves.toBe(now);
  });
});

describe("sentStepOne", () => {
  it.each([
    ["no node holds it", null, "gone"],
    ["on its way", { status: "pending" }, "pending"],
    ["in a block", { status: "in_block" }, "in_block"],
    ["in a final block", { status: "in_block", final: true }, "final"],
    ["final", { status: "final" }, "final"],
    [
      "refused in a block not final",
      { status: "failed", final: false },
      "in_block",
    ],
    ["refused once final", { status: "failed", final: true }, "failed"],
  ])("says where step 1 stands when %s", async (_name, tx, stage) => {
    (chainGateway.readTx as jest.Mock).mockResolvedValue({ tx, heights: {} });
    await expect(sentStepOne(CREATE_TX)).resolves.toBe(stage);
  });
});

describe("openChainDecision", () => {
  it("opens a draft left by an earlier step 1", async () => {
    run.mockReset();
    run.mockResolvedValueOnce(inBlock(OPEN_TX, "DecisionOpen"));
    await openChainDecision(config, WALLET, {
      decisionId: DECISION,
      scope: WAVE_UUID,
    });
    expect(run).toHaveBeenCalledTimes(1);
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      opType: "DECISION_OPEN",
      body: { decisionId: DECISION, expectedConfigVersion: 1 },
    });
  });

  it("refuses a draft whose first result time has passed", async () => {
    gateway.getDecision.mockResolvedValue(
      draftDecision({ config: { firstResult: String(Date.now() - DAY) } })
    );
    await expect(
      openChainDecision(config, WALLET, {
        decisionId: DECISION,
        scope: WAVE_UUID,
      })
    ).rejects.toThrow("first result time has passed");
    await expect(
      openChainDecision(config, WALLET, {
        decisionId: DECISION,
        scope: WAVE_UUID,
      })
    ).rejects.toMatchObject({ tooLate: true });
    expect(run).not.toHaveBeenCalled();
  });

  it("does nothing for a decision already open", async () => {
    gateway.getDecision.mockResolvedValue(
      draftDecision({ status: "published" })
    );
    await openChainDecision(config, WALLET, {
      decisionId: DECISION,
      scope: WAVE_UUID,
    });
    expect(run).not.toHaveBeenCalled();
  });
});
