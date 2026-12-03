import { EventEmitter } from "node:events";
import type { Page, TestInfo } from "@playwright/test";
import {
  attachPageDiagnostics,
  attachPageDiagnosticsArtifact,
} from "../../tests/support/pageAssertions";
import {
  assertNoFailedResponses,
  assertNoPageErrors,
  type PageDiagnostics,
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
  const origin = "http://localhost:3001";
  const fetchUrl = "http://127.0.0.1:4001/api/dm-drops/unread/snapshot";
  const refusedFetch = (url = fetchUrl) =>
    `Fetch API cannot load ${url} due to access control checks.\n    at sessionAwareFetch (${origin}/_next/static/chunks/services.js:1:1)`;
  const forgivenPrefix = `[page-diagnostics] forgave navigation-cancelled fetch ${fetchUrl} during navigation to ${origin}`;
  let frameUrl = "about:blank";
  const mainFrame = { url: () => frameUrl };
  const subframe = { url: () => `${origin}/frame` };
  let log: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(observedAt));
    frameUrl = "about:blank";
    log = jest.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(() => {
    log.mockRestore();
    jest.useRealTimers();
  });

  function navigationRequest(
    path: string,
    { frame = mainFrame, redirectedFrom = null as object | null } = {}
  ) {
    return {
      ...request(`${origin}${path}?tab=1`),
      isNavigationRequest: () => true,
      frame: () => frame,
      redirectedFrom: () => redirectedFrom,
    };
  }

  type NavigationRequest = ReturnType<typeof navigationRequest>;

  function observePage() {
    const events = new EventEmitter();
    const page = Object.assign(events, { mainFrame: () => mainFrame });
    return {
      events,
      diagnostics: attachPageDiagnostics(page as unknown as Page),
      navigate(
        path = "/playwright/curations",
        options?: Parameters<typeof navigationRequest>[1]
      ) {
        const navigation = navigationRequest(path, options);
        events.emit("request", navigation);
        return navigation;
      },
      commit(navigation: NavigationRequest) {
        events.emit("response", {
          status: () => 200,
          request: () => navigation,
        });
        frameUrl = navigation.url();
        events.emit("framenavigated", mainFrame);
      },
      pageError(message = refusedFetch()) {
        events.emit("pageerror", { message, stack: message });
      },
      consoleError(text: string) {
        events.emit("console", { type: () => "error", text: () => text });
      },
    };
  }

  async function attachFile(
    diagnostics: PageDiagnostics,
    attach = jest.fn<Promise<void>, [string, { body: string }]>(),
    label?: string
  ) {
    await attachPageDiagnosticsArtifact(
      {
        attach,
        config: { failOnFlakyTests: false },
        project: { retries: 2 },
      } as unknown as TestInfo,
      diagnostics,
      label
    );
    return attach;
  }

  function expectRefusedFetchToFail(diagnostics: PageDiagnostics) {
    expect(() => assertNoPageErrors(diagnostics)).toThrow(
      "due to access control checks"
    );
  }

  it("forgives the exact message inside the navigation window and reports it", async () => {
    const page = observePage();
    const navigation = page.navigate();
    jest.advanceTimersByTime(1000);
    page.pageError();
    jest.advanceTimersByTime(1000);
    page.commit(navigation);

    const attach = await attachFile(page.diagnostics);
    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
    const forgiven = `${forgivenPrefix}/playwright/curations requested 2026-09-16T14:32:09.000Z committed 2026-09-16T14:32:11.000Z`;
    expect(log).toHaveBeenCalledWith(forgiven);
    const body = attach.mock.calls[0]?.[1].body;
    expect(body).toContain(refusedFetch());
    expect(body).toContain(
      `${origin}/playwright/curations requested 2026-09-16T14:32:09.000Z committed 2026-09-16T14:32:11.000Z`
    );
    expect(body).toContain(forgiven);
  });

  it("forgives it when the navigation fails instead of committing", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.events.emit("requestfailed", navigation);

    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(`failed ${observedAt}`)
    );
  });

  it("forgives an https fetch URL", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError(refusedFetch("https://api.example.test/api/feed?page=2"));
    page.commit(navigation);

    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("fetch https://api.example.test/api/feed during")
    );
  });

  it("keeps one navigation through its redirect hops", () => {
    const page = observePage();
    const first = page.navigate("/old");
    jest.advanceTimersByTime(1000);
    const redirected = page.navigate("/new", { redirectedFrom: first });
    page.pageError();
    page.commit(redirected);

    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
    expect(page.diagnostics.mainFrameNavigations).toEqual([
      {
        url: `${origin}/new`,
        requestedAt: observedAt,
        committedAt: "2026-09-16T14:32:10.000Z",
      },
    ]);
  });

  it("keeps the window open through a subframe navigation", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.events.emit("framenavigated", subframe);
    page.pageError();
    page.commit(navigation);

    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
  });

  it("does not take a same-document navigation for the commit", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.events.emit("response", {
      status: () => 200,
      request: () => navigation,
    });
    frameUrl = `${origin}/playwright?tab=curations`;
    page.events.emit("framenavigated", mainFrame);
    jest.advanceTimersByTime(1000);
    page.pageError();

    expectRefusedFetchToFail(page.diagnostics);

    jest.advanceTimersByTime(1000);
    page.commit(navigation);
    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining("committed 2026-09-16T14:32:11.000Z")
    );
  });

  it("fails on the same message one tick after the navigation commits", () => {
    const page = observePage();
    page.commit(page.navigate());
    jest.advanceTimersByTime(1);
    page.pageError();

    expectRefusedFetchToFail(page.diagnostics);
    expect(log).not.toHaveBeenCalled();
  });

  it("fails on the same message without a pending navigation", () => {
    const page = observePage();
    page.pageError();

    expectRefusedFetchToFail(page.diagnostics);
  });

  it("fails while the navigation has neither committed nor failed", () => {
    const page = observePage();
    page.navigate();
    page.pageError();

    expectRefusedFetchToFail(page.diagnostics);
  });

  it("fails on an error from a navigation that a newer one superseded", async () => {
    const page = observePage();
    page.navigate("/first");
    page.pageError();
    jest.advanceTimersByTime(1000);
    const second = page.navigate("/second");
    page.pageError();
    page.commit(second);

    expectRefusedFetchToFail(page.diagnostics);
    expect(log).toHaveBeenCalledTimes(1);
    const attach = await attachFile(page.diagnostics);
    expect(attach.mock.calls[0]?.[1].body).toContain(
      `${origin}/first requested ${observedAt} superseded 2026-09-16T14:32:10.000Z`
    );
  });

  it.each([
    "Origin http://localhost:3001 is not allowed by Access-Control-Allow-Origin. Status code: 200",
    "Blocked by Content Security Policy.",
    "Refused to connect to https://elsewhere.test/api because it does not appear in the connect-src directive of the Content Security Policy.",
    "Preflight response is not successful. Status code: 403",
    "Cross-origin redirection denied by Cross-Origin Resource Sharing policy.",
    "Cannot load https://cdn.example.test/app.js. Failed integrity metadata check.",
    `Unsafe attempt to load ${fetchUrl}?retry=1`,
  ])("fails when the console logs %p", (message) => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.consoleError(message);
    page.commit(navigation);

    expectRefusedFetchToFail(page.diagnostics);
  });

  it("fails when a network failure shows a CORS rejection", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.events.emit(
      "requestfailed",
      request(
        "http://127.0.0.1:4001/api/v2/notifications/unread-count",
        "Origin http://localhost:3001 is not allowed by Access-Control-Allow-Origin. Status code: 200"
      )
    );
    page.commit(navigation);

    expectRefusedFetchToFail(page.diagnostics);
  });

  it("fails when a request to the same URL failed", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.events.emit(
      "requestfailed",
      request(`${fetchUrl}?retry=1`, "Could not connect to the server.")
    );
    page.commit(navigation);

    expectRefusedFetchToFail(page.diagnostics);
  });

  it("fails when only a subframe navigation is pending", () => {
    const page = observePage();
    page.navigate("/frame", { frame: subframe });
    page.pageError();
    page.events.emit("framenavigated", subframe);

    expectRefusedFetchToFail(page.diagnostics);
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
    const page = observePage();
    const navigation = page.navigate();
    page.pageError(message);
    page.commit(navigation);

    expect(() => assertNoPageErrors(page.diagnostics)).toThrow(
      "Unexpected browser page error"
    );
    expect(log).not.toHaveBeenCalled();
  });

  it("still fails on another page error in the same window", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.pageError("TypeError: boom\n    at render");
    page.commit(navigation);

    let thrown: unknown;
    try {
      assertNoPageErrors(page.diagnostics);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toContain("TypeError: boom");
    expect((thrown as Error).message).not.toContain("access control checks");
  });

  it("forgives only what the diagnostics file lists", async () => {
    const page = observePage();
    const navigation = page.navigate();
    page.consoleError("WebSocket connection to 'ws://127.0.0.1:4001/' failed");
    // The tagged error and the commit arrive while the file is being written.
    const attach = await attachFile(
      page.diagnostics,
      jest.fn<Promise<void>, [string, { body: string }]>(async () => {
        page.pageError();
        page.commit(navigation);
      })
    );

    expect(attach.mock.calls[0]?.[1].body).not.toContain(forgivenPrefix);
    expectRefusedFetchToFail(page.diagnostics);
    expect(log).not.toHaveBeenCalled();
  });

  it("forgives nothing when the diagnostics file cannot be attached", async () => {
    const page = observePage();
    const navigation = page.navigate();
    page.pageError();
    page.commit(navigation);

    await expect(
      attachFile(
        page.diagnostics,
        jest.fn<Promise<void>, [string, { body: string }]>(async () => {
          throw new Error("attach failed");
        })
      )
    ).rejects.toThrow("attach failed");
    expectRefusedFetchToFail(page.diagnostics);
    expect(log).not.toHaveBeenCalled();
  });

  it("needs the navigation's own response before its commit", () => {
    const page = observePage();
    const navigation = page.navigate();
    page.events.emit("response", {
      status: () => 200,
      request: () => request(`${origin}/api/version`),
    });
    frameUrl = navigation.url();
    page.events.emit("framenavigated", mainFrame);
    page.pageError();

    expectRefusedFetchToFail(page.diagnostics);

    page.commit(navigation);
    expect(() => assertNoPageErrors(page.diagnostics)).not.toThrow();
  });

  it("names a labelled diagnostics file after its page", async () => {
    const page = observePage();
    page.consoleError("Uncaught TypeError: boom");

    const attach = await attachFile(page.diagnostics, undefined, "alice");
    expect(attach.mock.calls[0]?.[0]).toBe(
      "playwright-page-diagnostics-alice.txt"
    );
  });
});
