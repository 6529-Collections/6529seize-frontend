import { fetchPublicWaveDrop } from "@/app/waves/public-wave-drop.server";
jest.mock("@/app/waves/public-wave-drop.server", () => ({
  fetchPublicWaveDrop: jest.fn().mockResolvedValue(null),
}));
import { redirect } from "next/navigation";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import { renderWavesPageContent } from "@/app/waves/waves-page.shared";
import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import type { PublicWaveFeedResult } from "@/app/waves/public-wave-feed.server";

const mockFetchServerWaveFeedSeed = jest.fn();
const mockFetchPublicWaveFeed = jest.fn();

jest.mock("next/navigation", () => ({
  redirect: jest.fn(),
}));

jest.mock("@/helpers/server.app.helpers", () => ({
  getAppCommonHeaders: jest.fn().mockResolvedValue({ "x-test": "1" }),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(),
}));

jest.mock("@/app/waves/wave-feed-seed.server", () => ({
  fetchServerWaveFeedSeed: (...args: unknown[]) =>
    mockFetchServerWaveFeedSeed(...args),
}));

jest.mock("@/app/waves/public-wave-feed.server", () => ({
  readPublicWaveFeed: jest.fn().mockResolvedValue({ drops: [] }),
  fetchPublicWaveFeed: (...args: unknown[]) => mockFetchPublicWaveFeed(...args),
}));

jest.mock("@/components/waves/PublicWaveFeed", () => ({
  __esModule: true,
  default: ({
    feed,
  }: {
    readonly feed: Extract<PublicWaveFeedResult, { ok: true }>;
  }) => <div data-testid="public-wave-feed">{feed.waveName}</div>,
}));

jest.mock("@/components/waves/WaveServerFeedSeed", () => ({
  __esModule: true,
  default: () => null,
  WaveServerFeedSeedGate: ({ children }: any) => children,
}));

jest.mock("@/components/waves/WavesView", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/components/waves/ChainWaveIdRedirect", () => ({
  __esModule: true,
  default: ({ chainId }: { readonly chainId: string }) => (
    <div data-testid="chain-wave-id-redirect">{chainId}</div>
  ),
}));

jest.mock("@/components/waves/PublicWaveFeedGate", () => ({
  __esModule: true,
  default: ({ fallback }: { readonly fallback?: ReactNode }) => (
    <div data-testid="waves-page-client">{fallback}</div>
  ),
}));

const makeWave = (
  isDirectMessage: boolean,
  visibilityGroupId: string | null = null
) => ({
  id: isDirectMessage ? "dm-wave" : "regular-wave",
  name: isDirectMessage ? "Direct message" : "Public Wave",
  author: {
    handle: "wave-author",
    primary_address: "0x0000000000000000000000000000000000000001",
  },
  created_at: 1_750_000_000_000,
  visibility: {
    scope: {
      group: visibilityGroupId ? { id: visibilityGroupId } : null,
    },
  },
  chat: {
    scope: {
      group: {
        is_direct_message: isDirectMessage,
      },
    },
  },
});

describe("renderWavesPageContent route family redirects", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFetchServerWaveFeedSeed.mockResolvedValue({
      ok: false,
      waveId: "regular-wave",
    });
    mockFetchPublicWaveFeed.mockResolvedValue({
      ok: false,
      waveId: "regular-wave",
    });
    jest.mocked(redirect).mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("redirects DM waves from /waves to /messages", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(true));

    await expect(
      renderWavesPageContent({
        waveId: "dm-wave",
        searchParams: { drop: "drop-1", serialNo: "42" },
        routeContext: "waves",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/messages/dm-wave?drop=drop-1&serialNo=42"
    );
    expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
  });

  it("redirects non-DM waves from /messages to /waves", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false));

    await expect(
      renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { drop: "drop-1", divider: "7" },
        routeContext: "messages",
      })
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(redirect).toHaveBeenCalledWith(
      "/waves/regular-wave?drop=drop-1&divider=7"
    );
    expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
  });

  describe("chain id URLs", () => {
    const CHAIN_ID =
      "0x003e385713024eded2c39c1e3876d18acf6a05de935ea5a44215d1b930b77955";

    it.each([
      {
        routeContext: "waves" as const,
        isDirectMessage: false,
        destination: "/waves/regular-wave?drop=drop-1&serialNo=42",
      },
      {
        routeContext: "messages" as const,
        isDirectMessage: true,
        destination: "/messages/dm-wave?drop=drop-1&serialNo=42",
      },
      // A DM's chain id on /waves goes straight to /messages.
      {
        routeContext: "waves" as const,
        isDirectMessage: true,
        destination: "/messages/dm-wave?drop=drop-1&serialNo=42",
      },
    ])(
      "redirects $routeContext/<chain id> to $destination before seeding",
      async ({ routeContext, isDirectMessage, destination }) => {
        (commonApiFetch as jest.Mock).mockResolvedValue(
          makeWave(isDirectMessage)
        );

        await expect(
          renderWavesPageContent({
            waveId: CHAIN_ID,
            searchParams: { drop: "drop-1", serialNo: "42" },
            routeContext,
          })
        ).rejects.toThrow("NEXT_REDIRECT");

        expect(commonApiFetch).toHaveBeenCalledWith(
          expect.objectContaining({ endpoint: `waves/${CHAIN_ID}` })
        );
        expect(redirect).toHaveBeenCalledTimes(1);
        expect(redirect).toHaveBeenCalledWith(destination);
        expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
        expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
      }
    );

    it("renders a native wave, whose id is its chain id, in place", async () => {
      (commonApiFetch as jest.Mock).mockResolvedValue({
        ...makeWave(false),
        id: CHAIN_ID,
      });

      render(
        await renderWavesPageContent({
          waveId: CHAIN_ID,
          searchParams: {},
          routeContext: "waves",
        })
      );

      expect(redirect).not.toHaveBeenCalled();
      expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(
        CHAIN_ID,
        expect.any(Promise)
      );
      expect(
        screen.queryByTestId("chain-wave-id-redirect")
      ).not.toBeInTheDocument();
    });

    it("leaves the redirect to the client when the server lookup fails", async () => {
      (commonApiFetch as jest.Mock).mockRejectedValue(new Error("503"));

      render(
        await renderWavesPageContent({
          waveId: CHAIN_ID,
          searchParams: {},
          routeContext: "waves",
        })
      );

      expect(redirect).not.toHaveBeenCalled();
      expect(mockFetchServerWaveFeedSeed).not.toHaveBeenCalled();
      expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
      expect(screen.getByTestId("chain-wave-id-redirect")).toHaveTextContent(
        CHAIN_ID
      );
    });

    it("sends an upper-case wave id to the id the API returns", async () => {
      (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false));

      await expect(
        renderWavesPageContent({
          waveId: "REGULAR-WAVE",
          searchParams: {},
          routeContext: "waves",
        })
      ).rejects.toThrow("NEXT_REDIRECT");

      expect(redirect).toHaveBeenCalledWith("/waves/regular-wave");
    });
  });

  it("passes a server-rendered anonymous slot to public Wave detail routes", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false));
    mockFetchPublicWaveFeed.mockResolvedValue({
      ok: true,
      waveId: "regular-wave",
      waveName: "Public Wave",
      hasMore: false,
      items: [
        {
          id: "drop-1",
          serialNo: 1,
          createdAt: 1_750_000_000_000,
          authorLabel: "artist",
          title: "Public drop",
          excerpt: "Public content",
          href: "/waves/regular-wave?drop=drop-1",
        },
      ],
    });

    const page = await renderWavesPageContent({
      waveId: "regular-wave",
      searchParams: {},
      routeContext: "waves",
    });
    await act(async () => {
      render(page);
    });

    expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(
      "regular-wave",
      expect.any(Promise)
    );
    expect(await screen.findByTestId("public-wave-feed")).toHaveTextContent(
      "Public Wave"
    );
    expect(screen.getByTestId("waves-page-client")).toContainElement(
      screen.getByTestId("public-wave-feed")
    );
  });

  it("does not request anonymous content for private Wave details", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(
      makeWave(false, "private-group")
    );

    const page = await renderWavesPageContent({
      waveId: "regular-wave",
      searchParams: {},
      routeContext: "waves",
    });
    render(page);

    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
    expect(screen.queryByTestId("public-wave-feed")).not.toBeInTheDocument();
  });

  it("does not request anonymous content for direct messages", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(true));

    const page = await renderWavesPageContent({
      waveId: "dm-wave",
      searchParams: {},
      routeContext: "messages",
    });
    render(page);

    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
    expect(screen.queryByTestId("public-wave-feed")).not.toBeInTheDocument();
  });

  it.each([
    {
      label: "empty",
      result: {
        ok: true,
        waveId: "regular-wave",
        waveName: "Public Wave",
        hasMore: false,
        items: [],
      },
    },
    {
      label: "unavailable",
      result: { ok: false, waveId: "regular-wave" },
    },
  ])("emits no public fallback for an $label result", async ({ result }) => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false));
    mockFetchPublicWaveFeed.mockResolvedValue(result);

    const page = await renderWavesPageContent({
      waveId: "regular-wave",
      searchParams: {},
      routeContext: "waves",
    });
    render(page);

    expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(
      "regular-wave",
      expect.any(Promise)
    );
    expect(screen.queryByTestId("public-wave-feed")).not.toBeInTheDocument();
  });
});

describe("selected drop server preview", () => {
  const selectedDrop = {
    id: "old-drop",
    waveId: "regular-wave",
    waveName: "Public Wave",
    author: "selected-author",
    title: "Selected old post",
    serialNo: 42,
    publishedAt: "2025-06-15T15:06:40.000Z",
    href: "/waves/regular-wave?drop=old-drop",
    hasMoreParts: false,
    parts: [
      { partNo: 1, text: "Content outside the latest ten posts", media: [] },
    ],
  };
  beforeEach(() => {
    jest.clearAllMocks();
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false));
    (fetchPublicWaveDrop as jest.Mock).mockResolvedValue(selectedDrop);
    mockFetchServerWaveFeedSeed.mockResolvedValue({ ok: false });
  });

  it.each([undefined, "7"])(
    "renders the selected post regardless of divider %s",
    async (divider) => {
      render(
        await renderWavesPageContent({
          waveId: "regular-wave",
          searchParams: { drop: "old-drop", ...(divider ? { divider } : {}) },
        })
      );
      expect(fetchPublicWaveDrop).toHaveBeenCalledWith("regular-wave", {
        key: "drop",
        value: "old-drop",
      });
      expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
      expect(
        screen.getByText("Content outside the latest ten posts")
      ).toBeInTheDocument();
      expect(screen.getByText("selected-author")).toBeInTheDocument();
    }
  );

  it("keeps divider-only links on the recent feed", async () => {
    mockFetchPublicWaveFeed.mockResolvedValue({ ok: false });
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { divider: "42" },
      })
    );
    expect(fetchPublicWaveDrop).not.toHaveBeenCalled();
    expect(mockFetchPublicWaveFeed).toHaveBeenCalledWith(
      "regular-wave",
      expect.any(Promise)
    );
  });

  it.each([
    [undefined, "fr-FR", "Publié le 15 juin 2025 (UTC)"],
    ["ja-JP", "fr-FR", "Publié le 15 juin 2025 (UTC)"],
    ["en-US", "en-US", "Published Jun 15, 2025 (UTC)"],
  ] as const)(
    "respects the display language unless a supported override is present (%s)",
    async (locale, expectedLanguage, publication) => {
      await loadLocaleMessages("fr-FR");
      try {
        act(() => setLanguagePreference("fr-FR"));
        render(
          await renderWavesPageContent({
            waveId: "regular-wave",
            searchParams: { drop: "old-drop", ...(locale ? { locale } : {}) },
          })
        );
        expect(
          screen.getByRole("region", { name: "Public Wave" })
        ).toHaveAttribute("lang", expectedLanguage);
        expect(screen.getByText(publication)).toBeVisible();
        expect(
          screen.getByRole("link", { name: selectedDrop.title })
        ).toHaveAttribute("href", selectedDrop.href);
      } finally {
        act(() => setLanguagePreference(null));
      }
    }
  );

  it("uses the requested locale for the selected preview publication day", async () => {
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { drop: "old-drop", locale: "fr-FR" },
      })
    );
    expect(
      screen.getByText("Publié le 15 juin 2025 (UTC)")
    ).toBeInTheDocument();
  });

  it("uses the same serialNo precedence as metadata and canonical generation", async () => {
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { serialNo: "42", drop: "old-drop" },
      })
    );
    expect(fetchPublicWaveDrop).toHaveBeenCalledWith("regular-wave", {
      key: "serialNo",
      value: "42",
    });
  });

  it("does not substitute unrelated recent posts when the selected drop is unavailable", async () => {
    (fetchPublicWaveDrop as jest.Mock).mockResolvedValue(null);
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { drop: "missing" },
      })
    );
    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
    expect(screen.queryByRole("article")).not.toBeInTheDocument();
  });

  it("does not request a selected preview for private waves", async () => {
    (commonApiFetch as jest.Mock).mockResolvedValue(makeWave(false, "members"));
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { drop: "private" },
      })
    );
    expect(fetchPublicWaveDrop).not.toHaveBeenCalled();
  });

  it("preserves the client-navigation preview opt-out", async () => {
    render(
      await renderWavesPageContent({
        waveId: "regular-wave",
        searchParams: { drop: "old-drop" },
        includePublicPreview: false,
      })
    );
    expect(fetchPublicWaveDrop).not.toHaveBeenCalled();
    expect(mockFetchPublicWaveFeed).not.toHaveBeenCalled();
  });
});
