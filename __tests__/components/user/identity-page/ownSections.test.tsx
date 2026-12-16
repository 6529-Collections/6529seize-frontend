import { act, render, screen } from "@testing-library/react";
import { ChainSection } from "@/components/chain-identity/chainIdentityUi";
import {
  closeOwnSections,
  KEEP_IN_VIEW_MS,
  useBringIntoView,
} from "@/components/user/identity-page/ownSections";

const SECTION = "chain-identity-fees";

function Tab() {
  useBringIntoView(true, [SECTION]);
  return (
    <ChainSection id={SECTION} heading="Balances for fees">
      <button type="button">Get funds</button>
    </ChainSection>
  );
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
    globalThis.scrollY = 0;
    scroll.mockRestore();
    jest.useRealTimers();
    globalThis.ResizeObserver = RealResizeObserver;
    globalThis.history.replaceState(null, "", "/");
  });

  it("focuses a linked heading once and lets the user move on", () => {
    render(<Tab />);
    expect(screen.getByRole("heading")).toHaveFocus();
    const button = screen.getByRole("button");
    button.focus();
    act(() => jest.advanceTimersByTime(20));
    expect(button).toHaveFocus();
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

  it("stops keeping it there once the page scrolls by other means, such as a scrollbar drag", () => {
    render(<Tab />);
    act(() => jest.advanceTimersByTime(300));
    expect(scroll).toHaveBeenCalledTimes(2);
    act(() => pageResized?.());
    // The window scrolls where this code didn't put it, with no wheel,
    // touch, pointer or key.
    act(() => {
      globalThis.scrollY = 480;
      globalThis.dispatchEvent(new Event("scroll"));
    });
    expect(watching).toBe(false);
    act(() => jest.advanceTimersByTime(KEEP_IN_VIEW_MS));
    expect(scroll).toHaveBeenCalledTimes(2);
  });

  it("keeps it there through its own scrolls, and the page's own right after a navigation", () => {
    render(<Tab />);
    // Next.js's scroll after a navigation, before the section's next frame.
    act(() => {
      globalThis.scrollY = 0;
      globalThis.dispatchEvent(new Event("scroll"));
      globalThis.scrollY = 120;
      globalThis.dispatchEvent(new Event("scroll"));
    });
    expect(watching).toBe(true);
    act(() => jest.advanceTimersByTime(300));
    // A scroll event for where this code left the window.
    act(() => {
      globalThis.dispatchEvent(new Event("scroll"));
    });
    expect(watching).toBe(true);
    act(() => pageResized?.());
    act(() => jest.advanceTimersByTime(20));
    expect(scroll).toHaveBeenCalledTimes(3);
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
