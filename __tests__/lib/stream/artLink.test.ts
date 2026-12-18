import { LOCATOR_KIND } from "@6529-collections/stream-sdk";
import { BaseError, ContractFunctionRevertedError, sha256, type Hex } from "viem";

import { workDeliveryAbi } from "@/lib/stream/abis";
import { artLinkOffer, ipfsAddressesOf, linkArt, rememberArtAddress } from "@/lib/stream/artLink";
import { getStreamInstance } from "@/lib/stream/instances";
import { singleBlockIpfsUri } from "@/lib/stream/ipfs";
import type { StreamTxRequest } from "@/lib/stream/streamTx";

const mockClient = { readContract: jest.fn(), simulateContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const;
const TOKEN = "0xf38A299b6eF9854eCec557636a09266Bc05cE85F" as const;
const FILE_ID = `0x${"a2".repeat(32)}` as Hex;
const HASH = sha256(new Uint8Array([1, 2, 3]));
const URI = singleBlockIpfsUri(HASH);
const TREE_URI = URI.replace("bafkrei", "bafybei");

/** The chain as the link reads it. */
interface Chain {
  opened: boolean;
  onChainComplete: boolean;
  stored: boolean;
  bytes: bigint;
  locators: { kind: number; uri: string }[];
}

function serve(chain: Chain) {
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
    switch (functionName) {
      case "factsOf":
        return Promise.resolve({ opened: chain.opened, onChainComplete: chain.onChainComplete, media: [{ fileId: FILE_ID }] });
      case "fileInfo":
        return Promise.resolve({ sha256Hash: HASH, length: chain.bytes, chunkCount: 1n, encoding: 0, mimeType: "image/png", digestKind: 0 });
      case "isComplete":
        return Promise.resolve(chain.stored);
      case "locators":
        return Promise.resolve(chain.locators);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

const fresh = (): Chain => ({ opened: true, onChainComplete: false, stored: false, bytes: 3n, locators: [] });
const refusal = () =>
  new BaseError("reverted", { cause: new ContractFunctionRevertedError({ abi: workDeliveryAbi, data: "0x", functionName: "addLocator" }) });

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockClient.simulateContract.mockReset();
  mockClient.simulateContract.mockResolvedValue({});
  window.localStorage.clear();
});

describe("linkArt", () => {
  it("sends the art's address as an IPFS locator, from the wallet itself", async () => {
    serve(fresh());
    const send = jest.fn((_request: StreamTxRequest) => Promise.resolve({ logs: [] } as never));
    await expect(linkArt({ token: TOKEN, tokenId: 9n, fileId: FILE_ID, uri: URI }, { account: ARTIST, send })).resolves.toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      address: getStreamInstance().addresses.workDelivery,
      functionName: "addLocator",
      args: [TOKEN, 9n, FILE_ID, { kind: LOCATOR_KIND.IPFS, uri: URI }],
    });
  });

  it("sends nothing when the address is already linked", async () => {
    serve({ ...fresh(), locators: [{ kind: LOCATOR_KIND.IPFS, uri: URI }] });
    const send = jest.fn();
    await expect(linkArt({ token: TOKEN, tokenId: 9n, fileId: FILE_ID, uri: URI }, { account: ARTIST, send })).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });
});

describe("ipfsAddressesOf", () => {
  it("keeps the IPFS addresses the contracts take, and nothing else", async () => {
    serve({
      ...fresh(),
      locators: [
        { kind: LOCATOR_KIND.ARWEAVE, uri: "ar://abc" },
        { kind: LOCATOR_KIND.IPFS, uri: "https://tracker.example/pixel.png" },
        { kind: LOCATOR_KIND.IPFS, uri: TREE_URI },
      ],
    });
    await expect(ipfsAddressesOf({ token: TOKEN, tokenId: 9n, fileId: FILE_ID })).resolves.toEqual([TREE_URI]);
  });
});

describe("artLinkOffer", () => {
  it("offers a one-block file's address, which its hash gives", async () => {
    serve(fresh());
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toEqual({ fileId: FILE_ID, sha256: HASH, bytes: 3, uri: URI });
    // The contract decides who may link: the call is simulated from the viewer's wallet.
    expect(mockClient.simulateContract).toHaveBeenCalledWith(expect.objectContaining({ functionName: "addLocator", account: ARTIST }));
  });

  it("offers nothing to a wallet the contract would refuse", async () => {
    serve(fresh());
    mockClient.simulateContract.mockRejectedValue(refusal());
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toBeNull();
  });

  it("does not take a failed read for a refusal", async () => {
    serve(fresh());
    mockClient.simulateContract.mockRejectedValue(new Error("network"));
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).rejects.toThrow("network");
  });

  it("offers nothing for art that is on chain, already linked, or whose record is not open", async () => {
    for (const chain of [
      { ...fresh(), onChainComplete: true },
      { ...fresh(), stored: true },
      { ...fresh(), locators: [{ kind: LOCATOR_KIND.IPFS, uri: URI }] },
      { ...fresh(), opened: false },
    ]) {
      serve(chain);
      await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toBeNull();
    }
    expect(mockClient.simulateContract).not.toHaveBeenCalled();
  });

  it("leaves a larger file's address to the artist, unless this device kept it", async () => {
    serve({ ...fresh(), bytes: 300_000n });
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toMatchObject({ uri: null, bytes: 300_000 });
    rememberArtAddress(HASH, TREE_URI);
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toMatchObject({ uri: TREE_URI });
    // Something else kept under that name is not an address.
    window.localStorage.setItem(`stream-ipfs-art:${HASH}`, "https://evil.example/x");
    await expect(artLinkOffer(TOKEN, 9n, ARTIST)).resolves.toMatchObject({ uri: null });
  });
});
