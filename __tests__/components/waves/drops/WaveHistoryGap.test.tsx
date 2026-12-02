import { act, render } from "@testing-library/react";
import { WaveHistoryGap } from "@/components/waves/drops/WaveHistoryGap";

const mockFetchNextPageForWave = jest.fn();
jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => ({
    fetchNextPageForWave: mockFetchNextPageForWave,
  }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

let observerCallbacks: IntersectionObserverCallback[] = [];

beforeEach(() => {
  observerCallbacks = [];
  mockFetchNextPageForWave.mockReset().mockResolvedValue({ drops: [] });
  window.IntersectionObserver = jest.fn(
    (callback: IntersectionObserverCallback) => {
      observerCallbacks.push(callback);
      return {
        observe: jest.fn(),
        disconnect: jest.fn(),
        unobserve: jest.fn(),
        takeRecords: () => [],
        root: null,
        rootMargin: "200px",
        thresholds: [0],
      };
    }
  );
});

const intersect = () => {
  const callback = observerCallbacks.at(-1);
  if (!callback) throw new Error("No observer");
  callback(
    [{ isIntersecting: true } as IntersectionObserverEntry],
    {} as IntersectionObserver
  );
};

const renderGap = (suspendAutoLoad: boolean) => {
  const container = document.createElement("div");
  const props = {
    waveId: "wave",
    gap: { newerThan: 39, olderThan: 102 },
    scrollContainerRef: { current: container },
    onAnnounce: jest.fn(),
  };
  const view = render(
    <WaveHistoryGap {...props} suspendAutoLoad={suspendAutoLoad} />
  );
  return {
    resume: () =>
      view.rerender(<WaveHistoryGap {...props} suspendAutoLoad={false} />),
  };
};

it("does not fill the gap on its own while automatic loading is held", () => {
  renderGap(true);

  expect(observerCallbacks).toHaveLength(0);
  expect(mockFetchNextPageForWave).not.toHaveBeenCalled();
});

it("fills the gap once the hold ends and the marker comes near", async () => {
  const { resume } = renderGap(true);

  resume();
  await act(async () => {
    intersect();
  });

  expect(mockFetchNextPageForWave).toHaveBeenCalledTimes(1);
  expect(mockFetchNextPageForWave).toHaveBeenCalledWith(
    expect.objectContaining({
      waveId: "wave",
      gap: { newerThan: 39, olderThan: 102 },
    })
  );
});
