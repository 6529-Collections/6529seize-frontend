import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
} from "../testHelpers";
import {
  getSandboxApiOrigin,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import type { Page } from "@playwright/test";

async function openOwnProfile(page: Page) {
  // Exercise entry through the authenticated account menu before the list flow.
  const profileLoaded = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith(
      "/identities/0x0000000000000000000000000000000000000529"
    )
  );
  await page.goto("/about");
  await profileLoaded;
  if ((page.viewportSize()?.width ?? 0) < 1024) {
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
  }
  const nativeProfileLink = page.getByRole("link", {
    name: "Open playwright profile",
    exact: true,
  });
  const webAccountMenu = page.getByRole("button", {
    name: "Open account and profiles menu",
    exact: true,
  });
  await expect(nativeProfileLink.or(webAccountMenu)).toBeVisible();
  if (await nativeProfileLink.isVisible()) {
    await nativeProfileLink.click();
  } else {
    await webAccountMenu.press("Enter");
    await page.getByRole("link", { name: "Profile", exact: true }).click();
  }
  // First-visit compilation can outlast an assertion timeout in the dev server.
  await page.waitForURL(/\/playwright$/, {
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  // App navigation can briefly render both the outgoing and incoming profile.
  await expect(
    page.getByRole("button", { name: /Open playwright's followers:/ })
  ).toHaveCount(1);
}

const identity = (index: number) => ({
  id: `following-${index}`,
  handle: `following-artist-${index}`,
  pfp: null,
  primary_address: `0x${String(index + 1).padStart(40, "0")}`,
  level: 12,
});

test.describe("Own profile Following sandbox @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Following coverage requires the local mock API runner."
  );

  test.beforeEach(async ({ page, baseURL }, testInfo) => {
    const apiOrigin = new URL(getSandboxApiOrigin(baseURL));
    // Model the local shell socket; this profile test does not need wave events.
    await page.routeWebSocket(
      (url) => url.protocol === "ws:" && url.host === apiOrigin.host,
      (socket) => {
        socket.onMessage((payload) => {
          if (typeof payload !== "string") return;
          const message: unknown = JSON.parse(payload);
          if (
            typeof message === "object" &&
            message !== null &&
            "type" in message &&
            message.type === "AUTHENTICATE"
          ) {
            socket.send(JSON.stringify({ type: "AUTHENTICATED" }));
          }
        });
      }
    );
    await page.route(`${baseURL}/api/open-graph**`, (route) =>
      route.fulfill({ json: {} })
    );
    // Use the normal saved-session path; dev-auth's synchronous wallet seed
    // differs from SSR and does not model profile hydration faithfully.
    const wallet = "0x0000000000000000000000000000000000000529";
    const jwt = [
      Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
        "base64url"
      ),
      Buffer.from(
        JSON.stringify({ sub: wallet, role: null, exp: 2000000000 })
      ).toString("base64url"),
      "",
    ].join(".");
    await page.addInitScript(
      ({ address, token, guest }) => {
        // Keep analytics outside this profile fixture; external writes stay blocked.
        document.cookie = "essential-cookies-consent=true; path=/";
        document.cookie = "performance-cookies-consent=false; path=/";
        if (guest) return;
        localStorage.setItem("6529-wallet-active-address", address);
        localStorage.setItem(
          "6529-wallet-accounts",
          JSON.stringify([
            {
              address,
              jwt: token,
              role: null,
              refreshToken: null,
              authSessionVersion: "v2",
              profileId: "00000000-0000-4000-8000-000000000531",
              profileHandle: "playwright",
            },
          ])
        );
      },
      { address: wallet, token: jwt, guest: testInfo.tags.includes("@guest") }
    );
  });

  test(
    "hides artwork alerts from signed-out artist profile visitors",
    { tag: "@guest" },
    async ({ page, baseURL, request }, testInfo) => {
      const api = getSandboxApiOrigin(baseURL);
      expect(
        (await request.post(`${api}/__composer-sandbox/artist-activity`)).ok()
      ).toBe(true);
      const preferenceReads: string[] = [];
      page.on("request", (request) => {
        if (request.url().endsWith("/artwork-alerts"))
          preferenceReads.push(request.url());
      });
      await page.goto("/following-artist-0");
      await expect(
        page.getByRole("heading", { name: "following-artist-0", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Profile actions", exact: true })
      ).toHaveCount(0);
      expect(preferenceReads).toEqual([]);
      await page.screenshot({
        path: testInfo.outputPath("artwork-alerts-signed-out.png"),
      });
    }
  );

  test(
    "wraps a long validator date instead of overflowing narrow screens",
    { tag: "@guest" },
    async ({ page, baseURL, request }, testInfo) => {
      const api = getSandboxApiOrigin(baseURL);
      // September 30 is the longest date the badge can print; the header
      // line prints its month short.
      const validatorSince = Date.UTC(2026, 8, 30);
      expect(
        (
          await request.post(
            `${api}/__composer-sandbox/validator-since?value=${validatorSince}`
          )
        ).ok()
      ).toBe(true);
      try {
        await page.goto("/following-artist-0");
        const history = page.getByText("Network history", { exact: true });
        const links = page.getByRole("main").locator("[data-network-links]");
        const wallet = links.getByRole("link", { name: "1 wallet" });
        await expect(history).toBeVisible();
        await expect(wallet).toHaveAttribute(
          "href",
          "/following-artist-0/wallets"
        );
        const [link, summary, gap] = await Promise.all([
          wallet.boundingBox(),
          history.boundingBox(),
          links.evaluate((row) =>
            Number.parseFloat(getComputedStyle(row).columnGap)
          ),
        ]);
        expect(summary!.y).toBeCloseTo(link!.y, 0);
        expect(summary!.x - link!.x - link!.width).toBeCloseTo(gap, 0);
        const line = page.getByText("Validator on record since Sep 30, 2026", {
          exact: true,
        });
        const badge = page.getByRole("img", {
          name: "Validator on record since September 30, 2026",
          exact: true,
        });
        for (const width of [320, 390, 768, 1280]) {
          await page.setViewportSize({ width, height: 844 });
          const compact =
            width < 1024 || testInfo.project.name.startsWith("capacitor-");
          // Wait for the responsive header to settle before toggling details.
          await expect(links).toHaveCSS(
            "line-height",
            compact ? "21px" : "24px"
          );
          await expect(history).toBeVisible();
          if (
            !(await history.evaluate((node) => node.closest("details")?.open))
          )
            await history.click();
          await expect(line).toBeVisible();
          await expect(badge.first()).toBeVisible();
          await expectNoHorizontalOverflow(page);
          if (width >= 768) {
            await expect(line).toHaveCSS("line-height", "21px");
            expect((await line.boundingBox())?.height).toBe(21);
          }
        }
      } finally {
        await request.delete(`${api}/__composer-sandbox/validator-since`);
      }
    }
  );

  test("keeps artist artwork alerts separate from Follow and persists toggles", async ({
    page,
    baseURL,
    request,
  }, testInfo) => {
    // Keep wallet balance reads deterministic; the sandbox blocks external RPC.
    await page.route("https://rpc.walletconnect.org/v1/**", async (route) => {
      const payload = route.request().postDataJSON() as
        | { id: number; method: string }
        | { id: number; method: string }[];
      const results: Record<string, string> = {
        eth_chainId: "0x1",
        eth_blockNumber: "0x1",
        eth_getBalance: "0x0",
      };
      const respond = (call: { id: number; method: string }) => {
        if (call.method === "eth_call")
          return {
            jsonrpc: "2.0",
            id: call.id,
            error: {
              code: -32000,
              message: "Contract reads are unavailable in this profile fixture",
            },
          };
        expect(Object.keys(results)).toContain(call.method);
        return { jsonrpc: "2.0", id: call.id, result: results[call.method] };
      };
      await route.fulfill({
        json: Array.isArray(payload) ? payload.map(respond) : respond(payload),
      });
    });
    const api = getSandboxApiOrigin(baseURL);
    let enabled = false;
    let following = false;
    let followWrites = 0;
    let alertWrites = 0;
    let alertReads = 0;
    await page.route(
      `${api}/api/identities/following-artist-0/artwork-alerts`,
      (route) => {
        const method = route.request().method();
        if (method === "GET") alertReads++;
        if (method !== "GET") {
          enabled = method === "POST";
          alertWrites++;
        }
        return route.fulfill({ json: { enabled } });
      }
    );
    await page.route(
      `${api}/api/**identities/following-artist-0/subscriptions`,
      (route) => {
        const method = route.request().method();
        if (method !== "GET") {
          following = method === "POST";
          followWrites++;
        }
        return route.fulfill({
          json: { actions: following ? ["DROP_CREATED"] : [] },
        });
      }
    );
    await openOwnProfile(page);
    const loadProfile = async (reload = false) => {
      const readsBeforeNavigation = alertReads;
      if (reload) await page.reload();
      else await page.goto("/following-artist-0");
      await expect(
        page.getByRole("button", { name: "Follow", exact: true })
      ).toBeVisible();
      expect(alertReads).toBe(readsBeforeNavigation);
    };
    await loadProfile();
    const mobile = (page.viewportSize()?.width ?? 0) < 1024;
    const openActions = () =>
      page
        .getByRole("button", { name: "Profile actions", exact: true })
        .click();
    const openAlerts = async (state: "On" | "Off") => {
      await openActions();
      const alert = page.getByRole(mobile ? "button" : "menuitem", {
        name: new RegExp(`^Artwork alerts.*${state}`),
      });
      await expect(alert).toBeEnabled({
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      return alert;
    };
    const closeActions = async () => {
      if (mobile) {
        const dialog = page.getByRole("dialog", {
          name: "Profile actions",
          exact: true,
        });
        await dialog
          .getByRole("button", { name: "Close", exact: true })
          .click();
        await expect(dialog).toHaveCount(0);
      } else {
        await page.keyboard.press("Escape");
        await expect(page.getByRole("menu")).toHaveCount(0);
      }
    };
    await expect(
      page.getByRole("button", { name: "Follow", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /^Artwork alerts/ })
    ).toHaveCount(0);
    await openActions();
    await expect.poll(() => alertReads).toBe(1);
    await expect(
      page.getByRole(mobile ? "button" : "menuitem", {
        name: /^Artwork alerts/,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole(mobile ? "button" : "menuitem", {
        name: "Mute notifications",
        exact: true,
      })
    ).toBeVisible();
    await closeActions();
    expect(
      (await request.post(`${api}/__composer-sandbox/artist-activity`)).ok()
    ).toBe(true);
    await loadProfile(true);
    const alert = await openAlerts("Off");
    if (mobile) {
      await expect(alert).toHaveCSS("font-size", "15px");
      const block = page.getByRole("button", {
        name: "Block profile",
        exact: true,
      });
      await expect(
        page
          .getByRole("button", { name: "Block profile", exact: true })
          .locator("svg")
      ).toHaveCSS(
        "color",
        await block.evaluate((element) => getComputedStyle(element).color)
      );
    }
    if (!mobile) {
      await alert.hover();
      await expect(alert).toHaveCSS("box-shadow", "none");
      await page.screenshot({
        path: testInfo.outputPath("artwork-alerts-pointer-focus.png"),
      });
      await page.keyboard.press("Home");
      await expect(alert).not.toHaveCSS("box-shadow", "none");
      await page.screenshot({
        path: testInfo.outputPath("artwork-alerts-keyboard-focus.png"),
      });
      const mute = page.getByRole("menuitem", {
        name: "Mute notifications",
        exact: true,
      });
      await page.keyboard.press("ArrowDown");
      await expect(mute).not.toHaveCSS("box-shadow", "none");
      await expect(alert).toHaveCSS("box-shadow", "none");
      await alert.hover();
      await expect(alert).toHaveCSS("box-shadow", "none");
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "Profile actions", exact: true })
      ).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(alert).not.toHaveCSS("box-shadow", "none");
    }
    await alert.press("Enter");
    await expect.poll(() => enabled).toBe(true);
    expect(followWrites).toBe(0);
    await openAlerts("On");
    await expectNoHorizontalOverflow(page);
    await expectAxeClean(page, {
      include: [mobile ? '[role="dialog"]' : '[role="menu"]'],
    });
    await page.screenshot({
      path: testInfo.outputPath("artwork-alerts-enabled.png"),
    });
    await closeActions();
    await page.screenshot({
      path: testInfo.outputPath("artwork-alerts-profile-header.png"),
    });
    await page.getByRole("button", { name: "Follow", exact: true }).click();
    await page.getByRole("button", { name: "Following", exact: true }).click();
    expect(followWrites).toBe(1);
    await page.getByRole("menuitem", { name: "Unfollow", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Follow", exact: true })
    ).toBeVisible();
    expect(alertWrites).toBe(1);
    expect(
      (await request.delete(`${api}/__composer-sandbox/artist-activity`)).ok()
    ).toBe(true);
    await loadProfile(true);
    await (await openAlerts("On")).click();
    await expect.poll(() => enabled).toBe(false);
    await openActions();
    await expect(
      page.getByRole(mobile ? "button" : "menuitem", {
        name: /^Artwork alerts/,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole(mobile ? "button" : "menuitem", {
        name: "Block profile",
        exact: true,
      })
    ).toBeVisible();
    await closeActions();
    expect(alertWrites).toBe(2);
    expect(followWrites).toBe(2);
  });

  test("opens the responsive list, paginates, unfollows and navigates using existing rows", async ({
    page,
    baseURL,
  }, testInfo) => {
    const api = getSandboxApiOrigin(baseURL);
    let following = Array.from({ length: 101 }, (_, index) => identity(index));
    const requests: { page: number; pageSize: number }[] = [];
    await page.route(
      `${api}/api/identity-subscriptions/outgoing/IDENTITY?*`,
      (route) => {
        const params = new URL(route.request().url()).searchParams;
        const number = Number(params.get("page"));
        const pageSize = Number(params.get("page_size"));
        requests.push({ page: number, pageSize });
        return route.fulfill({
          json: {
            count: following.length,
            page: number,
            next: number * pageSize < following.length,
            data: following
              .slice((number - 1) * pageSize, number * pageSize)
              .map((target) => ({ target, actions: ["DROP_CREATED"] })),
          },
        });
      }
    );
    // The mutation is intercepted only on the loopback fixture API.
    await page.route(
      `${api}/api/**identities/following-artist-*/subscriptions`,
      (route) => {
        const handle = new URL(route.request().url()).pathname
          .split("/")
          .filter(Boolean)[2];
        if (route.request().method() === "DELETE") {
          following = following.filter((target) => target.handle !== handle);
        }
        return route.fulfill({
          json: {
            actions: following.some((target) => target.handle === handle)
              ? ["DROP_CREATED"]
              : [],
            follows_viewer: handle === "following-artist-100",
          },
        });
      }
    );
    await page.route(
      `${api}/api/**identity-subscriptions/incoming/IDENTITY/**`,
      (route) =>
        route.fulfill({
          json: { data: [], count: 0, page: 1, next: false },
        })
    );
    await openOwnProfile(page);
    const followersOpener = page.getByRole("button", {
      name: /Open playwright's followers:/,
    });
    await followersOpener.press("Enter");
    const followersDialog = page.getByRole("dialog", {
      name: "Followers",
      exact: true,
    });
    await expect(followersDialog.getByText("No followers yet.")).toBeVisible();
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    await page.screenshot({ path: testInfo.outputPath("followers-empty.png") });
    await followersDialog
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await expect(followersOpener).toBeFocused();
    const opener = page.getByRole("button", {
      name: "Open your following list: 101",
    });
    await expect(opener).toBeVisible();
    await expect(followersOpener).toBeVisible();
    const statTypography = (button: Element) =>
      Array.from(button.children, (part) => {
        const { fontSize, fontWeight, lineHeight, color } =
          getComputedStyle(part);
        return { fontSize, fontWeight, lineHeight, color };
      });
    expect(await opener.evaluate(statTypography)).toEqual(
      await followersOpener.evaluate(statTypography)
    );
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("following-header.png"),
    });
    expect(requests).toEqual([{ page: 1, pageSize: 1 }]);
    await opener.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Following", exact: true });
    const list = dialog.getByRole("list", { name: "Following", exact: true });
    await expect(list.getByRole("listitem")).toHaveCount(100);
    await expect(list.getByRole("link").first()).toHaveAttribute(
      "href",
      "/following-artist-0"
    );
    const longPanel = page
      .getByRole("dialog", { name: "Following", exact: true })
      .locator('[id^="headlessui-dialog-panel-"]');
    await expect
      .poll(async () => (await longPanel.boundingBox())?.height)
      .toBeLessThanOrEqual(512);
    await expect(longPanel).toBeInViewport();
    await expectAxeClean(page, { include: ['[role="dialog"]'] });
    await page.screenshot({ path: testInfo.outputPath("following-open.png") });
    // Scrolling to the footer activates automatic pagination on every surface.
    await dialog
      .getByRole("button", { name: "Load more", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(list.getByRole("listitem")).toHaveCount(101);
    expect(requests).toEqual([
      { page: 1, pageSize: 1 },
      { page: 1, pageSize: 100 },
      { page: 2, pageSize: 100 },
    ]);
    const lastRow = list
      .getByRole("listitem")
      .filter({ hasText: "following-artist-100" });
    await lastRow
      .getByRole("button", { name: "Following", exact: true })
      .click();
    const followMenu = page.getByRole("menu", {
      name: "Following",
      exact: true,
    });
    await expect(followMenu.getByText("You follow each other")).toBeVisible();
    await expect(lastRow).toBeVisible();
    await followMenu
      .getByRole("menuitem", { name: "Unfollow", exact: true })
      .click();
    await expect(list.getByRole("listitem")).toHaveCount(100);
    await expect(lastRow).toHaveCount(0);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    const updatedOpener = page.getByRole("button", {
      name: "Open your following list: 100",
    });
    await expect(updatedOpener).toBeFocused();
    await updatedOpener.click();
    const countBeforeNavigation = requests.length;
    await dialog
      .getByRole("link", { name: "View following-artist-0's profile" })
      .click();
    await expect(page).toHaveURL(/\/following-artist-0$/);
    await expect(
      page.getByRole("heading", { name: "following-artist-0", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Open your following list:/ })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Open following-artist-0's followers:/ })
    ).toBeVisible();
    expect(requests).toHaveLength(countBeforeNavigation);
    await expectNoHorizontalOverflow(page);
  });

  test("keeps short follower and following lists compact", async ({
    page,
    baseURL,
  }, testInfo) => {
    const api = getSandboxApiOrigin(baseURL);
    const people = [identity(0), identity(1)];
    let followers = [identity(0), identity(2)];
    await page.route(
      `${api}/api/identity-subscriptions/outgoing/IDENTITY?*`,
      (route) => {
        const pageSize = Number(
          new URL(route.request().url()).searchParams.get("page_size")
        );
        return route.fulfill({
          json: {
            count: 2,
            page: 1,
            next: pageSize < 2,
            data: people
              .slice(0, pageSize)
              .map((target) => ({ target, actions: ["DROP_CREATED"] })),
          },
        });
      }
    );
    await page.route(
      `${api}/api/**identity-subscriptions/incoming/IDENTITY/**`,
      (route) => {
        const params = new URL(route.request().url()).searchParams;
        const page = Number(params.get("page") ?? 1);
        const pageSize = Number(params.get("page_size"));
        return route.fulfill({
          json: {
            count: followers.length,
            page,
            next: page * pageSize < followers.length,
            data: followers
              .slice((page - 1) * pageSize, page * pageSize)
              .map((identity) => ({
                identity,
                actions: ["DROP_CREATED"],
              })),
          },
        });
      }
    );
    await page.route(
      `${api}/api/**identities/following-artist-*/subscriptions`,
      (route) =>
        route.fulfill({
          json: {
            actions: new URL(route.request().url()).pathname.includes(
              "following-artist-2/"
            )
              ? []
              : ["DROP_CREATED"],
          },
        })
    );
    await openOwnProfile(page);
    for (const name of ["Followers", "Following"]) {
      const opener = page.getByRole("button", {
        name:
          name === "Followers"
            ? /Open playwright's followers:/
            : "Open your following list: 2",
      });
      await opener.click();
      const dialog = page.getByRole("dialog", { name, exact: true });
      await expect(dialog.getByRole("listitem")).toHaveCount(2);
      const panel = page
        .getByRole("dialog", { name, exact: true })
        .locator('[id^="headlessui-dialog-panel-"]');
      await expect
        .poll(async () => (await panel.boundingBox())?.height)
        .toBeGreaterThanOrEqual(240);
      await expect
        .poll(async () => (await panel.boundingBox())?.height)
        .toBeLessThanOrEqual(360);
      await expect(panel).toBeInViewport();
      const button = dialog.getByRole("listitem").first().getByRole("button", {
        name: "Following",
        exact: true,
      });
      await expect(button).toBeEnabled();
      const actions = [button];
      if (name === "Followers") {
        actions.push(
          dialog.getByRole("button", { name: "Follow", exact: true })
        );
      }
      for (const action of actions) {
        await expect(action).toHaveCSS("font-size", "12px");
        await expect(action).toHaveCSS("height", "32px");
      }
      await button.focus();
      await expect(button).toBeFocused();
      await expectNoHorizontalOverflow(page);
      await expectAxeClean(page, { include: ['[role="dialog"]'] });
      await page.screenshot({
        path: testInfo.outputPath(`${name.toLowerCase()}-short.png`),
      });
      await dialog.press("Escape");
      await expect(opener).toBeFocused();
    }
    // The existing Followers wrapper must also keep its pagination sentinel
    // reachable when its dialog uses intrinsic height instead of fixed height.
    followers = Array.from({ length: 101 }, (_, index) => identity(index));
    // Start a new page session so the short-list cache remains untouched.
    await openOwnProfile(page);
    await page
      .getByRole("button", { name: /Open playwright's followers:/ })
      .click();
    const followersDialog = page.getByRole("dialog", {
      name: "Followers",
      exact: true,
    });
    await expect(followersDialog.getByRole("listitem")).toHaveCount(100);
    const followersPanel = page
      .getByRole("dialog", { name: "Followers", exact: true })
      .locator('[id^="headlessui-dialog-panel-"]');
    await expect
      .poll(async () => (await followersPanel.boundingBox())?.height)
      .toBeLessThanOrEqual(512);
    await followersDialog
      .getByRole("link", { name: "View following-artist-99's profile" })
      .scrollIntoViewIfNeeded();
    await expect(followersDialog.getByRole("listitem")).toHaveCount(101);
    await expect(
      followersDialog.getByRole("link", {
        name: "View following-artist-100's profile",
      })
    ).toBeVisible();
  });

  test("reports a failed request and recovers to an honest empty state", async ({
    page,
    baseURL,
  }) => {
    let fail = true;
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/identity-subscriptions/outgoing/IDENTITY?*`,
      (route) =>
        route.fulfill(
          fail
            ? { status: 503, json: { error: "Unavailable" } }
            : { json: { data: [], count: 0, page: 1, next: false } }
        )
    );
    await openOwnProfile(page);
    await page
      .getByRole("button", { name: "Open your following list: Unavailable" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Following", exact: true });
    await expect(dialog.getByRole("status")).toContainText(
      "Loading following list"
    );
    // Lazy loading starts the request on open. Allow the app's existing three
    // retries (1 + 2 + 4 seconds) before expecting the terminal error state.
    await expect(dialog.getByRole("alert")).toContainText(
      "Couldn't load your following list",
      { timeout: 15_000 }
    );
    await expect(
      dialog.getByText("You aren't following anyone yet.")
    ).toHaveCount(0);
    fail = false;
    await dialog.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      dialog.getByText("You aren't following anyone yet.")
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await dialog.press("Escape");
    await expect(
      page.getByRole("button", { name: "Open your following list: 0" })
    ).toBeFocused();
  });
});
