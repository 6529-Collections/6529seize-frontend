import { act, render } from "@testing-library/react";
import {
  closeOwnSections,
  KEEP_IN_VIEW_MS,
  useBringIntoView,
} from "@/components/user/identity-page/ownSections";

const SECTION = "chain-identity-fees";

function Tab() {
  useBringIntoView(true, [SECTION]);
  return <section id={SECTION} />;
}

/** The page's size changing, as a part above the section finishes reading. */
let pageResized: (() => void) | null = null;
let watching = false;
const RealResizeObserver = globalThis.ResizeObserver;

describe("useBringIntoView", () => {
  let scroll: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    pageResized = null;
    watching = false;
    globalThis.ResizeObserver = class {
      constructor(callback: ResizeObserverCallback) {
        pageResized = () => callback([], this as unknown as ResizeObserver);
      }
      observe() {
        watching = true;
      }
      unobserve() {}
      disconnect() {
        watching = false;
      }
    } as unknown as typeof ResizeObserver;
    closeOwnSections();
    globalThis.history.replaceState(null, "", `/northlight/wallets#${SECTION}`);
    scroll = jest.spyOn(Element.prototype, "scrollIntoView");
  });

  afterEach(() => {
    scroll.mockRestore();
    jest.useRealTimers();
    globalThis.ResizeObserver = RealResizeObserver;
    globalThis.history.replaceState(null, "", "/");
  });

  it("keeps the section a link names in view while the page above it settles", () => {
    render(<Tab />);
    expect(scroll).toHaveBeenCalledTimes(1);
    // Next.js scrolls once more a frame after a navigation.
    act(() => jest.advanceTimersByTime(20));
    expect(scroll).toHaveBeenCalledTimes(2);
    // A part above it finishes reading and grows.
    act(() => pageResized?.());
    act(() => jest.advanceTimersByTime(20));
    expect(scroll).toHaveBeenCalledTimes(3);
    const section = document.getElementById(SECTION);
    expect(scroll.mock.contexts.every((target) => target === section)).toBe(
      true
    );
    expect(scroll).toHaveBeenLastCalledWith({ block: "start" });
    // Then the page is the person's again.
    act(() => jest.advanceTimersByTime(KEEP_IN_VIEW_MS));
    expect(watching).toBe(false);
  });

  it("stops keeping it there once the person moves the page", () => {
    render(<Tab />);
    act(() => jest.advanceTimersByTime(20));
    act(() => pageResized?.());
    act(() => {
      globalThis.dispatchEvent(new Event("wheel"));
    });
    expect(watching).toBe(false);
    act(() => jest.advanceTimersByTime(KEEP_IN_VIEW_MS));
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("stops keeping it there once the tab is left", () => {
    const { unmount } = render(<Tab />);
    expect(watching).toBe(true);
    unmount();
    expect(watching).toBe(false);
    act(() => jest.advanceTimersByTime(KEEP_IN_VIEW_MS));
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
