/**
 * @jest-environment node
 */
import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import type { ProfileDoc } from "@/lib/chain-identity/profileDoc";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  readChainIdentityOf,
  type ChainIdentityRead,
} from "@/lib/identity-page/chainReads";
import {
  readIdentityContent,
  readImportDoneHeight,
  readProfileDocument,
  type ContentReads,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import {
  readServerIdentityContent,
  readServerIdentityContentOf,
} from "@/lib/identity-content/serverContent";

jest.mock("@/services/api/api-endpoints", () => ({
  apiUrl: (path: string) => `https://api.example${path}`,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: jest.fn(() => "https://gateway.example"),
}));
jest.mock("@/lib/identity-page/chainReads", () => ({
  readChainIdentityOf: jest.fn(),
}));
jest.mock("@/lib/identity-content/profileContent", () => ({
  readIdentityContent: jest.fn(),
  readProfileDocument: jest.fn(),
  readImportDoneHeight: jest.fn(),
}));

// Made up for the test. The server keeps what it reads, so each test
// reads its own wallets and documents.
const wallet = (n: number) => `0x${n.toString(16).padStart(40, "4")}`;
const profileOf = (n: number, others: string[] = []) =>
  ({
    primary_wallet: wallet(n).toUpperCase(),
    wallets: others.map((other) => ({ wallet: other })),
  }) as unknown as ApiIdentity;
const IDENTITY = {
  principalId: `0x${"6e".repeat(32)}`,
} as ChainIdentityRead;
const CONTENT: IdentityContent = {
  about: "Northern skies.",
  picture: null,
  bannerImage: null,
  bannerColors: null,
  website: null,
  sitePicture: false,
  siteBanner: false,
  imported: false,
};
const DOC = {
  fields: new Map([["bio", "Northern skies."]]),
} as unknown as ProfileDoc;
const cid = (n: number) =>
  `0x01551220${n.toString(16).padStart(64, "0")}` as Hex;

let now = 1_000_000;
let clock: jest.SpyInstance<number, []>;
beforeEach(() => {
  clock = jest.spyOn(Date, "now").mockImplementation(() => now);
  jest.mocked(readChainIdentityOf).mockResolvedValue(IDENTITY);
  jest.mocked(readIdentityContent).mockResolvedValue(CONTENT);
});
afterEach(() => {
  clock.mockRestore();
  jest.mocked(readChainIdentityOf).mockReset();
  jest.mocked(readIdentityContent).mockReset();
  jest.mocked(readProfileDocument).mockReset();
  jest.mocked(readImportDoneHeight).mockReset();
});

/** The reads the server hands readIdentityContent, which keep answers. */
async function serverReads(n: number): Promise<ContentReads> {
  await readServerIdentityContent(profileOf(n));
  const reads = jest.mocked(readIdentityContent).mock.calls.at(-1)?.[2];
  if (reads === undefined) {
    throw new Error("The server passed no reads.");
  }
  return reads;
}

describe("readServerIdentityContent", () => {
  it("finds the identity by its wallets, the primary first, as the browser does", async () => {
    const other = `0x${"7a".repeat(20)}`;
    await expect(
      readServerIdentityContent(profileOf(1, [other.toUpperCase()]))
    ).resolves.toBe(CONTENT);
    expect(readChainIdentityOf).toHaveBeenCalledWith(
      [wallet(1), other],
      expect.any(AbortSignal)
    );
    expect(readIdentityContent).toHaveBeenCalledWith(
      IDENTITY,
      expect.any(AbortSignal),
      expect.anything()
    );
  });

  it("reads nothing without a gateway or a wallet", async () => {
    jest.mocked(getChainGatewayUrl).mockReturnValueOnce(null);
    await expect(readServerIdentityContent(profileOf(2))).resolves.toBeNull();
    await expect(
      readServerIdentityContent({
        primary_wallet: null,
      } as unknown as ApiIdentity)
    ).resolves.toBeNull();
    await expect(
      readServerIdentityContent({
        primary_wallet: "",
        wallets: [],
      } as unknown as ApiIdentity)
    ).resolves.toBeNull();
    expect(readChainIdentityOf).not.toHaveBeenCalled();
  });

  it("gives nothing when a read fails, and the browser reads it later", async () => {
    jest
      .mocked(readChainIdentityOf)
      .mockRejectedValueOnce(new Error("The gateway is busy."));
    await expect(readServerIdentityContent(profileOf(3))).resolves.toBeNull();
    jest
      .mocked(readIdentityContent)
      .mockRejectedValueOnce(new Error("The store is busy."));
    await expect(readServerIdentityContent(profileOf(3))).resolves.toBeNull();
    // A failed identity read was not kept: the second view read again.
    expect(readChainIdentityOf).toHaveBeenCalledTimes(2);
  });

  it("stops waiting after 1.2 s", async () => {
    let signal: AbortSignal | undefined;
    jest.mocked(readChainIdentityOf).mockImplementation(
      (_, given) =>
        new Promise((_resolve, reject) => {
          signal = given;
          given?.addEventListener("abort", () => reject(given.reason));
        })
    );
    await expect(readServerIdentityContent(profileOf(4))).resolves.toBeNull();
    expect(signal?.aborted).toBe(true);
  });

  it("keeps a wallet's identity for a minute", async () => {
    await readServerIdentityContent(profileOf(5));
    now += 59_000;
    await readServerIdentityContent(profileOf(5));
    expect(readChainIdentityOf).toHaveBeenCalledTimes(1);
    now += 2000;
    await readServerIdentityContent(profileOf(5));
    expect(readChainIdentityOf).toHaveBeenCalledTimes(2);
  });

  it("keeps a document read by its CID for good", async () => {
    const reads = await serverReads(6);
    jest.mocked(readProfileDocument).mockResolvedValue(DOC);
    await expect(reads.document(cid(6))).resolves.toBe(DOC);
    now += 365 * 24 * 3600_000;
    await expect(reads.document(cid(6))).resolves.toBe(DOC);
    expect(readProfileDocument).toHaveBeenCalledTimes(1);
    // Another CID is another read.
    await reads.document(cid(7));
    expect(readProfileDocument).toHaveBeenCalledTimes(2);
  });

  it("keeps a document the store doesn't hold for a minute, and a failed read not at all", async () => {
    const reads = await serverReads(8);
    jest
      .mocked(readProfileDocument)
      .mockRejectedValueOnce(new Error("The store is busy."))
      .mockResolvedValue(null);
    await expect(reads.document(cid(8))).rejects.toThrow("busy");
    await expect(reads.document(cid(8))).resolves.toBeNull();
    now += 59_000;
    await expect(reads.document(cid(8))).resolves.toBeNull();
    expect(readProfileDocument).toHaveBeenCalledTimes(2);
    now += 2000;
    await reads.document(cid(8));
    expect(readProfileDocument).toHaveBeenCalledTimes(3);
  });

  it("lets the oldest documents go once their room is full, and keeps none larger than it", async () => {
    const reads = await serverReads(10);
    // Each about 3 million characters: the room (about 8.4 million) holds two.
    const big = {
      fields: new Map([["bio", "x".repeat(3_000_000)]]),
    } as unknown as ProfileDoc;
    jest.mocked(readProfileDocument).mockResolvedValue(big);
    for (const n of [11, 12, 13]) {
      await reads.document(cid(n));
    }
    expect(readProfileDocument).toHaveBeenCalledTimes(3);
    // The two newest are kept.
    await reads.document(cid(12));
    await reads.document(cid(13));
    expect(readProfileDocument).toHaveBeenCalledTimes(3);
    // The oldest went to make room, so it is read again.
    await reads.document(cid(11));
    expect(readProfileDocument).toHaveBeenCalledTimes(4);

    const huge = {
      fields: new Map([["bio", "x".repeat(9_000_000)]]),
    } as unknown as ProfileDoc;
    jest.mocked(readProfileDocument).mockResolvedValue(huge);
    await reads.document(cid(14));
    await reads.document(cid(14));
    expect(readProfileDocument).toHaveBeenCalledTimes(6);
    // A document larger than the room isn't kept, and pushes none out.
    await reads.document(cid(11));
    await reads.document(cid(13));
    expect(readProfileDocument).toHaveBeenCalledTimes(6);
  });

  it("keeps the import's height for a minute", async () => {
    const reads = await serverReads(9);
    jest.mocked(readImportDoneHeight).mockResolvedValue(2100);
    await expect(reads.importDoneHeight()).resolves.toBe(2100);
    now += 59_000;
    await expect(reads.importDoneHeight()).resolves.toBe(2100);
    expect(readImportDoneHeight).toHaveBeenCalledTimes(1);
    now += 2000;
    await reads.importDoneHeight();
    expect(readImportDoneHeight).toHaveBeenCalledTimes(2);
  });
});

describe("readServerIdentityContentOf", () => {
  const realFetch = globalThis.fetch;
  const answer = (body: unknown, ok = true) =>
    jest.fn(async () => ({ ok, json: async () => body }));
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("reads the named identity, then its document, inside the one limit", async () => {
    const profile = profileOf(20);
    globalThis.fetch = answer(profile) as unknown as typeof fetch;
    await expect(
      readServerIdentityContentOf("north light", { "x-6529-auth": "key" })
    ).resolves.toEqual({ profile, content: CONTENT });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.example/api/identities/north%20light",
      {
        headers: { "x-6529-auth": "key" },
        redirect: "error",
        cache: "no-store",
        signal: expect.any(AbortSignal),
      }
    );
    const fetchSignal = jest.mocked(globalThis.fetch).mock.calls[0]?.[1]
      ?.signal;
    expect(jest.mocked(readChainIdentityOf).mock.calls[0]?.[1]).toBe(
      fetchSignal
    );
  });

  it("gives nothing when the identity can't be read, or without a gateway", async () => {
    globalThis.fetch = answer({}, false) as unknown as typeof fetch;
    await expect(readServerIdentityContentOf("north", {})).resolves.toBeNull();
    globalThis.fetch = jest.fn(async () => {
      throw new Error("The API is busy.");
    });
    await expect(readServerIdentityContentOf("north", {})).resolves.toBeNull();
    jest.mocked(getChainGatewayUrl).mockReturnValueOnce(null);
    globalThis.fetch = answer(profileOf(21)) as unknown as typeof fetch;
    await expect(readServerIdentityContentOf("north", {})).resolves.toBeNull();
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});
