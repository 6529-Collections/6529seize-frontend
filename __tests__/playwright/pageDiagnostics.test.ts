import { EventEmitter } from "node:events";
import type { Page, TestInfo } from "@playwright/test";
import {
  attachPageDiagnostics,
  attachPageDiagnosticsArtifact,
} from "../../tests/support/pageAssertions";
import {
  assertNoFailedResponses,
  assertNoPageErrors,
} from "../../tests/support/consoleDiagnostics";

jest.mock("@playwright/test", () => ({ expect: jest.fn() }));

const observedAt = "2026-09-16T14:32:09.000Z";

function request(url: string, errorText = "net::ERR_CONNECTION_RESET") {
  return {
    url: () => url,
    method: () => "GET",
    resourceType: () => "fetch",
    failure: () => ({ errorText }),
  };
}

describe("Playwright network evidence", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(observedAt));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("records UTC time, transport reason and endpoint without URL credentials", async () => {
    const events = new EventEmitter();
    const diagnostics = attachPageDiagnostics(events as unknown as Page);
    events.emit(
      "requestfailed",
      request(
        "https://user:password@api.6529.io/api/settings?token=private#secret"
      )
    );
    expect(diagnostics.networkFailures).toEqual([
      `${observedAt} net::ERR_CONNECTION_RESET GET fetch https://api.6529.io/api/settings`,
    ]);
    expect(diagnostics.failedResponses).toEqual([]);

    const attach = jest.fn();
    await attachPageDiagnosticsArtifact(
      {
        attach,
        config: { failOnFlakyTests: true },
        project: { retries: 2 },
      } as unknown as TestInfo,
      diagnostics
    );
    expect(attach).toHaveBeenCalledWith(
      "playwright-page-diagnostics.txt",
      expect.objectContaining({
        body: expect.stringContaining(diagnostics.networkFailures![0]!),
      })
    );
    expect(attach.mock.calls[0][1].body).not.toMatch(/password|private|secret/);
    expect(attach.mock.calls[0][1].body).toContain(
      "Playwright policy: failOnFlakyTests=true; retries=2"
    );
  });

  it("adds timestamped 5xx evidence while retaining the failing assertion", () => {
    const events = new EventEmitter();
    const diagnostics = attachPageDiagnostics(events as unknown as Page);
    const failedRequest = request("https://6529.io/waves?_rsc=example");
    events.emit("response", {
      status: () => 502,
      request: () => failedRequest,
      url: failedRequest.url,
    });
    expect(diagnostics.networkFailures).toEqual([
      `${observedAt} HTTP 502 GET fetch https://6529.io/waves`,
    ]);
    expect(() => assertNoFailedResponses(diagnostics)).toThrow(
      "502 GET https://6529.io/waves?_rsc=example"
    );
  });

  it("does not mistake HTTP success or a guard abort for an HTTP 5xx", () => {
    const events = new EventEmitter();
    const diagnostics = attachPageDiagnostics(events as unknown as Page);
    events.emit("response", { status: () => 200 });
    events.emit(
      "requestfailed",
      request("https://telemetry.example/", "net::ERR_BLOCKED_BY_CLIENT")
    );
    expect(diagnostics.networkFailures).toEqual([
      `${observedAt} net::ERR_BLOCKED_BY_CLIENT GET fetch https://telemetry.example/`,
    ]);
    expect(() => assertNoFailedResponses(diagnostics)).not.toThrow();
  });

  it("omits malformed URLs and handles unavailable failure details", () => {
    const events = new EventEmitter();
    const diagnostics = attachPageDiagnostics(events as unknown as Page);
    events.emit("requestfailed", {
      ...request("private unparseable value"),
      failure: () => null,
    });
    expect(diagnostics.networkFailures).toEqual([
      `${observedAt} unknown transport failure GET fetch [invalid URL]`,
    ]);
    events.emit("requestfailed", request("data:text/plain,private-content"));
    expect(diagnostics.networkFailures?.[1]).toBe(
      `${observedAt} net::ERR_CONNECTION_RESET GET fetch [non-HTTP URL]`
    );
  });
});

describe("WebKit fetches refused during a pending main-frame navigation", () => {
  const fetchUrl = "http://127.0.0.1:4001/api/dm-drops/unread/snapshot";
  const refusedFetch = `Fetch API cannot load ${fetchUrl} due to access control checks.\n    at sessionAwareFetch (http://localhost:3001/_next/static/chunks/services.js:1:1)`;
  const forgivenLine = `[page-diagnostics] forgave navigation-cancelled fetch ${fetchUrl} during navigation to http://localhost:3001/playwright/curations requested 2026-09-16T14:32:09.000Z committed 2026-09-16T14:32:11.000Z`;
  const mainFrame = { name: "main" };
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(observedAt));
    log = jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    log.mockRestore();
    jest.useRealTimers();
  });

  function observePage() {
    const events = new EventEmitter();
    const page = Object.assign(events, { mainFrame: () => mainFrame });
    return {
      events,
      diagnostics: attachPageDiagnostics(page as unknown as Page),
    };
  }

  function navigationRequest(frame: object = mainFrame) {
    return {
      ...request("http://localhost:3001/playwright/curations?tab=1"),
      isNavigationRequest: () => true,
      frame: () => frame,
    };
  }

  function pageError(stack: string) {
    return { message: stack.split("\n")[0], stack };
  }

  it("forgives the exact message inside the navigation window and reports it", async () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    jest.advanceTimersByTime(1000);
    events.emit("pageerror", pageError(refusedFetch));
    jest.advanceTimersByTime(1000);
    events.emit("framenavigated", mainFrame);

    expect(() => assertNoPageErrors(diagnostics)).not.toThrow();
    expect(log).toHaveBeenCalledWith(forgivenLine);

    const attach = jest.fn();
    await attachPageDiagnosticsArtifact(
      {
        attach,
        config: { failOnFlakyTests: false },
        project: { retries: 2 },
      } as unknown as TestInfo,
      diagnostics
    );
    const body: string = attach.mock.calls[0][1].body;
    expect(body).toContain(refusedFetch);
    expect(body).toContain(
      "http://localhost:3001/playwright/curations requested 2026-09-16T14:32:09.000Z committed 2026-09-16T14:32:11.000Z"
    );
    expect(body).toContain(forgivenLine);
  });

  it("forgives it when the navigation fails instead of committing", () => {
    const { events, diagnostics } = observePage();
    const navigation = navigationRequest();
    events.emit("request", navigation);
    events.emit("pageerror", pageError(refusedFetch));
    events.emit("requestfailed", navigation);

    expect(() => assertNoPageErrors(diagnostics)).not.toThrow();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(`failed ${observedAt}`)
    );
  });

  it("fails on the same message one tick after the navigation commits", () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("framenavigated", mainFrame);
    jest.advanceTimersByTime(1);
    events.emit("pageerror", pageError(refusedFetch));

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("fails on the same message without a pending navigation", () => {
    const { events, diagnostics } = observePage();
    events.emit("pageerror", pageError(refusedFetch));

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  });

  it("fails while the navigation has neither committed nor failed", () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("pageerror", pageError(refusedFetch));

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  });

  it("fails when the page logs a CORS rejection", () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("pageerror", pageError(refusedFetch));
    events.emit("console", {
      type: () => "error",
      text: () =>
        "Origin http://localhost:3001 is not allowed by Access-Control-Allow-Origin. Status code: 200",
    });
    events.emit("framenavigated", mainFrame);

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  });

  it("fails when a request to the same URL failed", () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("pageerror", pageError(refusedFetch));
    events.emit(
      "requestfailed",
      request(`${fetchUrl}?retry=1`, "Could not connect to the server.")
    );
    events.emit("framenavigated", mainFrame);

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  });

  it("fails when only a subframe navigation is pending", () => {
    const { events, diagnostics } = observePage();
    const subframe = { name: "subframe" };
    events.emit("request", navigationRequest(subframe));
    events.emit("pageerror", pageError(refusedFetch));
    events.emit("framenavigated", subframe);
    events.emit("framenavigated", mainFrame);

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  });

  it.each([
    [
      "a different suffix",
      `Fetch API cannot load ${fetchUrl} due to access control checks. Status code: 200`,
    ],
    [
      "a missing period",
      `Fetch API cannot load ${fetchUrl} due to access control checks`,
    ],
    [
      "an extra prefix",
      `Unhandled Promise Rejection: Fetch API cannot load ${fetchUrl} due to access control checks.`,
    ],
    [
      "a relative URL",
      "Fetch API cannot load /api/dm-drops/unread/snapshot due to access control checks.",
    ],
    [
      "a non-HTTP URL",
      "Fetch API cannot load data:text/plain,private due to access control checks.",
    ],
    [
      "a trailing line that is not a stack frame",
      `Fetch API cannot load ${fetchUrl} due to access control checks.\nTypeError: boom`,
    ],
  ])("fails on a near-miss message with %s", (_case, message) => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("pageerror", pageError(message));
    events.emit("framenavigated", mainFrame);

    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "Unexpected browser page error"
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("still fails on another page error in the same window", () => {
    const { events, diagnostics } = observePage();
    events.emit("request", navigationRequest());
    events.emit("pageerror", pageError(refusedFetch));
    events.emit("pageerror", pageError("TypeError: boom\n    at render"));
    events.emit("framenavigated", mainFrame);

    let thrown: unknown;
    try {
      assertNoPageErrors(diagnostics);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toContain("TypeError: boom");
    expect((thrown as Error).message).not.toContain("access control checks");
  });
});
