import { SIGNED_OPS } from "@/lib/chain-transactions/signedOps";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainNonceGoneError,
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import {
  findChainIdentity,
  readRatingAllowance,
  withinAllowance,
} from "@/lib/chain-identity/ratings";
import { writeChainRating } from "@/lib/chain-identity/ratingWriter";
import { usableSessionKey } from "@/lib/chain-identity/session";
import {
  followRefusedNotFinal,
  followWrite,
} from "@/lib/chain-waves/followWrite";
import { sessionSigner, walletSigner } from "@/lib/chain-identity/signers";
import {
  readIdentityBalance,
  readRaterSpent,
  readRating,
} from "@/lib/chain-identity/state";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getIdentityByHandle: jest.fn(),
    getOps: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/state", () => ({
  readRating: jest.fn(),
  readRaterSpent: jest.fn(),
  readIdentityBalance: jest.fn(),
}));
/** A RATING_SET draft as far as the writer reads it, with its signed fee. */
function mockRatingDraft(maxFee: string) {
  return {
    txId: `0x${"77".repeat(32)}`,
    typedData: {
      primaryType: "RatingSet",
      message: { header: { maxFee, maxWork: "124200" } },
    },
    unsigned: "0x4001",
    fee: { maxFee, maxWork: "124200", sizeBytes: 300 },
  };
}

jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(async () => mockRatingDraft("100")),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  followRefusedNotFinal: jest.fn(async () => true),
}));
jest.mock("@/lib/chain-identity/session", () => ({
  usableSessionKey: jest.fn(),
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  sessionSigner: jest.fn(() => ({ keyType: 2, sign: jest.fn() })),
  walletSigner: jest.fn(() => ({ keyType: 1, sign: jest.fn() })),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const RATER: Hex = `0x${"0a".repeat(32)}`;
const TARGET: Hex = `0x${"0b".repeat(32)}`;
const WALLET = "0x00000000000000000000000000000000000000aa" as const;
const config = {} as Config;
const key = {
  principalId: RATER,
  keyId: `0x${"0c".repeat(32)}`,
  grantId: `0x${"0d".repeat(32)}`,
  expiresAtMs: Number.MAX_SAFE_INTEGER,
};

/** The rater: TDH 1,000, of which it has given 900 in REP. */
beforeEach(() => {
  jest.clearAllMocks();
  gateway["getIdentityByWallet"]!.mockImplementation(async (wallet: string) =>
    wallet === WALLET
      ? { principalId: RATER, level: { level: 3, tdh: "1000" } }
      : null
  );
  gateway["getIdentityByHandle"]!.mockResolvedValue({
    principalId: TARGET,
    handle: "rated_one",
  });
  (readRaterSpent as jest.Mock).mockResolvedValue(900n);
  (readIdentityBalance as jest.Mock).mockResolvedValue(10_000n);
  gateway["getOps"]!.mockResolvedValue({
    ruleVersion: 6,
    currencyAsset: `0x${"0f".repeat(32)}`,
  });
  (readRating as jest.Mock).mockResolvedValue({
    value: 50n,
    updatedHeight: 77,
  });
});

const rate = (value = 120n, ruleVersion: number | null = 6) =>
  writeChainRating(config, WALLET, {
    ruleVersion,
    matter: "REP",
    target: { handle: "rated_one", wallets: [] },
    category: "Art",
    value,
  });

it("reads the cap, what was given and the current rating from the chain", async () => {
  const allowance = await readRatingAllowance(WALLET, {
    matter: "REP",
    target: { handle: "rated_one" },
    category: "Art",
  });
  expect(allowance).toEqual({
    rater: RATER,
    target: TARGET,
    cap: 1000n,
    spent: 900n,
    available: 100n,
    current: 50n,
    version: 77,
  });
  expect(readRaterSpent).toHaveBeenCalledWith(RATER, 1, undefined);
  expect(readRating).toHaveBeenCalledWith(
    RATER,
    1,
    TARGET,
    repCategoryId("Art"),
    undefined
  );
});

it("keeps a change within the TDH, and always lets a rater give less", () => {
  const allowance = {
    rater: RATER,
    target: TARGET,
    cap: 1000n,
    spent: 900n,
    available: 100n,
    current: 50n,
    version: 77,
  } as const;
  // 900 given, 50 of it here: this rating can go up to 150 either way.
  expect(withinAllowance(allowance, 150n)).toBe(true);
  expect(withinAllowance(allowance, -150n)).toBe(true);
  expect(withinAllowance(allowance, 151n)).toBe(false);
  // Over the cap already (the TDH fell): lowering is still allowed.
  const over = { ...allowance, cap: 500n, available: 0n };
  expect(withinAllowance(over, 20n)).toBe(true);
  expect(withinAllowance(over, 60n)).toBe(false);
  // The TDH unknown: the chain decides.
  expect(withinAllowance({ ...allowance, cap: null }, 10_000n)).toBe(true);
});

it("rates with this browser's key, no wallet prompt, at the current version", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(key);
  await rate();
  expect(sessionSigner).toHaveBeenCalledWith(key);
  expect(walletSigner).not.toHaveBeenCalled();
  expect(draftOperation).toHaveBeenCalledTimes(1);
  const [request, primaryType] = (draftOperation as jest.Mock).mock.calls[0];
  expect(primaryType).toBe("RatingSet");
  expect(request).toMatchObject({
    principal: RATER,
    keyType: 2,
    keyId: key.keyId,
    authRef: key.grantId,
    body: {
      matter: 1,
      target: TARGET,
      categoryName: "Art",
      value: "120",
      priorVersion: "77",
    },
  });
});

it("asks the wallet, saying the fee first, when it is above the key's cap", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(key);
  // 1 $fake6529: far above 20 times this rating's fee at the floor.
  (draftOperation as jest.Mock).mockImplementationOnce(async () =>
    mockRatingDraft((10n ** 18n).toString())
  );
  const walletSign = jest.fn(async () => "0x5167");
  (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign: walletSign });
  const onWalletFee = jest.fn();
  await writeChainRating(config, WALLET, {
    ruleVersion: 6,
    matter: "REP",
    target: { handle: "rated_one", wallets: [] },
    category: "Art",
    value: 120n,
    onWalletFee,
  });
  const drafts = (draftOperation as jest.Mock).mock.calls;
  expect(drafts).toHaveLength(2);
  expect(drafts[0][0]).toMatchObject({ keyType: 2, keyId: key.keyId });
  expect(drafts[1][0]).toMatchObject({ keyType: 1, signer: WALLET });
  expect(sessionSigner).not.toHaveBeenCalled();
  expect(walletSigner).toHaveBeenCalledWith(config, WALLET);
  // The wallet's own draft and its fee, said before the prompt.
  expect(onWalletFee).toHaveBeenCalledWith(100n);
  expect(onWalletFee.mock.invocationCallOrder[0]).toBeLessThan(
    walletSign.mock.invocationCallOrder[0]!
  );
  expect(submitAndAwait).toHaveBeenCalledWith(
    expect.objectContaining({
      fee: expect.objectContaining({ maxFee: "100" }),
    }),
    [{ role: 0, keyType: 1, sig: "0x5167" }],
    undefined,
    "included",
    // The submit's answer ends the write's turn (nonceTurn.ts).
    expect.any(Function)
  );
});

describe("the steps a rating reaches", () => {
  const stagesOf = async (): Promise<string[]> => {
    const stages: string[] = [];
    await writeChainRating(config, WALLET, {
      ruleVersion: 6,
      matter: "NIC",
      target: { handle: "rated_one", wallets: [] },
      category: null,
      value: 60n,
      onStage: (stage) => stages.push(stage),
    }).catch(() => stages.push("threw"));
    return stages;
  };
  const submitEnds = (accepted: boolean, error?: Error) =>
    (submitAndAwait as jest.Mock).mockImplementationOnce(
      async (
        _draft: unknown,
        _signatures: unknown,
        _signal: unknown,
        _until: unknown,
        onSubmitted: (accepted: boolean) => void
      ) => {
        onSubmitted(accepted);
        if (error) throw error;
        return { status: "in_block", final: false, height: 9 };
      }
    );

  beforeEach(() => {
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({
      keyType: 1,
      sign: async () => "0x5151",
    });
  });

  it("does not sign an obsolete version when another rating landed during the nonce turn", async () => {
    (readRating as jest.Mock)
      .mockResolvedValueOnce({ value: 0n, updatedHeight: 0 })
      .mockResolvedValueOnce({ value: 60n, updatedHeight: 81 });
    expect(await stagesOf()).toEqual(["threw"]);
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it("blocks another signature for a pending NIC, while REP remains independent", async () => {
    const draft = mockRatingDraft("100");
    Object.assign(draft.typedData.message.header, {
      expiresAt: Date.now() + 3600000,
    });
    (draftOperation as jest.Mock).mockResolvedValueOnce(draft);
    submitEnds(
      true,
      new ChainOperationError("timeout", "waiting", "NOT_IN_BLOCK")
    );
    expect(await stagesOf()).toContain("waiting");
    expect(await stagesOf()).toEqual(["threw"]);
    expect(submitAndAwait).toHaveBeenCalledTimes(1);
    await writeChainRating(config, WALLET, {
      ruleVersion: 6,
      matter: "REP",
      target: { handle: "rated_one" },
      category: "other",
      value: 60n,
    });
    expect(submitAndAwait).toHaveBeenCalledTimes(2);
    const watch = await import("@/lib/chain-waves/inBlockWatch");
    watch.trackSubmittedRating(
      draft.txId as Hex,
      Date.now() + 3600000,
      "rating:test",
      WALLET
    );
    watch.finishRatingWait(draft.txId as Hex, true);
  });

  it.each([false, true])(
    "separates profile NIC from default-lane REP (session: %s)",
    async (useSession) => {
      if (useSession) {
        (usableSessionKey as jest.Mock).mockResolvedValue(key);
        (sessionSigner as jest.Mock).mockReturnValue({
          keyType: 2,
          sign: async () => "0x5151",
        });
      }
      submitEnds(true);
      await stagesOf();
      await rate();
      const requests = (draftOperation as jest.Mock).mock.calls.map(
        ([request]) => request
      );
      const lanes = requests.map((request) => request.nonceLane ?? 0);
      expect(lanes).toEqual([7, 0]);
      for (const lane of lanes)
        expect(SIGNED_OPS.RATING_SET.lanes).toContain(lane);
      expect(requests.map((request) => request.keyType ?? 1)).toEqual(
        useSession ? [2, 2] : [1, 1]
      );
    }
  );

  it("says the wallet, the send, then the wait for a block", async () => {
    submitEnds(true);
    expect(await stagesOf()).toEqual(["wallet", "sending", "waiting"]);
  });

  it("never says the wallet when this browser's key signs", async () => {
    (usableSessionKey as jest.Mock).mockResolvedValue(key);
    (sessionSigner as jest.Mock).mockReturnValueOnce({
      keyType: 2,
      sign: async () => "0x5151",
    });
    submitEnds(true);
    expect(await stagesOf()).toEqual(["sending", "waiting"]);
  });

  it("never says sent when the gateway refused it", async () => {
    submitEnds(false, new Error("refused"));
    expect(await stagesOf()).toEqual(["wallet", "sending", "threw"]);
  });

  it("stops at the wallet when the wallet says no", async () => {
    (walletSigner as jest.Mock).mockReturnValue({
      keyType: 1,
      sign: async () => {
        throw new Error("rejected");
      },
    });
    expect(await stagesOf()).toEqual(["wallet", "threw"]);
    expect(submitAndAwait).not.toHaveBeenCalled();
  });
});

describe("done once a block holds the rating", () => {
  it("returns at inclusion and follows the rating until its block is final", async () => {
    const status = { status: "in_block", final: false, height: 9 };
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({
      keyType: 1,
      sign: async () => "0x5151",
    });
    (submitAndAwait as jest.Mock).mockResolvedValueOnce(status);
    await rate();
    expect(submitAndAwait).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      undefined,
      "included",
      expect.any(Function)
    );
    // 6529.io's REP refreshes once it is final: the pages wait on this.
    expect(followWrite).toHaveBeenCalledWith(
      expect.objectContaining({ txId: `0x${"77".repeat(32)}` }),
      status,
      { wallet: WALLET, write: null }
    );
  });

  it("throws a refusal, following one from a block not final yet", async () => {
    const refusal = new ChainOperationError(
      "failed",
      "The 6529 Network refused this change: OVER_RATING_BUDGET.",
      "OVER_RATING_BUDGET",
      {},
      { status: { status: "failed", final: false, height: 9 } }
    );
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({
      keyType: 1,
      sign: async () => "0x5151",
    });
    (submitAndAwait as jest.Mock).mockRejectedValueOnce(refusal);
    await expect(rate()).rejects.toBe(refusal);
    expect(followRefusedNotFinal).toHaveBeenCalledWith(refusal, {
      wallet: WALLET,
      write: null,
    });
    expect(followWrite).not.toHaveBeenCalled();
  });
});

it("reads, drafts and signs once more when another device took the nonce asked for", async () => {
  const sign = jest.fn(async () => "0x5151");
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
  const status = { status: "in_block", final: false, height: 9 };
  (submitAndAwait as jest.Mock)
    .mockRejectedValueOnce(
      new ChainNonceGoneError(mockRatingDraft("100") as unknown as ChainDraft)
    )
    .mockResolvedValueOnce(status);
  // Each attempt reads and verifies the version before signing. The other device changed it after the first signature.
  (readRating as jest.Mock)
    .mockResolvedValueOnce({ value: 50n, updatedHeight: 77 })
    .mockResolvedValueOnce({ value: 50n, updatedHeight: 77 })
    .mockResolvedValueOnce({ value: 60n, updatedHeight: 91 })
    .mockResolvedValueOnce({ value: 60n, updatedHeight: 91 });
  await rate();
  expect(readRating).toHaveBeenCalledTimes(4);
  expect(draftOperation).toHaveBeenCalledTimes(2);
  const bodies = (draftOperation as jest.Mock).mock.calls.map(
    ([request]) => (request as { body: { priorVersion: string } }).body
  );
  expect(bodies).toMatchObject([
    { priorVersion: "77" },
    { priorVersion: "91" },
  ]);
  expect(sign).toHaveBeenCalledTimes(2);
  expect(followWrite).toHaveBeenCalledTimes(1);
  expect(followWrite).toHaveBeenCalledWith(expect.anything(), status, {
    wallet: WALLET,
    write: null,
  });
});

it("asks the wallet when this browser has no key", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  await rate();
  expect(walletSigner).toHaveBeenCalledWith(config, WALLET);
  expect((draftOperation as jest.Mock).mock.calls[0][0]).toMatchObject({
    keyType: 1,
    signer: WALLET,
  });
});

it("refuses past the TDH cap before anything is signed", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  await expect(rate(151n)).rejects.toMatchObject({
    resultName: "OVER_RATING_BUDGET",
  });
  expect(submitAndAwait).not.toHaveBeenCalled();
});

it("refuses a rating of the rater's own identity", async () => {
  gateway["getIdentityByHandle"]!.mockResolvedValue({
    principalId: RATER,
    handle: "rated_one",
  });
  await expect(rate()).rejects.toMatchObject({ resultName: "SELF_RATING" });
  expect(submitAndAwait).not.toHaveBeenCalled();
});

it.each([
  ["T-riverboat", "riverboat"],
  ["riverboat", "t-riverboat"],
  ["riverboat", null],
] as const)(
  "requires the exact handle for %s even without linked wallets (received %s)",
  async (handle, other) => {
    const lookup = gateway["getIdentityByHandle"]!;
    lookup
      .mockResolvedValueOnce({ principalId: TARGET, handle: other })
      .mockResolvedValueOnce({
        principalId: RATER,
        handle: handle.toLowerCase(),
      });
    const target = { handle };
    await expect(findChainIdentity(target)).resolves.toBeNull();
    await expect(findChainIdentity(target)).resolves.toMatchObject({
      principalId: RATER,
    });
    expect(lookup).toHaveBeenCalledWith(
      handle.toLowerCase(),
      undefined,
      undefined
    );
  }
);

it("finds the target by its wallets when it has no handle on the chain", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  (readRating as jest.Mock).mockResolvedValue(null);
  gateway["getIdentityByHandle"]!.mockResolvedValue(null);
  gateway["getIdentityByWallet"]!.mockImplementation(async (wallet: string) =>
    wallet === WALLET
      ? { principalId: RATER, level: { level: 3, tdh: "1000" } }
      : { principalId: TARGET }
  );
  await writeChainRating(config, WALLET, {
    ruleVersion: 6,
    matter: "NIC",
    target: {
      handle: "gone",
      wallets: ["not-a-wallet", `0x${"11".repeat(20)}`],
    },
    category: null,
    value: -4n,
  });
  expect(readRating).toHaveBeenCalledWith(
    RATER,
    2,
    TARGET,
    `0x${"00".repeat(32)}`,
    undefined
  );
  expect((draftOperation as jest.Mock).mock.calls[0][0].body).toMatchObject({
    matter: 2,
    target: TARGET,
    value: "-4",
    priorVersion: "0",
  });
});

it("says so when the rater or the target has no identity", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  await expect(rate()).rejects.toMatchObject({
    resultName: "NO_RATER_IDENTITY",
  });
  gateway["getIdentityByWallet"]!.mockResolvedValue({ principalId: RATER });
  gateway["getIdentityByHandle"]!.mockResolvedValue(null);
  await expect(rate()).rejects.toMatchObject({
    resultName: "NO_TARGET_IDENTITY",
  });
  expect(submitAndAwait).not.toHaveBeenCalled();
});

it("doesn't rate the holder of a handle that left the profile's wallets", async () => {
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  const PROFILE_WALLET = `0x${"22".repeat(20)}`;
  gateway["getIdentityByHandle"]!.mockResolvedValue({
    principalId: `0x${"0e".repeat(32)}`,
    handle: "moved_on",
    wallets: [`0x${"33".repeat(20)}`],
  });
  gateway["getIdentityByWallet"]!.mockImplementation(async (wallet: string) =>
    wallet === WALLET
      ? { principalId: RATER, level: { level: 3, tdh: "1000" } }
      : wallet === PROFILE_WALLET
        ? { principalId: TARGET }
        : null
  );
  await writeChainRating(config, WALLET, {
    ruleVersion: 6,
    matter: "NIC",
    target: { handle: "moved_on", wallets: [PROFILE_WALLET] },
    category: null,
    value: 3n,
  });
  expect((draftOperation as jest.Mock).mock.calls[0][0].body).toMatchObject({
    target: TARGET,
  });
});

it("says the identity can't pay the fee before anything is signed", async () => {
  const sign = jest.fn();
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
  (readIdentityBalance as jest.Mock).mockResolvedValue(99n);
  await expect(rate()).rejects.toMatchObject({
    resultName: "IDENTITY_FEE_SHORT",
  });
  expect(sign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
});

it("signs and sends once the identity covers the fee", async () => {
  const sign = jest.fn(async () => "0x5151");
  (usableSessionKey as jest.Mock).mockResolvedValue(null);
  (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
  (readIdentityBalance as jest.Mock).mockResolvedValue(100n);
  await rate();
  expect(sign).toHaveBeenCalled();
  expect(submitAndAwait).toHaveBeenCalledWith(
    expect.objectContaining({
      fee: expect.objectContaining({ maxFee: "100" }),
    }),
    [{ role: 0, keyType: 1, sig: "0x5151" }],
    undefined,
    "included",
    expect.any(Function)
  );
});

describe("once identities hold no money", () => {
  const walletPays = {
    kind: "wallet",
    account: "0x00000000000000000000000000000000000000aa",
  };

  it("signs and sends when the identity is empty and the draft says the wallet pays", async () => {
    const sign = jest.fn(async () => "0x5151");
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
    (readIdentityBalance as jest.Mock).mockResolvedValue(0n);
    (draftOperation as jest.Mock).mockImplementation(async () => ({
      ...mockRatingDraft("100"),
      feePayer: walletPays,
    }));
    await rate(120n, 7);
    expect(sign).toHaveBeenCalled();
    expect(submitAndAwait).toHaveBeenCalled();
    expect(readIdentityBalance).not.toHaveBeenCalled();
  });

  it("refuses before signing when the draft says nothing can pay", async () => {
    const sign = jest.fn();
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
    (draftOperation as jest.Mock).mockImplementation(async () => ({
      ...mockRatingDraft("100"),
      feePayer: null,
    }));
    await expect(rate(120n, 7)).rejects.toMatchObject({
      resultName: "FEE_UNCOVERED",
      message: "Not enough $fake6529 to pay the fee.",
    });
    expect(sign).not.toHaveBeenCalled();
  });

  it("leaves the fee to the chain while the rule version is unknown", async () => {
    const sign = jest.fn(async () => "0x5151");
    (usableSessionKey as jest.Mock).mockResolvedValue(null);
    (walletSigner as jest.Mock).mockReturnValue({ keyType: 1, sign });
    (readIdentityBalance as jest.Mock).mockResolvedValue(0n);
    await rate(120n, null);
    expect(sign).toHaveBeenCalled();
    expect(readIdentityBalance).not.toHaveBeenCalled();
  });
});
