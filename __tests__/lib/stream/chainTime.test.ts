import { chainDeadline } from "@/lib/stream/chainTime";

const mockClient = { getBlock: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const NOW_S = 1_795_900_000;

beforeEach(() => {
  jest.spyOn(Date, "now").mockReturnValue(NOW_S * 1000);
});
afterEach(() => jest.restoreAllMocks());

describe("chainDeadline", () => {
  it("adds the lifetime to the chain's time", async () => {
    mockClient.getBlock.mockResolvedValue({ timestamp: BigInt(NOW_S + 30) });
    await expect(chainDeadline(3_600)).resolves.toBe(BigInt(NOW_S + 30 + 3_600));
  });

  it("refuses a chain time more than a day from this computer's clock", async () => {
    mockClient.getBlock.mockResolvedValue({ timestamp: BigInt(NOW_S + 3 * 86_400) });
    await expect(chainDeadline(3_600)).rejects.toMatchObject({ errorName: "clockMismatch" });
    mockClient.getBlock.mockResolvedValue({ timestamp: BigInt(NOW_S - 2 * 86_400) });
    await expect(chainDeadline(3_600)).rejects.toMatchObject({ errorName: "clockMismatch" });
  });
});
