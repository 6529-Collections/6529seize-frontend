import { fireEvent, render, screen } from "@testing-library/react";
import { ApiPageSortDirection } from "@/generated/models/ApiPageSortDirection";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import MyStreamWavePolls from "@/components/brain/my-stream/MyStreamWavePolls";
import type { ApiWave } from "@/generated/models/ApiWave";

let mockLocale: SupportedLocale = "en-US";
const mockPollRequest = jest.fn();
const mockPollDropdown = jest.fn();
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));

let mockMovedToChain = false;
const mockMovedFor = jest.fn((_wave?: unknown) => mockMovedToChain);
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWaveMovedToChain: (wave?: unknown) => mockMovedFor(wave),
}));
jest.mock("@/hooks/useWavePollDrops", () => ({
  useWavePollDrops: (request: unknown) => {
    mockPollRequest(request);
    return {
      drops: [],
      fetchNextPage: jest.fn(),
      hasNextPage: false,
      isError: false,
      isFetching: false,
      isFetchingNextPage: false,
      refetch: jest.fn(),
    };
  },
}));
jest.mock("@/hooks/waves/useApprovalWaveStatus", () => ({
  useApprovalWaveStatus: () => ({
    winningThreshold: null,
    winningThresholdMinDurationMs: null,
  }),
}));
jest.mock("@/hooks/useIsMobileLayoutViewport", () => ({
  __esModule: true,
  default: () => false,
}));
jest.mock("@/hooks/useIntersectionObserver", () => ({
  useIntersectionObserver: () => ({ current: null }),
}));
jest.mock("@/components/waves/drops/Drop", () => ({
  __esModule: true,
  default: () => null,
  DropLocation: { WAVE: "WAVE" },
}));
jest.mock("@/components/utils/select/dropdown/CommonDropdown", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockPollDropdown(props);
    return null;
  },
}));

const wave = { id: "wave-1", stays_on_site: false } as unknown as ApiWave;
const LINE = "Polls made on the 6529 Network don't show on 6529.io yet.";

describe("MyStreamWavePolls after the switch-on", () => {
  afterEach(() => {
    mockMovedToChain = false;
    mockLocale = "en-US";
    localStorage.removeItem("wavePollSort_wave-1");
    localStorage.removeItem("wavePollState_wave-1");
  });

  it("translates poll choices without localizing stored or API values", () => {
    mockLocale = "fr-FR";
    localStorage.setItem("wavePollSort_wave-1", JSON.stringify("CLOSING_SOON"));
    render(<MyStreamWavePolls wave={wave} onDropClick={jest.fn()} />);

    const open = t(mockLocale, "waveStreamControls.pollFilterOpen");
    const filter = screen.getByText(open);
    expect(filter).toHaveAccessibleName(open);
    fireEvent.click(filter);
    expect(
      screen.getByText(t(mockLocale, "waveStreamControls.pollEmptyOpen"))
    ).toBeVisible();
    expect(localStorage.getItem("wavePollState_wave-1")).toBe(
      JSON.stringify("OPEN")
    );
    expect(mockPollRequest).toHaveBeenLastCalledWith(
      expect.objectContaining({
        state: "OPEN",
        sort: "closing_time",
        sortDirection: ApiPageSortDirection.Asc,
      })
    );
    expect(mockPollDropdown).toHaveBeenLastCalledWith(
      expect.objectContaining({
        activeItem: "CLOSING_SOON",
        items: expect.arrayContaining([
          expect.objectContaining({
            value: "CLOSING_SOON",
            label: t(mockLocale, "waveStreamControls.pollSortClosingSoon"),
          }),
        ]),
      })
    );
  });

  it("says polls made on the 6529 Network don't show here yet, in a wave that moved", () => {
    mockMovedToChain = true;
    render(<MyStreamWavePolls wave={wave} onDropClick={jest.fn()} />);
    expect(screen.getByText(LINE)).toBeInTheDocument();
    expect(mockMovedFor).toHaveBeenCalledWith(wave);
  });

  it("says nothing of the kind anywhere else", () => {
    render(<MyStreamWavePolls wave={wave} onDropClick={jest.fn()} />);
    expect(screen.queryByText(LINE)).toBeNull();
  });
});
