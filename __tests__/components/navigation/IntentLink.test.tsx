import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";

import IntentLink from "@/components/navigation/IntentLink";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    prefetch,
    children,
    ...props
  }: {
    readonly prefetch?: boolean | null;
    readonly children?: ReactNode;
    readonly href: string;
  }) => (
    <a {...props} data-prefetch={String(prefetch)}>
      {children}
    </a>
  ),
}));

const link = () => screen.getByRole("link", { name: "Waves" });

describe("IntentLink", () => {
  it("does not prefetch a link that is only visible", () => {
    render(<IntentLink href="/waves">Waves</IntentLink>);

    expect(link()).toHaveAttribute("href", "/waves");
    expect(link()).toHaveAttribute("data-prefetch", "false");
  });

  it.each([
    ["pointer", () => fireEvent.pointerEnter(link())],
    ["keyboard focus", () => fireEvent.focus(link())],
    ["touch", () => fireEvent.touchStart(link())],
  ])("restores the default prefetch on %s", (_name, showIntent) => {
    render(<IntentLink href="/waves">Waves</IntentLink>);

    showIntent();

    expect(link()).toHaveAttribute("data-prefetch", "null");
  });

  it("still calls the caller's own handlers", () => {
    const onPointerEnter = jest.fn();
    const onFocus = jest.fn();
    const onTouchStart = jest.fn();
    render(
      <IntentLink
        href="/waves"
        onPointerEnter={onPointerEnter}
        onFocus={onFocus}
        onTouchStart={onTouchStart}
      >
        Waves
      </IntentLink>
    );

    fireEvent.pointerEnter(link());
    fireEvent.focus(link());
    fireEvent.touchStart(link());

    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onTouchStart).toHaveBeenCalledTimes(1);
  });

  describe("prefetchWhenIdle", () => {
    const idleHost = globalThis as { requestIdleCallback?: unknown };
    const originalRequestIdleCallback = idleHost.requestIdleCallback;
    const requestIdleCallback = jest.fn();

    beforeEach(() => {
      jest.useFakeTimers();
      requestIdleCallback.mockReset();
      idleHost.requestIdleCallback = requestIdleCallback;
    });

    afterEach(() => {
      jest.useRealTimers();
      idleHost.requestIdleCallback = originalRequestIdleCallback;
    });

    // First: a page settles once, so later tests start already settled.
    it("cancels when it is turned off or removed first", () => {
      const { rerender, unmount } = render(
        <IntentLink href="/waves" prefetchWhenIdle>
          Waves
        </IntentLink>
      );
      rerender(<IntentLink href="/waves">Waves</IntentLink>);
      act(() => jest.advanceTimersByTime(10_000));

      expect(requestIdleCallback).not.toHaveBeenCalled();
      expect(link()).toHaveAttribute("data-prefetch", "false");
      unmount();
    });

    it("prefetches two seconds after load, once the browser is idle", () => {
      render(
        <IntentLink href="/waves" prefetchWhenIdle>
          Waves
        </IntentLink>
      );

      act(() => jest.advanceTimersByTime(1999));
      expect(requestIdleCallback).not.toHaveBeenCalled();

      act(() => jest.advanceTimersByTime(1));
      expect(link()).toHaveAttribute("data-prefetch", "false");

      act(() => requestIdleCallback.mock.calls[0][0]());
      expect(link()).toHaveAttribute("data-prefetch", "null");
    });
  });
});
