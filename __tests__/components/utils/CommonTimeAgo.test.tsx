import { act, render, screen } from "@testing-library/react";
import { getTimeAgo, getTimeAgoShort } from "@/helpers/timeDisplayHelpers";
import CommonTimeAgo from "@/components/utils/CommonTimeAgo";
import {
  resetDisplayTimeZoneSnapshotForTests,
  setDisplayTimeZoneOverride,
} from "@/lib/display-time-zone/displayTimeZoneStore";

let mockLocale = "en-US";
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

jest.mock("@/helpers/Helpers", () => ({
  getTimeAgo: jest.fn(),
  getTimeAgoShort: jest.fn(),
}));

const helpers = jest.requireMock("../../../helpers/Helpers");

describe("CommonTimeAgo", () => {
  let toLocaleStringSpy: jest.SpyInstance<
    string,
    Parameters<typeof Date.prototype.toLocaleString>
  >;

  beforeEach(() => {
    mockLocale = "en-US";
    jest.useFakeTimers();
    jest.clearAllMocks();
    toLocaleStringSpy = jest
      .spyOn(Date.prototype, "toLocaleString")
      .mockReturnValue("human readable");
  });

  afterEach(() => {
    act(() => setDisplayTimeZoneOverride(null));
    resetDisplayTimeZoneSnapshotForTests();
    globalThis.sessionStorage.clear();
    jest.clearAllTimers();
    jest.useRealTimers();
    toLocaleStringSpy.mockRestore();
  });

  it("uses long format by default", () => {
    const timestamp = 1_700_000_000_000;
    helpers.getTimeAgo.mockReturnValue("long");

    render(<CommonTimeAgo timestamp={timestamp} />);

    expect(helpers.getTimeAgo).toHaveBeenCalledWith(
      timestamp,
      "en-US",
      Date.now()
    );

    const time = screen.getByText("long");
    const isoTimestamp = new Date(timestamp).toISOString();

    expect(time.tagName).toBe("TIME");
    expect(time).toHaveClass(
      "tw-whitespace-nowrap tw-font-normal tw-text-iron-500 tw-text-sm sm:tw-text-base"
    );
    expect(time).toHaveAttribute("dateTime", isoTimestamp);
    expect(time).toHaveAttribute("title", "human readable");
  });

  it("uses short format when short prop set", () => {
    const timestamp = 1_800_000_000_000;
    helpers.getTimeAgoShort.mockReturnValue("short");

    render(<CommonTimeAgo timestamp={timestamp} short className="extra" />);

    expect(helpers.getTimeAgoShort).toHaveBeenCalledWith(
      timestamp,
      Date.now(),
      false,
      { locale: "en-US" }
    );
    const time = screen.getByText("short");
    const isoTimestamp = new Date(timestamp).toISOString();

    expect(time).toHaveClass(
      "tw-whitespace-nowrap tw-font-normal tw-text-iron-500 extra"
    );
    expect(time).toHaveAttribute("dateTime", isoTimestamp);
    expect(time).toHaveAttribute("title", "human readable");
  });

  it("refreshes the displayed value every minute", () => {
    const timestamp = Date.now();
    helpers.getTimeAgo
      .mockReturnValueOnce("initial")
      .mockReturnValue("updated");

    render(<CommonTimeAgo timestamp={timestamp} />);

    expect(screen.getByText("initial")).toBeInTheDocument();
    expect(helpers.getTimeAgo).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(60_000);
    });

    expect(helpers.getTimeAgo).toHaveBeenCalledTimes(2);
    expect(helpers.getTimeAgo).toHaveBeenLastCalledWith(
      timestamp,
      "en-US",
      timestamp + 60_000
    );
    expect(screen.getByText("updated")).toBeInTheDocument();
  });

  it.each([false, true])(
    "uses a fresh clock when the timestamp changes with short=%s",
    (short) => {
      const { rerender } = render(
        <CommonTimeAgo timestamp={Date.now()} short={short} />
      );
      act(() => {
        jest.advanceTimersByTime(10_000);
      });

      const replacement = Date.now() - 5 * 60_000;
      if (short) {
        helpers.getTimeAgoShort.mockImplementationOnce(getTimeAgoShort);
      } else {
        helpers.getTimeAgo.mockImplementationOnce(getTimeAgo);
      }
      rerender(<CommonTimeAgo timestamp={replacement} short={short} />);
      expect(screen.getByText(short ? "5m" : "5 minutes ago")).toHaveAttribute(
        "dateTime",
        new Date(replacement).toISOString()
      );
    }
  );

  it("refreshes the short reference time even if the timestamp is unchanged", () => {
    const timestamp = Date.now();
    helpers.getTimeAgoShort.mockReturnValue("short");
    render(<CommonTimeAgo timestamp={timestamp} short />);
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(helpers.getTimeAgoShort).toHaveBeenLastCalledWith(
      timestamp,
      timestamp + 60_000,
      false,
      { locale: "en-US" }
    );
  });

  it("formats the hover title in the selected language and display zone", () => {
    mockLocale = "ja-JP";
    const timestamp = 1_700_000_000_000;
    helpers.getTimeAgo.mockReturnValue("long");
    // Jest runs in UTC, so another zone stands in for "not the device zone".
    act(() => setDisplayTimeZoneOverride("Asia/Tokyo"));

    render(<CommonTimeAgo timestamp={timestamp} />);

    expect(helpers.getTimeAgo).toHaveBeenCalledWith(
      timestamp,
      "ja-JP",
      Date.now()
    );
    expect(toLocaleStringSpy).toHaveBeenCalledWith(
      "ja-JP",
      expect.objectContaining({
        timeZone: "Asia/Tokyo",
        timeZoneName: "short",
      })
    );
  });
});
