import type { Locator, Page } from "@playwright/test";
import type { ApiProfileProxyAction } from "@/generated/models/ApiProfileProxyAction";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { expect, expectNoHorizontalOverflow, test } from "../testHelpers";
import {
  getSandboxApiOrigin,
  hideNextDevOverlay,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

const WALLET = "0x0000000000000000000000000000000000000529";
const OWNER = {
  id: "00000000-0000-4000-8000-000000000531",
  handle: "playwright",
  pfp: null,
};
const PEER = {
  id: "proxy-peer",
  handle: "collector_with_a_long_profile_handle",
  pfp: null,
};
const START = Date.UTC(2026, 10, 28);

function action(
  id: string,
  actionType: ApiProfileProxyActionType,
  overrides: Partial<ApiProfileProxyAction> = {}
): ApiProfileProxyAction {
  return {
    id,
    proxy_id: "proxy-layout-fixture",
    action_type: actionType,
    credit_amount: 123456789,
    credit_spent: 12345678,
    start_time: START,
    end_time: null,
    created_at: START,
    accepted_at: null,
    rejected_at: null,
    revoked_at: null,
    is_active: true,
    ...overrides,
  };
}

// The sandbox build sets no identity freeze, so REP and NIC rows and their
// credit editors still show here, as they do before the freeze. The list
// from the freeze, which drops them, is covered by UserPageProxy.test.tsx
// and by proxy-tdh-sandbox.spec.ts, whose pack builds past the freeze.
const PROXIES = [
  {
    id: "received",
    created_by: PEER,
    granted_to: OWNER,
    created_at: START,
    actions: [
      action("pending", ApiProfileProxyActionType.AllocateRep),
      action("accepted", ApiProfileProxyActionType.AllocateCic, {
        accepted_at: START,
      }),
      action("rejected", ApiProfileProxyActionType.ReadWave, {
        rejected_at: START,
      }),
    ],
  },
  {
    id: "granted",
    created_by: OWNER,
    granted_to: PEER,
    created_at: START,
    actions: [
      action("granted", ApiProfileProxyActionType.AllocateRep, {
        accepted_at: START,
      }),
      action("revoked", ApiProfileProxyActionType.AllocateCic, {
        accepted_at: START,
        revoked_at: START,
      }),
      action("no-credit", ApiProfileProxyActionType.CreateDropToWave, {
        accepted_at: START,
      }),
    ],
  },
];

const ASSIGN_TARGET = {
  ...PEER,
  handle: "collector_with_a_long_profile_handle_for_the_proxy_search",
  profile_id: PEER.id,
};

async function installAssignProxyFixtures(
  page: Page,
  baseURL: string | undefined
) {
  const api = getSandboxApiOrigin(baseURL);
  // Keep the production freeze date and exercise the existing pre-freeze flow.
  await page.clock.setFixedTime(new Date("2026-11-28T12:00:00Z"));
  await page.route(`${api}/api/profiles/*/proxies/`, (route) =>
    route.fulfill({
      json: [
        {
          ...PROXIES[1],
          granted_to: ASSIGN_TARGET,
          actions: [
            action("existing-nic", ApiProfileProxyActionType.AllocateCic),
          ],
        },
      ],
    })
  );
  await page.route(
    (url) =>
      url.origin === api && /^\/api\/community-members\/?$/.test(url.pathname),
    (route) => route.fulfill({ json: [ASSIGN_TARGET] })
  );
}

async function searchAssignTarget(page: Page) {
  await page.getByRole("button", { name: "Assign Proxy", exact: true }).click();
  const title = page.getByRole("heading", {
    name: "Assign Proxy",
    exact: true,
  });
  await expect(title).toBeVisible();
  await expect(title).toHaveCSS("font-size", "18px");
  const search = page.getByRole("combobox", { name: "Assigned to" });
  await search.fill("collector");
  return page.getByRole("option", { name: ASSIGN_TARGET.handle, exact: true });
}

async function swipeProxySheetDown(page: Page) {
  await page.getByTestId("mobile-dialog-header").evaluate((header) => {
    const { x, y } = header.getBoundingClientRect();
    for (const [event, offset] of [
      ["touchstart", 0],
      ["touchmove", 90],
      ["touchend", 90],
    ] as const) {
      const touch = { clientX: x + 30, clientY: y + 8 + offset };
      // WebKit's emulated touch environment does not construct Touch objects.
      const touchEvent = new Event(event, { bubbles: true, cancelable: true });
      Object.defineProperties(touchEvent, {
        touches: { value: event === "touchend" ? [] : [touch] },
        changedTouches: { value: [touch] },
      });
      header.dispatchEvent(touchEvent);
    }
  });
}

async function seedOwner(page: Page) {
  const jwt = [
    Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url"),
    Buffer.from(JSON.stringify({ sub: WALLET, exp: 2000000000 })).toString(
      "base64url"
    ),
    "",
  ].join(".");
  await page.addInitScript(
    ({ address, token, profile }) => {
      document.cookie = "essential-cookies-consent=true; path=/";
      document.cookie = "performance-cookies-consent=false; path=/";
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
            profileId: profile.id,
            profileHandle: profile.handle,
          },
        ])
      );
    },
    { address: WALLET, token: jwt, profile: OWNER }
  );
}

async function expectEditorButtonsToFit(
  page: Page,
  scope: Locator,
  width: number
) {
  const cancel = scope.getByRole("button", { name: "Cancel", exact: true });
  const update = scope.getByRole("button", { name: "Update", exact: true });
  await expect
    .poll(async () => {
      const [cancelBox, updateBox] = await Promise.all([
        cancel.boundingBox(),
        update.boundingBox(),
      ]);
      return cancelBox && updateBox
        ? Math.abs(cancelBox.y - updateBox.y)
        : Infinity;
    })
    .toBeLessThan(1);
  const cancelBox = (await cancel.boundingBox())!;
  const updateBox = (await update.boundingBox())!;
  expect(cancelBox.x + cancelBox.width).toBeLessThan(updateBox.x);
  if (width < 1024) {
    const header = (await scope
      .getByTestId("mobile-dialog-header")
      .boundingBox())!;
    expect(cancelBox.x - header.x).toBeCloseTo(16, 0);
    expect(header.x + header.width - updateBox.x - updateBox.width).toBeCloseTo(
      16,
      0
    );
    expect(Math.abs(cancelBox.width - updateBox.width)).toBeLessThan(1);
    await expect(cancel).toHaveCSS("height", "44px");
    await expect(update).toHaveCSS("height", "44px");
  } else {
    const editorBox = await scope
      .getByText("Allocate Rep", { exact: true })
      .evaluate((title) => {
        const editor = title.parentElement!;
        const box = editor.getBoundingClientRect();
        const block = editor
          .closest(".tw-bg-iron-950")
          ?.getBoundingClientRect();
        return {
          left: box.left,
          right: box.right,
          blockLeft: block?.left,
          blockRight: block?.right,
        };
      });
    expect(editorBox.left).toBeGreaterThan(editorBox.blockLeft ?? Infinity);
    expect(editorBox.right).toBeLessThan(editorBox.blockRight ?? -Infinity);
    expect(cancelBox.x).toBeGreaterThanOrEqual(editorBox.left);
    expect(updateBox.x + updateBox.width).toBeLessThanOrEqual(editorBox.right);
  }
  await expectNoHorizontalOverflow(page);
}

async function expectEditorRow(...fields: Locator[]) {
  await expect
    .poll(async () => {
      const boxes = await Promise.all(
        fields.map((field) => field.boundingBox())
      );
      return boxes.slice(1).every((current, index) => {
        const previous = boxes[index];
        return (
          previous &&
          current &&
          previous.x + previous.width < current.x &&
          Math.abs(
            previous.y + previous.height / 2 - current.y - current.height / 2
          ) < 1
        );
      });
    })
    .toBe(true);
}

async function setProxyEditorKeyboard(
  page: Page,
  native: boolean,
  open: boolean
) {
  await page.evaluate(
    ({ native, open }) => {
      const keyboardHeight = open ? 300 : 0;
      const mode = open ? "Show" : "Hide";
      const emit = (phase: "Will" | "Did") => {
        if (native) {
          globalThis.dispatchEvent(
            new CustomEvent(`playwright:keyboard${phase}${mode}`, {
              detail: { keyboardHeight },
            })
          );
        }
      };
      emit("Will");
      const viewport = globalThis.visualViewport!;
      if (open) {
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: globalThis.innerHeight - keyboardHeight,
        });
      } else {
        Reflect.deleteProperty(viewport, "height");
      }
      viewport.dispatchEvent(new Event("resize"));
      emit("Did");
    },
    { native, open }
  );
}

async function expectProxyEditorAboveKeyboard(
  page: Page,
  native: boolean,
  field: Locator,
  ...controls: Locator[]
) {
  if (native) {
    await expect(page.locator("html")).toHaveAttribute(
      "data-native-keyboard-visible",
      "true"
    );
  }
  await expect(field).toBeFocused();
  for (const control of [field, ...controls]) {
    await expect
      .poll(() =>
        control.evaluate((element) => {
          const viewport = globalThis.visualViewport!;
          const box = element.getBoundingClientRect();
          return (
            box.top >= viewport.offsetTop &&
            box.bottom <= viewport.offsetTop + viewport.height
          );
        })
      )
      .toBe(true);
  }
}

async function expectTimeMenuBesideTrigger(
  trigger: Locator,
  menu: Locator,
  side: "above" | "below"
) {
  // The menu is portalled to an absolutely positioned child of body. Its
  // origin includes the reserved left scrollbar gutter on classic scrollbars.
  const portalPageOffset = await trigger.evaluate(() => {
    const origin = document.createElement("span");
    origin.style.cssText = "position:absolute;left:0;top:0;visibility:hidden";
    document.body.append(origin);
    const offset = origin.getBoundingClientRect().left + window.scrollX;
    origin.remove();
    return offset;
  });

  await expect
    .poll(async () => {
      const [button, panel] = await Promise.all([
        trigger.boundingBox(),
        menu.boundingBox(),
      ]);
      if (!button || !panel) return null;
      return {
        leftOffset: Math.round(panel.x - button.x - portalPageOffset),
        gap: Math.round(
          side === "below"
            ? panel.y - (button.y + button.height)
            : button.y - (panel.y + panel.height)
        ),
      };
    })
    .toEqual({ leftOffset: 0, gap: 8 });
}

test.describe("Proxy list layout @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Proxy layout requires the isolated mock API."
  );

  test.beforeEach(async ({ page, baseURL, context }) => {
    await hideNextDevOverlay(context);
    await seedOwner(page);
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/`,
      (route) => route.fulfill({ json: PROXIES })
    );
  });

  test("shows Assign Proxy configuration inline on desktop and in a bottom sheet below 1024px", async ({
    page,
    baseURL,
    isMobile,
  }, testInfo) => {
    await installAssignProxyFixtures(page, baseURL);
    const widths = isMobile ? [390] : [1440, 820];
    for (const [index, width] of widths.entries()) {
      await test.step(`Assign Proxy at ${width}px`, async () => {
        await page.setViewportSize({
          width,
          height: width === 390 ? 844 : 1024,
        });
        if (index === 0)
          await page.goto("/playwright/proxy", {
            waitUntil: "domcontentloaded",
          });
        else
          await page.getByRole("button", { name: "Back", exact: true }).click();
        const option = await searchAssignTarget(page);
        const search = page.getByRole("combobox", { name: "Assigned to" });
        await expect(search).toHaveCSS("height", "44px");
        await expect(search).toHaveCSS(
          "font-size",
          width >= 640 ? "14px" : "16px"
        );
        if (width === 1440) await expect(search).toHaveCSS("width", "320px");
        await expect(page.getByRole("listbox")).toHaveCSS(
          "position",
          width === 1440 ? "absolute" : "static"
        );
        if (width < 1024) {
          await search.press("ArrowDown");
          await expect(option).toHaveAttribute("data-focus", "");
          await expect(option).not.toHaveCSS(
            "background-color",
            "rgba(0, 0, 0, 0)"
          );
        }
        const label = option.getByText(ASSIGN_TARGET.handle, { exact: true });
        await expect(label).toHaveCSS("text-overflow", "ellipsis");
        const iconOffset = await search.evaluate((input) => {
          const icon = input.nextElementSibling?.getBoundingClientRect();
          const field = input.getBoundingClientRect();
          return icon
            ? Math.abs(
                field.top + field.height / 2 - icon.top - icon.height / 2
              )
            : Infinity;
        });
        expect(iconOffset).toBeLessThan(1);
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(`assign-search-${width}.png`),
          fullPage: true,
        });
        const actionButton = page.getByRole("button", {
          name: "Allocate Rep",
          exact: true,
        });
        await option.click();
        await actionButton.click();
        const sheet = page.getByRole("dialog", {
          name: "Allocate Rep",
          exact: true,
        });
        const configuration = width === 1440 ? page.getByRole("main") : sheet;
        if (width === 1440) await expect(sheet).toHaveCount(0);
        else
          await expect(
            sheet.getByRole("heading", { name: "Allocate Rep", exact: true })
          ).toBeVisible();
        const save = configuration.getByRole("button", {
          name: "Save",
          exact: true,
        });
        await expect(save).toBeDisabled();
        await expect(save).toHaveCSS("background-color", "rgb(236, 236, 238)");
        await configuration
          .getByRole("switch", { name: "No end time", exact: true })
          .click();
        const time = configuration.getByPlaceholder("Time", { exact: true });
        await expect(time).toBeVisible();
        await time.fill("2");
        const credit = configuration.getByPlaceholder("Credit Amount", {
          exact: true,
        });
        await credit.fill("15");
        await expect(time).toHaveCSS("appearance", "textfield");
        await expect(credit).toHaveCSS("appearance", "textfield");
        const timeMode = configuration.getByRole("button", {
          name: "Time Mode: Hours",
          exact: true,
        });
        await expect(timeMode).toHaveCSS("height", "44px");
        if (width === 1440) {
          await page.setViewportSize({ width, height: 1280 });
          await timeMode.click();
          const daysOption = page.getByRole("menuitem", {
            name: "Days",
            exact: true,
          });
          const menu = page.getByRole("menu").filter({ has: daysOption });
          await expectTimeMenuBesideTrigger(timeMode, menu, "below");
          await daysOption.click();
        } else {
          const sheetId = await sheet.getAttribute("id");
          expect(sheetId).toBeTruthy();
          const sheetHeight = () =>
            page
              .getByTestId("mobile-dialog-header")
              .evaluate(
                (header) =>
                  header
                    .closest(".mobile-wrapper-dialog")
                    ?.getBoundingClientRect().height ?? 0
              );
          const initialHeight = await sheetHeight();
          expect(initialHeight).toBeGreaterThan(0);
          const unitView = page.getByRole("dialog", {
            name: "Time Mode",
            exact: true,
          });
          await expect(timeMode).toHaveAttribute("aria-haspopup", "menu");
          await timeMode.click();
          await expect(unitView).toHaveAttribute("id", sheetId!);
          await expect(unitView.getByRole("menuitem")).toHaveText([
            "Minutes",
            "Hours",
            "Days",
            "Weeks",
            "Months",
          ]);
          const hoursOption = unitView.getByRole("menuitem", {
            name: "Hours",
            exact: true,
          });
          await expect(hoursOption).toHaveAttribute("aria-current", "true");
          await expect(hoursOption).toBeFocused();
          const daysOption = unitView.getByRole("menuitem", {
            name: "Days",
            exact: true,
          });
          await page.keyboard.press("ArrowDown");
          await expect(daysOption).toBeFocused();
          await page.keyboard.press("ArrowUp");
          await expect(hoursOption).toBeFocused();
          await page.keyboard.press("End");
          await expect(
            unitView.getByRole("menuitem", { name: "Months", exact: true })
          ).toBeFocused();
          await page.keyboard.press("Home");
          await expect(
            unitView.getByRole("menuitem", { name: "Minutes", exact: true })
          ).toBeFocused();
          expect(Math.abs((await sheetHeight()) - initialHeight)).toBeLessThan(
            1
          );
          await unitView
            .getByRole("button", { name: "Back", exact: true })
            .click();
          await expect(timeMode).toBeFocused();
          await timeMode.click();
          if (width === 820) {
            await page.setViewportSize({ width: 1024, height: 1024 });
          }
          await unitView
            .getByRole("menuitem", { name: "Days", exact: true })
            .click();
          if (width === 820) {
            await expect(time).toHaveValue("2");
            await expect(credit).toHaveValue("15");
            await page.setViewportSize({ width, height: 1024 });
          }
        }
        const days = configuration.getByRole("button", {
          name: "Time Mode: Days",
          exact: true,
        });
        await expect(days).toBeVisible();
        await expect(time).toHaveValue("2");
        await expect(credit).toHaveValue("15");
        const expiry = await page.evaluate(() => {
          const date = new Date();
          date.setDate(date.getDate() + 2);
          return date.toLocaleString();
        });
        await expect(
          configuration.getByText(expiry, { exact: true })
        ).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(`assign-config-${width}.png`),
          fullPage: true,
        });
        await configuration
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await expect(sheet).toHaveCount(0);
        await expect(actionButton).toBeVisible();
      });
    }
  });

  test("dismisses the mobile assignment sheet until a mocked save is pending", async ({
    page,
    baseURL,
    hasTouch,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installAssignProxyFixtures(page, baseURL);
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const option = await searchAssignTarget(page);
    await option.click();
    const actionButton = page.getByRole("button", {
      name: "Allocate Rep",
      exact: true,
    });
    const sheet = page.getByRole("dialog", {
      name: "Allocate Rep",
      exact: true,
    });
    const sheetTitle = sheet.getByRole("heading", {
      name: "Allocate Rep",
      exact: true,
    });
    const tapOutside = () =>
      hasTouch ? page.touchscreen.tap(16, 100) : page.mouse.click(16, 100);

    await actionButton.click();
    await expect(sheetTitle).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Close", exact: true })
    ).toHaveCount(0);
    await swipeProxySheetDown(page);
    await expect(sheet).toHaveCount(0);
    await actionButton.click();
    await sheet
      .getByRole("switch", { name: "No end time", exact: true })
      .click();
    await sheet
      .getByRole("button", { name: "Time Mode: Hours", exact: true })
      .click();
    const unitView = page.getByRole("dialog", {
      name: "Time Mode",
      exact: true,
    });
    await expect(
      unitView.getByRole("heading", { name: "Time Mode", exact: true })
    ).toBeVisible();
    await swipeProxySheetDown(page);
    await expect(unitView).toHaveCount(0);
    await expect(sheet).toHaveCount(0);
    await actionButton.click();
    await expect(sheetTitle).toBeVisible();
    await tapOutside();
    await expect(sheet).toHaveCount(0);

    const api = getSandboxApiOrigin(baseURL);
    let requestBody: unknown;
    let releaseSave = () => {};
    const pendingSave = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    await page.route(
      (url) =>
        url.origin === api &&
        /^\/api\/proxies\/granted\/actions\/?$/.test(url.pathname),
      async (route) => {
        requestBody = route.request().postDataJSON();
        await pendingSave;
        await route.fulfill({ json: PROXIES[1] });
      }
    );
    await actionButton.click();
    await sheet.getByPlaceholder("Credit Amount", { exact: true }).fill("15");
    try {
      await sheet.getByRole("button", { name: "Save", exact: true }).click();
      await expect
        .poll(() => requestBody)
        .toEqual({
          action_type: "ALLOCATE_REP",
          end_time: null,
          credit_amount: 15,
        });
      await expect(
        sheet.getByRole("button", { name: "Cancel", exact: true })
      ).toBeDisabled();
      await swipeProxySheetDown(page);
      await tapOutside();
      await page.keyboard.press("Escape");
      await expect(sheetTitle).toBeVisible();
    } finally {
      releaseSave();
    }
    await expect(sheet).toHaveCount(0);
    await expect(
      page.getByRole("tablist", { name: "Proxy Type" })
    ).toBeVisible();
  });

  test("aligns the Proxy tabs and Assign Proxy on one row", async ({
    page,
    isMobile,
  }, testInfo) => {
    await page.clock.setFixedTime(new Date("2026-11-28T12:00:00Z"));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const tabs = page.getByRole("tablist", { name: "Proxy Type" });
    const assign = page.getByRole("button", {
      name: "Assign Proxy",
      exact: true,
    });
    for (const width of [320, 360, 390, 767, 768, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      const height = width < 768 ? 38 : 40;
      await expect(tabs).toHaveCSS("height", `${height}px`);
      await expect(assign).toHaveCSS("height", `${height}px`);
      const { topDifference, gap, right } = await assign.evaluate((button) => {
        const tabList =
          button.parentElement!.parentElement!.querySelector(
            '[role="tablist"]'
          )!;
        const tabsBox = tabList.getBoundingClientRect();
        const assignBox = button.getBoundingClientRect();
        return {
          topDifference: Math.abs(tabsBox.top - assignBox.top),
          gap: assignBox.left - tabsBox.right,
          right: assignBox.right,
        };
      });
      expect(topDifference).toBeLessThan(1);
      expect(gap).toBeGreaterThanOrEqual(12);
      expect(right).toBeLessThanOrEqual(width);
      const tabWidths = await tabs.evaluate((element) => ({
        scroll: element.scrollWidth,
        available: element.clientWidth,
      }));
      if (width === 320) {
        expect(tabWidths.scroll).toBeGreaterThan(tabWidths.available);
        await tabs.evaluate((element) => {
          element.scrollLeft = element.scrollWidth;
        });
        await expect
          .poll(() => tabs.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0);
      } else if (isMobile || width >= 767) {
        expect(tabWidths.scroll, `tab width at ${width}px`).toBeLessThanOrEqual(
          tabWidths.available
        );
      }
      if ([360, 390, 1440].includes(width)) {
        await page.screenshot({
          path: testInfo.outputPath(`proxy-header-${width}.png`),
        });
      }
    }
  });

  test("keeps names, actions, statuses and details readable at every width", async ({
    page,
  }, testInfo) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    const rows = page.getByRole("main").locator("[data-proxy-action-row]");
    await expect(rows).toHaveCount(6);
    const filters = page.getByRole("tablist", { name: "Proxy Type" });
    for (const width of [360, 390, 430, 541, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 1100 });
      await expectNoHorizontalOverflow(page);
      await expect(
        main.getByText("Profiles that let you act for them", { exact: true })
      ).toHaveCount(0);
      await expect(
        main.getByText("Profiles you let act for you", { exact: true })
      ).toHaveCount(0);
      for (const title of ["Received proxies", "Granted proxies"]) {
        const sectionTitle = main.getByText(title, { exact: true });
        await expect(sectionTitle).toHaveCSS("font-size", "14px");
        await expect(sectionTitle).toHaveCSS("font-weight", "500");
        await expect(sectionTitle).toHaveCSS("line-height", "20px");
        await expect(sectionTitle).toHaveCSS("color", "rgb(206, 207, 212)");
        await expect(sectionTitle).toHaveCSS("margin", "0px");
        expect(
          await sectionTitle.evaluate((el) => [
            getComputedStyle(el.parentElement!).marginTop,
            getComputedStyle(el.nextElementSibling!).marginTop,
          ])
        ).toEqual(["24px", "12px"]);
      }
      const pending = rows.filter({
        has: page.getByText("Pending", { exact: true }),
      });
      const reject = pending.getByRole("button", {
        name: "Reject",
        exact: true,
      });
      const accept = pending.getByRole("button", {
        name: "Accept",
        exact: true,
      });
      for (const button of [
        accept,
        reject,
        main.getByRole("button", { name: "Revoke", exact: true }).first(),
        main.getByRole("button", { name: "Restore", exact: true }),
      ]) {
        await expect(button).toHaveCSS("height", "36px");
        await expect(button).toHaveCSS("font-size", "12px");
        await expect(button).toHaveCSS("padding-inline-start", "12px");
      }
      await expect(accept).toHaveCSS("color", "rgb(255, 255, 255)");
      await expect(accept).toHaveCSS("background-color", "rgb(4, 120, 87)");
      await expect(reject).toHaveCSS("color", "rgb(249, 112, 102)");
      await expect(reject).toHaveCSS(
        "background-color",
        "rgba(249, 112, 102, 0.14)"
      );
      const rejectBox = (await reject.boundingBox())!;
      const acceptBox = (await accept.boundingBox())!;
      expect(rejectBox.x + rejectBox.width).toBeLessThan(acceptBox.x);
      expect(rejectBox.y).toBe(acceptBox.y);
      await expect(pending.getByText("Pending", { exact: true })).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
      for (const label of ["Granted", "Accepted"]) {
        const status = rows.getByText(label, { exact: true }).first();
        await expect(status).toHaveCSS("color", "rgb(52, 211, 153)");
        await expect(status).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      }
      for (const row of await rows.all()) {
        expect(
          await row.evaluate(
            (element) => element.scrollWidth <= element.clientWidth
          )
        ).toBe(true);
      }
      if (width < 768) {
        const tabs = await filters.getByRole("tab").all();
        for (const tab of tabs) {
          await expect(tab).toHaveCSS("height", "32px");
        }
      }
      await page.screenshot({
        path: testInfo.outputPath(`proxy-${width}.png`),
        fullPage: true,
      });
    }
    await filters.getByRole("tab", { name: "Received", exact: true }).click();
    await expect(rows).toHaveCount(3);
    await expect(
      main.getByText("Granted proxies", { exact: true })
    ).toHaveCount(0);
    await filters
      .getByRole("tab", { name: "Received", exact: true })
      .press("ArrowRight");
    await expect(
      filters.getByRole("tab", { name: "Granted", exact: true })
    ).toBeFocused();
    await expect(rows).toHaveCount(3);
    await expect(
      main.getByRole("button", { name: "Restore", exact: true })
    ).toBeVisible();
    const noCredit = rows.filter({ hasText: "Create Drop To Wave" });
    await expect(noCredit.getByText("Credit:", { exact: true })).toHaveCount(0);
    await expect(noCredit.getByText("Spent:", { exact: true })).toHaveCount(0);
    await expect(noCredit.getByText("Start:", { exact: true })).toBeVisible();
    await expect(noCredit.getByText("Not set", { exact: true })).toBeVisible();
  });

  test("fits two long profile names and Add A Proxy above action rows in one card", async ({
    page,
    baseURL,
  }, testInfo) => {
    const grantor = { ...OWNER, handle: "grantor_with_a_long_profile_handle" };
    const receiver = ASSIGN_TARGET;
    await page.clock.setFixedTime(new Date("2026-11-28T12:00:00Z"));
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/`,
      (route) =>
        route.fulfill({
          json: [
            {
              ...PROXIES[1],
              created_by: grantor,
              granted_to: receiver,
              actions: [PROXIES[1]!.actions[0], PROXIES[1]!.actions[2]],
            },
          ],
        })
    );
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    const from = main.getByRole("link", { name: grantor.handle, exact: true });
    const to = main.getByRole("link", { name: receiver.handle, exact: true });
    const add = main.getByRole("button", { name: "Add A Proxy", exact: true });
    const rows = page.getByRole("main").locator("[data-proxy-action-row]");
    await expect(rows).toHaveCount(2);

    for (const width of [1440, 541, 390, 360, 320]) {
      await page.setViewportSize({ width, height: 1000 });
      await expect(add).toHaveCSS("height", width < 768 ? "32px" : "40px");
      const { headingRight, gapBelowHeading, cardWidth } = await from.evaluate(
        (link) => {
          const heading = link.parentElement!;
          const headingBox = heading.getBoundingClientRect();
          const firstBlock = heading.nextElementSibling!.firstElementChild!;
          return {
            headingRight: headingBox.right,
            cardWidth: heading.closest(".tw-rounded-xl")!.clientWidth,
            gapBelowHeading:
              firstBlock.getBoundingClientRect().top - headingBox.bottom,
          };
        }
      );
      const [fromBox, toBox, addBox] = await Promise.all([
        from.boundingBox(),
        to.boundingBox(),
        add.boundingBox(),
      ]);
      expect(fromBox!.x + fromBox!.width).toBeLessThan(toBox!.x);
      expect(addBox!.x + addBox!.width).toBeCloseTo(headingRight, 0);
      const center = (box: { y: number; height: number }) =>
        box.y + box.height / 2;
      expect(center(fromBox!)).toBeCloseTo(center(toBox!), 0);
      if (cardWidth < 336) {
        expect(addBox!.y).toBeGreaterThan(toBox!.y + toBox!.height);
      } else {
        expect(toBox!.x + toBox!.width).toBeLessThan(addBox!.x);
        expect(center(toBox!)).toBeCloseTo(center(addBox!), 0);
      }
      for (const handle of [grantor.handle, receiver.handle]) {
        const name = main.getByText(handle, { exact: true });
        await expect(name).toHaveCSS("text-overflow", "ellipsis");
        expect(
          await name.evaluate((element) => element.clientWidth)
        ).toBeGreaterThan(0);
      }
      const card = await rows.evaluateAll(([first, second]) => {
        const pair = first!.closest(".tw-rounded-xl")!;
        return {
          shared: pair === second!.closest(".tw-rounded-xl"),
          gap:
            second!.getBoundingClientRect().top -
            first!.getBoundingClientRect().bottom,
          background: getComputedStyle(pair).backgroundColor,
          dividers: [first!, second!].map(
            (row) => getComputedStyle(row).borderTopWidth
          ),
        };
      });
      expect(gapBelowHeading).toBeCloseTo(0, 0);
      expect(card.shared).toBe(true);
      expect(card.gap).toBeCloseTo(0, 0);
      expect(card.background).toBe("rgb(19, 19, 22)");
      expect(card.dividers).toEqual(["1px", "1px"]);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`proxy-long-handles-${width}.png`),
        fullPage: true,
      });
    }

    await add.click();
    await expect(
      main.getByRole("button", { name: "Allocate NIC", exact: true })
    ).toBeVisible();
    await main.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(add).toBeVisible();
  });

  test("orders proxy actions by status and keeps their metadata lines compact", async ({
    page,
    baseURL,
    isMobile,
  }, testInfo) => {
    const mixedActions = [
      action("revoked", ApiProfileProxyActionType.CreateDropToWave, {
        start_time: START + 1,
        accepted_at: START,
        revoked_at: START,
      }),
      action("accepted", ApiProfileProxyActionType.AllocateCic, {
        start_time: START + 2,
        accepted_at: START,
      }),
      action("rejected", ApiProfileProxyActionType.ReadWave, {
        start_time: START + 3,
        rejected_at: START,
      }),
      action("pending", ApiProfileProxyActionType.AllocateRep, {
        credit_amount: 25,
        credit_spent: 0,
      }),
    ];
    await page.route(
      `${getSandboxApiOrigin(baseURL)}/api/profiles/*/proxies/`,
      (route) =>
        route.fulfill({
          json: PROXIES.map((proxy) => ({ ...proxy, actions: mixedActions })),
        })
    );
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const rows = page.getByRole("main").locator("[data-proxy-action-row]");
    const width = isMobile ? 390 : 1440;
    await page.setViewportSize({ width, height: 1100 });
    const pendingHeights: number[] = [];
    for (const section of ["Received", "Granted"]) {
      await page.getByRole("tab", { name: section, exact: true }).click();
      const isGranted = section === "Granted";
      const titles = rows.getByText(
        /^(Allocate Rep|Allocate NIC|Create Drop To Wave|Read Wave)$/
      );
      await expect(titles).toHaveText([
        "Allocate Rep",
        "Allocate NIC",
        ...(isGranted ? ["Create Drop To Wave"] : []),
        "Read Wave",
      ]);
      await expect(titles.first()).toHaveCSS("color", "rgb(239, 239, 241)");
      const rejected = rows.filter({ hasText: "Read Wave" });
      await expect(rejected.getByText("Read Wave", { exact: true })).toHaveCSS(
        "color",
        "rgb(147, 147, 159)"
      );
      if (isGranted) {
        const revoked = rows.filter({ hasText: "Create Drop To Wave" });
        await expect(revoked.getByText("Create Drop To Wave")).toHaveCSS(
          "color",
          "rgb(147, 147, 159)"
        );
        await expect(
          revoked.getByRole("button", { name: "Restore" })
        ).toBeEnabled();
      } else {
        await expect(
          rejected.getByRole("button", { name: "Accept" })
        ).toBeEnabled();
      }
      const pending = rows.first();
      for (const label of ["Credit:", "End:"]) {
        const lineHeight = await pending
          .getByText(label, { exact: true })
          .evaluate(
            (element) => element.parentElement!.getBoundingClientRect().height
          );
        expect(lineHeight).toBe(20);
      }
      if (isGranted) {
        for (const name of ["Edit credit", "Edit end time"]) {
          await expect(pending.getByRole("button", { name })).toHaveCSS(
            "height",
            "28px"
          );
        }
      }
      pendingHeights.push((await pending.boundingBox())!.height);
      await page.screenshot({
        path: testInfo.outputPath(`proxy-action-order-${width}-${section}.png`),
        fullPage: true,
      });
    }
    expect(pendingHeights[0]).toBe(pendingHeights[1]);
  });

  test("shows each profile handle in the shared Proxy status tooltip", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const action = page
      .getByRole("main")
      .locator("[data-proxy-action-row]")
      .first();
    const grantorTooltip = page.getByRole("tooltip").filter({
      hasText: PEER.handle,
    });
    const receiverTooltip = page.getByRole("tooltip").filter({
      hasText: OWNER.handle,
    });
    await action.getByText("Granted", { exact: true }).hover();
    await expect(grantorTooltip).toHaveCSS("opacity", "1");
    await expect(grantorTooltip).toHaveCSS("position", "fixed");
    await expect(grantorTooltip).toHaveCSS("border-radius", "6px");
    await action.getByText("Pending", { exact: true }).hover();
    await expect(receiverTooltip).toHaveCSS("opacity", "1");
  });

  test("keeps Reject and Revoke borderless and rose with a keyboard focus ring", async ({
    page,
  }) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    const canHover = await page.evaluate(
      () => window.matchMedia("(any-hover: hover)").matches
    );
    for (const name of ["Reject", "Revoke"]) {
      const button = main.getByRole("button", { name, exact: true }).first();
      await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
      await expect(button).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
      if (canHover) {
        await button.hover();
        await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
        await expect(button).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
        await expect(button).toHaveCSS(
          "background-color",
          "rgba(249, 112, 102, 0.2)"
        );
      }
      await page.keyboard.press("Tab");
      await button.focus();
      await expect(button).toBeFocused();
      await expect(button).toHaveCSS("color", "rgb(249, 112, 102)");
      await expect(button).toHaveCSS("outline-style", "solid");
      await expect(button).toHaveCSS("outline-color", "rgb(249, 112, 102)");
    }
  });

  test("sends the same action updates and keeps the acceptance dialog clickable", async ({
    page,
    baseURL,
  }) => {
    const api = getSandboxApiOrigin(baseURL);
    await page.route(
      (url) => url.origin === api && /\/acceptance\/?$/.test(url.pathname),
      (route) => route.fulfill({ json: PROXIES[0]!.actions[0] })
    );
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const rows = page.getByRole("main").locator("[data-proxy-action-row]");
    for (const [button, proxy, actionId] of [
      ["Reject", "received", "pending"],
      ["Accept", "received", "pending"],
      ["Revoke", "granted", "granted"],
      ["Restore", "granted", "revoked"],
    ] as const) {
      const endpoint = `/api/proxies/${proxy}/actions/${actionId}/acceptance`;
      const request = page.waitForRequest((request) => {
        const url = new URL(request.url());
        return (
          url.origin === api && url.pathname.replace(/\/$/, "") === endpoint
        );
      });
      const trigger = rows
        .getByRole("button", { name: button, exact: true })
        .first();
      await trigger.click();
      const update = await request;
      expect(update.method()).toBe("POST");
      expect(update.postDataJSON()).toEqual({ action: button.toUpperCase() });
      if (button === "Accept") {
        const dialog = page.getByRole("dialog").filter({
          has: page.getByText("Congratulations", { exact: true }),
        });
        await expect(dialog).toBeVisible();
        await expect
          .poll(() => dialog.boundingBox())
          .toEqual({ x: 0, y: 0, ...page.viewportSize() });
        const close = dialog.getByRole("button", {
          name: "Close",
          exact: true,
        });
        await expect(close).toBeFocused();
        await page.keyboard.press("Shift+Tab");
        await expect(dialog.getByRole("checkbox")).toBeFocused();
        await page.keyboard.press("Tab");
        await expect(close).toBeFocused();
        await close.click();
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
    }
  });

  test("anchors the desktop Hours menu below or above the end-time editor", async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Edit end time" }).first().click();
    await page.getByRole("switch", { name: "No end time" }).click();
    const hours = page.getByRole("button", { name: "Time Mode: Hours" });
    const days = page.getByRole("menuitem", { name: "Days", exact: true });
    const menu = page.getByRole("menu").filter({ has: days });
    const positionTrigger = (top: number) =>
      hours.evaluate((button, targetTop) => {
        window.scrollBy({
          top: button.getBoundingClientRect().top - targetTop,
          behavior: "instant",
        });
      }, top);

    await positionTrigger(290);
    await hours.click();
    await expectTimeMenuBesideTrigger(hours, menu, "below");
    await page.screenshot({
      path: testInfo.outputPath("hours-menu-below.png"),
    });
    const topBeforeScroll = (await hours.boundingBox())!.y;
    await positionTrigger(340);
    expect(
      Math.abs((await hours.boundingBox())!.y - topBeforeScroll)
    ).toBeGreaterThan(5);
    await expectTimeMenuBesideTrigger(hours, menu, "below");
    await hours.click();
    await expect(menu).toHaveCount(0);

    await positionTrigger(550);
    await hours.click();
    await expectTimeMenuBesideTrigger(hours, menu, "above");
    await page.screenshot({
      path: testInfo.outputPath("hours-menu-above.png"),
    });
    await days.click();
    await expect(
      page.getByRole("button", { name: "Time Mode: Days" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
  });

  test("opens the Proxy editors in sheets below 1024px and inline on desktop", async ({
    page,
  }, testInfo) => {
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    await page.getByRole("tab", { name: "Granted", exact: true }).click();
    const native = testInfo.project.name.startsWith("capacitor-");
    for (const width of [360, 390, 768, 1023, 1024, 1280]) {
      await page.setViewportSize({ width, height: width < 640 ? 800 : 1100 });
      const inSheet = width < 1024;
      const phone = width < 640;
      const sheet = page.getByRole("dialog", {
        name: "Allocate Rep",
        exact: true,
      });
      const editor = inSheet ? sheet : main;
      await main
        .getByRole("button", { name: "Edit credit", exact: true })
        .first()
        .click();
      const credit = editor.getByPlaceholder("Credit Amount", {
        exact: true,
      });
      await expect(credit).toBeVisible();
      await expect(credit).toHaveCSS("appearance", "textfield");
      if (inSheet) {
        await expectEditorRow(
          editor.getByText("Credit Amount", { exact: true }),
          credit
        );
        await expect(credit).toHaveCSS("width", "144px");
        await expect(credit).toHaveCSS("text-align", "right");
      } else {
        await expect(sheet).toHaveCount(0);
      }
      await expect(
        editor.getByText("Allocate Rep", { exact: true })
      ).toBeVisible();
      const update = editor.getByRole("button", {
        name: "Update",
        exact: true,
      });
      await expect(update).toBeDisabled();
      await expect(update).toHaveCSS("background-color", "rgb(236, 236, 238)");
      await expectEditorButtonsToFit(page, editor, width);
      await page.screenshot({
        path: testInfo.outputPath(`proxy-credit-editor-${width}.png`),
        fullPage: true,
      });
      const cancel = editor.getByRole("button", {
        name: "Cancel",
        exact: true,
      });
      if (phone) {
        await credit.fill("80");
        await setProxyEditorKeyboard(page, native, true);
        try {
          await expectProxyEditorAboveKeyboard(
            page,
            native,
            credit,
            cancel,
            update
          );
          await swipeProxySheetDown(page);
          await expect(sheet).toHaveCount(0);
        } finally {
          await setProxyEditorKeyboard(page, native, false);
        }
      } else {
        await cancel.click();
      }
      await expect(credit).toHaveCount(0);
      await main
        .getByRole("button", { name: "Edit end time", exact: true })
        .first()
        .click();
      const noEndTime = editor.getByRole("switch", {
        name: "No end time",
        exact: true,
      });
      await expect(noEndTime).toBeVisible();
      if (inSheet) {
        await expectEditorRow(
          editor.getByText("No end time", { exact: true }).first(),
          noEndTime
        );
      } else {
        await expect(sheet).toHaveCount(0);
      }
      await expect(
        editor.getByText("Allocate Rep", { exact: true })
      ).toBeVisible();
      await expectEditorButtonsToFit(page, editor, width);
      await page.screenshot({
        path: testInfo.outputPath(`proxy-no-end-time-editor-${width}.png`),
        fullPage: true,
      });
      await noEndTime.click();
      const time = editor.getByPlaceholder("Time", { exact: true });
      await expect(time).toBeVisible();
      await expect(time).toHaveCSS("appearance", "textfield");
      await expect(update).toHaveCSS("background-color", "rgb(236, 236, 238)");
      await expectEditorButtonsToFit(page, editor, width);
      const hours = editor.getByRole("button", {
        name: "Time Mode: Hours",
      });
      if (inSheet) {
        await expectEditorRow(
          editor.getByText("End time", { exact: true }),
          time,
          hours
        );
        await expect(time).toHaveCSS("width", "72px");
        await expect(hours).toHaveCSS("width", "124px");
      }
      if (phone) {
        await time.fill("2");
        await setProxyEditorKeyboard(page, native, true);
        try {
          await expectProxyEditorAboveKeyboard(
            page,
            native,
            time,
            hours,
            cancel,
            update
          );
          await time.blur();
        } finally {
          await setProxyEditorKeyboard(page, native, false);
        }
        const sheetId = await sheet.getAttribute("id");
        expect(sheetId).toBeTruthy();
        await hours.click();
        const timeMode = page.getByRole("dialog", {
          name: "Time Mode",
          exact: true,
        });
        await expect(timeMode).toHaveAttribute("id", sheetId!);
        await timeMode
          .getByRole("button", { name: "Back", exact: true })
          .click();
        await expect(hours).toBeFocused();
        const expiry = editor
          .getByText("Expires At:", { exact: true })
          .locator("..");
        const before = await expiry.textContent();
        await hours.click();
        await timeMode
          .getByRole("menuitem", { name: "Days", exact: true })
          .click();
        await expect(
          editor.getByRole("button", { name: "Time Mode: Days" })
        ).toBeVisible();
        await expect(time).toHaveValue("2");
        await expect(expiry).not.toHaveText(before!);
      }
      await page.screenshot({
        path: testInfo.outputPath(`proxy-end-time-editor-${width}.png`),
        fullPage: true,
      });
      if (width === 360) {
        await editor.getByRole("button", { name: "Time Mode: Days" }).click();
        await swipeProxySheetDown(page);
        await expect(
          page.getByRole("dialog", { name: "Time Mode" })
        ).toHaveCount(0);
      } else {
        await cancel.click();
      }
      await expect(sheet).toHaveCount(0);
      await expect(
        main.getByRole("button", { name: "Edit end time", exact: true })
      ).toHaveCount(3);
      await expect(
        main.getByText("collector_with_a_long_profile_handle", { exact: true })
      ).toBeVisible();
    }
  });

  test("keeps the credit editor sheet open while the mocked update is saving", async ({
    page,
    baseURL,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const api = getSandboxApiOrigin(baseURL);
    let requestBody: unknown;
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      (url) =>
        url.origin === api &&
        /^\/api\/proxies\/granted\/actions\/granted\/?$/.test(url.pathname),
      async (route) => {
        requestBody = route.request().postDataJSON();
        await pending;
        await route.fulfill({
          json: { ...PROXIES[1]!.actions[0], credit_amount: 80 },
        });
      }
    );
    await page.goto("/playwright/proxy", { waitUntil: "domcontentloaded" });
    await page.getByRole("tab", { name: "Granted", exact: true }).click();
    const edit = page
      .getByRole("button", { name: "Edit credit", exact: true })
      .first();
    await edit.click();
    const sheet = page.getByRole("dialog", {
      name: "Allocate Rep",
      exact: true,
    });
    await sheet.getByPlaceholder("Credit Amount", { exact: true }).fill("80");
    try {
      await sheet.getByRole("button", { name: "Update", exact: true }).click();
      await expect.poll(() => requestBody).toEqual({ credit_amount: 80 });
      const cancel = sheet.getByRole("button", { name: "Cancel", exact: true });
      await expect(cancel).toBeDisabled();
      await page.keyboard.press("Escape");
      await expect(cancel).toBeVisible();
    } finally {
      release();
    }
    await expect(sheet).toHaveCount(0);
    await expect(edit).toBeVisible();
  });
});
