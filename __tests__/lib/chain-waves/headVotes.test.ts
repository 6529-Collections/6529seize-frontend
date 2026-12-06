import { chainGateway } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { readHeadVotes } from "@/lib/chain-waves/headVotes";
import { legacyObjectId, LegacyObjectKind } from "@/lib/chain-waves/ids";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityByWallet: jest.fn() },
}));
jest.mock("@/lib/chain-waves/gateway", () => ({
  wavesGateway: { getEntry: jest.fn(), getVoterVotes: jest.fn() },
}));

const WALLET = "0x00000000000000000000000000000000000000aa";
const PRINCIPAL = `0x${"11".repeat(32)}`;
const DECISION = `0x${"22".repeat(32)}`;
const DROP_A = "6f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DROP_B = "7f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DROP_C = "8f1c2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const entryOf = (dropId: string) =>
  legacyObjectId(dropId, LegacyObjectKind.ENTRY);

const identityByWallet = chainGateway.getIdentityByWallet as jest.Mock;
const getEntry = wavesGateway.getEntry as jest.Mock;
const getVoterVotes = wavesGateway.getVoterVotes as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  identityByWallet.mockResolvedValue({ principalId: PRINCIPAL, wallets: [] });
  getEntry.mockImplementation(async (entryId: string) => ({
    entryId,
    decisionId: DECISION,
    status: "active",
  }));
  getVoterVotes.mockResolvedValue({
    decisionId: DECISION,
    voter: PRINCIPAL,
    votes: [
      {
        entryId: entryOf(DROP_A).toUpperCase(),
        value: "-3",
        updatedHeight: 90,
      },
      { entryId: entryOf(DROP_B), value: "12", updatedHeight: 120 },
    ],
  });
});

describe("readHeadVotes", () => {
  it("reads the wallet's identity's votes at the head on a wave's drops, by drop", async () => {
    const votes = await readHeadVotes(WALLET, [DROP_A, DROP_B, DROP_C]);

    expect(identityByWallet).toHaveBeenCalledWith(WALLET, undefined);
    // One entry lookup finds the wave's decision.
    expect(getEntry).toHaveBeenCalledTimes(1);
    expect(getEntry).toHaveBeenCalledWith(entryOf(DROP_A), undefined);
    expect(getVoterVotes).toHaveBeenCalledWith(DECISION, PRINCIPAL, undefined);
    expect([...votes]).toEqual([
      [DROP_A, { amount: -3, version: 90 }],
      [DROP_B, { amount: 12, version: 120 }],
    ]);
  });

  it("reads nothing for a wallet with no identity or a drop that isn't an entry", async () => {
    identityByWallet.mockResolvedValueOnce(null);
    expect((await readHeadVotes(WALLET, [DROP_A])).size).toBe(0);

    getEntry.mockResolvedValueOnce(null);
    expect((await readHeadVotes(WALLET, [DROP_A])).size).toBe(0);
    expect((await readHeadVotes(WALLET, [])).size).toBe(0);
    expect(getVoterVotes).not.toHaveBeenCalled();
  });

  it("leaves a failed gateway read to the caller", async () => {
    getVoterVotes.mockRejectedValueOnce(new Error("unreachable"));
    await expect(readHeadVotes(WALLET, [DROP_A])).rejects.toThrow(
      "unreachable"
    );
  });
});
