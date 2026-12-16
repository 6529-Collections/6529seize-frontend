import { UnsupportedProviderMethodError, type Hex } from "viem";
import type { Config } from "wagmi";
import { formatDate } from "@/i18n/format";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  runOperation,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";
import { desktopWalletSignsNetwork } from "@/services/desktop/desktopBrowserWallet";
import {
  archiveChainDecision,
  PAUSE_LEAD_MS,
  pauseChainDecision,
  resumeChainDecision,
} from "@/lib/chain-waves/decisionAdminWriters";
import {
  decisionArchive,
  wavePauseRemove,
  wavePauseSet,
} from "@/lib/chain-waves/decisionOps";
import { wavesGateway, type ChainPause } from "@/lib/chain-waves/gateway";
import { VOTER, WALLET } from "./wavesDraftFixture";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getReadiness: jest.fn(async () => ({ ready: true })),
    getIdentityByWallet: jest.fn(),
    readTx: jest.fn(),
  },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getWave: jest.fn(),
    getWaveRights: jest.fn(),
    getDecision: jest.fn(),
    getDecisionPauses: jest.fn(),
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
jest.mock("@/services/desktop/desktopBrowserWallet", () => ({
  desktopWalletSignsNetwork: jest.fn(() => false),
}));

const config = {} as Config;
const NOW = 1_797_000_000_000;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const DECISION: Hex = `0x${"d4".repeat(32)}`;
const OTHER: Hex = `0x${"33".repeat(32)}`;
const TX: Hex = `0x${"c3".repeat(32)}`;
const SCOPE = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const CHANGED =
  "This decision changed on the 6529 Network since you opened it. Nothing was signed. Check it and try again.";

const gateway = wavesGateway as jest.Mocked<typeof wavesGateway>;
const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const run = runOperation as jest.Mock;

const decision = (overrides: Record<string, unknown> = {}) =>
  ({
    decisionId: DECISION,
    legacyId: null,
    waveId: WAVE,
    configVersion: 3,
    status: "published",
    kind: "rank",
    counted: true,
    designation: 0,
    due: false,
    config: { firstResult: String(NOW + 86_400_000) },
    ...overrides,
  }) as never;

const pause = (overrides: Partial<ChainPause> = {}): ChainPause => ({
  pauseId: 1,
  start: NOW - 60_000,
  end: 0,
  reason: 6,
  version: 1,
  status: "active",
  live: true,
  ...overrides,
});

const pausesAre = (pauses: readonly ChainPause[]) =>
  gateway.getDecisionPauses.mockResolvedValue({
    livePauses: pauses.length,
    pauseSeq: pauses.length,
    pauses,
  });

const inBlock = (primaryType: string, expiresAt: number) => ({
  draft: {
    txId: TX,
    typedData: {
      primaryType,
      message: { header: { expiresAt: String(expiresAt) } },
    },
  },
  status: { status: "in_block" as const, height: 75_100 },
});

const managerIs = (isManager: boolean) =>
  gateway.getWaveRights.mockResolvedValue({
    waveId: WAVE,
    principalId: VOTER,
    active: true,
    waveOpen: true,
    isManager,
  });

let clock: jest.SpyInstance<number, []>;

beforeEach(() => {
  jest.clearAllMocks();
  clock = jest.spyOn(Date, "now").mockReturnValue(NOW);
  identityByWallet.mockResolvedValue({ principalId: VOTER, wallets: [WALLET] });
  gateway.getWave.mockResolvedValue({
    waveId: WAVE,
    legacyId: SCOPE,
    version: 4,
    controller: VOTER,
    status: "open",
    policyVersion: 1,
  });
  managerIs(true);
  gateway.getDecision.mockResolvedValue(decision());
  pausesAre([]);
  run.mockReset();
});

afterEach(() => {
  clock.mockRestore();
});

const input = (overrides: Record<string, unknown> = {}) => ({
  decisionId: DECISION,
  scope: SCOPE,
  ...overrides,
});

describe("the decision admin operations", () => {
  const actor = { kind: "wallet", address: WALLET } as const;

  it("adds a pause from its start until resumed, reason 6, with the draft expiring at the start", () => {
    expect(
      wavePauseSet(VOTER, actor, {
        decisionId: `0x${"D4".repeat(32)}`,
        expectedConfigVersion: 3,
        start: NOW + PAUSE_LEAD_MS,
      })
    ).toEqual({
      primaryType: "WavePauseSet",
      request: {
        opType: "WAVE_PAUSE_SET",
        principal: VOTER,
        keyType: 1,
        signer: WALLET.toLowerCase(),
        expiresAt: NOW + PAUSE_LEAD_MS,
        body: {
          decisionId: DECISION.toLowerCase(),
          expectedConfigVersion: 3,
          pauseId: 0,
          expectedPauseVersion: 0,
          start: String(NOW + PAUSE_LEAD_MS),
          end: "0",
          reason: 6,
        },
      },
    });
  });

  it("removes a pause by its id and version", () => {
    expect(
      wavePauseRemove(VOTER, actor, {
        decisionId: DECISION,
        pauseId: 2,
        expectedPauseVersion: 5,
      }).request.body
    ).toEqual({ decisionId: DECISION, pauseId: 2, expectedPauseVersion: 5 });
  });

  it("drafts a removal to expire at the time it is given", () => {
    expect(
      wavePauseRemove(VOTER, actor, {
        decisionId: DECISION,
        pauseId: 2,
        expectedPauseVersion: 5,
        expiresAt: NOW + 540_000,
      }).request.expiresAt
    ).toBe(NOW + 540_000);
    expect(
      wavePauseRemove(VOTER, actor, {
        decisionId: DECISION,
        pauseId: 2,
        expectedPauseVersion: 5,
        expiresAt: null,
      }).request
    ).not.toHaveProperty("expiresAt");
  });

  it("archives with disposition 1", () => {
    const archive = decisionArchive(VOTER, actor, {
      decisionId: DECISION,
      expectedConfigVersion: 3,
    });
    expect(archive.primaryType).toBe("DecisionArchive");
    expect(archive.request.opType).toBe("DECISION_ARCHIVE");
    expect(archive.request.body).toEqual({
      decisionId: DECISION,
      expectedConfigVersion: 3,
      disposition: 1,
    });
  });
});

describe("pauseChainDecision", () => {
  it("signs WAVE_PAUSE_SET with the wallet against the decision's settings version", async () => {
    const start = NOW + PAUSE_LEAD_MS;
    run.mockResolvedValueOnce(inBlock("WavePauseSet", start));
    const onStage = jest.fn();

    await expect(
      pauseChainDecision(config, WALLET, input({ onStage }))
    ).resolves.toEqual({ decisionId: DECISION, txId: TX, start });

    const [request, primaryType] = run.mock.calls[0] ?? [];
    expect(primaryType).toBe("WavePauseSet");
    expect(request).toMatchObject({
      opType: "WAVE_PAUSE_SET",
      principal: VOTER,
      keyType: 1,
      signer: WALLET.toLowerCase(),
      expiresAt: start,
      body: {
        decisionId: DECISION,
        expectedConfigVersion: 3,
        start: String(start),
      },
    });
    expect(onStage).toHaveBeenCalledWith("preparing");
  });

  // A pause's draft expires exactly at its start, as 6529 Desktop's host
  // and browser page require: a millisecond either side is refused.
  it.each([
    ["after", 1],
    ["before", -1],
  ])(
    "refuses a draft that would expire just %s the pause starts, before the wallet signs",
    async (_side, offset) => {
      const start = NOW + PAUSE_LEAD_MS;
      run.mockImplementationOnce(
        async (
          _request: unknown,
          _type: unknown,
          signer: { sign: (draft: unknown) => Promise<unknown> }
        ) => {
          await signer.sign(inBlock("WavePauseSet", start + offset).draft);
        }
      );
      await expect(
        pauseChainDecision(config, WALLET, input())
      ).rejects.toThrow(
        "The 6529 Network gateway drafted this pause to expire at another time than when it starts. Nothing was signed. Try again."
      );
      const wallet = (walletSigner as jest.Mock).mock.results[0]?.value as {
        sign: jest.Mock;
      };
      expect(wallet.sign).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["an approve decision", { kind: "approve", counted: false }],
    ["a leaderboard", { counted: false }],
    ["a draft", { status: "draft" }],
    ["an ended decision", { status: "ended" }],
  ])("refuses %s before anything is signed", async (_name, overrides) => {
    gateway.getDecision.mockResolvedValue(decision(overrides));
    await expect(pauseChainDecision(config, WALLET, input())).rejects.toThrow(
      "Only a published rank decision with result times can be paused."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses while a result is being counted", async () => {
    gateway.getDecision.mockResolvedValue(decision({ due: true }));
    await expect(pauseChainDecision(config, WALLET, input())).rejects.toThrow(
      "This decision is counting its result. Try again in a few minutes."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses a second pause while one lasts until resumed", async () => {
    pausesAre([pause({ start: NOW + 30_000 })]);
    await expect(pauseChainDecision(config, WALLET, input())).rejects.toThrow(
      "This decision already has a pause that lasts until it's resumed."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("refuses once the decision holds 16 pauses not ended", async () => {
    pausesAre(
      Array.from({ length: 16 }, (_, index) =>
        pause({ pauseId: index + 1, end: NOW + 60_000 })
      )
    );
    await expect(pauseChainDecision(config, WALLET, input())).rejects.toThrow(
      "This decision has as many pauses as the 6529 Network allows."
    );
  });

  it("refuses a signer who doesn't manage the wave", async () => {
    managerIs(false);
    await expect(pauseChainDecision(config, WALLET, input())).rejects.toThrow(
      "Only a wave manager can pause, resume or archive a decision here."
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("reads a pause signed that no block held in time as pending", async () => {
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock("WavePauseSet", NOW + PAUSE_LEAD_MS).draft);
        throw new ChainOperationError("timeout", "Stopped waiting.");
      }
    );
    const failure: unknown = await pauseChainDecision(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ChainOperationError);
    expect(failure).toMatchObject({ reason: "timeout" });
    expect((failure as Error).message).toContain("isn't in a block yet");
  });
});

describe("resumeChainDecision", () => {
  it("removes the pause holding results, at its version", async () => {
    pausesAre([
      pause({ pauseId: 3, start: NOW + 60_000, version: 1 }),
      pause({ pauseId: 2, start: NOW - 10_000, version: 4 }),
      pause({ pauseId: 1, start: NOW - 90_000, end: NOW - 20_000 }),
    ]);
    run.mockResolvedValueOnce(inBlock("WavePauseRemove", NOW + 600_000));

    await expect(resumeChainDecision(config, WALLET, input())).resolves.toEqual(
      { decisionId: DECISION, txId: TX }
    );
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      opType: "WAVE_PAUSE_REMOVE",
      body: { decisionId: DECISION, pauseId: 2, expectedPauseVersion: 4 },
    });
  });

  it("cancels a pause that hasn't started when none holds results", async () => {
    pausesAre([pause({ pauseId: 5, start: NOW + 60_000, version: 1 })]);
    run.mockResolvedValueOnce(inBlock("WavePauseRemove", NOW + 600_000));
    await resumeChainDecision(config, WALLET, input());
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      body: { pauseId: 5, expectedPauseVersion: 1 },
    });
  });

  it("resumes an approve decision's imported pause", async () => {
    gateway.getDecision.mockResolvedValue(
      decision({ kind: "approve", counted: false })
    );
    pausesAre([pause()]);
    run.mockResolvedValueOnce(inBlock("WavePauseRemove", NOW + 600_000));
    await expect(resumeChainDecision(config, WALLET, input())).resolves.toEqual(
      { decisionId: DECISION, txId: TX }
    );
  });

  it.each([
    ["a different pause", { pauseId: 2, pauseVersion: 1 }],
    ["the same pause at another version", { pauseId: 1, pauseVersion: 2 }],
  ])(
    "refuses, before anything is signed, when the head holds %s than the dialog showed",
    async (_name, shown) => {
      pausesAre([pause()]);
      await expect(
        resumeChainDecision(config, WALLET, input({ shown }))
      ).rejects.toThrow(CHANGED);
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("removes the pause the dialog showed", async () => {
    pausesAre([pause()]);
    run.mockResolvedValueOnce(inBlock("WavePauseRemove", NOW + 600_000));
    await expect(
      resumeChainDecision(
        config,
        WALLET,
        input({ shown: { pauseId: 1, pauseVersion: 1 } })
      )
    ).resolves.toEqual({ decisionId: DECISION, txId: TX });
  });

  it("refuses when every pause has ended or was removed", async () => {
    pausesAre([
      pause({ end: NOW - 1 }),
      pause({ pauseId: 2, status: "removed", start: NOW + 60_000 }),
    ]);
    await expect(resumeChainDecision(config, WALLET, input())).rejects.toThrow(
      "This decision's results aren't paused."
    );
    expect(run).not.toHaveBeenCalled();
  });
});

describe("archiveChainDecision", () => {
  it("lets the wave's controller archive a published decision", async () => {
    run.mockResolvedValueOnce(inBlock("DecisionArchive", NOW + 600_000));
    await expect(
      archiveChainDecision(config, WALLET, input())
    ).resolves.toEqual({ decisionId: DECISION, txId: TX });
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      opType: "DECISION_ARCHIVE",
      body: { decisionId: DECISION, expectedConfigVersion: 3, disposition: 1 },
    });
  });

  it("refuses the controller, before anything is signed, when the dialog showed a draft that has since been published", async () => {
    await expect(
      archiveChainDecision(
        config,
        WALLET,
        input({ shown: { status: "draft", configVersion: 3 } })
      )
    ).rejects.toThrow(CHANGED);
    expect(run).not.toHaveBeenCalled();
  });

  it("archives the decision the dialog showed", async () => {
    run.mockResolvedValueOnce(inBlock("DecisionArchive", NOW + 600_000));
    await expect(
      archiveChainDecision(
        config,
        WALLET,
        input({ shown: { status: "published", configVersion: 3 } })
      )
    ).resolves.toEqual({ decisionId: DECISION, txId: TX });
  });

  it("archives even while a result is due", async () => {
    gateway.getDecision.mockResolvedValue(decision({ due: true }));
    run.mockResolvedValueOnce(inBlock("DecisionArchive", NOW + 600_000));
    await expect(
      archiveChainDecision(config, WALLET, input())
    ).resolves.toEqual({ decisionId: DECISION, txId: TX });
  });

  it("lets a manager who isn't the controller archive a draft", async () => {
    gateway.getWave.mockResolvedValue({
      waveId: WAVE,
      legacyId: SCOPE,
      version: 4,
      controller: OTHER,
      status: "open",
      policyVersion: 1,
    });
    gateway.getDecision.mockResolvedValue(decision({ status: "draft" }));
    run.mockResolvedValueOnce(inBlock("DecisionArchive", NOW + 600_000));
    await expect(
      archiveChainDecision(config, WALLET, input())
    ).resolves.toEqual({ decisionId: DECISION, txId: TX });
  });

  it.each(["published", "ended"])(
    "refuses a manager who isn't the controller a %s decision",
    async (status) => {
      gateway.getWave.mockResolvedValue({
        waveId: WAVE,
        legacyId: SCOPE,
        version: 4,
        controller: OTHER,
        status: "open",
        policyVersion: 1,
      });
      gateway.getDecision.mockResolvedValue(decision({ status }));
      await expect(
        archiveChainDecision(config, WALLET, input())
      ).rejects.toThrow(
        "Only the wave's controller can archive a decision that has been published."
      );
      expect(run).not.toHaveBeenCalled();
    }
  );

  it("refuses an archived or designated decision", async () => {
    gateway.getDecision.mockResolvedValue(decision({ status: "archived" }));
    await expect(archiveChainDecision(config, WALLET, input())).rejects.toThrow(
      "This decision is already archived."
    );
    gateway.getDecision.mockResolvedValue(decision({ designation: 1 }));
    await expect(archiveChainDecision(config, WALLET, input())).rejects.toThrow(
      "designated decision"
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("finds an imported decision by its 6529.io id", async () => {
    const legacy = "5c0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
    gateway.getDecision.mockImplementation(async (id: Hex) =>
      decision({ decisionId: id })
    );
    run.mockResolvedValueOnce(inBlock("DecisionArchive", NOW + 600_000));
    const receipt = await archiveChainDecision(
      config,
      WALLET,
      input({ decisionId: legacy })
    );
    expect(receipt.decisionId).toMatch(/^0x[0-9a-f]{64}$/);
    expect(gateway.getDecision).toHaveBeenCalledWith(
      receipt.decisionId,
      undefined
    );
  });
});

describe("the next result time", () => {
  const at = (ms: number) => formatDate("en-US", ms, { timeStyle: "short" });
  const signs =
    (primaryType: string, expiresAt: number) =>
    async (
      _request: unknown,
      _type: unknown,
      signer: { sign: (draft: unknown) => Promise<unknown> }
    ) => {
      const sent = inBlock(primaryType, expiresAt);
      await signer.sign(sent.draft);
      return sent;
    };
  const walletSign = () =>
    (
      (walletSigner as jest.Mock).mock.results[0]?.value as {
        sign: jest.Mock;
      }
    ).sign;

  it("rechecks the confirmed draft after drafting and before opening the wallet", async () => {
    gateway.getDecision.mockResolvedValueOnce(decision({ status: "draft" }));
    run.mockImplementationOnce(signs("DecisionArchive", NOW + 600_000));
    await expect(
      archiveChainDecision(
        config,
        WALLET,
        input({
          shown: { status: "draft", configVersion: 3 },
        })
      )
    ).rejects.toThrow(CHANGED);
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it.each([
    ["a draft is published without a version change", decision()],
    ["the version changes", decision({ status: "draft", configVersion: 4 })],
    ["the decision is unavailable", null],
  ] as const)(
    "withholds the signature when %s during approval",
    async (_, after) => {
      const draft = decision({ status: "draft" });
      gateway.getDecision
        .mockResolvedValueOnce(draft)
        .mockResolvedValueOnce(draft)
        .mockResolvedValueOnce(after);
      const onSigned = jest.fn();
      run.mockImplementationOnce(signs("DecisionArchive", NOW + 600_000));
      await expect(
        archiveChainDecision(
          config,
          WALLET,
          input({
            shown: { status: "draft", configVersion: 3 },
            inDesktop: true,
            onSigned,
          })
        )
      ).rejects.toThrow("Your archive was not sent.");
      expect(walletSign()).toHaveBeenCalledTimes(1);
      expect(onSigned).not.toHaveBeenCalled();
    }
  );

  it("releases an unchanged archive signature for submission", async () => {
    const onSigned = jest.fn();
    run.mockImplementationOnce(signs("DecisionArchive", NOW + 600_000));
    await archiveChainDecision(config, WALLET, input({ onSigned }));
    expect(onSigned).toHaveBeenCalledWith(TX, NOW + 600_000);
  });

  it("refuses a pause that would start less than a minute before the next result, before anything is signed", async () => {
    const resultAt = NOW + PAUSE_LEAD_MS + 59_999;
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: resultAt })
    );
    const failure: unknown = await pauseChainDecision(
      config,
      WALLET,
      input()
    ).catch((error: unknown) => error);
    expect(failure).toMatchObject({ reason: "rejected" });
    expect((failure as Error).message).toBe(
      `This decision counts its next result at ${at(resultAt)}, and a pause sent now starts too late to stop it. Nothing was signed. Pause results after that result is counted.`
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("pauses when the next result comes a minute or more after the pause starts", async () => {
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: NOW + PAUSE_LEAD_MS + 60_000 })
    );
    run.mockImplementationOnce(signs("WavePauseSet", NOW + PAUSE_LEAD_MS));
    await expect(
      pauseChainDecision(config, WALLET, input())
    ).resolves.toMatchObject({ txId: TX });
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it("drafts a resume to expire a minute before the next result", async () => {
    pausesAre([pause()]);
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: NOW + 600_000 })
    );
    run.mockImplementationOnce(signs("WavePauseRemove", NOW + 540_000));
    await resumeChainDecision(config, WALLET, input());
    expect(run.mock.calls[0]?.[0]).toMatchObject({
      opType: "WAVE_PAUSE_REMOVE",
      expiresAt: NOW + 540_000,
    });
    expect(walletSign()).toHaveBeenCalledTimes(1);
  });

  it("refuses a drafted resume that expires after that, before the wallet signs", async () => {
    pausesAre([pause()]);
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: NOW + 600_000 })
    );
    run.mockImplementationOnce(signs("WavePauseRemove", NOW + 540_001));
    await expect(resumeChainDecision(config, WALLET, input())).rejects.toThrow(
      "The 6529 Network gateway drafted this resume to expire after the decision's next result time. Nothing was signed. Try again."
    );
    expect(walletSign()).not.toHaveBeenCalled();
  });

  it("refuses a resume with less than a minute left before that, before anything is signed", async () => {
    pausesAre([pause()]);
    const resultAt = NOW + 119_999;
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: resultAt })
    );
    await expect(resumeChainDecision(config, WALLET, input())).rejects.toThrow(
      `This decision counts its next result at ${at(resultAt)}, too soon for a resume to reach a block before it. Nothing was signed. Resume results after that result is counted.`
    );
    expect(run).not.toHaveBeenCalled();
  });

  it("resumes with a minute left, and leaves a later result to the gateway's hour", async () => {
    pausesAre([pause()]);
    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: NOW + 120_000 })
    );
    run.mockImplementationOnce(signs("WavePauseRemove", NOW + 60_000));
    await resumeChainDecision(config, WALLET, input());
    expect(run.mock.calls[0]?.[0]).toMatchObject({ expiresAt: NOW + 60_000 });

    gateway.getDecision.mockResolvedValue(
      decision({ nextResultTime: NOW + 7_200_000 })
    );
    run.mockImplementationOnce(signs("WavePauseRemove", NOW + 3_600_000));
    await resumeChainDecision(config, WALLET, input());
    expect(run.mock.calls[1]?.[0]).not.toHaveProperty("expiresAt");
  });

  it.each([
    ["an ended decision's last result time, now past", "ended", NOW - 600_000],
    [
      "a time an archived decision keeps but never counts",
      "archived",
      NOW + 90_000,
    ],
  ] as const)(
    "resumes with no cap or wait for %s",
    async (_name, status, nextResultTime) => {
      pausesAre([pause()]);
      gateway.getDecision.mockResolvedValue(
        decision({ status, nextResultTime })
      );
      run.mockImplementationOnce(signs("WavePauseRemove", NOW + 3_600_000));
      await expect(
        resumeChainDecision(config, WALLET, input())
      ).resolves.toMatchObject({ txId: TX });
      expect(run.mock.calls[0]?.[0]).not.toHaveProperty("expiresAt");
      expect(walletSign()).toHaveBeenCalledTimes(1);
    }
  );

  it("tells the page once the wallet has signed, with the write's expiry", async () => {
    const onSigned = jest.fn();
    run.mockImplementationOnce(signs("WavePauseSet", NOW + PAUSE_LEAD_MS));
    await pauseChainDecision(config, WALLET, input({ onSigned }));
    expect(onSigned).toHaveBeenCalledWith(TX, NOW + PAUSE_LEAD_MS);
  });
});

describe("in 6529 Desktop", () => {
  const DESKTOP_REFUSED =
    "This version of 6529 Desktop can't sign this request. Nothing was signed. Update 6529 Desktop, or open this decision on 6529.io in your web browser.";
  // What 6529 Desktop's forwarding throws (EIP-1193 4200) when it refuses
  // a request before its browser page is asked: here, because this 6529
  // Desktop doesn't sign this website's 6529 Network changes.
  const refusedInDesktop = () =>
    new UnsupportedProviderMethodError(
      new Error("The browser page will not sign this request.")
    );
  // Each write, the draft its wallet is asked to sign (its type and
  // expiry), and the pauses it reads: a resume needs one to remove.
  const writes = [
    [
      "a pause",
      "WavePauseSet",
      NOW + PAUSE_LEAD_MS,
      [],
      (extra: Record<string, unknown>) =>
        pauseChainDecision(config, WALLET, input(extra)),
    ],
    [
      "a resume",
      "WavePauseRemove",
      NOW + 60_000,
      [pause()],
      (extra: Record<string, unknown>) =>
        resumeChainDecision(config, WALLET, input(extra)),
    ],
    [
      "an archive",
      "DecisionArchive",
      NOW + 60_000,
      [],
      (extra: Record<string, unknown>) =>
        archiveChainDecision(config, WALLET, input(extra)),
    ],
  ] as const;
  /** The wallet refuses as `error`, once the draft reaches it. */
  const walletRefuses = (
    primaryType: string,
    expiresAt: number,
    error: Error
  ) => {
    (walletSigner as jest.Mock).mockReturnValueOnce({
      keyType: 1,
      sign: jest.fn().mockRejectedValue(error),
    });
    run.mockImplementationOnce(
      async (
        _request: unknown,
        _type: unknown,
        signer: { sign: (draft: unknown) => Promise<unknown> }
      ) => {
        await signer.sign(inBlock(primaryType, expiresAt).draft);
      }
    );
  };

  beforeEach(() => {
    jest.mocked(desktopWalletSignsNetwork).mockReturnValue(false);
  });

  it.each(writes)(
    "says when this 6529 Desktop doesn't sign %s, and that nothing was signed",
    async (_name, primaryType, expiresAt, pauses, write) => {
      pausesAre(pauses);
      walletRefuses(primaryType, expiresAt, refusedInDesktop());
      const failure: unknown = await write({ inDesktop: true }).catch(
        (error: unknown) => error
      );
      expect(failure).toBeInstanceOf(ChainOperationError);
      expect(failure).toMatchObject({ reason: "rejected" });
      expect((failure as Error).message).toBe(DESKTOP_REFUSED);
    }
  );

  it.each(writes)(
    "keeps a web wallet's own error for %s",
    async (_name, primaryType, expiresAt, pauses, write) => {
      pausesAre(pauses);
      const error = refusedInDesktop();
      walletRefuses(primaryType, expiresAt, error);
      await expect(write({})).rejects.toBe(error);
    }
  );

  it("keeps the refusal of a 6529 Desktop that signs this website's 6529 Network changes", async () => {
    jest.mocked(desktopWalletSignsNetwork).mockReturnValue(true);
    const error = refusedInDesktop();
    walletRefuses("WavePauseSet", NOW + PAUSE_LEAD_MS, error);
    await expect(
      pauseChainDecision(config, WALLET, input({ inDesktop: true }))
    ).rejects.toBe(error);
  });

  it("keeps any other wallet error in 6529 Desktop", async () => {
    const error = new Error("The browser wallet failed.");
    walletRefuses("WavePauseSet", NOW + PAUSE_LEAD_MS, error);
    await expect(
      pauseChainDecision(config, WALLET, input({ inDesktop: true }))
    ).rejects.toBe(error);
  });
});
