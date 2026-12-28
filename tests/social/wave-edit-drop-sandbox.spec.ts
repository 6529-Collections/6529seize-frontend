import type { Locator, Page } from "@playwright/test";

import type { ApiDrop } from "../../generated/models/ApiDrop";
import type { ApiDropPoll } from "../../generated/models/ApiDropPoll";

import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import {
  dismissNextDevTools,
  expectNoUnsafeSandboxMutations,
  fetchSandboxRequests,
  getSandboxApiOrigin,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  resetSandboxRequests,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";

import { isCapacitorSimulationProject } from "../support/surfaceSimulation";

const SANDBOX_WAVE_ID = "00000000-0000-4000-8000-000000000529";
// Mirrors SANDBOX_SUBMITTED_CHAT_DROP_ID in tests/support/composerSandboxServer.cjs.
const SANDBOX_SUBMITTED_CHAT_DROP_ID = "00000000-0000-4000-8000-000000000539";
const SANDBOX_EDIT_PATH = `/api/drops/${SANDBOX_SUBMITTED_CHAT_DROP_ID}`;
const SANDBOX_CHAT_DROP_CONTENT = "Local-only chat drop from Playwright.";
// Mirrors SANDBOX_EDITED_CHAT_DROP_CONTENT in tests/support/composerSandboxServer.cjs.
const SANDBOX_EDITED_CHAT_DROP_CONTENT =
  "Local-only chat drop from Playwright. (edited)";
// C10: the posted drop arrives already endorsed, so the edit can be seen to
// clear the endorsements.
const C10_POLL_OPTION = "Keep the original wording";
const C10_POLL: ApiDropPoll = {
  id: "00000000-0000-4000-8000-000000000c10",
  options: [
    { option_no: 1, option_string: C10_POLL_OPTION, votes: 1 },
    { option_no: 2, option_string: "Change it", votes: 0 },
  ],
  voted: [1],
  multichoice: false,
  anonymous: false,
  only_droppers_can_respond: false,
  closing_time: Date.now() + 24 * 60 * 60 * 1000,
  is_open: true,
};

test.describe.configure({ mode: "serial" });

test.describe("Wave drop edit local sandbox @auth @medium @local-only", () => {
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_COMPOSER_SANDBOX",
    "Drop edit sandbox requires the local mock API runner."
  );

  test("cancels with escape, then saves an edit through the real affordance", async ({
    baseURL,
    page,
    hasTouch,
    browserName,
  }, testInfo) => {
    if (hasTouch) {
      await page.addInitScript(() => {
        // Seed only the unrelated wallet SDK telemetry IDs: their initializers
        // also require randomUUID. The submission API must still work without it.
        for (const key of ["cbwsdk.store", "base-acc-sdk.store"]) {
          localStorage.setItem(
            key,
            JSON.stringify({
              state: {
                config: { deviceId: "00000000-0000-4000-8000-000000000529" },
              },
              version: 0,
            })
          );
        }
      });
    }
    await gotoSandboxWave(
      page,
      isCapacitorSimulationProject(testInfo.project.name)
    );
    if (hasTouch) {
      // Model the HTTP LAN origin's crypto API before submitting or editing.
      await page.evaluate(() => {
        Object.defineProperty(globalThis.crypto, "randomUUID", {
          configurable: true,
          value: undefined,
        });
      });
    }

    // C10 (intended, keep): endorsements of the old content do not carry
    // over an edit. The backend clears reactions, poll votes and curations on
    // edit (backend #2314): the edit deletes the drop's reactions, curations
    // and its poll with its votes, and the edited drop comes back without
    // them. The posted drop comes back with two reactions (one the viewer's)
    // and a poll the viewer voted in; after the edit the row must show
    // neither instead of keeping the old drop's state.
    await installC10DropResponses(page);

    // Submit the sandbox drop we will edit: own-authored and inside the edit window.
    const submittedDrop = await postEditableDrop(page);
    await expectEndorsed(submittedDrop, true);

    // Escape cancels edit mode without any mutation reaching the API.
    await openDropEditor(page, submittedDrop, hasTouch);
    await expect(dropEditor(submittedDrop)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(dropEditor(submittedDrop)).toBeHidden({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(submittedDrop).toContainText(SANDBOX_CHAT_DROP_CONTENT);
    expect(await fetchEditRequests(baseURL)).toHaveLength(0);

    // Re-enter edit mode, replace the content, and save.
    await openDropEditor(page, submittedDrop, hasTouch);
    const editor = dropEditor(submittedDrop);
    if (hasTouch) await editor.tap();
    else await editor.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(SANDBOX_EDITED_CHAT_DROP_CONTENT);
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("d");
    await expect(editor).toHaveText(SANDBOX_EDITED_CHAT_DROP_CONTENT);
    await expect(editor).toBeFocused();
    if (hasTouch) {
      await holdTouch(page, editor);
      await expect(editor).toBeVisible();
      await expect(editor).toBeFocused();
      await expect(editor).toHaveText(SANDBOX_EDITED_CHAT_DROP_CONTENT);
      await expect(
        page.getByRole("button", { name: "Edit Message", exact: true })
      ).toBeHidden();
      await expect(editor).toHaveCSS(
        browserName === "webkit" ? "-webkit-user-select" : "user-select",
        "text"
      );
    }
    const screenshotPath = testInfo.outputPath("inline-editor.png");
    await page.screenshot({ path: screenshotPath });
    await testInfo.attach("inline editor after cursor and touch gestures", {
      path: screenshotPath,
      contentType: "image/png",
    });
    await submittedDrop.getByRole("button", { name: /^save$/i }).click();

    await expect
      .poll(
        async () =>
          (await fetchEditRequests(baseURL)).map((request) => request.kind),
        {
          timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          message: "Expected exactly one drop edit to reach the mock API.",
        }
      )
      .toEqual(["allowed-sandbox-mutation"]);

    const editRequests = await fetchEditRequests(baseURL);
    expect(editRequests).toHaveLength(1);
    expect(editRequests[0]).toMatchObject({
      kind: "allowed-sandbox-mutation",
      body: expect.objectContaining({
        content: SANDBOX_EDITED_CHAT_DROP_CONTENT,
        part_count: 1,
        mentioned_users_count: 0,
      }),
    });

    // The editor closes (EditingDropContext resets) and the drop shows the new text.
    await expect(dropEditor(submittedDrop)).toBeHidden({
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(submittedDrop).toContainText(SANDBOX_EDITED_CHAT_DROP_CONTENT);
    await expectEndorsed(submittedDrop, false);
    if (hasTouch) {
      await holdTouch(
        page,
        submittedDrop.getByText(SANDBOX_EDITED_CHAT_DROP_CONTENT, {
          exact: true,
        }),
        "touchCancel"
      );
      await page
        .getByRole("button", { name: "Edit Message", exact: true })
        .tap();
      await submittedDrop.getByRole("button", { name: /^cancel$/i }).tap();
      await expect(editor).toBeHidden();
      expect(await fetchEditRequests(baseURL)).toHaveLength(1);
    }
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("continues lists and starts a paragraph after a heading in the inline editor", async ({
    page,
    baseURL,
    hasTouch,
  }, testInfo) => {
    await gotoSandboxWave(
      page,
      isCapacitorSimulationProject(testInfo.project.name)
    );
    const row = await postEditableDrop(page);
    await openDropEditor(page, row, hasTouch);
    const editor = dropEditor(row);
    await editor.click();
    if (hasTouch) {
      await page.keyboard.press("End");
      await page.keyboard.type(" updated");
      await page.keyboard.press("Enter");
      await expect(editor).toBeVisible();
      await expect(editor).toContainText("updated");
    } else {
      await page.keyboard.press("ControlOrMeta+a");
      for (const [marker, tag] of [
        ["- ", "ul"],
        ["1. ", "ol"],
      ] as const) {
        await page.keyboard.type(marker + "First");
        const items = row
          .getByRole("textbox")
          .locator(tag)
          .getByRole("listitem");
        await expect(items).toHaveCount(1);
        await page.keyboard.press("Enter");
        await page.keyboard.type("Second");
        await expect(items).toHaveText(["First", "Second"]);
        await page.keyboard.press("Enter");
        await page.keyboard.press("Enter");
        await expect(editor.getByRole("paragraph")).toBeVisible();
      }
      await page.keyboard.type("## Heading");
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("Body");
      await expect(editor.getByRole("heading")).toHaveText("Heading");
      await expect(editor.getByRole("paragraph")).toHaveText("Body");
      const cancel = row.getByRole("button", { name: /^cancel$/i });
      await page.keyboard.press("Tab");
      await expect(
        row.getByRole("button", { name: "Open emoji picker" })
      ).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(cancel).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(row.getByRole("button", { name: /^save$/i })).toBeFocused();
    }
    expect(await fetchEditRequests(baseURL)).toHaveLength(0);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps emoji and the draft through a rejected save and retry", async ({
    page,
    baseURL,
    hasTouch,
  }, testInfo) => {
    await gotoSandboxWave(
      page,
      isCapacitorSimulationProject(testInfo.project.name),
      ["gm"]
    );
    const original = "Hi :gm: there";
    const bodies: string[] = [];
    await page.route("**/api/drops", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const response = await route.fetch();
      const drop: ApiDrop = await response.json();
      await route.fulfill({
        response,
        json: { ...drop, parts: [{ ...drop.parts[0], content: original }] },
      });
    });
    await page.route(`**${SANDBOX_EDIT_PATH}`, async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const body = route.request().postDataJSON() as {
        parts: { content: string }[];
      };
      bodies.push(body.parts[0]!.content);
      await route.fulfill({
        status: 422,
        json: { message: "Edit rejected in local sandbox" },
      });
    });
    const row = await postEditableDrop(page, "there");
    const open = () => openDropEditor(page, row, hasTouch, "there");
    await open();
    const editor = dropEditor(row);
    const save = row.getByRole("button", { name: /^save$/i });
    await expect(row.getByRole("textbox").locator("img")).toBeVisible();
    await save.click();
    await expect(editor).toBeHidden();
    expect(bodies).toEqual([]);

    await open();
    await editor.click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(" :smile:!");
    await expect(editor).toContainText("😄");
    await save.click();
    await expect.poll(() => bodies).toEqual([original + " :smile:!"]);
    await expect(save).toBeEnabled();
    await expect(
      page.getByRole("alert").filter({ hasText: "Couldn't update this drop" })
    ).toBeVisible();
    if (!hasTouch) await expect(editor).toBeFocused();
    await expect(editor).toContainText("😄");
    await expect(row.getByRole("textbox").locator("img")).toBeVisible();
    // Retry with the mock API's accepted update and require a real success.
    await page.unroute(`**${SANDBOX_EDIT_PATH}`);
    if (hasTouch) await editor.tap();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type(SANDBOX_EDITED_CHAT_DROP_CONTENT);
    await save.click();
    await expect(editor).toBeHidden();
    await expect(row).toContainText(SANDBOX_EDITED_CHAT_DROP_CONTENT);
    expect(await fetchEditRequests(baseURL)).toHaveLength(1);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("rejects tampered edit mutation bodies", async ({ baseURL }) => {
    await resetSandboxRequests(baseURL);

    const response = await fetch(
      `${getSandboxApiOrigin(baseURL)}${SANDBOX_EDIT_PATH}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parts: [
            {
              content: "Unexpected sandbox edit body",
              quoted_drop: null,
              media: [],
            },
          ],
          title: null,
          metadata: [],
          referenced_nfts: [],
          mentioned_users: [],
          mentioned_waves: [],
          signature: null,
        }),
      }
    );

    expect(response.status).toBe(409);
    await expect
      .poll(async () => await fetchSandboxRequests(baseURL), {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
        message: "Expected the mock API to log the rejected edit mutation.",
      })
      .toContainEqual(
        expect.objectContaining({
          method: "POST",
          path: SANDBOX_EDIT_PATH,
          kind: "dangerous-composer-mutation",
        })
      );

    await resetSandboxRequests(baseURL);
    await expectNoUnsafeSandboxMutations(baseURL);
  });
});

async function postEditableDrop(
  page: Page,
  expected = SANDBOX_CHAT_DROP_CONTENT
) {
  const composer = page
    .getByRole("textbox", { name: "Write a message" })
    .last();
  await composer.fill(SANDBOX_CHAT_DROP_CONTENT);
  // Real pointer click on purpose: regression coverage for the quick-DM
  // launcher overlaying the Post button (WaveComposerDockVisibility).
  await page.getByRole("button", { name: "Post" }).last().click();

  const submittedDrop = page.getByRole("main").locator('[data-serial-no="2"]');
  await expect(submittedDrop).toBeVisible({
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  await expect(submittedDrop).toContainText(expected);
  await expect(composer).toHaveText("");
  return submittedDrop;
}

async function installC10DropResponses(page: Page) {
  // The post returns the drop endorsed.
  await page.route("**/api/drops", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    const drop = (await response.json()) as ApiDrop;
    const context = drop.context_profile_context;
    if (!context) throw new Error("The sandbox drop has no viewer context.");
    const reactor = {
      ...drop.author,
      id: "c10-reactor",
      handle: "c10-reactor",
    };
    const endorsed: ApiDrop = {
      ...drop,
      reactions: [{ reaction: ":+1:", profiles: [drop.author, reactor] }],
      context_profile_context: { ...context, reaction: ":+1:" },
      poll: C10_POLL,
    };
    return route.fulfill({ response, json: endorsed });
  });
  // The edit returns it as the backend does: no reactions and no poll (the
  // API omits `poll` when the drop has none). Only the edit request matches.
  await page.route(`**${SANDBOX_EDIT_PATH}`, async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    const response = await route.fetch();
    const { poll: _poll, ...drop } = (await response.json()) as ApiDrop;
    const context = drop.context_profile_context;
    if (!context) throw new Error("The sandbox drop has no viewer context.");
    const cleared: ApiDrop = {
      ...drop,
      reactions: [],
      context_profile_context: { ...context, reaction: null },
    };
    return route.fulfill({ response, json: cleared });
  });
}

async function expectEndorsed(submittedDrop: Locator, endorsed: boolean) {
  const reactionChip = submittedDrop.getByRole("button", { name: /^👍 \d/ });
  const voteCount = submittedDrop.getByText("1 vote", { exact: true });
  const pollOption = submittedDrop.getByText(C10_POLL_OPTION, { exact: true });
  if (endorsed) {
    await expect(reactionChip).toHaveAccessibleName("👍 2");
    // Voted: the poll shows its results.
    await expect(pollOption).toBeVisible();
    await expect(voteCount).toBeVisible();
    return;
  }
  await expect(reactionChip).toHaveCount(0);
  await expect(pollOption).toHaveCount(0);
  await expect(voteCount).toHaveCount(0);
}

function dropEditor(submittedDrop: Locator): Locator {
  return submittedDrop.getByRole("textbox");
}

async function fetchEditRequests(baseURL: string | undefined) {
  return (await fetchSandboxRequests(baseURL)).filter(
    (request) => request.method === "POST" && request.path === SANDBOX_EDIT_PATH
  );
}

async function openDropEditor(
  page: Page,
  submittedDrop: Locator,
  hasTouch: boolean,
  touchText = SANDBOX_CHAT_DROP_CONTENT
) {
  await dismissNextDevTools(page);
  if (hasTouch) {
    // Model a keyboard that has not finished dismissing when actions appear.
    const previousInset = await page.evaluate(() => {
      const style = document.documentElement.style;
      const previous = style.getPropertyValue("--native-keyboard-inset-bottom");
      style.setProperty("--native-keyboard-inset-bottom", "300px");
      return previous;
    });
    await holdTouch(
      page,
      submittedDrop.getByText(touchText, {
        exact: touchText === SANDBOX_CHAT_DROP_CONTENT,
      }),
      "touchCancel"
    );
    const container = page
      .getByRole("dialog", { name: "Drop actions", exact: true })
      .locator(".tw-pointer-events-none.tw-fixed.tw-inset-x-0");
    // The sheet now uses a layout bottom offset, rather than a transform.
    // Assert the same final-position guarantee while the keyboard closes.
    const bottomOffset = () =>
      container.evaluate((element) =>
        Math.abs(window.innerHeight - element.getBoundingClientRect().bottom)
      );
    await expect.poll(bottomOffset).toBeLessThanOrEqual(1);
    await page.evaluate((previous) => {
      const style = document.documentElement.style;
      if (previous)
        style.setProperty("--native-keyboard-inset-bottom", previous);
      else style.removeProperty("--native-keyboard-inset-bottom");
    }, previousInset);
    await expect.poll(bottomOffset).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Edit Message", exact: true }).tap();
    await expect(dropEditor(submittedDrop)).toBeVisible();
    return;
  }
  await submittedDrop.hover();

  const editButton = submittedDrop.getByRole("button", { name: "Edit" });
  await expect(editButton).toBeVisible({
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
  await editButton.click();

  await expect(dropEditor(submittedDrop)).toBeVisible({
    timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  });
}

async function holdTouch(
  page: Page,
  target: Locator,
  release: "touchEnd" | "touchCancel" = "touchEnd"
) {
  await target.tap({ trial: true });
  const box = await target.boundingBox();
  if (!box) throw new Error("Touch target is not visible.");
  const x = box.x + Math.min(20, box.width / 2);
  const y = box.y + Math.min(15, box.height / 2);
  if (page.context().browser()?.browserType().name() !== "chromium") {
    // Playwright has no trusted hold API for WebKit. Exercise the same DOM
    // touch sequence there; Chromium supplies real touch-input coverage.
    const element = await target.elementHandle();
    if (!element) throw new Error("Touch target is not attached.");
    try {
      await element.dispatchEvent("touchstart", {
        touches: [{ identifier: 0, clientX: x, clientY: y }],
      });
      await page.waitForTimeout(750);
      await element.dispatchEvent(
        release === "touchEnd" ? "touchend" : "touchcancel",
        { touches: [] }
      );
    } finally {
      await element.dispose();
    }
    return;
  }
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    // A stationary hold must exceed the drop's 500ms action-sheet threshold.
    await page.waitForTimeout(750);
    await touch.send("Input.dispatchTouchEvent", {
      // Cancel menu-entry gestures to avoid Chromium retargeting the release
      // click into the newly portaled sheet. Editor regression gestures end normally.
      type: release,
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
}

async function gotoSandboxWave(
  page: Page,
  nativeHeader: boolean,
  emojiIds: string[] = []
) {
  // The touch sheet requests curation memberships; this fixture has none.
  await page.route("**/api/drops/*/curations**", async (route) => {
    await route.fulfill({ json: [] });
  });
  await page.route(
    (url) =>
      (url.searchParams.get("url") ?? url.pathname).endsWith(
        "/6529-emoji/emoji-list.json"
      ),
    async (route) => {
      await route.fulfill({
        contentType: "application/json",
        json: emojiIds,
        status: 200,
      });
    }
  );

  // Open-graph lookups fire as page-level POST batches; fulfill them in-page
  // so they never count as blocked mutations against the sandbox guard.
  await page.route("**/api/open-graph**", async (route) => {
    if (route.request().method().toUpperCase() === "POST") {
      await route.fulfill({
        contentType: "application/json",
        json: { errors: {}, results: {} },
        status: 200,
      });
      return;
    }

    await route.fulfill({
      contentType: "application/json",
      json: { url: null, title: null, description: null },
      status: 200,
    });
  });

  await page.goto(`/waves/${SANDBOX_WAVE_ID}`, {
    waitUntil: "domcontentloaded",
  });
  await waitForRouteReady(page);
  // The development indicator can overlap inline Save on native layouts.
  // Runtime errors still fail through the shared page diagnostics fixture.
  await page.addStyleTag({ content: "nextjs-portal { visibility: hidden; }" });
  await expect(page).toHaveURL(new RegExp(`/waves/${SANDBOX_WAVE_ID}$`));
  await expect(
    nativeHeader
      ? page.getByRole("button", {
          name: "About Local Composer Sandbox Wave",
          exact: true,
        })
      : page.getByRole("heading", {
          level: 1,
          name: "Local Composer Sandbox Wave",
        })
  ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
  await expect(
    page.getByRole("textbox", { name: "Write a message" }).last()
  ).toBeVisible({ timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
  await dismissNextDevTools(page);
  await expectNoHorizontalOverflow(page);
}
