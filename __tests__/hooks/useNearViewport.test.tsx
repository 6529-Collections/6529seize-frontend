import { act, renderHook } from "@testing-library/react";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { useNearViewport } from "@/hooks/useNearViewport";

const intersectionEntry = (
  target: HTMLElement,
  visible: boolean
): IntersectionObserverEntry => ({
  target,
  isIntersecting: visible,
  intersectionRatio: Number(visible),
  boundingClientRect: target.getBoundingClientRect(),
  intersectionRect: target.getBoundingClientRect(),
  rootBounds: null,
  time: 0,
});

const original = globalThis.IntersectionObserver;
afterEach(() => {
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: original,
  });
});

it("waits for viewport observation, follows visibility and disconnects on unmount", () => {
  const element = document.createElement("div");
  const root = document.createElement("div");
  root.setAttribute("data-e2ee-scroll", "");
  root.append(element);
  const targetRef = { current: element };
  let callback: IntersectionObserverCallback | undefined;
  const observe = jest.fn();
  const disconnect = jest.fn();
  const observer = { observe, disconnect } as unknown as IntersectionObserver;
  const constructor = jest.fn((notify: IntersectionObserverCallback) => {
    callback = notify;
    return observer;
  });
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: constructor,
  });
  const { result, unmount } = renderHook(() =>
    useNearViewport(targetRef, "400px 0px")
  );
  expect(result.current).toBe(false);
  expect(constructor).toHaveBeenCalledWith(expect.any(Function), {
    root,
    rootMargin: "400px 0px",
  });
  expect(observe).toHaveBeenCalledWith(element);
  act(() => callback?.([intersectionEntry(element, true)], observer));
  expect(result.current).toBe(true);
  act(() => callback?.([intersectionEntry(element, false)], observer));
  expect(result.current).toBe(false);
  unmount();
  expect(disconnect).toHaveBeenCalledTimes(1);
});

it("uses the supplied scroll root", () => {
  const element = document.createElement("div");
  const root = document.createElement("div");
  const targetRef = { current: element };
  const rootRef = { current: root };
  const constructor = jest.fn(() => ({
    observe: jest.fn(),
    disconnect: jest.fn(),
  }));
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: constructor,
  });
  const { unmount } = renderHook(() =>
    useNearViewport(targetRef, "600px 0px", rootRef)
  );
  expect(constructor).toHaveBeenCalledWith(expect.any(Function), {
    root,
    rootMargin: "600px 0px",
  });
  unmount();
});

it("batches rows by scroll root and stops tracking only the departing row", () => {
  const root = { current: document.createElement("section") };
  const first = document.createElement("li");
  const second = document.createElement("li");
  const observer = {
    observe: jest.fn(),
    unobserve: jest.fn(),
    disconnect: jest.fn(),
  };
  const constructor = jest.fn(
    (_notify: IntersectionObserverCallback) => observer
  );
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: constructor,
  });
  const watch = (current: HTMLElement) => {
    const ref = { current };
    return renderHook(() => useNearViewport(ref, "600px 0px", root));
  };
  const a = watch(first);
  const sameRow = watch(first);
  const b = watch(second);
  expect(constructor).toHaveBeenCalledTimes(1);
  const notify = constructor.mock.calls[0]![0];
  const deliver = (...entries: IntersectionObserverEntry[]) =>
    act(() => notify(entries, observer as unknown as IntersectionObserver));
  deliver(intersectionEntry(first, true), intersectionEntry(second, true));
  expect(a.result.current).toBe(true);
  expect(sameRow.result.current).toBe(true);
  expect(b.result.current).toBe(true);
  const late = watch(first);
  expect(observer.observe).toHaveBeenCalledTimes(2);
  expect(late.result.current).toBe(true);
  a.unmount();
  expect(observer.unobserve).not.toHaveBeenCalled();
  deliver(intersectionEntry(first, false));
  expect(sameRow.result.current).toBe(false);
  expect(late.result.current).toBe(false);
  late.unmount();
  expect(observer.unobserve).not.toHaveBeenCalled();
  sameRow.unmount();
  expect(observer.unobserve).toHaveBeenCalledWith(first);
  expect(observer.disconnect).not.toHaveBeenCalled();
  deliver(intersectionEntry(first, false), intersectionEntry(second, false));
  expect(b.result.current).toBe(false);
  b.unmount();
  expect(observer.disconnect).toHaveBeenCalledTimes(1);
});

it("keeps server rendering deferred and supports clients without IntersectionObserver", () => {
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    writable: true,
    value: undefined,
  });
  const targetRef = { current: document.createElement("div") };
  const { result, unmount } = renderHook(() =>
    useNearViewport(targetRef, "400px 0px")
  );
  expect(result.current).toBe(true);
  unmount();
  function ServerProbe() {
    const near = useNearViewport(targetRef, "400px 0px");
    return createElement("span", { "data-visible": String(near) });
  }
  expect(renderToString(createElement(ServerProbe))).toContain(
    'data-visible="false"'
  );
});
