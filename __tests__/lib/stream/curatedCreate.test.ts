/**
 * @jest-environment node
 */
import { FILE_ROLE, isContractRevert as isRevert } from "@6529-collections/stream-sdk";
import { BaseError, ContractFunctionRevertedError, encodeErrorResult, type Hex } from "viem";

import { packageRegistryAbi } from "@/lib/stream/abis";
import { CreateRunError } from "@/lib/stream/createErrors";
import { toStoredFile } from "@/lib/stream/content";
import { fileIdOf } from "@/lib/stream/create";
import { completeCuratedRecord, curatedPreflight, nextMoveNonce, packageApproved } from "@/lib/stream/curatedCreate";
import { buildItem, itemHashOf } from "@/lib/stream/item";
import { StreamTxError } from "@/components/stream-sepolia/sendStreamTx";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const ROOT = `0x${"11".repeat(32)}` as Hex;
const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;

function revert(errorName: "PackageExists" | "MoveNonceUsed", args: readonly unknown[]): BaseError {
  const data = encodeErrorResult({ abi: packageRegistryAbi, errorName, args } as never);
  const cause = new ContractFunctionRevertedError({ abi: packageRegistryAbi, data, functionName: "registerPackage" });
  return new BaseError("simulation reverted", { cause });
}

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.simulateContract.mockReset();
});

describe("isRevert", () => {
  it("sees a named simulation revert", () => {
    const error = revert("PackageExists", [ROOT]);
    expect(isRevert(error)).toBe(true);
    expect(isRevert(error, "PackageExists")).toBe(true);
    expect(isRevert(error, "MoveNonceUsed")).toBe(false);
  });
  it("is false for a failed send or a plain error", () => {
    expect(isRevert(new StreamTxError("failed", `0x${"33".repeat(32)}`))).toBe(false);
    expect(isRevert(new Error("network"))).toBe(false);
  });
});

describe("nextMoveNonce", () => {
  it("returns the first unused nonce", async () => {
    mockClient.readContract.mockImplementation(({ args }: { args: [bigint, bigint] }) => Promise.resolve(args[1] < 3n));
    await expect(nextMoveNonce(7n)).resolves.toBe(3n);
  });
  it("reads past the first batch", async () => {
    mockClient.readContract.mockImplementation(({ args }: { args: [bigint, bigint] }) => Promise.resolve(args[1] < 40n));
    await expect(nextMoveNonce(7n)).resolves.toBe(40n);
  });
});

describe("nextMoveNonce with moves signed and not sent yet", () => {
  it("skips a nonce another work of the run already signed for", async () => {
    mockClient.readContract.mockImplementation(({ args }: { args: [bigint, bigint] }) => Promise.resolve(args[1] < 3n));
    await expect(nextMoveNonce(7n, new Set([3n, 4n]))).resolves.toBe(5n);
  });
});

describe("packageApproved", () => {
  function packageStatus(status: number) {
    mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
      if (functionName === "packageOf") return Promise.resolve([status, ROOT, ARTIST]);
      return Promise.reject(new Error(`unexpected read ${functionName}`));
    });
  }

  it("is false for a package nobody registered, and true for an approved one", async () => {
    packageStatus(0);
    await expect(packageApproved(ROOT)).resolves.toBe(false);
    packageStatus(1);
    await expect(packageApproved(ROOT)).resolves.toBe(true);
  });

  it("reports a revoked package instead of registering it again", async () => {
    packageStatus(2);
    await expect(packageApproved(ROOT)).rejects.toMatchObject({ errorName: "packageRevoked" });
    await expect(packageApproved(ROOT)).rejects.toBeInstanceOf(CreateRunError);
  });
});

describe("curatedPreflight: an image already minted", () => {
  const CC0 = `0x${"cc".repeat(32)}` as Hex;
  const ATTESTATION = [`0x${"aa".repeat(32)}`, "0x"] as const;

  async function files() {
    const media = await toStoredFile(new Uint8Array([1, 2, 3, 4]), "image/png");
    const record = await toStoredFile(new Uint8Array([5, 6, 7]), "application/json");
    return { media, record };
  }

  function chain(answers: { minted: bigint; mintedItem: Hex | Error; releasedTo?: bigint; barred?: boolean }) {
    mockClient.simulateContract.mockResolvedValue({});
    // Two collections; the shared test collection is ID 2, whether the instance pins it or the scan finds it.
    mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args?: readonly unknown[] }) => {
      switch (functionName) {
        case "attestationOf":
          return Promise.resolve(ATTESTATION);
        case "tokenOfContent":
          return Promise.resolve(answers.minted);
        case "itemHashOf":
          return answers.mintedItem instanceof Error ? Promise.reject(answers.mintedItem) : Promise.resolve(answers.mintedItem);
        case "collectionCount":
          return Promise.resolve(2n);
        case "collectionOf":
          return Promise.resolve({ name: args?.[0] === 2n ? "6529 Stream test works" : "Open gate" });
        case "artistIdOf":
          return Promise.resolve(0n);
        case "cc0TextFileId":
          return Promise.resolve(CC0);
        case "preview":
          return Promise.resolve([{}, {}]);
        case "releasedTo":
          return Promise.resolve(answers.releasedTo ?? 0n);
        case "isBarred":
          return Promise.resolve(answers.barred ?? false);
        default:
          return Promise.reject(new Error(`unexpected read ${functionName}`));
      }
    });
  }

  it("keeps a pending record retryable when the completion simulation loses its RPC", async () => {
    const { media, record } = await files();
    const item = buildItem({
      artist: ARTIST,
      artistId: BigInt(ARTIST),
      collectionId: 2n,
      contentHash: media.sha256,
      primaryFileId: fileIdOf(media),
      recordFileId: fileIdOf(record),
      cc0TextFileId: CC0,
      edition: undefined,
    });
    const context = {
      artist: ARTIST, media, record, collectionId: 2n, editionCap: null,
      item, mediaList: [], itemHash: itemHashOf(item), packageRoot: ROOT, tokenId: 9n,
    };
    const io = { account: ARTIST, send: jest.fn() };
    mockClient.readContract.mockResolvedValue({ opened: true, onChainComplete: false });
    await expect(completeCuratedRecord({ ...context, artUri: "ipfs://art" }, io)).resolves.toBe(false);
    expect(mockClient.simulateContract).not.toHaveBeenCalled();
    const saved = {
      ...context, fromStoredPackage: true,
      mediaList: [{ fileId: fileIdOf(media), sha256Hash: media.sha256, role: FILE_ROLE.PRIMARY }],
    };
    const facts = { opened: true, onChainComplete: false };
    mockClient.readContract.mockResolvedValueOnce(facts).mockResolvedValueOnce(facts).mockResolvedValueOnce(facts).mockResolvedValueOnce(false);
    mockClient.simulateContract.mockRejectedValueOnce(revert("PackageExists", [ROOT]));
    await expect(completeCuratedRecord(saved, io)).resolves.toBe(false);
    expect(io.send).not.toHaveBeenCalled();
    const outage = new Error("RPC unavailable");
    const refused = revert("PackageExists", [ROOT]);
    mockClient.simulateContract.mockRejectedValueOnce(outage).mockRejectedValueOnce(refused).mockResolvedValueOnce({});
    await expect(completeCuratedRecord(context, io)).rejects.toBe(outage);
    await expect(completeCuratedRecord(context, io)).rejects.toBe(refused);
    expect(io.send).not.toHaveBeenCalled();
    await expect(completeCuratedRecord(context, io)).resolves.toBe(true);
    expect(io.send).toHaveBeenCalledTimes(1);
  });

  it("passes a new image and returns the shared collection", async () => {
    const { media, record } = await files();
    chain({ minted: 0n, mintedItem: `0x${"00".repeat(32)}` });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).resolves.toEqual({ sharedCollectionId: 2n });
  });

  it("passes a resumed run: the token was minted from exactly this item", async () => {
    const { media, record } = await files();
    const item = buildItem({
      artist: ARTIST,
      artistId: BigInt(ARTIST),
      collectionId: 2n,
      contentHash: media.sha256,
      primaryFileId: fileIdOf(media),
      recordFileId: fileIdOf(record),
      cc0TextFileId: CC0,
      edition: undefined,
    });
    chain({ minted: 9n, mintedItem: itemHashOf(item) });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).resolves.toEqual({ sharedCollectionId: 2n });
  });

  it("stops before any paid step when the image is another item, or the token is burned", async () => {
    const { media, record } = await files();
    chain({ minted: 9n, mintedItem: `0x${"99".repeat(32)}` });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).rejects.toMatchObject({ errorName: "contentMinted" });
    chain({ minted: 9n, mintedItem: new Error("burned") });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).rejects.toMatchObject({ errorName: "contentMinted" });
  });

  it("a burned work's image passes once the network released it to this artist, unless this is the burned item", async () => {
    const { media, record } = await files();
    const burned = new Error("burned");
    chain({ minted: 9n, mintedItem: burned, releasedTo: BigInt(ARTIST) });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).resolves.toEqual({ sharedCollectionId: 2n });
    expect(mockClient.readContract).toHaveBeenCalledWith(expect.objectContaining({ functionName: "preview" }));
    chain({ minted: 9n, mintedItem: burned, releasedTo: 77n });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).rejects.toMatchObject({ errorName: "contentReserved" });
    chain({ minted: 9n, mintedItem: burned, releasedTo: BigInt(ARTIST), barred: true });
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).rejects.toMatchObject({ errorName: "itemBarred" });
  });

  it("stops when the gate refuses", async () => {
    const { media, record } = await files();
    chain({ minted: 0n, mintedItem: `0x${"00".repeat(32)}` });
    mockClient.simulateContract.mockRejectedValue(revert("PackageExists", [ROOT]));
    await expect(curatedPreflight({ media, record, editionCap: null, account: ARTIST })).rejects.toMatchObject({ errorName: "gateClosed" });
  });
});
