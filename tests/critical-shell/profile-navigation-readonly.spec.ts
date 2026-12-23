import { expect, test as baseTest } from "../testHelpers";
import {
  installSurfaceSimulation,
  isCapacitorSimulationProject,
} from "../support/surfaceSimulation";
import { isolateSandboxWalletReads } from "../support/localSandbox";
import { RESPONSE_TIMEOUT_MS } from "../support/routeReadiness";
import { expectUrlState } from "../support/urlState";
import {
  expectProfileShell,
  gotoReady,
  PROFILE_HANDLE,
} from "../social/profileReadonlyHelpers";

const test = baseTest.extend<{ sandboxProfilePath: string | null }>({
  sandboxProfilePath: [
    async ({ request }, use) => {
      if (process.env["PLAYWRIGHT_COMPOSER_SANDBOX"] !== "1") {
        await use(null);
        return;
      }

      // devRoutes compiled the sandbox profile; check that the sandbox serves it.
      const path = "/collector-63";
      const response = await request.get(path, { timeout: 110_000 });
      expect(response.ok()).toBe(true);
      await use(path);
    },
    { timeout: 120_000 },
  ],
});

// The tab test opens the profile and then two of its tabs, each compiled on
// first request by a fresh dev server. Sandbox runs open the sandbox profile.
test.use({
  devRoutes:
    process.env["PLAYWRIGHT_COMPOSER_SANDBOX"] === "1"
      ? ["/collector-63"]
      : [
          `/${PROFILE_HANDLE}`,
          `/${PROFILE_HANDLE}/collected`,
          `/${PROFILE_HANDLE}/history`,
        ],
});

test("keeps the profile shell and scroll while the last tab click wins", async ({
  page,
  isMobile,
}) => {
  await gotoReady(page, `/${PROFILE_HANDLE}`);
  await expectProfileShell(page);
  const navigation = page.getByRole("navigation", {
    name: "Identity sections",
  });
  const collected = navigation.getByRole("link", {
    name: "Collected",
    exact: true,
  });
  // The underline is positioned after hydration; SSR alone isn't interactive.
  await expect(
    page
      .getByRole("navigation", { name: "Identity sections" })
      .locator('span[aria-hidden="true"]')
  ).toHaveCSS("opacity", "1");
  const profileShell = page.getByRole("main").locator("[data-profile-shell]");
  const originalShell = await profileShell.elementHandle();
  const navElement = await navigation.elementHandle();
  const content = page
    .getByRole("main")
    .locator("[data-profile-shell] [data-profile-tab-content]");
  const contentLayers = page
    .getByRole("main")
    .locator("[data-profile-shell] [data-profile-tab-content] > div");
  if (isMobile) {
    // The tab links are interactive before the mobile REP panel finishes
    // rendering its overview, category pills, and activity rows.
    const rep = content.getByRole("region", { name: "REP", exact: true });
    await expect(
      rep
        .getByRole("button", { name: /^View [\d,]+ raters?$/ })
        .or(rep.getByText("0 raters", { exact: true }))
        .first()
    ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      rep
        .getByRole("button", { name: /^Open REP category / })
        .or(rep.getByText("No rep received yet.", { exact: true }))
        .first()
    ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
    await expect(
      rep.getByRole("status", { name: "Loading activity log" })
    ).toBeHidden({ timeout: RESPONSE_TIMEOUT_MS });
  }
  await page.evaluate(() =>
    globalThis.scrollTo({ top: 200, behavior: "instant" })
  );
  if (isMobile) {
    // Let Playwright scroll the tab into click range before measuring the
    // application's scroll. A clickable tab need not be fully in view.
    await collected.click({ trial: true });
  }
  const originalScroll = await page.evaluate(() => globalThis.scrollY);
  expect(originalScroll).toBeGreaterThan(0);

  let releaseCollected: () => void = () => undefined;
  const collectedReady = new Promise<void>((resolve) => {
    releaseCollected = resolve;
  });
  const collectedUrl = `**/${PROFILE_HANDLE}/collected?*`;
  const heldRequests: Promise<void>[] = [];
  await page.route(collectedUrl, async (route) => {
    const request = collectedReady.then(() => route.continue());
    heldRequests.push(request);
    await request;
  });
  const visited: string[] = [];
  const recordNavigation = () => visited.push(new URL(page.url()).pathname);
  page.on("framenavigated", recordNavigation);
  const outgoingHeight = await content.evaluate(
    (container) => container.firstElementChild!.getBoundingClientRect().height
  );
  // Observe the first pending frame: an eventual hidden assertion misses flashes.
  const firstPendingFrame = content.evaluate(
    (container) =>
      new Promise<{
        opacity: string;
        inert: boolean;
        height: number;
        scrollY: number;
        skeletonOpacity: string;
        skeletonDelay: string;
      }>((resolve) => {
        const observer = new MutationObserver(() => {
          if (container.getAttribute("aria-busy") !== "true") return;
          observer.disconnect();
          requestAnimationFrame(() => {
            const outgoing = container.firstElementChild as HTMLElement;
            const skeleton = getComputedStyle(container.lastElementChild!);
            resolve({
              opacity: getComputedStyle(outgoing).opacity,
              inert: outgoing.inert,
              height: outgoing.getBoundingClientRect().height,
              scrollY: globalThis.scrollY,
              skeletonOpacity: skeleton.opacity,
              skeletonDelay: skeleton.animationDelay,
            });
          });
        });
        observer.observe(container, {
          attributes: true,
          attributeFilter: ["aria-busy"],
        });
      })
  );
  try {
    await collected.click();
    expect(await firstPendingFrame).toEqual({
      opacity: "0",
      inert: true,
      height: outgoingHeight,
      scrollY: originalScroll,
      skeletonOpacity: "0",
      skeletonDelay: "0.1s",
    });
    await expect(content).toHaveAttribute("aria-busy", "true");
    await expect(collected).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => globalThis.scrollY)).toBe(originalScroll);
    // A slow navigation reveals the placeholder while the response is held.
    await expect(contentLayers.last()).toHaveCSS("opacity", "1");
    // Simulate leaving a short tab, such as Validators with no validators.
    const skeletonFits = await content.evaluate((container) => {
      const outgoing = container.firstElementChild as HTMLElement;
      const skeleton = container.lastElementChild!;
      const previous = outgoing.style.maxHeight;
      try {
        outgoing.style.maxHeight = "4rem";
        return (
          skeleton.getBoundingClientRect().bottom <=
          container.getBoundingClientRect().bottom
        );
      } finally {
        outgoing.style.maxHeight = previous;
      }
    });
    expect(skeletonFits, "The skeleton stays above the footer").toBe(true);

    const history = navigation.getByRole("link", {
      name: "History",
      exact: true,
    });
    await history.click();
    await expect(history).toHaveAttribute("aria-current", "page");
    await expectUrlState(
      page,
      (url) => url.pathname === `/${PROFILE_HANDLE}/history`
    );
    await expect(content).toHaveAttribute("aria-busy", "false");
    const destination = contentLayers.first();
    await expect(destination).toHaveCSS("opacity", "1");
    await expect(destination).not.toHaveAttribute("inert");
    expect(visited).not.toContain(`/${PROFILE_HANDLE}/collected`);
    expect(
      await profileShell.evaluate(
        (current, previous) => current === previous,
        originalShell
      )
    ).toBe(true);
    expect(
      await navigation.evaluate(
        (current, previous) => current === previous,
        navElement
      )
    ).toBe(true);
    await expect
      .poll(() =>
        page.evaluate(
          (before) =>
            Math.abs(
              globalThis.scrollY -
                Math.min(
                  before,
                  document.documentElement.scrollHeight - innerHeight
                )
            ),
          originalScroll
        )
      )
      .toBeLessThanOrEqual(2);
    if (!isMobile) await expect(history).toBeFocused();
  } finally {
    releaseCollected();
    await Promise.all(heldRequests);
    page.off("framenavigated", recordNavigation);
    await page.unroute(collectedUrl);
  }
  await page.goBack();
  await expect(navigation).toBeVisible({ timeout: 15000 });
  await expectProfileShell(page);
  await expect
    .poll(() => page.evaluate(() => globalThis.scrollY))
    .toBe(originalScroll);
});

test("Network profile Back restores page, sorting and reading position without hidden desktop rows", async ({
  page,
  context,
  baseURL,
  isMobile,
  sandboxProfilePath,
}, testInfo) => {
  test.skip(
    !isMobile,
    "The app-header Back return is exercised at phone width."
  );
  if (!isCapacitorSimulationProject(testInfo.project.name)) {
    await installSurfaceSimulation(context, "capacitor-ios-sim", baseURL);
  }
  if (sandboxProfilePath) {
    // Network Back needs real navigation, but no external wallet balances.
    await isolateSandboxWalletReads(page, baseURL);
  }
  const source = "/network?page=2&sort-by=rep&sort-direction=asc";
  await gotoReady(page, source);
  // Exercise client navigation after hydration, rather than a server-HTML link.
  await expect(
    page.getByRole("button", { name: /^Open sort options/ })
  ).toBeEnabled({ timeout: RESPONSE_TIMEOUT_MS });
  const members = page
    .getByRole("main")
    .getByRole("link")
    .filter({ hasText: /^\s*#/ });
  const member = members.nth(12);
  await expect(member).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
  if (sandboxProfilePath) {
    await expect(member).toHaveAttribute("href", sandboxProfilePath);
  }
  await member.scrollIntoViewIfNeeded();
  const profileEntry = member.getByText(/^#\d+$/, { exact: true });
  await profileEntry.scrollIntoViewIfNeeded();
  const position = () =>
    page.evaluate(() => ({
      windowTop: scrollY,
      containers: Array.from(
        document.querySelectorAll(
          '[data-mobile-bottom-nav-scroll-target="true"]'
        )
      ).map((element) => element.scrollTop),
    }));
  const before = await position();
  expect(Math.max(before.windowTop, ...before.containers)).toBeGreaterThan(200);
  await expect(
    page.getByRole("main").getByRole("row", { includeHidden: true })
  ).toHaveCount(0);
  await profileEntry.click();
  await expect(
    page.getByRole("navigation", { name: "Identity sections" })
  ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
  // Clicking Back would scroll it into view and hide an incorrect entry offset.
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(
    page.getByRole("button", { name: "Back", exact: true })
  ).toBeInViewport();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expectUrlState(page, (url) => url.pathname + url.search === source);
  await expect(member).toBeInViewport();
  await expect
    .poll(async () => {
      const after = await position();
      return Math.max(
        Math.abs(after.windowTop - before.windowTop),
        ...before.containers.map((top, index) =>
          Math.abs(top - (after.containers[index] ?? 0))
        )
      );
    })
    .toBeLessThanOrEqual(2);
  await expect(
    page.getByRole("main").getByRole("row", { includeHidden: true })
  ).toHaveCount(0);
  await page.screenshot({
    path: testInfo.outputPath("network-back-restored.png"),
  });
  // Hash-only updates belong to this visit and must survive leaving the page.
  await page.evaluate(() => {
    globalThis.location.hash = "network-reading-position";
  });
  await expectUrlState(page, (url) => url.hash === "#network-reading-position");
  await profileEntry.click();
  await expect(
    page.getByRole("navigation", { name: "Identity sections" })
  ).toBeVisible({ timeout: RESPONSE_TIMEOUT_MS });
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expectUrlState(
    page,
    (url) =>
      url.pathname + url.search + url.hash ===
      source + "#network-reading-position"
  );
});
