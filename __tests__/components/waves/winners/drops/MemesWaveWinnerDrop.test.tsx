import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import React from "react";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getMintTimelineDetails } from "@/components/meme-calendar/meme-calendar.helpers";
import { MemesWaveWinnersDrop } from "@/components/waves/winners/drops/MemesWaveWinnerDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveDecisionWinner } from "@/generated/models/ApiWaveDecisionWinner";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";
import { mockDefaultTimeZone } from "../../../../utils/timeZoneHydration";

const mockMobileMenuOpenClick = jest.fn();

let mockDisplayTimeZone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
jest.mock("@/hooks/useDisplayTimeZone", () => ({
  ...jest.requireActual("@/hooks/useDisplayTimeZone"),
  useDisplayTimeZone: () => mockDisplayTimeZone,
}));

const setBrowserLanguages = (languages: readonly string[]) => {
  Object.defineProperty(globalThis.navigator, "languages", {
    configurable: true,
    value: languages,
  });
};

jest.mock("@/helpers/waves/drop.helpers", () => ({
  convertApiDropToExtendedDrop: jest.fn(() => ({ id: "ext" })),
}));
jest.mock("@/components/meme-calendar/meme-calendar.helpers", () => ({
  getMintTimelineDetails: jest.fn(),
}));
jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img {...props} />,
}));
jest.mock(
  "@/components/waves/winners/drops/header/WaveWinnersDropHeaderAuthorPfp",
  () => () => <div data-testid="pfp" />
);
jest.mock("@/components/user/utils/UserCICAndLevel", () => ({
  __esModule: true,
  default: () => <div data-testid="level" />,
  UserCICAndLevelSize: {},
}));
jest.mock("@/helpers/Helpers", () => ({
  cicToType: jest.fn(),
  formatNumberWithCommas: (n: number) => String(n),
}));
jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <svg data-testid="icon" />,
}));
jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    onClick,
    className,
    lang,
    "aria-label": label,
  }: React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a
      href={href}
      onClick={onClick}
      className={className}
      lang={lang}
      aria-label={label}
    >
      {children}
    </a>
  ),
}));
jest.mock("@/components/memes/drops/MemeDropTraits", () => () => (
  <div data-testid="traits" />
));
jest.mock(
  "@/components/drops/view/item/content/media/DropListItemContentMedia",
  () => () => <div data-testid="media" />
);
jest.mock("@/components/waves/drops/DropAuthorBadges", () => ({
  DropAuthorBadges: () => <div data-testid="author-badges" />,
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/hooks/useLongPressInteraction", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/components/waves/drops/WaveDropActionsOpen", () => () => (
  <button
    type="button"
    data-testid="desktop-open-action"
    onClick={(event) => event.stopPropagation()}
  >
    Open drop
  </button>
));
jest.mock(
  "@/components/content-moderation/ContentModerationDropActions",
  () => ({
    __esModule: true,
    default: () => null,
  })
);
jest.mock("@/components/content-moderation/ReportDropModal", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock(
  "@/components/utils/select/dropdown/CommonDropdownItemsMobileWrapper",
  () => (p: any) =>
    p.isOpen ? <div data-testid="mobile-wrapper">{p.children}</div> : null
);
jest.mock("@/components/waves/drops/WaveDropMobileMenuOpen", () => ({
  __esModule: true,
  default: (props: { onOpenChange: () => void }) => (
    <button
      type="button"
      data-testid="mobile"
      onClick={() => {
        mockMobileMenuOpenClick();
        props.onOpenChange();
      }}
    >
      Open drop
    </button>
  ),
}));
jest.mock("@/components/waves/drops/WaveDropMobileMenuCopyLink", () => ({
  __esModule: true,
  default: () => <button type="button" data-testid="mobile-copy" />,
}));
jest.mock("@/components/waves/drops/time/WaveDropTime", () => () => (
  <span data-testid="time" />
));
jest.mock("@/components/waves/winners/identity/WaveWinnerIdentity", () => ({
  WaveWinnerIdentity: () => <div data-testid="identity" />,
}));
jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: () => false,
}));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => false,
}));
jest.mock("@/hooks/useDropVoters", () => ({
  useDropVoters: () => ({
    voters: [],
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    hasNextPage: false,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
}));
jest.mock("@/hooks/useDropVoteLogs", () => ({
  useDropVoteLogs: () => ({
    logs: [],
    isFetchingNextPage: false,
    fetchNextPage: jest.fn(),
    hasNextPage: false,
    isLoading: false,
    isError: false,
    refetch: jest.fn(),
  }),
}));
jest.mock("@/hooks/useIntersectionObserver", () => ({
  useIntersectionObserver: () => ({ current: null }),
}));

const winner: ApiWaveDecisionWinner = {
  drop: {
    id: 1,
    rating: 5,
    raters_count: 2,
    top_raters: [
      {
        profile: { id: "voter-1", handle: "alice", pfp: "alice.jpg" },
        rating: 3,
      },
    ],
    parts: [],
    metadata: [
      { data_key: "title", data_value: "T" },
      { data_key: "description", data_value: "D" },
    ],
    context_profile_context: { rating: 1 },
    author: { handle: "bob", level: 1, cic: 1 },
    created_at: 0,
    wave: { voting_credit_type: "votes" },
  },
} as any;
const wave: ApiWave = { voting: { credit_type: "votes" } } as any;

const useDeviceInfo = require("@/hooks/useDeviceInfo").default as jest.Mock;
const useLongPressInteraction = require("@/hooks/useLongPressInteraction")
  .default as jest.Mock;
const getMintTimelineDetailsMock = jest.mocked(getMintTimelineDetails);

describe("MemesWaveWinnersDrop", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getMintTimelineDetailsMock.mockReset();
    mockMobileMenuOpenClick.mockClear();
    mockDisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
    useDeviceInfo.mockReturnValue({ hasTouchScreen: false });
    useLongPressInteraction.mockReturnValue({
      isActive: false,
      setIsActive: jest.fn(),
      touchHandlers: {},
    });
  });

  it("keeps the winner’s metadata title and localizes only a missing description", () => {
    render(
      <RouteLanguageContext.Provider value="fr-FR">
        <MemesWaveWinnersDrop
          winner={{
            ...winner,
            drop: {
              ...winner.drop,
              metadata: winner.drop.metadata.filter(
                (entry) => entry.data_key === "title"
              ),
            },
          }}
          wave={wave}
          onDropClick={jest.fn()}
        />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByRole("heading", { name: "T" })).toBeInTheDocument();
    expect(
      screen.getByText(
        "Cette œuvre a été soumise pour la collection The Memes."
      )
    ).toBeVisible();
  });

  it("calls convert helper and onDropClick", async () => {
    const user = userEvent.setup();
    const onClick = jest.fn();
    const { container } = render(
      <MemesWaveWinnersDrop winner={winner} wave={wave} onDropClick={onClick} />
    );
    expect(
      require("@/helpers/waves/drop.helpers").convertApiDropToExtendedDrop
    ).toHaveBeenCalledWith(winner.drop);
    await user.click(container.firstElementChild as HTMLElement);
    expect(onClick).toHaveBeenCalledWith({ id: "ext" });
    expect(screen.getByRole("heading", { name: "T" })).toHaveClass(
      "tw-mt-0",
      "tw-leading-tight"
    );
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByTestId("author-badges")).toBeInTheDocument();
    expect(screen.getByTestId("identity")).toBeInTheDocument();
    expect(screen.getByTestId("desktop-open-action")).toBeInTheDocument();
    expect(screen.queryByTestId("more-actions")).not.toBeInTheDocument();
    const voterLink = screen.getByRole("link", {
      name: "View alice's profile",
    });
    expect(voterLink).toHaveAttribute("href", "/alice");
    expect(within(voterLink).getByAltText("")).toBeInTheDocument();
  });

  it("opens the artwork by its visible metadata title while keeping unpictured voter links independent", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
    const voter = winner.drop.top_raters[0]!;
    render(
      <MemesWaveWinnersDrop
        winner={{
          ...winner,
          drop: {
            ...winner.drop,
            top_raters: [
              { ...voter, profile: { ...voter.profile, pfp: null } },
            ],
          },
        }}
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    const open = screen.getByRole("button", { name: "Open T" });
    const link = screen.getByRole("link", { name: "View alice's profile" });
    expect(link).toHaveAttribute("href", "/alice");
    expect(open).not.toContainElement(link);
    await user.tab();
    expect(open).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onDropClick).toHaveBeenCalledTimes(1);
    expect(onDropClick).toHaveBeenCalledWith({ id: "ext" });
    await user.keyboard(" ");
    expect(onDropClick).toHaveBeenCalledTimes(2);
    link.focus();
    await user.keyboard("{Enter}");
    expect(onDropClick).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["pt-BR", "pt-BR", "Abrir T", "Ver perfil de alice"],
    ["zh-TW", "zh-Hant", "開啟 T", "查看 alice 的個人檔案"],
  ])(
    "names the card and voter in %s",
    async (language, lang, open, profile) => {
      const languages = jest
        .spyOn(globalThis.navigator, "languages", "get")
        .mockReturnValue([language]);
      try {
        render(
          <MemesWaveWinnersDrop
            winner={winner}
            wave={wave}
            onDropClick={jest.fn()}
          />
        );
        expect(
          await screen.findByRole("button", { name: open })
        ).toHaveAttribute("lang", lang);
        expect(screen.getByRole("link", { name: profile })).toHaveAttribute(
          "lang",
          lang
        );
      } finally {
        languages.mockRestore();
      }
    }
  );

  it("opens from the direct action without triggering the winner card", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();

    render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    await user.click(screen.getByTestId("desktop-open-action"));

    expect(onDropClick).not.toHaveBeenCalled();
  });

  it("opens the mapped Meme card without opening the winner drop", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    render(
      <MemesWaveWinnersDrop
        winner={
          {
            ...winner,
            drop: {
              ...winner.drop,
              submission_context: { meme_card_id: 521 },
            },
          } as ApiWaveDecisionWinner
        }
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    await user.click(screen.getByRole("link", { name: "The Memes #521" }));

    expect(onDropClick).not.toHaveBeenCalled();
    expect(
      screen.getByRole("link", { name: "The Memes #521" })
    ).toHaveAttribute("href", "/the-memes/521");
  });

  it("shows the mapped Meme card mint date in the viewer's locale and timezone", async () => {
    const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(
      globalThis.navigator,
      "languages"
    );
    setBrowserLanguages(["en-GB"]);

    const mintInstant = new Date("2026-08-07T14:40:00.000Z");
    getMintTimelineDetailsMock.mockReturnValue({
      instantUtc: mintInstant,
    } as ReturnType<typeof getMintTimelineDetails>);
    const expectedMintDate = new Intl.DateTimeFormat("en-GB", {
      weekday: "long",
      month: "long",
      day: "numeric",
    }).format(mintInstant);

    try {
      render(
        <MemesWaveWinnersDrop
          winner={
            {
              ...winner,
              drop: {
                ...winner.drop,
                submission_context: { meme_card_id: 532 },
              },
            } as ApiWaveDecisionWinner
          }
          wave={wave}
          onDropClick={jest.fn()}
        />
      );

      expect(await screen.findByText("Mint date:")).toBeInTheDocument();
      const mintDate = await screen.findByText(expectedMintDate);
      expect(mintDate.tagName).toBe("TIME");
      expect(mintDate).toHaveAttribute("datetime", mintInstant.toISOString());
    } finally {
      if (originalLanguagesDescriptor) {
        Object.defineProperty(
          globalThis.navigator,
          "languages",
          originalLanguagesDescriptor
        );
      } else {
        Reflect.deleteProperty(globalThis.navigator, "languages");
      }
    }
  });

  it("dates the mint in the display time zone", async () => {
    // 14:40 UTC on Friday is already Saturday in Kiritimati (UTC+14).
    const mintInstant = new Date("2026-08-07T14:40:00.000Z");
    getMintTimelineDetailsMock.mockReturnValue({
      instantUtc: mintInstant,
    } as ReturnType<typeof getMintTimelineDetails>);
    const mapped = {
      ...winner,
      drop: { ...winner.drop, submission_context: { meme_card_id: 532 } },
    } as ApiWaveDecisionWinner;

    const restoreZone = mockDefaultTimeZone("UTC");
    try {
      const { rerender } = render(
        <MemesWaveWinnersDrop
          winner={mapped}
          wave={wave}
          onDropClick={jest.fn()}
        />
      );
      expect(await screen.findByText("Friday, August 7")).toBeInTheDocument();

      mockDisplayTimeZone = { timeZone: "Pacific/Kiritimati", isLocal: false };
      rerender(
        <MemesWaveWinnersDrop
          winner={mapped}
          wave={wave}
          onDropClick={jest.fn()}
        />
      );
      // A bare date carries no zone label; only the day follows the zone.
      expect(await screen.findByText("Saturday, August 8")).toBeInTheDocument();
    } finally {
      restoreZone();
    }
  });

  it.each([
    [
      "throws",
      () => {
        throw new Error("schedule unavailable");
      },
    ],
    ["returns an invalid date", () => ({ instantUtc: new Date(Number.NaN) })],
  ])("omits the mint date when the schedule %s", async (_case, schedule) => {
    getMintTimelineDetailsMock.mockImplementation(
      () => schedule() as ReturnType<typeof getMintTimelineDetails>
    );

    render(
      <MemesWaveWinnersDrop
        winner={
          {
            ...winner,
            drop: {
              ...winner.drop,
              submission_context: { meme_card_id: 532 },
            },
          } as ApiWaveDecisionWinner
        }
        wave={wave}
        onDropClick={jest.fn()}
      />
    );

    await waitFor(() => {
      expect(getMintTimelineDetailsMock).toHaveBeenCalledWith(532);
    });
    expect(screen.queryByText("Mint date:")).not.toBeInTheDocument();
  });

  it("does not infer a Meme card link when the mapping is absent", () => {
    render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={jest.fn()}
      />
    );

    expect(
      screen.queryByRole("link", { name: /The Memes #/ })
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Mint date:")).not.toBeInTheDocument();
  });

  it("keeps native tap behavior for touch long-press handlers", () => {
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });

    render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={jest.fn()}
      />
    );

    expect(useLongPressInteraction).toHaveBeenCalledWith({
      hasTouchScreen: true,
      onInteractionStart: expect.any(Function),
      preventDefault: false,
    });
  });

  it("uses v2 title and part one content before metadata fallbacks", () => {
    render(
      <MemesWaveWinnersDrop
        winner={
          {
            ...winner,
            drop: {
              ...winner.drop,
              title: "Part title",
              parts: [
                {
                  part_id: 1,
                  content: "Part description",
                  media: [],
                  attachments: [],
                  quoted_drop: null,
                },
              ],
            },
          } as ApiWaveDecisionWinner
        }
        wave={wave}
        onDropClick={jest.fn()}
      />
    );

    expect(screen.getByText("Part title")).toBeInTheDocument();
    expect(screen.getByText("Part description")).toBeInTheDocument();
    expect(screen.queryByText("T")).not.toBeInTheDocument();
    expect(screen.queryByText("D")).not.toBeInTheDocument();
  });

  it("shows vote details trigger for memes winners", () => {
    render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={jest.fn()}
      />
    );

    expect(
      screen.getByRole("button", {
        name: "View voters and vote log for 2 voters",
      })
    ).toHaveClass(
      "tw-rounded-md",
      "tw-border",
      "tw-border-iron-700",
      "tw-bg-white/[0.05]"
    );
  });

  it("opens vote details without opening the winner card", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();

    render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    await user.click(
      screen.getByRole("button", {
        name: "View voters and vote log for 2 voters",
      })
    );

    expect(onDropClick).not.toHaveBeenCalled();
    expect(
      await screen.findByRole("dialog", { name: "Votes" })
    ).toBeInTheDocument();
  });

  it("suppresses the click that follows a long press", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });

    const { container } = render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    const longPressOptions = useLongPressInteraction.mock.calls[0][0];
    longPressOptions.onInteractionStart();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).not.toHaveBeenCalled();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });

  it("lets the first portal menu tap run after a long press", async () => {
    const user = userEvent.setup();
    const onDropClick = jest.fn();
    const setIsActive = jest.fn();
    useDeviceInfo.mockReturnValue({ hasTouchScreen: true });
    useLongPressInteraction.mockReturnValue({
      isActive: true,
      setIsActive,
      touchHandlers: {},
    });

    const { container } = render(
      <MemesWaveWinnersDrop
        winner={winner}
        wave={wave}
        onDropClick={onDropClick}
      />
    );

    const longPressOptions = useLongPressInteraction.mock.calls[0][0];
    longPressOptions.onInteractionStart();

    await user.click(screen.getByTestId("mobile"));
    expect(mockMobileMenuOpenClick).toHaveBeenCalledTimes(1);
    expect(setIsActive).toHaveBeenCalledWith(false);
    expect(onDropClick).not.toHaveBeenCalled();

    await user.click(container.firstElementChild as HTMLElement);
    expect(onDropClick).toHaveBeenCalledTimes(1);
  });
});
