import { watchHomeIndicators } from "@/components/home/watchHomeIndicators";

it("bounds visible motion and suspends hidden, late and offscreen indicators", async () => {
  const previous = globalThis.IntersectionObserver;
  let update: (target: HTMLElement, shown: boolean) => void = () => {};
  const unobserve = jest.fn();
  const disconnect = jest.fn();
  const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(false);
  const root = document.createElement("div");
  const ping = document.createElement("span");
  const late = document.createElement("div");
  ping.className = "tw-animate-[ping_2.4s_linear_infinite]";
  late.className = "motion-safe:tw-animate-pulse";
  root.append(ping);
  globalThis.IntersectionObserver = class implements IntersectionObserver {
    readonly root = null;
    readonly rootMargin = "0px";
    readonly thresholds = [0];
    readonly observe = jest.fn();
    readonly unobserve = unobserve;
    readonly disconnect = disconnect;
    readonly takeRecords = () => [];

    constructor(callback: IntersectionObserverCallback) {
      update = (target, shown) => {
        const bounds = target.getBoundingClientRect();
        callback(
          [
            {
              target,
              isIntersecting: shown,
              boundingClientRect: bounds,
              intersectionRect: bounds,
              intersectionRatio: shown ? 1 : 0,
              rootBounds: null,
              time: 0,
            },
          ],
          this
        );
      };
    }
  };
  try {
    const stop = watchHomeIndicators(root);
    expect(ping.style.animationName).toBe("none");
    update(ping, true);
    expect(ping.style.animationName).toBe("");
    expect(ping.style.animationIterationCount).toBe("1");
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(ping.style.animationName).toBe("none");
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(ping.style.animationName).toBe("");
    root.append(late);
    await Promise.resolve();
    expect(late.style.animationName).toBe("none");
    update(late, true);
    update(late, false);
    expect(late.style.animationName).toBe("none");
    late.remove();
    await Promise.resolve();
    expect(unobserve).toHaveBeenCalledWith(late);
    expect(late.style.animationName).toBe("");
    stop?.();
    expect(disconnect).toHaveBeenCalled();
    expect(ping.style.animationIterationCount).toBe("");
  } finally {
    hidden.mockRestore();
    globalThis.IntersectionObserver = previous;
  }
});
