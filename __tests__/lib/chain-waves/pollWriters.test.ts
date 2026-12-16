import { bytesToString, type Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { docCid, docCommitment } from "@/lib/chain-waves/docs";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { createdPollId } from "@/lib/chain-waves/pollOps";
import {
  chainPollDraftRefusal,
  ChainPollPendingError,
  checkPollCloseTime,
  MIN_POLL_OPEN_MS,
  pollExpiresAt,
  writeChainPollCreate,
} from "@/lib/chain-waves/pollWriters";
import { VOTER, WALLET } from "./wavesDraftFixture";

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
    countOpenWavePolls: jest.fn(),
    getTdhDay: jest.fn(),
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
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** The TDH day in force at NOW: its UTC day, which began 14 h 40 min ago. */
const TDH_DAY = Math.floor(NOW / DAY);
/** When the next TDH day can apply. */
const NEXT_TDH_DAY_AT = (TDH_DAY + 1) * DAY;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const OTHER_WAVE: Hex = `0x${"23".repeat(32)}`;
const TX: Hex = `0x${"c3".repeat(32)}`;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const readiness = chainGateway.getReadiness as jest.Mock;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const uploadDoc = chainGateway.uploadDoc as jest.Mock;
const run = runOperation as jest.Mock;

const wave = (overrides: Record<string, unknown> = {}) =>
  ({
    waveId: WAVE,
    legacyId: null,
    version: 4,
    controller: VOTER,
    status: "open",
    policyVersion: 5,
    ...overrides,
  }) as never;

const rightsAre = (isManager: boolean) =>
  gateway.getWaveRights.mockResolvedValue({
    waveId: WAVE,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    isManager,
  });

const inBlock = (expiresAt = NOW + HOUR) => ({
  draft: {
    txId: TX,
    typedData: {
      primaryType: "PollCreate",
      message: { header: { expiresAt: String(expiresAt) } },
    },
  },
  status: { status: "in_block" as const, height: 75_400 },
});

const input = (overrides: Record<string, unknown> = {}) => ({
  waveId: WAVE,
  scope: "wave-uuid",
  question: "Which one?",
  options: [" Red ", "Blue", "Green"],
  multichoice: false,
  anonymous: true,
  onlyPosters: true,
  closeTime: NOW + DAY,
  ...overrides,
});

/** The poll document the writer stored, parsed. */
const storedDocument = (): Record<string, unknown> =>
  JSON.parse(
    bytesToString(uploadDoc.mock.calls.at(-1)?.[0] as Uint8Array)
  ) as Record<string, unknown>;

/** The request the writer handed to the chain write. */
const sentRequest = () =>
  run.mock.calls[0]?.[0] as
    | {
        readonly expiresAt?: number;
        readonly body: Record<string, unknown>;
      }
    | undefined;

/** Runs the write with a gateway draft that expires at `expiresAt`. */
const draftExpiring = (expiresAt: number) =>
  run.mockImplementationOnce(
    async (
      _request: unknown,
      _type: unknown,
      signer: { sign: (draft: unknown) => Promise<unknown> }
    ) => {
      await signer.sign(inBlock(expiresAt).draft);
      return inBlock(expiresAt);
    }
  );

const walletSign = () =>
  (
    (walletSigner as jest.Mock).mock.results[0]?.value as {
      sign: jest.Mock;
    }
  ).sign;

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  readiness.mockResolvedValue({ ready: true });
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  uploadDoc.mockResolvedValue({});
  gateway.getWave.mockResolvedValue(wave());
  rightsAre(true);
  gateway.countOpenWavePolls.mockResolvedValue(3);
  gateway.getTdhDay.mockResolvedValue(TDH_DAY);
  run.mockReset();
});

afterEach(() => {
  clock.mockRestore();
});

describe("writeChainPollCreate", () => {
  it("checks the gateway first, stores the document, then signs POLL_CREATE committing to it", async () => {
    run.mockResolvedValueOnce(inBlock());
    const onStage = jest.fn();

    const receipt = await writeChainPollCreate(
      config,
      WALLET,
      input({ onStage })
    );

    const stored = storedDocument();
    expect(stored).toEqual({
      v: 1,
      kind: "poll",
      nonce: expect.stringMatching(/^0x[0-9a-f]{32}$/),
      wave: WAVE,
      author: VOTER,
      question: "Which one?",
      options: ["Red", "Blue", "Green"],
      multichoice: false,
      anonymous: true,
      created_at: NOW,
    });
    const bytes = uploadDoc.mock.calls[0]?.[0] as Uint8Array;
    const nonceWord = `${stored["nonce"] as string}${"00".repeat(16)}` as Hex;
    const [request, primaryType] = run.mock.calls[0] ?? [];
    expect(primaryType).toBe("PollCreate");
    expect(request).toMatchObject({
      opType: "POLL_CREATE",
      principal: VOTER,
      keyType: 1,
      signer: WALLET.toLowerCase(),
      expiresAt: NOW + HOUR,
      body: {
        waveId: WAVE,
        optionsHash: docCommitment(11, nonceWord, bytes),
        optionCount: 3,
        maxChoices: 1,
        closeTime: String(NOW + DAY),
        minTdh: "1",
        onlyPosters: true,
        snapshotDay: TDH_DAY,
      },
    });
    expect(receipt).toEqual({
      pollId: createdPollId(TX),
      txId: TX,
      documentCid: docCid(bytes),
    });
    // The gateway's readiness before any read; the document before the
    // wallet signs.
    const first = readiness.mock.invocationCallOrder[0] ?? Infinity;
    for (const read of [
      identityByWallet,
      gateway.getWave,
      gateway.getWaveRights,
      gateway.countOpenWavePolls,
      gateway.getTdhDay,
      uploadDoc,
    ]) {
      expect(first).toBeLessThan(read.mock.invocationCallOrder[0] ?? 0);
    }
    expect(uploadDoc.mock.invocationCallOrder[0]).toBeLessThan(
      run.mock.invocationCallOrder[0] ?? 0
    );
    expect(gateway.countOpenWavePolls).toHaveBeenCalledWith(
      WAVE,
      16,
      undefined
    );
    expect(onStage).toHaveBeenCalledWith("preparing");
  });

  it("lets a ballot pick every choice of a poll that takes many", async () => {
    run.mockResolvedValueOnce(inBlock());
    await writeChainPollCreate(config, WALLET, input({ multichoice: true }));
    expect(sentRequest()?.body).toMatchObject({
      optionCount: 3,
      maxChoices: 3,
    });
    expect(storedDocument()).toMatchObject({ multichoice: true });
  });

  it("holds before any read, upload or signature while the gateway catches up", async () => {
    readiness.mockResolvedValue({ ready: false, notReady: "catching up" });
    await expect(
      writeChainPollCreate(config, WALLET, input())
    ).rejects.toMatchObject({ reason: "not_ready" });
    expect(identityByWallet).not.toHaveBeenCalled();
    expect(gateway.getWave).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    [
      "a closed wave",
      () => gateway.getWave.mockResolvedValue(wave({ status: "closed" })),
      "This wave is closed, so it can't take new polls.",
    ],
    [
      "a wallet that doesn't manage the wave",
      () => rightsAre(false),
      "Only the wave's creator and admins can make polls here.",
    ],
    [
      "a wallet with no rights in the wave",
      () => gateway.getWaveRights.mockResolvedValue(null),
      "Only the wave's creator and admins can make polls here.",
    ],
    [
      "a wave whose open poll count could not be verified",
      () => gateway.countOpenWavePolls.mockResolvedValue(null),
      "We couldn't verify how many polls are open in this wave. Nothing was signed.",
    ],
    [
      "a wave with 16 open polls",
      () => gateway.countOpenWavePolls.mockResolvedValue(16),
      "This wave already has 16 open polls. Wait for one to close.",
    ],
    [
      "a wave whose own count says it has 16 open polls",
      () => gateway.getWave.mockResolvedValue(wave({ openPolls: 16 })),
      "This wave already has 16 open polls. Wait for one to close.",
    ],
    [
      "a TDH day whose next day has begun but not yet applied",
      () => gateway.getTdhDay.mockResolvedValue(TDH_DAY - 1),
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later.",
    ],
    [
      "a TDH day still in force 10 minutes into the next UTC day",
      () => clock.mockReturnValue(NEXT_TDH_DAY_AT + 10 * MINUTE),
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later.",
    ],
    [
      "a TDH day still in force as the next UTC day starts",
      () => clock.mockReturnValue(NEXT_TDH_DAY_AT),
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later.",
    ],
    [
      "a TDH day that may change within 5 minutes",
      () => clock.mockReturnValue(NEXT_TDH_DAY_AT - 5 * MINUTE),
      "The 6529 Network's daily TDH update is due at 00:00 UTC, which leaves too little time for a poll sent now. Try again after the update. Nothing was signed.",
    ],
    [
      "a poll too long for 6529.io to read",
      () => undefined,
      "This poll is too long to store. Shorten the message or the choices. Nothing was signed.",
      { question: "x".repeat(256 * 1024) },
    ],
    [
      "a chain with no TDH day (the gateway's 404)",
      () => gateway.getTdhDay.mockResolvedValue(null),
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later.",
    ],
  ] as [string, () => unknown, string, Record<string, unknown>?][])(
    "refuses %s before anything is stored or signed",
    async (_name, arrange, message, overrides = {}) => {
      arrange();
      await expect(
        writeChainPollCreate(config, WALLET, input(overrides))
      ).rejects.toThrow(message);
      expect(uploadDoc).not.toHaveBeenCalled();
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("takes the wave's own count of open polls without paging its polls", async () => {
    gateway.getWave.mockResolvedValue(wave({ openPolls: 15 }));
    run.mockResolvedValueOnce(inBlock());
    await expect(
      writeChainPollCreate(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(gateway.countOpenWavePolls).not.toHaveBeenCalled();
  });

  it("signs up to 5 minutes before the next TDH day can apply", async () => {
    clock.mockReturnValue(NEXT_TDH_DAY_AT - 5 * MINUTE - 1);
    run.mockResolvedValueOnce(inBlock());
    await expect(
      writeChainPollCreate(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
  });

  it("names the chain's TDH day, not the day of the page's clock", async () => {
    // A page whose clock runs behind the chain's: it is still the day
    // before on the page.
    gateway.getTdhDay.mockResolvedValue(TDH_DAY + 1);
    run.mockResolvedValueOnce(inBlock());
    await writeChainPollCreate(config, WALLET, input());
    expect(sentRequest()?.body).toMatchObject({ snapshotDay: TDH_DAY + 1 });
  });

  it("drafts to expire when the next TDH day can apply, when that comes first", async () => {
    clock.mockReturnValue(NEXT_TDH_DAY_AT - 30 * MINUTE);
    run.mockResolvedValueOnce(inBlock(NEXT_TDH_DAY_AT));
    await writeChainPollCreate(config, WALLET, input());
    expect(sentRequest()?.expiresAt).toBe(NEXT_TDH_DAY_AT);
  });

  it("refuses a draft the gateway gives an expiry past the TDH day's end, before the wallet signs", async () => {
    clock.mockReturnValue(NEXT_TDH_DAY_AT - 30 * MINUTE);
    draftExpiring(NEXT_TDH_DAY_AT + 1);
    await expect(writeChainPollCreate(config, WALLET, input())).rejects.toThrow(
      "The 6529 Network gateway drafted this poll to expire later than the page asked."
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("refuses when the next UTC day starts while the document is stored", async () => {
    clock.mockReturnValue(NEXT_TDH_DAY_AT - 6 * MINUTE);
    uploadDoc.mockImplementationOnce(async () => {
      clock.mockReturnValue(NEXT_TDH_DAY_AT + MINUTE);
      return {};
    });
    await expect(writeChainPollCreate(config, WALLET, input())).rejects.toThrow(
      "The 6529 Network doesn't have today's TDH yet, so it can't take polls. Try again later."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses when the TDH day may change while the document is stored", async () => {
    clock.mockReturnValue(NEXT_TDH_DAY_AT - 6 * MINUTE);
    uploadDoc.mockImplementationOnce(async () => {
      clock.mockReturnValue(NEXT_TDH_DAY_AT - 4 * MINUTE);
      return {};
    });
    await expect(writeChainPollCreate(config, WALLET, input())).rejects.toThrow(
      "The 6529 Network's daily TDH update is due at 00:00 UTC"
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a wave the gateway answers for under another id", async () => {
    gateway.getWave.mockResolvedValue(wave({ waveId: OTHER_WAVE }));
    const failure: unknown = await writeChainPollCreate(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainOperationError);
    expect(failure).toMatchObject({ reason: "draft_mismatch" });
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ["one choice", { options: ["Red"] }, "A poll needs 2 to 32 choices."],
    [
      "33 choices",
      { options: Array.from({ length: 33 }, (_, i) => `${i}`) },
      "A poll needs 2 to 32 choices.",
    ],
    [
      "an empty choice",
      { options: ["Red", "  "] },
      "A poll needs 2 to 32 choices.",
    ],
    [
      "a choice over 500 characters",
      { options: ["Red", "x".repeat(501)] },
      "Each choice can be at most 500 characters.",
    ],
    [
      "the same choice twice",
      { options: ["Red", " Red"] },
      "Each choice must be different.",
    ],
    [
      "a close under 10 minutes away",
      { closeTime: NOW + MIN_POLL_OPEN_MS - 1 },
      "A poll has to stay open for at least 10 minutes.",
    ],
    [
      "a close over 30 days away",
      { closeTime: NOW + 30 * DAY + 1 },
      "A poll can stay open for at most 30 days.",
    ],
  ])(
    "refuses %s before anything is read",
    async (_name, overrides, message) => {
      await expect(
        writeChainPollCreate(config, WALLET, input(overrides))
      ).rejects.toThrow(message);
      expect(readiness).not.toHaveBeenCalled();
      expect(identityByWallet).not.toHaveBeenCalled();
    }
  );

  it("takes 32 choices of 500 characters, closing in 10 minutes or 30 days", async () => {
    for (const overrides of [
      {
        options: Array.from({ length: 32 }, (_, i) => `${i}`.padEnd(500, "x")),
      },
      { closeTime: NOW + MIN_POLL_OPEN_MS },
      { closeTime: NOW + 30 * DAY },
    ]) {
      run.mockResolvedValueOnce(inBlock());
      await expect(
        writeChainPollCreate(config, WALLET, input(overrides))
      ).resolves.toMatchObject({ txId: TX });
    }
  });

  it("refuses in 6529 Desktop before anything is read or signed", async () => {
    await expect(
      writeChainPollCreate(config, WALLET, input({ inDesktop: true }))
    ).rejects.toThrow("Making a poll doesn't work in 6529 Desktop yet");
    expect(readiness).not.toHaveBeenCalled();
    expect(uploadDoc).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses when the close comes within 10 minutes while the document is stored", async () => {
    uploadDoc.mockImplementationOnce(async () => {
      clock.mockReturnValue(NOW + 2 * MINUTE);
      return {};
    });
    await expect(
      writeChainPollCreate(
        config,
        WALLET,
        input({ closeTime: NOW + 11 * MINUTE })
      )
    ).rejects.toThrow("A poll has to stay open for at least 10 minutes.");
    expect(run).not.toHaveBeenCalled();
  });

  it("drafts to expire at the close when that is within the hour", async () => {
    run.mockResolvedValueOnce(inBlock(NOW + 20 * MINUTE));
    await writeChainPollCreate(
      config,
      WALLET,
      input({ closeTime: NOW + 20 * MINUTE })
    );
    expect(sentRequest()?.expiresAt).toBe(NOW + 20 * MINUTE);
  });

  it("refuses a draft the gateway gives a later expiry, before the wallet signs", async () => {
    draftExpiring(NOW + HOUR + 1);
    await expect(writeChainPollCreate(config, WALLET, input())).rejects.toThrow(
      "The 6529 Network gateway drafted this poll to expire later than the page asked."
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("signs a draft that expires when asked", async () => {
    draftExpiring(NOW + HOUR);
    await expect(
      writeChainPollCreate(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it("reads a poll signed that no block held in time as pending, with its id", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock().draft);
        throw new ChainOperationError("timeout", "Stopped waiting.");
      }
    );
    const failure: unknown = await writeChainPollCreate(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainPollPendingError);
    expect(failure).toMatchObject({ reason: "timeout" });
    const bytes = uploadDoc.mock.calls[0]?.[0] as Uint8Array;
    expect((failure as ChainPollPendingError).receipt).toEqual({
      pollId: createdPollId(TX),
      txId: TX,
      documentCid: docCid(bytes),
    });
  });
});

describe("chainPollDraftRefusal", () => {
  const draft = (overrides: Record<string, unknown> = {}) => ({
    inDesktop: false,
    options: [" Red ", "Blue"],
    closeTime: NOW + DAY,
    ...overrides,
  });

  it.each([
    [
      "6529 Desktop",
      { inDesktop: true },
      "Making a poll doesn't work in 6529 Desktop yet. Nothing was signed. Open this wave on 6529.io in your web browser to do it.",
    ],
    ["one choice", { options: ["Red"] }, "A poll needs 2 to 32 choices."],
    [
      "the same choice twice",
      { options: ["Red", " Red"] },
      "Each choice must be different.",
    ],
    [
      "a close under 10 minutes away",
      { closeTime: NOW + MIN_POLL_OPEN_MS - 1 },
      "A poll has to stay open for at least 10 minutes.",
    ],
    [
      "a close over 30 days away",
      { closeTime: NOW + 30 * DAY + 1 },
      "A poll can stay open for at most 30 days.",
    ],
  ])("says the writer would refuse %s", (_name, overrides, sentence) => {
    expect(chainPollDraftRefusal(draft(overrides), NOW)).toBe(sentence);
  });

  it("is null for a poll the writer takes", () => {
    expect(chainPollDraftRefusal(draft(), NOW)).toBeNull();
  });
});

describe("the close time and the draft's expiry", () => {
  it.each([
    ["in the middle of the TDH day", NOW],
    [
      "just over 5 minutes before the next TDH day can apply",
      NEXT_TDH_DAY_AT - 5 * MINUTE - 1,
    ],
  ])(
    "keeps every close the page takes within the chain's rule, %s",
    (_name, now) => {
      for (const closeTime of [
        now + MIN_POLL_OPEN_MS,
        now + 30 * MINUTE,
        now + HOUR,
        now + 7 * DAY,
        now + 30 * DAY,
      ]) {
        expect(() => checkPollCloseTime(closeTime, now)).not.toThrow();
        const expiresAt = pollExpiresAt(closeTime, now, TDH_DAY);
        // The chain: closeTime at or after expiresAt, at most 30 days after.
        expect(closeTime).toBeGreaterThanOrEqual(expiresAt);
        expect(closeTime - expiresAt).toBeLessThanOrEqual(30 * DAY);
        expect(expiresAt).toBeLessThanOrEqual(now + HOUR);
        expect(expiresAt).toBeLessThanOrEqual(NEXT_TDH_DAY_AT);
        expect(expiresAt).toBeGreaterThan(now);
      }
    }
  );
});
