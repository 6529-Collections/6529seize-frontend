/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { toStoredFile } from "@/lib/stream/content";
import type { CuratedWorkContext } from "@/lib/stream/curatedCreate";
import { prepareCuratedPackage } from "@/lib/stream/curatedPackage";
import { encodeStreamMint, itemHashOf } from "@/lib/stream/item";
import { isPackageItem } from "@/lib/stream/packageTree";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/client", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;
const CC0 = `0x${"cc".repeat(32)}` as Hex;

async function run(seed: number): Promise<CuratedWorkContext> {
  return {
    artist: ARTIST,
    media: await toStoredFile(new Uint8Array([seed, 1, 2, 3]), "image/png"),
    record: await toStoredFile(new Uint8Array([seed, 4, 5]), "application/json"),
    collectionId: 2n,
    editionCap: null,
  };
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
    switch (functionName) {
      case "artistIdOf":
        return Promise.resolve(0n);
      case "cc0TextFileId":
        return Promise.resolve(CC0);
      case "preview":
        return Promise.resolve([{}, {}]);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
});

describe("prepareCuratedPackage", () => {
  it("gives every work the shared root and its own proof, and previews each item with its proof", async () => {
    const runs = await Promise.all([run(1), run(2), run(3)]);
    await prepareCuratedPackage(runs, ARTIST);
    const root = runs[0]!.packageRoot!;
    for (const work of runs) {
      expect(work.packageRoot).toBe(root);
      expect(work.itemHash).toBe(itemHashOf(work.item!));
      expect(work.artistId).toBe(BigInt(ARTIST));
      expect(isPackageItem([...work.proof!], root, work.itemHash!)).toBe(true);
    }
    expect(new Set(runs.map((work) => work.itemHash)).size).toBe(3);
    // Each preview carries the work's own item and proof under the shared root (an empty proof would not match).
    const previews = mockClient.readContract.mock.calls.filter(([call]) => call.functionName === "preview").map(([call]) => call.args[1]);
    expect(previews).toHaveLength(3);
    for (const work of runs) {
      expect(work.proof!.length).toBeGreaterThan(0);
      expect(previews).toContain(
        encodeStreamMint({ packageRoot: root, item: work.item!, proof: [...work.proof!], nonce: 0n, deadline: 0n, signature: "0x" })
      );
    }
  });

  it("fills no run when a preview fails, so Continue checks every item again", async () => {
    const runs = await Promise.all([run(8), run(9)]);
    const answer = mockClient.readContract.getMockImplementation()!;
    mockClient.readContract.mockImplementation((call: { functionName: string }) =>
      call.functionName === "preview" ? Promise.reject(new Error("InvalidItem")) : answer(call)
    );
    await expect(prepareCuratedPackage(runs, ARTIST)).rejects.toThrow("InvalidItem");
    expect(runs.every((work) => work.item === undefined && work.packageRoot === undefined && work.proof === undefined)).toBe(true);
    mockClient.readContract.mockImplementation(answer);
    await prepareCuratedPackage(runs, ARTIST);
    expect(mockClient.readContract.mock.calls.filter(([call]) => call.functionName === "preview")).toHaveLength(4);
    expect(runs.every((work) => work.proof !== undefined)).toBe(true);
  });

  it("builds nothing again once every work is prepared", async () => {
    const runs = await Promise.all([run(4), run(5)]);
    await prepareCuratedPackage(runs, ARTIST);
    const reads = mockClient.readContract.mock.calls.length;
    const before = runs.map((work) => work.proof);
    await prepareCuratedPackage(runs, ARTIST);
    expect(mockClient.readContract.mock.calls.length).toBe(reads);
    expect(runs.map((work) => work.proof)).toEqual(before);
  });

  it("refuses to build before the collection exists", async () => {
    const runs = [{ ...(await run(6)), collectionId: null }, await run(7)];
    await expect(prepareCuratedPackage(runs, ARTIST)).rejects.toMatchObject({ errorName: "failed" });
  });
});

