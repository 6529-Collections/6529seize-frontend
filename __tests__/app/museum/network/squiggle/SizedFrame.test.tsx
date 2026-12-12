import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  SizedFrame,
  type FrameWait,
} from "@/app/museum/network/series/_squiggle/SizedFrame";

const SRC = "https://media.6529.io/ipfs/viewer/index.html#token=6529";
const TITLE = "Chromie Squiggle #6529";
const TIMEOUT = 20_000;

let boxWidth = 400;
let resize: (() => void) | null = null;
const OriginalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  jest.useFakeTimers();
  boxWidth = 400;
  resize = null;
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => boxWidth,
  });
  globalThis.ResizeObserver = class {
    constructor(callback: ResizeObserverCallback) {
      resize = () => callback([], this as unknown as ResizeObserver);
    }
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  jest.useRealTimers();
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
  globalThis.ResizeObserver = OriginalResizeObserver;
});

const cover = (wait: FrameWait) => <p data-testid="cover">{wait}</p>;

function show() {
  return render(
    <SizedFrame src={SRC} title={TITLE} timeoutMs={TIMEOUT} cover={cover} />
  );
}

function coverText(): string | null {
  return screen.queryByTestId("cover")?.textContent ?? null;
}

function frameOf(container: HTMLElement): HTMLIFrameElement {
  const frame = container.querySelector("iframe");
  if (frame === null) throw new Error("No frame mounted.");
  return frame;
}

describe("SizedFrame", () => {
  it("mounts a sandboxed frame at once, covered until it fires load", () => {
    const { container } = show();
    const frame = frameOf(container);
    expect(frame.getAttribute("src")).toBe(SRC);
    expect(frame.getAttribute("title")).toBe(TITLE);
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.hasAttribute("loading")).toBe(false);
    expect(coverText()).toBe("loading");

    fireEvent.load(frame);
    expect(coverText()).toBeNull();
    act(() => {
      jest.advanceTimersByTime(TIMEOUT);
    });
    expect(coverText()).toBeNull();
  });

  it("says the wait has run long after the timeout, and gives way to a late load", () => {
    const { container } = show();
    act(() => {
      jest.advanceTimersByTime(TIMEOUT - 1);
    });
    expect(coverText()).toBe("loading");
    act(() => {
      jest.advanceTimersByTime(1);
    });
    expect(coverText()).toBe("slow");

    fireEvent.load(frameOf(container));
    expect(coverText()).toBeNull();
  });

  it("mounts a fresh frame, with a fresh wait, when the width changes", () => {
    const { container } = show();
    const first = frameOf(container);
    fireEvent.load(first);

    boxWidth = 405;
    act(() => {
      resize?.();
      jest.advanceTimersByTime(150);
    });
    expect(frameOf(container)).toBe(first);
    expect(coverText()).toBeNull();

    boxWidth = 600;
    act(() => {
      resize?.();
      jest.advanceTimersByTime(150);
    });
    expect(frameOf(container)).not.toBe(first);
    expect(coverText()).toBe("loading");
  });

  it("draws nothing over the frame when given no cover", () => {
    const { container } = render(<SizedFrame src={SRC} title={TITLE} />);
    const frame = frameOf(container);
    expect(frame.getAttribute("src")).toBe(SRC);
    act(() => {
      jest.advanceTimersByTime(TIMEOUT);
    });
    expect(frame.parentElement?.children).toHaveLength(1);
  });
});
