import type { Page, Route } from "@playwright/test";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import {
  getSandboxApiOrigin,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

/** The sandbox build's chain gateway: nothing listens; the spec answers. */
const GATEWAY = "http://localhost:4398";
/** The gateway is another origin: its answers carry the CORS header. */
const CORS = { "access-control-allow-origin": "*" };
/** The sandbox's signed-in wallet, which the `playwright` identity holds. */
const WALLET = (
  process.env["DEV_MODE_WALLET_ADDRESS"] ??
  "0x0000000000000000000000000000000000000529"
).toLowerCase();
const ME = `0x${"52".repeat(32)}`;
const SIMO = `0x${"a7".repeat(32)}`;
const HOLDER_WALLET = `0x1234${"0".repeat(32)}abcd`;
/** 9 Jan 2027 as a TDH day: UTC days from 1 Jan 1970. */
const END_DAY = 20_827;

const identity = (principalId: string, handle: string, wallets: string[]) => ({
  principalId,
  kind: "identity",
  status: "active",
  handle,
  anchor: wallets[0],
  primary: wallets[0],
  wallets,
  profile: null,
});

/** Votes in every wave decision. */
const VOTES_SCOPE = {
  scopeId: `0x${"5c".repeat(32)}`,
  flags: 0,
  unlimited: false,
  nic: false,
  repAnyCategory: false,
  repCategories: [],
  waveRepAnyWave: false,
  waveRepWaves: [],
  allDecisions: true,
  waves: [],
  decisions: [],
  families: { rep: false, nic: false, waveRep: false, decisions: true },
};

const grant = (
  index: number,
  fields: {
    grantor: string;
    grantee: { kind: "identity" | "wallet"; id: string };
    status: "pending" | "active" | "ended";
    amount: string;
    votesEnded?: boolean;
  }
) => ({
  grantId: `0x${index.toString(16).padStart(64, "0")}`,
  index,
  grantor: fields.grantor,
  grantee:
    fields.grantee.kind === "identity"
      ? { kind: "identity", principalId: fields.grantee.id, wallet: null }
      : { kind: "wallet", principalId: null, wallet: fields.grantee.id },
  status: fields.status,
  amount: fields.amount,
  held: fields.amount,
  used: { rep: "0", nic: "0", waveRep: "0" },
  endDay: END_DAY,
  settleDay: END_DAY - 30,
  cutDay: 0,
  votesEnded: fields.votesEnded ?? false,
  scope: VOTES_SCOPE,
});

const GAVE = [
  grant(1, {
    grantor: ME,
    grantee: { kind: "wallet", id: HOLDER_WALLET },
    status: "ended",
    amount: "500",
  }),
  grant(2, {
    grantor: ME,
    grantee: { kind: "identity", id: SIMO },
    status: "active",
    amount: "12000",
  }),
];
const HOLDS = [
  grant(3, {
    grantor: SIMO,
    grantee: { kind: "identity", id: ME },
    status: "pending",
    amount: "3000",
  }),
];

const answer = (route: Route, data: unknown) =>
  route.fulfill({ headers: CORS, json: { data } });

/** The sandbox API's signed-in identity, and two others for older proxies. */
const OWNER = {
  id: "00000000-0000-4000-8000-000000000531",
  handle: "playwright",
  pfp: null,
};
const MAKER = {
  id: "older-proxy-maker",
  handle: "older_proxy_maker",
  pfp: null,
};
const RATER = {
  id: "older-proxy-rater",
  handle: "older_proxy_rater",
  pfp: null,
};
const OLDER_START = Date.UTC(2026, 10, 1);

const olderProxy = (
  id: string,
  created_by: typeof OWNER,
  granted_to: typeof OWNER,
  types: ApiProfileProxyActionType[]
) => ({
  id,
  created_by,
  granted_to,
  created_at: OLDER_START,
  actions: types.map((action_type) => ({
    id: `${id}-${action_type}`,
    proxy_id: id,
    action_type,
    credit_amount: null,
    credit_spent: null,
    start_time: OLDER_START,
    end_time: null,
    created_at: OLDER_START,
    accepted_at: OLDER_START,
    rejected_at: null,
    revoked_at: null,
    is_active: true,
  })),
});

/** A proxy with wave actions and ratings, which keeps its wave actions. */
const MIXED = olderProxy("mixed", OWNER, MAKER, [
  ApiProfileProxyActionType.AllocateRep,
  ApiProfileProxyActionType.CreateDropToWave,
  ApiProfileProxyActionType.AllocateCic,
  ApiProfileProxyActionType.ReadWave,
]);
/** A proxy with only REP and NIC, which proxy TDH replaces in full. */
const RATINGS_ONLY = olderProxy("ratings-only", RATER, OWNER, [
  ApiProfileProxyActionType.AllocateRep,
  ApiProfileProxyActionType.AllocateCic,
]);

/**
 * Answers the older proxies read with `proxies`, once `release` is called,
 * so a test can see the section while the read is open.
 */
async function answerOlderProxies(
  page: Page,
  baseURL: string | undefined,
  proxies: unknown[]
): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(
    `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/`,
    async (route) => {
      await held;
      await route.fulfill({ json: proxies });
    }
  );
  return release;
}

/** Answers the gateway reads the tab makes; `failGave` fails the grantor's list. */
async function answerGateway(page: Page, state: { failGave: boolean }) {
  // Anything else the page asks the gateway: not found.
  await page.route(`${GATEWAY}/**`, (route) =>
    route.fulfill({ status: 404, headers: CORS, json: {} })
  );
  await page.route(`${GATEWAY}/v1/identities/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      path === "/v1/identities/by-handle/playwright" ||
      path === `/v1/identities/by-wallet/${WALLET}` ||
      path === `/v1/identities/${ME}`
    ) {
      return answer(route, identity(ME, "playwright", [WALLET]));
    }
    if (path === `/v1/identities/${SIMO}`) {
      return answer(route, identity(SIMO, "simo", [`0x${"0a".repeat(20)}`]));
    }
    return route.fulfill({ status: 404, headers: CORS, json: {} });
  });
  await page.route(`${GATEWAY}/v1/ptdh/grants/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === `/v1/ptdh/grants/by-grantor/${ME}`) {
      return state.failGave
        ? route.fulfill({ status: 503, headers: CORS, json: {} })
        : answer(route, GAVE);
    }
    if (path === `/v1/ptdh/grants/by-grantee/${ME}`) {
      return answer(route, HOLDS);
    }
    return answer(route, []);
  });
}

/**
 * The proxy TDH section of the identity page's Proxy tab, reached through
 * the old /{user}/proxy-tdh route, in a build with a chain gateway. It reads
 * answers set here: what the signed-in identity granted and holds, the ended
 * proxy behind its toggle, and a failed read with Try again. The build runs
 * past the identity freeze, so Older proxies below it keeps only the actions
 * proxy TDH doesn't replace, and hides once none are left. Then
 * /network/proxy-tdh with its picture first.
 */
test.describe("Proxy TDH @auth @local-only", () => {
  // The first tests open these routes on a fresh dev server.
  test.use({
    devRoutes: [
      "/playwright/proxy-tdh",
      "/playwright/proxy",
      "/network/proxy-tdh",
    ],
  });

  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "The proxy TDH checks use the isolated local mock API."
  );
  test.skip(
    process.env["PLAYWRIGHT_CHAIN_IN_BLOCK_SANDBOX"] !== "1",
    "The proxy TDH tab needs the sandbox built with a chain gateway."
  );

  test.beforeEach(async ({ page }) => {
    await page.route("**/api/open-graph**", (route) =>
      route.fulfill({ json: {} })
    );
  });

  test("lists what the identity granted and holds, with ended proxies behind a toggle", async ({
    page,
  }) => {
    await answerGateway(page, { failGave: false });
    // The old Proxy TDH route opens the identity's one Proxy tab.
    await page.goto("/playwright/proxy-tdh");
    await expect(page).toHaveURL(/\/playwright\/proxy$/);

    const tab = page.getByTestId("proxy-tdh-tab");
    await expect(
      tab.getByRole("heading", { name: "Proxy TDH you granted", exact: true })
    ).toBeVisible();

    const gave = tab.getByTestId("proxy-tdh-gave");
    await expect(gave.getByRole("listitem")).toHaveCount(1);
    const live = gave.getByRole("listitem").first();
    await expect(live.getByText("12,000 TDH", { exact: true })).toBeVisible();
    await expect(live.getByText(/^to simo$/)).toBeVisible();
    await expect(live.getByRole("link", { name: "simo" })).toHaveAttribute(
      "href",
      "/simo"
    );
    await expect(
      live.getByText("For votes in every wave decision", { exact: true })
    ).toBeVisible();
    await expect(live.getByText(/Until Jan 9, 2027/)).toBeVisible();
    await expect(live.getByTestId("proxy-tdh-status")).toHaveText("Active");
    await expect(live.getByTestId("proxy-tdh-status")).toHaveCSS(
      "color",
      "rgb(52, 211, 153)"
    );

    const toggle = gave.getByRole("button", { name: "Show ended (1)" });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect(
      gave.getByRole("button", { name: "Hide ended" })
    ).toHaveAttribute("aria-expanded", "true");
    await expect(gave.getByRole("listitem")).toHaveCount(2);
    await expect(
      gave.getByText(
        "Ended. Your votes count again after the next daily TDH update"
      )
    ).toBeVisible();
    await expect(gave.getByText(/wallet 0x1234…abcd/)).toBeVisible();

    const holds = tab.getByTestId("proxy-tdh-holds");
    await expect(
      holds.getByRole("heading", { name: "Proxy TDH you hold", exact: true })
    ).toBeVisible();
    await expect(holds.getByRole("listitem")).toHaveCount(1);
    await expect(holds.getByTestId("proxy-tdh-status")).toHaveCSS(
      "color",
      "rgb(252, 211, 77)"
    );
    await expect(holds.getByTestId("proxy-tdh-status")).toHaveText(
      "Starts after the next daily TDH update"
    );
    await expectNoHorizontalOverflow(page);
  });

  test("says when the read fails, and reads again on Try again", async ({
    page,
  }) => {
    const state = { failGave: true };
    await answerGateway(page, state);
    await page.goto("/playwright/proxy");

    const tab = page.getByTestId("proxy-tdh-tab");
    // The browser retries a failed 5xx read three times, about 7 s in all,
    // before the tab says so.
    await expect(
      tab.getByText("Couldn't read proxy TDH from the 6529 Network.")
    ).toBeVisible({ timeout: 30_000 });
    await expect(tab.getByTestId("proxy-tdh-gave")).toHaveCount(0);

    state.failGave = false;
    await tab.getByRole("button", { name: "Try again" }).click();
    await expect(
      tab.getByTestId("proxy-tdh-gave").getByRole("listitem")
    ).toHaveCount(1);
  });

  test("from the identity freeze, keeps only the older proxy actions proxy TDH doesn't replace", async ({
    page,
    baseURL,
  }) => {
    await answerGateway(page, { failGave: false });
    const release = await answerOlderProxies(page, baseURL, [
      MIXED,
      RATINGS_ONLY,
    ]);
    await page.goto("/playwright/proxy");
    await expect(
      page
        .getByTestId("proxy-tdh-tab")
        .getByRole("heading", { name: "Proxy TDH you granted", exact: true })
    ).toBeVisible();
    const older = page.getByTestId("older-proxies");
    await expect(
      older.getByRole("heading", { name: "Older proxies", exact: true })
    ).toBeVisible();
    release();

    const rows = page
      .getByTestId("older-proxies")
      .locator("[data-proxy-action-row]");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Create Drop To Wave");
    await expect(rows.nth(1)).toContainText("Read Wave");
    await expect(older.getByText("Allocate Rep", { exact: true })).toHaveCount(
      0
    );
    await expect(older.getByText("Allocate NIC", { exact: true })).toHaveCount(
      0
    );
    // The proxy with only REP and NIC is gone, with its maker.
    await expect(older.getByText(RATER.handle)).toHaveCount(0);
    await expect(older.getByText(MAKER.handle).first()).toBeVisible();
    // Assign Proxy makes REP and NIC proxies, so the freeze closes it.
    await expect(
      page.getByRole("button", { name: "Assign Proxy", exact: true })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("from the identity freeze, hides Older proxies under proxy TDH once none are left", async ({
    page,
    baseURL,
  }) => {
    await answerGateway(page, { failGave: false });
    const release = await answerOlderProxies(page, baseURL, [RATINGS_ONLY]);
    await page.goto("/playwright/proxy");
    const older = page.getByTestId("older-proxies");
    // The section shows while its read is open...
    await expect(older).toBeVisible();
    release();
    // ...and hides once the read has left nothing, under proxy TDH.
    await expect(older).toHaveCount(0);
    await expect(page.getByTestId("older-proxies-none")).toHaveCount(0);
    await expect(
      page
        .getByTestId("proxy-tdh-tab")
        .getByRole("heading", { name: "Proxy TDH you granted", exact: true })
    ).toBeVisible();
  });

  test("explains proxy TDH on /network/proxy-tdh, picture first", async ({
    page,
  }) => {
    await page.goto("/network/proxy-tdh");
    await expect(
      page.getByRole("heading", { level: 1, name: "Proxy TDH" })
    ).toBeVisible();
    const diagram = page.getByTestId("proxy-tdh-diagram");
    const wide = diagram.getByTestId("proxy-tdh-diagram-wide");
    const stacked = diagram.getByTestId("proxy-tdh-diagram-stacked");
    await expect(diagram).toBeVisible();
    await expect(wide).toBeVisible();
    await expect(stacked).toBeHidden();
    await expectNoHorizontalOverflow(page);

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(wide).toBeHidden();
    await expect(stacked).toBeVisible();
    await expect(diagram).toHaveAccessibleName(/\S/);
    await expectNoHorizontalOverflow(page);
  });
});
