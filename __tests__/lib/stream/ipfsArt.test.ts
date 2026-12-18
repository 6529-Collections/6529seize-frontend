/**
 * @jest-environment node
 */
import { sha256 } from "viem";

import { multiPartUpload } from "@/components/waves/create-wave/services/multiPartUpload";
import { ApiMediaUploadPurpose } from "@/generated/models/ApiMediaUploadPurpose";
import { MAX_IPFS_ART_BYTES } from "@/lib/stream/artStorage";
import { singleBlockIpfsUri } from "@/lib/stream/ipfs";
import { IpfsArtError, storeArtOnIpfs, type IpfsArtProgress } from "@/lib/stream/ipfsArt";
import { commonApiPost } from "@/services/api/common-api";
import { MediaUploadRefusedError } from "@/services/uploads/MediaUploadRefusedError";

jest.mock("@/components/waves/create-wave/services/multiPartUpload", () => ({ multiPartUpload: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({
  commonApiPost: jest.fn(),
  getStructuredApiErrorStatus: (error: unknown) =>
    typeof error === "object" && error !== null && "status" in error ? (error as { status: number }).status : undefined,
}));

const mockUpload = jest.mocked(multiPartUpload);
const mockPost = jest.mocked(commonApiPost);

// The file as the artist picked it, and as the upload published it: the same picture without its hidden details.
const PICKED = Uint8Array.from({ length: 900 }, (_unused, index) => index % 251);
const PINNED = PICKED.slice(40);
// A file of the pinned file's size with one byte changed.
const TAMPERED = PINNED.map((byte, index) => (index === 7 ? byte ^ 1 : byte));
const MEDIA_URL = "https://media.example/drops/author/art.png";
const GATEWAY = "https://ipfs.test.6529.io";

const hashOf = (bytes: Uint8Array) => sha256(bytes).slice(2);
const pinOf = (bytes: Uint8Array) => {
  const uri = singleBlockIpfsUri(sha256(bytes));
  return { ipfs_url: uri, cid: uri.slice("ipfs://".length), sha256: hashOf(bytes), size_bytes: bytes.length, mime_type: "image/png" };
};

/** 6529's gateway serving `bytes` (or a status) for any address; the second gateway never has the file. */
function gateway(answer: Uint8Array | number) {
  return jest.fn((input: RequestInfo | URL) => {
    if (new URL(String(input)).origin !== GATEWAY) return Promise.resolve(new Response(null, { status: 404 }));
    return Promise.resolve(typeof answer === "number" ? new Response(null, { status: answer }) : new Response(answer as BodyInit));
  }) as unknown as jest.MockedFunction<typeof fetch>;
}

const file = { bytes: PICKED, mimeType: "image/png", name: "art.png" };
const store = (progress: IpfsArtProgress, fetcher: typeof fetch) => storeArtOnIpfs({ file, progress, fetch: fetcher });
const problemOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "none",
    (error: unknown) => (error instanceof IpfsArtError ? error.problem : `not an IpfsArtError: ${String(error)}`)
  );

beforeEach(() => {
  mockUpload.mockReset();
  mockPost.mockReset();
  mockUpload.mockResolvedValue({ url: MEDIA_URL, mime_type: "image/png" } as never);
  mockPost.mockResolvedValue(pinOf(PINNED) as never);
});

describe("storeArtOnIpfs", () => {
  it("uploads, pins, and returns the pinned bytes once they hash to what the pin reported", async () => {
    const stages: string[] = [];
    const fetcher = gateway(PINNED);
    const art = await storeArtOnIpfs({ file, progress: {}, fetch: fetcher, onStage: (stage) => stages.push(stage) });

    // The work is made from the pinned bytes, not the picked file: its hash is theirs.
    expect(art.bytes).toEqual(PINNED);
    expect(art.sha256).toBe(sha256(PINNED));
    expect(art.sha256).not.toBe(sha256(PICKED));
    expect(art.uri).toBe(singleBlockIpfsUri(sha256(PINNED)));
    expect(art.mimeType).toBe("image/png");
    expect(stages).toEqual(["pinning", "checking"]);

    // The upload is the site's own, with the one purpose a file outside a decision entry may have.
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockUpload.mock.calls[0]![0]).toMatchObject({ path: "drop", purpose: ApiMediaUploadPurpose.Chat, waitForReady: true });
    expect(mockPost).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: "drop-media/ipfs-pin", body: { media_url: MEDIA_URL }, errorMode: "structured" })
    );
    // The bytes are taken back from where they are served: the pinned address, on 6529's gateway.
    expect(String(fetcher.mock.calls[0]![0])).toBe(`${GATEWAY}/ipfs/${art.uri.slice("ipfs://".length)}`);
  });

  it("refuses art whose served bytes do not hash to the pin's SHA-256", async () => {
    // The gateway serves a file one byte off the one the pin describes, then the picked file (which is longer).
    await expect(problemOf(store({}, gateway(TAMPERED)))).resolves.toBe("hashMismatch");
    await expect(problemOf(store({}, gateway(PICKED)))).resolves.toBe("hashMismatch");
  });

  it("refuses a SHA-256 that is not the pinned address's", async () => {
    // The answer's address is the pinned file's, its hash another file's: for one block the two must agree.
    mockPost.mockResolvedValue({ ...pinOf(PINNED), sha256: hashOf(PICKED) } as never);
    const progress: IpfsArtProgress = {};
    const fetcher = gateway(PINNED);
    await expect(problemOf(store(progress, fetcher))).resolves.toBe("wrongAnswer");
    expect(fetcher).not.toHaveBeenCalled();
    // A wrong answer is not kept, but the upload is: the next try pins again without uploading again.
    expect(progress.pin).toBeUndefined();
    mockPost.mockResolvedValue(pinOf(PINNED) as never);
    await expect(store(progress, fetcher)).resolves.toMatchObject({ sha256: sha256(PINNED) });
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledTimes(2);
  });

  it("refuses an address the contracts do not take", async () => {
    const good = pinOf(PINNED);
    const answers = [
      { ...good, ipfs_url: `https://ipfs.io/ipfs/${good.cid}` },
      { ...good, ipfs_url: "ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG", cid: "QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG" },
      // The address and the CID must be the same thing.
      { ...good, cid: pinOf(PICKED).cid },
      { ...good, sha256: "nothex" },
      { ...good, size_bytes: 0 },
      { ...good, mime_type: "text/html" },
    ];
    for (const answer of answers) {
      mockPost.mockResolvedValue(answer as never);
      await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("wrongAnswer");
    }
  });

  it("holds a file above one block to the address form of a larger file", async () => {
    const large = new Uint8Array(300_000);
    const big = pinOf(large);
    mockPost.mockResolvedValue(big as never);
    // A one-block address for a file that is not one block.
    await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("wrongAnswer");
    // The right form is read back like any other, and still has to hash to the reported SHA-256.
    const uri = big.ipfs_url.replace("bafkrei", "bafybei");
    mockPost.mockResolvedValue({ ...big, ipfs_url: uri, cid: uri.slice("ipfs://".length) } as never);
    await expect(store({}, gateway(large))).resolves.toMatchObject({ uri, sha256: sha256(large) });
    await expect(problemOf(store({}, gateway(PICKED)))).resolves.toBe("hashMismatch");
  });

  it("refuses a pinned file larger than one registration covers", async () => {
    const uri = pinOf(PINNED).ipfs_url.replace("bafkrei", "bafybei");
    mockPost.mockResolvedValue({ ...pinOf(PINNED), ipfs_url: uri, cid: uri.slice(7), size_bytes: MAX_IPFS_ART_BYTES + 1 } as never);
    await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("tooLarge");
  });

  it("does not upload or pin again when the gateway did not have the file yet", async () => {
    const progress: IpfsArtProgress = {};
    await expect(problemOf(store(progress, gateway(404)))).resolves.toBe("unreadable");
    await expect(store(progress, gateway(PINNED))).resolves.toMatchObject({ sha256: sha256(PINNED) });
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledTimes(1);
  });

  it("names the pin's refusals", async () => {
    const byStatus: Readonly<Record<number, string>> = {
      400: "notReady",
      401: "signIn",
      403: "noProfile",
      404: "notAvailable",
      413: "tooLarge",
      502: "node",
      500: "failed",
    };
    for (const [status, problem] of Object.entries(byStatus)) {
      mockPost.mockRejectedValue({ status: Number(status) });
      const progress: IpfsArtProgress = {};
      await expect(problemOf(store(progress, gateway(PINNED)))).resolves.toBe(problem);
      // The upload is kept for the next try.
      expect(progress.mediaUrl).toBe(MEDIA_URL);
    }
  });

  it.each([{ status: 408 }, { status: 504 }, { status: 0 }, new Error("offline")])("reuses the published upload after a lost pin response (%p)", async (error) => {
    mockPost.mockRejectedValueOnce(error);
    const progress: IpfsArtProgress = {};
    const fetcher = gateway(PINNED);
    await expect(problemOf(store(progress, fetcher))).resolves.toBe("node");
    expect(fetcher).not.toHaveBeenCalled();
    expect(progress.mediaUrl).toBe(MEDIA_URL);
    expect(progress.pin).toBeUndefined();
    await expect(store(progress, fetcher)).resolves.toMatchObject({ sha256: sha256(PINNED) });
    expect(mockUpload).toHaveBeenCalledTimes(1);
    expect(mockPost).toHaveBeenCalledTimes(2);
    for (const [request] of mockPost.mock.calls) {
      expect(request.body).toEqual({ media_url: MEDIA_URL });
    }
  });

  it("names the upload's refusals, and passes on the upload's own sentence", async () => {
    mockUpload.mockRejectedValue(new MediaUploadRefusedError("You have reached today's upload limit."));
    await expect(store({}, gateway(PINNED))).rejects.toMatchObject({ problem: "refused", message: "You have reached today's upload limit." });
    mockUpload.mockRejectedValue({ status: 401 });
    await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("signIn");
    mockUpload.mockRejectedValue({ status: 403 });
    await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("noProfile");
    mockUpload.mockRejectedValue(new Error("the image is still processing"));
    await expect(problemOf(store({}, gateway(PINNED)))).resolves.toBe("failed");
    expect(mockPost).not.toHaveBeenCalled();
  });
});
