import { render } from "@testing-library/react";

import WavesWarmup from "@/components/layout/sidebar/WavesWarmup";

const mockRouter = { prefetch: jest.fn() };
jest.mock("next/navigation", () => ({ useRouter: () => mockRouter }));

const idleHost = globalThis as { requestIdleCallback?: unknown };
const originalRequestIdleCallback = idleHost.requestIdleCallback;
const requestIdleCallback = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  mockRouter.prefetch.mockReset();
  requestIdleCallback.mockReset();
  idleHost.requestIdleCallback = requestIdleCallback;
});

afterEach(() => {
  jest.useRealTimers();
  idleHost.requestIdleCallback = originalRequestIdleCallback;
});

it("prefetches Waves two seconds after load, once the browser is idle", () => {
  render(<WavesWarmup />);

  jest.advanceTimersByTime(1999);
  expect(requestIdleCallback).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(mockRouter.prefetch).not.toHaveBeenCalled();
  requestIdleCallback.mock.calls[0][0]();

  expect(mockRouter.prefetch).toHaveBeenCalledTimes(1);
  expect(mockRouter.prefetch).toHaveBeenCalledWith("/waves");
});

it.each([1000, 2000])("does nothing when removed after %i ms", (elapsed) => {
  const { unmount } = render(<WavesWarmup />);
  jest.advanceTimersByTime(elapsed);
  unmount();
  jest.advanceTimersByTime(10_000);
  requestIdleCallback.mock.calls.forEach(([task]) => task());

  expect(mockRouter.prefetch).not.toHaveBeenCalled();
});
