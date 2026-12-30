import { render } from "@testing-library/react";
import WinnerDropBadge from "@/components/waves/drops/winner/WinnerDropBadge";
import { mockDefaultTimeZone } from "../../../../utils/timeZoneHydration";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

let mockLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

let mockDisplayTimeZone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
jest.mock("@/hooks/useDisplayTimeZone", () => ({
  ...jest.requireActual("@/hooks/useDisplayTimeZone"),
  useDisplayTimeZone: () => mockDisplayTimeZone,
}));

describe("WinnerDropBadge", () => {
  afterEach(() => {
    mockLocale = "en-US";
  });

  it("respects language changes independently of the zone", () => {
    const time = Date.UTC(2025, 0, 2, 12);
    const badge = <WinnerDropBadge rank={2} decisionTime={time} />;
    const { container, rerender } = render(badge);
    expect(container).toHaveTextContent("2nd");
    mockLocale = "de-DE";
    rerender(<WinnerDropBadge rank={2} decisionTime={time} />);
    expect(container).toHaveTextContent("#2");
    expect(container).toHaveTextContent(
      new Date(time).toLocaleString("de-DE", { day: "numeric", month: "short" })
    );
  });

  it("returns null when no rank or position", () => {
    const { container } = render(
      <WinnerDropBadge rank={null} position={0} decisionTime={null} />
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders rank text and date", () => {
    const time = Date.now();
    const toLocaleString = jest.spyOn(Date.prototype, "toLocaleString");
    toLocaleString.mockReturnValueOnce("Jan 1").mockReturnValueOnce("10:00 AM");
    const { getByText } = render(
      <WinnerDropBadge rank={2} position={1} decisionTime={time} />
    );
    expect(getByText("2nd")).toBeInTheDocument();
    expect(getByText("Jan 1")).toBeInTheDocument();
    expect(getByText(", 10:00 AM")).toBeInTheDocument();
    toLocaleString.mockRestore();
  });

  describe("display time zone", () => {
    // Friday 00:30 UTC is Thursday 16:30 in Los Angeles.
    const decisionTime = Date.UTC(2026, 0, 2, 0, 30);
    let restoreZone: () => void;

    beforeEach(() => {
      restoreZone = mockDefaultTimeZone("America/Los_Angeles");
    });

    afterEach(() => {
      restoreZone();
      mockDisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
    });

    // Use the selected locale in each display zone.
    const dateIn = (timeZone: string) =>
      new Date(decisionTime).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        timeZone,
      });
    // Testing Library collapses ICU's narrow no-break spaces to plain ones.
    const timeIn = (timeZone: string, timeZoneName?: "short") =>
      new Date(decisionTime)
        .toLocaleString("en-US", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone,
          ...(timeZoneName ? { timeZoneName } : {}),
        })
        .replace(/\s/g, " ");

    it.each(["default", "simple"] as const)(
      "keeps the device-zone date and time when local (%s)",
      (variant) => {
        const { container, getByText } = render(
          <WinnerDropBadge
            rank={1}
            decisionTime={decisionTime}
            variant={variant}
          />
        );
        expect(container).toHaveTextContent(dateIn("America/Los_Angeles"));
        expect(
          getByText(`, ${timeIn("America/Los_Angeles")}`)
        ).toBeInTheDocument();
      }
    );

    it.each(["default", "simple"] as const)(
      "dates the win in the display zone and names it on the time (%s)",
      (variant) => {
        mockDisplayTimeZone = { timeZone: "UTC", isLocal: false };
        const { container, getByText } = render(
          <WinnerDropBadge
            rank={1}
            decisionTime={decisionTime}
            variant={variant}
          />
        );
        // The UTC day is a day later than the device's.
        expect(dateIn("UTC")).not.toBe(dateIn("America/Los_Angeles"));
        expect(container).toHaveTextContent(dateIn("UTC"));
        expect(container).not.toHaveTextContent(dateIn("America/Los_Angeles"));
        const time = getByText(`, ${timeIn("UTC", "short")}`);
        expect(time.textContent).toMatch(/UTC$/);
      }
    );
  });

  it("handles ordinal suffixes above third", () => {
    const { container } = render(
      <WinnerDropBadge rank={4} position={1} decisionTime={null} />
    );
    expect(container.textContent).toContain("4th");
  });
});
