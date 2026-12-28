import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  useHeaderContent,
  useIdentityContent,
  type SiteValues,
} from "@/components/user/identity-page/useIdentityContent";
import { useChainIdentityOf } from "@/components/user/identity-page/useIdentityChain";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { EMPTY_BLOCK_LIST } from "@/lib/identity-content/blockList";
import { contentCidOf } from "@/lib/identity-content/contentCid";
import {
  drawnContentOf,
  headerContentOf,
} from "@/lib/identity-content/headerContent";
import {
  readBlockedCids,
  readContentImage,
  readIdentityContent,
  type IdentityContent,
} from "@/lib/identity-content/profileContent";
import { apiIdentity, chainIdentity } from "./identityPageTestFixture";

const mockHydrated = jest.fn(() => true);
jest.mock("@/hooks/useHasHydrated", () => ({
  useHasHydrated: () => mockHydrated(),
}));
jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  readsChain: jest.fn(() => true),
  useChainIdentityOf: jest.fn(),
}));
jest.mock("@/lib/identity-content/profileContent", () => ({
  readIdentityContent: jest.fn(),
  readBlockedCids: jest.fn(),
  readContentImage: jest.fn(),
}));

// Made up for the test, like the rest of northlight.
const PICTURE = contentCidOf(new TextEncoder().encode("picture"));
const BANNER = contentCidOf(new TextEncoder().encode("banner"));
const IDENTITY = {
  ...chainIdentity("northlight"),
  profile: {
    docCid: contentCidOf(new TextEncoder().encode("document")).hex,
    version: 2,
    updatedHeight: 212,
  },
};
/** A document the holder signed. */
const SIGNED: IdentityContent = {
  about: "Collecting light, one block at a time.",
  picture: null,
  bannerImage: null,
  bannerColors: ["#1f3a8a", "#0f766e"],
  website: "https://northlight.example",
  sitePicture: false,
  siteBanner: false,
  imported: false,
};
/** A document the holder signed with every part left out. */
const CLEARED: IdentityContent = {
  ...SIGNED,
  about: null,
  bannerColors: null,
  website: null,
};
/** The import's own version-1 document. */
const IMPORTED: IdentityContent = { ...SIGNED, website: null, imported: true };

function wrapper({ children }: { readonly children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const render = (initial: IdentityContent | null = null) =>
  renderHook(() => useIdentityContent(apiIdentity("northlight"), initial), {
    wrapper,
  });

const NOTHING = { content: null, picture: null, bannerImage: null };

beforeEach(() => {
  mockHydrated.mockReturnValue(true);
  jest.mocked(useChainIdentityOf).mockReturnValue({
    data: IDENTITY,
  } as unknown as ReturnType<typeof useChainIdentityOf>);
  jest.mocked(readIdentityContent).mockResolvedValue(SIGNED);
  jest.mocked(readBlockedCids).mockResolvedValue(EMPTY_BLOCK_LIST);
  globalThis.URL.createObjectURL = jest.fn(() => "blob:checked");
  globalThis.URL.revokeObjectURL = jest.fn();
});
afterEach(() => jest.clearAllMocks());

describe("useIdentityContent", () => {
  it("gives the document, and reads no image it doesn't name", async () => {
    const { result } = render();
    expect(result.current.isResolved).toBe(false);
    await waitFor(() => expect(result.current.content).toEqual(SIGNED));
    expect(result.current.isResolved).toBe(true);
    expect(result.current.picture).toBeNull();
    expect(result.current.bannerImage).toBeNull();
    expect(readIdentityContent).toHaveBeenCalledWith(
      IDENTITY,
      expect.anything()
    );
    expect(readBlockedCids).not.toHaveBeenCalled();
    expect(readContentImage).not.toHaveBeenCalled();
  });

  it("gives nothing, so 6529.io's values stay, when the chain names no document", () => {
    jest.mocked(useChainIdentityOf).mockReturnValue({
      data: { ...IDENTITY, profile: null },
    } as unknown as ReturnType<typeof useChainIdentityOf>);
    expect(render(SIGNED).result.current).toEqual({
      ...NOTHING,
      isResolved: true,
    });
    expect(readIdentityContent).not.toHaveBeenCalled();
  });

  it("gives the server's read until the page has hydrated, and reads nothing", () => {
    mockHydrated.mockReturnValue(false);
    expect(render().result.current.content).toBeNull();
    expect(render(SIGNED).result.current.content).toEqual(SIGNED);
    expect(readIdentityContent).not.toHaveBeenCalled();
    expect(readBlockedCids).not.toHaveBeenCalled();
  });

  it("keeps the server's read, or nothing, while its own document read fails", async () => {
    jest
      .mocked(readIdentityContent)
      .mockRejectedValue(new Error("The gateway is busy."));
    const fromServer = render(SIGNED);
    const alone = render();
    await waitFor(() => expect(readIdentityContent).toHaveBeenCalledTimes(2));
    expect(fromServer.result.current.content).toEqual(SIGNED);
    await waitFor(() => expect(alone.result.current.readFailure).toBeDefined());
    expect(alone.result.current).toMatchObject({
      ...NOTHING,
      isResolved: false,
    });
    jest.mocked(readIdentityContent).mockResolvedValue(SIGNED);
    await act(async () => {
      await alone.result.current.readFailure!.retry();
    });
    await waitFor(() => expect(alone.result.current.content).toEqual(SIGNED));
    expect(alone.result.current.readFailure).toBeUndefined();
    expect(alone.result.current.isResolved).toBe(true);
  });

  it("can retry a missing named document without treating it as empty", async () => {
    jest.mocked(readIdentityContent).mockResolvedValue(null);
    const { result } = render();
    await waitFor(() => expect(result.current.readFailure).toBeDefined());
    expect(result.current.isResolved).toBe(false);
    expect(result.current.readFailure?.retry).toEqual(expect.any(Function));
  });

  it("retries the identity query when it fails before a document is available", () => {
    const refetch = jest.fn();
    jest.mocked(useChainIdentityOf).mockReturnValue({
      isEnabled: true,
      isError: true,
      isSuccess: false,
      isFetching: false,
      refetch,
    } as unknown as ReturnType<typeof useChainIdentityOf>);
    const { result } = render();
    expect(result.current.isResolved).toBe(false);
    expect(result.current.readFailure?.retry).toBe(refetch);
    expect(readIdentityContent).not.toHaveBeenCalled();
  });

  it("shows a checked picture from a blob URL, and a blocked banner as blocked", async () => {
    jest.mocked(readIdentityContent).mockResolvedValue({
      ...SIGNED,
      picture: PICTURE,
      bannerImage: BANNER,
    });
    jest.mocked(readBlockedCids).mockResolvedValue({
      ...EMPTY_BLOCK_LIST,
      digests: new Set([BANNER.digest]),
    });
    jest
      .mocked(readContentImage)
      .mockImplementation(async (cid) =>
        cid.text === PICTURE.text
          ? { kind: "shown", blob: new Blob(["png"], { type: "image/png" }) }
          : { kind: "missing" }
      );
    const { result } = render();
    await waitFor(() =>
      expect(result.current.picture).toEqual({
        kind: "shown",
        src: "blob:checked",
      })
    );
    expect(result.current.bannerImage).toEqual({ kind: "blocked" });
    // A blocked CID is never fetched.
    expect(readContentImage).not.toHaveBeenCalledWith(
      BANNER,
      expect.anything(),
      expect.anything()
    );
  });

  it("reads no image while the block list can't be read", async () => {
    jest.mocked(readIdentityContent).mockResolvedValue({
      ...SIGNED,
      picture: PICTURE,
      bannerImage: BANNER,
    });
    jest
      .mocked(readBlockedCids)
      .mockRejectedValue(new Error("The block list answered 503."));
    const { result } = render();
    await waitFor(() => expect(readBlockedCids).toHaveBeenCalled());
    await waitFor(() =>
      expect(result.current.content?.picture).toEqual(PICTURE)
    );
    expect(result.current.picture).toBeNull();
    expect(result.current.bannerImage).toBeNull();
    expect(readContentImage).not.toHaveBeenCalled();
  });
});

describe("headerContentOf", () => {
  const SITE: SiteValues = {
    defaultBanner1: "#000000",
    defaultBanner2: "#ffffff",
    hasAbout: true,
    website: "https://site.example",
  };
  const site = (values: Partial<SiteValues> = {}) => ({ ...SITE, ...values });
  const profile = (values: Partial<ApiIdentity> = {}): ApiIdentity => ({
    ...apiIdentity("northlight"),
    banner1: "#111111",
    banner2: "#222222",
    pfp: "https://pictures.example/northlight.webp",
    ...values,
  });
  const shown = { kind: "shown", src: "blob:checked" } as const;
  const doc = (content: IdentityContent | null) => ({
    content,
    picture: shown,
    bannerImage: null,
  });

  it("lets a document the holder signed win, field by field", () => {
    expect(
      headerContentOf(profile(), site(), doc({ ...SIGNED, picture: PICTURE }))
    ).toEqual({
      banner1Color: "#1f3a8a",
      banner2Color: "#0f766e",
      banner: { colors: ["#1f3a8a", "#0f766e"], image: null },
      about: SIGNED.about,
      showAbout: true,
      picture: shown,
      website: "https://northlight.example",
    });
  });

  it("keeps 6529.io's values over the import's document wherever 6529.io has them", () => {
    expect(headerContentOf(profile(), site(), doc(IMPORTED))).toEqual({
      banner1Color: "#111111",
      banner2Color: "#222222",
      banner: null,
      about: null,
      showAbout: true,
      picture: null,
      website: "https://site.example",
    });
  });

  it("fills only what 6529.io lacks from the import's document", () => {
    expect(
      headerContentOf(
        profile({ banner1: null, banner2: null, pfp: null }),
        site({ hasAbout: false, website: null }),
        doc(IMPORTED)
      )
    ).toEqual({
      banner1Color: "#1f3a8a",
      banner2Color: "#0f766e",
      banner: { colors: ["#1f3a8a", "#0f766e"], image: null },
      about: IMPORTED.about,
      showAbout: true,
      picture: shown,
      // The website is read only from a document the holder signed.
      website: null,
    });
  });

  it("keeps 6529.io's values, then the defaults, without a document", () => {
    expect(
      headerContentOf(
        profile({ banner2: null }),
        site({ hasAbout: false, website: null }),
        NOTHING
      )
    ).toEqual({
      banner1Color: "#111111",
      banner2Color: "#ffffff",
      banner: null,
      about: null,
      showAbout: false,
      picture: null,
      website: null,
    });
  });

  it("shows nothing of 6529.io's for what a signed document leaves out", () => {
    expect(headerContentOf(profile(), site(), doc(CLEARED))).toEqual({
      // The defaults, not 6529.io's banner colours or image.
      banner1Color: "#000000",
      banner2Color: "#ffffff",
      banner: { colors: ["#000000", "#ffffff"], image: null },
      // The holder cleared the About: none shows, not 6529.io's.
      about: null,
      showAbout: false,
      picture: { kind: "none" },
      website: null,
    });
  });

  it("keeps 6529.io's picture and banner where a signed document names them in a form not read here", () => {
    const header = headerContentOf(
      profile(),
      site(),
      doc({ ...CLEARED, sitePicture: true, siteBanner: true })
    );
    expect(header).toMatchObject({
      banner1Color: "#111111",
      banner2Color: "#222222",
      banner: null,
      picture: null,
      about: null,
      website: null,
    });
  });

  it("shows 6529.io's picture until a signed document's own is read", () => {
    expect(
      headerContentOf(profile(), site(), {
        ...doc({ ...CLEARED, picture: PICTURE }),
        picture: null,
      }).picture
    ).toBeNull();
  });

  it("reads the hook's document into the header", async () => {
    const { result } = renderHook(
      () => useHeaderContent(profile(), site(), null),
      { wrapper }
    );
    await waitFor(() => expect(result.current.about).toBe(SIGNED.about));
    expect(result.current.website).toBe("https://northlight.example");
  });
});

describe("drawnContentOf", () => {
  const SITE_ABOUT = "Collecting since 2021.";
  const profile = (values: Partial<ApiIdentity> = {}): ApiIdentity => ({
    ...apiIdentity("northlight"),
    banner1: "#111111",
    banner2: "#222222",
    pfp: "https://pictures.example/northlight.webp",
    ...values,
  });
  const BARE = { pfp: null, banner1: null, banner2: null };

  it("shows 6529.io's values where there is no document", () => {
    expect(drawnContentOf(profile(), SITE_ABOUT, null)).toEqual({
      about: SITE_ABOUT,
      sitePicture: true,
      banner: { kind: "site" },
    });
  });

  it("shows a signed document's About and colours, and no 6529.io picture", () => {
    expect(
      drawnContentOf(profile(), SITE_ABOUT, { ...SIGNED, picture: PICTURE })
    ).toEqual({
      about: SIGNED.about,
      sitePicture: false,
      banner: { kind: "document", colors: ["#1f3a8a", "#0f766e"] },
    });
  });

  it("shows nothing of 6529.io's for a signed document that leaves all out", () => {
    expect(drawnContentOf(profile(), SITE_ABOUT, CLEARED)).toEqual({
      about: null,
      sitePicture: false,
      banner: { kind: "default" },
    });
  });

  it("keeps 6529.io's picture and banner where a signed document names them in a form not read", () => {
    expect(
      drawnContentOf(profile(), SITE_ABOUT, {
        ...CLEARED,
        sitePicture: true,
        siteBanner: true,
      })
    ).toEqual({ about: null, sitePicture: true, banner: { kind: "site" } });
  });

  it("draws no colours for a banner the document gives only as an image", () => {
    expect(
      drawnContentOf(profile(), SITE_ABOUT, {
        ...SIGNED,
        bannerImage: BANNER,
        bannerColors: null,
      }).banner
    ).toEqual({ kind: "document", colors: null });
  });

  it("keeps 6529.io's values over the import's own document", () => {
    expect(
      drawnContentOf(profile(), SITE_ABOUT, { ...IMPORTED, picture: PICTURE })
    ).toEqual({
      about: SITE_ABOUT,
      sitePicture: true,
      banner: { kind: "site" },
    });
  });

  it("fills from the import's document only what 6529.io lacks", () => {
    expect(
      drawnContentOf(profile(BARE), null, { ...IMPORTED, picture: PICTURE })
    ).toEqual({
      about: IMPORTED.about,
      sitePicture: false,
      banner: { kind: "document", colors: ["#1f3a8a", "#0f766e"] },
    });
  });

  it("keeps the header's own picture where neither 6529.io nor the import's document has one", () => {
    expect(
      drawnContentOf(profile(BARE), null, { ...IMPORTED, picture: null })
        .sitePicture
    ).toBe(true);
  });
});
