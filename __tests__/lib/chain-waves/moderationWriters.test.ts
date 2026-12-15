import { bytesToString, type Hex } from "viem";
import type { Config } from "wagmi";
import type { OperationSchema } from "@/lib/chain/codec/ops";
import { bytes32, set, struct, u32, u64, u8 } from "@/lib/chain/codec/schema";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
  verifyDraft,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { pinnedTypes } from "@/lib/chain-identity/typedDataTypes";
import { DocClass, docCid, docCommitment } from "@/lib/chain-waves/docs";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import {
  MAX_MODERATION_SUBJECTS,
  moderationDisqualify,
} from "@/lib/chain-waves/moderationOps";
import {
  disqualifyChainEntry,
  MAX_REASON_LENGTH,
  moderationReasonDocument,
} from "@/lib/chain-waves/moderationWriters";
import { draftOf, VOTER, WALLET } from "./wavesDraftFixture";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    readTx: jest.fn(),
    uploadDoc: jest.fn(),
    getState: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getWave: jest.fn(),
    getWaveRights: jest.fn(),
    getDecision: jest.fn(),
    getEntry: jest.fn(),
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
const NOW = 1_797_000_000_000;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const OTHER_WAVE: Hex = `0x${"23".repeat(32)}`;
const DECISION: Hex = `0x${"d4".repeat(32)}`;
const ENTRY: Hex = `0x${"e4".repeat(32)}`;
const ENTRY_LOW: Hex = `0x${"0e".repeat(32)}`;
const AUTHOR: Hex = `0x${"a7".repeat(32)}`;
const REASON_HASH: Hex = `0x${"5a".repeat(32)}`;
const NONCE_WORD: Hex = `0x${"9c".repeat(16)}${"00".repeat(16)}`;
const TX: Hex = `0x${"c3".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const REASON = "Not the artist's own work.";

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const run = runOperation as jest.Mock;
const actor = { kind: "wallet", address: WALLET } as const;

const entry = (overrides: Record<string, unknown> = {}) =>
  ({
    entryId: ENTRY,
    legacyId: null,
    decisionId: DECISION,
    author: AUTHOR,
    version: 3,
    status: "active",
    total: "120",
    ...overrides,
  }) as never;

const decision = (overrides: Record<string, unknown> = {}) =>
  ({
    decisionId: DECISION,
    legacyId: null,
    waveId: WAVE,
    configVersion: 2,
    status: "published",
    phase: "open",
    kind: "rank",
    config: {},
    due: false,
    ...overrides,
  }) as never;

const wave = (overrides: Record<string, unknown> = {}) =>
  ({
    waveId: WAVE,
    legacyId: null,
    version: 4,
    controller: AUTHOR,
    status: "open",
    policyVersion: 5,
    ...overrides,
  }) as never;

const rightsAre = (rights: { isManager: boolean; isModerator?: boolean }) =>
  gateway.getWaveRights.mockResolvedValue({
    waveId: WAVE,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    ...rights,
  });

const inBlock = {
  draft: {
    txId: TX,
    typedData: {
      primaryType: "ModerationDecide",
      message: { header: { expiresAt: String(NOW + 600_000) } },
    },
  },
  status: { status: "in_block" as const, height: 75_400 },
};

const input = (overrides: Record<string, unknown> = {}) => ({
  dropId: ENTRY,
  reason: REASON,
  ...overrides,
});

/** The reason document the writer stored, parsed. */
const storedDocument = (): Record<string, unknown> =>
  JSON.parse(
    bytesToString(uploadDoc.mock.calls.at(-1)?.[0] as Uint8Array)
  ) as Record<string, unknown>;

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  uploadDoc.mockResolvedValue({});
  gateway.getEntry.mockResolvedValue(entry());
  gateway.getDecision.mockResolvedValue(decision());
  gateway.getWave.mockResolvedValue(wave());
  rightsAre({ isManager: false, isModerator: true });
  run.mockReset();
});

afterEach(() => {
  clock.mockRestore();
});

describe("MODERATION_DECIDE", () => {
  const disqualify = (subjects: { entryId: Hex; version: number }[]) =>
    moderationDisqualify(VOTER, actor, {
      waveId: `0x${"22".repeat(32)}`,
      policyVersion: 5,
      subjects,
      reasonHash: REASON_HASH,
    });

  it("disqualifies with action 1, until 0, against the wave's policy version", () => {
    expect(disqualify([{ entryId: ENTRY, version: 3 }])).toEqual({
      primaryType: "ModerationDecide",
      request: {
        opType: "MODERATION_DECIDE",
        principal: VOTER,
        keyType: 1,
        signer: WALLET.toLowerCase(),
        body: {
          waveId: WAVE,
          policyVersion: 5,
          action: 1,
          subjects: [{ subjectId: ENTRY, version: 3 }],
          reasonHash: REASON_HASH,
          until: "0",
        },
      },
    });
  });

  it("names the body's fields as the pinned typed data does", () => {
    const body = disqualify([{ entryId: ENTRY, version: 3 }]).request
      .body as Record<string, unknown>;
    const types = pinnedTypes("ModerationDecide");
    expect(Object.keys(body)).toEqual(
      types?.["ModerationDecideBody"]?.map((field) => field.name)
    );
    expect(
      Object.keys((body["subjects"] as Record<string, unknown>[])[0] ?? {})
    ).toEqual(types?.["SubjectRef"]?.map((field) => field.name));
  });

  it("lists the subjects ascending by entry id, as the chain's set takes them", () => {
    const body = disqualify([
      { entryId: `0x${"E4".repeat(32)}`, version: 3 },
      { entryId: ENTRY_LOW, version: 1 },
    ]).request.body as { subjects: unknown };
    expect(body.subjects).toEqual([
      { subjectId: ENTRY_LOW, version: 1 },
      { subjectId: ENTRY, version: 3 },
    ]);
  });

  it("drafts a body whose digest under the pinned types is the chain codec's txId", () => {
    const subjectRef = struct("SubjectRef", [
      ["subjectId", bytes32],
      ["version", u32],
    ]);
    const schema: OperationSchema = {
      opType: 0x0504,
      opVersion: 1,
      name: "MODERATION_DECIDE",
      primaryType: "ModerationDecide",
      body: struct("ModerationDecideBody", [
        ["waveId", bytes32],
        ["policyVersion", u32],
        ["action", u8],
        ["subjects", set(subjectRef, MAX_MODERATION_SUBJECTS)],
        ["reasonHash", bytes32],
        ["until", u64],
      ]),
    };
    const operation = disqualify([
      { entryId: ENTRY, version: 3 },
      { entryId: ENTRY_LOW, version: 1 },
    ]);
    const draft = draftOf(
      schema,
      {},
      {
        waveId: WAVE,
        policyVersion: 5,
        action: 1,
        subjects: [
          { subjectId: ENTRY_LOW, version: 1 },
          { subjectId: ENTRY, version: 3 },
        ],
        reasonHash: REASON_HASH,
        until: 0n,
      },
      operation.request.body as Record<string, unknown>
    );
    expect(() =>
      verifyDraft(draft, operation.request, operation.primaryType)
    ).not.toThrow();
  });

  it.each([
    ["no subject", [], "subjects must hold 1 to 16 entries; got 0"],
    [
      "17 subjects",
      Array.from({ length: 17 }, (_, index) => ({
        entryId: `0x${(index + 1).toString(16).padStart(64, "0")}` as Hex,
        version: 1,
      })),
      "subjects must hold 1 to 16 entries; got 17",
    ],
    [
      "an entry twice",
      [
        { entryId: ENTRY, version: 3 },
        { entryId: ENTRY.toUpperCase().replace("0X", "0x") as Hex, version: 3 },
      ],
      `subjects names ${ENTRY} twice`,
    ],
    [
      "a zero entry id",
      [{ entryId: ZERO, version: 1 }],
      "subjects[0].entryId is not a non-zero 32-byte word",
    ],
    [
      "version 0",
      [{ entryId: ENTRY, version: 0 }],
      "subjects[0].version is out of range",
    ],
  ])("refuses %s", (_name, subjects, message) => {
    expect(() => disqualify(subjects)).toThrow(new RangeError(message));
  });

  it("refuses a zero reason hash", () => {
    expect(() =>
      moderationDisqualify(VOTER, actor, {
        waveId: WAVE,
        policyVersion: 5,
        subjects: [{ entryId: ENTRY, version: 3 }],
        reasonHash: ZERO,
      })
    ).toThrow("reasonHash is not a non-zero 32-byte word");
  });
});

describe("the reason document", () => {
  it("commits to its bytes under docClass 4 with the nonce it carries", () => {
    const document = moderationReasonDocument({
      nonceWord: NONCE_WORD,
      waveId: `0x${"22".repeat(32)}`,
      subjects: [{ entryId: ENTRY, version: 3 }],
      moderator: VOTER,
      reason: REASON,
      createdAt: NOW,
    });
    expect(JSON.parse(bytesToString(document.bytes))).toEqual({
      v: 1,
      kind: "moderation",
      nonce: NONCE_WORD.slice(0, 34),
      wave: WAVE,
      action: "disqualify",
      subjects: [{ entry: ENTRY, version: 3 }],
      moderator: VOTER,
      reason: REASON,
      created_at: NOW,
    });
    expect(DocClass.MODERATION_REASON).toBe(4);
    expect(document.reasonHash).toBe(
      docCommitment(4, NONCE_WORD, document.bytes)
    );
    expect(document.cid).toBe(docCid(document.bytes));
  });
});

describe("disqualifyChainEntry", () => {
  it("stores the reason, then signs MODERATION_DECIDE with the wallet against the wave's policy and the entry's version", async () => {
    run.mockResolvedValueOnce(inBlock);
    const onStage = jest.fn();

    const receipt = await disqualifyChainEntry(
      config,
      WALLET,
      input({ reason: `  ${REASON}\n`, onStage })
    );

    const stored = storedDocument();
    expect(stored).toMatchObject({
      kind: "moderation",
      wave: WAVE,
      action: "disqualify",
      subjects: [{ entry: ENTRY, version: 3 }],
      moderator: VOTER,
      reason: REASON,
      created_at: NOW,
    });
    const bytes = uploadDoc.mock.calls[0]?.[0] as Uint8Array;
    const nonceWord = `${stored["nonce"] as string}${"00".repeat(16)}` as Hex;
    const [request, primaryType] = run.mock.calls[0] ?? [];
    expect(primaryType).toBe("ModerationDecide");
    expect(request).toMatchObject({
      opType: "MODERATION_DECIDE",
      principal: VOTER,
      keyType: 1,
      signer: WALLET.toLowerCase(),
      body: {
        waveId: WAVE,
        policyVersion: 5,
        action: 1,
        subjects: [{ subjectId: ENTRY, version: 3 }],
        reasonHash: docCommitment(4, nonceWord, bytes),
        until: "0",
      },
    });
    expect(receipt).toEqual({
      entryId: ENTRY,
      txId: TX,
      reasonCid: docCid(bytes),
    });
    expect(uploadDoc.mock.invocationCallOrder[0]).toBeLessThan(
      run.mock.invocationCallOrder[0] ?? 0
    );
    expect(onStage).toHaveBeenCalledWith("preparing");
  });

  it("takes a manager's rights from a gateway that doesn't name moderators", async () => {
    gateway.getWaveRights.mockResolvedValue({
      waveId: WAVE,
      principalId: VOTER,
      active: true,
      waveOpen: true,
      isManager: true,
    });
    run.mockResolvedValueOnce(inBlock);
    await expect(
      disqualifyChainEntry(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
  });

  it.each([
    [
      "a member who neither manages nor moderates",
      { isManager: false, isModerator: false },
    ],
    ["a former manager the gateway no longer names", { isManager: false }],
  ])(
    "refuses %s before anything is stored or signed",
    async (_name, rights) => {
      rightsAre(rights);
      await expect(
        disqualifyChainEntry(config, WALLET, input())
      ).rejects.toThrow(
        "Only a wave manager or moderator can disqualify an entry here."
      );
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it.each(["withdrawn", "disqualified", "winner"])(
    "refuses an entry that is %s",
    async (status) => {
      gateway.getEntry.mockResolvedValue(entry({ status }));
      await expect(
        disqualifyChainEntry(config, WALLET, input())
      ).rejects.toThrow(
        "This entry is no longer in the running, so it can't be disqualified."
      );
      expect(run).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["a result is due", { due: true }],
    [
      "an archived decision is still counting one",
      { status: "archived", phase: "settling" },
    ],
  ])("refuses while %s", async (_name, overrides) => {
    gateway.getDecision.mockResolvedValue(decision(overrides));
    const refused = disqualifyChainEntry(config, WALLET, input());
    await expect(refused).rejects.toThrow(
      "This decision's result hasn't been counted yet, so this can't change until it is."
    );
    // It names the decision, so the dialog can offer to count its result.
    await expect(refused).rejects.toMatchObject({
      resultName: "RESULT_PENDING",
      decisionId: DECISION,
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("disqualifies an entry of an ended decision", async () => {
    gateway.getDecision.mockResolvedValue(decision({ status: "ended" }));
    run.mockResolvedValueOnce(inBlock);
    await expect(
      disqualifyChainEntry(config, WALLET, input())
    ).resolves.toMatchObject({ entryId: ENTRY });
  });

  it("refuses in a closed wave", async () => {
    gateway.getWave.mockResolvedValue(wave({ status: "closed" }));
    await expect(disqualifyChainEntry(config, WALLET, input())).rejects.toThrow(
      "This wave is closed, so its entries can't be disqualified."
    );
    expect(gateway.getWaveRights).not.toHaveBeenCalled();
  });

  it("refuses a wave the gateway answers for under another id", async () => {
    gateway.getWave.mockResolvedValue(wave({ waveId: OTHER_WAVE }));
    const failure: unknown = await disqualifyChainEntry(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainOperationError);
    expect(failure).toMatchObject({ reason: "draft_mismatch" });
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a wave the 6529 Network doesn't hold", async () => {
    gateway.getWave.mockResolvedValue(null);
    await expect(disqualifyChainEntry(config, WALLET, input())).rejects.toThrow(
      "This wave isn't on the 6529 Network."
    );
  });

  it.each([
    ["an empty reason", " \n ", "Write the reason for the disqualification."],
    [
      "a reason over the limit",
      "x".repeat(MAX_REASON_LENGTH + 1),
      `The reason can be at most ${MAX_REASON_LENGTH} characters.`,
    ],
  ])("refuses %s before anything is read", async (_name, reason, message) => {
    await expect(
      disqualifyChainEntry(config, WALLET, input({ reason }))
    ).rejects.toThrow(message);
    expect(identityByWallet).not.toHaveBeenCalled();
  });

  it("refuses in 6529 Desktop before anything is read or signed", async () => {
    await expect(
      disqualifyChainEntry(config, WALLET, input({ inDesktop: true }))
    ).rejects.toThrow("doesn't work in 6529 Desktop yet");
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("reads a disqualification signed that no block held in time as pending", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock.draft);
        throw new ChainOperationError("timeout", "Stopped waiting.");
      }
    );
    const failure: unknown = await disqualifyChainEntry(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainOperationError);
    expect(failure).toMatchObject({ reason: "timeout" });
    expect((failure as Error).message).toContain("isn't in a block yet");
  });
});

describe("disqualifyChainEntry near a result time", () => {
  const MINUTE = 60_000;
  const HOUR = 3_600_000;
  const RESULT_SOON =
    "This decision counts its next result in less than a minute, too soon for a disqualification to reach a block before it. Nothing was signed. Try again after that result is counted.";
  const LATE_DRAFT =
    "The 6529 Network gateway drafted this disqualification to expire later than the page asked. Nothing was signed. Try again.";

  /** A published rank decision that counts its next result at `at`. */
  const resultAt = (at: number, overrides: Record<string, unknown> = {}) =>
    decision({
      config: { firstResult: String(NOW - HOUR) },
      nextResultTime: at,
      ...overrides,
    });

  /** The request the writer handed to the chain write. */
  const sentRequest = () =>
    run.mock.calls[0]?.[0] as { readonly expiresAt?: number } | undefined;

  /** Runs the write with a gateway draft that expires at `expiresAt`. */
  const draftExpiring = (expiresAt: number) =>
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign({
          ...inBlock.draft,
          typedData: {
            ...inBlock.draft.typedData,
            message: { header: { expiresAt: String(expiresAt) } },
          },
        });
        return inBlock;
      }
    );

  const walletSign = () =>
    (
      (walletSigner as jest.Mock).mock.results[0]?.value as {
        sign: jest.Mock;
      }
    ).sign;

  it.each([
    ["exactly a minute away", MINUTE],
    ["less than a minute away", MINUTE - 1],
    ["passed but not yet due at the head", -1],
  ])(
    "refuses a result %s before anything is stored or signed",
    async (_name, lead) => {
      gateway.getDecision.mockResolvedValue(resultAt(NOW + lead));
      await expect(
        disqualifyChainEntry(config, WALLET, input())
      ).rejects.toThrow(RESULT_SOON);
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("signs a minute and a millisecond before a result, with the draft expiring at the result time", async () => {
    gateway.getDecision.mockResolvedValue(resultAt(NOW + MINUTE + 1));
    run.mockResolvedValueOnce(inBlock);
    await expect(
      disqualifyChainEntry(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    // The draft has 60,001 ms to reach a block.
    expect(sentRequest()?.expiresAt).toBe(NOW + MINUTE + 1);
  });

  it("refuses when the result comes within a minute while the reason is stored", async () => {
    gateway.getDecision.mockResolvedValue(resultAt(NOW + 90_000));
    uploadDoc.mockImplementationOnce(async () => {
      clock.mockReturnValue(NOW + 30_000);
      return {};
    });
    await expect(disqualifyChainEntry(config, WALLET, input())).rejects.toThrow(
      RESULT_SOON
    );
    expect(uploadDoc).toHaveBeenCalledTimes(1);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ["half an hour away", NOW + 30 * MINUTE],
    ["just inside the gateway's hour", NOW + HOUR - 1],
  ])("drafts to expire at a result time %s", async (_name, at) => {
    gateway.getDecision.mockResolvedValue(resultAt(at));
    run.mockResolvedValueOnce(inBlock);
    await disqualifyChainEntry(config, WALLET, input());
    expect(sentRequest()?.expiresAt).toBe(at);
  });

  it.each([
    ["at the end of the gateway's hour", NOW + HOUR],
    ["beyond the gateway's hour", NOW + 2 * HOUR],
  ])(
    "drafts to expire after the gateway's hour, not later, when the result is %s",
    async (_name, at) => {
      gateway.getDecision.mockResolvedValue(resultAt(at));
      run.mockResolvedValueOnce(inBlock);
      await disqualifyChainEntry(config, WALLET, input());
      expect(sentRequest()?.expiresAt).toBe(NOW + HOUR);
    }
  );

  it("refuses a draft that expires after the gateway's hour, before the wallet signs, when the result is later", async () => {
    gateway.getDecision.mockResolvedValue(resultAt(NOW + 2 * HOUR));
    draftExpiring(NOW + HOUR + 1);
    await expect(disqualifyChainEntry(config, WALLET, input())).rejects.toThrow(
      LATE_DRAFT
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("refuses a draft that expires after the result time, before the wallet signs", async () => {
    const at = NOW + 30 * MINUTE;
    gateway.getDecision.mockResolvedValue(resultAt(at));
    draftExpiring(at + 1);
    await expect(disqualifyChainEntry(config, WALLET, input())).rejects.toThrow(
      LATE_DRAFT
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("signs a draft that expires at the result time", async () => {
    const at = NOW + 30 * MINUTE;
    gateway.getDecision.mockResolvedValue(resultAt(at));
    draftExpiring(at);
    await expect(
      disqualifyChainEntry(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["an ended", { status: "ended" }],
    ["an archived", { status: "archived" }],
  ])(
    "takes no limit from %s decision's result time, which counts no result",
    async (_name, overrides) => {
      gateway.getDecision.mockResolvedValue(resultAt(NOW + 1_000, overrides));
      run.mockResolvedValueOnce(inBlock);
      await expect(
        disqualifyChainEntry(config, WALLET, input())
      ).resolves.toMatchObject({ txId: TX });
      expect(sentRequest()).not.toHaveProperty("expiresAt");
    }
  );

  it("leaves the expiry to the gateway for a published decision that counts no result", async () => {
    gateway.getDecision.mockResolvedValue(
      resultAt(NOW + 1_000, { config: { firstResult: "0" } })
    );
    run.mockResolvedValueOnce(inBlock);
    await disqualifyChainEntry(config, WALLET, input());
    expect(sentRequest()).not.toHaveProperty("expiresAt");
  });
});
