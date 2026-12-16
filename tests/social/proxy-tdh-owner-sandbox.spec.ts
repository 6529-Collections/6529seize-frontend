import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import { useLocalSandboxMutationGuard } from "../support/localSandbox";

useLocalSandboxMutationGuard(
  test,
  "PLAYWRIGHT_AUTH_SANDBOX",
  "This check uses only local fixtures."
);
test.skip(
  process.env["PLAYWRIGHT_TRANSACTIONS_SANDBOX"] !== "1",
  "Needs the local identity signing build."
);

test.use({ devRoutes: ["/playwright/proxy"] });

const gateway = "http://localhost:4397";
const wallet = (
  process.env["DEV_MODE_WALLET_ADDRESS"] ??
  "0x0000000000000000000000000000000000000529"
).toLowerCase();
const me = "0x" + "52".repeat(32);
const giver = "0x" + "a7".repeat(32);
const grant = {
  grantId: "0x" + "0a".repeat(32),
  index: 1,
  grantor: giver,
  grantee: { kind: "identity", principalId: me, wallet: null },
  status: "active",
  amount: "500",
  held: "0",
  used: { rep: "0", nic: "0", waveRep: "0" },
  endDay: 20827,
  settleDay: 20800,
  cutDay: 0,
  votesEnded: false,
  scope: {
    scopeId: "0x" + "5c".repeat(32),
    flags: 0,
    unlimited: false,
    nic: true,
    repAnyCategory: false,
    repCategories: [],
    waveRepAnyWave: false,
    waveRepWaves: [],
    allDecisions: false,
    waves: [],
    decisions: [],
    families: { rep: false, nic: true, waveRep: false, decisions: false },
  },
};

test("a holder can shorten a grant or check a rating at phone width @auth @local-only", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const writes: string[] = [];
  await page.route(gateway + "/**", (route) => {
    const request = route.request();
    if (!["OPTIONS", "GET"].includes(request.method()))
      writes.push(request.method());
    const path = new URL(request.url()).pathname;
    const headers = { "access-control-allow-origin": "*" };
    const answer = (data: unknown) =>
      route.fulfill({ headers, json: { data } });
    if (path.startsWith("/v1/identities/")) {
      const other = path.endsWith(giver);
      const address = other ? "0x" + "0a".repeat(20) : wallet;
      return answer({
        kind: "person",
        status: "active",
        principalId: other ? giver : me,
        handle: other ? "simo" : "playwright",
        primary: address,
        anchor: address,
        wallets: [address],
        profile: null,
        level: { tdh: "1000", tdhDay: 20800, level: 1 },
      });
    }
    if (path.startsWith("/v1/ptdh/grants/"))
      return answer(path === "/v1/ptdh/grants/by-grantee/" + me ? [grant] : []);
    return route.fulfill({ status: 503, headers, json: {} });
  });
  await page.goto("/playwright/proxy");
  await expect(
    page.getByRole("button", { name: "Grant proxy TDH" })
  ).toBeVisible();
  const held = page.getByTestId("proxy-tdh-holds");
  await held.getByRole("button", { name: /Change when a proxy ends/ }).click();
  const date = held.getByLabel("Ends on", { exact: true });
  await expect(date).toHaveAttribute(
    "max",
    new Date((grant.endDay - 1) * 86400000).toISOString().slice(0, 10)
  );
  const submit = held.getByRole("button", { name: "Set this end date" });
  await expect(submit).toBeDisabled();
  await date.fill(
    new Date((grant.endDay - 2) * 86400000).toISOString().slice(0, 10)
  );
  await expect(submit).toBeEnabled();
  await held.getByRole("button", { name: /Rate on behalf of/ }).click();
  await expect(date).toHaveCount(0);
  await held.getByLabel("Identity handle or wallet address").fill("alice");
  await expect(
    held.getByRole("button", { name: "Check rating" })
  ).toBeEnabled();
  await expectNoHorizontalOverflow(page);
  expect(writes).toEqual([]);
});
