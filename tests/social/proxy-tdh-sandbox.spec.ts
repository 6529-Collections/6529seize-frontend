import type { Page, Route } from "@playwright/test";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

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

/** Answers the gateway reads the tab makes; `failGave` fails the giver's list. */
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
 * answers given here: what the signed-in identity gave and holds, the ended
 * proxy behind its toggle, and a failed read with Try again. Then
 * /network/proxy-tdh with its picture first.
 */
test.describe("Proxy TDH @auth @local-only", () => {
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

  test("lists what the identity gave and holds, with ended proxies behind a toggle", async ({
    page,
  }) => {
    await answerGateway(page, { failGave: false });
    // The old Proxy TDH route opens the identity's one Proxy tab.
    await page.goto("/playwright/proxy-tdh");
    await expect(page).toHaveURL(/\/playwright\/proxy$/);

    const tab = page.getByTestId("proxy-tdh-tab");
    await expect(
      tab.getByRole("heading", { name: "Proxy TDH you gave", exact: true })
    ).toBeVisible();

    const gave = tab.getByTestId("proxy-tdh-gave");
    await expect(gave.getByRole("listitem")).toHaveCount(1);
    const live = gave.getByRole("listitem").first();
    await expect(live.getByText(/^12,000 TDH to simo$/)).toBeVisible();
    await expect(live.getByRole("link", { name: "simo" })).toHaveAttribute(
      "href",
      "/simo"
    );
    await expect(
      live.getByText("For votes in every wave decision", { exact: true })
    ).toBeVisible();
    await expect(live.getByText(/Until 9 Jan 2027/)).toBeVisible();
    await expect(live.getByTestId("proxy-tdh-status")).toHaveText("Active");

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

  test("explains proxy TDH on /network/proxy-tdh, picture first", async ({
    page,
  }) => {
    await page.goto("/network/proxy-tdh");
    await expect(
      page.getByRole("heading", { level: 1, name: "Proxy TDH" })
    ).toBeVisible();
    await expect(page.getByTestId("proxy-tdh-diagram")).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });
});
