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

const intersect = async () => {
  const callback = observerCallbacks.at(-1);
  if (!callback) throw new Error("No observer");
  await act(async () => {
    callback(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver
    );
  });
};

/**
 * A 200px-tall scroll container whose scrollTop the test moves, and the gap
 * marker below its middle (as when a reader lands above the gap).
 */
const renderGap = (suspendAutoLoad: boolean) => {
  const container = document.createElement("div");
  let scrollTop = 500;
  Object.defineProperty(container, "scrollTop", {
    configurable: true,
    get: () => scrollTop,
  });
  jest
    .spyOn(container, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 0, 300, 200));
  const props = {
    waveId: "wave",
    gap: { newerThan: 39, olderThan: 102 },
    scrollContainerRef: { current: container },
    onAnnounce: jest.fn(),
  };
  const view = render(
    <WaveHistoryGap {...props} suspendAutoLoad={suspendAutoLoad} />
  );
  const marker = view.container.firstElementChild;
  if (!(marker instanceof HTMLElement)) throw new Error("No marker");
  jest
    .spyOn(marker, "getBoundingClientRect")
    .mockReturnValue(new DOMRect(0, 180, 300, 40));
  return {
    scrollTo: (top: number) => {
      scrollTop = top;
      container.dispatchEvent(new Event("scroll"));
    },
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
  await intersect();

  expect(mockFetchNextPageForWave).toHaveBeenCalledTimes(1);
  expect(mockFetchNextPageForWave).toHaveBeenCalledWith(
    expect.objectContaining({
      waveId: "wave",
      gap: { newerThan: 39, olderThan: 102 },
    })
  );
});

it("lets the reader's place, not the jump's own scrolling, pick the first fill", async () => {
  const gap = renderGap(true);

  // The jump scrolls up to its target while loading is held.
  gap.scrollTo(200);
  gap.resume();
  await intersect();

  // The marker is below the middle, so the reader is above the gap.
  expect(mockFetchNextPageForWave).toHaveBeenCalledWith(
    expect.objectContaining({ direction: "newer" })
  );
});

it("follows the reader's own scrolling when loading is not held", async () => {
  const gap = renderGap(false);

  gap.scrollTo(200);
  await intersect();

  expect(mockFetchNextPageForWave).toHaveBeenCalledWith(
    expect.objectContaining({ direction: "older" })
  );
});
