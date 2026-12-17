/**
 * @jest-environment node
 */
import { sha256, toHex } from "viem";

import { ipfsCanTake, MAX_IPFS_ART_BYTES } from "@/lib/stream/artStorage";
import { fetchVerifiedIpfsFile, ipfsGateways, isStreamIpfsUri, singleBlockIpfsUri } from "@/lib/stream/ipfs";

const HELLO = new TextEncoder().encode("hello world");
// Known addresses of two raw blocks: no bytes, and "hello world".
const EMPTY_URI = "ipfs://bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";
const HELLO_URI = "ipfs://bafkreifzjut3te2nhyekklss27nh3k72ysco7y32koao5eei66wof36n5e";
const HELLO_CID = HELLO_URI.slice("ipfs://".length);

/** A gateway by origin: the bytes it serves, a status, or a failure to answer. */
function gateways(answers: Readonly<Record<string, Uint8Array | number | Error>>) {
  return jest.fn((input: RequestInfo | URL) => {
    const url = new URL(String(input));
    const answer = answers[url.origin];
    if (answer === undefined) return Promise.reject(new Error(`no gateway ${url.origin}`));
    if (answer instanceof Error) return Promise.reject(answer);
    if (typeof answer === "number") return Promise.resolve(new Response(null, { status: answer }));
    return Promise.resolve(new Response(answer as BodyInit, { status: 200 }));
  }) as unknown as jest.MockedFunction<typeof fetch>;
}

describe("singleBlockIpfsUri", () => {
  it("gives the address of a one-block file from its SHA-256", () => {
    expect(singleBlockIpfsUri(sha256(new Uint8Array()))).toBe(EMPTY_URI);
    expect(singleBlockIpfsUri(sha256(HELLO))).toBe(HELLO_URI);
  });

  it("gives an address the contracts take, for any hash", () => {
    for (let seed = 0; seed < 64; seed++) {
      expect(isStreamIpfsUri(singleBlockIpfsUri(sha256(toHex(seed, { size: 4 }))))).toBe(true);
    }
  });

  it("refuses a hash that is not 32 bytes", () => {
    expect(() => singleBlockIpfsUri("0x1234")).toThrow();
  });
});

describe("isStreamIpfsUri", () => {
  it("takes the two fixed-profile forms and nothing else", () => {
    expect(isStreamIpfsUri(HELLO_URI)).toBe(true);
    expect(isStreamIpfsUri(HELLO_URI.replace("bafkrei", "bafybei"))).toBe(true);
    // A gateway URL, a CIDv0, another codec, upper case, a path and a short address are all refused.
    expect(isStreamIpfsUri(`https://ipfs.io/ipfs/${HELLO_CID}`)).toBe(false);
    expect(isStreamIpfsUri("ipfs://QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG")).toBe(false);
    expect(isStreamIpfsUri(HELLO_URI.replace("bafkrei", "bafyrei"))).toBe(false);
    expect(isStreamIpfsUri(HELLO_URI.toUpperCase())).toBe(false);
    expect(isStreamIpfsUri(`${HELLO_URI}/art.png`)).toBe(false);
    expect(isStreamIpfsUri(HELLO_URI.slice(0, -1))).toBe(false);
    expect(isStreamIpfsUri("")).toBe(false);
  });
});

describe("ipfsGateways", () => {
  it("lists 6529's gateway, then its media resolver", () => {
    expect(ipfsGateways()).toEqual(["https://ipfs.test.6529.io", "https://media.6529.io"]);
  });
});

describe("fetchVerifiedIpfsFile", () => {
  const args = { uri: HELLO_URI, sha256: sha256(HELLO), maxBytes: HELLO.length };

  it("returns the bytes a gateway serves when they hash to what was asked", async () => {
    const fetcher = gateways({ "https://ipfs.test.6529.io": HELLO });
    await expect(fetchVerifiedIpfsFile({ ...args, fetch: fetcher })).resolves.toEqual({ ok: true, bytes: HELLO });
    expect(fetcher).toHaveBeenCalledTimes(1);
    // The file is asked for by its address, without the visitor's cookies.
    expect(String(fetcher.mock.calls[0]![0])).toBe(`https://ipfs.test.6529.io/ipfs/${HELLO_CID}`);
    expect(fetcher.mock.calls[0]![1]).toMatchObject({ credentials: "omit" });
  });

  it("does not return bytes that hash to something else", async () => {
    const other = new TextEncoder().encode("hello w0rld");
    const fetcher = gateways({ "https://ipfs.test.6529.io": other, "https://media.6529.io": other });
    await expect(fetchVerifiedIpfsFile({ ...args, fetch: fetcher })).resolves.toEqual({ ok: false, reason: "mismatch" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("goes on to the next gateway after one that fails or answers other bytes", async () => {
    await expect(
      fetchVerifiedIpfsFile({ ...args, fetch: gateways({ "https://ipfs.test.6529.io": new Error("down"), "https://media.6529.io": HELLO }) })
    ).resolves.toEqual({ ok: true, bytes: HELLO });
    await expect(
      fetchVerifiedIpfsFile({ ...args, fetch: gateways({ "https://ipfs.test.6529.io": new Uint8Array([1]), "https://media.6529.io": HELLO }) })
    ).resolves.toEqual({ ok: true, bytes: HELLO });
  });

  it("says the file cannot be reached when no gateway has it", async () => {
    const fetcher = gateways({ "https://ipfs.test.6529.io": 404, "https://media.6529.io": new Error("down") });
    await expect(fetchVerifiedIpfsFile({ ...args, fetch: fetcher })).resolves.toEqual({ ok: false, reason: "unreachable" });
  });

  it("does not take an answer larger than the file is: that is another file", async () => {
    const fetcher = gateways({ "https://ipfs.test.6529.io": HELLO, "https://media.6529.io": HELLO });
    await expect(fetchVerifiedIpfsFile({ ...args, maxBytes: HELLO.length - 1, fetch: fetcher })).resolves.toEqual({
      ok: false,
      reason: "mismatch",
    });
  });

  it("requires the declared file size even when its SHA-256 matches", async () => {
    const fetcher = gateways({ "https://ipfs.test.6529.io": HELLO, "https://media.6529.io": HELLO });
    await expect(fetchVerifiedIpfsFile({ ...args, maxBytes: HELLO.length + 1, fetch: fetcher })).resolves.toEqual({ ok: false, reason: "mismatch" });
  });

  it("stops a chunked overrun before EOF and retries on the next gateway", async () => {
    const cancel = jest.fn();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(HELLO);
        controller.enqueue(Uint8Array.of(0));
      },
      cancel,
    });
    const fetcher: typeof fetch = async (url) =>
      new URL(String(url)).origin === "https://media.6529.io" ? new Response(HELLO as BodyInit) : new Response(body);
    await expect(fetchVerifiedIpfsFile({ ...args, fetch: fetcher })).resolves.toEqual({ ok: true, bytes: HELLO });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("skips a partial response even when it carries the expected bytes", async () => {
    const fetcher: typeof fetch = async () => new Response(HELLO as BodyInit, { status: 206 });
    await expect(fetchVerifiedIpfsFile({ ...args, fetch: fetcher })).resolves.toEqual({ ok: false, reason: "unreachable" });
  });

  it("gives up on a gateway that does not answer, and goes on to the next", async () => {
    jest.useFakeTimers();
    try {
      const fetcher = jest.fn((input: RequestInfo | URL, init?: RequestInit) => {
        if (new URL(String(input)).origin === "https://media.6529.io") return Promise.resolve(new Response(HELLO as BodyInit));
        // Never answers, until it is told to stop.
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        });
      }) as unknown as jest.MockedFunction<typeof fetch>;
      const read = fetchVerifiedIpfsFile({ ...args, fetch: fetcher });
      await jest.advanceTimersByTimeAsync(30_000);
      await expect(read).resolves.toEqual({ ok: true, bytes: HELLO });
      expect(fetcher).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("asks no gateway for an address the contracts do not take", async () => {
    const fetcher = gateways({});
    await expect(fetchVerifiedIpfsFile({ ...args, uri: `https://evil.example/ipfs/${HELLO_CID}`, fetch: fetcher })).resolves.toEqual({
      ok: false,
      reason: "unreachable",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("what IPFS takes", () => {
  it("is as large as one registration covers", () => {
    // 295 pieces of 24,575 bytes: what one transaction registers within the gas the page allows.
    expect(MAX_IPFS_ART_BYTES).toBe(7_249_625);
  });

  it("takes the image types the upload takes, up to that size", () => {
    expect(ipfsCanTake("image/png", 5_000_000)).toBe(true);
    expect(ipfsCanTake("image/jpeg", MAX_IPFS_ART_BYTES)).toBe(true);
    expect(ipfsCanTake("image/png", MAX_IPFS_ART_BYTES + 1)).toBe(false);
    // The upload takes no SVG, so an SVG is stored on chain.
    expect(ipfsCanTake("image/svg+xml", 2_000)).toBe(false);
    expect(ipfsCanTake("image/png", 0)).toBe(false);
  });
});
