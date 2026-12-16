import type { Hex } from "viem";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const POLL: Hex = `0x${"0b".repeat(32)}`;
const CID: Hex = `0x${"00".repeat(31)}10`;

describe("wavesGateway.countOpenWavePolls", () => {
  const WAVE: Hex = `0x${"22".repeat(32)}`;
  const pollNumber = (n: number): Hex =>
    `0x${n.toString(16).padStart(64, "0")}`;
  const page = (from: number, count: number, open: (n: number) => boolean) =>
    Array.from({ length: count }, (_, i) => ({
      pollId: pollNumber(from + i),
      status: open(from + i) ? "open" : "closed",
    }));

  beforeEach(() => get.mockReset());

  it("pages the wave's polls after the last id, and stops on a short page", async () => {
    get
      .mockResolvedValueOnce(page(1, 100, (n) => n % 2 === 1))
      .mockResolvedValueOnce(page(101, 3, () => true));
    await expect(wavesGateway.countOpenWavePolls(WAVE, 1_000)).resolves.toBe(
      53
    );
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenNthCalledWith(1, `/v1/waves/${WAVE}/polls`, {
      signal: undefined,
      query: { at: "head", limit: 100, after: undefined },
    });
    expect(get).toHaveBeenNthCalledWith(2, `/v1/waves/${WAVE}/polls`, {
      signal: undefined,
      query: { at: "head", limit: 100, after: pollNumber(100) },
    });
  });

  it("stops once it has counted the limit", async () => {
    get.mockResolvedValue(page(1, 100, () => true));
    await expect(wavesGateway.countOpenWavePolls(WAVE, 16)).resolves.toBe(100);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("returns no count when 50 full pages leave more polls possible", async () => {
    for (let i = 0; i < 50; i++) {
      get.mockResolvedValueOnce(page(100 * i + 1, 100, () => false));
    }
    await expect(wavesGateway.countOpenWavePolls(WAVE, 16)).resolves.toBeNull();
    expect(get).toHaveBeenCalledTimes(50);
  });

  it("stops on an empty page", async () => {
    get.mockResolvedValue([]);
    await expect(wavesGateway.countOpenWavePolls(WAVE, 16)).resolves.toBe(0);
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe("wavesGateway.getTdhDay", () => {
  beforeEach(() => get.mockReset());

  it("reads the TDH day in force at the head", async () => {
    get.mockResolvedValue({ day: 20_798, cutoff: { timestamp: 1 } });
    await expect(wavesGateway.getTdhDay()).resolves.toBe(20_798);
    expect(get).toHaveBeenCalledWith("/v1/tdh", {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
  });

  it("is null before the first TDH day", async () => {
    // The gateway's 404, which chainGatewayGet turns into null.
    get.mockResolvedValue(null);
    await expect(wavesGateway.getTdhDay()).resolves.toBeNull();
  });
});

describe("wavesGateway.findPollBallot", () => {
  beforeEach(() => get.mockReset());

  it("reads the cluster's ballot by its key, however many ballots the poll has", async () => {
    get.mockResolvedValue([
      { cid: CID, selection: 1, choices: [0], version: 4 },
    ]);
    await expect(wavesGateway.findPollBallot(POLL, CID)).resolves.toEqual({
      cid: CID,
      selection: 1,
      choices: [0],
      version: 4,
    });
    // PollBallot[(pollId, cid)]: family 0x060c, the poll id, then one below
    // the cid, so the next key is the cluster's own.
    expect(get).toHaveBeenCalledWith(`/v1/polls/${POLL}/ballots`, {
      signal: undefined,
      query: {
        at: "head",
        limit: 1,
        after: `0x060c${"0b".repeat(32)}${"00".repeat(31)}0f`,
      },
    });
  });

  it("is null when the next ballot is another cluster's", async () => {
    get.mockResolvedValue([
      { cid: `0x${"00".repeat(31)}11`, selection: 1, choices: [0], version: 1 },
    ]);
    await expect(wavesGateway.findPollBallot(POLL, CID)).resolves.toBeNull();
  });

  it("is null when the poll has no ballot from there on", async () => {
    get.mockResolvedValue([]);
    await expect(wavesGateway.findPollBallot(POLL, CID)).resolves.toBeNull();
  });
});
