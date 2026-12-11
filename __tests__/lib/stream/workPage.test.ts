import { sha256, type Address, type Hex } from "viem";

import { readWorkPageFacts } from "@/lib/stream/workPage";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const mockReadStartItem = jest.fn();
jest.mock("@/lib/stream/reads", () => ({
  readStartItem: (...args: unknown[]) => mockReadStartItem(...args),
}));

const mockItemHashOf = jest.fn();
jest.mock("@/lib/stream/item", () => ({
  itemHashOf: (...args: unknown[]) => mockItemHashOf(...args),
}));

const mockReadSplit = jest.fn();
jest.mock("@/lib/stream/money", () => ({
  readSplit: (...args: unknown[]) => mockReadSplit(...args),
}));

const TOKEN = "0xdbc691bb75C5477d2cdCF2c441219D31b32A8dd9" as Address;
const RECEIVER = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as Address;
const ITEM_HASH = `0x${"aa".repeat(32)}` as Hex;
const OTHER_HASH = `0x${"bb".repeat(32)}` as Hex;
const START_TX = `0x${"cc".repeat(32)}` as Hex;
const GOOD_FILE = `0x${"01".repeat(32)}` as Hex;
const BAD_FILE = `0x${"02".repeat(32)}` as Hex;
const BYTES = "0x68656c6c6f" as Hex;

function chain({ outcome = 1 }: { readonly outcome?: number } = {}) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly unknown[] }) => {
    switch (functionName) {
      case "workOf":
        return Promise.resolve({
          itemHash: ITEM_HASH,
          artistId: 7,
          collectionId: 4,
          serial: 3,
          kind: 0,
          outcome,
          royaltyReceiver: RECEIVER,
          royaltyRate: 5_000,
          royaltyRateLocked: true,
        });
      case "factsOf":
        return Promise.resolve({
          opened: true,
          finalized: false,
          onChainComplete: true,
          recordFileId: GOOD_FILE,
          licenseId: "CC0-1.0",
          licenseTextFileId: GOOD_FILE,
          licenseLocked: true,
          media: [
            { fileId: GOOD_FILE, role: 0 },
            { fileId: BAD_FILE, role: 1 },
          ],
        });
      case "collectionOf":
        return Promise.resolve({ name: "Meridian" });
      case "fileInfo":
        if (args[0] === BAD_FILE) return Promise.reject(new Error("rpc down"));
        return Promise.resolve({ mimeType: "text/plain", length: 5n, sha256Hash: sha256(BYTES), chunkCount: 1n, encoding: 0 });
      case "isComplete":
        return Promise.resolve(true);
      case "read":
        return Promise.resolve(BYTES);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

const SPLIT = { wallet: RECEIVER, payees: [] };

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockReadStartItem.mockReset().mockResolvedValue({ item: { payees: [] } });
  mockItemHashOf.mockReset().mockReturnValue(ITEM_HASH);
  mockReadSplit.mockReset().mockResolvedValue(SPLIT);
});

describe("readWorkPageFacts", () => {
  it("keeps an unread row for a file whose details could not be read", async () => {
    chain();
    const facts = await readWorkPageFacts({ token: TOKEN, tokenId: 1n, firstStartTx: null, curated: true });
    expect(facts.files).toEqual([
      { fileId: GOOD_FILE, role: "primary", mimeType: "text/plain", length: 5n, sha256: sha256(BYTES), check: "verified" },
      { fileId: BAD_FILE, role: "preview", mimeType: null, length: null, sha256: null, check: "unread" },
    ]);
  });

  it("shows no split when the start item does not hash to the token's item hash", async () => {
    chain();
    mockItemHashOf.mockReturnValue(OTHER_HASH);
    const facts = await readWorkPageFacts({ token: TOKEN, tokenId: 1n, firstStartTx: START_TX, curated: true });
    expect(facts.checks.itemMatchesToken).toBe(false);
    expect(facts.split).toBeNull();
    expect(mockReadSplit).not.toHaveBeenCalled();
    expect(facts.sources.money.some((source) => source.kind === "transaction")).toBe(false);
  });

  it("shows the split and names the start transaction when the item matches", async () => {
    chain();
    const facts = await readWorkPageFacts({ token: TOKEN, tokenId: 1n, firstStartTx: START_TX, curated: true });
    expect(facts.checks.itemMatchesToken).toBe(true);
    expect(facts.split).toBe(SPLIT);
    expect(facts.sources.money).toContainEqual(expect.objectContaining({ kind: "transaction", transactionHash: START_TX }));
  });

  it("maps the first sale outcome, unknown values included", async () => {
    const outcomes: Record<number, string> = { 0: "none", 1: "sold", 2: "unsold", 3: "rescued", 9: "unknown" };
    for (const [outcome, name] of Object.entries(outcomes)) {
      chain({ outcome: Number(outcome) });
      const facts = await readWorkPageFacts({ token: TOKEN, tokenId: 1n, firstStartTx: null, curated: true });
      expect(facts.firstSale).toBe(name);
    }
  });
});
