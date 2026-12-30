/**
 * @jest-environment node
 */
import * as sdk from "@6529-collections/stream-sdk";
import { sha256, type Hex } from "viem";

import { isTestWork } from "@/lib/stream/showcase";
import { singleBlockIpfsUri } from "@/lib/stream/ipfs";
import { artKeptOffChain, IpfsArtUnreadableError, ipfsSourceOf, MAX_SHOWN_IPFS_ART_BYTES, offChainArtOf, readIpfsWorkArt } from "@/lib/stream/ipfsArtRead";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
// The SDK's own tests cover how `fetchFile` proves a manifest and checks a gateway's bytes against it.
jest.mock("@6529-collections/stream-sdk", () => ({ ...jest.requireActual("@6529-collections/stream-sdk"), fetchFile: jest.fn() }));

const mockFetchFile = jest.mocked(sdk.fetchFile);
const { FileVerificationError, LOCATOR_KIND } = sdk;

const TOKEN = "0xf38A299b6eF9854eCec557636a09266Bc05cE85F" as const;
const FILE_ID = `0x${"a2".repeat(32)}` as Hex;
const ART = new Uint8Array([1, 2, 3, 4]);
const HASH = sha256(ART);
const URI = singleBlockIpfsUri(HASH);
const TREE_URI = URI.replace("bafkrei", "bafybei");

/** The chain as the art read sees it. */
interface Chain {
  bytes: bigint;
  pieces: bigint;
  missing: bigint[];
  locators: { kind: number; uri: string }[];
  /** The token this content is, on the work's own contract. */
  tokenOfContent: bigint;
}

function serve(chain: Chain) {
  mockClient.readContract.mockImplementation(({ functionName }: { functionName: string }) => {
    switch (functionName) {
      case "factsOf":
        return Promise.resolve({ opened: true, onChainComplete: false, media: [{ fileId: FILE_ID }] });
      case "fileInfo":
        return Promise.resolve({ sha256Hash: HASH, length: chain.bytes, chunkCount: chain.pieces, encoding: 0, mimeType: "image/png", digestKind: 0 });
      case "missingChunks":
        return Promise.resolve(chain.missing);
      case "locators":
        return Promise.resolve(chain.locators);
      case "tokenOfContent":
        return Promise.resolve(chain.tokenOfContent);
      default:
        return Promise.reject(new Error(`unexpected read ${functionName}`));
    }
  });
}

const oneBlock = (): Chain => ({ bytes: 4n, pieces: 1n, missing: [0n], locators: [], tokenOfContent: 9n });
const large = (): Chain => ({ bytes: 300_000n, pieces: 13n, missing: Array.from({ length: 13 }, (_unused, i) => BigInt(i)), locators: [], tokenOfContent: 9n });
const linked = (chain: Chain, uri: string): Chain => ({ ...chain, locators: [{ kind: LOCATOR_KIND.IPFS, uri }] });
const verified = () => ({ bytes: ART, mimeType: "image/png", sha256: HASH, source: "ipfs" }) as never;

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockFetchFile.mockReset();
});

describe("ipfsSourceOf", () => {
  it("is null for a file that is all on chain", async () => {
    serve({ ...oneBlock(), missing: [] });
    await expect(ipfsSourceOf(FILE_ID, { token: TOKEN, tokenId: 9n })).resolves.toBeNull();
  });

  it("gives a one-block file the address its hash names, before its artist links it", async () => {
    serve(oneBlock());
    await expect(ipfsSourceOf(FILE_ID, null)).resolves.toMatchObject({ uris: [URI], linked: false, nothingOnChain: true });
  });

  it("knows a larger file only by the address its artist linked", async () => {
    serve(large());
    await expect(ipfsSourceOf(FILE_ID, { token: TOKEN, tokenId: 9n })).resolves.toMatchObject({ uris: [], linked: false });
    serve(linked(large(), TREE_URI));
    await expect(ipfsSourceOf(FILE_ID, { token: TOKEN, tokenId: 9n })).resolves.toMatchObject({ uris: [TREE_URI], linked: true });
  });

  it("tells a file stored in part from one that was only registered", async () => {
    serve({ ...large(), missing: [12n] });
    await expect(ipfsSourceOf(FILE_ID, null)).resolves.toMatchObject({ nothingOnChain: false });
  });
});

describe("readIpfsWorkArt", () => {
  it("shows art the SDK read from 6529's gateways and checked against the file's manifest", async () => {
    serve(linked(oneBlock(), URI));
    mockFetchFile.mockResolvedValue(verified());
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).resolves.toBe(`data:image/png;base64,${Buffer.from(ART).toString("base64")}`);
    const [, , fileId, options] = mockFetchFile.mock.calls[0]!;
    expect(fileId).toBe(FILE_ID);
    // Only IPFS, only through 6529's own gateways, and only the addresses the chain or the hash gives.
    expect(options).toMatchObject({
      sources: ["ipfs"],
      gateways: { ipfs: ["https://ipfs.test.6529.io", "https://media.6529.io"] },
      locators: [{ kind: LOCATOR_KIND.IPFS, uri: URI }],
      maxBytes: MAX_SHOWN_IPFS_ART_BYTES,
      // A server gives a gateway a few seconds: a page's answer waits on it.
      timeoutMs: 8_000,
    });
  });

  it("does not show content that is another token's", async () => {
    serve({ ...linked(oneBlock(), URI), tokenOfContent: 10n });
    mockFetchFile.mockResolvedValue(verified());
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).resolves.toBeNull();
  });

  it("does not show a file that is not an image", async () => {
    serve(linked(oneBlock(), URI));
    mockFetchFile.mockResolvedValue({ bytes: ART, mimeType: "text/html", sha256: HASH } as never);
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).resolves.toBeNull();
  });

  it("fetches nothing for art above the size asked for, or with no address", async () => {
    serve(linked(large(), TREE_URI));
    await expect(readIpfsWorkArt(TOKEN, 9n, 262_144)).resolves.toBeNull();
    serve(large());
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).resolves.toBeNull();
    expect(mockFetchFile).not.toHaveBeenCalled();
  });

  it("treats linked art that cannot be read as a failed read, not as no art", async () => {
    mockFetchFile.mockRejectedValue(new FileVerificationError("no source passed", ["ipfs: HTTP 504"]));
    serve(linked(oneBlock(), URI));
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).rejects.toBeInstanceOf(IpfsArtUnreadableError);
    // Art nobody linked may simply not be on IPFS.
    serve(oneBlock());
    await expect(readIpfsWorkArt(TOKEN, 9n, MAX_SHOWN_IPFS_ART_BYTES)).resolves.toBeNull();
  });
});

describe("offChainArtOf", () => {
  it("is null for art that is all on chain", async () => {
    serve({ ...oneBlock(), missing: [] });
    await expect(offChainArtOf(TOKEN, 9n)).resolves.toBeNull();
  });

  it("leaves a linked one-block file to the server, and a larger one to the page", async () => {
    serve(linked(oneBlock(), URI));
    await expect(offChainArtOf(TOKEN, 9n)).resolves.toEqual({ linked: true, registeredOnly: true, pageReads: false });
    await expect(offChainArtOf(TOKEN, 9n, true)).resolves.toMatchObject({ pageReads: true });
    serve(linked(large(), TREE_URI));
    await expect(offChainArtOf(TOKEN, 9n)).resolves.toEqual({ linked: true, registeredOnly: true, pageReads: true });
  });

  it("says when art waits for its artist's link, and when it is only half stored", async () => {
    serve(large());
    await expect(offChainArtOf(TOKEN, 9n)).resolves.toEqual({ linked: false, registeredOnly: true, pageReads: false });
    serve({ ...large(), missing: [3n] });
    const partial = await offChainArtOf(TOKEN, 9n);
    expect(partial).toEqual({ linked: false, registeredOnly: false, pageReads: false });
    expect(artKeptOffChain(partial)).toBeNull();
    expect(artKeptOffChain(undefined)).toBeNull();
    expect(isTestWork({ name: "Portrait", artist: null, hasArt: artKeptOffChain(partial) })).toBe(false);
    expect(artKeptOffChain(null)).toBe(false);
    serve(linked({ ...large(), missing: [3n] }, TREE_URI));
    expect(artKeptOffChain(await offChainArtOf(TOKEN, 9n))).toBe(true);
  });
});
