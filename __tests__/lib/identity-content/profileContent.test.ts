import type { Hex } from "viem";
import {
  chainGateway,
  ChainGatewayError,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import { prepareProfileDoc } from "@/lib/chain-identity/profileDoc";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import {
  contentOfDoc,
  readBlockedCids,
  readContentImage,
  readIdentityContent,
} from "@/lib/identity-content/profileContent";

// Every principal, CID, colour and text here is made up for the test.
// The settings are read when each function runs, through these getters.
const mockConfig = {
  IDENTITY_IMAGE_BASE: "https://api.example/api/identity-content" as
    | string
    | null,
  BUILT_IN_BLOCKED_CIDS: new Set<string>(),
  IDENTITY_BLOCK_LIST_URL: null as string | null,
};
jest.mock("@/lib/identity-content/config", () => ({
  get IDENTITY_IMAGE_BASE() {
    return mockConfig.IDENTITY_IMAGE_BASE;
  },
  get BUILT_IN_BLOCKED_CIDS() {
    return mockConfig.BUILT_IN_BLOCKED_CIDS;
  },
  get IDENTITY_BLOCK_LIST_URL() {
    return mockConfig.IDENTITY_BLOCK_LIST_URL;
  },
}));

const PRINCIPAL = `0x${"6e".repeat(32)}` as Hex;
const OTHER = `0x${"7a".repeat(32)}` as Hex;
const NONCE = `0x${"0b".repeat(32)}` as Hex;
const PNG = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3,
]);
const PICTURE = contentCidOf(PNG);
const BANNER = contentCidOf(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 9]));

/** A document as the chain names it: no inner signature (4 zero bytes). */
const docBytes = (
  fields: Record<string, string>,
  { principal = PRINCIPAL, version = 1 } = {}
) => {
  const { unsigned } = prepareProfileDoc(
    { principal, version, prev: "0x", fields: new Map(Object.entries(fields)) },
    NONCE
  );
  const out = new Uint8Array(unsigned.length + 4);
  out.set(unsigned);
  return out;
};

const identityNaming = (bytes: Uint8Array, version = 1): ChainIdentity =>
  ({
    principalId: PRINCIPAL,
    profile: {
      docCid: contentCidOf(bytes).hex,
      version,
      updatedHeight: 212,
    },
  }) as ChainIdentity;

const MOVED = {
  // The move copied 6529.io's picture URL: not a CID, so no picture here.
  avatar: "https://pictures.example/northlight.webp",
  banner1: "#1f3a8a",
  banner2: "#0f766e",
  bio: "Collecting light, one block at a time.",
  displayName: "northlight",
};

describe("contentOfDoc", () => {
  const of = (fields: Record<string, string>) =>
    contentOfDoc({
      principal: PRINCIPAL,
      version: 1,
      prev: "0x",
      fields: new Map(Object.entries(fields)),
    });

  it("reads the move's document: About and colours, no picture from a URL", () => {
    expect(of(MOVED)).toEqual({
      about: MOVED.bio,
      picture: null,
      bannerImage: null,
      bannerColors: ["#1f3a8a", "#0f766e"],
    });
  });

  it("reads a picture and a banner image named by CID", () => {
    const content = of({
      avatar: PICTURE.text,
      banner1: BANNER.text,
      banner2: "#0f766e",
    });
    expect(content.picture).toEqual(PICTURE);
    expect(content.bannerImage).toEqual(BANNER);
    // banner1 is the image, so there is no pair of colours.
    expect(content.bannerColors).toBeNull();
    expect(content.about).toBeNull();
  });

  it.each([
    ["one colour", { banner1: "#1f3a8a" }],
    ["a short colour", { banner1: "#1f3", banner2: "#0f766e" }],
    ["a CSS expression", { banner1: "red;x:1", banner2: "#0f766e" }],
  ])("draws no colours from %s", (_, fields) => {
    expect(of(fields).bannerColors).toBeNull();
  });

  it("reads a blank About as none", () => {
    expect(of({ bio: " \n " }).about).toBeNull();
  });
});

describe("readIdentityContent", () => {
  const getDoc = jest.spyOn(chainGateway, "getDoc");
  afterEach(() => getDoc.mockReset());

  it("reads the document the chain names", async () => {
    const bytes = docBytes(MOVED);
    getDoc.mockResolvedValue(bytes);
    const identity = identityNaming(bytes);
    await expect(readIdentityContent(identity)).resolves.toEqual({
      about: MOVED.bio,
      picture: null,
      bannerImage: null,
      bannerColors: ["#1f3a8a", "#0f766e"],
    });
    expect(getDoc).toHaveBeenCalledWith(identity.profile!.docCid, undefined);
  });

  it("reads nothing when the chain names no document", async () => {
    await expect(
      readIdentityContent({
        principalId: PRINCIPAL,
        profile: null,
      } as ChainIdentity)
    ).resolves.toBeNull();
    expect(getDoc).not.toHaveBeenCalled();
  });

  it("refuses bytes that aren't the CID's", async () => {
    const named = docBytes(MOVED);
    getDoc.mockResolvedValue(
      docBytes({ ...MOVED, bio: "Someone else's words." })
    );
    await expect(
      readIdentityContent(identityNaming(named))
    ).resolves.toBeNull();
  });

  it("refuses a document that names another identity", async () => {
    const bytes = docBytes(MOVED, { principal: OTHER });
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes))
    ).resolves.toBeNull();
  });

  it("refuses a document of another version than the chain's", async () => {
    const bytes = docBytes(MOVED, { version: 1 });
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes, 2))
    ).resolves.toBeNull();
  });

  it("refuses bytes that aren't a profile document", async () => {
    const bytes = new TextEncoder().encode("not a document");
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes))
    ).resolves.toBeNull();
  });

  it("reads nothing when the store doesn't hold the document", async () => {
    getDoc.mockRejectedValue(new ChainGatewayError(404, "http_404", "gone"));
    await expect(
      readIdentityContent(identityNaming(docBytes(MOVED)))
    ).resolves.toBeNull();
  });

  it("throws any other failure, so the read is tried again", async () => {
    getDoc.mockRejectedValue(new ChainGatewayError(503, "http_503", "busy"));
    await expect(
      readIdentityContent(identityNaming(docBytes(MOVED)))
    ).rejects.toThrow("busy");
  });
});

describe("document images", () => {
  const fetchMock = jest.fn();
  const answer = (status: number, body: Uint8Array = new Uint8Array()) => ({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => String(body.length) },
    body: null,
    arrayBuffer: async () => body.slice().buffer,
  });

  beforeEach(() => {
    globalThis.fetch = fetchMock;
    mockConfig.IDENTITY_IMAGE_BASE = "https://api.example/api/identity-content";
    mockConfig.BUILT_IN_BLOCKED_CIDS = new Set();
    mockConfig.IDENTITY_BLOCK_LIST_URL = null;
  });
  afterEach(() => fetchMock.mockReset());

  it("shows an image whose bytes are the CID's, as one raw block", async () => {
    fetchMock.mockResolvedValue(answer(200, PNG));
    const image = await readContentImage(PICTURE, new Set());
    expect(image.kind).toBe("shown");
    expect(image.kind === "shown" && image.blob.type).toBe("image/png");
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.example/api/identity-content/${PICTURE.text}?format=raw`,
      expect.objectContaining({ credentials: "omit" })
    );
  });

  it("never fetches a blocked CID", async () => {
    await expect(
      readContentImage(PICTURE, new Set([PICTURE.text]))
    ).resolves.toEqual({ kind: "blocked" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows nothing of a CID 6529's service blocks", async () => {
    fetchMock.mockResolvedValue(answer(451));
    await expect(readContentImage(PICTURE, new Set())).resolves.toEqual({
      kind: "blocked",
    });
  });

  it.each([
    ["bytes that aren't the CID's", () => answer(200, PNG.slice(0, -1))],
    ["a missing image", () => answer(404)],
  ])("keeps 6529.io's image for %s", async (_, response) => {
    fetchMock.mockResolvedValue(response());
    await expect(readContentImage(PICTURE, new Set())).resolves.toEqual({
      kind: "missing",
    });
  });

  it("refuses an image that isn't PNG, JPEG, WebP or GIF, even when it is the CID's", async () => {
    const svg = new TextEncoder().encode("<svg/>");
    fetchMock.mockResolvedValue(answer(200, svg));
    await expect(
      readContentImage(contentCidOf(svg), new Set())
    ).resolves.toEqual({ kind: "missing" });
  });

  it("refuses an image over 1 MiB, even when it is the CID's", async () => {
    const big = new Uint8Array(1_048_577);
    big.set(PNG);
    fetchMock.mockResolvedValue(answer(200, big));
    await expect(
      readContentImage(contentCidOf(big), new Set())
    ).resolves.toEqual({ kind: "missing" });
  });

  it("reads no image while 6529's service isn't set", async () => {
    mockConfig.IDENTITY_IMAGE_BASE = null;
    await expect(readContentImage(PICTURE, new Set())).resolves.toEqual({
      kind: "missing",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the built-in block list until 6529's list is served", async () => {
    mockConfig.BUILT_IN_BLOCKED_CIDS = new Set([BANNER.text]);
    await expect(readBlockedCids()).resolves.toEqual(new Set([BANNER.text]));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("adds 6529's block list once it is served, and shows no image while it can't be read", async () => {
    mockConfig.IDENTITY_BLOCK_LIST_URL =
      "https://api.example/api/identity-content/blocks";
    mockConfig.BUILT_IN_BLOCKED_CIDS = new Set([BANNER.text]);
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ cids: [PICTURE.text, 7] }),
    });
    await expect(readBlockedCids()).resolves.toEqual(
      new Set([BANNER.text, PICTURE.text])
    );
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503 });
    await expect(readBlockedCids()).rejects.toThrow("503");
  });
});
