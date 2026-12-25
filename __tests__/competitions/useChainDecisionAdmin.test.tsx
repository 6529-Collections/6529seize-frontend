import { act, renderHook, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import { useChainDecisionAdmin } from "@/components/competitions/useChainDecisionAdmin";
import type { ApiCompetition } from "@/generated/models/ApiCompetition";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { PAUSE_LEAD_MS } from "@/lib/chain-waves/decisionPauses";
import {
  wavesGateway,
  type ChainDecision,
  type ChainPause,
} from "@/lib/chain-waves/gateway";

const DECISION: Hex = `0x${"d4".repeat(32)}`;
const WAVE: Hex = `0x${"22".repeat(32)}`;
const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const OTHER: Hex = `0x${"33".repeat(32)}`;
const MOCK_WALLET: Hex = "0x1111111111111111111111111111111111111111";
let mockWallet: Hex | null = MOCK_WALLET;

jest.mock("@/components/chain-waves/useChainViewer", () => ({
  useChainViewer: () => mockWallet,
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: {
    getDecision: jest.fn(),
    getDecisionPauses: jest.fn(),
    getWave: jest.fn(),
    getWaveRights: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByWallet: jest.fn() },
}));

const gateway = jest.mocked(wavesGateway);
const identityByWallet = jest.mocked(chainGateway.getIdentityByWallet);
const NOW = Date.now();

const competition = (administer = true) =>
  ({
    id: "5c0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f",
    wave_id: "wave",
    chain_id: DECISION,
    permissions: { administer },
  }) as unknown as ApiCompetition;

const decision = (overrides: Partial<ChainDecision> = {}): ChainDecision => ({
  decisionId: DECISION,
  legacyId: null,
  waveId: WAVE,
  configVersion: 3,
  status: "published",
  kind: "rank",
  config: { firstResult: "1" },
  counted: true,
  designation: 0,
  due: false,
  ...overrides,
});

const pause = (overrides: Partial<ChainPause> = {}): ChainPause => ({
  pauseId: 1,
  start: NOW - 600_000,
  end: 0,
  reason: 6,
  version: 1,
  status: "active",
  live: true,
  ...overrides,
});

const holds = (
  found: ChainDecision,
  pauses: readonly ChainPause[] = [],
  { manager = true, controller = PRINCIPAL } = {}
) => {
  gateway.getDecision.mockResolvedValue(found);
  gateway.getDecisionPauses.mockResolvedValue({
    livePauses: pauses.length,
    pauseSeq: pauses.length,
    pauses,
  });
  gateway.getWave.mockResolvedValue({
    waveId: WAVE,
    legacyId: "wave",
    version: 4,
    controller,
    status: "open",
    policyVersion: 1,
  });
  gateway.getWaveRights.mockResolvedValue({
    waveId: WAVE,
    principalId: PRINCIPAL,
    active: true,
    waveOpen: true,
    isManager: manager,
  });
};

/** Renders the hook and waits for the decision and, when read, the rights. */
const read = async (
  options: Parameters<typeof useChainDecisionAdmin>[1] = {},
  administer = true
) => {
  const hook = renderHook(() =>
    useChainDecisionAdmin(competition(administer), options)
  );
  await waitFor(() => expect(hook.result.current.decision).not.toBeNull());
  if (options.readRights !== false && administer && mockWallet !== null) {
    await waitFor(() => expect(gateway.getWaveRights).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(gateway.getWave).toHaveBeenCalledTimes(1));
  }
  // Lets the reads' answers reach the hook, so a "no" below is the hook's
  // answer and not a read still on its way.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  return hook;
};

beforeEach(() => {
  jest.clearAllMocks();
  mockWallet = MOCK_WALLET;
  identityByWallet.mockResolvedValue({
    principalId: PRINCIPAL,
    wallets: [MOCK_WALLET],
  } as never);
});

describe("Pause and Resume", () => {
  it("offers a wave manager Pause on a published decision that counts results", async () => {
    holds(decision());
    const { result } = await read();
    await waitFor(() => expect(result.current.canPause).toBe(true));
    expect(result.current.pauseWait).toBeNull();
    expect(result.current.resumable).toBeNull();
  });

  it("offers nothing to a wallet that doesn't manage the wave", async () => {
    holds(decision(), [pause()], { manager: false });
    const { result } = await read();
    expect(result.current.canPause).toBe(false);
    expect(result.current.resumable).toBeNull();
    expect(result.current.pauseWait).toBeNull();
    expect(result.current.pausedNow).toBe(true);
  });

  it.each([
    ["a draft", { status: "draft" as const }],
    ["a decision that counts no result", { counted: false }],
  ])("offers no Pause on %s", async (_name, overrides) => {
    holds(decision(overrides));
    const { result } = await read();
    expect(result.current.canPause).toBe(false);
    expect(result.current.pauseWait).toBeNull();
  });

  it("says a result is being counted instead of offering Pause or Resume", async () => {
    holds(decision({ due: true }));
    const paused = await read();
    await waitFor(() =>
      expect(paused.result.current.pauseWait).toEqual({ kind: "counting" })
    );
    expect(paused.result.current.canPause).toBe(false);
    paused.unmount();

    jest.clearAllMocks();
    holds(decision({ due: true }), [pause()]);
    const { result } = await read();
    await waitFor(() =>
      expect(result.current.pauseWait).toEqual({ kind: "counting" })
    );
    expect(result.current.resumable).toBeNull();
  });

  it("says when the next result is too near for a pause to start before it", async () => {
    const at = NOW + PAUSE_LEAD_MS + 30_000;
    holds(decision({ nextResultTime: at }));
    const { result } = await read();
    await waitFor(() =>
      expect(result.current.pauseWait).toEqual({ kind: "result", at })
    );
    expect(result.current.canPause).toBe(false);
  });

  it("offers Pause again when the next result is well after the pause starts", async () => {
    holds(decision({ nextResultTime: NOW + 900_000 }));
    const { result } = await read();
    await waitFor(() => expect(result.current.canPause).toBe(true));
  });

  it("offers a manager Resume on the pause holding results, and Cancel on one to come", async () => {
    const holding = pause();
    holds(decision(), [holding]);
    const now = await read();
    await waitFor(() => expect(now.result.current.resumable).toEqual(holding));
    expect(now.result.current.resumeCancels).toBe(false);
    expect(now.result.current.canPause).toBe(false);
    now.unmount();

    jest.clearAllMocks();
    const later = pause({ start: NOW + 600_000 });
    holds(decision(), [later]);
    const { result } = await read();
    await waitFor(() => expect(result.current.resumable).toEqual(later));
    expect(result.current.resumeCancels).toBe(true);
  });

  it("says when the next result is too near for a resume to reach a block before it", async () => {
    const at = NOW + 90_000;
    holds(decision({ nextResultTime: at }), [pause()]);
    const { result } = await read();
    await waitFor(() =>
      expect(result.current.pauseWait).toEqual({ kind: "result", at })
    );
    expect(result.current.resumable).toBeNull();
  });

  it.each([
    [
      "an ended decision, whose last result time has passed",
      "ended",
      NOW - 600_000,
    ],
    [
      "an archived decision, at a result time it never counts",
      "archived",
      NOW + 90_000,
    ],
  ] as const)(
    "offers Resume with no wait on %s",
    async (_name, status, nextResultTime) => {
      const holding = pause();
      holds(decision({ status, nextResultTime }), [holding]);
      const { result } = await read();
      await waitFor(() => expect(result.current.resumable).toEqual(holding));
      expect(result.current.pauseWait).toBeNull();
      expect(result.current.resumeCancels).toBe(false);
      expect(result.current.canPause).toBe(false);
    }
  );

  it("offers Cancel with no wait on an ended decision's pause still to start", async () => {
    const later = pause({ start: NOW + 600_000 });
    holds(decision({ status: "ended", nextResultTime: NOW - 600_000 }), [
      later,
    ]);
    const { result } = await read();
    await waitFor(() => expect(result.current.resumable).toEqual(later));
    expect(result.current.resumeCancels).toBe(true);
    expect(result.current.pauseWait).toBeNull();
  });

  it("says an archived decision is counting its last result instead of offering Resume", async () => {
    holds(decision({ status: "archived", due: true }), [pause()]);
    const { result } = await read();
    await waitFor(() =>
      expect(result.current.pauseWait).toEqual({ kind: "counting" })
    );
    expect(result.current.resumable).toBeNull();
  });

  it("offers no Pause on an ended decision, and says nothing of its last result time", async () => {
    holds(decision({ status: "ended", nextResultTime: NOW + 90_000 }));
    const { result } = await read();
    expect(result.current.canPause).toBe(false);
    expect(result.current.pauseWait).toBeNull();
  });

  it("holds Pause while a pause sent from the page can still land", async () => {
    holds(decision());
    const until = NOW + 120_000;
    const { result } = await read({ pauseSentUntil: until });
    await waitFor(() =>
      expect(result.current.pauseWait).toEqual({ kind: "sent", until })
    );
    expect(result.current.canPause).toBe(false);
  });

  it("offers Pause once a pause sent from the page has expired", async () => {
    holds(decision());
    const { result } = await read({ pauseSentUntil: NOW - 1 });
    await waitFor(() => expect(result.current.canPause).toBe(true));
  });
});

describe("Archive", () => {
  it.each([
    ["a manager, a draft", "draft", OTHER, 0, true],
    ["a manager, a published decision", "published", OTHER, 0, false],
    ["the controller, a published decision", "published", PRINCIPAL, 0, true],
    ["the controller, an ended decision", "ended", PRINCIPAL, 0, true],
    ["the controller, a designated decision", "published", PRINCIPAL, 1, false],
    ["the controller, an archived decision", "archived", PRINCIPAL, 0, false],
  ] as const)(
    "for %s: %s",
    async (_name, status, controller, designation, expected) => {
      holds(decision({ status, designation }), [], { controller });
      const { result } = await read();
      await waitFor(() => expect(result.current.canArchive).toBe(expected));
    }
  );

  it("isn't offered to a wallet that doesn't manage the wave", async () => {
    holds(decision({ status: "draft" }), [], { manager: false });
    const { result } = await read();
    expect(result.current.canArchive).toBe(false);
  });
});

describe("the wallet's rights", () => {
  it("are read again 30 s after a read that failed", async () => {
    jest.useFakeTimers();
    try {
      holds(decision());
      gateway.getWaveRights.mockRejectedValueOnce(new Error("unavailable"));
      const { result } = renderHook(() => useChainDecisionAdmin(competition()));
      await waitFor(() =>
        expect(gateway.getWaveRights).toHaveBeenCalledTimes(1)
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
      });
      expect(result.current.canPause).toBe(false);
      await act(async () => {
        await jest.advanceTimersByTimeAsync(30_000);
      });
      await waitFor(() =>
        expect(gateway.getWaveRights).toHaveBeenCalledTimes(2)
      );
      await waitFor(() => expect(result.current.canPause).toBe(true));
    } finally {
      jest.useRealTimers();
    }
  });

  it.each([
    ["a viewer 6529.io doesn't let administer it", { administer: false }],
    ["no wallet connected", { wallet: null }],
    ["a part of the page that only shows where it stands", { rights: false }],
  ])(
    "aren't read for %s",
    async (
      _name,
      setup: {
        readonly administer?: boolean;
        readonly wallet?: null;
        readonly rights?: boolean;
      }
    ) => {
      if (setup.wallet === null) {
        mockWallet = null;
      }
      holds(decision(), [pause()]);
      const { result } = await read(
        { readRights: setup.rights ?? true },
        setup.administer ?? true
      );
      expect(identityByWallet).not.toHaveBeenCalled();
      expect(gateway.getWaveRights).not.toHaveBeenCalled();
      expect(result.current.resumable).toBeNull();
      expect(result.current.canArchive).toBe(false);
      expect(result.current.pausedNow).toBe(true);
    }
  );
});
