import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  useHeaderContent,
  useIdentityContent,
} from "@/components/user/identity-page/useIdentityContent";
import { useChainIdentityOf } from "@/components/user/identity-page/useIdentityChain";
import { contentCidOf } from "@/lib/identity-content/contentCid";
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
    version: 1,
    updatedHeight: 212,
  },
};
const MOVED: IdentityContent = {
  about: "Collecting light, one block at a time.",
  picture: null,
  bannerImage: null,
  bannerColors: ["#1f3a8a", "#0f766e"],
};

function wrapper({ children }: { readonly children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

const render = () =>
  renderHook(() => useIdentityContent(apiIdentity("northlight")), {
    wrapper,
  });

describe("useIdentityContent", () => {
  beforeEach(() => {
    mockHydrated.mockReturnValue(true);
    jest.mocked(useChainIdentityOf).mockReturnValue({
      data: IDENTITY,
    } as unknown as ReturnType<typeof useChainIdentityOf>);
    jest.mocked(readIdentityContent).mockResolvedValue(MOVED);
    jest.mocked(readBlockedCids).mockResolvedValue(new Set());
    globalThis.URL.createObjectURL = jest.fn(() => "blob:checked");
    globalThis.URL.revokeObjectURL = jest.fn();
  });
  afterEach(() => jest.clearAllMocks());

  it("gives the document's About and colours, and reads no image it doesn't name", async () => {
    const { result } = render();
    await waitFor(() => expect(result.current.about).toBe(MOVED.about));
    expect(result.current.bannerColors).toEqual(["#1f3a8a", "#0f766e"]);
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
    const { result } = render();
    expect(result.current).toEqual({
      about: null,
      bannerColors: null,
      picture: null,
      bannerImage: null,
    });
    expect(readIdentityContent).not.toHaveBeenCalled();
  });

  it("reads nothing until the page has hydrated", () => {
    mockHydrated.mockReturnValue(false);
    const { result } = render();
    expect(result.current.about).toBeNull();
    expect(readIdentityContent).not.toHaveBeenCalled();
  });

  it("shows a checked picture from a blob URL, and a blocked banner as blocked", async () => {
    jest.mocked(readIdentityContent).mockResolvedValue({
      ...MOVED,
      picture: PICTURE,
      bannerImage: BANNER,
    });
    jest.mocked(readBlockedCids).mockResolvedValue(new Set([BANNER.text]));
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

  describe("useHeaderContent", () => {
    const header = (banner1: string | null, banner2: string | null) =>
      renderHook(
        () =>
          useHeaderContent(
            { ...apiIdentity("northlight"), banner1, banner2 },
            "#000000",
            "#ffffff"
          ),
        { wrapper }
      );

    it("draws the document's colours over 6529.io's", async () => {
      const { result } = header("#111111", "#222222");
      await waitFor(() => expect(result.current.about).toBe(MOVED.about));
      expect(result.current).toMatchObject({
        banner1Color: "#1f3a8a",
        banner2Color: "#0f766e",
        banner: { colors: ["#1f3a8a", "#0f766e"], image: null },
      });
    });

    it("keeps 6529.io's colours, then the defaults, without a document", () => {
      jest.mocked(useChainIdentityOf).mockReturnValue({
        data: { ...IDENTITY, profile: null },
      } as unknown as ReturnType<typeof useChainIdentityOf>);
      expect(header("#111111", null).result.current).toEqual({
        banner1Color: "#111111",
        banner2Color: "#ffffff",
        banner: null,
        about: null,
        picture: null,
      });
    });
  });
});
