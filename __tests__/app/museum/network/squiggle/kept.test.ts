/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import {
  abiAddress,
  abiBytes32Text,
  abiUint,
  base64ToBytes,
  bytesToHex,
  ChainReadError,
  compareDigests,
  decodeAbiBytes,
  decodeAbiUint,
  digestOf,
  digestPrefix,
  ethCall,
  fetchBytes,
  gunzip,
  hexToBytes,
  readDependencyScript,
  readProjectScript,
  readTokenHtml,
  SELECTORS,
  type Bytes,
} from "@/app/museum/network/series/_squiggle/kept/chain";
import {
  checkGeneratorPage,
  checkViewerFiles,
  overallComparison,
} from "@/app/museum/network/series/_squiggle/kept/checks";
import {
  KEPT_P5,
  KEPT_PAGE,
  KEPT_SCRIPT,
} from "@/app/museum/network/series/_squiggle/kept/record";
import {
  addressWithArtBlocks,
  artBlocksSwitchedOff,
  keptRoomHref,
} from "@/app/museum/network/series/_squiggle/kept/switch";

const bytes = (values: Iterable<number>): Bytes =>
  Uint8Array.from(values) as Bytes;
const ascii = (text: string): Bytes => bytes(Buffer.from(text, "latin1"));
const sha256 = (data: Uint8Array) =>
  createHash("sha256").update(data).digest("hex");

/** The ABI encoding of one returned `string` or `bytes`. */
function abiEncodeBytes(content: Uint8Array): string {
  const padded = Math.ceil(content.length / 32) * 32;
  const body = Buffer.alloc(padded);
  body.set(content);
  return `0x${abiUint(32)}${abiUint(content.length)}${body.toString("hex")}`;
}

function rpcAnswer(result: string): Response {
  return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

interface SeenCall {
  readonly url: string;
  readonly to?: string;
  readonly data?: string;
}

/** A fetch that answers `eth_call` by its data and GETs by URL. */
function fakeFetch(
  calls: (data: string) => string | undefined,
  files: (url: string) => Uint8Array | undefined,
  seen: SeenCall[] = []
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as {
        params: [{ to: string; data: string }, string];
      };
      const [{ to, data }] = body.params;
      seen.push({ url, to, data });
      const answer = calls(data);
      return answer === undefined
        ? new Response(
            JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              error: { message: "revert" },
            }),
            { status: 200 }
          )
        : rpcAnswer(answer);
    }
    seen.push({ url });
    const file = files(url);
    return file === undefined
      ? new Response("missing", { status: 404 })
      : new Response(Uint8Array.from(file), { status: 200 });
  }) as typeof fetch;
}

describe("hex", () => {
  it("round-trips bytes through hex", () => {
    const value = bytes([0, 1, 15, 16, 127, 128, 254, 255]);
    expect(bytesToHex(value)).toBe("00010f107f80feff");
    expect(hexToBytes("0x00010F107f80FEff")).toEqual(value);
    expect(hexToBytes("0x")).toEqual(bytes([]));
  });

  it("rejects hex without 0x, of odd length or with other characters", () => {
    expect(() => hexToBytes("0011")).toThrow(ChainReadError);
    expect(() => hexToBytes("0x123")).toThrow(ChainReadError);
    expect(() => hexToBytes("0x12zz")).toThrow(ChainReadError);
  });
});

describe("ABI words", () => {
  it("encodes a uint256, an address and bytes32 text", () => {
    expect(abiUint(6529)).toBe(`${"0".repeat(60)}1981`);
    expect(abiAddress("0x059EDD72Cd353dF5106D2B9cC5ab83a52287aC3a")).toBe(
      `${"0".repeat(24)}059edd72cd353df5106d2b9cc5ab83a52287ac3a`
    );
    expect(abiBytes32Text("p5@1.0.0")).toBe(
      `703540312e302e30${"0".repeat(48)}`
    );
    expect(() => abiUint(-1)).toThrow(ChainReadError);
    expect(() => abiAddress("0x1234")).toThrow(ChainReadError);
    expect(() => abiBytes32Text("x".repeat(33))).toThrow(ChainReadError);
  });

  it("decodes a returned string and a returned uint", () => {
    const text = ascii("let tokenData;");
    expect(decodeAbiBytes(hexToBytes(abiEncodeBytes(text)))).toEqual(text);
    expect(decodeAbiBytes(hexToBytes(abiEncodeBytes(bytes([]))))).toEqual(
      bytes([])
    );
    expect(decodeAbiUint(hexToBytes(`0x${abiUint(10)}`))).toBe(10);
  });

  it("rejects an answer whose length runs past its end", () => {
    const short = hexToBytes(
      `0x${abiUint(32)}${abiUint(64)}${"00".repeat(32)}`
    );
    expect(() => decodeAbiBytes(short)).toThrow(ChainReadError);
    expect(() => decodeAbiBytes(hexToBytes(`0x${abiUint(4096)}`))).toThrow(
      ChainReadError
    );
    expect(() => decodeAbiUint(bytes([1, 2, 3]))).toThrow(ChainReadError);
  });
});

describe("base64", () => {
  it("decodes standard base64 with each padding length", () => {
    for (const length of [0, 1, 2, 3, 4, 5, 31, 32, 33]) {
      const value = Buffer.from(
        Array.from({ length }, (_, index) => (index * 37 + 11) % 256)
      );
      expect(base64ToBytes(ascii(value.toString("base64")))).toEqual(
        bytes(value)
      );
    }
  });

  it("rejects whitespace, URL-safe letters, bad length and stray padding", () => {
    expect(() => base64ToBytes(ascii("QUJD\nRA=="))).toThrow(ChainReadError);
    expect(() => base64ToBytes(ascii("ab-_"))).toThrow(ChainReadError);
    expect(() => base64ToBytes(ascii("QUJ"))).toThrow(ChainReadError);
    expect(() => base64ToBytes(ascii("Q=JD"))).toThrow(ChainReadError);
    expect(() => base64ToBytes(ascii("QQ==QUJD"))).toThrow(ChainReadError);
  });
});

describe("gzip and SHA-256", () => {
  it("unzips gzip and hashes it as Node does", async () => {
    const source = Buffer.from("function setup() {}\n".repeat(200));
    const unzipped = await gunzip(bytes(gzipSync(source)));
    expect(Buffer.from(unzipped).equals(source)).toBe(true);
    await expect(digestOf(unzipped)).resolves.toEqual({
      bytes: source.length,
      sha256: sha256(source),
    });
  });

  it("rejects bytes that are not gzip", async () => {
    await expect(gunzip(ascii("not gzip"))).rejects.toThrow();
  });

  it("compares two reads and shortens a digest", () => {
    const a = { bytes: 3, sha256: "aa" };
    expect(compareDigests(a, { ...a })).toBe("same");
    expect(compareDigests(a, { bytes: 3, sha256: "bb" })).toBe("different");
    expect(compareDigests(a, null)).toBe("unread");
    expect(digestPrefix(KEPT_SCRIPT.sha256)).toBe("d6e475f3…0390");
  });
});

describe("reads", () => {
  it("posts eth_call with the selector and arguments, and decodes the answer", async () => {
    const seen: SeenCall[] = [];
    const page = ascii("<html></html>");
    const fetcher = fakeFetch(
      (data) =>
        data.startsWith(SELECTORS.getTokenHtml)
          ? abiEncodeBytes(page)
          : undefined,
      () => undefined,
      seen
    );
    const read = await readTokenHtml(
      KEPT_PAGE.generator,
      KEPT_PAGE.contract,
      6529,
      { fetcher, rpc: "https://rpc.test" }
    );
    expect(read).toEqual(page);
    expect(seen).toEqual([
      {
        url: "https://rpc.test",
        to: KEPT_PAGE.generator,
        data: `${SELECTORS.getTokenHtml}${abiAddress(KEPT_PAGE.contract)}${abiUint(6529)}`,
      },
    ]);
  });

  it("reports an RPC error and a failed request", async () => {
    const reverting = fakeFetch(
      () => undefined,
      () => undefined
    );
    await expect(
      readProjectScript(KEPT_SCRIPT.contract, 0, 0, { fetcher: reverting })
    ).rejects.toThrow("eth_call failed: revert.");
    const down = (async () =>
      new Response("", { status: 503 })) as unknown as typeof fetch;
    await expect(
      ethCall(KEPT_SCRIPT.contract, "0x", { fetcher: down })
    ).rejects.toThrow("The RPC answered 503.");
    await expect(
      fetchBytes("https://gateway.test/x", { fetcher: down })
    ).rejects.toThrow(ChainReadError);
  });

  it("joins a dependency's chunks, decodes the base64 and unzips the gzip", async () => {
    const library = Buffer.from("/*! p5.js v1.0.0 */".repeat(500));
    const stored = gzipSync(library).toString("base64");
    const cut = [0, 7, 300, stored.length];
    const chunks = cut
      .slice(0, -1)
      .map((start, index) => ascii(stored.slice(start, cut[index + 1])));
    const name = abiBytes32Text(KEPT_P5.name);
    const fetcher = fakeFetch(
      (data) => {
        if (data === `${SELECTORS.getDependencyScriptCount}${name}`) {
          return `0x${abiUint(chunks.length)}`;
        }
        for (const [index, chunk] of chunks.entries()) {
          if (
            data === `${SELECTORS.getDependencyScript}${name}${abiUint(index)}`
          ) {
            return abiEncodeBytes(chunk);
          }
        }
        return undefined;
      },
      () => undefined
    );
    const read = await readDependencyScript(KEPT_P5.registry, KEPT_P5.name, {
      fetcher,
    });
    expect(read.chunks).toBe(3);
    expect(Buffer.from(read.stored).toString("latin1")).toBe(stored);
    expect(Buffer.from(read.script).equals(library)).toBe(true);
  });

  it("refuses a registry that claims no chunks", async () => {
    const fetcher = fakeFetch(
      () => `0x${abiUint(0)}`,
      () => undefined
    );
    await expect(
      readDependencyScript(KEPT_P5.registry, KEPT_P5.name, { fetcher })
    ).rejects.toThrow("The registry holds 0 chunks.");
  });
});

describe("checks", () => {
  it("reads the generator's page from Ethereum and the copy from IPFS", async () => {
    const page = ascii("<html>#6529</html>");
    const fetcher = fakeFetch(
      () => abiEncodeBytes(page),
      (url) => (url.endsWith(`/${KEPT_PAGE.file}`) ? page : undefined)
    );
    const { page: pair } = await checkGeneratorPage({ fetcher });
    const digest = { bytes: page.length, sha256: sha256(page) };
    expect(pair).toEqual({ ethereum: digest, ipfs: digest });
    expect(overallComparison([pair])).toBe("same");
  });

  it("keeps a failed read as null and still reports the others", async () => {
    const script = ascii("let numHashes;");
    const fetcher = fakeFetch(
      (data) =>
        data.startsWith(SELECTORS.projectScriptByIndex)
          ? abiEncodeBytes(script)
          : undefined,
      (url) =>
        url.endsWith(`/${KEPT_SCRIPT.file}`)
          ? ascii("let numHashes ;")
          : undefined
    );
    const result = await checkViewerFiles({ fetcher });
    expect(result.script.ethereum?.sha256).toBe(sha256(script));
    expect(compareDigests(result.script.ethereum, result.script.ipfs)).toBe(
      "different"
    );
    expect(result.p5).toEqual({ ethereum: null, ipfs: null });
    expect(overallComparison([result.script, result.p5])).toBe("different");
    expect(overallComparison([result.p5])).toBe("unread");
  });
});

describe("Art Blocks switch in the address", () => {
  it("reads ?artblocks=off and nothing else as off", () => {
    expect(artBlocksSwitchedOff("off")).toBe(true);
    expect(artBlocksSwitchedOff(["off", "on"])).toBe(true);
    expect(artBlocksSwitchedOff("on")).toBe(false);
    expect(artBlocksSwitchedOff("OFF")).toBe(false);
    expect(artBlocksSwitchedOff(undefined)).toBe(false);
  });

  it("sets and removes the parameter, keeping the rest of the address", () => {
    const room = "https://6529.io/museum/network/series/chromie-squiggle/kept";
    expect(addressWithArtBlocks(`${room}?a=1#record`, true)).toBe(
      "/museum/network/series/chromie-squiggle/kept?a=1&artblocks=off#record"
    );
    expect(addressWithArtBlocks(`${room}?artblocks=off&a=1`, false)).toBe(
      "/museum/network/series/chromie-squiggle/kept?a=1"
    );
    expect(addressWithArtBlocks(`${room}?artblocks=off`, false)).toBe(
      "/museum/network/series/chromie-squiggle/kept"
    );
  });

  it("keeps the switch off in the room's own links", () => {
    const room = "/museum/network/series/chromie-squiggle/kept";
    expect(keptRoomHref(true)).toBe(`${room}?artblocks=off`);
    expect(keptRoomHref(false)).toBe(room);
  });
});
