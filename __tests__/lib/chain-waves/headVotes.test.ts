import {
  chainGateway,
  ChainGatewayError,
  chainGatewayGetAtHead,
} from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { entryGateway } from "@/lib/chain-waves/entryGateway";
import {
  readDecisionVotes,
  readOpenDecisions,
  readPrincipal,
} from "@/lib/chain-waves/headVotes";
import { resolveWave } from "@/lib/chain-waves/ids";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByWallet: jest.fn() },
  chainGatewayGetAtHead: jest.fn(),
}));
jest.mock("@/lib/chain-waves/entryGateway", () => ({
  entryGateway: { getWaveDecisions: jest.fn() },
}));
jest.mock("@/lib/chain-waves/ids", () => ({
  ...jest.requireActual("@/lib/chain-waves/ids"),
  resolveWave: jest.fn(),
}));

const WALLET = "0x00000000000000000000000000000000000000aa";
const PRINCIPAL = `0x${"11".repeat(32)}` as const;
const WAVE = `0x${"33".repeat(32)}` as const;
const D1 = `0x${"21".repeat(32)}` as const;
const D2 = `0x${"22".repeat(32)}` as const;
const D3 = `0x${"23".repeat(32)}` as const;
const ENTRY_A = `0x${"a1".repeat(32)}`;
const ENTRY_B = `0x${"b1".repeat(32)}`;

const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const atHead = chainGatewayGetAtHead as jest.Mock;
const waveDecisions = entryGateway.getWaveDecisions as jest.Mock;
const wave = resolveWave as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
});

describe("readPrincipal", () => {
  it("reads the wallet's identity, or none", async () => {
    identityByWallet.mockResolvedValueOnce({ principalId: PRINCIPAL });
    await expect(readPrincipal(WALLET)).resolves.toBe(PRINCIPAL);
    identityByWallet.mockResolvedValueOnce(null);
    await expect(readPrincipal(WALLET)).resolves.toBeNull();
    expect(identityByWallet).toHaveBeenCalledWith(WALLET, undefined);
  });
});

describe("readOpenDecisions", () => {
  it("reads the wave's decisions that take votes now, every one of them", async () => {
    wave.mockResolvedValueOnce({ waveId: WAVE });
    waveDecisions.mockResolvedValueOnce([
      { decisionId: D1, waveId: WAVE, status: "published" },
      { decisionId: D2, waveId: WAVE, status: "ended" },
      { decisionId: D3, waveId: WAVE.toUpperCase(), status: "published" },
      // Another wave's decision, wrongly listed: left out.
      { decisionId: D2, waveId: `0x${"44".repeat(32)}`, status: "published" },
    ]);
    await expect(readOpenDecisions("wave-uuid")).resolves.toEqual([D1, D3]);
    expect(wave).toHaveBeenCalledWith("wave-uuid", undefined);
    expect(waveDecisions).toHaveBeenCalledWith(WAVE, undefined);
  });

  it("reads none for a wave that isn't on the 6529 Network", async () => {
    wave.mockRejectedValueOnce(
      new ChainOperationError(
        "rejected",
        "This wave isn't on the 6529 Network."
      )
    );
    await expect(readOpenDecisions("wave-uuid")).resolves.toEqual([]);
    expect(waveDecisions).not.toHaveBeenCalled();
  });

  it("reads none for a wave with more decisions than a page reads", async () => {
    wave.mockResolvedValueOnce({ waveId: WAVE });
    waveDecisions.mockRejectedValueOnce(
      new ChainOperationError("rejected", "more decisions than this page reads")
    );
    await expect(readOpenDecisions("wave-uuid")).resolves.toEqual([]);
  });

  it.each([
    [
      "an unreachable gateway",
      new ChainGatewayError(0, "network", "did not answer"),
    ],
    [
      "an answer for another object",
      new ChainOperationError("draft_mismatch", "another object"),
    ],
    ["a timeout", new ChainOperationError("timeout", "too slow")],
  ])(
    "passes on %s, so the caller keeps what it showed",
    async (_case, error) => {
      wave.mockRejectedValueOnce(error);
      await expect(readOpenDecisions("wave-uuid")).rejects.toBe(error);
    }
  );
});

describe("readDecisionVotes", () => {
  it("reads the votes at the head by entry, with the height the node read at", async () => {
    atHead.mockResolvedValueOnce({
      data: {
        votes: [
          { entryId: ENTRY_A.toUpperCase(), value: "-3", updatedHeight: 90 },
          { entryId: ENTRY_B, value: "12", updatedHeight: 120 },
          // Unreadable rows are left out.
          { entryId: ENTRY_B, value: "x", updatedHeight: 121 },
          { entryId: ENTRY_A, value: "4", updatedHeight: "91" },
        ],
      },
      height: 130,
    });
    const read = await readDecisionVotes(D1, PRINCIPAL);
    expect(atHead).toHaveBeenCalledWith(
      `/v1/decisions/${D1}/voters/${PRINCIPAL}`,
      undefined
    );
    expect(read.decisionId).toBe(D1);
    expect(read.height).toBe(130);
    expect(read.listed).toBe(true);
    expect([...read.votes]).toEqual([
      [ENTRY_A, { amount: -3, version: 90 }],
      [ENTRY_B, { amount: 12, version: 120 }],
    ]);
  });

  it("reads a voter with no votes as none, keeping the read's height", async () => {
    atHead.mockResolvedValueOnce({ data: null, height: 140 });
    const read = await readDecisionVotes(D1, PRINCIPAL);
    expect(read.votes.size).toBe(0);
    expect(read.height).toBe(140);
    expect(read.listed).toBe(true);
  });

  it("says an answer without a votes list doesn't list them", async () => {
    atHead.mockResolvedValueOnce({ data: { voter: PRINCIPAL }, height: 150 });
    const read = await readDecisionVotes(D1, PRINCIPAL);
    expect(read.votes.size).toBe(0);
    expect(read.listed).toBe(false);
  });
});
