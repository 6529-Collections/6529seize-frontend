import type { BrowserContext, Page, Route } from "@playwright/test";
import { isolateSandboxWalletReads } from "../../tests/support/localSandbox";
import { installReadonlyMutationGuard } from "../../tests/support/readonlyMutationGuard";

jest.mock("@playwright/test", () => ({ expect }));

const local = "http://localhost:3297";
const rpc = "https://rpc.walletconnect.org/v1/?chainId=eip155%3A1";
const rpcCall = (method: string, id: string | number = 4) => ({
  jsonrpc: "2.0",
  method,
  id,
});

async function fixture() {
  const pageRoute = jest.fn();
  const contextRoute = jest.fn();
  const guard = await installReadonlyMutationGuard(
    { route: contextRoute } as unknown as BrowserContext,
    local
  );
  await isolateSandboxWalletReads(
    { route: pageRoute } as unknown as Page,
    local
  );
  expect(pageRoute).toHaveBeenCalledTimes(1);
  const [matches, handle] = pageRoute.mock.calls[0] as [
    (u: URL) => boolean,
    (route: Route) => Promise<void>,
  ];
  const fallbackToGuard = contextRoute.mock.calls[0][1] as (
    route: Route
  ) => Promise<void>;
  async function send(method: string, postData: string | null) {
    const headers: Record<string, string> = {
      origin: local,
      "access-control-request-headers": "content-type, x-sdk",
    };
    const route = {
      request: () => ({
        method: () => method,
        url: () => rpc,
        postData: () => postData,
        headerValue: async (key: string) => headers[key] ?? null,
      }),
      fulfill: jest.fn(),
      fallback: jest.fn(
        (): Promise<void> => fallbackToGuard(route as unknown as Route)
      ),
      abort: jest.fn(),
      continue: jest.fn(),
    };
    await handle(route as unknown as Route);
    return route;
  }
  return { matches, send, guard };
}

describe("offline Network Back wallet isolation", () => {
  const env = process.env;
  beforeEach(() => {
    process.env = { ...env, PLAYWRIGHT_READONLY: "1" };
  });
  afterEach(() => {
    process.env = env;
  });

  it("matches only the intended network on the exact secure RPC endpoint", async () => {
    const { matches } = await fixture();
    expect(matches(new URL(rpc))).toBe(true);
    expect(
      matches(new URL("https://rpc.walletconnect.org/v1/?chainId=eip155:1"))
    ).toBe(true);
    for (const other of [
      rpc.replace("https:", "http:"),
      rpc.replace(".org/", ".org.invalid/"),
      rpc.replace("/v1/", "/v1/other/"),
      rpc.replace("%3A1", "%3A2"),
      local + "/network",
    ]) {
      expect(matches(new URL(other))).toBe(false);
    }
  });

  it("requires a loopback context with a read-only guard", async () => {
    const route = jest.fn();
    const page = { route } as unknown as Page;
    await expect(
      isolateSandboxWalletReads(page, "https://invalid.example")
    ).rejects.toThrow(/local/);
    process.env["PLAYWRIGHT_READONLY"] = "0";
    await isolateSandboxWalletReads(page, local);
    expect(route).not.toHaveBeenCalled();
  });

  it("answers the browser's preflight locally", async () => {
    const { send, guard } = await fixture();
    const route = await send("OPTIONS", null);
    expect(route.fulfill).toHaveBeenCalledWith({
      status: 204,
      headers: expect.objectContaining({
        "access-control-allow-origin": local,
        "access-control-allow-methods": "GET, POST, OPTIONS",
        "access-control-allow-headers": "content-type, x-sdk",
      }),
    });
    expect(route.continue).not.toHaveBeenCalled();
    guard.assertNoBlockedRequests();
  });

  it("returns the existing sandbox failure to each read with its original id", async () => {
    const { send, guard } = await fixture();
    const call = rpcCall("eth_getBalance");
    const batch = [call, rpcCall("eth_call", "second")];
    const replied = (id: number | string) => ({
      id,
      jsonrpc: "2.0",
      error: { code: -32603, message: "Blocked by the local E2E sandbox" },
    });
    for (const data of [call, batch]) {
      const route = await send("POST", JSON.stringify(data));
      expect(route.fulfill).toHaveBeenCalledWith({
        status: 200,
        headers: expect.objectContaining({
          "access-control-allow-origin": local,
        }),
        contentType: "application/json",
        body: expect.any(String),
      });
      expect(JSON.parse(route.fulfill.mock.calls[0][0].body)).toEqual(
        Array.isArray(data) ? [replied(4), replied("second")] : replied(4)
      );
      expect(route.continue).not.toHaveBeenCalled();
      expect(route.abort).not.toHaveBeenCalled();
    }
    guard.assertNoBlockedRequests();
  });

  it.each([
    null,
    "bad",
    "[]",
    JSON.stringify(rpcCall("unknown")),
    JSON.stringify(rpcCall("eth_sendTransaction")),
    JSON.stringify([
      rpcCall("eth_getBalance"),
      rpcCall("eth_sendRawTransaction", 6),
    ]),
  ])(
    "leaves the real context guard in charge of bad POST %#",
    async (payload) => {
      const { send, guard } = await fixture();
      const route = await send("POST", payload);
      expect(route.fallback).toHaveBeenCalledTimes(1);
      expect(route.abort).toHaveBeenCalledWith("blockedbyclient");
      expect(route.fulfill).not.toHaveBeenCalled();
      expect(route.continue).not.toHaveBeenCalled();
      expect(guard.assertNoBlockedRequests).toThrow(/unsafe-walletconnect-rpc/);
    }
  );

  it("does not intercept other verbs", async () => {
    const { send, guard } = await fixture();
    const route = await send("GET", null);
    expect(route.fallback).toHaveBeenCalledTimes(1);
    expect(route.fulfill).not.toHaveBeenCalled();
    expect(route.continue).toHaveBeenCalledTimes(1);
    guard.assertNoBlockedRequests();
  });
});
