import { encodeAbiParameters, keccak256, stringToBytes, type Hex } from "viem";
import type { Config } from "wagmi";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainNonceGoneError,
  ChainOperationError,
  draftOperation,
  runOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import { usableSessionKey } from "@/lib/chain-identity/session";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { legacyObjectId } from "@/lib/chain-waves/ids";
import {
  writeChainPollBallot,
  writeChainVote,
  writeChainWaveRating,
  loneClusterCid,
} from "@/lib/chain-waves/writers";
import { DECISION, ENTRY, VOTER, WALLET } from "./wavesDraftFixture";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { followInBlock, followedInBlock } from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    // The node is ready: each writer reads that first.
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    getTx: jest.fn(),
    getState: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getEntry: jest.fn(),
    getEntryByLegacy: jest.fn(),
    getDecision: jest.fn(),
    getVoterVotes: jest.fn(),
    getPoll: jest.fn(),
    getPollByLegacy: jest.fn(),
    findPollBallot: jest.fn(),
    getTdhWallet: jest.fn(),
    getTdhDayWallet: jest.fn(),
    getWave: jest.fn(),
    getWaveByLegacy: jest.fn(),
    getWaveRatingsByRater: jest.fn(),
  },
}));
/** A draft as far as the write runner reads it, with its signed fee. */
function mockDraft(primaryType: string, maxFee = "100") {
  return {
    txId: `0x${"77".repeat(32)}`,
    typedData: {
      primaryType,
      message: { header: { maxFee, maxWork: "300000" } },
    },
    unsigned: "0x4001",
    fee: { maxFee, maxWork: "300000", sizeBytes: 300 },
  };
}

jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  runOperation: jest.fn(),
  // The session key's path drafts first, to check the fee against its cap.
  draftOperation: jest.fn(async (_request: unknown, primaryType: string) =>
    mockDraft(primaryType)
  ),
  submitAndAwait: jest.fn(async () => ({ status: "in_block" })),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  followInBlock: jest.fn(),
  followedInBlock: jest.fn(() => []),
}));
jest.mock("@/lib/chain-identity/session", () => ({
  ...jest.requireActual("@/lib/chain-identity/session"),
  usableSessionKey: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
}));

const config = {} as Config;
const DROP_UUID = "6f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const OTHER_WALLET = "0x2222222222222222222222222222222222222222";
const KEY = {
  principalId: VOTER,
  keyId: `0x${"aa".repeat(32)}`,
  publicKeyHex: "0x01",
  keyPair: {} as CryptoKeyPair,
  grantId: `0x${"bb".repeat(32)}`,
  expiresAtMs: Date.now() + 86_400_000,
};

// An imported drop's entry, poll and wave ids derive from its UUID.
const DROP_ENTRY = legacyObjectId(DROP_UUID, 0x0603);
const DROP_POLL = legacyObjectId(DROP_UUID, 0x060b);
const DROP_WAVE = legacyObjectId(DROP_UUID, 0x0501);
// Who wrote the edited entry: each of its versions names the same author.
const AUTHOR: Hex = `0x${"a7".repeat(32)}`;

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;

/** A decision taking votes: open window, votes from -100 to 1000. */
const OPEN_CONFIG = {
  creditScope: 1,
  votingStart: "0",
  votingEnd: "0",
  minVote: "-100",
  maxVote: "1000",
  perEntryCap: "0",
};
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const run = runOperation as jest.Mock;
const sessionKey = usableSessionKey as jest.Mock;
const getTx = chainGateway.getTx as jest.Mock;
const getState = chainGateway.getState as jest.Mock;

const lastRequest = () => run.mock.calls.at(-1)?.[0];
const lastSigner = () => run.mock.calls.at(-1)?.[2];

beforeEach(() => {
  jest.clearAllMocks();
  identityByWallet.mockResolvedValue({
    principalId: VOTER,
    wallets: [WALLET, OTHER_WALLET],
  });
  sessionKey.mockResolvedValue(null);
  run.mockResolvedValue({});
  gateway.getEntry.mockImplementation(
    async (id) =>
      ({ entryId: id, decisionId: DECISION, status: "active" }) as never
  );
  gateway.getDecision.mockResolvedValue({
    decisionId: DECISION,
    configVersion: 2,
    status: "published",
    due: false,
    config: OPEN_CONFIG,
  } as never);
  gateway.getVoterVotes.mockResolvedValue({
    decisionId: DECISION,
    voter: VOTER,
    votes: [
      { entryId: DROP_ENTRY.toUpperCase(), value: "10", updatedHeight: 88 },
    ],
  } as never);
});

describe("writeChainVote", () => {
  it("drafts VOTE_SET for the drop's entry with the vote it replaces", async () => {
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });

    expect(gateway.getEntry).toHaveBeenCalledWith(DROP_ENTRY, undefined);
    expect(lastRequest()).toMatchObject({
      opType: "VOTE_SET",
      principal: VOTER,
      keyType: 1,
      signer: WALLET,
      body: {
        decisionId: DECISION,
        expectedConfigVersion: 2,
        entryId: DROP_ENTRY,
        amount: "25",
        priorVoteVersion: "88",
        budgetScope: 1,
      },
    });
    expect(run.mock.calls.at(-1)?.[4]).toBe("included");
  });

  it("resolves sent, saying the wallet is asked and then the vote sent", async () => {
    const stages: string[] = [];
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _primaryType: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(mockDraft("VoteSet"));
        return {};
      }
    );

    await expect(
      writeChainVote(config, WALLET, {
        dropId: DROP_UUID,
        amount: 25n,
        onStage: (stage) => stages.push(stage),
      })
    ).resolves.toBe("sent");

    expect(stages).toEqual(["wallet", "sending"]);
  });

  it("replaces the vote this browser saw a block take when the head read missed it", async () => {
    const held = [
      {
        txId: `0x${"7e".repeat(32)}`,
        primaryType: "VoteSet",
        scope: DROP_UUID,
        entry: DROP_ENTRY.toLowerCase(),
        wallet: WALLET.toLowerCase(),
        phase: "in_block",
        resultName: null,
        amount: 7,
        height: 95,
      },
      // Another wallet's vote, and one refused: neither is replaced.
      {
        primaryType: "VoteSet",
        scope: DROP_UUID,
        entry: DROP_ENTRY.toLowerCase(),
        wallet: OTHER_WALLET.toLowerCase(),
        phase: "in_block",
        resultName: null,
        amount: 9,
        height: 99,
      },
      {
        primaryType: "VoteSet",
        scope: DROP_UUID,
        entry: DROP_ENTRY.toLowerCase(),
        wallet: WALLET.toLowerCase(),
        phase: "in_block",
        resultName: "STALE_VERSION",
        amount: 8,
        height: 98,
      },
    ];
    // One read per vote; the transaction is read again each time.
    (followedInBlock as jest.Mock)
      .mockReturnValueOnce(held)
      .mockReturnValueOnce(held);
    getTx.mockResolvedValue({ status: "in_block", height: 95 });

    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 7n })
    ).resolves.toBe("unchanged");
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });

    expect(lastRequest()).toMatchObject({
      body: { amount: "25", priorVoteVersion: "95" },
    });
    expect(getTx).toHaveBeenCalledWith(`0x${"7e".repeat(32)}`, undefined);
  });

  /** This browser's vote on the drop a block took, as the follower keeps it. */
  const heldRecord = (extra: Record<string, unknown> = {}) => ({
    txId: `0x${"7e".repeat(32)}`,
    primaryType: "VoteSet",
    scope: DROP_UUID,
    entry: DROP_ENTRY.toLowerCase(),
    wallet: WALLET.toLowerCase(),
    phase: "in_block",
    resultName: null,
    amount: 7,
    height: 95,
    ...extra,
  });

  it("takes the held vote at the height the chain gives it now", async () => {
    (followedInBlock as jest.Mock).mockReturnValueOnce([heldRecord()]);
    getTx.mockResolvedValueOnce({ status: "final", height: 97 });
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });
    expect(lastRequest()).toMatchObject({
      body: { priorVoteVersion: "97" },
    });
  });

  it.each([
    ["no longer found", null],
    ["back in the pool", { status: "pending" }],
    ["refused", { status: "failed", height: 95 }],
    ["at the head's height", { status: "in_block", height: 88 }],
  ])(
    "leaves the head read standing when the held vote is %s",
    async (_case, tx) => {
      (followedInBlock as jest.Mock).mockReturnValueOnce([heldRecord()]);
      getTx.mockResolvedValueOnce(tx);
      await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });
      expect(lastRequest()).toMatchObject({
        body: { priorVoteVersion: "88" },
      });
    }
  );

  it("doesn't read a held vote at or below the head, waiting, or final", async () => {
    (followedInBlock as jest.Mock).mockReturnValueOnce([
      heldRecord({ height: 88 }),
      heldRecord({ phase: "waiting", height: 99 }),
      heldRecord({ phase: "final", height: 99 }),
    ]);
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });
    expect(getTx).not.toHaveBeenCalled();
    expect(lastRequest()).toMatchObject({
      body: { priorVoteVersion: "88" },
    });
  });

  it("counts a held vote of 0 as no vote, which the next replaces at version 0", async () => {
    const reset = [heldRecord({ amount: 0, height: 95 })];
    (followedInBlock as jest.Mock)
      .mockReturnValueOnce(reset)
      .mockReturnValueOnce(reset);
    getTx.mockResolvedValue({ status: "in_block", height: 95 });

    // The head read still has 10: voting 0 again sends nothing.
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 0n })
    ).resolves.toBe("unchanged");
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 10n });
    expect(lastRequest()).toMatchObject({
      body: { amount: "10", priorVoteVersion: "0" },
    });
  });

  it("takes a held vote kept without its entry version on an entry never edited", async () => {
    // Kept by a build from before records kept the entry version.
    (followedInBlock as jest.Mock).mockReturnValueOnce([
      heldRecord({ entry: undefined }),
    ]);
    getTx.mockResolvedValueOnce({ status: "in_block", height: 95 });
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });
    expect(lastRequest()).toMatchObject({
      body: { priorVoteVersion: "95" },
    });
  });

  it("takes no held vote kept without its entry version once the entry was edited", async () => {
    // The drop is under e's id; an edit replaced e with e'. The record
    // doesn't say which version its vote was on.
    const EDITED: Hex = `0x${"e7".repeat(32)}`;
    gateway.getEntry.mockImplementation(
      async (id) =>
        ({
          entryId: id,
          decisionId: DECISION,
          author: AUTHOR,
          status: id === ENTRY ? "edited" : "active",
        }) as never
    );
    getState.mockImplementation(async (key: string) => ({
      key,
      value: null,
      valueFields: key === `0x0617${ENTRY.slice(2)}` ? { next: EDITED } : null,
    }));
    gateway.getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VOTER,
      votes: [{ entryId: EDITED, value: "7", updatedHeight: 90 }],
    } as never);
    (followedInBlock as jest.Mock).mockReturnValueOnce([
      heldRecord({ scope: ENTRY, entry: undefined }),
    ]);
    await writeChainVote(config, WALLET, { dropId: ENTRY, amount: 20n });
    expect(getTx).not.toHaveBeenCalled();
    expect(lastRequest().body).toMatchObject({
      entryId: EDITED,
      priorVoteVersion: "90",
    });
  });

  it("names an entry made on the chain by its id", async () => {
    gateway.getVoterVotes.mockResolvedValue(null);
    await writeChainVote(config, WALLET, { dropId: ENTRY, amount: 1n });
    expect(gateway.getEntry).toHaveBeenCalledWith(ENTRY, undefined);
    expect(lastRequest().body.priorVoteVersion).toBe("0");
  });

  it("votes for an edited entry's latest version, against the vote held there", async () => {
    // 6529.io keeps the drop under e's id; an edit replaced e with e'.
    const EDITED: Hex = `0x${"e7".repeat(32)}`;
    gateway.getEntry.mockImplementation(
      async (id) =>
        ({
          entryId: id,
          decisionId: DECISION,
          author: AUTHOR,
          status: id === ENTRY ? "edited" : "active",
        }) as never
    );
    getState.mockImplementation(async (key: string) => ({
      key,
      value: null,
      valueFields: key === `0x0617${ENTRY.slice(2)}` ? { next: EDITED } : null,
    }));
    gateway.getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VOTER,
      votes: [
        { entryId: ENTRY, value: "100", updatedHeight: 40 },
        { entryId: EDITED, value: "7", updatedHeight: 90 },
      ],
    } as never);
    await writeChainVote(config, WALLET, { dropId: ENTRY, amount: 20n });
    expect(gateway.getEntry).toHaveBeenLastCalledWith(EDITED, undefined);
    expect(lastRequest().body).toMatchObject({
      entryId: EDITED,
      amount: "20",
      priorVoteVersion: "90",
    });
  });

  it("sends a repeat vote after an edit: a vote held on the version it replaced isn't the latest's", async () => {
    // The drop is under e's id; this browser saw a block take a vote of
    // 20 on e, and then an edit replaced e with e', resetting it.
    const EDITED: Hex = `0x${"e7".repeat(32)}`;
    gateway.getEntry.mockImplementation(
      async (id) =>
        ({
          entryId: id,
          decisionId: DECISION,
          author: AUTHOR,
          status: id === ENTRY ? "edited" : "active",
        }) as never
    );
    getState.mockImplementation(async (key: string) => ({
      key,
      value: null,
      valueFields: key === `0x0617${ENTRY.slice(2)}` ? { next: EDITED } : null,
    }));
    gateway.getVoterVotes.mockResolvedValue({
      decisionId: DECISION,
      voter: VOTER,
      votes: [{ entryId: ENTRY, value: "20", updatedHeight: 40 }],
    } as never);
    (followedInBlock as jest.Mock).mockReturnValueOnce([
      {
        txId: `0x${"7e".repeat(32)}`,
        primaryType: "VoteSet",
        scope: ENTRY,
        entry: ENTRY.toLowerCase(),
        wallet: WALLET.toLowerCase(),
        phase: "in_block",
        resultName: null,
        amount: 20,
        height: 95,
      },
    ]);
    getTx.mockResolvedValue({ status: "in_block", height: 95 });

    // The same 20 again, now on e'.
    await expect(
      writeChainVote(config, WALLET, { dropId: ENTRY, amount: 20n })
    ).resolves.toBe("sent");
    expect(lastRequest().body).toMatchObject({
      entryId: EDITED,
      amount: "20",
      priorVoteVersion: "0",
    });
    expect(getTx).not.toHaveBeenCalled();
  });

  it("signs with the session key when its grant lists VOTE_SET", async () => {
    sessionKey.mockResolvedValue({
      ...KEY,
      ops: [0x0102, 0x0606, 0x0608, 0x0701],
    });
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 3n });
    expect(draftOperation).toHaveBeenCalledTimes(1);
    expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
      keyType: 2,
      keyId: KEY.keyId,
      authRef: KEY.grantId,
    });
    expect(run).not.toHaveBeenCalled();
    expect(submitAndAwait).toHaveBeenCalledWith(
      expect.objectContaining({ txId: `0x${"77".repeat(32)}` }),
      [{ role: 0, keyType: 2, sig: undefined }],
      undefined,
      "included",
      // The submit's answer ends the write's turn (nonceTurn.ts).
      expect.any(Function)
    );
  });

  it("keeps the wallet a session key signs for on the vote it follows", async () => {
    sessionKey.mockResolvedValue({
      ...KEY,
      ops: [0x0102, 0x0606, 0x0608, 0x0701],
    });
    const draft = mockDraft("VoteSet");
    (draftOperation as jest.Mock).mockResolvedValueOnce({
      ...draft,
      typedData: {
        primaryType: "VoteSet",
        message: {
          header: {
            maxFee: "100",
            maxWork: "300000",
            expiresAt: "1796410000000",
          },
        },
      },
    });
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 3n });
    expect(followInBlock).toHaveBeenCalledWith(
      draft.txId,
      "VoteSet",
      1_796_410_000_000,
      { status: "in_block" },
      { scope: DROP_UUID, entry: DROP_ENTRY, amount: 3, wallet: WALLET }
    );
  });

  it("lets the wallet sign, saying the fee first, when it is above the key's cap", async () => {
    sessionKey.mockResolvedValue({
      ...KEY,
      ops: [0x0102, 0x0606, 0x0608, 0x0701],
    });
    // 10 $fake6529: far above 20 times a vote's fee at the floor.
    (draftOperation as jest.Mock).mockImplementationOnce(
      async (_request: unknown, primaryType: string) =>
        mockDraft(primaryType, (10n ** 19n).toString())
    );
    const walletSign = jest.fn(async () => "0x5167");
    const { walletSigner } = jest.requireMock("@/lib/chain-identity/signers");
    walletSigner.mockReturnValueOnce({ keyType: 1, sign: walletSign });
    run.mockImplementationOnce(
      async (
        _request: unknown,
        primaryType: string,
        signer: { sign: (draft: unknown) => Promise<string> }
      ) => {
        const draft = mockDraft(primaryType);
        await signer.sign(draft);
        return { draft, status: { status: "in_block" } };
      }
    );
    const onWalletFee = jest.fn();
    await writeChainVote(config, WALLET, {
      dropId: DROP_UUID,
      amount: 3n,
      onWalletFee,
    });
    // The key's draft is never signed; the wallet signs a draft of its own.
    expect(submitAndAwait).not.toHaveBeenCalled();
    expect(lastRequest()).toMatchObject({ keyType: 1, signer: WALLET });
    expect(lastSigner()).toMatchObject({ keyType: 1 });
    expect(onWalletFee).toHaveBeenCalledWith(100n);
    expect(onWalletFee.mock.invocationCallOrder[0]).toBeLessThan(
      walletSign.mock.invocationCallOrder[0]!
    );
  });

  it("reads the vote again, then drafts and signs once more, when another device took the nonce asked for", async () => {
    run.mockRejectedValueOnce(
      new ChainNonceGoneError(mockDraft("VoteSet") as never)
    );
    // The other device changed this vote: the second read has its version.
    gateway.getVoterVotes
      .mockResolvedValueOnce({
        decisionId: DECISION,
        voter: VOTER,
        votes: [{ entryId: DROP_ENTRY, value: "10", updatedHeight: 88 }],
      } as never)
      .mockResolvedValueOnce({
        decisionId: DECISION,
        voter: VOTER,
        votes: [{ entryId: DROP_ENTRY, value: "15", updatedHeight: 93 }],
      } as never);

    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n })
    ).resolves.toBe("sent");

    expect(gateway.getVoterVotes).toHaveBeenCalledTimes(2);
    expect(
      run.mock.calls.map(([request]) => request.body.priorVoteVersion)
    ).toEqual(["88", "93"]);
  });

  it("says nothing was sent when its second run is held, since the first draft was signed", async () => {
    run.mockRejectedValueOnce(
      new ChainNonceGoneError(mockDraft("VoteSet") as never)
    );
    (chainGateway.getReadiness as jest.Mock)
      .mockResolvedValueOnce({ ready: true })
      .mockResolvedValueOnce({ ready: false });

    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n })
    ).rejects.toMatchObject({
      reason: "not_ready",
      message:
        "The 6529 Network connection is catching up, so nothing was sent.",
      values: { held: "before_send" },
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("asks the wallet when the session key predates votes", async () => {
    sessionKey.mockResolvedValue(KEY);
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 3n });
    expect(lastRequest()).toMatchObject({ keyType: 1, signer: WALLET });
  });

  it("says so when the wallet has no identity or the drop no entry", async () => {
    identityByWallet.mockResolvedValueOnce(null);
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 1n })
    ).rejects.toThrow("This wallet has no identity on the 6529 Network yet.");

    gateway.getEntry.mockResolvedValueOnce(null);
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 1n })
    ).rejects.toThrow("This entry isn't on the 6529 Network.");

    await expect(
      writeChainVote(config, WALLET, { dropId: "temp-123", amount: 1n })
    ).rejects.toThrow("This entry isn't on the 6529 Network.");
    expect(run).not.toHaveBeenCalled();
  });

  describe("refuses before signing what the chain would refuse in a block", () => {
    const decisionWith = (fields: Record<string, unknown>) =>
      gateway.getDecision.mockResolvedValue({
        decisionId: DECISION,
        configVersion: 2,
        status: "published",
        due: false,
        ...fields,
        config: {
          ...OPEN_CONFIG,
          ...((fields["config"] as object | undefined) ?? {}),
        },
      } as never);

    it.each([
      [
        "a decision not open",
        { status: "draft" },
        5n,
        "This decision isn't open.",
      ],
      [
        "a decision counting its result",
        { due: true },
        5n,
        "This decision's result hasn't been counted yet, so this can't change until it is.",
      ],
      [
        "voting not started",
        { config: { votingStart: String(Date.now() + 600_000) } },
        5n,
        "Voting is closed in this decision.",
      ],
      [
        "voting ended",
        { config: { votingEnd: String(Date.now() - 600_000) } },
        5n,
        "Voting is closed in this decision.",
      ],
      [
        "a negative vote where none is allowed",
        { config: { minVote: "0" } },
        -5n,
        "Negative votes aren't allowed in this decision.",
      ],
      [
        "a vote above the range",
        { config: {} },
        1001n,
        "This vote is outside the range this decision allows.",
      ],
      [
        "a vote above the per-entry cap",
        { config: { perEntryCap: "50" } },
        -60n,
        "This vote is above the limit for one entry.",
      ],
    ])("%s", async (_why, fields, amount, sentence) => {
      decisionWith(fields);
      await expect(
        writeChainVote(config, WALLET, { dropId: DROP_UUID, amount })
      ).rejects.toThrow(sentence);
      expect(run).not.toHaveBeenCalled();
    });

    it("an entry no longer in the running", async () => {
      gateway.getEntry.mockImplementation(
        async (id) =>
          ({ entryId: id, decisionId: DECISION, status: "winner" }) as never
      );
      await expect(
        writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 5n })
      ).rejects.toThrow("This entry no longer takes votes.");
      expect(run).not.toHaveBeenCalled();
    });

    it("still takes a vote back to 0 from an ended decision", async () => {
      decisionWith({ status: "ended" });
      await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 0n });
      expect(lastRequest().body).toMatchObject({
        amount: "0",
        priorVoteVersion: "88",
      });
    });

    it("sends nothing for a vote equal to the current one, and says so", async () => {
      await expect(
        writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 10n })
      ).resolves.toBe("unchanged");
      gateway.getVoterVotes.mockResolvedValue(null);
      await expect(
        writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 0n })
      ).resolves.toBe("unchanged");
      expect(run).not.toHaveBeenCalled();
    });

    it("leaves a window's edge within a minute to the chain", async () => {
      decisionWith({ config: { votingEnd: String(Date.now() - 30_000) } });
      await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 5n });
      expect(run).toHaveBeenCalled();
    });
  });
});

describe("a write a block took", () => {
  const status = {
    status: "in_block" as const,
    height: 57_100,
    block: `0x${"ab".repeat(32)}`,
  };
  const draft = {
    ...mockDraft("VoteSet"),
    typedData: {
      primaryType: "VoteSet",
      message: {
        header: {
          maxFee: "100",
          maxWork: "300000",
          expiresAt: "1796410000000",
        },
      },
    },
  };

  it("is followed until its block is final", async () => {
    run.mockResolvedValueOnce({ draft, status });
    await writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n });
    expect(followInBlock).toHaveBeenCalledWith(
      draft.txId,
      "VoteSet",
      1_796_410_000_000,
      status,
      // The drop and the vote, to show it until 6529.io's list has it.
      { scope: DROP_UUID, entry: DROP_ENTRY, amount: 25, wallet: WALLET }
    );
  });

  it("is followed on when a block refused it and isn't final, and still refused", async () => {
    const refused = {
      status: "failed" as const,
      height: 57_100,
      final: false,
      result: { code: "0x0601", name: "STALE_VERSION", detail: 0 },
    };
    run.mockRejectedValueOnce(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: STALE_VERSION.",
        "STALE_VERSION",
        {},
        { status: refused, draft: draft as never }
      )
    );
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n })
    ).rejects.toMatchObject({ reason: "failed" });
    expect(followInBlock).toHaveBeenCalledWith(
      draft.txId,
      "VoteSet",
      1_796_410_000_000,
      refused,
      { scope: DROP_UUID, entry: DROP_ENTRY, amount: 25, wallet: WALLET }
    );
  });

  it("isn't followed when refused in a block the node doesn't call unfinal", async () => {
    run.mockRejectedValueOnce(
      new ChainOperationError(
        "failed",
        "refused",
        "STALE_VERSION",
        {},
        {
          status: { status: "failed", height: 57_100 },
          draft: draft as never,
        }
      )
    );
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n })
    ).rejects.toMatchObject({ reason: "failed" });
    expect(followInBlock).not.toHaveBeenCalled();
  });

  it("is never failed by its following, which says why it isn't followed", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    try {
      run.mockResolvedValueOnce({ draft, status });
      (followInBlock as jest.Mock).mockImplementationOnce(() => {
        throw new Error("storage");
      });
      await expect(
        writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 25n })
      ).resolves.toBe("sent");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]?.[0]).toContain(draft.txId);
      expect(warn.mock.calls[0]?.[0]).toContain("storage");
    } finally {
      warn.mockRestore();
    }
  });
});

describe("writeChainPollBallot", () => {
  const CID = `0x${"cc".repeat(32)}`;

  beforeEach(() => {
    gateway.getPoll.mockResolvedValue({
      pollId: DROP_POLL,
      snapshotDay: 30,
      status: "open",
      closeTime: Date.now() + 3_600_000,
      optionCount: 4,
      maxChoices: 2,
    } as never);
    gateway.findPollBallot.mockResolvedValue({
      cid: CID,
      selection: 1,
      version: 3,
    } as never);
  });

  it("goes through the first wallet the snapshot day's list holds", async () => {
    gateway.getTdhDayWallet.mockImplementation(async (_day, wallet) =>
      wallet === OTHER_WALLET
        ? ({ wallet, cid: CID, identityTdh: "9", walletCount: 2 } as never)
        : null
    );
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [2],
    });
    expect(gateway.getTdhDayWallet).toHaveBeenCalledWith(
      30,
      OTHER_WALLET,
      undefined
    );
    expect(gateway.getTdhWallet).not.toHaveBeenCalled();
    expect(gateway.findPollBallot).toHaveBeenCalledWith(
      DROP_POLL,
      CID,
      undefined
    );
    expect(lastRequest()).toMatchObject({
      opType: "POLL_BALLOT_SET",
      body: {
        pollId: DROP_POLL,
        selection: 0b10,
        priorVersion: 3,
        wallet: OTHER_WALLET,
      },
    });
  });

  it("reads the ballot again, then drafts and signs once more, when another device took the nonce asked for", async () => {
    gateway.getTdhDayWallet.mockImplementation(async (_day, wallet) =>
      wallet === OTHER_WALLET
        ? ({ wallet, cid: CID, identityTdh: "9", walletCount: 2 } as never)
        : null
    );
    run.mockRejectedValueOnce(
      new ChainNonceGoneError(mockDraft("PollBallotSet") as never)
    );
    // The other device changed this ballot: the second read has its version.
    // Not queued answers: one this test doesn't use would reach the next.
    let reads = 0;
    gateway.findPollBallot.mockImplementation(async () => {
      reads += 1;
      return reads === 1
        ? ({ cid: CID, selection: 1, version: 3 } as never)
        : ({ cid: CID, selection: 4, version: 4 } as never);
    });
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [2],
    });
    expect(gateway.findPollBallot).toHaveBeenCalledTimes(2);
    expect(
      run.mock.calls.map(([request]) => request.body.priorVersion)
    ).toEqual([3, 4]);
  });

  it("keys a ballot of a cluster above 16 wallets by the wallet's own cid", async () => {
    gateway.getTdhDayWallet.mockImplementation(async (_day, wallet) =>
      wallet === WALLET
        ? ({ wallet, cid: CID, identityTdh: "9", walletCount: 17 } as never)
        : null
    );
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [3],
    });
    // abi.encode(keccak256("6529.TdhIdentity.v1"), address[] [w]), hashed.
    const lone = keccak256(
      encodeAbiParameters(
        [{ type: "bytes32" }, { type: "address[]" }],
        [keccak256(stringToBytes("6529.TdhIdentity.v1")), [WALLET]]
      )
    );
    expect(loneClusterCid(WALLET)).toBe(lone);
    expect(gateway.findPollBallot).toHaveBeenCalledWith(
      DROP_POLL,
      lone,
      undefined
    );
  });

  it("answers through another wallet of a large cluster when the first is below the least TDH", async () => {
    gateway.getPoll.mockResolvedValue({
      pollId: DROP_POLL,
      snapshotDay: 30,
      status: "open",
      closeTime: Date.now() + 3_600_000,
      optionCount: 4,
      maxChoices: 2,
      minTdh: "10",
    } as never);
    gateway.getTdhDayWallet.mockImplementation(
      async (_day, wallet) =>
        ({
          wallet,
          cid: CID,
          identityTdh: "500",
          walletTdh: wallet === WALLET ? "3" : "40",
          walletCount: 17,
        }) as never
    );
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [2],
    });
    expect(lastRequest().body.wallet).toBe(OTHER_WALLET);
  });

  it("leaves the least TDH to the chain off the snapshot day", async () => {
    gateway.getPoll.mockResolvedValue({
      pollId: DROP_POLL,
      snapshotDay: 30,
      status: "open",
      closeTime: Date.now() + 3_600_000,
      optionCount: 4,
      maxChoices: 2,
      minTdh: "10",
    } as never);
    gateway.getTdhDayWallet.mockResolvedValue(undefined);
    gateway.getTdhWallet.mockResolvedValue({
      leaf: { wallet: WALLET, cid: CID, identityTdh: "9", walletCount: 1 },
    } as never);
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [2],
    });
    expect(run).toHaveBeenCalled();
  });

  it("reads today's list when the node no longer keeps the snapshot day", async () => {
    gateway.getTdhDayWallet.mockResolvedValue(undefined);
    gateway.getTdhWallet.mockResolvedValue({
      leaf: { wallet: WALLET, cid: CID, identityTdh: "9", walletCount: 1 },
    } as never);
    await writeChainPollBallot(config, WALLET, {
      pollId: DROP_UUID,
      optionNumbers: [3],
    });
    expect(lastRequest().body.wallet).toBe(WALLET);
  });

  it("says so when no wallet holds TDH", async () => {
    gateway.getTdhDayWallet.mockResolvedValue(null);
    await expect(
      writeChainPollBallot(config, WALLET, {
        pollId: DROP_UUID,
        optionNumbers: [1],
      })
    ).rejects.toThrow("holds TDH");
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ["a closed poll", { status: "closed" }, [2], "This poll is closed."],
    [
      "a poll past its close time",
      { closeTime: Date.now() - 120_000 },
      [2],
      "This poll is closed.",
    ],
    [
      "more options than the poll allows",
      {},
      [1, 2, 3],
      "That's more options than this poll allows.",
    ],
    [
      "an option the poll doesn't have",
      {},
      [5],
      "That's more options than this poll allows.",
    ],
    [
      "the answer already given",
      {},
      [1],
      "That's already your answer in this poll.",
    ],
    [
      "a cluster below the poll's least TDH on its snapshot day",
      { minTdh: "10" },
      [2],
      "You can't answer this poll.",
    ],
  ])("refuses %s before signing", async (_why, fields, options, sentence) => {
    gateway.getTdhDayWallet.mockResolvedValue({
      wallet: WALLET,
      cid: CID,
      identityTdh: "9",
      walletCount: 1,
    } as never);
    gateway.getPoll.mockResolvedValue({
      pollId: DROP_POLL,
      snapshotDay: 30,
      status: "open",
      closeTime: Date.now() + 3_600_000,
      optionCount: 4,
      maxChoices: 2,
      ...fields,
    } as never);
    await expect(
      writeChainPollBallot(config, WALLET, {
        pollId: DROP_UUID,
        optionNumbers: options,
      })
    ).rejects.toThrow(sentence);
    expect(run).not.toHaveBeenCalled();
  });
});

describe("writeChainWaveRating", () => {
  beforeEach(() => {
    gateway.getWave.mockResolvedValue({
      waveId: DROP_WAVE,
      controller: `0x${"0c".repeat(32)}`,
    } as never);
    gateway.getWaveRatingsByRater.mockResolvedValue([
      {
        rater: VOTER,
        target: DROP_WAVE,
        category: { id: repCategoryId("Quality"), name: "Quality" },
        value: 5,
        updatedHeight: 41,
      },
    ] as never);
  });

  it("replaces the rater's rating of the wave in that category", async () => {
    await writeChainWaveRating(config, WALLET, {
      waveId: DROP_UUID,
      category: "quality",
      value: 12n,
    });
    expect(gateway.getWave).toHaveBeenCalledWith(DROP_WAVE, undefined);
    expect(lastRequest()).toMatchObject({
      opType: "RATING_SET",
      body: {
        matter: 1,
        targetKind: 2,
        target: DROP_WAVE,
        categoryName: "quality",
        value: "12",
        priorVersion: "41",
      },
    });
  });

  it("reads the rating again, then drafts and signs once more, when another device took the nonce asked for", async () => {
    run.mockRejectedValueOnce(
      new ChainNonceGoneError(mockDraft("RatingSet") as never)
    );
    const ratedAt = (updatedHeight: number) => [
      {
        rater: VOTER,
        target: DROP_WAVE,
        category: { id: repCategoryId("Quality"), name: "Quality" },
        value: 5,
        updatedHeight,
      },
    ];
    // The other device changed this rating: the second read has its version.
    let reads = 0;
    gateway.getWaveRatingsByRater.mockImplementation(async () => {
      reads += 1;
      return ratedAt(reads === 1 ? 41 : 44) as never;
    });
    await writeChainWaveRating(config, WALLET, {
      waveId: DROP_UUID,
      category: "quality",
      value: 12n,
    });
    expect(gateway.getWaveRatingsByRater).toHaveBeenCalledTimes(2);
    expect(
      run.mock.calls.map(([request]) => request.body.priorVersion)
    ).toEqual(["41", "44"]);
  });

  it("starts a new category at version 0", async () => {
    await writeChainWaveRating(config, WALLET, {
      waveId: DROP_UUID,
      category: "Craft",
      value: 2n,
    });
    expect(lastRequest().body.priorVersion).toBe("0");
  });
});

describe("writeChainWaveRating on one's own wave", () => {
  it("refuses before signing, as the chain refuses a wave's controller", async () => {
    gateway.getWave.mockResolvedValue({
      waveId: DROP_WAVE,
      controller: VOTER.toUpperCase(),
    } as never);
    await expect(
      writeChainWaveRating(config, WALLET, {
        waveId: DROP_UUID,
        category: "",
        value: 5n,
      })
    ).rejects.toThrow("You can't rate your own wave.");
    expect(run).not.toHaveBeenCalled();
  });
});

describe("the gateway's answers", () => {
  it("must name the object asked for", async () => {
    gateway.getEntry.mockResolvedValueOnce({
      entryId: ENTRY,
      decisionId: DECISION,
    } as never);
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 1n })
    ).rejects.toThrow("answered for a different object");
    expect(run).not.toHaveBeenCalled();
  });

  it("must give the entry's own decision", async () => {
    gateway.getDecision.mockResolvedValueOnce({
      decisionId: `0x${"d2".repeat(32)}`,
      configVersion: 2,
      config: { creditScope: 1 },
    } as never);
    await expect(
      writeChainVote(config, WALLET, { dropId: DROP_UUID, amount: 1n })
    ).rejects.toThrow("decision isn't on the 6529 Network");
  });
});
