import { expect, type APIRequest, type TestInfo } from "@playwright/test";

// A fresh `next dev` server compiles a route on its first request. The first
// route a pack opens also compiles the root layout and the shared modules, and
// on a CI runner that can take longer than a test's whole budget. Tests that
// open such a route list it in `devRoutes`; each listed route is requested once
// before the test starts, so the test times rendering and navigation only.
// Built servers (staging, production) are not requested.

// One cold compile of the first route can take minutes on a CI runner.
const ROUTE_COMPILE_TIMEOUT_MS = 180_000;
// The warm-up has its own budget; it does not count against the test's.
export const DEV_ROUTE_WARMUP_TIMEOUT_MS = 360_000;

const compiledRoutes = new Set<string>();

function isLocalServer(baseURL: string | undefined): baseURL is string {
  if (!baseURL) return false;
  try {
    const { hostname } = new URL(baseURL);
    return hostname === "localhost" || hostname === "127.0.0.1";
  } catch {
    return false;
  }
}

export async function compileDevRoutes(
  request: APIRequest,
  baseURL: string | undefined,
  paths: readonly string[],
  testInfo: TestInfo
): Promise<void> {
  if (paths.length === 0 || !isLocalServer(baseURL)) return;
  const pending = paths.filter(
    (path) => !compiledRoutes.has(new URL(path, baseURL).href)
  );
  if (pending.length === 0) return;

  const context = await request.newContext({ baseURL });
  try {
    for (const path of pending) {
      const started = Date.now();
      const response = await context.get(path, {
        timeout: ROUTE_COMPILE_TIMEOUT_MS,
      });
      expect(
        response.status(),
        `GET ${path} should compile the route without a server error`
      ).toBeLessThan(500);
      compiledRoutes.add(new URL(path, baseURL).href);
      testInfo.annotations.push({
        type: "dev-route-compile",
        description: `${path} ${response.status()} in ${Date.now() - started} ms`,
      });
    }
  } finally {
    await context.dispose();
  }
}
