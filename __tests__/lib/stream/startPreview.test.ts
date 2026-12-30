/**
 * @jest-environment node
 */
import * as sdk from "@6529-collections/stream-sdk";
import { sha256, toHex, type Hex } from "viem";

import { singleBlockIpfsUri } from "@/lib/stream/ipfs";
import { buildItem, mediaListOf } from "@/lib/stream/item";
import { readStartPreview } from "@/lib/stream/startFile";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
jest.mock("@/lib/stream/reads", () => ({ scanLogs: jest.fn() }));
// The SDK's own tests cover how `fetchFile` checks a gateway's bytes against a file's manifest.
jest.mock("@6529-collections/stream-sdk", () => ({ ...jest.requireActual("@6529-collections/stream-sdk"), fetchFile: jest.fn() }));

const mockFetchFile = jest.mocked(sdk.fetchFile);
const { FILE_ROLE, FileVerificationError, LOCATOR_KIND } = sdk;

const ART = new Uint8Array([1, 2, 3, 4]);
const SMALL = new Uint8Array([9, 8, 7]);
const RECORD = new TextEncoder().encode(JSON.stringify({ name: "Night bus", description: "The last one home." }));
const ART_ID = `0x${"a2".repeat(32)}` as Hex;
const SMALL_ID = `0x${"a5".repeat(32)}` as Hex;
const RECORD_ID = `0x${"a3".repeat(32)}` as Hex;

const draft = {
  artist: "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as const,
  collectionId: 0n,
  contentHash: sha256(ART),
  primaryFileId: ART_ID,
  recordFileId: RECORD_ID,
  cc0TextFileId: `0x${"a4".repeat(32)}` as Hex,
  preview: { fileId: SMALL_ID, sha256: sha256(SMALL) },
};
const start = { item: buildItem(draft), media: mediaListOf(draft) };

interface Stored {
  readonly bytes: Uint8Array;
  readonly mimeType: string;
  readonly complete: boolean;
  /** Pieces of an incomplete file that are not on chain (all of them, for a file that was only registered). */
  readonly missing?: readonly bigint[];
  /** How many pieces the file has (one, unless a test says so). */
  readonly pieces?: bigint;
}

/** The content store as the pages read it: a file's facts, whether all of it is stored, and its bytes. */
function store(files: Record<Hex, Stored>) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly [Hex, ...unknown[]] }) => {
    const file = files[args[0]];
    if (!file) return Promise.reject(new Error("unknown file"));
    if (functionName === "fileInfo") {
      return Promise.resolve({
        length: BigInt(file.bytes.length),
        chunkCount: file.pieces ?? 1n,
        encoding: 0,
        sha256Hash: sha256(file.bytes),
        mimeType: file.mimeType,
      });
    }
    if (functionName === "missingChunks") return Promise.resolve(file.complete ? [] : (file.missing ?? [0n]));
    if (functionName === "isComplete") return Promise.resolve(file.complete);
    // The contract's read reverts while a piece is missing.
    if (functionName === "read") return file.complete ? Promise.resolve(toHex(file.bytes)) : Promise.reject(new Error("ChunkMissing"));
    return Promise.reject(new Error(`unexpected read ${functionName}`));
  });
}

const dataUrl = (bytes: Uint8Array, mimeType: string) => `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;

beforeEach(() => {
  mockClient.readContract.mockReset();
  mockFetchFile.mockReset();
  // No gateway has the file, unless a test says so.
  mockFetchFile.mockRejectedValue(new FileVerificationError("no source passed", ["ipfs: HTTP 404"]));
});

describe("readStartPreview", () => {
  it("lists a preview file after the art", () => {
    expect(start.media.map((file) => file.role)).toEqual([FILE_ROLE.PRIMARY, FILE_ROLE.PREVIEW]);
  });

  it("shows the art, with the record's title and description, when all of it is on chain", async () => {
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: true },
      [SMALL_ID]: { bytes: SMALL, mimeType: "image/webp", complete: true },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview(start)).resolves.toEqual({
      title: "Night bus",
      description: "The last one home.",
      image: dataUrl(ART, "image/png"),
      artStored: true,
      artOffChain: false,
      artFromIpfs: false,
    });
    expect(mockFetchFile).not.toHaveBeenCalled();
  });

  it("shows the work's preview, and says the art is not all stored, when a piece of the art is missing", async () => {
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [SMALL_ID]: { bytes: SMALL, mimeType: "image/webp", complete: true },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview(start)).resolves.toMatchObject({ image: dataUrl(SMALL, "image/webp"), artStored: false, title: "Night bus" });
  });

  it("shows the preview for art that is not an image", async () => {
    store({
      [ART_ID]: { bytes: ART, mimeType: "text/html", complete: true },
      [SMALL_ID]: { bytes: SMALL, mimeType: "image/webp", complete: true },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview(start)).resolves.toMatchObject({ image: dataUrl(SMALL, "image/webp"), artStored: true });
  });

  it("shows nothing rather than a preview whose bytes are not the ones the work names", async () => {
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [SMALL_ID]: { bytes: new Uint8Array([6, 6, 6]), mimeType: "image/webp", complete: true },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview(start)).resolves.toMatchObject({ image: null, artStored: false });
  });

  it("leaves the picture empty for a work with no preview whose art is not all stored", async () => {
    const plain = { ...draft, preview: undefined };
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [RECORD_ID]: { bytes: new TextEncoder().encode("{}"), mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview({ item: buildItem(plain), media: mediaListOf(plain) })).resolves.toEqual({
      title: null,
      description: null,
      image: null,
      artStored: false,
      artOffChain: true,
      artFromIpfs: false,
    });
  });

  it("shows art kept on IPFS, read at the address its hash gives and checked", async () => {
    const plain = { ...draft, preview: undefined };
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    mockFetchFile.mockResolvedValue({ bytes: ART, mimeType: "image/png", sha256: sha256(ART), source: "ipfs" } as never);
    await expect(readStartPreview({ item: buildItem(plain), media: mediaListOf(plain) })).resolves.toMatchObject({
      image: dataUrl(ART, "image/png"),
      artStored: false,
      artOffChain: true,
      artFromIpfs: true,
    });
    // A work that waits has no linked address yet: a one-block file is asked for by the address its hash names.
    const [, , fileId, options] = mockFetchFile.mock.calls[0]!;
    expect(fileId).toBe(ART_ID);
    expect(options).toMatchObject({ sources: ["ipfs"], locators: [{ kind: LOCATOR_KIND.IPFS, uri: singleBlockIpfsUri(sha256(ART)) }] });
  });

  it("does not show IPFS bytes that are not the art the start names", async () => {
    const plain = { ...draft, preview: undefined };
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    mockFetchFile.mockResolvedValue({ bytes: SMALL, mimeType: "image/png", sha256: sha256(SMALL), source: "ipfs" } as never);
    await expect(readStartPreview({ item: buildItem(plain), media: mediaListOf(plain) })).resolves.toMatchObject({
      image: null,
      artFromIpfs: false,
    });
  });

  it("tells art that is half stored from art that was registered to be kept off chain", async () => {
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false, pieces: 2n, missing: [1n] },
      [SMALL_ID]: { bytes: SMALL, mimeType: "image/webp", complete: true },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    // One of its two pieces is on chain: a create run that stopped, not art kept off chain.
    await expect(readStartPreview(start)).resolves.toMatchObject({ image: dataUrl(SMALL, "image/webp"), artStored: false, artOffChain: false });
  });

  it("rejects a failed storage read and checks IPFS on retry after confirming missing art", async () => {
    mockClient.readContract.mockRejectedValue(new Error("network"));
    await expect(readStartPreview(start)).rejects.toThrow("network");
    expect(mockFetchFile).not.toHaveBeenCalled();
    store({
      [ART_ID]: { bytes: ART, mimeType: "image/png", complete: false },
      [RECORD_ID]: { bytes: RECORD, mimeType: "application/json", complete: true },
    });
    await expect(readStartPreview(start)).resolves.toMatchObject({ artStored: false });
    expect(mockFetchFile).toHaveBeenCalledTimes(1);
  });
});
