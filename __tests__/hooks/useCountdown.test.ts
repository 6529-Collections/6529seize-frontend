import { renderHook, act } from "@testing-library/react";
import { useCountdown, useCountdownState } from "@/hooks/useCountdown";
import {
  LOCAL_DISPLAY_TIME_ZONE,
  type DisplayTimeZone,
} from "@/lib/display-time-zone/displayTimeZone";

let mockDisplayTimeZone: DisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
jest.mock("@/hooks/useDisplayTimeZone", () => ({
  ...jest.requireActual("@/hooks/useDisplayTimeZone"),
  useDisplayTimeZone: () => mockDisplayTimeZone,
}));

jest.useFakeTimers();

describe("useCountdown", () => {
  let now: number;
  let nowSpy: jest.SpyInstance<number, []>;

  beforeEach(() => {
    now = 1600000000000;
    nowSpy = jest.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    jest.clearAllTimers();
    nowSpy.mockRestore();
    mockDisplayTimeZone = LOCAL_DISPLAY_TIME_ZONE;
  });

  it("returns empty string when target is null", () => {
    const { result } = renderHook(() => useCountdown(null));
    expect(result.current).toBe("");
  });

  it('updates countdown over time and ends at "Now"', () => {
    const target = now + 2 * 60 * 60 * 1000; // 2 hours
    const { result } = renderHook(() => useCountdown(target));
    expect(result.current).toBe("in 2h 0m");

    // advance 5 minutes (interval < 1 day -> 5 minutes)
    act(() => {
      now += 5 * 60 * 1000;
      jest.advanceTimersByTime(5 * 60 * 1000);
    });
    expect(result.current).toBe("in 1h 55m");

    // advance past target time
    act(() => {
      now = target + 1000;
      jest.advanceTimersByTime(5 * 60 * 1000);
    });
    expect(result.current).toBe("Now");
  });

  it("updates the supplied short message across the hour boundary", () => {
    const target = now + 60 * 60 * 1000;
    const { result } = renderHook(() =>
      useCountdown(target, (hours, minutes) => `${hours}:${minutes}`)
    );
    expect(result.current).toBe("1:0");
    act(() => {
      now += 5 * 60 * 1000;
      jest.advanceTimersByTime(5 * 60 * 1000);
    });
    expect(result.current).toBe("0:55");
  });

  it("switches from hourly to five-minute updates on the last day", () => {
    const minute = 60_000;
    const target = now + (24 * 60 + 1) * minute;
    const { result } = renderHook(() => useCountdownState(target));
    act(() => {
      now += minute;
      jest.advanceTimersByTime(minute);
    });
    expect(result.current.text).toBe("in 1d 0h");
    act(() => {
      now += 5 * minute;
      jest.advanceTimersByTime(5 * minute);
    });
    expect(result.current).toEqual({ now, text: "in 23h 55m" });
  });

  it("tightens the cadence and expires at the deadline without a parent render", () => {
    const minute = 60_000;
    const target = now + 66 * minute;
    const { result } = renderHook(() => useCountdownState(target));
    const advance = (duration: number) => {
      act(() => {
        now += duration;
        jest.advanceTimersByTime(duration);
      });
    };

    advance(5 * minute);
    expect(result.current).toEqual({ now, text: "in 1h 1m" });
    advance(minute);
    expect(result.current.text).toBe("in 1h 0m");
    advance(minute);
    expect(result.current).toEqual({ now, text: "in 59m" });
    advance(59 * minute);
    expect(result.current).toEqual({ now: target, text: "Now" });
    expect(jest.getTimerCount()).toBe(0);
  });

  it("replaces an expired target and cancels any pending tick", () => {
    const { result, rerender, unmount } = renderHook(
      (target: number | null) => useCountdownState(target),
      { initialProps: (now - 1) as number | null }
    );
    expect(jest.getTimerCount()).toBe(0);
    now += 86_400_000;
    rerender(now + 25_000);
    expect(result.current).toEqual({ now, text: "in 0m" });
    act(() => {
      now += 25_000;
      jest.advanceTimersByTime(25_000);
    });
    expect(result.current.text).toBe("Now");
    expect(jest.getTimerCount()).toBe(0);
    rerender(now + 100_000);
    expect(jest.getTimerCount()).toBe(1);
    rerender(null);
    expect(result.current.text).toBe("");
    expect(jest.getTimerCount()).toBe(0);
    rerender(now + 80_000);
    unmount();
    expect(jest.getTimerCount()).toBe(0);
  });

  it("dates a distant target in the display zone", () => {
    // 00:30 UTC on Sep 24 is Sep 24 in UTC but Sep 23 in Los Angeles.
    const target = Date.UTC(2020, 8, 24, 0, 30);
    const dateIn = (timeZone: string) =>
      new Date(target).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        timeZone,
      });

    mockDisplayTimeZone = { timeZone: "America/Los_Angeles", isLocal: false };
    const { result, rerender } = renderHook(() => useCountdown(target));
    expect(result.current).toBe(dateIn("America/Los_Angeles"));

    mockDisplayTimeZone = { timeZone: "UTC", isLocal: false };
    rerender();
    expect(result.current).toBe(dateIn("UTC"));
    expect(result.current).not.toBe(dateIn("America/Los_Angeles"));
  });
});
