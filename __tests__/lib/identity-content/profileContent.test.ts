import { createHash } from "node:crypto";
import { hexToBytes, type Hex } from "viem";
import {
  chainGateway,
  ChainGatewayError,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import { prepareProfileDoc } from "@/lib/chain-identity/profileDoc";
import { base32Encode } from "@/lib/provenance-core/cid";
import {
  EMPTY_BLOCK_LIST,
  type BlockList,
} from "@/lib/identity-content/blockList";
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
  BUILT_IN_BLOCKED_CIDS: [] as string[],
  IDENTITY_BLOCK_LIST_URL: "https://api.example/api/identity-content/blocks" as
    | string
    | null,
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
/** A block list blocking these digests by plain rules. */
const blocking = (...digests: Hex[]): BlockList => ({
  ...EMPTY_BLOCK_LIST,
  digests: new Set(digests),
});

/**
 * A document as the chain names it: by default no inner signature (4 zero
 * bytes); `sig` writes one, which readers never check.
 */
const docBytes = (
  fields: Record<string, string>,
  {
    principal = PRINCIPAL,
    version = 1,
    sig = new Uint8Array(),
  }: { principal?: Hex; version?: number; sig?: Uint8Array } = {}
) => {
  const { unsigned } = prepareProfileDoc(
    { principal, version, prev: "0x", fields: new Map(Object.entries(fields)) },
    NONCE
  );
  const out = new Uint8Array(unsigned.length + 4 + sig.length);
  out.set(unsigned);
  new DataView(out.buffer).setUint32(unsigned.length, sig.length);
  out.set(sig, unsigned.length + 4);
  return out;
};

const identityNaming = (
  bytes: Uint8Array,
  version = 1,
  updatedHeight = 212
): ChainIdentity =>
  ({
    principalId: PRINCIPAL,
    profile: {
      docCid: contentCidOf(bytes).hex,
      version,
      updatedHeight,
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

  it("keeps holder statements separate from verification and imported records", () => {
    const fields = {
      classification: "PSEUDONYM",
      "statement.SOCIAL_MEDIA_ACCOUNT.X.0": "Alice",
      "statement.SOCIAL_MEDIA_ACCOUNT.X.0.comment": "Artist",
      "statement.SOCIAL_MEDIA_VERIFICATION_POST.X.0": "Not a verification",
      "statement.CONTACT.EMAIL.1": "alice@example.com",
    };
    const details = of(fields);
    expect(details.classification).toBe("PSEUDONYM");
    expect(details.statements).toEqual([
      {
        key: "statement.SOCIAL_MEDIA_ACCOUNT.X.0",
        label: "X",
        value: "Alice",
        comment: "Artist",
      },
      {
        key: "statement.CONTACT.EMAIL.1",
        label: "EMAIL",
        value: "alice@example.com",
        comment: null,
      },
    ]);
    expect(
      contentOfDoc(
        {
          principal: PRINCIPAL,
          version: 1,
          prev: "0x",
          fields: new Map(Object.entries(fields)),
        },
        true
      ).statements
    ).toBeUndefined();
  });

  it("reads the move's document: About and colours, no picture from a URL", () => {
    expect(of(MOVED)).toEqual({
      about: MOVED.bio,
      picture: null,
      bannerImage: null,
      bannerColors: ["#1f3a8a", "#0f766e"],
      website: null,
      // 6529.io's picture stands for the URL.
      sitePicture: true,
      siteBanner: false,
      imported: false,
    });
  });

  it("reads the website only from a document the holder signed", () => {
    const fields = {
      website: "https://northlight.example",
      "statement.CONTACT.WEBSITE.0": "https://elsewhere.example",
    };
    const doc = {
      principal: PRINCIPAL,
      version: 2,
      prev: "0x" as const,
      fields: new Map(Object.entries(fields)),
    };
    expect(contentOfDoc(doc).website).toBe("https://northlight.example");
    expect(contentOfDoc(doc, true)).toMatchObject({
      website: null,
      imported: true,
    });
    expect(
      of({ "statement.CONTACT.WEBSITE.0": "https://a.example" }).website
    ).toBeNull();
  });

  it("shows at most 500 characters of About, as 6529.io's editor takes", () => {
    expect(of({ bio: "x".repeat(500) }).about).toBe("x".repeat(500));
    const long = of({ bio: `${"x".repeat(499)} ${"y".repeat(20)}` }).about;
    expect(long).toBe(`${"x".repeat(499)}…`);
    // Characters, not UTF-16 units: an emoji counts once and is never split.
    expect(of({ bio: "🌙".repeat(501) }).about).toBe(`${"🌙".repeat(500)}…`);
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
    // A colour without its pair is a gap: the defaults show, not 6529.io's.
    ["one colour", { banner1: "#1f3a8a" }, false],
    [
      "a colour and a broken one",
      { banner1: "#1f3a8a", banner2: "#0f7" },
      false,
    ],
    // Not a colour or a CID: a form not read here, so 6529.io's stands.
    ["a short colour", { banner1: "#1f3", banner2: "#0f766e" }, true],
    ["a CSS expression", { banner1: "red;x:1", banner2: "#0f766e" }, true],
  ])("draws no colours from %s", (_, fields, siteBanner) => {
    expect(of(fields)).toMatchObject({ bannerColors: null, siteBanner });
  });

  it("reads a blank About as none", () => {
    expect(of({ bio: " \n " }).about).toBeNull();
  });

  it("says where a picture or banner is named in a form not read here, and nowhere else", () => {
    expect(
      of({
        avatar: "https://pictures.example/northlight.webp",
        banner1: "https://pictures.example/banner.webp",
      })
    ).toMatchObject({ sitePicture: true, siteBanner: true });
    // Left out, or named and read: neither leaves 6529.io's own.
    expect(of({})).toMatchObject({ sitePicture: false, siteBanner: false });
    expect(
      of({ avatar: PICTURE.text, banner1: "#1f3a8a", banner2: "#0f766e" })
    ).toMatchObject({ sitePicture: false, siteBanner: false });
  });
});

describe("readIdentityContent", () => {
  const getDoc = jest.spyOn(chainGateway, "getDoc");
  const getMembership = jest.spyOn(chainGateway, "getMembership");
  beforeEach(() =>
    // The import finished at height 300.
    getMembership.mockResolvedValue({
      import: { completed: true, doneHeight: 300 },
    })
  );
  afterEach(() => {
    getDoc.mockReset();
    getMembership.mockReset();
  });

  it("reads the import's own document as imported", async () => {
    const bytes = docBytes({ ...MOVED, website: "https://northlight.example" });
    getDoc.mockResolvedValue(bytes);
    const identity = identityNaming(bytes);
    await expect(readIdentityContent(identity)).resolves.toEqual({
      about: MOVED.bio,
      picture: null,
      bannerImage: null,
      bannerColors: ["#1f3a8a", "#0f766e"],
      website: null,
      sitePicture: true,
      siteBanner: false,
      imported: true,
    });
    expect(getDoc).toHaveBeenCalledWith(identity.profile!.docCid, undefined);
  });

  it("reads a version-1 document written after the import as the holder's", async () => {
    const bytes = docBytes({ ...MOVED, website: "https://northlight.example" });
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes, 1, 301))
    ).resolves.toMatchObject({
      imported: false,
      website: "https://northlight.example",
    });
  });

  it("reads a later version as the holder's, without asking for the import's state", async () => {
    const bytes = docBytes(MOVED, { version: 2 });
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes, 2))
    ).resolves.toMatchObject({ imported: false, about: MOVED.bio });
    expect(getMembership).not.toHaveBeenCalled();
  });

  it("reads a version-1 document as imported when the import's state can't be read", async () => {
    const bytes = docBytes(MOVED);
    getDoc.mockResolvedValue(bytes);
    getMembership.mockRejectedValue(
      new ChainGatewayError(503, "http_503", "busy")
    );
    await expect(
      readIdentityContent(identityNaming(bytes, 1, 301))
    ).resolves.toMatchObject({ imported: true, website: null });
  });

  it("ignores the document's own signature: the chain's CID is the trust", async () => {
    const bytes = docBytes(MOVED, {
      version: 2,
      sig: Uint8Array.from({ length: 65 }, () => 0x0e),
    });
    getDoc.mockResolvedValue(bytes);
    await expect(
      readIdentityContent(identityNaming(bytes, 2))
    ).resolves.toMatchObject({ about: MOVED.bio });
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
  const envelope = (bytes: Uint8Array) =>
    new TextEncoder().encode(
      JSON.stringify({ data: Buffer.from(bytes).toString("base64") })
    );
  const answer = (status: number, bytes: Uint8Array = new Uint8Array()) => {
    const body = envelope(bytes);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => String(body.length) },
      body: null,
      arrayBuffer: async () => body.slice().buffer,
    };
  };

  beforeEach(() => {
    globalThis.fetch = fetchMock;
    mockConfig.IDENTITY_IMAGE_BASE = "https://api.example/api/identity-content";
    mockConfig.BUILT_IN_BLOCKED_CIDS = [];
    mockConfig.IDENTITY_BLOCK_LIST_URL =
      "https://api.example/api/identity-content/blocks";
  });
  afterEach(() => fetchMock.mockReset());

  it("shows an image whose bytes are the CID's, as one raw block", async () => {
    fetchMock.mockResolvedValue(answer(200, PNG));
    const image = await readContentImage(PICTURE, EMPTY_BLOCK_LIST);
    expect(image.kind).toBe("shown");
    expect(image.kind === "shown" && image.blob.type).toBe("image/png");
    expect(fetchMock).toHaveBeenCalledWith(
      `https://api.example/api/identity-content/${PICTURE.text}?format=base64`,
      expect.objectContaining({ credentials: "omit" })
    );
  });

  it("never fetches a blocked CID", async () => {
    await expect(
      readContentImage(PICTURE, blocking(PICTURE.digest))
    ).resolves.toEqual({ kind: "blocked" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows nothing of a CID 6529's service blocks", async () => {
    fetchMock.mockResolvedValue(answer(451));
    await expect(readContentImage(PICTURE, EMPTY_BLOCK_LIST)).resolves.toEqual({
      kind: "blocked",
    });
  });

  it.each([
    ["bytes that aren't the CID's", () => answer(200, PNG.slice(0, -1))],
    ["a missing image", () => answer(404)],
  ])("keeps 6529.io's image for %s", async (_, response) => {
    fetchMock.mockResolvedValue(response());
    await expect(readContentImage(PICTURE, EMPTY_BLOCK_LIST)).resolves.toEqual({
      kind: "missing",
    });
  });

  it("refuses an image that isn't PNG, JPEG, WebP or GIF, even when it is the CID's", async () => {
    const svg = new TextEncoder().encode("<svg/>");
    fetchMock.mockResolvedValue(answer(200, svg));
    await expect(
      readContentImage(contentCidOf(svg), EMPTY_BLOCK_LIST)
    ).resolves.toEqual({ kind: "missing" });
  });

  it("refuses an image over 1 MiB, even when it is the CID's", async () => {
    const big = new Uint8Array(1_048_577);
    big.set(PNG);
    fetchMock.mockResolvedValue(answer(200, big));
    await expect(
      readContentImage(contentCidOf(big), EMPTY_BLOCK_LIST)
    ).resolves.toEqual({ kind: "missing" });
  });

  it.each([
    ["6529's service isn't set", "IDENTITY_IMAGE_BASE"],
    ["6529's block list isn't set", "IDENTITY_BLOCK_LIST_URL"],
  ] as const)("reads no image while %s", async (_, setting) => {
    mockConfig[setting] = null;
    await expect(readContentImage(PICTURE, EMPTY_BLOCK_LIST)).resolves.toEqual({
      kind: "missing",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  /** An answer streamed in 64 KiB parts, with no content-length. */
  const streamed = (body: Uint8Array) => {
    const parts: Uint8Array[] = [];
    for (let at = 0; at < body.length; at += 65_536) {
      parts.push(body.subarray(at, at + 65_536));
    }
    const cancel = jest.fn(async () => undefined);
    return {
      cancel,
      response: {
        ok: true,
        status: 200,
        headers: { get: () => null },
        body: {
          getReader: () => ({
            read: async () => {
              const value = parts.shift();
              return value ? { done: false, value } : { done: true };
            },
            cancel,
          }),
        },
      },
    };
  };
  const pngOf = (length: number) => {
    const bytes = new Uint8Array(length);
    bytes.set(PNG);
    return bytes;
  };

  it("reads a streamed image of exactly 1 MiB with no length given", async () => {
    const exact = pngOf(1_048_576);
    fetchMock.mockResolvedValue(streamed(envelope(exact)).response);
    const image = await readContentImage(contentCidOf(exact), EMPTY_BLOCK_LIST);
    expect(image.kind).toBe("shown");
    expect(image.kind === "shown" && image.blob.size).toBe(1_048_576);
  });

  it("stops reading a streamed image at one byte over 1 MiB, with no length given", async () => {
    const over = pngOf(1_048_577);
    const { response } = streamed(envelope(over));
    fetchMock.mockResolvedValue(response);
    await expect(
      readContentImage(contentCidOf(over), EMPTY_BLOCK_LIST)
    ).resolves.toEqual({ kind: "missing" });
  });
  it("stops an oversized JSON stream before decoding", async () => {
    const { response, cancel } = streamed(
      new Uint8Array(4 * Math.ceil(1048576 / 3) + 65)
    );
    fetchMock.mockResolvedValue(response);
    await expect(readContentImage(PICTURE, EMPTY_BLOCK_LIST)).resolves.toEqual({
      kind: "missing",
    });
    expect(cancel).toHaveBeenCalled();
  });

  it("refuses an image whose declared length exceeds the JSON limit before reading it", async () => {
    const read = jest.fn();
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => String(4 * Math.ceil(1048576 / 3) + 65) },
      body: { getReader: read },
    });
    await expect(readContentImage(PICTURE, EMPTY_BLOCK_LIST)).resolves.toEqual({
      kind: "missing",
    });
    expect(read).not.toHaveBeenCalled();
  });

  const deny = (text: string) => new TextEncoder().encode(text).buffer;
  /** PICTURE's digest as a dag-pb CIDv1, as a `.deny` file may name it. */
  const PICTURE_DAG_PB = `b${base32Encode(
    Uint8Array.from([0x01, 0x70, 0x12, 0x20, ...hexToBytes(PICTURE.digest)])
  )}`;

  it("uses the built-in block list, by digest, while 6529's list isn't set", async () => {
    mockConfig.IDENTITY_BLOCK_LIST_URL = null;
    mockConfig.BUILT_IN_BLOCKED_CIDS = [BANNER.text, "not a CID"];
    await expect(readBlockedCids()).resolves.toEqual(blocking(BANNER.digest));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows a versioned list with zero blocked entries, unlike a missing response", async () => {
    const response = (status: number, body: string) => ({
      status,
      ok: status === 200,
      headers: { get: () => null },
      arrayBuffer: async () => deny(body),
    });
    for (const sequence of [1, 0]) {
      const empty = `version: 1\nname: 6529\nsequence: ${sequence}\n---\n`;
      expect(deny(empty).byteLength).toBe(38);
      fetchMock.mockResolvedValueOnce(response(200, empty));
      await expect(readBlockedCids()).resolves.toEqual(EMPTY_BLOCK_LIST);
    }
    for (const status of [200, 204, 404, 503]) {
      fetchMock.mockResolvedValueOnce(response(status, ""));
      await expect(readBlockedCids()).rejects.toThrow();
    }
  });

  it("adds 6529's .deny list, and blocks a CID it names in another codec", async () => {
    mockConfig.BUILT_IN_BLOCKED_CIDS = [BANNER.text];
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      arrayBuffer: async () =>
        deny(`version: 1\n---\n/ipfs/${PICTURE_DAG_PB} reason:copyright\n`),
    });
    const blocked = await readBlockedCids();
    expect(blocked).toEqual(blocking(BANNER.digest, PICTURE.digest));
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example/api/identity-content/blocks",
      expect.objectContaining({ credentials: "omit" })
    );
    await expect(readContentImage(PICTURE, blocked)).resolves.toEqual({
      kind: "blocked",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never fetches a picture a double hash in 6529's list names", async () => {
    // sha2-256 of the picture's raw CIDv1 text and "/": no CID in the file.
    const legacy = createHash("sha256")
      .update(`${PICTURE.text}/`)
      .digest("hex");
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: { get: () => null },
      arrayBuffer: async () => deny(`//${legacy} reason:privacy\n`),
    });
    const blocked = await readBlockedCids();
    expect(blocked.legacy).toEqual(new Set([`0x${legacy}`]));
    await expect(readContentImage(PICTURE, blocked)).resolves.toEqual({
      kind: "blocked",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["can't be read", { ok: false, status: 503 }, "503"],
    [
      "is refused whole",
      {
        ok: true,
        status: 200,
        headers: { get: () => null },
        arrayBuffer: async () => deny("version: 2\n---\n"),
      },
      "not version 1",
    ],
  ])(
    "throws while 6529's list %s, so no image shows",
    async (_, answer, message) => {
      fetchMock.mockResolvedValueOnce(answer);
      await expect(readBlockedCids()).rejects.toThrow(message);
    }
  );
});
