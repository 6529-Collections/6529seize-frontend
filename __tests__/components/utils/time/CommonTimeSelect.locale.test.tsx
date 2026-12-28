import { useTimeSelection } from "@/components/utils/time/useTimeSelection";
import { render, screen } from "@testing-library/react";
import CommonTimeSelect from "@/components/utils/time/CommonTimeSelect";
import { TimeMode } from "@/components/utils/time/common-time-select.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

function Sheet({
  timeMode,
  currentTime,
}: Readonly<{ timeMode: TimeMode; currentTime: number }>) {
  const { input } = useTimeSelection(currentTime, timeMode);
  return (
    <>
      <CommonTimeSelect {...input} onTimeModeClick={jest.fn()} />
      <output data-testid="expiry">{input.expiryMillis}</output>
    </>
  );
}
describe("Proxy expiry in the mobile time selector", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.resetAllMocks();
  });

  it("keeps the deadline on language changes and updates it when the sheet unit changes", () => {
    jest.useFakeTimers().setSystemTime(new Date("2026-01-15T12:00:00Z"));
    jest.mocked(useBrowserLocale).mockReturnValue("en-US");
    const currentTime = Date.now() + 2 * 60 * 60 * 1000 + 12_345;
    const expiry = () => Number(screen.getByTestId("expiry").textContent);
    const { rerender } = render(
      <Sheet currentTime={currentTime} timeMode={TimeMode.HOURS} />
    );
    expect(expiry()).toBe(currentTime);
    jest.advanceTimersByTime(60_000);
    jest.mocked(useBrowserLocale).mockReturnValue("fr-FR");
    rerender(<Sheet currentTime={currentTime} timeMode={TimeMode.HOURS} />);
    expect(expiry()).toBe(currentTime);
    rerender(<Sheet currentTime={currentTime} timeMode={TimeMode.DAYS} />);
    expect(expiry()).toBe(Date.now() + 2 * 24 * 60 * 60 * 1000);
  });
});
