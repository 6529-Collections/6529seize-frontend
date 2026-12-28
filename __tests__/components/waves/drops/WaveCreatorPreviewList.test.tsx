import { renderHook } from "@testing-library/react";
import { useWaveCreatorPreviewWaves } from "@/components/waves/drops/WaveCreatorPreviewList";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

const mockUseWaves = jest.fn();

jest.mock("@/hooks/useWaves", () => ({
  useWaves: () => mockUseWaves(),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: jest.fn(),
}));

it.each([
  ["en-US", 1, "Showing 1 wave"],
  ["en-GB", 2, "Showing 2 waves"],
  ["fr-FR", 0, "0 Wave affichée"],
  ["fr-FR", 2, "2 Waves affichées"],
  ["ja-JP", 3, "Waveを3件表示中"],
] as const)("labels the loaded Waves in %s for %i", (locale, count, label) => {
  jest.mocked(useBrowserLocale).mockReturnValue(locale);
  mockUseWaves.mockReturnValue({
    waves: Array.from({ length: count }),
    status: "success",
  });
  const { result } = renderHook(() =>
    useWaveCreatorPreviewWaves({ identity: "artist", enabled: true })
  );
  expect(result.current.waveCountLabel).toBe(label);
});

it("keeps the loading status until the first preview page resolves", () => {
  jest.mocked(useBrowserLocale).mockReturnValue("en-US");
  mockUseWaves.mockReturnValue({ waves: [], status: "pending" });
  const { result } = renderHook(() =>
    useWaveCreatorPreviewWaves({ identity: "artist", enabled: true })
  );
  expect(result.current.waveCountLabel).toBe("Loading waves...");
});
