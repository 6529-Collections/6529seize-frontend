import { loadLocaleMessages, t } from "@/i18n/messages";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MobileDiscoverWaves } from "@/components/waves/discovery/MobileDiscoverWaves";
import { DiscoverActivityClock } from "@/components/home/explore-waves/DiscoverActivity";
import { ExploreWaveCard } from "@/components/home/explore-waves/ExploreWaveCard";
import { setDisplayTimeZoneOverride } from "@/lib/display-time-zone/displayTimeZoneStore";
import type { ImgHTMLAttributes, ReactNode } from "react";
import type { SidebarWave } from "@/types/waves.types";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { getWaveCardTint } from "@/components/home/explore-waves/getWaveCardTint";
import { PROD_MEDIA_ORIGIN } from "@/lib/media/first-party-media";

jest.mock("@/components/home/explore-waves/getWaveCardTint");
const mockNextMint = jest.fn();
jest.mock("@/hooks/useNextMintDrop", () => ({
  useNextMintDrop: (options: unknown) => mockNextMint(options),
}));
let mockSettingsLoaded = true;
jest.mock("@/contexts/SeizeSettingsContext", () => ({
  useSeizeSettings: () => ({
    isLoaded: mockSettingsLoaded,
    seizeSettings: { memes_wave_id: "main" },
  }),
}));

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: ImgHTMLAttributes<HTMLImageElement>) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" {...props} />
  ),
}));

const mockContentDisplay = jest.fn();

jest.mock("@/components/waves/drops/ContentDisplay", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockContentDisplay(props);
    return <div data-testid="content-display" />;
  },
}));

jest.mock("@/helpers/Helpers", () => ({
  getRandomColorWithSeed: jest.fn(() => "#123456"),
}));

describe("ExploreWaveCard", () => {
  beforeEach(() => {
    mockSettingsLoaded = true;
    jest.clearAllMocks();
    mockContentDisplay.mockClear();
    jest.useFakeTimers({ now: 122_000 });
  });

  afterEach(() => {
    act(() => setDisplayTimeZoneOverride(null));
    jest.useRealTimers();
  });

  it("updates only the recent time and preserves full desktop counts and Wave links", () => {
    const wave = createWave({
      latestDropTimestamp: Date.now() - 599_000,
      totalDropsCount: 104390,
      waveRep: { total_rep: 2100001 } as SidebarWave["waveRep"],
    });
    render(
      <DiscoverActivityClock waves={[wave]}>
        <ExploreWaveCard wave={wave} artworkOverlay />
      </DiscoverActivityClock>
    );
    const card = screen.getByRole("link");
    expect(card).toHaveTextContent("+2,100,001");
    expect(card).toHaveTextContent("104,390 drops");
    expect(card.querySelector("time")).toHaveTextContent("9m ago");
    const renders = mockContentDisplay.mock.calls.length;
    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(card.querySelector("time")).toBeNull();
    expect(card).toHaveTextContent("10m ago · 104,390 drops");
    expect(mockContentDisplay).toHaveBeenCalledTimes(renders);
  });

  it.each([
    [
      "https://6529.io/waves/da16201a-f4d0-40cf-b888-9f3a4a86a894?serialNo=1518681",
      "6529.io · Drop #1518681",
    ],
    ["https://media3.giphy.com/media/xyz/giphy.gif", "GIF · media3.giphy.com"],
  ])(
    "labels a standalone %s without linking away from the Wave",
    (contents, label) => {
      const wave = createWave({ descriptionDrop: { contents, media: [] } });
      render(<ExploreWaveCard wave={wave} artworkOverlay />);
      expect(screen.getByTitle(contents)).toHaveTextContent(label);
      expect(
        screen.getByTitle(contents).querySelector('bdi[dir="ltr"]')
      ).toHaveTextContent(new URL(contents).hostname);
      expect(screen.getByRole("link")).toHaveAttribute("href", "/waves/wave-1");
    }
  );

  it("keeps malformed standalone URLs as plain previews", () => {
    const contents = "https://[broken";
    const wave = createWave({ descriptionDrop: { contents, media: [] } });
    render(<ExploreWaveCard wave={wave} artworkOverlay />);
    expect(screen.getByTestId("content-display")).toBeInTheDocument();
    expect(screen.getByRole("link")).toHaveAttribute("href", "/waves/wave-1");
  });

  it("localizes activity and Drop counts while preserving the Wave name and destination", async () => {
    const locale = "de-DE";
    await loadLocaleMessages(locale);
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue([locale]);
    try {
      const wave = createWave({ name: "Summer 2026", totalDropsCount: 12345 });
      const { rerender } = render(<ExploreWaveCard wave={wave} />);
      const name = t(locale, "waves.explore.card.viewAriaLabel", {
        waveName: wave.name,
      });
      expect(screen.getByRole("link", { name })).toHaveAttribute(
        "href",
        "/waves/wave-1"
      );
      expect(screen.getByText("vor 2 Min. · 12.345 Drops")).toBeInTheDocument();
      rerender(
        <ExploreWaveCard wave={{ ...wave, latestDropTimestamp: 122_000 }} />
      );
      expect(screen.getByText("jetzt · 12.345 Drops")).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it("keeps elapsed hours on the same calendar day in the display zone", () => {
    jest.setSystemTime(Date.parse("2026-11-02T07:45:00Z"));
    const wave = createWave({
      latestDropTimestamp: Date.parse("2026-11-01T07:15:00Z"),
    });
    setDisplayTimeZoneOverride("America/Los_Angeles");
    render(<ExploreWaveCard wave={wave} />);
    expect(screen.getByText("24h ago · 3 drops")).toBeInTheDocument();
    act(() => setDisplayTimeZoneOverride("UTC"));
    expect(screen.getByText("Yesterday · 3 drops")).toBeInTheDocument();
  });

  it("uses sidebar wave latest drop time, total drops, and description preview", () => {
    jest.setSystemTime(181_000);
    render(
      <ExploreWaveCard
        wave={createWave({
          latestDropTimestamp: 2_000,
          totalDropsCount: 7,
          descriptionDrop: {
            contents: "Description preview",
            media: [],
          },
        })}
      />
    );

    expect(screen.getByText(/2m ago · 7/i)).toBeInTheDocument();
    expect(screen.getByTestId("content-display")).toBeInTheDocument();

    const lastContentDisplayProps =
      mockContentDisplay.mock.calls[
        mockContentDisplay.mock.calls.length - 1
      ][0];

    expect(lastContentDisplayProps).toMatchObject({
      linkify: false,
      shouldClamp: false,
      className: expect.stringContaining("tw-items-start"),
      textClassName: expect.stringContaining("tw-line-clamp-2"),
      content: {
        segments: [{ type: "text", content: "Description preview" }],
        apiMedia: [],
      },
    });
  });

  it("strips markdown from the description preview", () => {
    render(
      <ExploreWaveCard
        wave={createWave({
          descriptionDrop: {
            contents:
              "**Punk6529's SciFi/NearFi Book List**\n\n**Background**\n\n" +
              "See [The Memes - Artist Brief](https://docs.google.com/document/d/brief) " +
              "for details.\n\n![cover](https://example.com/cover.png)",
            media: [],
          },
        })}
      />
    );

    const lastContentDisplayProps =
      mockContentDisplay.mock.calls[
        mockContentDisplay.mock.calls.length - 1
      ][0];

    expect(lastContentDisplayProps.content.segments).toEqual([
      {
        type: "text",
        content:
          "Punk6529's SciFi/NearFi Book List Background See The Memes - Artist Brief for details.",
      },
      expect.objectContaining({
        type: "media",
        mediaInfo: expect.objectContaining({
          url: "https://example.com/cover.png",
        }),
      }),
    ]);
  });

  it("keeps the empty preview slot when markdown leaves no text", () => {
    render(
      <ExploreWaveCard
        wave={createWave({
          descriptionDrop: {
            contents: "[](https://example.com/empty-label)",
            media: [],
          },
        })}
      />
    );

    expect(mockContentDisplay).not.toHaveBeenCalled();
  });

  it("keeps the homepage cover source, description, and link when styling changes", () => {
    const wave = createWave({
      descriptionDrop: {
        contents: "**A wave** for [art](https://example.com)",
        media: [],
      },
      picture: "https://example.com/wave.png",
    });
    const { rerender } = render(
      <ExploreWaveCard wave={wave} horizontalOnMobile />
    );
    const link = screen.getByRole("link", { name: /^View wave Wave One/ });
    expect(link).toHaveAttribute("href", "/waves/wave-1");
    expect(screen.getByText("A wave for art")).toBeInTheDocument();
    expect(screen.getByText(/2m ago · 3/i)).toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("img")).toHaveAttribute(
      "sizes",
      "(max-width: 639px) 33vw, (max-width: 767px) 17vw, (max-width: 1023px) 50vw, 33vw"
    );
    expect(mockContentDisplay).not.toHaveBeenCalled();

    rerender(<ExploreWaveCard wave={wave} />);
    expect(screen.getByTestId("content-display")).toBeInTheDocument();
  });

  it.each(["mobile", "desktop"])(
    "uses the cached winner on %s Home without replacing the Wave link or flashing its cover",
    (layout) => {
      const wave = createWave({
        id: "main",
        picture: "https://example.com/main.png",
      });
      const card = () =>
        layout === "mobile" ? (
          <MobileDiscoverWaves home title="Active discussions" waves={[wave]} />
        ) : (
          <ExploreWaveCard wave={wave} artworkOverlay firstRecommendation />
        );
      mockNextMint.mockReturnValue({ waveId: wave.id, isLoading: true });
      const { rerender } = render(card());
      const link = screen.getByRole("link");
      expect(link).toHaveAttribute("href", "/waves/main");
      expect(screen.queryByRole("img")).toBeNull();
      expect(screen.queryByRole("presentation")).toBeNull();
      mockNextMint.mockReturnValue({
        waveId: wave.id,
        decisionsUpdatedAt: Date.now(),
        nextMintTitle: "Original artwork",
        nextMint: {
          author: { handle: "Artist" },
          parts: [
            {
              media: [
                {
                  url: PROD_MEDIA_ORIGIN + "/drops/art.png",
                  mime_type: "image/png",
                },
              ],
            },
          ],
        },
      });
      rerender(card());
      const art = screen.getByRole("presentation");
      expect(art).toHaveAttribute("src", expect.stringContaining("art.png"));
      expect(
        screen.queryByRole("button", { name: "Open preview image" })
      ).toBeNull();
      fireEvent.load(art);
      const preview = screen.getByRole("button", {
        name: "Open preview image",
      });
      expect(preview).toHaveAccessibleDescription("Original artwork");
      expect(link).not.toContainElement(preview);
      expect(screen.getAllByRole("presentation")[1]).toHaveAttribute(
        "src",
        wave.picture
      );
      fireEvent.error(art);
      expect(screen.getByRole("link")).toBe(link);
      expect(screen.getByRole("img")).toHaveAttribute("src", wave.picture);
      expect(
        screen.queryByRole("button", { name: "Open preview image" })
      ).toBeNull();
      for (const [options] of mockNextMint.mock.calls) {
        expect(options).toEqual({ enabled: false });
      }
    }
  );

  it("keeps the normal cover for later cards, other Waves and missing winners on Home", () => {
    const main = createWave({
      id: "main",
      picture: "https://example.com/main.png",
    });
    const other = createWave({ picture: "https://example.com/other.png" });
    const { rerender } = render(<ExploreWaveCard wave={main} artworkOverlay />);
    expect(mockNextMint).not.toHaveBeenCalled();
    expect(screen.getByRole("img")).toHaveAttribute("src", main.picture);
    mockNextMint.mockReturnValue({ waveId: main.id, isLoading: true });
    rerender(
      <ExploreWaveCard wave={other} artworkOverlay firstRecommendation />
    );
    expect(screen.getByRole("img")).toHaveAttribute("src", other.picture);
    mockNextMint.mockReturnValue({
      waveId: main.id,
      decisionsUpdatedAt: null,
      isLoading: false,
      nextMint: null,
    });
    rerender(
      <ExploreWaveCard wave={main} artworkOverlay firstRecommendation />
    );
    expect(screen.getByRole("img")).toHaveAttribute("src", main.picture);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("samples only the desktop homepage variant and clears tint on mobile", () => {
    const desktop = {
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    };
    const mediaSpy = jest
      .spyOn(window, "matchMedia")
      .mockReturnValue(desktop as unknown as MediaQueryList);
    jest.mocked(getWaveCardTint).mockReturnValue("20 30 40");
    const wave = createWave({ picture: "https://example.com/tinted-wave.png" });
    const { rerender, unmount } = render(
      <ExploreWaveCard wave={wave} horizontalOnMobile />
    );
    const card = screen.getByRole("link");
    const details = card.lastElementChild as HTMLElement;
    fireEvent.load(screen.getByRole("img"));
    expect(getWaveCardTint).not.toHaveBeenCalled();
    expect(details.style.getPropertyValue("--card-tint")).toBe("");

    const changeBreakpoint = desktop.addEventListener.mock
      .calls[0]![1] as () => void;
    desktop.matches = true;
    act(changeBreakpoint);
    expect(details.style.getPropertyValue("--card-tint")).toBe("20 30 40");
    rerender(<ExploreWaveCard wave={wave} horizontalOnMobile />);
    fireEvent.mouseOver(card);
    expect(getWaveCardTint).toHaveBeenCalledTimes(1);

    desktop.matches = false;
    act(changeBreakpoint);
    expect(details.style.getPropertyValue("--card-tint")).toBe("");
    desktop.matches = true;
    rerender(<ExploreWaveCard wave={wave} />);
    fireEvent.load(screen.getByRole("img"));
    expect(getWaveCardTint).toHaveBeenCalledTimes(1);
    expect(desktop.removeEventListener).toHaveBeenCalledWith(
      "change",
      changeBreakpoint
    );
    unmount();
    mediaSpy.mockRestore();
  });

  it("tints the first recommendation when its cover mounts after settings load", () => {
    const mediaSpy = jest.spyOn(window, "matchMedia").mockReturnValue({
      matches: true,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as MediaQueryList);
    jest.mocked(getWaveCardTint).mockReturnValue("20 30 40");
    const wave = createWave({ picture: "https://example.com/cover.png" });
    mockSettingsLoaded = false;
    const { rerender } = render(
      <ExploreWaveCard wave={wave} artworkOverlay firstRecommendation />
    );
    expect(getWaveCardTint).not.toHaveBeenCalled();
    mockSettingsLoaded = true;
    rerender(
      <ExploreWaveCard wave={wave} artworkOverlay firstRecommendation />
    );
    const details = screen.getByRole("link").lastElementChild as HTMLElement;
    expect(details.style.getPropertyValue("--card-tint")).toBe("20 30 40");
    expect(getWaveCardTint).toHaveBeenCalledTimes(1);
    mediaSpy.mockRestore();
  });

  it("reuses the image tint on Discover mobile without resampling on hover or rerender", () => {
    const mediaSpy = jest.spyOn(window, "matchMedia").mockReturnValue({
      matches: false,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    } as unknown as MediaQueryList);
    jest.mocked(getWaveCardTint).mockReturnValue("20 30 40");
    const wave = createWave({
      picture: "https://example.com/discover-wave.png",
    });
    const { rerender, unmount } = render(
      <ExploreWaveCard wave={wave} artworkOverlay />
    );
    const card = screen.getByRole("link");
    const details = card.lastElementChild as HTMLElement;
    expect(details.style.getPropertyValue("--card-tint")).toBe("20 30 40");
    const calls = jest.mocked(getWaveCardTint).mock.calls.length;
    rerender(<ExploreWaveCard wave={wave} artworkOverlay />);
    fireEvent.mouseOver(card);
    expect(getWaveCardTint).toHaveBeenCalledTimes(calls);
    expect(screen.getByTestId("content-display")).toBeInTheDocument();
    expect(screen.getByText(/2m ago · 3/i)).toBeInTheDocument();
    expect(card).toHaveAttribute("href", "/waves/wave-1");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    rerender(<ExploreWaveCard wave={wave} compact artworkOverlay />);
    expect(details.style.getPropertyValue("--card-tint")).toBe("");
    expect(getWaveCardTint).toHaveBeenCalledTimes(calls);
    unmount();
    mediaSpy.mockRestore();
  });

  it("keeps the untinted fallback when a homepage Wave has no artwork", () => {
    const samplingCalls = jest.mocked(getWaveCardTint).mock.calls.length;
    render(
      <ExploreWaveCard
        wave={createWave({ picture: null })}
        horizontalOnMobile
      />
    );

    const card = screen.getByRole("link");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(
      (card.lastElementChild as HTMLElement).style.getPropertyValue(
        "--card-tint"
      )
    ).toBe("");
    expect(getWaveCardTint).toHaveBeenCalledTimes(samplingCalls);
    expect(card).toHaveAttribute("href", "/waves/wave-1");
    expect(screen.getByText("Description preview")).toBeInTheDocument();
  });

  it.each([{ compact: true }, { artworkOverlay: true }])(
    "strips markdown in Discover previews while retaining text, media and the wave link",
    (variant) => {
      render(
        <ExploreWaveCard
          {...variant}
          wave={createWave({
            descriptionDrop: {
              contents:
                "- **QUORUM Proposal Template** and [details](https://example.com) ![Cover](https://example.com/cover.png)",
              media: [
                {
                  url: "https://example.com/extra.png",
                  mime_type: "image/png",
                },
              ],
            },
          })}
        />
      );
      const props = mockContentDisplay.mock.calls.at(-1)![0];
      expect(props.content.segments).toEqual([
        { type: "text", content: "QUORUM Proposal Template and details" },
        expect.objectContaining({
          type: "media",
          mediaInfo: expect.objectContaining({
            url: "https://example.com/cover.png",
          }),
        }),
      ]);
      expect(props.content.apiMedia).toEqual([
        expect.objectContaining({ url: "https://example.com/extra.png" }),
      ]);
      expect(screen.getByRole("link")).toHaveAttribute("href", "/waves/wave-1");
    }
  );

  it.each([
    ["*", "*"],
    ["_", "_"],
    ["***", "***"],
    ["**_", "_**"],
  ])("keeps image-spanning emphasis out of previews: %s", (open, close) => {
    render(
      <ExploreWaveCard
        compact
        wave={createWave({
          descriptionDrop: {
            contents: `${open}See ![Cover](https://example.com/cover.png) here${close}`,
            media: [],
          },
        })}
      />
    );
    expect(mockContentDisplay.mock.calls.at(-1)![0].content.segments).toEqual([
      { type: "text", content: "See" },
      expect.objectContaining({
        type: "media",
        mediaInfo: expect.objectContaining({
          url: "https://example.com/cover.png",
        }),
      }),
      { type: "text", content: "here" },
    ]);
  });

  it("preserves bare URLs in compact previews", () => {
    render(
      <ExploreWaveCard
        compact
        wave={createWave({
          descriptionDrop: {
            contents: "Read https://example.com/a_b_c",
            media: [],
          },
        })}
      />
    );
    expect(mockContentDisplay.mock.calls.at(-1)![0].content.segments).toEqual([
      { type: "text", content: "Read https://example.com/a_b_c" },
    ]);
  });

  it("shows empty state when latest drop is missing", () => {
    render(
      <ExploreWaveCard
        wave={createWave({
          latestDropTimestamp: null,
        })}
      />
    );

    expect(screen.getByText("No drops yet")).toBeInTheDocument();
  });

  it("renders a plain-text homepage description between activity and scores", () => {
    render(
      <ExploreWaveCard
        horizontalOnMobile
        wave={createWave({
          descriptionDrop: {
            contents:
              "**Punk6529's** [book list](https://example.com/books) and _discussion_",
            media: [],
          },
          waveScore: {
            visibility_score: 96,
            quality_score: 90,
            hotness_score: 98,
            rep_sort_score: 76,
          } as SidebarWave["waveScore"],
        })}
      />
    );

    const description = screen.getByText("Punk6529's book list and discussion");
    const activity = screen.getByText(/2m ago · 3/i);
    const score = screen.getByText("Score");
    expect(mockContentDisplay).not.toHaveBeenCalled();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(description.childElementCount).toBe(0);
    expect(activity.compareDocumentPosition(description)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(description.compareDocumentPosition(score)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it("shows labelled score, hotness, and REP values in one icon row", () => {
    render(
      <ExploreWaveCard
        wave={createWave({
          waveRep: {
            total_rep: 1_250,
          } as SidebarWave["waveRep"],
          waveScore: {
            visibility_score: 96,
            quality_score: 90,
            hotness_score: 98,
            rep_sort_score: 76,
          } as SidebarWave["waveScore"],
        })}
      />
    );

    expect(screen.getByText("Score")).toBeInTheDocument();
    expect(screen.getByText("Hot")).toBeInTheDocument();
    expect(screen.getByText("REP")).toBeInTheDocument();
    expect(screen.getByText("96")).toBeInTheDocument();
    expect(screen.getByText("98")).toBeInTheDocument();
    expect(screen.getByText("+1.3K")).toBeInTheDocument();

    const metricsRow = screen
      .getByText("96")
      .closest(".explore-wave-card-metrics");
    expect(metricsRow).toBeInTheDocument();
    expect(metricsRow).toHaveClass("tw-flex-wrap");

    const scoreBadge = screen.getByText("96").closest("[aria-label]");
    expect(scoreBadge).toHaveAttribute(
      "aria-label",
      "Visibility score 96 out of 100"
    );

    expect(screen.getByText("98").closest("[aria-label]")).toHaveAttribute(
      "aria-label",
      "Hotness score 98 out of 100"
    );
    expect(screen.getByText("+1.3K").closest("[aria-label]")).toHaveAttribute(
      "aria-label",
      "Wave REP positive 1,250"
    );

    expect(
      screen.getByRole("link", {
        name: /View wave Wave One\. Visibility score 96 out of 100\./,
      })
    ).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Wave REP positive 1,250")
    );
  });

  it("shows REP score fallback when raw wave REP is missing", () => {
    render(
      <ExploreWaveCard
        wave={createWave({
          waveRep: null,
          waveScore: {
            visibility_score: 72,
            rep_sort_score: 76,
          } as SidebarWave["waveScore"],
        })}
      />
    );

    expect(screen.getByText("72")).toBeInTheDocument();
    expect(screen.getByText("76")).toBeInTheDocument();
    expect(screen.getByText("REP")).toBeInTheDocument();
    expect(screen.getByText("76").closest("[aria-label]")).toHaveAttribute(
      "aria-label",
      "Wave REP score 76 out of 100"
    );
    expect(
      screen.getByRole("link", {
        name: /View wave Wave One\. Visibility score 72 out of 100\./,
      })
    ).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Wave REP score 76 out of 100")
    );
  });
});

it("highlights only recent discussion times until the latest drop is ten minutes old", () => {
  const now = Date.UTC(2026, 11, 23, 12);
  const minute = 60_000;
  jest.useFakeTimers({ now });
  try {
    const waves = [
      0,
      minute * 2,
      minute * 10 - 1000,
      minute * 10,
      -minute,
      null,
      0,
    ].map((age, index) =>
      createWave({
        id: `row-${index}`,
        name: `Row ${index}`,
        latestDropTimestamp: age === null ? null : now - age,
        totalDropsCount: 12345,
      })
    );
    const { container } = render(
      <MobileDiscoverWaves
        waves={waves}
        title="Active discussions"
        formula={null}
      />
    );
    const highlighted = () =>
      container.querySelectorAll("time.tw-text-emerald-400");
    expect(highlighted()).toHaveLength(3);
    const time = screen.getByText("2m ago");
    expect(time).toHaveClass("tw-text-emerald-400");
    expect(time).toHaveAttribute(
      "datetime",
      new Date(now - 2 * minute).toISOString()
    );
    expect(time.parentElement).toHaveTextContent("2m ago · 12,345 drops");
    expect(time.parentElement).toHaveClass("tw-text-iron-400");
    expect(screen.getByText("9m ago")).toBeInTheDocument();
    expect(
      screen.getByText("Just now", { selector: "time" })
    ).toBeInTheDocument();
    const previews = mockContentDisplay.mock.calls.length;
    expect(previews).toBeGreaterThan(0);
    act(() => jest.advanceTimersByTime(1000));
    expect(mockContentDisplay).toHaveBeenCalledTimes(previews);
    expect(screen.queryByText("9m ago")).not.toBeInTheDocument();
    expect(highlighted()).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: /View wave Row 2/ })
    ).toHaveTextContent("10m ago · 12,345 drops");
  } finally {
    jest.useRealTimers();
  }
});

it("keeps all Wave links and full counts in mobile recommendations", () => {
  mockContentDisplay.mockClear();
  const first = createWave({
    picture: "https://example.com/cover.jpg",
    totalDropsCount: 104390,
    waveRep: { total_rep: 2100001 } as SidebarWave["waveRep"],
    descriptionDrop: { contents: "The **original** description", media: [] },
  });
  const second = createWave({
    id: "wave-2",
    name: "Wave Two",
    latestDropTimestamp: null,
    descriptionDrop: { contents: "", media: [] },
  });
  const list = (waves: SidebarWave[]) => (
    <MobileDiscoverWaves
      waves={waves}
      title="Active discussions"
      formula={<a href="/network/wave-score">Score formula</a>}
    />
  );
  const { rerender } = render(list([]));
  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  rerender(list([first, second]));
  const hero = screen.getByRole("link", { name: /^Open wave.*Wave One/ });
  const heading = screen.getByRole("heading", {
    level: 1,
    name: "Active discussions",
  });
  expect(
    heading.compareDocumentPosition(hero) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
  expect(hero).toHaveAttribute("href", "/waves/wave-1");
  expect(screen.getByAltText("Wave One cover")).toHaveAttribute(
    "src",
    first.picture
  );
  expect(hero).toHaveTextContent("104,390 drops");
  expect(hero).toHaveAccessibleName("Open wave Wave One");
  expect(hero).toHaveAccessibleDescription(
    /104,390 drops.*Wave REP positive 2,100,001/
  );
  expect(mockContentDisplay).toHaveBeenCalledWith(
    expect.objectContaining({
      linkify: false,
      content: expect.objectContaining({
        segments: [{ type: "text", content: "The original description" }],
      }),
    })
  );
  expect(
    screen.getByRole("link", { name: /View wave Wave Two/ })
  ).toHaveAttribute("href", "/waves/wave-2");
  expect(screen.getByRole("link", { name: "Score formula" })).toHaveAttribute(
    "href",
    "/network/wave-score"
  );
  const scores = screen.getByRole("button", { name: "Scores" });
  fireEvent.click(scores);
  expect(hero).toHaveTextContent("+2,100,001");
  fireEvent.click(scores);
  expect(hero).not.toHaveTextContent("+2,100,001");
});

function createWave(overrides: Partial<SidebarWave> = {}): SidebarWave {
  return {
    id: "wave-1",
    name: "Wave One",
    type: ApiWaveType.Chat,
    createdAt: 0,
    creator: null,
    picture: null,
    contributors: [],
    isDirectMessage: false,
    hasCompetition: false,
    parentWaveId: null,
    hasSubwaves: false,
    descriptionDrop: {
      contents: "Description preview",
      media: [],
    },
    totalDropsCount: 3,
    isPrivate: false,
    latestDropTimestamp: 1_000,
    latestFollowedSubwaveDropTimestamp: null,
    firstUnreadDropSerialNo: null,
    firstUnreadFollowedSubwaveDropSerialNo: null,
    unreadDropsCount: 0,
    followedSubwavesCount: 0,
    unreadSubwaveDrops: 0,
    latestReadTimestamp: 0,
    pinned: false,
    muted: false,
    subscribed: false,
    waveRep: null,
    waveScore: null,
    ...overrides,
  };
}
