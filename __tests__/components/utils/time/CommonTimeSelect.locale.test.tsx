import { render } from "@testing-library/react";
import CommonTimeSelect from "@/components/utils/time/CommonTimeSelect";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

describe("Proxy expiry in the mobile time selector", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it("keeps the deadline when the language changes and publishes a sheet edit to the latest listener", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-01-15T12:00:00Z"));
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    const original = jest.fn();
    const next = jest.fn();
    const currentTime = Date.now() + 2 * 60 * 60 * 1000;
    const props = { currentTime, onTimeModeClick: jest.fn() };
    const { rerender } = render(
      <CommonTimeSelect
        {...props}
        timeMode={TimeMode.HOURS}
        onMillis={original}
      />
    );
    expect(original).toHaveBeenCalledWith(currentTime);
    original.mockClear();
    jest.advanceTimersByTime(60_000);
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    rerender(
      <CommonTimeSelect {...props} timeMode={TimeMode.HOURS} onMillis={next} />
    );
    expect(next).not.toHaveBeenCalled();
    rerender(
      <CommonTimeSelect {...props} timeMode={TimeMode.DAYS} onMillis={next} />
    );
    expect(original).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith(Date.now() + 2 * 24 * 60 * 60 * 1000);
  });
});
