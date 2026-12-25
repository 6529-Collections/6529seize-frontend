import { saveLanguagePreference } from "@/i18n/languagePreference";
import { t } from "@/i18n/messages";
import { act, render, screen } from "@testing-library/react";
import WaveProfileTooltip from "@/components/waves/utils/profile/WaveProfileTooltip";
import { formatRelativeTime } from "@/i18n/format";

jest.mock("@/components/waves/WavePicture", () => () => null);
jest.mock("@/hooks/useDisplayTimeZone", () => ({
  useTimeAgoShort: () => () => "5m",
}));
jest.mock("@/hooks/useWaveById", () => ({
  useWaveById: (id: string) => ({
    wave:
      id === "loaded"
        ? {
            name: "Original name",
            author: { handle: "artist" },
            contributors_overview: [],
            metrics: {
              drops_count: 12000,
              subscribers_count: 34000,
              latest_drop_timestamp: 1_700_000_000_000,
            },
          }
        : null,
  }),
}));

it("localizes the fallback, latest Drop and counts without changing the Wave name", () => {
  const now = jest.spyOn(Date, "now").mockReturnValue(1_700_000_300_000);
  const view = render(<WaveProfileTooltip waveId="pending" />);
  try {
    expect(screen.getByText("Wave pending")).toBeVisible();
    act(() => saveLanguagePreference("de-DE"));
    expect(
      screen.getByText(
        t("de-DE", "waveStreamControls.profileFallback", { id: "pending" })
      )
    ).toBeVisible();
    view.rerender(<WaveProfileTooltip waveId="loaded" />);
    expect(screen.getByText("Original name")).toBeVisible();
    expect(screen.getByText("@artist")).toBeVisible();
    expect(screen.getByText("12.000")).toBeVisible();
    expect(screen.getByText("34.000")).toBeVisible();
    const time = formatRelativeTime("de-DE", -5, "minute", { style: "short" });
    expect(
      screen.getByText(
        t("de-DE", "waveStreamControls.profileLastDrop", { time })
      )
    ).toBeVisible();
  } finally {
    now.mockRestore();
    view.unmount();
    saveLanguagePreference(null);
  }
});
