import { t } from "@/i18n/messages";
import MemeCalendarOverview from "@/components/meme-calendar/MemeCalendarOverview";
import {
  getMintTimelineDetails,
  getRangeDatesByZoom,
  getSeasonIndexForDate,
  nextMintDateOnOrAfter,
} from "@/components/meme-calendar/meme-calendar.helpers";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";

const mockLoadImage = jest.fn();
jest.mock("html-to-image", () => mockLoadImage());

jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({
    isCapacitor: false,
    platform: "web",
    isIos: false,
    isAndroid: false,
    orientation: 0,
    keyboardVisible: false,
    isActive: false,
  }),
}));

describe("MemeCalendarOverview upcoming mints card", () => {
  const DIVISION_DATE_FORMAT = {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  } satisfies Intl.DateTimeFormatOptions;

  const formatDivisionDate = (date: Date, locale: string): string =>
    new Intl.DateTimeFormat(locale, DIVISION_DATE_FORMAT).format(date);

  const getSznDivisionRange = (date: Date, locale: string): string => {
    const nextMintDate = nextMintDateOnOrAfter(date);
    const { start, end } = getRangeDatesByZoom(
      "szn",
      getSeasonIndexForDate(nextMintDate)
    );

    return `${formatDivisionDate(start, locale)} - ${formatDivisionDate(
      end,
      locale
    )}`;
  };

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    {
      serverTime: "2026-09-15T23:59:59Z",
      tableName: t("de-DE", "memeCalendar.overview.upcoming.currentSeason", {
        season: "16",
      }),
      nextMintTime: "2026-09-16T14:40:00Z",
      firstTableMintTime: "2026-09-18T14:40:00Z",
    },
    {
      serverTime: "2026-09-28T23:59:59Z",
      tableName: t("de-DE", "memeCalendar.overview.upcoming.nextSeason", {
        season: "17",
      }),
      nextMintTime: "2026-09-30T14:40:00Z",
      firstTableMintTime: "2026-10-02T14:40:00Z",
    },
  ])(
    "hydrates $tableName with clock skew and excludes the Next Mint card's mint",
    async ({ serverTime, tableName, nextMintTime, firstTableMintTime }) => {
      const serverNow = new Date(serverTime);
      jest.useFakeTimers().setSystemTime(serverNow);
      const element = <MemeCalendarOverview displayTz="local" locale="de-DE" />;
      const html = renderToString(element);
      const title = t("de-DE", "memeCalendar.title");
      expect(title).not.toBe(t("en-US", "memeCalendar.title"));
      expect(html).toContain(title);
      expect(html).not.toContain("<table");
      const container = document.createElement("div");
      document.body.appendChild(container);
      container.innerHTML = html;
      jest.setSystemTime(new Date(serverNow.getTime() + 90_000));
      const onRecoverableError = jest.fn();
      let root: ReturnType<typeof hydrateRoot>;
      await act(async () => {
        root = hydrateRoot(container, element, { onRecoverableError });
      });
      try {
        const localMintTime = (instant: string) =>
          new Date(instant).toLocaleString("de-DE", {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
        const table = within(container).getByRole("table", {
          name: tableName,
        });
        expect(within(table).getAllByRole("row")[1]).toHaveTextContent(
          localMintTime(firstTableMintTime)
        );
        expect(container).toHaveTextContent(localMintTime(nextMintTime));
        expect(table).not.toHaveTextContent(localMintTime(nextMintTime));
        expect(onRecoverableError).not.toHaveBeenCalled();
      } finally {
        act(() => root!.unmount());
        container.remove();
      }
    }
  );

  it("loads screenshot code on demand and retries a failed import", async () => {
    const toPng = jest.fn().mockResolvedValue("data:image/png;base64,abc");
    mockLoadImage
      .mockImplementationOnce(() => {
        throw new Error("Chunk unavailable");
      })
      .mockReturnValue({ toPng });
    let filename: string | undefined;
    const download = jest
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        filename = this.download;
      });
    const log = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      render(<MemeCalendarOverview displayTz="utc" />);
      const button = screen.getByRole("button", { name: "Screenshot" });
      expect(mockLoadImage).not.toHaveBeenCalled();
      fireEvent.click(button);
      expect(button).toBeDisabled();
      expect(
        await screen.findByText("Unable to create the screenshot. Try again.")
      ).toBeInTheDocument();
      expect(button).toBeEnabled();
      expect(toPng).not.toHaveBeenCalled();
      fireEvent.click(button);
      expect(
        await screen.findByText("Screenshot downloaded.")
      ).toBeInTheDocument();
      expect(button).toBeEnabled();
      expect(download).toHaveBeenCalledTimes(1);
      expect(filename).toMatch(/^meme-\d+-mint\.png$/);
      expect(toPng).toHaveBeenCalledTimes(1);
      expect(toPng.mock.calls[0][0].isConnected).toBe(false);

      // A selection change during a later import must not mislabel the file.
      fireEvent.click(button);
      fireEvent.change(screen.getByLabelText("Meme #"), {
        target: { value: "1" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "Show mint schedule" })
      );
      expect(
        await screen.findByText("Unable to create the screenshot. Try again.")
      ).toBeInTheDocument();
      expect(button).toBeEnabled();
      expect(download).toHaveBeenCalledTimes(1);
      expect(toPng).toHaveBeenCalledTimes(1);
    } finally {
      download.mockRestore();
      log.mockRestore();
    }
  });

  it("shows next season when current season has no upcoming mints", () => {
    jest.useFakeTimers().setSystemTime(new Date(Date.UTC(2025, 11, 31)));
    render(<MemeCalendarOverview displayTz="utc" />);
    expect(
      screen.getByRole("table", { name: /Upcoming Mints for SZN 14/ })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/No upcoming mints in this season./)
    ).not.toBeInTheDocument();
  });

  it("uses locale-aware overview labels and preserves locale on the full calendar link", () => {
    const now = new Date(Date.UTC(2025, 11, 31));
    jest.useFakeTimers().setSystemTime(now);
    render(<MemeCalendarOverview displayTz="utc" locale="de-DE" showViewAll />);

    expect(
      screen.getByRole("heading", { name: t("de-DE", "memeCalendar.title") })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: t("de-DE", "memeCalendar.viewFullCalendarAriaLabel"),
      })
    ).toHaveAttribute("href", "/meme-calendar?locale=de-DE");
    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.overview.controls.nextMint"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(
        t("de-DE", "memeCalendar.overview.controls.memeNumber")
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.overview.controls.showSchedule"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", {
        name: t("de-DE", "memeCalendar.invites.addToCalendar"),
      }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByRole("link", {
        name: t("de-DE", "memeCalendar.invites.addToGoogleCalendar"),
      }).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByRole("columnheader", {
        name: t("de-DE", "memeCalendar.overview.upcoming.memeNumber"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: t("de-DE", "memeCalendar.overview.upcoming.mintTime"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: t("de-DE", "memeCalendar.overview.upcoming.calendarLinks"),
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(getSznDivisionRange(now, "de-DE"))
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: t("de-DE", "memeCalendar.overview.controls.screenshot"),
      })
    ).toHaveClass("focus-visible:tw-outline");
  });

  it("puts the French past marker before the full elapsed time", () => {
    const start = getMintTimelineDetails(551).instantUtc.getTime();
    jest.useFakeTimers().setSystemTime(start + 76 * 3_600_000);
    render(<MemeCalendarOverview displayTz="utc" locale="fr-FR" />);
    fireEvent.change(screen.getByLabelText("Meme #"), {
      target: { value: "551" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Afficher le calendrier des frappes" })
    );
    expect(screen.getByText("il y a 3j : 4h : 0m : 0s")).toBeInTheDocument();
  });

  it("links a selected published Meme and describes an unpublished selection", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-09-23T12:00:00Z"));
    const { rerender } = render(
      <MemeCalendarOverview
        displayTz="utc"
        publishedMemeIds={new Set([551])}
        publishedMemesStatus="ready"
      />
    );

    fireEvent.change(screen.getByLabelText("Meme #"), {
      target: { value: "551" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Show mint schedule" }));

    expect(
      screen.getByRole("link", { name: "Open Meme #551" })
    ).toHaveAttribute("href", "/the-memes/551");

    rerender(
      <MemeCalendarOverview
        displayTz="utc"
        publishedMemeIds={new Set()}
        publishedMemesStatus="ready"
      />
    );
    expect(screen.getByText("Artwork not published yet.")).toBeInTheDocument();
  });
});
