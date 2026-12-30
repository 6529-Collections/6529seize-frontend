import { t } from "@/i18n/messages";
import MemeCalendar from "@/components/meme-calendar/MemeCalendar";
import { fireEvent, render, screen, within } from "@testing-library/react";

jest.mock("@/hooks/isMobileScreen", () => ({
  __esModule: true,
  default: () => false,
}));

describe("MemeCalendar controls", () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(Date.UTC(2026, 0, 1, 12)));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("exposes named zoom, guide, navigation, and jump controls", () => {
    render(
      <MemeCalendar
        displayTz="utc"
        locale="de-DE"
        publishedMemeIds={new Set([439])}
        publishedMemesStatus="ready"
      />
    );

    const rangeGroup = screen.getByRole("tablist", {
      name: t("de-DE", "memeCalendar.grid.zoomGroup"),
    });
    expect(
      within(rangeGroup).getByRole("tab", {
        name: t("de-DE", "memeCalendar.grid.zoom.szn", { value: 14 }),
      })
    ).toHaveAttribute("aria-selected", "true");
    expect(
      within(rangeGroup).getByRole("tab", {
        name: t("de-DE", "memeCalendar.grid.zoom.year", { value: 4 }),
      })
    ).toHaveAttribute("aria-selected", "false");

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.previous", {
          division: t("de-DE", "memeCalendar.grid.division.szn"),
        }),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.next", {
          division: t("de-DE", "memeCalendar.grid.division.szn"),
        }),
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.info.show"),
      })
    );

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.info.hide"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", {
        name: t("de-DE", "memeCalendar.grid.info.panelLabel"),
      })
    ).toHaveTextContent(t("de-DE", "memeCalendar.grid.info.mintingDays.label"));

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.jumpToday"),
      })
    ).toBeEnabled();
    expect(
      screen.getByLabelText(t("de-DE", "memeCalendar.grid.memeNumber"))
    ).toHaveAttribute("type", "number");
    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.controls.findMintDate"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(t("de-DE", "memeCalendar.grid.date"))
    ).toHaveAttribute("type", "month");
  });

  it("formats default SZN grid dates and mint day labels with the active locale", () => {
    render(
      <MemeCalendar
        displayTz="utc"
        locale="de-DE"
        publishedMemeIds={new Set([439])}
        publishedMemesStatus="ready"
      />
    );

    expect(screen.getByText("Januar 2026")).toBeInTheDocument();
    const mintButton = screen.getByRole("button", {
      name: t("de-DE", "memeCalendar.grid.dayMintAriaLabel", {
        date: "Fr., 2. Jan. 2026",
        mint: "#439",
      }),
    });
    expect(mintButton).toHaveAttribute(
      "data-tooltip-html",
      expect.stringContaining(
        t("de-DE", "memeCalendar.grid.tooltip.meme", { mint: "#439" })
      )
    );
    expect(mintButton).toHaveAttribute(
      "data-tooltip-html",
      expect.stringContaining("Fr., 2. Jan. 2026")
    );
    expect(mintButton).toHaveAttribute(
      "data-tooltip-html",
      expect.stringContaining("/the-memes/439?locale=de-DE")
    );
    expect(mintButton).toHaveAttribute(
      "data-tooltip-html",
      expect.stringContaining(
        t("de-DE", "memeCalendar.artwork.open", { meme: 439 })
      )
    );
  });

  it("names drilldown cards with titles, ranges, and mint counts", () => {
    render(<MemeCalendar displayTz="utc" locale="de-DE" />);

    const rangeGroup = screen.getByRole("tablist", {
      name: t("de-DE", "memeCalendar.grid.zoomGroup"),
    });
    const seasonTitle = t("de-DE", "memeCalendar.grid.title.szn", {
      value: 14,
    });
    const yearTitle = t("de-DE", "memeCalendar.grid.titleWithGregorianYear", {
      title: t("de-DE", "memeCalendar.grid.title.year", { value: 4 }),
      year: "2026",
    });
    fireEvent.click(
      within(rangeGroup).getByRole("tab", {
        name: t("de-DE", "memeCalendar.grid.zoom.year", { value: 4 }),
      })
    );

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.cardAriaLabel", {
          title: seasonTitle,
          range: "Jan 2026 - Mär 2026",
          mints: "Memes #439 - #476",
        }),
      })
    ).toHaveTextContent(seasonTitle);

    fireEvent.click(
      within(rangeGroup).getByRole("tab", {
        name: t("de-DE", "memeCalendar.grid.zoom.epoch", { value: 1 }),
      })
    );

    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.grid.cardAriaLabel", {
          title: yearTitle,
          range: "Jan 2026 - Dez 2026",
          mints: "Memes #439 - #594",
        }),
      })
    ).toHaveTextContent(yearTitle);
  });
});
