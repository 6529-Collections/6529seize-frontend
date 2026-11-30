import { act, fireEvent, render } from "@testing-library/react";
import { LiveThumbnail } from "@/components/museum/catalogue/LiveThumbnail";

const SRC = "https://generator.artblocks.io/1/0xa7d8/100000031";

type ObserverCallback = (entries: Array<{ isIntersecting: boolean }>) => void;

let observers: Array<{
  callback: ObserverCallback;
  options: { rootMargin?: string } | undefined;
  disconnect: jest.Mock;
}> = [];
let reducedMotion = false;

beforeEach(() => {
  observers = [];
  reducedMotion = false;
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: class {
      constructor(
        callback: ObserverCallback,
        options?: { rootMargin?: string }
      ) {
        observers.push({ callback, options, disconnect: this.disconnect });
      }
      observe = jest.fn();
      disconnect = jest.fn();
    },
  });
  Object.defineProperty(globalThis, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query === "(prefers-reduced-motion: reduce)" && reducedMotion,
      media: query,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
    }),
  });
});

function show() {
  return render(
    <LiveThumbnail src={SRC} caption="Casey Reas, Century 31, 2022" />
  );
}

function scroll(isIntersecting: boolean) {
  act(() => {
    for (const observer of observers) observer.callback([{ isIntersecting }]);
  });
}

describe("LiveThumbnail", () => {
  it("runs the generator only while the card is in view or near it", () => {
    const { container, unmount } = show();
    expect(container.querySelector("iframe")).toBeNull();
    expect(observers).toHaveLength(1);
    expect(observers[0]?.options?.rootMargin).toBe("200px");

    scroll(true);
    const frame = container.querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(SRC);
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("aria-hidden")).toBe("true");
    expect(frame?.getAttribute("tabindex")).toBe("-1");

    scroll(false);
    expect(container.querySelector("iframe")).toBeNull();

    unmount();
    expect(observers[0]?.disconnect).toHaveBeenCalled();
  });

  it("pauses on request and plays again", () => {
    const { container, getByRole } = show();
    scroll(true);
    expect(container.querySelector("iframe")).not.toBeNull();

    fireEvent.click(
      getByRole("button", { name: "Pause Casey Reas, Century 31, 2022" })
    );
    expect(container.querySelector("iframe")).toBeNull();

    fireEvent.click(
      getByRole("button", { name: "Play Casey Reas, Century 31, 2022" })
    );
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe(SRC);
  });

  it("starts paused under reduced motion, with a Play button", () => {
    reducedMotion = true;
    const { container, getByRole } = show();
    scroll(true);
    expect(container.querySelector("iframe")).toBeNull();
    const play = getByRole("button", {
      name: "Play Casey Reas, Century 31, 2022",
    });
    expect(play.textContent).toBe("Play");

    fireEvent.click(play);
    expect(container.querySelector("iframe")?.getAttribute("src")).toBe(SRC);
  });
});
