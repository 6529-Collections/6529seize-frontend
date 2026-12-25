/**
 * @jest-environment node
 */
import { getAddress, type Hex } from "viem";

import { assertContentReleased } from "@/lib/stream/contentRelease";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({ getStreamClient: () => mockClient }));
jest.mock("@/lib/stream/instances", () => ({
  getStreamInstance: () => ({
    addresses: {
      packageRegistry: "0x1111111111111111111111111111111111111111",
      independentRegistry: "0x2222222222222222222222222222222222222222",
    },
  }),
}));
const PACKAGE_REGISTRY = "0x1111111111111111111111111111111111111111";
const INDEPENDENT_REGISTRY = "0x2222222222222222222222222222222222222222";

const TOKEN = getAddress("0x3333333333333333333333333333333333333333");
const CONTENT = `0x${"c0".repeat(32)}` as Hex;
const ITEM = `0x${"1e".repeat(32)}` as Hex;
const ARTIST = 42n;

function chain(releasedTo: bigint, barred = false) {
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) =>
    functionName === "releasedTo" ? Promise.resolve(releasedTo) : Promise.resolve(barred)
  );
}

const check = (overrides: Partial<Parameters<typeof assertContentReleased>[0]> = {}) =>
  assertContentReleased({ registry: "curated", token: TOKEN, contentHash: CONTENT, artistId: ARTIST, itemHash: ITEM, ...overrides });

beforeEach(() => mockClient.readContract.mockReset());

describe("assertContentReleased", () => {
  it("lets a burned work's image mint again once released to this artist, as another item", async () => {
    chain(ARTIST);
    await expect(check()).resolves.toBeUndefined();
    expect(mockClient.readContract).toHaveBeenCalledWith(
      expect.objectContaining({ address: PACKAGE_REGISTRY, functionName: "releasedTo", args: [TOKEN, CONTENT] })
    );
    expect(mockClient.readContract).toHaveBeenCalledWith(expect.objectContaining({ functionName: "isBarred", args: [ITEM] }));
  });

  it("keeps the image used while the network has not released it", async () => {
    chain(0n);
    await expect(check()).rejects.toMatchObject({ errorName: "contentMinted" });
  });

  it("refuses an artist other than the one the release names", async () => {
    chain(7n);
    await expect(check()).rejects.toMatchObject({ errorName: "contentReserved" });
  });

  it("never mints the burned item itself", async () => {
    chain(ARTIST, true);
    await expect(check()).rejects.toMatchObject({ errorName: "itemBarred" });
  });

  it("asks the Independent registry for an Independent contract, and skips isBarred when the item is not known yet", async () => {
    chain(ARTIST);
    await expect(check({ registry: "independent", itemHash: null })).resolves.toBeUndefined();
    expect(mockClient.readContract).toHaveBeenCalledTimes(1);
    expect(mockClient.readContract).toHaveBeenCalledWith(expect.objectContaining({ address: INDEPENDENT_REGISTRY, functionName: "releasedTo" }));
  });
});
