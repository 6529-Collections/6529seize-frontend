import type { Page } from "@playwright/test";
import type { PtdhHolder } from "../../lib/chain-ptdh/gateway";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import { TX_NETWORK } from "../support/transactionsGateway";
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
const me = `0x${"52".repeat(32)}` as const;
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
  let root = "aa";
  let endDay = grant.endDay;
  const writes: string[] = [];
  await page.route(gateway + "/**", (route) => {
    const request = route.request();
    if (!["OPTIONS", "GET"].includes(request.method()))
      writes.push(request.method());
    const path = new URL(request.url()).pathname;
    const headers = { "access-control-allow-origin": "*" };
    const answer = (data: unknown) =>
      route.fulfill({ headers, json: { data } });
    if (path === "/v1/status")
      return answer({
        ready: true,
        head: {
          network: TX_NETWORK,
          height: 2411,
          root: "0x" + root.repeat(32),
        },
        finalized: { height: 2408 },
      });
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
      return answer(
        path === "/v1/ptdh/grants/by-grantee/" + me
          ? [{ ...grant, endDay }]
          : []
      );
    return route.fulfill({ status: 503, headers, json: {} });
  });
  await page.goto("/playwright/proxy");
  await expect(
    page.getByRole("button", { name: "Grant proxy TDH" })
  ).toBeVisible();
  const held = page.getByTestId("proxy-tdh-holds");
  const change = held.getByRole("button", { name: /Change when a proxy ends/ });
  await change.click();
  await expect(change).toHaveAttribute("aria-expanded", "true");
  const date = held.getByLabel("Ends on", { exact: true });
  await expect(date).toHaveAttribute(
    "max",
    new Date((grant.endDay - 1) * 86400000).toISOString().slice(0, 10)
  );
  const submit = held.getByRole("button", { name: "Set this end date" });
  await expect(submit).toBeDisabled();
  // Replacing the head can change the limit, never the draft or consent.
  for (const [stamp, day] of [
    ["bb", grant.endDay - 1],
    ["cc", grant.endDay],
  ] as const) {
    root = stamp;
    endDay = day;
    await expect(date).toHaveAttribute(
      "max",
      new Date((day - 1) * 86400000).toISOString().slice(0, 10),
      { timeout: 10000 }
    );
    await expect(date).toHaveValue(
      new Date(grant.endDay * 86400000).toISOString().slice(0, 10)
    );
    await expect(submit).toBeDisabled();
    expect(writes).toEqual([]);
  }
  await date.fill(
    new Date((grant.endDay - 2) * 86400000).toISOString().slice(0, 10)
  );
  await expect(submit).toBeEnabled();
  const rate = held.getByRole("button", { name: /Rate on behalf of/ });
  await rate.click();
  await expect(rate).toHaveAttribute("aria-expanded", "true");
  await expect(change).toHaveAttribute("aria-expanded", "false");
  await expect(
    held.getByRole("group", { name: /Rate on behalf of/ })
  ).toBeVisible();
  await expect(date).toHaveCount(0);
  await held.getByLabel("Identity handle or wallet address").fill("alice");
  await expect(
    held.getByRole("button", { name: "Check rating" })
  ).toBeEnabled();
  await expectNoHorizontalOverflow(page);
  expect(writes).toEqual([]);
});

async function answerGrantReads(page: Page, writes: string[]) {
  const recipient = "0x" + "0a".repeat(20);
  await page.route(gateway + "/**", (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = { "access-control-allow-origin": "*" };
    const answer = (data: unknown) =>
      route.fulfill({ headers, json: { data } });
    if (!["OPTIONS", "GET"].includes(request.method())) {
      writes.push(request.method());
      return route.abort();
    }
    if (path.startsWith("/v1/identities/")) {
      const other = [giver, "proxyguest", recipient].includes(
        path.split("/").at(-1) ?? ""
      );
      const address = other ? recipient : wallet;
      return answer({
        kind: "person",
        status: "active",
        principalId: other ? giver : me,
        handle: other ? "proxyguest" : "playwright",
        primary: address,
        anchor: address,
        wallets: [address],
        profile: null,
        level: { tdh: "1000", tdhDay: 20800, level: 1 },
      });
    }
    if (path.startsWith("/v1/ptdh/grants/")) return answer([]);
    if (path === "/v1/ptdh/holders/" + me)
      return answer({
        holder: { kind: "identity", principalId: me, wallet: null },
        gave: {
          grants: 0,
          unlimited: "0",
          unlimitedHeld: "0",
          allDecisions: "0",
          allDecisionsHeld: "0",
          decisionPeak: "0",
          rep: "0",
          nic: "0",
          waveRep: "0",
          used: { rep: "0", nic: "0", waveRep: "0" },
          narrowKeys: 0,
        },
        holds: {
          unlimited: "0",
          allDecisions: "0",
          inKeys: 0,
          receivingMask: 0,
        },
        checkedDay: 20800,
      } satisfies PtdhHolder);
    if (path.startsWith("/v1/state/"))
      return answer({ valueFields: { spent: "0" } });
    if (path === "/v1/status") return answer({ ready: true, ruleVersion: 17 });
    if (path === "/v1/policy/" + me)
      return answer({ account: me, policy: null });
    return route.fulfill({ status: 404, headers, json: {} });
  });
}

for (const width of [390, 1440]) {
  test(
    "a visited Proxy tab keeps the sender and every scope clear at " +
      width +
      " @auth @local-only",
    async ({ page, browserName }) => {
      await page.setViewportSize({ width, height: 900 });
      const writes: string[] = [];
      await answerGrantReads(page, writes);
      await page.goto("/proxyguest/proxy");
      const tab = page.getByTestId("proxy-tdh-tab");
      const grantText = tab.getByText(
        "Grant your proxy TDH from playwright to proxyguest.",
        { exact: true }
      );
      const revokeText = tab.getByText(
        "To revoke a grant, choose End a proxy on your own Proxy tab.",
        { exact: true }
      );
      const manage = tab.getByRole("link", { name: /Manage grants/ });
      await expect(grantText).toBeVisible();
      await expect(revokeText).toBeVisible();
      await expect(manage).toHaveAttribute("href", "/playwright/proxy");
      await expect(
        tab.getByRole("button", { name: /End a proxy/ })
      ).toHaveCount(0);
      const trigger = tab.getByRole("button", { name: "Grant proxy TDH" });
      await expect(trigger).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      for (const [label, action] of [
        [grantText, trigger],
        [revokeText, manage],
      ] as const) {
        const textBox = (await label.boundingBox())!;
        const actionBox = (await action.boundingBox())!;
        if (width === 390) {
          expect(actionBox.y).toBeGreaterThanOrEqual(
            textBox.y + textBox.height
          );
          expect(actionBox.x).toBeCloseTo(textBox.x, 0);
        } else {
          expect(actionBox.x).toBeGreaterThan(textBox.x + textBox.width);
          expect(actionBox.y + actionBox.height / 2).toBeCloseTo(
            textBox.y + textBox.height / 2,
            0
          );
        }
      }
      await expectNoHorizontalOverflow(page);
      await trigger.focus();
      await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
      await expect(manage).toBeFocused();
      await expect(manage).toHaveCSS("outline-style", "solid");
      await page.keyboard.press(
        browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab"
      );
      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveCSS("outline-style", "solid");
      await trigger.press("Enter");
      const sheet = page.getByRole("dialog", { name: "Grant proxy TDH" });
      const mobile = width === 390;
      const form = mobile ? sheet : tab.getByTestId("proxy-tdh-grant-form");
      await expect(
        form.getByRole("heading", { name: "Grant proxy TDH" })
      ).toBeFocused();
      if (mobile) {
        await expect(tab.getByTestId("proxy-tdh-grant-form")).toHaveCount(0);
        await expect(sheet).toHaveAttribute("aria-modal", "true");
        await expect(sheet.getByTestId("proxy-tdh-grant-form")).toHaveCSS(
          "width",
          "390px"
        );
      } else {
        await expect(sheet).toHaveCount(0);
        await expect(manage).toBeVisible();
        expect((await form.boundingBox())!.width).toBeCloseTo(
          (await tab.boundingBox())!.width,
          0
        );
      }
      const to = form.getByLabel("To", { exact: true });
      await expect(to).toHaveValue("proxyguest");
      await expect(to).not.toBeEditable();
      const scopes = form.getByRole("radiogroup", { name: "For", exact: true });
      await expect(scopes.getByRole("radio")).toHaveCount(7);
      await expect(scopes.getByRole("radio", { checked: true })).toHaveCount(0);
      const all = scopes.getByRole("radio", { name: "Everything" });
      await expect(all).toBeVisible();
      await all.focus();
      await all.press("Space");
      await expect(all).toBeChecked();
      // WebKit stops at the last radio instead of wrapping to the first.
      await all.press(browserName === "webkit" ? "ArrowLeft" : "ArrowRight");
      await expect(all).not.toBeChecked();
      await page.keyboard.press(
        browserName === "webkit" ? "ArrowRight" : "ArrowLeft"
      );
      await expect(all).toBeChecked();
      await expect(all).toBeFocused();
      await expect(all).toHaveAccessibleDescription(
        /Everything covers every use/
      );
      await expect(form.getByRole("note")).toContainText(
        "Everything covers every use"
      );
      await expectNoHorizontalOverflow(page);
      const controlHeight = mobile ? "44px" : "40px";
      const checkField = async (label: string) => {
        const field = form.getByLabel(label, { exact: true });
        await expect(field).toHaveCSS("height", controlHeight);
        await expect(field).toHaveCSS("width", mobile ? "350px" : "448px");
        await expect(field).toHaveCSS("font-size", mobile ? "16px" : "14px");
        await expect(field).toHaveCSS("border-width", "1px");
        await expect(field).toHaveCSS(
          "border-top-color",
          "rgba(255, 255, 255, 0.07)"
        );
        await expect(field).toHaveCSS(
          "border-bottom-color",
          "rgba(132, 132, 144, 0.75)"
        );
      };
      await checkField("To");
      await checkField("Amount");
      for (const [option, label] of [
        ["Votes in one wave", "Wave"],
        ["Votes in one decision", "Decision"],
        ["A date", "End date"],
      ] as const) {
        await form.getByRole("radio", { name: option }).press("Space");
        await checkField(label);
      }
      const submit = form.getByRole("button", { name: "Grant proxy TDH" });
      await expect(submit).toHaveCSS("height", controlHeight);
      await expect(submit).toHaveCSS("font-size", "14px");
      await expectNoHorizontalOverflow(page);
      const close = form.getByRole("button", { name: "Close" });
      await expect(close).toHaveAttribute("title", "Close");
      await expect(close).toHaveText("");
      await close.click();
      await expect(trigger).toBeFocused();
      await expect(manage).toBeVisible();
      if (mobile) {
        await trigger.click();
        await expect(sheet.getByTestId("proxy-tdh-grant-form")).toBeVisible();
        await expect(
          sheet.getByRole("radio", { name: "Everything" })
        ).not.toBeChecked();
        await page.keyboard.press("Escape");
        await expect(sheet).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
      expect(writes).toEqual([]);
    }
  );
}

test("the visited grant form chooses its layout on open and keeps the draft on resize @auth @local-only", async ({
  page,
}) => {
  const writes: string[] = [];
  await answerGrantReads(page, writes);
  await page.setViewportSize({ width: 1023, height: 800 });
  await page.goto("/proxyguest/proxy");
  const tab = page.getByTestId("proxy-tdh-tab");
  const trigger = tab.getByRole("button", { name: "Grant proxy TDH" });
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Grant proxy TDH" });
  const amount = sheet.getByLabel("Amount", { exact: true });
  const sheetForm = sheet.getByTestId("proxy-tdh-grant-form");
  await expect(amount).toHaveCSS("height", "44px");
  await expect(amount).toHaveCSS("font-size", "16px");
  const fieldWidth = (await sheetForm.evaluate((el) => el.clientWidth)) - 40;
  await expect(amount).toHaveCSS("width", `${fieldWidth}px`);
  await amount.fill("10");
  await page.setViewportSize({ width: 1024, height: 800 });
  await expect(amount).toHaveValue("10");
  await expect(amount).toHaveCSS("height", "44px");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await trigger.click();
  const inline = tab.getByTestId("proxy-tdh-grant-form");
  await expect(inline.getByLabel("Amount", { exact: true })).toHaveValue("");
  await expect(sheet).toHaveCount(0);
  expect(writes).toEqual([]);
});

test("the owner can enter a recipient in a mobile sheet or inline on desktop @auth @local-only", async ({
  page,
}) => {
  const writes: string[] = [];
  await answerGrantReads(page, writes);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/playwright/proxy");
  const tab = page.getByTestId("proxy-tdh-tab");
  const trigger = tab.getByRole("button", { name: "Grant proxy TDH" });
  const intro = tab.getByText(/^Proxy TDH lets other identities/);
  await expect(trigger).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const textBox = (await intro.boundingBox())!;
  const buttonBox = (await trigger.boundingBox())!;
  expect(buttonBox.y).toBeGreaterThan(textBox.y + textBox.height);
  expect(buttonBox.x).toBeCloseTo(textBox.x, 0);
  await trigger.click();
  const sheet = page.getByRole("dialog", { name: "Grant proxy TDH" });
  const to = sheet.getByLabel("To", { exact: true });
  await expect(to).toBeEditable();
  await expect(to).toHaveValue("");
  await expect(to).toHaveCSS("height", "44px");
  await expect(to).toHaveCSS("width", "350px");
  await to.fill("proxyguest");
  await page.setViewportSize({ width: 1024, height: 844 });
  await expect(to).toHaveValue("proxyguest");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  const wideText = (await intro.boundingBox())!;
  expect((await trigger.boundingBox())!.x).toBeGreaterThan(
    wideText.x + wideText.width
  );
  await trigger.click();
  const inline = tab.getByTestId("proxy-tdh-grant-form");
  await expect(inline.getByLabel("To", { exact: true })).toBeEditable();
  await expect(sheet).toHaveCount(0);
  await inline.getByRole("button", { name: "Close" }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});

test("the network page keeps its own grant entry and returns focus on close @auth @local-only", async ({
  page,
}) => {
  const writes: string[] = [];
  await answerGrantReads(page, writes);
  await page.goto("/network/proxy-tdh");
  const trigger = page.getByRole("button", {
    name: "Grant proxy TDH",
    exact: true,
  });
  await trigger.click();
  const form = page.getByTestId("proxy-tdh-grant-form");
  await expect(
    form.getByRole("heading", { name: "Grant proxy TDH" })
  ).toBeFocused();
  await expect(form.getByLabel("To", { exact: true })).toBeEditable();
  await form.getByRole("button", { name: "Close" }).click();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});
