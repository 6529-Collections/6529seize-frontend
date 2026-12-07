/**
 * @jest-environment node
 */
// The CID fetcher reads each gateway's body up to the 4 MiB cap. A declared length over the cap is
// refused unread; a body with no length, or one that does not hold to it, is counted as it streams
// and given up at the first chunk past the cap. The next gateway is asked after a refusal.
import { ReadableStream } from "node:stream/web";
import type { Hex } from "viem";
import { ONCHAIN_MUSEUM_MAX_CONTENT_BYTES as CAP } from "@/lib/museum/onchain/constants";
import { createCidFetcher } from "@/lib/museum/onchain/ipfs";

jest.mock("@/lib/media/decentralized-media", () => ({
  DEFAULT_MEDIA_RESOLVER_ENDPOINT: "https://resolver.test",
  getDecentralizedMediaFetchUrls: () => [
    "https://first.test/ipfs/cid",
    "https://second.test/ipfs/cid",
  ],
}));

/** A raw CIDv1; the gateways above are mocked, so its digest is not checked. */
const CID: Hex = `0x01551220${"00".repeat(32)}`;
const MIB = 1024 * 1024;

/**
 * A body that hands out `chunks` one read at a time and counts the reads. A
 * high-water mark of 0 makes the stream pull only when it is read.
 */
function streamOf(chunks: readonly Uint8Array[]) {
  const counts = { pulled: 0, cancelled: false };
  let next = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const chunk = chunks[next];
        next += 1;
        if (chunk === undefined) {
          controller.close();
          return;
        }
        counts.pulled += 1;
        controller.enqueue(chunk);
      },
      cancel() {
        counts.cancelled = true;
      },
    },
    { highWaterMark: 0 }
  );
  return { body, counts };
}

function responseOf(
  body: ReadableStream<Uint8Array> | null,
  contentLength?: string
): Response {
  const headers = new Headers();
  if (contentLength !== undefined) headers.set("content-length", contentLength);
  return { ok: true, headers, body } as unknown as Response;
}

const small = Uint8Array.from([1, 2, 3]);

/** A fetcher whose first gateway answers `first` and second serves `small`. */
function fetcherWith(first: Response) {
  const fetchImpl = jest.fn(async (url: string) =>
    new URL(url).hostname === "first.test"
      ? first
      : responseOf(streamOf([small]).body)
  );
  return {
    fetchCid: createCidFetcher(undefined, fetchImpl as unknown as typeof fetch),
    fetchImpl,
  };
}

describe("createCidFetcher", () => {
  it("reads a body under the cap in full, chunk by chunk", async () => {
    const { body } = streamOf([
      Uint8Array.from([1, 2]),
      Uint8Array.from([3]),
      Uint8Array.from([4, 5]),
    ]);
    const { fetchCid, fetchImpl } = fetcherWith(responseOf(body));
    const fetched = await fetchCid(CID);
    expect(fetched).toEqual({
      bytes: Uint8Array.from([1, 2, 3, 4, 5]),
      host: "first.test",
      accepted: true,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("refuses a declared length over the cap without reading the body", async () => {
    const { body, counts } = streamOf([new Uint8Array(8)]);
    const { fetchCid } = fetcherWith(responseOf(body, String(CAP + 1)));
    const fetched = await fetchCid(CID);
    expect(fetched?.host).toBe("second.test");
    expect(counts.pulled).toBe(0);
    expect(counts.cancelled).toBe(true);
  });

  it.each([
    ["no content-length", undefined],
    ["a content-length that is not a number", "lots"],
    ["a content-length under the real size", "16"],
  ])(
    "stops reading a body with %s at the first chunk past the cap",
    async (_case, contentLength) => {
      // Six chunks of 1 MiB: the fifth passes the 4 MiB cap.
      const chunks = Array.from({ length: 6 }, () => new Uint8Array(MIB));
      const { body, counts } = streamOf(chunks);
      const { fetchCid } = fetcherWith(responseOf(body, contentLength));
      const fetched = await fetchCid(CID);
      expect(fetched?.host).toBe("second.test");
      expect(counts.pulled).toBe(CAP / MIB + 1);
      expect(counts.cancelled).toBe(true);
    }
  );

  it("accepts a body of exactly the cap", async () => {
    const { body } = streamOf([new Uint8Array(CAP)]);
    const { fetchCid } = fetcherWith(responseOf(body));
    const fetched = await fetchCid(CID);
    expect(fetched?.host).toBe("first.test");
    expect(fetched?.bytes.length).toBe(CAP);
  });
});
