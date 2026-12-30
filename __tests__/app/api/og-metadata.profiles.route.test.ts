/** @jest-environment node */

const mockImageResponse = jest.fn((element, init) => ({
  element,
  init,
}));
const mockNextResponseJson = jest.fn();
const mockFonts = [
  {
    name: "Montserrat",
    data: new ArrayBuffer(8),
    weight: 400,
    style: "normal",
  },
  {
    name: "Montserrat",
    data: new ArrayBuffer(8),
    weight: 500,
    style: "normal",
  },
  {
    name: "Montserrat",
    data: new ArrayBuffer(8),
    weight: 600,
    style: "normal",
  },
  {
    name: "Montserrat",
    data: new ArrayBuffer(8),
    weight: 700,
    style: "normal",
  },
];
const mockLoadMontserratFonts = jest.fn();
const mockGetCookie = jest.fn();
const mockStagingKey = jest.fn();

jest.mock("next/headers", () => ({
  cookies: async () => ({ get: mockGetCookie }),
}));

jest.mock("next/og", () => ({
  ImageResponse: mockImageResponse,
}));

jest.mock("next/server", () => ({
  NextResponse: { json: mockNextResponseJson },
}));

jest.mock("@/config/serverEnv", () => ({
  getStagingApiKey: () => mockStagingKey(),
}));

jest.mock("@/config/env", () => ({
  publicEnv: {
    API_ENDPOINT: "https://api.test",
    BASE_ENDPOINT: "https://6529.test",
  },
}));

jest.mock("@/app/api/og-metadata/profiles/[identity]/font", () => ({
  loadMontserratFonts: mockLoadMontserratFonts,
}));

jest.mock("@/lib/identity-content/serverContent", () => ({
  readServerIdentityContentOf: jest.fn(async () => null),
}));

import { GET } from "@/app/api/og-metadata/profiles/[identity]/route";
import { readServerIdentityContentOf } from "@/lib/identity-content/serverContent";

const setServerStagingApiKey = (key: string | undefined): void => {
  mockStagingKey.mockReturnValue(key?.trim() || undefined);
};

describe("/api/og-metadata/profiles/[identity]", () => {
  beforeEach(() => {
    setServerStagingApiKey(undefined);
    mockGetCookie.mockReset();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockImageResponse.mockClear();
    mockLoadMontserratFonts.mockReset();
    mockLoadMontserratFonts.mockResolvedValue(mockFonts);
    mockNextResponseJson.mockReset();
    mockNextResponseJson.mockImplementation((body, init) => ({
      body,
      status: init?.status ?? 200,
      json: async () => body,
    }));
    globalThis.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    setServerStagingApiKey(undefined);
  });

  it("fetches profile metadata from the backend and returns an image response", async () => {
    const metadata = {
      entity_type: "PROFILE",
      entity_id: "profile-1",
      profile: {
        id: "profile-1",
        handle: "alice",
        primary_address: "0x1234567890abcdef",
        cic: -20,
        rep: 1234,
        level: 7,
        tdh: 99999,
        description: "A test profile",
        twitter_handle: "@alice",
        media: [{ url: "https://cdn.test/avatar.png" }],
        banner: {
          primary: "#112233",
          secondary: "#445566",
          media: [{ url: "https://cdn.test/banner.png" }],
        },
      },
    };
    (globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: async () => metadata,
    });

    const response = await GET(
      {
        url: "https://6529.test/api/og-metadata/profiles/alice%206529",
      } as Request,
      {
        params: Promise.resolve({ identity: "alice 6529" }),
      }
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      "https://api.test/api/og-metadata/profiles/alice%206529",
      { redirect: "error", headers: {}, next: { revalidate: 60 } }
    );
    expect(mockLoadMontserratFonts).toHaveBeenCalledTimes(1);
    expect(mockImageResponse).toHaveBeenCalledTimes(1);
    const imageOptions = mockImageResponse.mock.calls[0]?.[1];
    expect(imageOptions?.width).toBe(1200);
    expect(imageOptions?.height).toBe(630);
    expect(imageOptions?.headers).toEqual({
      "Cache-Control": "public, max-age=60, s-maxage=60",
    });
    expect(imageOptions?.fonts).toBe(mockFonts);
    expect(response).toBe(mockImageResponse.mock.results[0]?.value);
  });

  it.each([
    [undefined, undefined, {}],
    [undefined, "staging-key", { "x-6529-auth": "staging-key" }],
    [undefined, "   ", {}],
    ["access-cookie", undefined, { "x-6529-auth": "access-cookie" }],
    ["access-cookie", "staging-key", { "x-6529-auth": "access-cookie" }],
    ["   ", "staging-key", { "x-6529-auth": "staging-key" }],
    ["   ", "   ", {}],
  ])(
    "forwards available staging access and isolates authenticated images (%s, %s)",
    async (cookie, key, headers) => {
      setServerStagingApiKey(key);
      mockGetCookie.mockReturnValue(cookie ? { value: cookie } : undefined);
      (globalThis.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => ({ profile: { handle: "alice" } }),
      });

      await GET(
        { url: "https://6529.test/api/og-metadata/profiles/alice" } as Request,
        { params: Promise.resolve({ identity: "alice" }) }
      );

      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://api.test/api/og-metadata/profiles/alice",
        {
          redirect: "error",
          headers,
          ...(Object.keys(headers).length
            ? { cache: "no-store" }
            : { next: { revalidate: 60 } }),
        }
      );
      expect(mockGetCookie).toHaveBeenCalledWith("x-6529-auth");
      expect(mockImageResponse).toHaveBeenCalledTimes(1);
      expect(mockImageResponse.mock.calls[0]?.[1]?.headers).toEqual({
        "Cache-Control":
          "x-6529-auth" in headers
            ? "private, no-store"
            : "public, max-age=60, s-maxage=60",
      });
    }
  );

  it("returns 400 when the identity param is missing", async () => {
    const response = await GET(
      { url: "https://6529.test/api/og-metadata/profiles/" } as Request,
      {
        params: Promise.resolve({}),
      }
    );

    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(mockImageResponse).not.toHaveBeenCalled();
    expect(mockNextResponseJson).toHaveBeenCalledWith(
      { error: "Invalid identity. Use /api/og-metadata/profiles/<identity>." },
      { status: 400 }
    );
    expect(response.status).toBe(400);
  });

  it.each([undefined, "access-cookie"])(
    "returns a non-cacheable 404 without rendering missing metadata (%s)",
    async (cookie) => {
      mockGetCookie.mockReturnValue(cookie ? { value: cookie } : undefined);
      const readBody = jest
        .fn()
        .mockResolvedValue({ error: "Private details" });
      (globalThis.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 404,
        json: readBody,
      });

      const response = await GET(
        {
          url: "https://6529.test/api/og-metadata/profiles/missing",
        } as Request,
        { params: Promise.resolve({ identity: "missing" }) }
      );

      expect(response.status).toBe(404);
      expect(mockNextResponseJson).toHaveBeenCalledWith(
        { error: "Profile not found." },
        { status: 404, headers: { "Cache-Control": "private, no-store" } }
      );
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(globalThis.fetch).toHaveBeenCalledWith(
        "https://api.test/api/og-metadata/profiles/missing",
        {
          redirect: "error",
          headers: cookie ? { "x-6529-auth": cookie } : {},
          ...(cookie ? { cache: "no-store" } : { next: { revalidate: 60 } }),
        }
      );
      expect(readBody).not.toHaveBeenCalled();
      expect(mockLoadMontserratFonts).not.toHaveBeenCalled();
      expect(mockImageResponse).not.toHaveBeenCalled();
      expect(console.error).not.toHaveBeenCalled();
    }
  );

  it.each([401, 403, 429, 500, 502, 503])(
    "keeps backend status %s as a logged 502 without exposing content",
    async (status) => {
      const readBody = jest
        .fn()
        .mockResolvedValue({ error: "Private details" });
      (globalThis.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status,
        json: readBody,
      });

      const response = await GET(
        {
          url: "https://6529.test/api/og-metadata/profiles/unavailable",
        } as Request,
        { params: Promise.resolve({ identity: "unavailable" }) }
      );

      expect(response.status).toBe(502);
      expect(mockNextResponseJson).toHaveBeenCalledWith(
        { error: "Unable to generate profile OG metadata image." },
        { status: 502 }
      );
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
      expect(readBody).not.toHaveBeenCalled();
      expect(mockLoadMontserratFonts).not.toHaveBeenCalled();
      expect(mockImageResponse).not.toHaveBeenCalled();
      expect(console.error).toHaveBeenCalledWith(
        "Unable to generate profile OG metadata image.",
        expect.any(Error)
      );
    }
  );

  it.each(["network", "json", "null metadata", "fonts", "rendering"])(
    "keeps %s failures as logged server errors",
    async (failure) => {
      const error = new Error("Unexpected failure");
      const readBody = jest.fn().mockResolvedValue({});
      (globalThis.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: readBody,
      });
      switch (failure) {
        case "network":
          (globalThis.fetch as jest.Mock).mockRejectedValue(error);
          break;
        case "json":
          readBody.mockRejectedValue(error);
          break;
        case "null metadata":
          readBody.mockResolvedValue(null);
          break;
        case "fonts":
          mockLoadMontserratFonts.mockRejectedValue(error);
          break;
        case "rendering":
          mockImageResponse.mockImplementationOnce(() => {
            throw error;
          });
          break;
      }

      const response = await GET(
        {
          url: "https://6529.test/api/og-metadata/profiles/unavailable",
        } as Request,
        { params: Promise.resolve({ identity: "unavailable" }) }
      );

      expect(response.status).toBe(502);
      expect(mockNextResponseJson).toHaveBeenCalledWith(
        { error: "Unable to generate profile OG metadata image." },
        { status: 502 }
      );
      expect(console.error).toHaveBeenCalledWith(
        "Unable to generate profile OG metadata image.",
        expect.any(Error)
      );
    }
  );

  describe("the card where the identity has a profile document", () => {
    // Made up for the test.
    const SITE_ABOUT = "Collecting since 2021.";
    const METADATA = {
      entity_type: "PROFILE",
      entity_id: "profile-1",
      profile: {
        id: "profile-1",
        handle: "alice",
        description: SITE_ABOUT,
        media: [{ url: "https://cdn.test/avatar.png" }],
        banner: {
          primary: "#112233",
          secondary: "#445566",
          media: [{ url: "https://cdn.test/banner.png" }],
        },
      },
    };
    const IDENTITY = {
      handle: "alice",
      pfp: "https://cdn.test/avatar.png",
      banner1: "https://cdn.test/banner.png",
      banner2: null,
    };
    const SIGNED = {
      about: "Northern skies.",
      picture: null,
      bannerImage: null,
      bannerColors: ["#1f3a8a", "#0f766e"] as const,
      website: null,
      sitePicture: false,
      siteBanner: false,
      imported: false,
    };

    const drawCard = async (
      read: unknown,
      cookie?: string
    ): Promise<string> => {
      mockGetCookie.mockReturnValue(cookie ? { value: cookie } : undefined);
      (globalThis.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        json: async () => METADATA,
      });
      jest
        .mocked(readServerIdentityContentOf)
        .mockResolvedValueOnce(read as never);
      mockImageResponse.mockClear();
      await GET(
        { url: "https://6529.test/api/og-metadata/profiles/alice" } as Request,
        { params: Promise.resolve({ identity: "alice" }) }
      );
      expect(mockImageResponse).toHaveBeenCalledTimes(1);
      return JSON.stringify(mockImageResponse.mock.calls[0]?.[0]);
    };

    it("reads the identity and its document with the card's own access", async () => {
      await drawCard(null, "access-cookie");
      expect(readServerIdentityContentOf).toHaveBeenCalledWith("alice", {
        "x-6529-auth": "access-cookie",
      });
      await drawCard(null);
      expect(readServerIdentityContentOf).toHaveBeenLastCalledWith("alice", {});
    });

    it("draws a signed document's About and colours, and no 6529.io picture or banner image", async () => {
      const card = await drawCard({ profile: IDENTITY, content: SIGNED });
      expect(card).toContain(SIGNED.about);
      expect(card).toContain("#1f3a8a");
      expect(card).not.toContain(SITE_ABOUT);
      expect(card).not.toContain("avatar.png");
      expect(card).not.toContain("banner.png");
      // The metadata is the only read the card makes itself.
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    });

    it("draws the plain background for a document banner given only as an image, and the card's own colours for a cleared one", async () => {
      const imageOnly = await drawCard({
        profile: IDENTITY,
        content: {
          ...SIGNED,
          bannerColors: null,
          bannerImage: { text: "bafy-made-up" },
        },
      });
      expect(imageOnly).toContain(
        "linear-gradient(45deg, #131316 0%, #131316 100%)"
      );
      expect(imageOnly).not.toContain("banner.png");
      expect(imageOnly).not.toContain("bafy-made-up");
      const cleared = await drawCard({
        profile: IDENTITY,
        content: { ...SIGNED, bannerColors: null },
      });
      expect(cleared).toContain("hsl(");
      expect(cleared).not.toContain("#112233");
      expect(cleared).not.toContain("banner.png");
    });

    it("draws no 6529.io About for a signed document without one", async () => {
      const card = await drawCard({
        profile: IDENTITY,
        content: { ...SIGNED, about: null },
      });
      expect(card).not.toContain(SITE_ABOUT);
    });

    it("keeps 6529.io's values over the import's own document", async () => {
      const card = await drawCard({
        profile: IDENTITY,
        content: { ...SIGNED, imported: true },
      });
      expect(card).toContain(SITE_ABOUT);
      expect(card).toContain("avatar.png");
      expect(card).toContain("banner.png");
      expect(card).not.toContain(SIGNED.about);
    });

    it.each([
      ["no document", { profile: IDENTITY, content: null }],
      ["a failed read", null],
    ])("draws 6529.io's card for %s", async (_case, read) => {
      const card = await drawCard(read);
      expect(card).toContain(SITE_ABOUT);
      expect(card).toContain("avatar.png");
      expect(card).toContain("banner.png");
    });
  });
});
