/**
 * @jest-environment node
 */
import { FILE_ROLE } from "@6529-collections/stream-sdk";
import { sha256, toHex, type Hex } from "viem";

import { buildItem, mediaListOf } from "@/lib/stream/item";
import { readStartPreview } from "@/lib/stream/startFile";

const mockClient = { readContract: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));
jest.mock("@/lib/stream/reads", () => ({ scanLogs: jest.fn() }));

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
}

/** The content store as the pages read it: a file's facts, whether all of it is stored, and its bytes. */
function store(files: Record<Hex, Stored>) {
  mockClient.readContract.mockImplementation(({ functionName, args }: { functionName: string; args: readonly [Hex, ...unknown[]] }) => {
    const file = files[args[0]];
    if (!file) return Promise.reject(new Error("unknown file"));
    if (functionName === "fileInfo") {
      return Promise.resolve({ length: BigInt(file.bytes.length), encoding: 0, sha256Hash: sha256(file.bytes), mimeType: file.mimeType });
    }
    if (functionName === "isComplete") return Promise.resolve(file.complete);
    // The contract's read reverts while a piece is missing.
    if (functionName === "read") return file.complete ? Promise.resolve(toHex(file.bytes)) : Promise.reject(new Error("ChunkMissing"));
    return Promise.reject(new Error(`unexpected read ${functionName}`));
  });
}

const dataUrl = (bytes: Uint8Array, mimeType: string) => `data:${mimeType};base64,${Buffer.from(bytes).toString("base64")}`;

beforeEach(() => mockClient.readContract.mockReset());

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
    });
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
    });
  });

  it("does not call the art missing when the read itself fails", async () => {
    mockClient.readContract.mockRejectedValue(new Error("network"));
    await expect(readStartPreview(start)).resolves.toMatchObject({ image: null, artStored: true });
  });
});
