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
  globalThis.IntersectionObserver = jest.fn(
    (callback: IntersectionObserverCallback) => {
      const observer = { observe: jest.fn(), unobserve, disconnect };
      update = (target, shown) =>
        callback(
          [{ target, isIntersecting: shown } as IntersectionObserverEntry],
          observer as unknown as IntersectionObserver
        );
      return observer;
    }
  ) as unknown as typeof IntersectionObserver;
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
