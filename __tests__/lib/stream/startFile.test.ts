/**
 * @jest-environment node
 */
import { getAddress, toHex, type Hex } from "viem";

import { buildItem, itemHashOf, mediaListOf } from "@/lib/stream/item";
import { encodeStartFile, findStartableItems, START_FILE_MIME } from "@/lib/stream/startFile";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/client", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
const mockLogs = jest.fn();
jest.mock("@/lib/stream/reads", () => ({ scanLogs: () => mockLogs() }));

const ARTIST = getAddress("0x1e6078F7d688591823f77B0c1104D66aE1A442B5");
const TOKEN = getAddress("0x5555555555555555555555555555555555555555");
const draft = {
  artist: ARTIST,
  collectionId: 0n,
  contentHash: `0x${"a1".repeat(32)}` as Hex,
  primaryFileId: `0x${"a2".repeat(32)}` as Hex,
  recordFileId: `0x${"a3".repeat(32)}` as Hex,
  cc0TextFileId: `0x${"a4".repeat(32)}` as Hex,
};
const item = buildItem(draft);
const media = mediaListOf(draft);

/** Start files in log order; each read answers with its bytes. */
function chain(files: readonly Uint8Array[], simulate: (index: number) => boolean = () => true) {
  const ids = files.map((_bytes, index) => toHex(index + 1, { size: 32 }));
  mockLogs.mockResolvedValue(ids.map((fileId) => ({ args: { mimeType: START_FILE_MIME, length: 4_000n, fileId } })));
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    if (functionName === "read") return Promise.resolve(toHex(files[ids.indexOf(args[0] as Hex)]!));
    if (functionName === "itemOf") return Promise.resolve({ approved: true, used: false, royaltyRate: 5_000 });
    return Promise.reject(new Error(`unexpected read ${functionName}`));
  });
  let call = 0;
  mockClient.simulateContract.mockImplementation(() => (simulate(call++) ? Promise.resolve({}) : Promise.reject(new Error("reverted"))));
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.simulateContract.mockReset();
  mockLogs.mockReset();
});

describe("findStartableItems", () => {
  it("drops a start file whose media list does not match its item (another picture under the same item)", async () => {
    const otherPicture = [{ ...media[0]!, sha256Hash: `0x${"ee".repeat(32)}` as Hex }];
    chain([encodeStartFile(TOKEN, item, otherPicture)]);
    await expect(findStartableItems()).resolves.toEqual([]);
  });

  it("checks every file before dropping duplicates: a file stored first that would not start does not hide the real one", async () => {
    // The first file names the same item but cannot start (simulation fails); the second can.
    chain([encodeStartFile(TOKEN, item, media), encodeStartFile(TOKEN, item, media)], (index) => index === 1);
    const found = await findStartableItems();
    expect(found).toHaveLength(1);
    expect(found[0]!.itemHash).toBe(itemHashOf(item));
  });
});
