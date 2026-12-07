import {
  APP_TOAST_EVENT,
  readAppToastRequest,
  requestAppToast,
} from "@/components/utils/toast/appToastRequest";

// Longer titles are ignored, not truncated.
const MAX_APP_TOAST_TITLE_LENGTH = 200;

const withDetail = (detail: unknown) =>
  new CustomEvent(APP_TOAST_EVENT, { detail });

describe("readAppToastRequest", () => {
  it.each(["success", "error"] as const)("reads a %s request", (type) => {
    expect(
      readAppToastRequest(withDetail({ type, title: "Saved to Downloads." }))
    ).toEqual({ type, title: "Saved to Downloads." });
  });

  it("ignores events without a request", () => {
    expect(readAppToastRequest(new Event(APP_TOAST_EVENT))).toBeNull();
    expect(readAppToastRequest(withDetail(undefined))).toBeNull();
    expect(readAppToastRequest(withDetail(null))).toBeNull();
    expect(readAppToastRequest(withDetail("Saved"))).toBeNull();
    expect(readAppToastRequest(withDetail(42))).toBeNull();
    expect(readAppToastRequest(withDetail(["success", "Saved"]))).toBeNull();
  });

  it("ignores wrong types and empty titles", () => {
    expect(
      readAppToastRequest(withDetail({ type: "info", title: "Heads up" }))
    ).toBeNull();
    expect(
      readAppToastRequest(withDetail({ type: "warning", title: "Check" }))
    ).toBeNull();
    expect(
      readAppToastRequest(withDetail({ type: "success", title: 42 }))
    ).toBeNull();
    expect(
      readAppToastRequest(withDetail({ type: "success", title: "   " }))
    ).toBeNull();
    expect(readAppToastRequest(withDetail({ type: "success" }))).toBeNull();
  });

  it("ignores requests with links, handlers, rich content or options", () => {
    const base = { type: "success", title: "Saved to Downloads." };
    for (const extra of [
      { action: { label: "Open", href: "https://example.com" } },
      { action: { label: "Open", onClick: () => undefined } },
      { href: "https://example.com" },
      { description: "More" },
      { autoClose: false },
      { toastId: "x" },
    ]) {
      expect(readAppToastRequest(withDetail({ ...base, ...extra }))).toBeNull();
    }
    expect(
      readAppToastRequest(
        withDetail({ type: "success", title: { $$typeof: "react.element" } })
      )
    ).toBeNull();
  });

  it(`ignores titles longer than ${MAX_APP_TOAST_TITLE_LENGTH} characters`, () => {
    const longest = "x".repeat(MAX_APP_TOAST_TITLE_LENGTH);
    expect(
      readAppToastRequest(withDetail({ type: "error", title: longest }))
    ).toEqual({ type: "error", title: longest });
    expect(
      readAppToastRequest(withDetail({ type: "error", title: `${longest}x` }))
    ).toBeNull();
  });

  it("never throws, even for a detail whose getters throw", () => {
    const hostile = new Proxy(
      {},
      {
        ownKeys: () => {
          throw new Error("trap");
        },
      }
    );
    expect(() => readAppToastRequest(withDetail(hostile))).not.toThrow();
    expect(readAppToastRequest(withDetail(hostile))).toBeNull();
  });

  it("returns the values it checked when a getter changes its answer", () => {
    let titleReads = 0;
    let typeReads = 0;
    const shifty = {};
    Object.defineProperty(shifty, "type", {
      enumerable: true,
      get: () => (typeReads++ === 0 ? "success" : "info"),
    });
    Object.defineProperty(shifty, "title", {
      enumerable: true,
      get: () =>
        titleReads++ === 0
          ? "Saved"
          : { $$typeof: Symbol.for("react.element"), props: {} },
    });
    const request = readAppToastRequest(withDetail(shifty));
    expect(request).toEqual({ type: "success", title: "Saved" });
    expect(typeof request?.title).toBe("string");
    expect(titleReads).toBe(1);
    expect(typeReads).toBe(1);
  });
});

describe("requestAppToast", () => {
  it("dispatches only the type and title", () => {
    const received: unknown[] = [];
    const listener = (event: Event) =>
      received.push((event as CustomEvent<unknown>).detail);
    globalThis.addEventListener(APP_TOAST_EVENT, listener);
    try {
      requestAppToast({
        type: "success",
        title: "Saved to your gallery.",
        ...({ action: { label: "x", href: "https://example.com" } } as object),
      } as { type: "success"; title: string });
    } finally {
      globalThis.removeEventListener(APP_TOAST_EVENT, listener);
    }

    expect(received).toEqual([
      { type: "success", title: "Saved to your gallery." },
    ]);
  });
});
