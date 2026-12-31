import {
  type ApiMainStageTraitRule,
  ApiMainStageTraitRuleTypeEnum,
} from "@/generated/models/ApiMainStageTraitRule";
import competitionRuleDefaults from "../support/competitionRuleDefaults.json";
import { writeFile } from "node:fs/promises";
import composerSandboxConstants from "../support/composerSandboxConstants.json";
import {
  installSurfaceSimulation,
  isCapacitorSimulationProject,
  NATIVE_DOWNLOAD_CONTROL_NAME,
} from "../support/surfaceSimulation";
import { devices } from "@playwright/test";
import type {
  Frame,
  Locator,
  Page,
  Request,
  TestInfo,
  WebSocketRoute,
} from "@playwright/test";
import type { ApiDropAndWave } from "@/generated/models/ApiDropAndWave";
import type { ApiDropRater } from "@/generated/models/ApiDropRater";
import type { ApiDropV2 } from "@/generated/models/ApiDropV2";
import type { ApiDropV2PageWithoutCount } from "@/generated/models/ApiDropV2PageWithoutCount";
import type { ApiWaveOverview } from "@/generated/models/ApiWaveOverview";
import type { ArtworkDraft } from "@/components/waves/memes/submission/hooks/artworkSubmissionDraft";
import { ApiDropMainType } from "@/generated/models/ApiDropMainType";
import { observeCachedChatResponse } from "../support/cachedChatResponse";
import { expectCompetitionScroll } from "../support/competitionScroll";
import { longPressMessage } from "../support/longPressMessage";
import {
  expectNativeLeaderboardArtwork,
  expectNativeLeaderboardReady,
  observeNativeLeaderboard,
} from "../support/nativeLeaderboard";
import {
  monitorRememberedLeaderboard,
  retainDesktopWaveSidebar,
} from "../support/waveNavigationContinuity";
import {
  expect,
  expectNoHorizontalOverflow,
  test as sandboxTest,
} from "../testHelpers";
import {
  dismissNextDevTools,
  expectNoUnsafeSandboxMutations,
  getSandboxApiOrigin,
  hideNextDevOverlay,
  LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
  useLocalSandboxMutationGuard,
} from "../support/localSandbox";
import { withFailureState } from "../support/failureState";

// A failed test attaches the page state and console tail it ended with.
const test = sandboxTest.extend({
  page: async ({ page }, use, testInfo) =>
    withFailureState(page, use, testInfo),
});

const WAVE = "00000000-0000-4000-8000-000000000529";
const ACCESS_WAVE = "00000000-0000-4000-8000-000000000566";
const PROFILE = "00000000-0000-4000-8000-000000000531";
const MEMES_WAVE = composerSandboxConstants.linkedDropMemesWaveId;

function termsAgreement(dialog: Locator, pressed: boolean) {
  return dialog.getByRole("button", {
    name: "I have read and understood the above and will certify it with a signature from my wallet.",
    exact: true,
    pressed,
  });
}
const entryDropId = (id: string) =>
  id === "alpha"
    ? "00000000-0000-4000-8000-000000000532"
    : "00000000-0000-4000-8000-000000000533";
const ROOT = `/waves/${WAVE}/decisions`;
if (process.env["PLAYWRIGHT_MY_VOTES_VIDEO"] === "1") test.use({ video: "on" });

function myVotesInput(scope: Locator | Page) {
  return scope
    .getByRole("textbox", { name: "Your vote", exact: true })
    .or(scope.getByRole("spinbutton", { name: "Your vote", exact: true }));
}

async function enterMyVotesSelection(panel: Locator) {
  const select = panel.getByRole("button", { name: "Select", exact: true });
  if (await select.isVisible()) await select.click();
}

async function expectCompactVoteMediaLayout(row: Locator) {
  const alignment = await row.getByRole("heading").evaluate((heading) => {
    const badge = heading.parentElement!.firstElementChild;
    const article = heading.closest("article")!;
    const artwork = article.querySelector("[data-my-vote-open]")!;
    const author = article.querySelector("[data-my-vote-author]")!;
    if (!badge || badge === heading)
      throw new Error("Title media badge is missing");
    const titleRange = document.createRange();
    titleRange.selectNodeContents(heading.querySelector("button")!);
    const authorRange = document.createRange();
    authorRange.selectNodeContents(author.querySelector("a")!);
    const badgeBounds = badge.getBoundingClientRect();
    const artworkBounds = artwork.getBoundingClientRect();
    const titleBounds = titleRange.getBoundingClientRect();
    const avatarBounds = author.firstElementChild!.getBoundingClientRect();
    const mediaFrame = badge.firstElementChild!.getBoundingClientRect();
    const mediaSymbol = badge.querySelector("svg")!.getBoundingClientRect();
    const handleBounds = authorRange.getBoundingClientRect();
    const levelBounds = author.lastElementChild!.getBoundingClientRect();
    const handleCenter = handleBounds.top + handleBounds.height / 2;
    return {
      artworkGap: badgeBounds.left - artworkBounds.right,
      titleGap: heading.getBoundingClientRect().left - badgeBounds.right,
      authorLeftGap: avatarBounds.left - badgeBounds.left,
      authorTextLeftGap: handleBounds.left - titleBounds.left,
      avatarWidth: avatarBounds.width,
      avatarHeight: avatarBounds.height,
      mediaFrameWidth: mediaFrame.width,
      mediaFrameHeight: mediaFrame.height,
      mediaFrameLeftGap: mediaFrame.left - avatarBounds.left,
      mediaSymbolWidth: mediaSymbol.width,
      mediaSymbolHeight: mediaSymbol.height,
      avatarBottomGap: artworkBounds.bottom - avatarBounds.bottom,
      avatarCenterGap:
        avatarBounds.top + avatarBounds.height / 2 - handleCenter,
      levelCenterGap: levelBounds.top + levelBounds.height / 2 - handleCenter,
      titleFontSize: getComputedStyle(heading.querySelector("button")!)
        .fontSize,
      iconCenterGap:
        badgeBounds.top +
        badgeBounds.height / 2 -
        titleBounds.top -
        titleBounds.height / 2,
      titleHandleGap:
        authorRange.getBoundingClientRect().top - titleBounds.bottom,
      artworkOverlays: artwork.parentElement!.children.length - 1,
    };
  });
  expect(alignment.artworkGap).toBe(16);
  expect(alignment.titleGap).toBe(8);
  expect(alignment.authorLeftGap).toBe(0);
  expect(alignment.authorTextLeftGap).toBe(0);
  expect(alignment.avatarWidth).toBe(20);
  expect(alignment.avatarHeight).toBe(20);
  expect(alignment.mediaFrameWidth).toBe(20);
  expect(alignment.mediaFrameHeight).toBe(20);
  expect(alignment.mediaFrameLeftGap).toBe(0);
  expect(alignment.mediaSymbolWidth).toBe(9);
  expect(alignment.mediaSymbolHeight).toBe(9);
  expect(alignment.avatarBottomGap).toBe(0);
  expect(Math.abs(alignment.avatarCenterGap)).toBeLessThanOrEqual(1);
  expect(Math.abs(alignment.levelCenterGap)).toBeLessThanOrEqual(1);
  expect(alignment.titleFontSize).toBe("15px");
  expect(Math.abs(alignment.iconCenterGap)).toBeLessThanOrEqual(2);
  expect(alignment.titleHandleGap).toBeGreaterThanOrEqual(12);
  expect(alignment.titleHandleGap).toBeLessThanOrEqual(24);
  expect(alignment.artworkOverlays).toBe(0);
}

async function toolbarButtonSpacing(button: Locator) {
  const read = () =>
    button.evaluate((element) => {
      const outer = getComputedStyle(element);
      const inner = getComputedStyle(element.firstElementChild!);
      return {
        height: outer.height,
        padding: outer.padding,
        contentHeight: inner.height,
        contentPadding: inner.padding,
        contentBorder: inner.borderWidth,
        fontSize: inner.fontSize,
        lineHeight: inner.lineHeight,
        fontWeight: inner.fontWeight,
      };
    });
  // A re-render can replace the button while it is read, which leaves every
  // computed value empty. Read the fresh button again until the values exist.
  let spacing = await read();
  await expect
    .poll(async () => {
      spacing = await read();
      return spacing.height;
    })
    .not.toBe("");
  return spacing;
}

async function expectNumericVoteAppearance(input: Locator) {
  await expect(input).toHaveCSS("background-color", "rgb(28, 28, 33)");
  await expect(input).toHaveCSS("color", "rgb(239, 239, 241)");
  await expect(input).toHaveCSS("font-weight", "600");
  await expect(input).toHaveCSS("font-variant-numeric", "tabular-nums");
  expect(
    await input.evaluate(
      (element) =>
        getComputedStyle(element).fontFamily ===
        getComputedStyle(document.body).fontFamily
    )
  ).toBe(true);
}

async function expectArtworkTitleHitTarget(title: Locator, action: Locator) {
  await title.scrollIntoViewIfNeeded();
  await expect(action).toBeVisible();
  await expect
    .poll(() =>
      title.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return document
          .elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
          ?.closest("button")
          ?.getAttribute("aria-label");
      })
    )
    .toBe(await action.getAttribute("aria-label"));
}

async function expectWinnerCardFocus(card: Locator, title: string) {
  const open = card.getByRole("button", { name: `Open ${title}`, exact: true });
  const voter = card.getByRole("link", {
    name: "View voter0's profile",
    exact: true,
  });
  await expect(voter).toHaveAttribute("href", "/voter0");
  await voter.click({ trial: true });
  await open.focus();
  await open.press("Tab");
  await expect(open).not.toBeFocused();
  await card.page().keyboard.press("Shift+Tab");
  await expect(open).toBeFocused();
  await expect
    .poll(() => open.evaluate((element) => element.matches(":focus-visible")))
    .toBe(true);
}

async function expectVoteSurface(dialog: Locator, opensAsSheet: boolean) {
  await expect(
    dialog.getByRole("heading", { name: "Vote for this artwork", exact: true })
  ).toBeVisible();
  const header = dialog.getByTestId("mobile-dialog-header");
  if (!opensAsSheet) {
    await expect(header).toHaveCount(0);
    return;
  }
  await expect(header).toBeVisible();
  await expect
    .poll(() =>
      header.evaluate((element) => {
        const bounds = element
          .closest(".mobile-wrapper-dialog")
          ?.getBoundingClientRect();
        return (
          bounds !== undefined &&
          Math.abs(bounds.bottom - window.innerHeight) < 2
        );
      })
    )
    .toBe(true);
}

async function expectVoteHeight(
  scope: Locator,
  previous?: { inputArea: number; container: number }
) {
  const area = scope
    .getByRole("group", { name: "Vote controls", exact: true })
    .locator("[data-vote-input-area]");
  await expect(area).toBeVisible();
  const geometry = await area.evaluate(async (element) => {
    const mini = element.closest(".is-mini");
    // The dialog role can be viewport-sized or have no box. Measure the
    // actual submission card or visible voting surface instead.
    const container =
      mini?.parentElement ??
      element.closest(".tw-rounded-t-2xl, .tw-shadow-2xl");
    if (!container) throw new Error("Voting card or surface missing");
    await Promise.all(
      container
        .getAnimations({ subtree: true })
        .filter((animation) =>
          Number.isFinite(animation.effect?.getTiming().iterations)
        )
        .map((animation) => animation.finished.catch(() => undefined))
    );
    return {
      inputArea: element.getBoundingClientRect().height,
      container: container.getBoundingClientRect().height,
      compact: !!mini,
    };
  });
  if (geometry.compact) expect(geometry.inputArea).toBe(50);
  else expect(geometry.inputArea).toBeGreaterThanOrEqual(80);
  expect(geometry.container).toBeGreaterThan(geometry.inputArea);
  if (previous) {
    expect(Math.abs(geometry.inputArea - previous.inputArea)).toBeLessThan(1);
    expect(Math.abs(geometry.container - previous.container)).toBeLessThan(1);
  }
  return geometry;
}

async function verifyVoteBreakpoints(
  page: Page,
  scope: Locator,
  testInfo: TestInfo,
  name: string
) {
  const viewport = page.viewportSize()!;
  const panel = scope.getByRole("group", {
    name: "Vote controls",
    exact: true,
  });
  const mode = scope.getByRole("group", { name: "Vote input mode" });
  const originalMode = await panel.getAttribute("data-vote-mode");
  const measurements = [];
  const expectContained = async () => {
    const overflow = await panel.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      return [
        ...element.querySelectorAll(
          '[data-vote-panel-header], [data-vote-credits], dl:not(.tw-sr-only), button, input:not([type="range"]), textarea, [data-vote-slider-thumb]'
        ),
      ]
        .filter((child) => {
          const box = child.getBoundingClientRect();
          return (
            box.width > 0 &&
            box.height > 0 &&
            (box.left < bounds.left - 1 ||
              box.right > bounds.right + 1 ||
              child.scrollWidth > child.clientWidth + 1)
          );
        })
        .map((child) => {
          const box = child.getBoundingClientRect();
          const style = getComputedStyle(child);
          return {
            label:
              child.getAttribute("aria-label") ||
              child.textContent ||
              child.tagName,
            type: child.getAttribute("type"),
            left: box.left,
            right: box.right,
            panelLeft: bounds.left,
            panelRight: bounds.right,
            clientWidth: child.clientWidth,
            scrollWidth: child.scrollWidth,
            marginLeft: style.marginLeft,
            marginRight: style.marginRight,
          };
        });
    });
    expect(overflow).toEqual([]);
    await expectNoHorizontalOverflow(page);
  };
  try {
    for (const width of testInfo.project.use.hasTouch
      ? [320, 390]
      : [768, 1024, 1440]) {
      await page.setViewportSize({ ...viewport, width });
      await mode.getByRole("button", { name: "Numeric", exact: true }).click();
      const numeric = await expectVoteHeight(scope);
      await expectNumericVoteAppearance(
        panel
          .getByRole("textbox", { name: "Your vote", exact: true })
          .or(panel.getByRole("spinbutton", { name: "Your vote", exact: true }))
      );
      const numericField = panel
        .getByRole("textbox", { name: "Your vote", exact: true })
        .or(panel.getByRole("spinbutton", { name: "Your vote", exact: true }));
      expect(
        await numericField.evaluate((input) => {
          const unit = input.parentElement?.querySelector("span");
          return (
            unit !== null &&
            unit !== undefined &&
            unit.scrollWidth <= unit.clientWidth
          );
        })
      ).toBe(true);
      await expectContained();
      await mode.getByRole("button", { name: "Slider", exact: true }).click();
      const slider = await expectVoteHeight(scope, numeric);
      await expectContained();
      await mode.getByRole("button", { name: "Numeric", exact: true }).click();
      const restored = await expectVoteHeight(scope, numeric);
      await expectContained();
      measurements.push({ width, numeric, slider, restored });
      await panel.screenshot({
        path: testInfo.outputPath(`${name}-${width}.png`),
      });
    }
  } finally {
    await page.setViewportSize(viewport);
    await mode
      .getByRole("button", {
        name: originalMode === "slider" ? "Slider" : "Numeric",
        exact: true,
      })
      .click();
  }
  await testInfo.attach(`${name}-geometry`, {
    body: JSON.stringify(measurements),
    contentType: "application/json",
  });
}

const emitNativeKeyboard = (
  page: Page,
  eventName: string,
  keyboardHeight = 0
) =>
  page.evaluate(
    ({ eventName, keyboardHeight }) =>
      globalThis.dispatchEvent(
        new CustomEvent(`playwright:${eventName}`, {
          detail: { keyboardHeight },
          cancelable: true,
        })
      ),
    { eventName, keyboardHeight }
  );

async function verifyNativePreviewKeyboard(
  page: Page,
  dialog: Locator,
  source: Locator,
  close: Locator,
  testInfo: TestInfo,
  name: string,
  field?: Locator
) {
  const background = await source.evaluateHandle((element) => {
    let parent = element.parentElement;
    while (parent && !parent.style.height.includes("--layout-viewport-height"))
      parent = parent.parentElement;
    if (!parent) throw new Error("Wave layout container missing");
    return parent;
  });
  const backgroundHeight = await background.evaluate(
    (element) => element.getBoundingClientRect().height
  );
  const draft = field ? await field.inputValue() : undefined;
  await page.waitForFunction(() => {
    const runtime = globalThis as typeof globalThis & {
      __playwrightKeyboardListeners?: string[];
    };
    return runtime.__playwrightKeyboardListeners?.includes("keyboardWillShow");
  });
  const layout = dialog.getByTestId("artist-preview-app-layout");
  const sample = (eventName: "keyboardWillShow" | "keyboardWillHide") =>
    layout.evaluate(
      async (element, { eventName, background }) => {
        const reference = document.createElement("div");
        reference.style.cssText = "position:fixed;top:0;left:-5px;width:1px;";
        reference.style.height = element.style.height;
        reference.style.transition =
          "height var(--native-keyboard-layout-transition-duration, 0ms) var(--native-keyboard-layout-transition-easing, ease-out)";
        document.body.append(reference);
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
        const starting = element.getBoundingClientRect().height;
        const initialBackground = {
          height: background.getBoundingClientRect().height,
          scroll: background.scrollTop,
        };
        const delivered = !globalThis.dispatchEvent(
          new CustomEvent(`playwright:${eventName}`, {
            detail: {
              keyboardHeight: eventName === "keyboardWillShow" ? 300 : 0,
            },
            cancelable: true,
          })
        );
        const frames: {
          height: number;
          drift: number;
          backgroundMovement: number;
        }[] = [];
        const start = performance.now();
        try {
          while (performance.now() - start < 350) {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve())
            );
            const height = element.getBoundingClientRect().height;
            frames.push({
              height,
              drift: height - reference.getBoundingClientRect().height,
              backgroundMovement: Math.max(
                Math.abs(
                  background.getBoundingClientRect().height -
                    initialBackground.height
                ),
                Math.abs(background.scrollTop - initialBackground.scroll)
              ),
            });
          }
        } finally {
          reference.remove();
        }
        return {
          delivered,
          frames,
          starting,
          settled: element.getBoundingClientRect().height,
          expected: innerHeight - (eventName === "keyboardWillShow" ? 300 : 0),
          reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        };
      },
      { eventName, background }
    );
  const expectAligned = (motion: Awaited<ReturnType<typeof sample>>) => {
    expect(motion.delivered).toBe(true);
    expect(motion.frames.length).toBeGreaterThan(2);
    expect(motion.settled).toBeCloseTo(motion.expected, 0);
    expect(Math.abs(motion.starting - motion.settled)).toBeCloseTo(300, 0);
    expect(
      Math.max(...motion.frames.map((frame) => Math.abs(frame.drift)))
    ).toBeLessThan(2);
    expect(
      Math.max(...motion.frames.map((frame) => frame.backgroundMovement))
    ).toBeLessThan(1);
    if (!motion.reduced)
      expect(
        motion.frames.some(
          (frame) =>
            frame.height > Math.min(motion.starting, motion.settled) + 1 &&
            frame.height < Math.max(motion.starting, motion.settled) - 1
        )
      ).toBe(true);
  };
  try {
    const show = await sample("keyboardWillShow");
    expectAligned(show);
    await emitNativeKeyboard(page, "keyboardDidShow", 300);
    if (field) {
      await expect(field).toBeFocused();
      await expect(field).toBeInViewport({ ratio: 1 });
      await expect(
        dialog
          .getByLabel("Optional rationale reply")
          .locator('xpath=ancestor::div[contains(@class,"tw-grid-rows-")][1]')
      ).toHaveCSS(
        "transition-timing-function",
        await layout.evaluate(
          (element) => getComputedStyle(element).transitionTimingFunction
        )
      );
    }
    await expect(close).toBeInViewport({ ratio: 1 });
    const hide = await sample("keyboardWillHide");
    expectAligned(hide);
    await emitNativeKeyboard(page, "keyboardDidHide");
    if (field) await expect(field).toHaveValue(draft!);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const reduced = await sample("keyboardWillShow");
    expectAligned(reduced);
    await expect(page.locator("html")).toHaveCSS(
      "--native-keyboard-layout-transition-duration",
      "0ms"
    );
    await emitNativeKeyboard(page, "keyboardDidShow", 300);
    if (field) {
      await expect(field).toHaveValue(draft!);
      await expect(field).toBeInViewport({ ratio: 1 });
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath(`${name}-native-keyboard.png`),
    });
    await testInfo.attach(`${name}-native-keyboard-frames`, {
      body: JSON.stringify({ show, hide, reduced }),
      contentType: "application/json",
    });
    await close.click();
    await expect(dialog).toHaveCount(0);
    expect(
      await background.evaluate(
        (element) => element.getBoundingClientRect().height
      )
    ).toBeCloseTo(backgroundHeight, 0);
    await expect(page.locator("html")).toHaveAttribute(
      "data-layout-viewport-locked",
      "true"
    );
    await emitNativeKeyboard(page, "keyboardWillHide");
    await expect(page.locator("html")).toHaveAttribute(
      "data-layout-viewport-locked",
      "true"
    );
    await emitNativeKeyboard(page, "keyboardDidHide");
    await expect(page.locator("html")).not.toHaveAttribute(
      "data-layout-viewport-locked"
    );
    await emitNativeKeyboard(page, "keyboardWillShow", 300);
    await expect
      .poll(() =>
        background.evaluate((element) => element.getBoundingClientRect().height)
      )
      .toBeLessThan(backgroundHeight - 200);
    await emitNativeKeyboard(page, "keyboardWillHide");
    await emitNativeKeyboard(page, "keyboardDidHide");
  } finally {
    await background.dispose();
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}

async function expectSheetTop(sheet: Locator, expectedY: number) {
  await expect
    .poll(
      async () =>
        (await sheet.getByTestId("mobile-dialog-header").boundingBox())?.y ??
        Infinity
    )
    .toBeCloseTo(expectedY, 0);
}

async function getDialogSurfaceBounds(dialog: Locator, selector: string) {
  return dialog.evaluate((element, selector) => {
    const surface = element.matches(selector)
      ? element
      : element.querySelector(selector);
    if (!surface) return null;
    const { x, y, width, height } = surface.getBoundingClientRect();
    return { x, y, width, height };
  }, selector);
}

async function expectCreationSheet(page: Page, sheet: Locator) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error("Viewport missing");
  await expect
    .poll(async () => {
      const bounds = await getDialogSurfaceBounds(
        sheet,
        ".mobile-wrapper-dialog"
      );
      return Boolean(
        bounds &&
        bounds.y > 0 &&
        bounds.height > 0 &&
        Math.abs(bounds.x) <= 1 &&
        Math.abs(bounds.width - viewport.width) <= 1 &&
        Math.abs(bounds.y + bounds.height - viewport.height) <= 1
      );
    })
    .toBe(true);
}

async function expectFullScreenInformationView(
  page: Page,
  view: Locator,
  lastAction?: string,
  navigationLabel = "Back"
) {
  await expect
    .poll(async () => {
      const bounds = await getDialogSurfaceBounds(
        view,
        "[data-mobile-navigation-view]"
      );
      const viewport = page.viewportSize()!;
      return (
        bounds !== null &&
        Math.abs(bounds.x) <= 1 &&
        Math.abs(bounds.y) <= 1 &&
        Math.abs(bounds.width - viewport.width) <= 1 &&
        Math.abs(bounds.height - viewport.height) <= 1
      );
    })
    .toBe(true);
  await expect(
    view.getByRole("button", { name: navigationLabel, exact: true })
  ).toBeVisible();
  await expect(
    view.getByRole("button", {
      name: navigationLabel === "Close" ? "Back" : "Close",
      exact: true,
    })
  ).toHaveCount(0);
  if (lastAction) {
    await expect(
      view.getByRole("button", { name: lastAction, exact: true })
    ).toBeInViewport({ ratio: 1 });
  }
}

async function swipeInformationBack(
  page: Page,
  view: Locator,
  distance = 180,
  onHold?: () => Promise<void>
) {
  const header = view.getByTestId("mobile-dialog-header");
  await header.click({ trial: true });
  const box = await header.boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + 80;
  const y = box!.y + box!.height / 2;
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (const fraction of [0.2, 0.5, 0.8, 1]) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + distance * fraction, y, id: 1 }],
      });
      await page.waitForTimeout(30);
    }
    await onHold?.();
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
}

async function swipeVertically(page: Page, target: Locator, distance: number) {
  await target.click({ trial: true });
  const box = await target.boundingBox();
  expect(box).not.toBeNull();
  const x = box!.x + box!.width / 2;
  const y = box!.y + Math.min(box!.height / 2, 120);
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y, id: 1 }],
    });
    for (const fraction of [0.2, 0.5, 0.8, 1]) {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + distance * fraction, id: 1 }],
      });
    }
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
}
// Touch scrolling can keep coasting after the finger lifts. Wait until the
// position holds still for three frames, and return it.
async function waitForScrollRest(scroller: Locator) {
  const settled = await scroller.evaluate(
    (element) =>
      new Promise<number | null>((resolve) => {
        const deadline = performance.now() + 5000;
        let top = element.scrollTop;
        let stillFrames = 0;
        const sample = () => {
          if (element.scrollTop === top) stillFrames += 1;
          else {
            top = element.scrollTop;
            stillFrames = 0;
          }
          if (stillFrames === 3) resolve(top);
          else if (performance.now() > deadline) resolve(null);
          else requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      })
  );
  if (settled === null) throw new Error("Scrolling did not come to rest");
  return settled;
}
async function swipeWithinScroller(
  page: Page,
  scroller: Locator,
  distance: number
) {
  const area = await scroller.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      x: bounds.x + bounds.width / 2,
      top: Math.max(bounds.top, 0),
      bottom: Math.min(bounds.bottom, innerHeight),
    };
  });
  // Start 120 px inside the scroller, where the list content is, and end
  // 24 px inside it, so every touch point stays on screen.
  const reach = area.bottom - area.top - 144;
  expect(reach).toBeGreaterThan(100);
  const strokes = Math.ceil(Math.abs(distance) / reach);
  const length = distance / strokes;
  const start = length < 0 ? area.bottom - 120 : area.top + 120;
  const nextFrame = () =>
    page.evaluate(() => new Promise(requestAnimationFrame));
  const stroke = async () => {
    expect(
      await scroller.evaluate(
        (element, { x, ys }) =>
          ys.every((y) => element.contains(document.elementFromPoint(x, y))),
        { x: area.x, ys: [start, start + length] }
      )
    ).toBe(true);
    const touch = await page.context().newCDPSession(page);
    try {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: area.x, y: start, id: 1 }],
      });
      // Move at frame cadence and slow to a stop before lifting the finger,
      // so release does not start a fling.
      for (let step = 1; step <= 8; step++) {
        const progress = 1 - (1 - step / 8) ** 3;
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: area.x, y: start + length * progress, id: 1 }],
        });
        await nextFrame();
      }
      for (let frame = 0; frame < 3; frame++) await nextFrame();
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
    } finally {
      await touch.detach();
    }
  };
  let position = await waitForScrollRest(scroller);
  for (let index = 0; index < strokes; index++) {
    const before = position;
    await stroke();
    position = await waitForScrollRest(scroller);
    // Chromium can spend a touch on stopping a fling instead of scrolling.
    // Repeat a stroke that left the position unchanged once.
    if (position === before) {
      test.info().annotations.push({
        type: "swipe-retry",
        description: `Stroke ${index + 1} of ${strokes} left scrollTop at ${before}`,
      });
      await stroke();
      position = await waitForScrollRest(scroller);
    }
    expect((before - position) * Math.sign(length)).toBeGreaterThan(0);
  }
}
async function openNewCompetition(page: Page) {
  await page
    .getByRole("link", { name: /^(?:New decision|Decision)$/, exact: true })
    .click();
}
async function openSubmissionAction(page: Page) {
  const action = page.getByRole("button", { name: /^Submit (Work|Meme)/ });
  if ((page.viewportSize()?.width ?? 1280) < 768)
    await openPhoneWaveActions(page);
  await action.click();
}
async function selectCompetitionFilter(page: Page, name: string) {
  const more = page.getByRole("button", { name: "More tabs", exact: true });
  const tab = page.getByRole("tab", { name, exact: true });
  await expect(more.or(tab)).toBeVisible();
  if (await more.isVisible()) {
    await more.click();
    await page.getByRole("menuitem", { name, exact: true }).click();
  } else {
    await tab.click();
  }
}
const waveTabStrip = (page: Page) =>
  page.getByRole("tablist").filter({
    has: page.getByRole("tab", { name: "Chat", exact: true }),
  });

const phoneWaveTabs = (page: Page) =>
  page.getByRole("main").locator("[data-wave-phone-tabs]");
const phoneWaveMore = (page: Page) =>
  page.getByRole("main").locator("[data-wave-phone-more]");
const phoneWaveSections = (page: Page) =>
  page.getByRole("dialog", { name: "Wave sections", exact: true });
const waveSectionButton = (page: Page, name: string | RegExp, app: boolean) =>
  app
    ? page
        .getByRole("navigation", { name: "Wave sections", exact: true })
        .getByRole("button", { name, exact: true })
    : waveTabStrip(page).getByRole("tab", { name, exact: true });

async function selectWaveSection(
  page: Page,
  name: string | RegExp,
  app = false
) {
  const direct = waveSectionButton(page, name, app).and(
    page
      .getByRole(app ? "button" : "tab")
      .locator(":scope:not([data-wave-phone-more])")
  );
  const more = phoneWaveMore(page);
  await expect(direct.or(more).first()).toBeVisible();
  if (await direct.isVisible()) {
    await direct.click();
  } else {
    await more.click();
    await phoneWaveSections(page)
      .getByRole("button", { name, exact: true })
      .click();
    await expect(phoneWaveSections(page)).toBeHidden();
  }
}

async function waitForWaveNavigationToSettle(page: Page, request: Request) {
  const matchesNavigation = (candidate: Request) => candidate === request;
  await Promise.race([
    page.waitForEvent("requestfinished", matchesNavigation),
    page.waitForEvent("requestfailed", matchesNavigation),
  ]);
}

const selectedWaveSection = (page: Page, name: string | RegExp, app = false) =>
  waveSectionButton(page, name, app)
    .and(
      page
        .getByRole(app ? "button" : "tab")
        .locator(
          app ? ':scope[aria-current="true"]' : ':scope[aria-selected="true"]'
        )
    )
    .or(
      page
        .getByRole("main")
        .locator('[data-wave-phone-more][aria-current="true"]')
        .filter({ hasText: name })
    );
async function expectWaveSectionOffered(
  page: Page,
  name: string | RegExp,
  { app = false, available = true }: { app?: boolean; available?: boolean } = {}
) {
  const direct = waveSectionButton(page, name, app);
  const more = phoneWaveMore(page);
  if (available) await expect(direct.or(more).first()).toBeVisible();
  if (await more.isVisible()) {
    await more.click();
    const sheet = phoneWaveSections(page);
    const option = sheet.getByRole("button", { name, exact: true });
    if (available) await expect(option).toBeVisible();
    else await expect(option).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    // The dialog role hides before its exit layer finishes retiring.
    await more.click({ trial: true });
  } else if (available) {
    await expect(direct).toBeVisible();
  } else {
    await expect(direct).toHaveCount(0);
  }
}

async function expectSubmissionActionsGrouped(page: Page) {
  const toolbar = page.getByTestId("leaderboard-header-row");
  const mine = toolbar.getByRole("button", {
    name: "My submissions",
    exact: true,
  });
  const create = toolbar.getByRole("button", { name: "Drop", exact: true });
  await expect(mine).toBeInViewport({ ratio: 1 });
  await expect(create).toBeInViewport({ ratio: 1 });
  await expect
    .poll(async () => {
      const mineBox = await mine.boundingBox();
      const createBox = await create.boundingBox();
      return mineBox && createBox
        ? Math.abs(mineBox.y - createBox.y)
        : Number.POSITIVE_INFINITY;
    })
    .toBeLessThanOrEqual(1);
}

async function expectPhoneSubmissionRow(page: Page) {
  await expectSubmissionActionsGrouped(page);
  const toolbar = page.getByTestId("leaderboard-header-row");
  const actions = toolbar.getByTestId("leaderboard-phone-actions");
  const controls = toolbar.getByTestId("leaderboard-header-controls-row");
  await expect(
    actions.getByRole("button", { name: "Drop", exact: true })
  ).toBeVisible();
  await expect(
    actions.getByRole("button", { name: "My submissions", exact: true })
  ).toBeVisible();
  await expect
    .poll(async () => {
      const actionsBox = await actions.boundingBox();
      const controlsBox = await controls.boundingBox();
      return (
        !!actionsBox &&
        !!controlsBox &&
        actionsBox.y + actionsBox.height <= controlsBox.y
      );
    })
    .toBe(true);
  await expect(
    controls.getByRole("button", { name: "Sort: Current Vote", exact: true })
  ).toBeInViewport({ ratio: 1 });
}

async function selectLegacyNewestSort(page: Page, mobile: boolean) {
  if (mobile) {
    await page
      .getByRole("button", { name: "Sort: Current Vote", exact: true })
      .click();
  }
  const newest = page.getByRole(mobile ? "menuitem" : "tab", {
    name: "Newest",
    exact: true,
  });
  if (mobile) await expect(newest).toBeInViewport({ ratio: 1 });
  await newest.click();
  const selected = mobile
    ? page.getByRole("button", { name: "Sort: Newest", exact: true })
    : newest;
  await expect(selected).toBeVisible();
  if (!mobile) await expect(selected).toHaveAttribute("aria-selected", "true");
  return selected;
}

async function deferDefaultCompetition(page: Page) {
  let releaseDefault!: () => void;
  const pendingDefault = new Promise<void>((resolve) => {
    releaseDefault = resolve;
  });
  await page.route("**/v3/waves/**/default-competition", async (route) => {
    await pendingDefault;
    await route.fallback();
  });
  return {
    releaseDefault,
    waitForDefaultResponse: () =>
      page.waitForResponse(
        (response) =>
          response.url().endsWith("/default-competition") && response.ok()
      ),
  };
}

async function expectLegacySectionContent(page: Page, tab: string) {
  if (tab === "decisions") {
    await expect(
      page.getByText("No Winners Yet", { exact: true })
    ).toBeVisible();
  } else if (tab === "votes") {
    await expect(
      page.getByRole("article", { name: "Recorded alpha entry", exact: true })
    ).toBeVisible();
  } else if (tab === "rules") {
    await expect(
      page.getByRole("heading", { name: "Participation", exact: true }).first()
    ).toBeVisible();
  } else {
    await expect(
      page.getByRole("tablist", { name: "Leaderboard view modes" })
    ).toBeVisible();
  }
}

async function expectFamiliarWaveTabs(page: Page, hasSelectedDecision = true) {
  for (const name of ["Chat", "Leaderboard", "Winners", "Votes"]) {
    await expect(
      waveTabStrip(page).getByRole("tab", { name, exact: true })
    ).toBeVisible();
  }
  await expectWaveSectionOffered(page, "Settings", {
    available: hasSelectedDecision,
  });
}
function waveHeaderMore(page: Page) {
  return page.getByRole("button", { name: "More wave actions", exact: true });
}

async function openPhoneWaveActions(page: Page) {
  await waveHeaderMore(page).click();
  const menu = page.getByRole("dialog", {
    name: "More wave actions",
    exact: true,
  });
  await expect(
    menu.getByRole("heading", { name: "More wave actions", exact: true })
  ).toBeVisible();
  return menu;
}

async function activateControl(control: Locator) {
  if (test.info().project.use.hasTouch) await control.tap();
  else await control.click();
}

async function openWaveInformation(page: Page) {
  await activateControl(page.getByRole("button", { name: /^About / }).first());
  return page
    .getByRole("complementary", { name: "Wave details" })
    .or(
      page
        .getByRole("dialog")
        .filter({ has: page.getByRole("tab", { name: "About", exact: true }) })
    );
}

const pageResult = (data: unknown[]) => ({
  data,
  next_cursor: null,
  has_more: false,
});

const collaborationFixtures = new WeakMap<
  Page,
  Map<string, () => ApiDropAndWave>
>();

async function installCollaborationDropFixture(
  page: Page,
  getFixture: () => ApiDropAndWave
) {
  const dropId = getFixture().drop.id;
  const fixtures = collaborationFixtures.get(page) ?? new Map();
  fixtures.set(dropId, getFixture);
  collaborationFixtures.set(page, fixtures);
  // Competition cards fetch one drop; the detail overlay batches its read.
  // Keep both views on the same fixture, including post-acceptance refreshes.
  await page.route(`**/v2/drops/${dropId}`, (route) =>
    route.fulfill({ json: getFixture() })
  );
  await page.route(
    (url) =>
      url.pathname.endsWith("/v2/drops") &&
      url.searchParams.get("ids") === dropId,
    (route) => {
      const { drop, wave } = getFixture();
      return route.fulfill({
        json: {
          data: [{ ...drop, wave }],
          page: 1,
          next: false,
        } satisfies ApiDropV2PageWithoutCount,
      });
    }
  );
}
const competition = (id: string, title: string) => ({
  id,
  wave_id: WAVE,
  type: "RANK",
  title,
  description: "Independent entries and voting in the same wave.",
  lifecycle: "PUBLISHED",
  computed_phase: "VOTING_OPEN",
  config_version: 1,
  your_active_entries_count: undefined as number | null | undefined,
  ...structuredClone({
    ...competitionRuleDefaults,
    participation: {
      ...competitionRuleDefaults.participation,
      max_entries_per_participant: null as number | null,
      starts_at: null as number | null,
      ends_at: null as number | null,
      terms: null as string | null,
    },
  }),
  decisions: {
    strategy: null,
    next_decision_time: null as number | null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
    max_winners: null,
    time_lock_ms: null as number | null,
  },
  winners: {
    max_winners: null,
    winning_min_threshold: null,
    winning_max_threshold: null,
    winning_threshold_min_duration_ms: 0,
  },
  outcome_config: [],
  presentation:
    id === "beta"
      ? [
          {
            data_key: "wave_display.submission.button_label",
            data_value: "Enter Beta",
          },
        ]
      : [],
  capabilities: [] as string[],
  main_stage_trait_rules: undefined as ApiMainStageTraitRule[] | undefined,
  permissions: {
    view: true,
    submit: true,
    vote: true,
    administer: true,
    edit_rules_after_activity: false,
    edit_credit_rules: false,
  },
  created_at: 1,
  updated_at: 1,
  published_at: 1,
  ended_at: null as number | null,
  cancelled_at: null,
  archived_at: null,
});

function competitionConfiguration(selected: ReturnType<typeof competition>) {
  return {
    title: selected.title,
    description: selected.description,
    participation: {
      scope: { group_id: selected.participation.group_id },
      signature_required: selected.participation.signature_required,
      no_of_applications_allowed_per_participant:
        selected.participation.max_entries_per_participant,
      required_metadata: selected.participation.required_metadata,
      required_media: selected.participation.required_media,
      submission_strategy: null,
      period: {
        min: selected.participation.starts_at,
        max: selected.participation.ends_at,
      },
      terms: selected.participation.terms,
    },
    voting: {
      scope: { group_id: selected.voting.group_id },
      credit_type: selected.voting.credit_type,
      credit_scope: selected.voting.credit_scope,
      credit_category: selected.voting.credit_category,
      creditor_id: selected.voting.credit_creditor,
      credit_nfts: selected.voting.credit_nfts,
      signature_required: selected.voting.signature_required,
      period: { min: selected.voting.starts_at, max: selected.voting.ends_at },
      forbid_negative_votes: selected.voting.forbid_negative_votes,
    },
    rules: {
      type: selected.type,
      winning_threshold: selected.winners.winning_min_threshold,
      winning_threshold_min_duration_ms:
        selected.winners.winning_threshold_min_duration_ms,
      max_winners: selected.winners.max_winners,
      max_votes_per_identity_to_drop:
        selected.voting.max_votes_per_identity_to_entry,
      time_lock_ms: selected.decisions.time_lock_ms,
      decisions_strategy: selected.decisions.strategy,
    },
    outcomes: selected.outcome_config,
    presentation: selected.presentation,
  };
}

interface SandboxArtwork {
  readonly id: string;
  readonly [key: string]: unknown;
}

async function installArtworkCompetitionResources(
  page: Page,
  waveId: string,
  fixtureWave: unknown,
  getDrops: () => SandboxArtwork[],
  onRead?: (url: URL) => void,
  getRank?: (drop: SandboxArtwork) => number
) {
  const entry = (dropId: string) => ({
    id: dropId === entryDropId("alpha") ? "entry-alpha" : `entry-${dropId}`,
    wave_id: waveId,
    competition_id: "alpha",
    drop_id: dropId,
    submitter: { id: PROFILE, handle: "playwright", pfp: null },
    status: "ACTIVE",
    config_version: 1,
    submitted_at: 1,
    rank: null,
    won_at: null,
    decision_id: null,
  });
  const summary = (drop: SandboxArtwork) => {
    const voting = (
      drop["submission_context"] as
        | {
            voting?: {
              total_votes_given?: number;
              current_calculated_vote?: number;
              predicted_final_vote?: number;
              voters_count?: number;
              context_profile_context?: { current?: number };
            };
          }
        | undefined
    )?.voting;
    return {
      rating: voting?.current_calculated_vote ?? 0,
      realtime_rating: voting?.total_votes_given ?? 0,
      rating_prediction: voting?.predicted_final_vote ?? 0,
      user_vote: voting?.context_profile_context?.current ?? 0,
      rank:
        getRank?.(drop) ??
        getDrops().findIndex((item) => item.id === drop.id) + 1,
      raters_count: voting?.voters_count ?? 0,
      top_raters: [],
      over_threshold_since_ms: null,
    };
  };
  const card = (drop: SandboxArtwork) => ({
    entry: entry(drop.id),
    vote_summary: summary(drop),
    awards: [],
    drop: { ...drop, wave: fixtureWave },
    metadata: drop["priority_metadata"] ?? [],
  });
  await page.route(
    `**/api/v3/waves/${waveId}/competitions/alpha/leaderboard*`,
    (route) => {
      const url = new URL(route.request().url());
      onRead?.(url);
      const start = Number(url.searchParams.get("cursor") ?? 0);
      const drops = getDrops().filter(
        (drop) =>
          url.searchParams.get("is_additional_action_promised") !== "true" ||
          (
            drop["submission_context"] as
              | { is_additional_action_promised?: boolean }
              | undefined
          )?.is_additional_action_promised === true
      );
      const end = start + Number(url.searchParams.get("limit") ?? 50);
      return route.fulfill({
        json: {
          data: drops.slice(start, end).map((drop, index) => ({
            competition_id: "alpha",
            entry_id: entry(drop.id).id,
            drop_id: drop.id,
            rating: summary(drop).rating,
            real_time_rating: summary(drop).realtime_rating,
            rank: start + index + 1,
            submitted_at: 1,
          })),
          ...(url.searchParams.get("include") === "cards"
            ? { cards: drops.slice(start, end).map(card) }
            : {}),
          has_more: end < drops.length,
          next_cursor: end < drops.length ? String(end) : null,
        },
      });
    }
  );
  await page.route(
    `**/api/v3/waves/${waveId}/competitions/alpha/entry-contexts*`,
    (route) => {
      const ids =
        new URL(route.request().url()).searchParams
          .get("entry_ids")
          ?.split(",") ?? [];
      return route.fulfill({
        json: {
          competition: {
            ...competition("alpha", "Parallel Alpha"),
            wave_id: waveId,
            capabilities: ["MAIN_STAGE"],
          },
          data: getDrops()
            .filter((drop) => ids.includes(entry(drop.id).id))
            .map((drop) => ({
              entry: entry(drop.id),
              vote_summary: summary(drop),
              awards: [],
              ...(new URL(route.request().url()).searchParams.get("include") ===
              "cards"
                ? {
                    drop: { ...drop, wave: fixtureWave },
                    metadata: drop["priority_metadata"] ?? [],
                  }
                : {}),
            })),
        },
      });
    }
  );
  await page.route("**/api/v2/drops?**", (route) => {
    const ids =
      new URL(route.request().url()).searchParams.get("ids")?.split(",") ?? [];
    const drops = getDrops().filter((drop) => ids.includes(drop.id));
    if (!drops.length) return route.fallback();
    return route.fulfill({
      json: {
        data: drops.map((drop) => ({ ...drop, wave: fixtureWave })),
        page: 1,
        next: false,
      },
    });
  });
  await page.route(
    `**/api/v3/waves/${waveId}/drops/*/competition-context`,
    async (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-2);
      const drop = getDrops().find((item) => item.id === id);
      if (!drop) return route.fallback();
      return route.fulfill({
        json: {
          competition: {
            ...competition("alpha", "Parallel Alpha"),
            wave_id: waveId,
            capabilities: ["MAIN_STAGE"],
          },
          entry: entry(drop.id),
          vote_summary: summary(drop),
        },
      });
    }
  );
  await page.route("**/api/v2/drops/*", (route) => {
    const id = new URL(route.request().url()).pathname.split("/").at(-1);
    const drop = getDrops().find((item) => item.id === id);
    if (!drop) return route.fallback();
    return route.fulfill({ json: { wave: fixtureWave, drop } });
  });
  return { entry, card };
}

async function installCompetitionApi(
  page: Page,
  selfNomination = false,
  administer = true,
  waveId = WAVE
) {
  // Fixture the external analytics loader; keep the sandbox mutation guard strict.
  await page.route("https://www.googletagmanager.com/gtag/js?**", (route) =>
    route.fulfill({ contentType: "application/javascript", body: "" })
  );
  const fixtureResponse = await page.request.get(
    `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${waveId}/drops`
  );
  expect(fixtureResponse.ok()).toBe(true);
  const entryFixture = await fixtureResponse.json();
  await page.route("**/api/open-graph**", (route) =>
    route.fulfill({ json: {} })
  );
  const competitions = [
    competition("alpha", "Parallel Alpha"),
    competition("beta", "Parallel Beta"),
  ];
  competitions.forEach((item) => {
    item.permissions.administer = administer;
    item.wave_id = waveId;
    if (waveId === MEMES_WAVE && item.id === "alpha")
      item.capabilities = ["MAIN_STAGE"];
  });
  if (selfNomination) {
    Object.assign(competitions[0]!.participation, {
      submission_type: "IDENTITY",
      identity_submission_strategy: "ONLY_MYSELF",
      terms: "Keep submissions original and follow this competition’s rules.",
    });
  }
  let defaultId: string | null = "alpha";
  let legacyPrimaryId: string | null = null;
  let refreshAfter: number | null = null;
  let selectionReads = 0;
  const configurations = new Map<string, Record<string, unknown>>();
  const anonymousEntries = new Set<string>();
  const votes: Record<string, number> = { alpha: 0, beta: 0 };
  let topRaters: ApiDropRater[] = [];
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  await page.route("**/v3/waves", async (route) => {
    const request = route.request().postDataJSON() as Record<string, unknown>;
    requests.push({
      path: new URL(route.request().url()).pathname,
      body: request,
    });
    return route.fulfill({
      json: {
        id: waveId,
        name: request["name"],
        legacy_primary_competition_id: legacyPrimaryId,
        permissions: { view: true, administer, create_competition: administer },
      },
    });
  });
  const entry = (id: string) => ({
    id: `entry-${id}`,
    wave_id: waveId,
    competition_id: id,
    drop_id: entryDropId(id),
    submitter: anonymousEntries.has(id)
      ? {
          id: `anonymous-${id}`,
          handle: "Anonymous",
          pfp: null,
          is_anonymous: true,
        }
      : { id: PROFILE, handle: "playwright", pfp: null },
    status: "ACTIVE",
    config_version: 1,
    submitted_at: 1,
    rank: null,
    won_at: null,
    decision_id: null,
  });
  const card = (id: string) => ({
    entry: entry(id),
    awards: [],
    drop: recordedDrop(id),
    metadata: [],
    vote_summary: {
      rating: votes[id] ?? 0,
      realtime_rating: votes[id] ?? 0,
      rating_prediction: votes[id] ?? 0,
      user_vote: votes[id] ?? 0,
      rank: 1,
      raters_count: Math.max(topRaters.length, votes[id] ? 1 : 0),
      top_raters: topRaters,
      over_threshold_since_ms: null,
    },
  });
  await page.route("**/v3/waves/**", async (route) => {
    const url = new URL(route.request().url());
    const suffix = url.pathname.split(`/v3/waves/${waveId}`)[1];
    if (suffix === undefined) return route.fallback();
    const method = route.request().method();
    if (suffix === "/default-competition") {
      selectionReads += 1;
      const now = Date.now();
      return route.fulfill({
        json: {
          competition_id: defaultId,
          evaluated_at: now,
          next_refresh_at: refreshAfter === null ? null : now + refreshAfter,
        },
      });
    }
    if (
      suffix.startsWith("/drops/") &&
      suffix.endsWith("/competition-context")
    ) {
      const dropId = suffix.split("/")[2];
      const owner = competitions.find(
        (item) => entryDropId(item.id) === dropId
      );
      return route.fulfill({
        json: {
          competition: owner ?? null,
          entry: owner ? entry(owner.id) : null,
          vote_summary: owner
            ? {
                rating: votes[owner.id] ?? 0,
                realtime_rating: votes[owner.id] ?? 0,
                rating_prediction: votes[owner.id] ?? 0,
                user_vote: votes[owner.id] ?? 0,
                rank: 1,
                raters_count: Math.max(
                  topRaters.length,
                  votes[owner.id] ? 1 : 0
                ),
                top_raters: topRaters,
                over_threshold_since_ms: null,
              }
            : null,
        },
      });
    }
    const parts = suffix.split("/").filter(Boolean);
    const id = parts[1] ?? "";
    const selected = competitions.find((item) => item.id === id);
    const resource = parts.slice(2).join("/");
    const budget = () => ({
      competition_id: id,
      profile_id: PROFILE,
      entry_id:
        url.searchParams.get("entry_id") ??
        (resource.startsWith("entries/") ? resource.split("/")[1] : null),
      credit_type: selected?.voting.credit_type ?? "TDH",
      credit_scope: "WAVE",
      available: 100,
      spent: Math.abs(votes[id] ?? 0),
      remaining: 100 - Math.abs(votes[id] ?? 0),
      current_vote: votes[id] ?? 0,
      min_vote: -100,
      max_vote: 100,
    });
    let body: unknown;
    if (method === "PUT" && resource.endsWith("/votes/me")) {
      const request = route.request().postDataJSON() as Record<string, unknown>;
      requests.push({ path: url.pathname, body: request });
      votes[id] = Number(request["value"]);
      body = budget();
    } else if (method === "POST" && suffix === "/competitions") {
      const request = route.request().postDataJSON() as {
        config: Record<string, unknown>;
      };
      requests.push({ path: url.pathname, body: request });
      const draft = {
        ...competition("draft", String(request.config["title"])),
        lifecycle: "DRAFT",
        computed_phase: "DRAFT",
      };
      competitions.push(draft);
      configurations.set(draft.id, request.config);
      body = draft;
    } else if (method === "PATCH" && selected) {
      const request = route.request().postDataJSON() as {
        config: Record<string, unknown>;
      };
      requests.push({ path: url.pathname, body: request });
      configurations.set(id, request.config);
      Object.assign(selected, {
        title: request.config["title"],
        description: request.config["description"],
        presentation: request.config["presentation"],
        config_version: selected.config_version + 1,
      });
      body = selected;
    } else if (
      method === "POST" &&
      resource === "actions/archive" &&
      selected
    ) {
      const request = route.request().postDataJSON() as Record<string, unknown>;
      requests.push({ path: url.pathname, body: request });
      Object.assign(selected, {
        lifecycle: "ARCHIVED",
        computed_phase: "ARCHIVED",
        config_version: selected.config_version + 1,
        permissions: {
          ...selected.permissions,
          submit: false,
          vote: false,
        },
      });
      body = selected;
    } else if (method === "POST" && resource === "entries") {
      const request = route.request().postDataJSON() as Record<string, unknown>;
      requests.push({ path: url.pathname, body: request });
      body = entry(id);
    } else if (method !== "GET")
      return route.fulfill({
        status: 409,
        json: { message: "This sandbox only permits scoped vote mutations." },
      });
    else if (suffix === "")
      body = {
        id: waveId,
        name: "Sandbox Composer Wave",
        legacy_primary_competition_id: legacyPrimaryId,
        permissions: { view: true, administer, create_competition: administer },
      };
    else if (suffix === "/competitions") {
      const phases = url.searchParams.getAll("phase");
      body = pageResult(
        competitions.filter(
          (item) => phases.length === 0 || phases.includes(item.computed_phase)
        )
      );
    } else if (!selected)
      return route.fulfill({ status: 404, json: { message: "Not found" } });
    else if (!resource) body = selected;
    else if (resource === "entry-contexts")
      body = {
        competition: selected,
        data: (url.searchParams.get("entry_ids")?.split(",") ?? [])
          .filter((entryId) => entryId === entry(id).id)
          .map(() => ({
            entry: entry(id),
            awards: [],
            ...(url.searchParams.get("include") === "cards"
              ? { drop: recordedDrop(id), metadata: [] }
              : {}),
            vote_summary: {
              rating: votes[id] ?? 0,
              realtime_rating: votes[id] ?? 0,
              rating_prediction: votes[id] ?? 0,
              user_vote: votes[id] ?? 0,
              rank: 1,
              raters_count: Math.max(topRaters.length, votes[id] ? 1 : 0),
              top_raters: topRaters,
              over_threshold_since_ms: null,
            },
          })),
      };
    else if (resource === "activity") body = [];
    else if (resource === "configuration")
      body = configurations.get(id) ?? competitionConfiguration(selected);
    else if (resource === "entries" || resource === "winners")
      body = pageResult(resource === "entries" ? [entry(id)] : []);
    else if (resource === "leaderboard")
      body = pageResult([
        {
          competition_id: id,
          entry_id: `entry-${id}`,
          drop_id: entryDropId(id),
          rating: votes[id],
          real_time_rating: votes[id],
          rank: 1,
          submitted_at: 1,
        },
      ]);
    else if (resource === "credits/me") body = budget();
    else if (resource === "votes/me")
      body = pageResult([
        {
          entry_id: `entry-${id}`,
          drop_id: entryDropId(id),
          value: votes[id],
          credit_spent: Math.abs(votes[id] ?? 0),
          entry_status: "ACTIVE",
        },
      ]);
    else if (resource.endsWith("/content"))
      body = {
        wave_id: waveId,
        title: `Recorded ${id} entry`,
        parts: [{ content: `Immutable ${id} entry content`, media: [] }],
        mentioned_users: [],
        mentioned_waves: [],
        metadata: [],
        referenced_nfts: [],
        signature: null,
      };
    else if (resource === `entries/entry-${id}`) body = entry(id);
    else body = pageResult([]);
    if (
      (resource === "leaderboard" || resource === "votes/me") &&
      url.searchParams.get("include") === "cards"
    )
      body = { ...(body as Record<string, unknown>), cards: [card(id)] };
    return route.fulfill({ json: body });
  });
  const recordedDrop = (id: string) => ({
    ...entryFixture.drops[0],
    id: entryDropId(id),
    drop_type: "CHAT",
    title: `Recorded ${id} entry`,
    content: `Immutable ${id} entry content`,
    ...collaborationFixtures.get(page)?.get(entryDropId(id))?.().drop,
    ...(anonymousEntries.has(id)
      ? {
          author: {
            id: `anonymous-${id}`,
            handle: "Anonymous",
            is_anonymous: true,
            primary_address: "",
            level: 0,
            classification: "PSEUDONYM",
            badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
          },
        }
      : {}),
  });
  // The detail overlay reads the batch endpoint; keep it consistent with the
  // single-drop fixture rather than accidentally asserting the covered card.
  await page.route("**/v2/drops?**", async (route) => {
    const ids =
      new URL(route.request().url()).searchParams.get("ids")?.split(",") ?? [];
    const owners = competitions.filter((item) =>
      ids.includes(entryDropId(item.id))
    );
    if (owners.length === 0) return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    return route.fulfill({
      response,
      json: {
        ...body,
        data: [
          ...body.data,
          ...owners.map((owner) => ({
            ...recordedDrop(owner.id),
            wave: entryFixture.wave,
          })),
        ],
      },
    });
  });
  await page.route("**/v2/drops/*", async (route) => {
    const dropId = new URL(route.request().url()).pathname.split("/").at(-1);
    const owner = competitions.find((item) => entryDropId(item.id) === dropId);
    if (!owner) return route.fallback();
    return route.fulfill({
      json: {
        wave: entryFixture.wave,
        drop: recordedDrop(owner.id),
      },
    });
  });
  return {
    requests,
    setCreditType: (id: string, creditType: string) => {
      const selected = competitions.find((item) => item.id === id);
      expect(selected).toBeDefined();
      selected!.voting.credit_type = creditType;
    },
    setVote: (id: string, value: number) => {
      votes[id] = value;
    },
    setTopRaters: (handles: string[]) => {
      topRaters = handles.map((handle) => ({
        profile: { ...entryFixture.drops[0].author, id: handle, handle },
        rating: 10,
      }));
    },
    setAnonymousEntry: (id: string, hidden: boolean) => {
      if (hidden) anonymousEntries.add(id);
      else anonymousEntries.delete(id);
    },
    setPhase: (id: string, phase: string) => {
      const selected = competitions.find((item) => item.id === id);
      expect(selected).toBeDefined();
      selected!.computed_phase = phase;
    },
    setDefault: (id: string | null) => {
      defaultId = id;
    },
    clearCompetitions: () => {
      competitions.splice(0);
      defaultId = null;
    },
    onlyCompetition: (id: string) => {
      const selected = competitions.find((item) => item.id === id);
      expect(selected).toBeDefined();
      competitions.splice(0, competitions.length, selected!);
      defaultId = id;
    },
    setCompetition: (
      id: string,
      changes: Partial<ReturnType<typeof competition>>
    ) => {
      const selected = competitions.find((item) => item.id === id);
      expect(selected).toBeDefined();
      Object.assign(selected!, changes);
    },
    legacyPrimary: async (id: string, ended = false) => {
      legacyPrimaryId = id;
      const selected = competitions.find((item) => item.id === id)!;
      Object.assign(selected.decisions, {
        strategy: {
          first_decision_time: 1,
          subsequent_decisions: ended ? [] : [86_400_000],
          is_rolling: !ended,
        },
      });
      if (ended)
        Object.assign(selected, {
          lifecycle: "ENDED",
          computed_phase: "COMPLETED",
          permissions: { ...selected.permissions, vote: false, submit: false },
        });
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${waveId}`
      );
      expect(response.ok()).toBe(true);
      const wave = await response.json();
      const legacyCompetition = competitions.find((item) => item.id === id);
      if (legacyCompetition) {
        legacyCompetition.participation.group_id =
          wave.participation.scope.group?.id ?? null;
        legacyCompetition.participation.signature_required =
          wave.participation.signature_required;
      }
      const group = wave.participation.scope.group;
      if (group) {
        const groupResponse = await page.request.get(
          `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/groups/${composerSandboxConstants.previewGroupId}`
        );
        expect(groupResponse.ok()).toBe(true);
        const groupFixture = await groupResponse.json();
        await page.route(
          `**/api/groups/${encodeURIComponent(group.id)}`,
          (route) =>
            route.fulfill({
              json: {
                id: group.id,
                name: group.name,
                visible: true,
                is_private: group.is_hidden,
                is_direct_message: group.is_direct_message ?? false,
                group: groupFixture.group,
                created_at: 1,
                created_by: wave.author,
              },
            })
        );
      }
      wave.id = waveId;
      wave.description_drop.wave.id = waveId;
      wave.wave.type = "RANK";
      wave.wave.authenticated_user_eligible_for_admin = administer;
      if (!administer) {
        wave.author.id = "00000000-0000-4000-8000-000000000999";
        wave.author.handle = "sandbox-wave-author";
      }
      wave.wave.no_of_decisions_done = 1;
      wave.wave.decisions_strategy = {
        first_decision_time: 1,
        subsequent_decisions: ended ? [] : [86_400_000],
        is_rolling: !ended,
      };
      await page.route(`**/api/waves/${waveId}`, (route) =>
        route.fulfill({ json: wave })
      );
      return wave;
    },
    refreshAtBoundary: () => {
      refreshAfter = 1000;
    },
    selectionReads: () => selectionReads,
  };
}

/** Phone help is a modal sheet; wider layouts retain their existing popover. */
async function openSubmissionExplanation(page: Page, desktopLabel: string) {
  const phone = page.viewportSize()!.width < 768;
  const scope = phone ? await openPhoneWaveActions(page) : page;
  const action = scope.getByRole("button", {
    name: phone ? "How to Submit" : desktopLabel,
    exact: true,
  });
  await action.press("Enter");
  const details = page.getByRole("dialog", {
    name: phone ? "How to Submit" : desktopLabel,
    exact: true,
  });
  if (phone) {
    await expect(
      details.getByRole("heading", { name: "How to Submit", exact: true })
    ).toBeVisible();
    await expect(
      details.getByRole("button", { name: "Close", exact: true })
    ).toBeVisible();
    await expect(details).toHaveAttribute("aria-modal", "true");
  } else await expect(details).toBeFocused();
  return { action, details, phone };
}

async function tabToSubmissionRules(page: Page, dialog: Locator) {
  const rules = dialog.getByRole("link", { name: "View submission rules" });
  await expect
    .poll(() =>
      dialog.evaluate((element) => element.contains(document.activeElement))
    )
    .toBe(true);
  for (let presses = 0; presses < 6; presses += 1) {
    await page.keyboard.press("Tab");
    if (await rules.evaluate((element) => element === document.activeElement))
      break;
  }
  await expect(rules).toBeFocused();
  return rules;
}

/** Open contextual rules with the keyboard while leaving a chat draft pending. */
async function openLockedSubmissionRules(page: Page, draft: string) {
  await page
    .getByRole("textbox", { name: "Write a message" })
    .last()
    .fill(draft);
  const { details, phone } = await openSubmissionExplanation(
    page,
    "Submit drop"
  );
  await expect(
    details.getByRole("link", {
      name: "25 users",
      exact: true,
    })
  ).toBeVisible();
  const rules = phone
    ? await tabToSubmissionRules(page, details)
    : details.getByRole("link", { name: "View submission rules" });
  if (!phone) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(rules).toBeFocused();
  }
  await rules.press("Enter");
}

async function expectSubmissionLockAppearance(
  page: Page,
  frameSize: 32 | 36,
  hasTouch: boolean,
  gap = 8
) {
  const lock = page.getByRole("button", { name: "Submit drop", exact: true });
  await expect(lock).toHaveCSS("width", `${frameSize}px`);
  await expect(lock).toHaveCSS("height", `${frameSize}px`);
  await expect(lock).toHaveCSS("border-radius", "8px");
  await expect(lock).toHaveCSS("border-top-width", "1px");
  await expect(lock).toHaveCSS("border-top-color", "rgb(55, 55, 62)");
  await expect(lock).toHaveCSS("background-color", "rgb(19, 19, 22)");
  const icon = page
    .getByRole("button", { name: "Submit drop", exact: true })
    .locator("svg");
  await expect(icon).toHaveCSS("width", "16px");
  await expect(icon).toHaveCSS("height", "16px");
  await expect(icon).toHaveAttribute("stroke-width", "1.5");
  await expect
    .poll(() =>
      lock.evaluate((button, expectedGap) => {
        const box = button.getBoundingClientRect();
        let row = button.parentElement;
        while (row) {
          const peers = Array.from(row.querySelectorAll("button")).filter(
            (peer) => peer.getBoundingClientRect().width > 0
          );
          if (peers.length > 1) {
            const index = peers.findIndex((peer) => peer === button);
            const previous = peers[index - 1]?.getBoundingClientRect();
            const next = peers[index + 1]?.getBoundingClientRect();
            return (
              !!previous &&
              !!next &&
              Math.abs(box.left - previous.right - expectedGap) < 1 &&
              Math.abs(next.left - box.right - expectedGap) < 1 &&
              [previous, next].every(
                (peer) =>
                  Math.abs(peer.y + peer.height / 2 - box.y - box.height / 2) <
                  1
              )
            );
          }
          row = row.parentElement;
        }
        return false;
      }, gap)
    )
    .toBe(true);
  if (hasTouch) {
    expect(
      await lock.evaluate((button, expectedGap) => {
        const box = button.getBoundingClientRect();
        const x = box.x + box.width / 2;
        const y = box.y + box.height / 2;
        // The approved 320px row keeps a 44px vertical target and the full
        // visible button width; wider rows retain the 44px square target.
        const horizontalOffset = expectedGap === 2 ? box.width / 2 - 1 : 21;
        return [
          [x - horizontalOffset, y],
          [x + horizontalOffset, y],
          [x, y - 21],
          [x, y + 21],
        ].every(([left, top]) =>
          button.contains(document.elementFromPoint(left!, top!))
        );
      }, gap)
    ).toBe(true);
  }
}

async function expectAccessInputSurface(input: Locator) {
  await expect(input).toHaveCSS("background-color", "rgb(28, 28, 33)");
  await expect(input).toHaveCSS(
    "box-shadow",
    /rgb\(55, 55, 62\) 0px 0px 0px 1px inset/
  );
}

async function openAppearanceDraft(
  page: Page,
  viewport: { width: number; height: number }
) {
  const sandbox = await installCompetitionApi(page);
  await page.setViewportSize(viewport);
  await page.goto(`${ROOT}/new`);
  const name = page.getByLabel("Decision name", { exact: true });
  await name.fill("Appearance layout draft");
  await expect.poll(() => sandbox.requests.length).toBe(1);
  const footer = page
    .getByRole("button", { name: "Close editor", exact: true })
    .locator("..");
  return { name, footer };
}

test.describe("Native competition sandbox @auth @medium @local-only", () => {
  // A shard's first test here opens the wave's Decisions or Chat on a fresh
  // dev server, and the curation actions test opens a profile's Curations;
  // compile them before the tests.
  test.use({ devRoutes: [ROOT, `/waves/${WAVE}`, "/playwright/curations"] });

  const permissionLayouts = [
    { canSubmit: true, hasMine: true, version: "both" },
    { canSubmit: true, hasMine: false, version: "create only" },
    { canSubmit: false, hasMine: true, version: "my submissions only" },
    { canSubmit: false, hasMine: false, version: "neither" },
  ] as const;

  async function hidePersonalEntries(page: Page) {
    await page.route(
      `**/v3/waves/${WAVE}/competitions/alpha/entries?**`,
      (route) =>
        new URL(route.request().url()).searchParams.has("submitter")
          ? route.fulfill({ json: pageResult([]) })
          : route.fallback()
    );
  }

  async function openQuorumProposal(page: Page, native = false) {
    const sandbox = await installCompetitionApi(page);
    const defaults = competition("alpha", "Proposal layout");
    const terms = "Keep test proposals original.";
    sandbox.onlyCompetition("alpha");
    sandbox.setCompetition("alpha", {
      type: "APPROVE",
      capabilities: ["QUORUM"],
      participation: { ...defaults.participation, terms },
      presentation: [
        {
          data_key: "wave_display.submission.button_label",
          data_value: "Create Proposal",
        },
      ],
    });
    await page.goto(`${ROOT}/alpha?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
    });
    // The fallback app shell renders the same content before the live header mounts.
    const surface = native ? page.getByTestId("wave-navigation-content") : page;
    const create = surface.getByRole("button", {
      name: "Create Proposal",
      exact: true,
    });
    await expect(create).toBeVisible({ timeout: 30000 });
    await dismissNextDevTools(page);
    const approvalStatus = surface.getByRole("group", {
      name: "Approval status",
      exact: true,
      includeHidden: true,
    });
    await create.click({ trial: true });
    const approvalPosition = await approvalStatus.boundingBox();
    if (native) {
      await create.tap();
    } else {
      await create.click();
    }
    return {
      approvalPosition,
      approvalStatus,
      create,
      dialog: page.getByRole("dialog", {
        name: "Create Proposal",
        exact: true,
      }),
      sandbox,
      terms,
    };
  }

  async function checkProposalKeyboard(
    page: Page,
    dialog: Locator,
    native: boolean
  ) {
    const summary = dialog.getByRole("textbox", {
      name: "Summary",
      exact: true,
    });
    const next = dialog.getByRole("button", { name: "Next", exact: true });
    await expect(summary).toHaveCSS("font-size", "16px");
    await expect(summary).toHaveCSS("resize", "none");
    await summary.focus();
    const keyboardHeight = 270;
    await page.evaluate((height) => {
      const viewport = globalThis.visualViewport!;
      Object.defineProperty(viewport, "height", {
        configurable: true,
        value: innerHeight - height,
      });
      viewport.dispatchEvent(new Event("resize"));
    }, keyboardHeight);
    if (native) {
      await emitNativeKeyboard(page, "keyboardWillShow", keyboardHeight);
      await emitNativeKeyboard(page, "keyboardDidShow", keyboardHeight);
    }
    await expect(summary).toBeFocused();
    await expect
      .poll(async () => {
        const [field, footer, viewportBottom] = await Promise.all([
          summary.boundingBox(),
          next.boundingBox(),
          page.evaluate(
            () => visualViewport!.offsetTop + visualViewport!.height
          ),
        ]);
        return (
          !!field &&
          !!footer &&
          field.y >= 0 &&
          field.y + field.height <= footer.y &&
          footer.y + footer.height <= viewportBottom + 1
        );
      })
      .toBe(true);
    expect(await page.evaluate(() => visualViewport!.scale)).toBeCloseTo(1);
    if (native) {
      await emitNativeKeyboard(page, "keyboardWillHide");
      await emitNativeKeyboard(page, "keyboardDidHide");
    }
    await page.evaluate(() => {
      const viewport = globalThis.visualViewport!;
      Reflect.deleteProperty(viewport, "height");
      viewport.dispatchEvent(new Event("resize"));
    });
  }

  test("keeps the QUORUM proposal wizard usable without posting", async ({
    page,
    context,
    isMobile,
  }, testInfo) => {
    const surface = testInfo.project.name;
    const native = surface.startsWith("capacitor-");
    await hideNextDevOverlay(context);
    const { approvalPosition, approvalStatus, dialog, create, sandbox, terms } =
      await openQuorumProposal(page, native);
    const close = dialog.getByRole("button", {
      name: "Close modal",
      exact: true,
    });
    const next = dialog.getByRole("button", { name: "Next", exact: true });
    const back = dialog.getByRole("button", { name: "Back", exact: true });
    const progress = dialog.getByRole("progressbar");
    const title = dialog.getByRole("textbox", { name: "Title", exact: true });
    const summary = dialog.getByRole("textbox", {
      name: "Summary",
      exact: true,
    });
    const discard = page.getByRole("dialog", {
      name: "Discard your changes?",
      exact: true,
    });
    const keepEditing = discard.getByRole("button", {
      name: "Keep editing",
      exact: true,
    });
    const intro = dialog.getByText(/^QUORUM validates proposals/);

    await expect(close).toHaveCSS("border-top-width", "0px");
    const approvalShift = async () => {
      const current = await approvalStatus.boundingBox();
      return current && approvalPosition
        ? Math.abs(current.y - approvalPosition.y)
        : Infinity;
    };
    await expect.poll(approvalShift).toBeLessThanOrEqual(1);
    await expect(
      page.getByText("Create a New Drop", { exact: true })
    ).toHaveCount(0);
    await expect(back).toHaveCount(0);
    await expect(progress).toHaveAttribute("aria-valuetext", "Step 1 of 5");
    await expect(intro).toBeVisible();
    await expect(next).toBeInViewport({ ratio: 1 });
    if (!isMobile) {
      const bounds = await dialog
        .getByTestId("mobile-dialog-header")
        .boundingBox();
      expect(bounds?.width).toBeCloseTo(672, 0);
      await summary.click({ trial: true });
      const field = (await summary.boundingBox())!;
      await page.mouse.move(field.x + 12, field.y + 12);
      await page.mouse.down();
      await page.mouse.move(10, 10, { steps: 4 });
      await page.mouse.up();
      await expect(close).toBeVisible();
      await expect(keepEditing).toBeHidden();
    }
    await expect
      .poll(() =>
        close.evaluate((button) => {
          for (
            let element = button.parentElement;
            element;
            element = element.parentElement
          ) {
            if (getComputedStyle(element).opacity !== "1") return false;
          }
          return true;
        })
      )
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("quorum-proposal-first-step.png"),
    });
    await close.click();
    await expect(dialog).toBeHidden();
    await expect(discard).toBeHidden();
    await expect.poll(approvalShift).toBeLessThanOrEqual(1);
    await create.click();

    if (isMobile) await checkProposalKeyboard(page, dialog, native);
    await title.fill("Proposal layout QA");
    await summary.fill("Keep the proposal in the current draft.");

    const keepDraft = async () => {
      await expect(
        discard.getByText("Unsaved changes will be lost.", { exact: true })
      ).toBeVisible();
      await keepEditing.click();
      await expect(discard).toBeHidden();
      await expect(summary).toHaveValue(
        "Keep the proposal in the current draft."
      );
      await expect(next).toBeInViewport();
    };

    await close.click();
    await keepDraft();
    await page.keyboard.press("Escape");
    await keepDraft();
    if (isMobile)
      await page.touchscreen.tap(page.viewportSize()!.width / 2, 24);
    else await page.mouse.click(10, 10);
    await keepDraft();

    if (isMobile) {
      await dialog.getByTestId("mobile-dialog-header").evaluate((header) => {
        for (const [type, y] of [
          ["touchstart", 12],
          ["touchmove", 104],
          ["touchend", 104],
        ] as const) {
          const event = new Event(type, { bubbles: true, cancelable: true });
          Object.defineProperty(event, "touches", {
            value: type === "touchend" ? [] : [{ clientX: 20, clientY: y }],
          });
          Object.defineProperty(event, "changedTouches", {
            value: [{ clientX: 20, clientY: y }],
          });
          header.dispatchEvent(event);
        }
      });
      await keepDraft();
    }
    if (surface === "capacitor-android-sim") {
      const delivered = await page.evaluate(
        () =>
          !globalThis.dispatchEvent(
            new CustomEvent("playwright:backButton", {
              detail: { canGoBack: true },
              cancelable: true,
            })
          )
      );
      expect(delivered).toBe(true);
      await keepDraft();
    }

    for (const [index, title, field] of [
      [2, "Problem & Solution", "Problem Statement"],
      [3, "Working Spec", "Core features"],
      [4, "Path & Priority", "Implementation Path"],
      [5, "Success & Risks", "Observable outcome"],
    ] as const) {
      await next.click();
      await expect(
        dialog.getByRole("heading", { name: title, exact: true })
      ).toBeVisible();
      await expect(progress).toHaveAttribute(
        "aria-valuetext",
        `Step ${index} of 5`
      );
      await expect(
        dialog.getByRole("textbox", { name: field, exact: true })
      ).toBeVisible();
      await expect(intro).toHaveCount(0);
    }
    await expect(back).toBeInViewport();
    await expect(
      dialog.getByRole("heading", { name: "Preview", exact: true })
    ).toBeAttached();
    await expect(
      dialog.getByRole("heading", { name: "Proposal layout QA", exact: true })
    ).toBeAttached();
    const details = dialog.getByRole("button", { name: /^Show details/ });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await details.scrollIntoViewIfNeeded();
    await expect(progress).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: testInfo.outputPath("quorum-proposal-preview.png"),
    });
    await details.click();
    const hideDetails = dialog.getByRole("button", {
      name: "Hide details",
      exact: true,
    });
    await expect(hideDetails).toHaveAttribute("aria-expanded", "true");
    await hideDetails.focus();
    await page.keyboard.press("Escape");
    await expect(keepEditing).toBeVisible();
    await keepEditing.click();
    await expect(keepEditing).toBeHidden();
    await expect(progress).toHaveAttribute("aria-valuetext", "Step 5 of 5");
    const submit = dialog.getByRole("button", {
      name: "Submit Proposal",
      exact: true,
    });
    const accept = dialog.getByRole("checkbox", {
      name: "I agree to this decision’s terms.",
      exact: true,
    });
    await expect(dialog.getByText(terms, { exact: true })).toBeAttached();
    await expect(submit).toBeDisabled();
    await accept.check();
    await expect(submit).toBeEnabled();
    await expect(submit).toBeInViewport();
    await close.click();
    await discard
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(dialog).toBeHidden();
    await expect(create).toBeFocused();
    await create.click();
    await expect(progress).toHaveAttribute("aria-valuetext", "Step 1 of 5");
    await expect(summary).toHaveValue("");
    expect(sandbox.requests).toEqual([]);
  });

  test("keeps QUORUM fields above the iPhone browser keyboard", async ({
    browser,
    baseURL,
  }, testInfo) => {
    // The iOS project supplies WebKit. A separate context tests the browser without the app bridge.
    test.skip(
      testInfo.project.name !== "capacitor-ios-sim",
      "Uses the iPhone WebKit project without the native bridge."
    );
    const webContext = await browser.newContext({
      ...devices["iPhone 14"],
      ...(baseURL ? { baseURL } : {}),
    });
    try {
      const page = await webContext.newPage();
      const { dialog, sandbox } = await openQuorumProposal(page);
      await checkProposalKeyboard(page, dialog, false);
      expect(sandbox.requests).toEqual([]);
    } finally {
      await webContext.close();
    }
  });

  for (const { canSubmit, hasMine, version } of permissionLayouts) {
    test(`keeps approval header actions available at responsive widths (${version})`, async ({
      page,
      isMobile,
      context,
    }, testInfo) => {
      const native = testInfo.project.name.startsWith("capacitor-");
      await hideNextDevOverlay(context);
      const sandbox = await installCompetitionApi(page, false, canSubmit);
      const defaults = competition("alpha", "Approval header");
      sandbox.onlyCompetition("alpha");
      sandbox.setCompetition("alpha", {
        type: "APPROVE",
        capabilities: ["QUORUM"],
        decisions: { ...defaults.decisions, time_lock_ms: 120_000 },
        permissions: { ...defaults.permissions, submit: canSubmit },
        presentation: [
          {
            data_key: "wave_display.submission.button_label",
            data_value: "Create Proposal",
          },
        ],
      });
      if (!hasMine) await hidePersonalEntries(page);
      await page.goto(`${ROOT}/alpha?tab=leaderboard`);
      const surface = native
        ? page.getByTestId("wave-navigation-content")
        : page;
      const card = surface.getByRole("group", { name: "Approval status" });
      const footer = card.getByTestId("approval-status-actions");
      await expect(card).toBeVisible({ timeout: 30000 });
      for (const label of [
        "Credit needed",
        "Hold time",
        "Approved drops",
        "Approval window",
      ]) {
        await expect(card.getByText(label, { exact: true })).toBeVisible();
      }
      await expect(card.getByText(/Time-weighted scoring is on/)).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("approval-header-initial.png"),
      });
      const toolbar = surface.getByTestId("leaderboard-header-row");
      const mine = surface.getByRole("button", {
        name: "My submissions",
        exact: true,
      });
      const create = surface.getByRole("button", {
        name: "Create Proposal",
        exact: true,
      });
      const modes = toolbar.getByRole("tablist", {
        name: "Leaderboard view modes",
      });
      for (const width of [390, 360, 639, 767, 768, 820, 1024, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        await expect(mine).toHaveCount(Number(hasMine));
        const cardMine = footer.getByRole("button", {
          name: "My submissions",
          exact: true,
        });
        if (hasMine && width < 768) await expect(cardMine).toBeVisible();
        else await expect(cardMine).toBeHidden();
        const cardCreate = footer.getByRole("button", {
          name: "Create Proposal",
          exact: true,
        });
        if (canSubmit) {
          await expect(create).toHaveCount(1);
          if (width < 768) await expect(cardCreate).toBeVisible();
          else await expect(cardCreate).toBeHidden();
        } else {
          await expect(create).toHaveCount(0);
        }
        const rules = page.getByRole("button", {
          name: "Approval rules",
          exact: true,
        });
        await expect(rules).toHaveCount(1);
        const cardRules = card.getByRole("button", { name: "Approval rules" });
        if (width < 768) await expect(cardRules).toBeVisible();
        else await expect(cardRules).toBeHidden();
        const sort =
          width >= 1024
            ? toolbar.getByRole("tablist", { name: "Sort options" })
            : toolbar.getByRole("button", { name: /^Sort:/ });
        const modeHeight = width < 768 ? 36 : 38;
        const sortHeight = width >= 768 && width < 1024 ? 32 : modeHeight;
        await expect
          .poll(async () => {
            const modeBox = await modes.boundingBox();
            const sortBox = await sort.boundingBox();
            if (
              modeBox?.height !== modeHeight ||
              sortBox?.height !== sortHeight
            )
              return false;
            const centerY = modeBox.y + modeBox.height / 2;
            if (Math.abs(centerY - (sortBox.y + sortBox.height / 2)) > 1)
              return false;
            if (
              canSubmit &&
              width >= 768 &&
              (await toolbar.getAttribute("data-submission-layout")) ===
                "inline"
            ) {
              const createBox = await create.boundingBox();
              return (
                !!createBox &&
                Math.abs(centerY - (createBox.y + createBox.height / 2)) <= 1
              );
            }
            return true;
          })
          .toBe(true);
        if (width < 768) {
          if (canSubmit || hasMine) await expect(footer).toBeVisible();
          else await expect(footer).toBeHidden();
          await expect
            .poll(async () => {
              const cardBox = await card.boundingBox();
              const controlsBox = await toolbar
                .getByTestId("leaderboard-header-controls-row")
                .boundingBox();
              return cardBox && controlsBox
                ? Math.max(
                    Math.abs(cardBox.x - controlsBox.x),
                    Math.abs(cardBox.width - controlsBox.width)
                  )
                : Infinity;
            })
            .toBeLessThanOrEqual(1);
          await expect(rules).toHaveCSS("height", "28px");
          const creditBox = await card
            .getByText("Credit needed", { exact: true })
            .boundingBox();
          const rulesBox = await rules.boundingBox();
          expect(Math.abs(creditBox!.y - rulesBox!.y)).toBeLessThan(12);
          if (!canSubmit) {
            const cardBox = await card.boundingBox();
            const rulesBox = await rules.boundingBox();
            expect(
              cardBox!.x + cardBox!.width - rulesBox!.x - rulesBox!.width
            ).toBeLessThanOrEqual(16);
          }
        }
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(`approval-header-${width}.png`),
        });
      }
      await page.setViewportSize({ width: 390, height: 900 });
      if (hasMine) {
        await mine.click();
        const submissions = page.getByRole("dialog", {
          name: "My submissions",
          exact: true,
        });
        await expect(
          submissions.getByRole("heading", {
            name: "My submissions",
            exact: true,
          })
        ).toBeVisible();
        await submissions
          .getByRole("button", { name: "Close my submissions" })
          .click();
        await expect(submissions).toHaveCount(0);
      }
      await page.setViewportSize({ width: isMobile ? 390 : 1280, height: 900 });
      if (!canSubmit && hasMine) {
        let failCount = true;
        await page.route(
          `**/v3/waves/${WAVE}/competitions/alpha/winners*`,
          (route) =>
            failCount
              ? route.fulfill({
                  status: 503,
                  json: { message: "Temporary count failure" },
                })
              : route.fallback()
        );
        await page.reload();
        const countError = card.getByText("Unable to load approved count.", {
          exact: true,
        });
        await expect(countError).toBeVisible({ timeout: 30000 });
        await expect(
          card.getByText(/Time-weighted scoring is on/)
        ).toBeVisible();
        const retry = card.getByRole("button", {
          name: "Try again",
          exact: true,
        });
        await retry.click({ trial: true });
        failCount = false;
        await retry.click();
        await expect(countError).toHaveCount(0);
      }
      if (isMobile) {
        await card.getByRole("button", { name: "Approval rules" }).tap();
        const rulesSheet = page.getByRole("dialog", { name: "Approval rules" });
        await expect(
          rulesSheet.getByRole("heading", {
            name: "Approval rules",
            exact: true,
          })
        ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(rulesSheet).toHaveCount(0);
      }
      if (canSubmit) {
        if (native) {
          await create.tap();
        } else {
          await create.click();
        }
        await expect(
          page.getByRole("button", { name: "Close modal", exact: true })
        ).toBeVisible();
      }
      expect(sandbox.requests).toEqual([]);
    });
  }

  for (const isCuration of [false, true]) {
    for (const { canSubmit, hasMine, version } of permissionLayouts) {
      test(`stacks phone ${isCuration ? "curation" : "rank"} header actions (${version})`, async ({
        page,
        context,
        baseURL,
      }, testInfo) => {
        if (testInfo.project.name.startsWith("capacitor-")) {
          await installSurfaceSimulation(
            context,
            testInfo.project.name === "capacitor-ios-sim"
              ? "capacitor-ios-sim"
              : "capacitor-android-sim",
            baseURL
          );
        }
        const sandbox = await installCompetitionApi(page, false, canSubmit);
        const defaults = competition("alpha", "Phone actions");
        const label = isCuration ? "Drop Art" : "Drop";
        sandbox.onlyCompetition("alpha");
        sandbox.setCompetition("alpha", {
          capabilities: isCuration ? ["CURATION"] : [],
          permissions: { ...defaults.permissions, submit: canSubmit },
          presentation: [
            {
              data_key: "wave_display.submission.button_label",
              data_value: label,
            },
          ],
        });
        if (!hasMine) await hidePersonalEntries(page);
        await page.setViewportSize({ width: 390, height: 900 });
        await page.goto(`${ROOT}/alpha?tab=leaderboard`);
        const header = page.getByTestId("leaderboard-header-row");
        const actions = header.getByTestId("leaderboard-phone-actions");
        const controls = header.getByTestId("leaderboard-header-controls-row");
        const create = header.getByRole("button", { name: label, exact: true });
        const mine = header.getByRole("button", {
          name: "My submissions",
          exact: true,
        });
        const sort = controls.getByRole("button", { name: /^Sort:/ });
        const modes = controls.getByRole("tablist", {
          name: "Leaderboard view modes",
        });
        await expect(sort).toHaveCSS("height", "36px", { timeout: 30000 });
        await expect(modes).toHaveCSS("height", "36px");
        await expect(create).toHaveCount(Number(canSubmit));
        await expect(mine).toHaveCount(Number(hasMine));
        if (canSubmit || hasMine || isCuration) {
          await expect(actions).toBeVisible();
          await expect
            .poll(async () => {
              const row = await actions.boundingBox();
              const toolbar = await controls.boundingBox();
              return !!row && !!toolbar && row.y + row.height <= toolbar.y;
            })
            .toBe(true);
        } else {
          await expect(actions).toBeHidden();
        }
        if (canSubmit)
          await expect(
            actions.getByRole("button", { name: label, exact: true })
          ).toBeVisible();
        if (hasMine)
          await expect(
            actions.getByRole("button", { name: "My submissions", exact: true })
          ).toBeVisible();
        if (isCuration) {
          const filters = page.getByRole("button", {
            name: "Toggle filters",
            exact: true,
          });
          const panel = page.getByTestId("leaderboard-price-panel");
          const min = panel.getByRole("spinbutton", { name: "Minimum ETH" });
          const max = panel.getByRole("spinbutton", { name: "Maximum ETH" });
          const clear = panel.getByRole("button", {
            name: "Clear filters",
            exact: true,
          });
          await expect(filters).toHaveCount(1);
          await expect(
            actions.getByRole("button", { name: "Toggle filters" })
          ).toBeVisible();
          await expect(panel).toBeHidden();
          await filters.click();
          await expect(panel).toBeVisible();
          await expect(clear).toBeHidden();
          await min.fill("1");
          await min.press("Enter");
          await expect(clear).toBeVisible();
          await max.fill("2");
          await max.press("Enter");
          await min.fill("");
          await min.press("Enter");
          await filters.click();
          await expect(filters).toHaveAttribute("aria-expanded", "false");
          await expect(panel).toBeHidden();
          await filters.click();
          await expect(min).toHaveValue("");
          await expect(max).toHaveValue("2");
          await clear.click();
          await expect(panel).toBeHidden();
          await sort.click();
          await expect(
            page.getByRole("menuitem", { name: "Price", exact: true })
          ).toBeVisible();
          await page.keyboard.press("Escape");
        }
        await expectNoHorizontalOverflow(page);
        await header.screenshot({
          path: testInfo.outputPath("phone-header.png"),
        });
        expect(sandbox.requests).toEqual([]);
      });
    }
  }

  test("fills the phone viewport when an open information sidebar is resized", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop browser resizing coverage."
    );
    await installCompetitionApi(page, true);
    await page.setViewportSize({ width: 1100, height: 850 });
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const information = await openWaveInformation(page);
    await information
      .getByRole("tab", { name: "Configuration", exact: true })
      .click();
    await page.setViewportSize({ width: 900, height: 850 });
    const panel = page.getByRole("dialog", {
      name: "Wave details",
      exact: true,
    });
    const surface = page.getByTestId("brain-right-sidebar-panel");
    const configuration = panel.getByRole("tab", {
      name: "Configuration",
      exact: true,
    });
    await expect(configuration).toHaveAttribute("aria-selected", "true");
    for (const width of [767, 390, 768]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(surface).toHaveCSS(
        "width",
        `${width < 768 ? width : 328}px`
      );
      await expect(configuration).toHaveAttribute("aria-selected", "true");
    }
    await page.setViewportSize({ width: 390, height: 850 });
    await expect(
      panel.getByRole("button", { name: "Back", exact: true })
    ).toBeVisible();
    await panel
      .getByRole("button", { name: "Edit Chat access", exact: true })
      .click();
    const editor = page.getByRole("dialog").filter({
      has: page.getByRole("button", { name: "Save changes", exact: true }),
    });
    await editor.getByRole("button", { name: /^Identities/ }).click();
    await editor.getByRole("tab", { name: "Excluded", exact: true }).click();
    await editor
      .getByLabel("Choose a CSV file of identities to exclude", { exact: true })
      .setInputFiles({
        name: "resize-draft.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("0x0000000000000000000000000000000000000532"),
      });
    for (const width of [767, 390, 768, 900, 390]) {
      await page.setViewportSize({ width, height: 850 });
      await expect(surface).toHaveCSS(
        "width",
        `${width < 768 ? width : width - 32}px`
      );
      await expect(editor).toHaveAccessibleName(
        width < 768 ? "Identities" : "Edit Chat access"
      );
      await expect(
        editor.getByRole("tab", { name: "Excluded", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await expect(
        editor.getByText("resize-draft.csv", { exact: true })
      ).toBeVisible();
      await expect(
        editor.getByText("1 unique identity excluded", { exact: true })
      ).toBeVisible();
      await expect(
        editor.getByRole("button", { name: "Save changes", exact: true })
      ).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalOverflow(page);
    }
    await page.setViewportSize({ width: 390, height: 480 });
    await expect(
      editor.getByRole("button", { name: "Save changes", exact: true })
    ).toBeInViewport({ ratio: 1 });
    await page.setViewportSize({ width: 390, height: 850 });
    await page.screenshot({
      path: testInfo.outputPath("access-identities-resized-phone.png"),
      style: "nextjs-portal { visibility: hidden; }",
    });
    await expect(
      editor.getByRole("heading", { name: "Identities", exact: true })
    ).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(
      editor.getByRole("tab", { name: "Excluded", exact: true })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(editor).toHaveAccessibleName("Edit Chat access");
    // A site-managed wave must not offer the Network-only posting change.
    await expect(
      editor.getByRole("button", { name: "Use admin group", exact: true })
    ).toHaveCount(0);

    await page.setViewportSize({ width: 900, height: 850 });
    const cancelDiscard = page
      .getByRole("dialog", { name: "Discard changes?", exact: true })
      .getByRole("button", { name: "Cancel", exact: true });
    for (const dismiss of [
      () => editor.getByRole("button", { name: "Back", exact: true }).click(),
      () => editor.getByRole("button", { name: "Close", exact: true }).click(),
      () =>
        editor
          .getByRole("button", { name: "Back", exact: true })
          .press("Escape"),
      () =>
        page
          .getByTestId("brain-right-sidebar-backdrop")
          .click({ position: { x: 3, y: 3 } }),
    ]) {
      await dismiss();
      await expect(cancelDiscard).toBeVisible();
      await cancelDiscard.click();
      await expect(cancelDiscard).toBeHidden();
    }
    await expect(
      editor.getByRole("button", { name: "Save changes", exact: true })
    ).toBeEnabled();
    await page.setViewportSize({ width: 390, height: 850 });
    await expect(
      editor.getByRole("button", { name: "Close", exact: true })
    ).toHaveCount(0);
    await editor.getByRole("button", { name: "Back", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Discard changes?", exact: true })
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(configuration).toHaveAttribute("aria-selected", "true");
    await panel.getByRole("button", { name: "Back", exact: true }).click();
    await expect(panel).toHaveCount(0);
  });

  for (const compact of [false, true]) {
    test(`keeps member preview interactions inside the active dialog on ${compact ? "compact" : "wide"} layouts`, async ({
      page,
      isMobile,
    }) => {
      await installCompetitionApi(page, true);
      const width = isMobile ? (compact ? 768 : 390) : compact ? 900 : 1280;
      const phone = isMobile && !compact;
      await page.setViewportSize({ width, height: 850 });
      await page.goto(`/waves/${WAVE}?tab=chat`);
      const information = await openWaveInformation(page);
      await information
        .getByRole("tab", { name: "Configuration", exact: true })
        .click();
      await information
        .getByRole("button", { name: "Edit Chat access", exact: true })
        .click();
      const editor = page.getByRole("dialog").filter({
        has: page.getByRole("button", { name: "Save changes", exact: true }),
      });
      const privacy = editor.getByRole("switch", {
        name: "Hide criteria and members",
        exact: true,
      });
      await editor
        .getByText("Hide criteria and members", { exact: true })
        .click();
      await expect(privacy).toBeChecked();
      const viewMembers = editor.getByRole("button", {
        name: "View members",
        exact: true,
      });
      await viewMembers.click();
      const members = page.getByRole("dialog", {
        name: "Who can chat",
        exact: true,
      });
      const search = members.getByRole("searchbox", {
        name: "Find an identity",
        exact: true,
      });
      await expect(search).toHaveCSS(
        "font-size",
        !isMobile && width >= 1024 ? "14px" : "16px"
      );
      const criteria = members.getByText("Why these identities qualify", {
        exact: true,
      });
      await criteria.click();
      await expect
        .poll(() =>
          criteria.evaluate(
            (el) =>
              el.parentElement instanceof HTMLDetailsElement &&
              el.parentElement.open
          )
        )
        .toBe(true);
      await search.click();
      await expect(search).toBeFocused();
      await search.fill("collector-02");
      const rows = members
        .getByRole("list", { name: "Current group members", exact: true })
        .getByRole("listitem");
      await expect(rows).toHaveCount(1);
      await expect(
        members.getByText("collector-02", { exact: true })
      ).toBeVisible();
      await members
        .getByRole("button", { name: "Clear identity search", exact: true })
        .click();
      await expect(search).toHaveValue("");
      await expect(rows).toHaveCount(20);
      await members.getByRole("button", { name: "Next", exact: true }).click();
      await expect(
        members.getByText("collector-21", { exact: true })
      ).toBeVisible();
      await members
        .getByRole("button", { name: phone ? "Back" : "Close", exact: true })
        .click();
      await expect(members).toHaveCount(0);
      await expect(editor).toBeVisible();
      await expect(privacy).toBeChecked();
      if (!phone) {
        await expect(viewMembers).toBeFocused();
        await viewMembers.click();
        await search.click();
        await page.keyboard.press("Escape");
        await expect(members).toHaveCount(0);
        await expect(editor).toBeVisible();
        await expect(privacy).toBeChecked();
        await viewMembers.click();
        await expect(search).toBeVisible();
        if (isMobile) await page.touchscreen.tap(20, 20);
        else await page.mouse.click(20, 20);
        await expect(members).toHaveCount(0);
        await expect(editor).toBeVisible();
        await expect(privacy).toBeChecked();
      }
    });
  }

  for (const surface of ["web", "ios"] as const) {
    test(`keeps access identity editing clean and Save reachable on ${surface}`, async ({
      page,
      baseURL,
      isMobile,
    }, testInfo) => {
      test.skip(
        surface === "ios" && !isMobile,
        "iOS uses the phone presentation."
      );
      test.setTimeout(180000);
      if (surface === "ios")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          baseURL
        );
      await installCompetitionApi(page, true);
      for (const width of isMobile
        ? [360, 390, 430, 768]
        : [768, 900, 1024, 1440]) {
        const phone = isMobile && width < 768;
        await page.setViewportSize({ width, height: 850 });
        await page.goto(`/waves/${WAVE}?tab=chat`);
        const information = await openWaveInformation(page);
        await information
          .getByRole("tab", { name: "Configuration", exact: true })
          .click();
        await information
          .getByRole("button", { name: "Edit Chat access", exact: true })
          .click();
        const editor = page.getByRole("dialog").filter({
          has: page.getByRole("button", { name: "Save changes", exact: true }),
        });
        const save = editor.getByRole("button", {
          name: "Save changes",
          exact: true,
        });
        await expect(save).toHaveCount(1);
        await expect(save).toBeInViewport({ ratio: 1 });
        if (phone) {
          await expect(
            editor.getByText("Before editing", { exact: true })
          ).toBeVisible();
          await editor.getByRole("button", { name: /^Identities/ }).click();
          await expect(editor).toHaveAccessibleName("Identities");
          await expect(
            editor.getByRole("heading", { name: "Identities", exact: true })
          ).toHaveCount(1);
          await expect(
            editor.getByText("Before editing", { exact: true })
          ).toBeHidden();
          const input = editor.getByRole("textbox", {
            name: "Find an identity to include",
            exact: true,
          });
          await expect(input).toHaveCSS("font-size", "16px");
          const tabs = editor.getByRole("tab");
          const included = await tabs.nth(0).boundingBox();
          const excluded = await tabs.nth(1).boundingBox();
          expect(
            Math.abs(included!.width - excluded!.width)
          ).toBeLessThanOrEqual(1);
          const remove = editor.getByRole("button", {
            name: /Remove playwright, wallet/,
          });
          await expect(remove).toHaveCSS("width", "44px");
          await expect(
            editor
              .getByRole("button", { name: /Remove playwright, wallet/ })
              .locator("..")
          ).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        }
        await expect(
          editor.getByRole("tab", { name: "Included", exact: true })
        ).toHaveCSS("font-size", "12px");
        await expect(save).toHaveCSS("font-size", "14px");
        if (!phone) {
          await expect(save).toHaveCSS("padding-left", "14px");
          await expect(save).toHaveCSS("padding-right", "14px");
          expect((await editor.boundingBox())!.width).toBeGreaterThan(600);
        }
        const searchHeading = editor.getByRole("heading", {
          name: "Find an identity to include",
          exact: true,
        });
        await expect(searchHeading).toHaveCSS("font-size", "15px");
        await expect(searchHeading).toHaveCSS("font-weight", "600");
        if (!phone) {
          await expect(
            editor.getByRole("heading", { name: "Identities", exact: true })
          ).toHaveCount(0);
          const identitySearch = editor.getByRole("textbox", {
            name: "Find an identity to include",
            exact: true,
          });
          await expectAccessInputSurface(identitySearch);
          await identitySearch.press("Escape");
          await expect(editor).toBeVisible();
          await expect(identitySearch).toBeFocused();
          await expectAccessInputSurface(
            editor.getByRole("textbox", {
              name: "Search allowlists",
              exact: true,
            })
          );
          for (const criterion of ["Level", "Rep"]) {
            await editor
              .getByRole("button", { name: criterion, exact: true })
              .click();
            const inputs = [
              ...(await editor.getByRole("textbox").all()),
              ...(await editor.getByRole("combobox").all()),
              ...(await editor.getByRole("spinbutton").all()),
            ];
            expect(inputs.length).toBeGreaterThan(0);
            for (const input of inputs) await expectAccessInputSurface(input);
          }
          await editor.getByRole("button", { name: /^Identities/ }).click();
        }
        const includeMe = editor.getByRole("switch", {
          name: "Include me",
          exact: true,
        });
        if (phone) {
          await expect
            .poll(() =>
              editor
                .getByRole("heading", { name: "Identities", exact: true })
                .evaluate((el) =>
                  Math.round(
                    el
                      .closest("[data-mobile-navigation-view]")!
                      .getBoundingClientRect().left
                  )
                )
            )
            .toBe(0);
        }
        await page.addStyleTag({
          content: "nextjs-portal { visibility: hidden; }",
        });
        await page.screenshot({
          path: testInfo.outputPath(
            `access-identities-${surface}-${width}-top.png`
          ),
        });
        await expect(includeMe).toBeChecked();
        await editor.getByText("Include me", { exact: true }).click();
        await expect(includeMe).not.toBeChecked();
        await editor.getByText("Include me", { exact: true }).click();
        await expect(includeMe).toBeChecked();
        await editor
          .getByRole("tab", { name: "Excluded", exact: true })
          .click();
        await expect(
          editor.getByRole("textbox", {
            name: "Find an identity to exclude",
            exact: true,
          })
        ).toBeVisible();
        await editor
          .getByLabel("Choose a CSV file of identities to exclude", {
            exact: true,
          })
          .setInputFiles({
            name: "excluded.csv",
            mimeType: "text/csv",
            buffer: Buffer.from("0x0000000000000000000000000000000000000532"),
          });
        await expect(
          editor.getByText("1 unique identity excluded", { exact: true })
        ).toBeVisible();
        await editor
          .getByRole("button", { name: "Remove CSV file", exact: true })
          .click();
        await editor
          .getByRole("tab", { name: "Included", exact: true })
          .click();
        const privacy = editor.getByRole("switch", {
          name: "Hide criteria and members",
          exact: true,
        });
        await privacy.scrollIntoViewIfNeeded();
        await expect(save).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() =>
            save.evaluate((button) => {
              const box = button.getBoundingClientRect();
              return [
                [box.left + 8, box.top + 8],
                [box.right - 8, box.top + 8],
                [box.left + 8, box.bottom - 8],
                [box.right - 8, box.bottom - 8],
              ].every(([x, y]) =>
                button.contains(document.elementFromPoint(x!, y!))
              );
            })
          )
          .toBe(true);
        if (!phone)
          await expect(
            editor
              .getByRole("switch", {
                name: "Hide criteria and members",
                exact: true,
              })
              .evaluate(
                (el) => el.closest("[data-wave-access-footer]") !== null
              )
          ).resolves.toBe(true);
        await editor
          .getByText("Hide criteria and members", { exact: true })
          .click();
        await expect(privacy).toBeChecked();
        await page.screenshot({
          path: testInfo.outputPath(
            `access-identities-${surface}-${width}.png`
          ),
        });
        await expectNoHorizontalOverflow(page);
        if (surface === "ios") {
          await emitNativeKeyboard(page, "keyboardWillShow", 300);
          await emitNativeKeyboard(page, "keyboardDidShow", 300);
          await expect
            .poll(() =>
              save.evaluate((el) => el.getBoundingClientRect().bottom)
            )
            .toBeLessThanOrEqual(550);
          await emitNativeKeyboard(page, "keyboardWillHide");
          await emitNativeKeyboard(page, "keyboardDidHide");
        } else {
          await page.setViewportSize({ width, height: 480 });
          await expect(save).toBeInViewport({ ratio: 1 });
          await page.setViewportSize({ width, height: 850 });
        }
        if (phone) {
          await editor
            .getByRole("button", { name: "Back", exact: true })
            .click();
          await expect(
            editor.getByText("Before editing", { exact: true })
          ).toBeVisible();
          await editor
            .getByRole("button", { name: "Back", exact: true })
            .click();
          const discard = page.getByRole("dialog", {
            name: "Discard changes?",
            exact: true,
          });
          await expect(
            discard.getByRole("heading", {
              name: "Discard changes?",
              exact: true,
            })
          ).toBeVisible();
          await discard
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
          await expect(save).toBeInViewport({ ratio: 1 });
        }
      }
    });
  }

  test("keeps the last vote clear of the native keyboard", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(!isMobile, "The native keyboard requires a phone layout.");
    await installSurfaceSimulation(
      page.context(),
      "capacitor-android-sim",
      baseURL
    );
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", 25);
    const api = getSandboxApiOrigin(baseURL);
    const feed = await (
      await page.request.get(`${api}/api/v2/waves/${WAVE}/drops`)
    ).json();
    const drops = Array.from({ length: 5 }, (_, index) => ({
      ...feed.drops[0],
      id: `00000000-0000-4000-8000-${String(8100 + index).padStart(12, "0")}`,
      drop_type: "SUBMISSION",
      title: `Keyboard QA vote ${index + 1}`,
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        voting: {
          is_open: true,
          total_votes_given: 25,
          current_calculated_vote: 25,
          predicted_final_vote: 25,
          voters_count: 1,
          place: index + 1,
          context_profile_context: {
            can_vote: true,
            min: -100,
            max: 100,
            current: 25,
          },
        },
      },
    }));
    const { entry, card } = await installArtworkCompetitionResources(
      page,
      WAVE,
      feed.wave,
      () => drops
    );
    await page.route(
      `**/api/v3/waves/${WAVE}/competitions/alpha/votes/me?**`,
      (route) =>
        route.fulfill({
          json: {
            ...pageResult(
              drops.map((drop) => ({
                entry_id: entry(drop.id).id,
                drop_id: drop.id,
                value: 25,
                credit_spent: 25,
                entry_status: "ACTIVE",
              }))
            ),
            cards: drops.map(card),
          },
        })
    );
    await page.goto(`${ROOT}/alpha?tab=votes`, {
      waitUntil: "domcontentloaded",
    });
    const rows = page
      .getByRole("tabpanel", { name: "My Votes", exact: true })
      .getByRole("article");
    await expect(rows).toHaveCount(5);
    const lastRow = rows.last();
    await lastRow.scrollIntoViewIfNeeded();
    const input = myVotesInput(lastRow);
    await expect(input).toBeVisible();
    await input.focus();
    await page.evaluate(() => {
      Object.defineProperty(globalThis.visualViewport, "height", {
        configurable: true,
        value: 420,
      });
      globalThis.visualViewport?.dispatchEvent(new Event("resize"));
    });
    await emitNativeKeyboard(page, "keyboardDidShow", 424);
    await expect(input).toBeFocused();
    await expect
      .poll(() =>
        input.evaluate((field) => {
          const bounds = field.getBoundingClientRect();
          const viewport = globalThis.visualViewport!;
          return (
            bounds.top >= viewport.offsetTop &&
            bounds.bottom <= viewport.offsetTop + viewport.height
          );
        })
      )
      .toBe(true);
  });

  test("left-edge Back works from every iPhone wave tab and keeps interior tab scrolling", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Trusted phone touch input; iOS bridge simulated."
    );
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 320, height: 740 });
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    const sandbox = await installCompetitionApi(page);
    const mainStage = await installCompetitionApi(
      page,
      false,
      true,
      MEMES_WAVE
    );
    mainStage.onlyCompetition("alpha");
    await mainStage.legacyPrimary("alpha");
    await page.route("**/api/settings", (route) =>
      route.fulfill({
        json: { memes_wave_id: MEMES_WAVE, curation_wave_id: WAVE },
      })
    );
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "edge-art",
            name: "Art",
            wave_id: WAVE,
            group_id: composerSandboxConstants.previewGroupId,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    await page.route(`**/api/v2/waves/${WAVE}/polls?**`, (route) =>
      route.fulfill({ json: { data: [], count: 1, page: 1, next: false } })
    );
    const cases = [
      { label: "Chat", path: `/waves/${WAVE}?tab=chat` },
      { label: "Leaderboard", path: `${ROOT}/alpha?tab=leaderboard` },
      { label: "Winners", path: `${ROOT}/alpha?tab=decisions` },
      { label: "Votes", path: `${ROOT}/alpha?tab=votes` },
      { label: "Votes", path: `${ROOT}/alpha?tab=votes`, subTab: "All votes" },
      { label: "Votes", path: `${ROOT}/alpha?tab=votes`, subTab: "Activity" },
      { label: "Decisions", path: ROOT },
      { label: "Settings", path: `${ROOT}/alpha?tab=rules` },
      { label: "Polls", path: `/waves/${WAVE}?tab=polls` },
      {
        label: "Sales",
        path: `/waves/${WAVE}?tab=sales`,
        capability: "CURATION",
      },
      {
        label: "FAQ",
        path: `/waves/${MEMES_WAVE}?tab=faq`,
      },
      { label: "Art", path: `/waves/${WAVE}?tab=chat&curation=edge-art` },
      { label: "Settings", path: `/waves/${WAVE}?tab=configuration` },
    ];
    let scrollingRows = 0;
    for (const view of cases) {
      await test.step(`${view.label}${view.subTab ? ` / ${view.subTab}` : ""}`, async () => {
        sandbox.setCompetition("alpha", {
          capabilities: view.capability ? [view.capability] : [],
        });
        if (view.capability) await sandbox.legacyPrimary("alpha");
        await page.goto(view.path);
        if (view.path.endsWith("?tab=configuration")) {
          // Configuration resolves to the default decision's rules. Capture
          // the swipe baseline after that existing route handoff has finished.
          await expect(page).toHaveURL(
            new RegExp(`${ROOT}/alpha\\?tab=rules&default=1$`)
          );
        }
        if (view.path === ROOT)
          await expect(
            page.getByRole("region", { name: "Decisions", exact: true })
          ).toBeVisible();
        else
          await expect(
            selectedWaveSection(page, view.label, true)
          ).toBeVisible();
        if (view.subTab) {
          await page
            .getByRole("tab", { name: view.subTab, exact: true })
            .click();
          await expect(page).toHaveURL(
            new RegExp(
              `voteTab=${view.subTab === "All votes" ? "all" : "activity"}`
            )
          );
        }
        const row = phoneWaveTabs(page);
        await row.click({ trial: true });
        const scrollStart = await row.evaluate((element) => {
          if (element.scrollWidth <= element.clientWidth + 1) return 0;
          element.scrollLeft = element.scrollWidth;
          return element.scrollLeft;
        });
        const box = await row.boundingBox();
        expect(box).not.toBeNull();
        const y = box!.y + box!.height / 2;
        const client = await page.context().newCDPSession(page);
        try {
          // An interior start stays with the scrollable tab buttons.
          const initialUrl = page.url();
          await client.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: 140, y }],
          });
          for (const x of [150, 170, 195, 220]) {
            await page.evaluate(
              () =>
                new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve())
                )
            );
            await client.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{ x, y }],
            });
          }
          await client.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          await expect(page).toHaveURL(initialUrl);
          if (scrollStart > 0) {
            scrollingRows += 1;
            await expect
              .poll(() => row.evaluate((element) => element.scrollLeft))
              .toBeLessThan(scrollStart - 4);
          }
          await client.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: 16, y }],
          });
          for (const x of [32, 64, 100, 196]) {
            await page.evaluate(
              () =>
                new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve())
                )
            );
            await client.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [{ x, y }],
            });
            await page.evaluate(
              () =>
                new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve())
                )
            );
          }
          await expect
            .poll(() =>
              page
                .getByTestId("wave-swipe-surface")
                .evaluate((el) => el.getBoundingClientRect().x)
            )
            .toBeGreaterThan(100);
          await client.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          await expect(page).toHaveURL(/\/waves$/);
        } finally {
          await client.detach();
        }
      });
    }
    expect(scrollingRows).toBeGreaterThan(0);
    expect(sandbox.requests).toEqual([]);
    expect(mainStage.requests).toEqual([]);
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps FAQ borders quiet and wave typography scoped", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.goto(`/waves/${MEMES_WAVE}?tab=faq`);
    const question = page.getByRole("button", {
      name: "How Does Voting Work?",
      exact: true,
    });
    await expect(question).toBeVisible({ timeout: 30000 });
    const item = page
      .getByRole("button", { name: "How Does Voting Work?", exact: true })
      .locator("../..");
    await expect(item).toHaveCSS(
      "border-top-color",
      "rgba(255, 255, 255, 0.06)"
    );
    await expect(item).toHaveCSS("box-shadow", "none");
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(question).toHaveAttribute("aria-expanded", "true");
    await expect(question).toBeFocused();
    await expect(item).toHaveCSS(
      "border-top-color",
      "rgba(255, 255, 255, 0.06)"
    );
    await expect(item).toHaveCSS("box-shadow", "none");
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath("quiet-faq.png") });
    const feedResponse = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(feedResponse.ok()).toBe(true);
    const feed = await feedResponse.json();
    const drop = feed.drops[0];
    await page.route(`**/v2/waves/${MEMES_WAVE}/drops?**`, (route) =>
      route.fulfill({
        json: {
          ...feed,
          drops: [
            {
              ...drop,
              content: "Regular **Authored emphasis**",
            },
          ],
        },
      })
    );
    await page.goto(`/waves/${MEMES_WAVE}?tab=chat`);
    await expect(
      page.getByText("Authored emphasis", { exact: true }).first()
    ).toHaveCSS("font-weight", "700");
    await expect(
      page
        .getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        })
        .getByRole("link", {
          name: drop.author.handle ?? drop.author.primary_address,
          exact: true,
        })
        .first()
    ).toHaveCSS("font-weight", "600");
    await page.goto("/waves");
    await expect(
      page.getByRole("main").locator("[data-wave-view]")
    ).toHaveCount(0);
    expect(sandbox.requests).toEqual([]);
  });

  test("shows compact outcomes in Settings and opens retired Outcome links there", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    sandbox.setCompetition("alpha", {
      presentation: [
        { data_key: "wave_display.outcomes.visible", data_value: "false" },
      ],
    });
    await page.route(
      `**/v3/waves/${WAVE}/competitions/alpha/outcomes**`,
      (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/distribution"))
          return route.fulfill({
            json: pageResult(
              Array.from({ length: 100 }, (_, index) => ({
                id: String(index),
                position: index + 1,
                amount: 1,
                description: "A signed art print for each selected winner.",
              }))
            ),
          });
        return route.fulfill({
          json: pageResult([
            {
              id: "print",
              competition_id: "alpha",
              position: 1,
              type: "MANUAL",
              description: "A signed art print for each selected winner.",
              credit: null,
              rep_category: null,
              amount: null,
            },
          ]),
        });
      }
    );
    await page.goto(`${ROOT}/alpha?tab=outcomes`);
    await expect(selectedWaveSection(page, "Settings")).toBeVisible({
      timeout: 30000,
    });
    await expect(
      page.getByRole("tab", { name: /^Outcomes?$/, exact: true })
    ).toHaveCount(0);
    const outcomes = page.getByRole("region", {
      name: "Outcomes",
      exact: true,
    });
    await expect(outcomes).toBeVisible();
    await expect(outcomes).toHaveCSS(
      "border-top-color",
      "rgba(255, 255, 255, 0.06)"
    );
    await expect(
      outcomes.getByText("A signed art print for each selected winner.", {
        exact: true,
      })
    ).toHaveCount(1);
    await expect(
      outcomes.getByText("Positions 1–100", { exact: true })
    ).toBeVisible();
    await expect(outcomes.getByText("Manual", { exact: true })).toHaveCount(0);
    await expect(outcomes.getByRole("button")).toHaveCount(0);
    await expect(outcomes).not.toContainText("No winners yet");
    await expect(
      page.getByRole("checkbox", { name: /Show outcomes/ })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await outcomes.scrollIntoViewIfNeeded();
    await page.screenshot({
      path: testInfo.outputPath("compact-outcomes-settings.png"),
      fullPage: true,
    });
  });

  test("omits an empty Outcomes block from Settings", async ({ page }) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await page.goto(`${ROOT}/alpha?tab=rules`);
    await expect(
      page.getByRole("heading", { name: "Participation", exact: true }).first()
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("region", { name: "Outcomes", exact: true })
    ).toHaveCount(0);
  });

  test("reads Decision vote details in the voter popup and full details", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    sandbox.setVote("alpha", 7);
    const dropId = entryDropId("alpha");
    const fixtureResponse = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
    );
    const entryFixture = await fixtureResponse.json();
    const fixture = {
      wave: entryFixture.wave,
      drop: { ...entryFixture.drops[0], id: dropId },
    };
    const voter = {
      ...fixture.drop.author,
      id: "native-voter",
      handle: "native-voter",
      pfp: null,
    };
    const reads: string[] = [];
    const detailPaths = new Set([
      `/api/v2/drops/${dropId}/votes`,
      `/api/v2/drops/${dropId}/votes/logs`,
      `/api/v2/drops/${dropId}/vote-summary`,
    ]);
    await page.route(
      (url) => detailPaths.has(url.pathname),
      async (route) => {
        const path = new URL(route.request().url()).pathname;
        reads.push(path);
        if (path.endsWith("/votes/logs"))
          return route.fulfill({
            json: [
              {
                id: "native-change",
                voter,
                old_vote: 0,
                new_vote: 7,
                created_at: Date.now(),
              },
            ],
          });
        if (path.endsWith("/vote-summary"))
          return route.fulfill({
            json: {
              vote_distribution: {
                positive_total: 7,
                negative_total: 0,
                positive_votes: [{ voter, vote: 7 }],
                negative_votes: [],
              },
            },
          });
        if (path.endsWith("/votes"))
          return route.fulfill({
            json: {
              page: 1,
              count: 1,
              next: false,
              data: [{ voter, vote: 7 }],
            },
          });
        return route.fallback();
      }
    );
    await page.route(
      (url) => url.pathname === `/api/v2/drops/${dropId}`,
      (route) =>
        route.fulfill({
          json: {
            ...fixture,
            drop: {
              ...fixture.drop,
              drop_type: "CHAT",
              submission_context: undefined,
            },
          },
        })
    );
    await page.goto(`${ROOT}/alpha?tab=leaderboard`);
    const trigger = page
      .getByRole("button", {
        name: "View voters and vote log for 1 voter",
        exact: true,
      })
      .first();
    await expect(trigger).toBeVisible({ timeout: 30000 });
    await trigger.click();
    await expect(
      page.getByRole("link", { name: "native-voter", exact: true }).first()
    ).toBeVisible();
    await page.getByRole("tab", { name: "Vote log", exact: true }).click();
    await expect(page.getByText("voted", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.goto(`${ROOT}/alpha?tab=leaderboard&drop=${dropId}`);
    const topVoters = page.getByRole("button", {
      name: "Top voters View voters",
      exact: true,
    });
    await expect(topVoters).toBeVisible({ timeout: 30000 });
    await topVoters.click();
    const voterPanel = page.getByRole("region", {
      name: "Top voters",
      exact: true,
    });
    await expect(
      voterPanel.getByRole("link", { name: "native-voter", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Activity log", exact: true })
      .click();
    const activity = page.getByRole("region", {
      name: "Activity log",
      exact: true,
    });
    await expect(
      activity.getByRole("link", { name: "native-voter", exact: true })
    ).toBeVisible();
    await expect(activity.getByText("voted", { exact: true })).toBeVisible();
    await expect(activity).toHaveCSS("opacity", "1");
    for (const name of ["Top voters", "Activity log"]) {
      const numbers = page
        .getByRole("region", { name, exact: true })
        .locator(".tw-tabular-nums");
      expect(await numbers.count()).toBeGreaterThan(0);
      for (const number of await numbers.all()) {
        await expect(number).toHaveCSS("font-variant-numeric", "tabular-nums");
      }
    }
    await expect(
      page.getByText("Current votes couldn’t be loaded.", { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText("Be the First to Make a Vote", { exact: true })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await testInfo.attach("decision-vote-details", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    expect(reads).toContain(`/api/v2/drops/${dropId}/votes`);
    expect(reads).toContain(`/api/v2/drops/${dropId}/votes/logs`);
    expect(reads).toContain(`/api/v2/drops/${dropId}/vote-summary`);
  });

  test("edits shared wave metadata through v3 without rewriting its original competition", async ({
    page,
  }) => {
    const desktop = test.info().project.name === "web-desktop-chromium";
    if (desktop) await page.emulateMedia({ reducedMotion: "reduce" });
    const sandbox = await installCompetitionApi(page, true);
    await sandbox.legacyPrimary("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
    );
    expect(response.ok()).toBe(true);
    const configuration = await response.json();
    configuration.wave.type = "CHAT";
    const patches: Record<string, unknown>[] = [];
    await page.route(`**/api/v3/waves/${WAVE}`, async (route) => {
      if (route.request().method() === "PATCH") {
        const patch = route.request().postDataJSON() as Record<string, unknown>;
        patches.push(patch);
        Object.assign(configuration, patch);
      }
      return route.fulfill({
        json: {
          id: WAVE,
          name: configuration.name,
          picture: configuration.picture,
          created_at: 1,
          legacy_primary_competition_id: "alpha",
          capabilities: { chat: true, competitions: true },
          permissions: {
            view: true,
            chat: true,
            administer: true,
            create_competition: true,
          },
          configuration,
        },
      });
    });
    await page.goto(`${ROOT}/alpha`);
    const information = await openWaveInformation(page);
    const pencil = information.getByRole("button", {
      name: "Edit wave name",
      exact: true,
    });
    if (desktop) {
      const name = information.getByRole("button", {
        name: "Local Composer Sandbox Wave",
        exact: true,
      });
      const originalUrl = page.url();
      await name.hover();
      await expect(pencil).toHaveCSS("opacity", "1");
      await name.click();
      const rename = page.getByRole("dialog", {
        name: "Rename wave",
        exact: true,
      });
      const nameField = rename.getByRole("textbox", { name: "Wave name" });
      await expect(nameField).toHaveValue("Local Composer Sandbox Wave");
      await expect(nameField).toBeFocused();
      await expect(page).toHaveURL(originalUrl);
      await page.keyboard.press("Escape");
      await expect(nameField).toBeHidden();
      await expect(name).toBeFocused();
    }
    await pencil.press("Enter");
    const editor = page
      .getByRole("complementary", { name: "Wave details" })
      .or(page.getByRole("dialog", { name: "Rename wave", exact: true }));
    await editor
      .getByPlaceholder("Please select a name")
      .fill("Shared wave renamed");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => patches).toEqual([{ name: "Shared wave renamed" }]);
    await expect(
      page.getByRole("heading", { name: "Shared wave renamed", exact: true })
    ).toBeVisible();
    expect(sandbox.requests).toEqual([]);
    await page.reload();
    await page
      .getByRole("button", { name: /^About Local Composer Sandbox Wave/ })
      .click();
    await expect(
      page.getByRole("heading", { name: "Shared wave renamed", exact: true })
    ).toBeVisible();
    expect(sandbox.requests).toEqual([]);
  });

  test("validates Main Stage traits through the API and leaves skipped values out of the request", async ({
    page,
  }) => {
    test.setTimeout(120000);
    page.setDefaultTimeout(15000);
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      main_stage_trait_rules: [
        {
          key: "bonus",
          type: ApiMainStageTraitRuleTypeEnum.Text,
          required: false,
          default_value: "No",
        },
        {
          key: "pointsSpeed",
          type: ApiMainStageTraitRuleTypeEnum.Points,
          required: true,
          minimum: -10000000000,
          maximum: 10000000000,
        },
      ],
    });
    const observed: Record<string, string>[] = [];
    let disablePolicyOnNextCheck = false;
    await page.route("**/main-stage-traits/validate", async (route) => {
      if (disablePolicyOnNextCheck) {
        sandbox.setCompetition("alpha", { main_stage_trait_rules: undefined });
        await route.fulfill({
          status: 404,
          json: { error: "Policy unavailable" },
        });
        return;
      }
      const request = route.request().postDataJSON() as {
        metadata: { data_key: string; data_value: string }[];
      };
      const byKey = Object.fromEntries(
        request.metadata.map(({ data_key, data_value }) => [
          data_key,
          data_value,
        ])
      );
      observed.push(byKey);
      await route.fulfill({
        json: {
          issues:
            byKey["pointsSpeed"] === "0"
              ? [{ key: "pointsSpeed", code: "INVALID_POINTS" }]
              : [],
        },
      });
    });
    await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(
      new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`),
      { timeout: 30000 }
    );
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    await openSubmissionAction(page);
    const dialog = page.getByRole("dialog", {
      name: "Submit Work to The Memes",
    });
    await termsAgreement(dialog, false).click();
    await expect(
      dialog.getByRole("heading", {
        name: "Submit Work to The Memes",
        exact: true,
      })
    ).toHaveCount(1);
    await dialog.getByRole("button", { name: "I Agree & Continue" }).click();
    const bonus = dialog.getByRole("textbox", { name: "Bonus", exact: true });
    await expect(bonus).toHaveAttribute("placeholder", "Leave blank to use No");
    await dialog
      .getByTestId("artwork-file-input")
      .setInputFiles("public/artwork-documentation/examples/an-alteration.png");
    await dialog
      .getByRole("textbox", { name: "Artwork Title", exact: true })
      .fill("Trait validation check");
    await dialog
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("Local staging contract check");
    await dialog.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(dialog.getByText(/Enter a nonzero number/)).toBeVisible();
    const speed = dialog.getByRole("spinbutton", {
      name: "Points - Speed",
      exact: true,
    });
    await expect(speed).toBeFocused();
    await speed.fill("1.5");
    await dialog.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(
      dialog.getByRole("textbox", { name: "About the Artist", exact: true })
    ).toBeVisible();
    expect(observed).toHaveLength(2);
    expect(observed[1]).toMatchObject({ pointsSpeed: "1.5" });
    expect(observed[1]).not.toHaveProperty("bonus");
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await expect(bonus).toHaveAttribute("placeholder", "Leave blank to use No");
    disablePolicyOnNextCheck = true;
    await dialog.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(bonus).not.toHaveAttribute(
      "placeholder",
      "Leave blank to use No"
    );
    await expect(
      dialog.getByRole("textbox", { name: "Artwork Title", exact: true })
    ).toHaveValue("Trait validation check");
    expect(sandbox.requests).toEqual([]);
  });

  test("keeps an unfinished Main Stage draft through close attempts and navigation", async ({
    page,
  }) => {
    test.setTimeout(120000);
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
    });
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });

    const modal = page.getByRole("dialog", {
      name: "Submit Work to The Memes",
    });
    const close = modal.getByRole("button", { name: "Close modal" });
    const discard = page.getByRole("dialog", { name: "Discard your changes?" });
    const keep = discard.getByRole("button", { name: "Keep editing" });
    const agree = termsAgreement(modal, false);
    const title = modal.getByRole("textbox", {
      name: "Artwork Title",
      exact: true,
    });

    const visibility = await page.evaluateHandle(() => {
      const frames: {
        opacity: string | null;
        backdropOpacity: string | null;
        panelRendered: boolean;
        backdropRendered: boolean;
      }[] = [];
      let animationFrame = 0;
      const isRendered = (element: Element | null) =>
        Boolean(
          element &&
          element.getClientRects().length &&
          getComputedStyle(element).visibility === "visible"
        );
      const record = () => {
        const panel = document.querySelector(
          '[data-testid="memes-art-submission-modal-panel"]'
        );
        const backdrop = document.querySelector(
          '[data-testid="memes-art-submission-modal-backdrop"]'
        );
        if (panel || backdrop) {
          frames.push({
            opacity: panel ? getComputedStyle(panel).opacity : null,
            backdropOpacity: backdrop
              ? getComputedStyle(backdrop).opacity
              : null,
            panelRendered: isRendered(panel),
            backdropRendered: isRendered(backdrop),
          });
        }
        animationFrame = requestAnimationFrame(record);
      };
      animationFrame = requestAnimationFrame(record);
      return {
        finish() {
          cancelAnimationFrame(animationFrame);
          return frames;
        },
      };
    });
    await openSubmissionAction(page);
    await agree.waitFor();
    await close.click();
    await expect(modal).toBeHidden();
    await expect(
      page.getByTestId("memes-art-submission-modal-backdrop")
    ).toBeHidden();
    const visibilityFrames = await visibility.evaluate((observer) =>
      observer.finish()
    );
    await visibility.dispose();
    expect(visibilityFrames.length).toBeGreaterThan(0);
    expect(
      visibilityFrames.every(
        ({ opacity, backdropOpacity, panelRendered, backdropRendered }) =>
          opacity === "1" &&
          backdropOpacity === "1" &&
          panelRendered === backdropRendered
      )
    ).toBe(true);
    await expect(keep).toBeHidden();

    await openSubmissionAction(page);
    await agree.click();
    await modal.getByRole("button", { name: "I Agree & Continue" }).click();
    await modal
      .getByTestId("artwork-file-input")
      .setInputFiles("public/artwork-documentation/examples/an-alteration.png");
    await title.fill("Draft title!");
    await title.evaluate((input: HTMLInputElement) =>
      input.setSelectionRange(input.value.length, input.value.length)
    );
    await title.press("Backspace");
    await title.evaluate((input: HTMLInputElement) =>
      input.setSelectionRange(0, 0)
    );
    await title.press("Delete");
    await expect(title).toHaveValue("raft title");
    await close.focus();
    await page.keyboard.press("Delete");
    await page.keyboard.press("Backspace");
    await expect(close).toBeFocused();
    await expect(title).toHaveValue("raft title");

    if ((page.viewportSize()?.width ?? 1280) >= 768) {
      await page.mouse.click(1, 1);
    } else {
      await page.keyboard.press("Escape");
    }
    await expect(keep).toBeVisible();
    await keep.click();
    await expect(title).toHaveValue("raft title");
    await expect(close).toBeFocused();

    await close.click();
    await expect(keep).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(keep).toBeHidden();
    await expect(title).toHaveValue("raft title");

    const readSavedDraft = () =>
      page.evaluate(
        async (key) => {
          const opening = indexedDB.open("keyval-store");
          const db = await new Promise<IDBDatabase>((resolve, reject) => {
            opening.onsuccess = () => resolve(opening.result);
            opening.onerror = () => reject(opening.error);
          });
          try {
            const read = db
              .transaction("keyval", "readonly")
              .objectStore("keyval")
              .get(key);
            return await new Promise<{
              exists: boolean;
              title: string | null;
            }>((resolve, reject) => {
              read.onsuccess = () => {
                const draft = read.result as ArtworkDraft | null | undefined;
                resolve({
                  exists: Boolean(draft),
                  title: draft?.traits.title ?? null,
                });
              };
              read.onerror = () => reject(read.error);
            });
          } finally {
            db.close();
          }
        },
        JSON.stringify([
          "memes-submission-draft-v1",
          MEMES_WAVE,
          "alpha",
          PROFILE,
          null,
        ])
      );
    await expect
      .poll(async () => (await readSavedDraft()).title)
      .toBe("raft title");
    await page.addInitScript(() => {
      const runtime = globalThis as typeof globalThis & {
        __playwrightBlockMemeDraftRead?: boolean;
      };
      runtime.__playwrightBlockMemeDraftRead = true;
      const read = IDBObjectStore.prototype.get;
      IDBObjectStore.prototype.get = function (
        this: IDBObjectStore,
        query: IDBValidKey | IDBKeyRange
      ) {
        if (
          runtime.__playwrightBlockMemeDraftRead &&
          typeof query === "string" &&
          query.startsWith('["memes-submission-draft-v1"')
        ) {
          throw new DOMException("Draft read unavailable", "UnknownError");
        }
        return read.call(this, query);
      };
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    await openSubmissionAction(page);
    await expect(
      modal
        .getByRole("alert")
        .getByText(
          "This device couldn’t load your saved draft. Try again to continue without replacing it.",
          { exact: true }
        )
    ).toBeVisible();
    await expect(title).toHaveCount(0);
    await expect(agree).toHaveCount(0);
    await page.evaluate(() => {
      const runtime = globalThis as typeof globalThis & {
        __playwrightBlockMemeDraftRead?: boolean;
      };
      runtime.__playwrightBlockMemeDraftRead = false;
    });
    await modal.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(title).toHaveValue("raft title");
    const artwork = modal.getByRole("img", { name: "Artwork preview" });
    await expect(artwork).toBeVisible();
    await expect
      .poll(() =>
        artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)
      )
      .toBeGreaterThan(0);

    await close.click();
    await discard.getByRole("button", { name: "Discard changes" }).click();
    await expect(modal).toBeHidden();
    await expect.poll(async () => (await readSavedDraft()).exists).toBe(false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    await page.evaluate(() => {
      const runtime = globalThis as typeof globalThis & {
        __playwrightBlockMemeDraftRead?: boolean;
      };
      runtime.__playwrightBlockMemeDraftRead = false;
    });
    await openSubmissionAction(page);
    await expect(agree).toBeVisible();
    await expect(title).toHaveCount(0);
    await expect(artwork).toHaveCount(0);
    expect(sandbox.requests).toEqual([]);
  });

  test("Android Back confirms a Main Stage draft and dismisses its confirmation first", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(!isMobile, "Android simulation requires the phone layout.");
    await installSurfaceSimulation(
      page.context(),
      "capacitor-android-sim",
      baseURL
    );
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    await openSubmissionAction(page);
    const modal = page.getByRole("dialog", {
      name: "Submit Work to The Memes",
    });
    const agree = termsAgreement(modal, false);
    await agree.tap();
    const back = async () => {
      await page.waitForFunction(() => {
        const runtime = globalThis as typeof globalThis & {
          __playwrightAppListeners?: string[];
          __playwrightLastBackAt?: number;
        };
        return (
          runtime.__playwrightAppListeners?.includes("backButton") &&
          Date.now() - (runtime.__playwrightLastBackAt ?? 0) >= 260
        );
      });
      await page.evaluate(() =>
        globalThis.dispatchEvent(
          new CustomEvent("playwright:backButton", {
            detail: { canGoBack: true },
            cancelable: true,
          })
        )
      );
    };
    await back();
    const keep = page.getByRole("button", { name: "Keep editing" });
    await expect(keep).toBeVisible();
    await back();
    await expect(keep).toBeHidden();
    await expect(termsAgreement(modal, true)).toBeVisible();
    expect(sandbox.requests).toEqual([]);
  });

  test("fills the interactive submission preview below its host banner", async ({
    page,
  }) => {
    const hash = "A".repeat(43);
    const url = `https://arweave.net/${hash}`;
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.route("**/api/interactive-preview", (route) =>
      route.fulfill({
        json: { ok: true, finalUrl: url, contentType: "text/html" },
      })
    );
    await page.route(url, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>Preview</title><main>Artwork</main>",
      })
    );
    await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await expect(page).toHaveURL(
      new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`),
      { timeout: 30000 }
    );
    await dismissNextDevTools(page);
    await openSubmissionAction(page);
    const modal = page.getByRole("dialog", {
      name: "Submit Work to The Memes",
      exact: true,
    });
    await termsAgreement(modal, false).click();
    await modal
      .getByRole("button", { name: "I Agree & Continue", exact: true })
      .click();
    await modal
      .getByRole("tab", { name: "Interactive HTML", exact: true })
      .click();
    await modal.getByRole("tab", { name: "Arweave", exact: true }).click();
    await modal
      .getByRole("textbox", { name: "Content Hash or Path" })
      .fill(hash);
    // The preview mounts the frame only when its container enters the viewport.
    await modal
      .getByText("Untrusted interactive content")
      .scrollIntoViewIfNeeded();
    const frame = modal.getByTitle(/^Interactive artwork preview:/);
    await expect(frame).toBeVisible();
    await expect(frame).toHaveAttribute("sandbox", "allow-scripts");
    await expect(frame).toHaveAttribute("allow", "fullscreen");
    await expect
      .poll(() =>
        frame.evaluate((element) => {
          const bounds = element.getBoundingClientRect();
          const slot = element.parentElement!.getBoundingClientRect();
          return Math.max(
            Math.abs(bounds.x - slot.x),
            Math.abs(bounds.y - slot.y),
            Math.abs(bounds.width - slot.width),
            Math.abs(bounds.height - slot.height)
          );
        })
      )
      .toBeLessThanOrEqual(1);
    expect((await frame.boundingBox())?.height).toBeGreaterThan(150);
    await expectNoHorizontalOverflow(page);
    expect(sandbox.requests).toEqual([]);
  });

  test("preserves Additional Action through the actual submission flow", async ({
    page,
  }, testInfo) => {
    test.setTimeout(120000);
    page.setDefaultTimeout(15000);
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (
        /hydration|did not match|maximum update depth|too many re-renders/i.test(
          message.text()
        )
      )
        runtimeErrors.push(message.text());
    });
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await expect(page).toHaveURL(
      new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`),
      { timeout: 30000 }
    );
    // The development badge overlaps the mobile footer; runtime errors remain asserted.
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    await openSubmissionAction(page);
    const modal = page.getByRole("dialog", {
      name: "Submit Work to The Memes",
      exact: true,
    });
    await expect(modal).toBeVisible();
    // Local sandbox only: this advances the draft, never signs or submits it.
    await termsAgreement(modal, false).click();
    await modal
      .getByRole("button", { name: "I Agree & Continue", exact: true })
      .click();
    await modal
      .getByRole("tab", { name: "Interactive HTML", exact: true })
      .click();
    const hosting = modal.getByRole("tablist", {
      name: "Select hosting network",
      exact: true,
    });
    const ipfs = hosting.getByRole("tab", { name: "IPFS", exact: true });
    await expect(ipfs).toHaveCSS("font-size", "12px");
    await expect(ipfs).toHaveCSS("height", "32px");
    await hosting.getByRole("tab", { name: "Arweave", exact: true }).click();
    await expect(
      hosting.getByRole("tab", { name: "Arweave", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await ipfs.click();
    await modal.getByRole("tab", { name: "Upload File", exact: true }).click();
    const checkbox = modal.getByRole("checkbox", {
      name: "Additional Action",
      exact: true,
    });
    const input = modal.getByRole("textbox", { name: "Your plan (optional)" });
    const plan =
      "If selected, send prints to the top five voters.\nShipping is included, within two months.";
    await expect(input).toHaveCount(0);
    await checkbox.check();
    await expect(input).toHaveAccessibleDescription(/who receives it/);
    await expect(input).toHaveAttribute("maxlength", "5000");
    await input.fill("x".repeat(5000));
    await expect(input).toHaveValue("x".repeat(5000));
    await input.fill(plan);
    await checkbox.uncheck();
    await expect(input).toHaveCount(0);
    await checkbox.check();
    await expect(input).toHaveValue(plan);
    await input.focus();
    await page.keyboard.press("Tab");
    await expect(input).not.toBeFocused();
    const chooser = page.waitForEvent("filechooser");
    await modal
      .getByRole("button", { name: "Upload artwork", exact: true })
      .click();
    await (
      await chooser
    ).setFiles("public/artwork-documentation/examples/an-alteration.png");
    await modal
      .getByRole("textbox", { name: "Artwork Title", exact: true })
      .fill("Additional Action browser review");
    await modal
      .getByRole("textbox", { name: "Description", exact: true })
      .fill("Local submission flow check.");
    await modal
      .getByRole("combobox", { name: "Meme Name", exact: true })
      .selectOption({ label: "Freestyle" });
    await modal
      .getByRole("combobox", { name: "Palette", exact: true })
      .selectOption({ label: "Color" });
    for (const name of [
      "Points - Power",
      "Points - Wisdom",
      "Points - Loki",
      "Points - Speed",
    ])
      await modal.getByRole("spinbutton", { name, exact: true }).fill("1");
    for (const name of [
      "Bonus",
      "Boost",
      "Style",
      "Jewel",
      "Superpower",
      "Dharma",
      "Gear",
      "Clothing",
      "Element",
      "Mystery",
      "Secrets",
      "Weapon",
      "Home",
      "Parent",
      "Sibling",
      "Food",
      "Drink",
    ])
      await modal.getByRole("textbox", { name, exact: true }).fill("None");
    await modal.getByRole("button", { name: "Continue", exact: true }).click();
    const summary = modal.getByRole("region", {
      name: "Additional Action",
      exact: true,
    });
    await expect(summary).toContainText(plan);
    await modal
      .getByRole("textbox", { name: "About the Artist", exact: true })
      .fill("Local artist description.");
    await modal
      .getByRole("textbox", { name: "Artwork Commentary", exact: true })
      .fill("Local artwork commentary.");
    await modal.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(
      modal.getByRole("heading", { name: "Submission Preview", exact: true })
    ).toBeVisible();
    await expect(summary).toContainText(plan);
    await expect(
      modal.getByText("Preview unavailable", { exact: true })
    ).toHaveCount(0);
    await modal
      .getByRole("button", { name: "Open image preview", exact: true })
      .first()
      .scrollIntoViewIfNeeded();
    // Card media is inert because the surrounding card owns the open action.
    const artworkPreview = modal
      .getByAltText("Drop media", { exact: true })
      .first();
    await artworkPreview.scrollIntoViewIfNeeded();
    await expect(artworkPreview).toBeVisible();
    await expect
      .poll(() =>
        artworkPreview.evaluate(
          (image: HTMLImageElement) => image.complete && image.naturalWidth > 0
        )
      )
      .toBe(true);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("additional-action-submission-preview.png"),
    });
    await modal
      .getByRole("button", { name: "Back to Edit", exact: true })
      .click();
    await expect(summary).toContainText(plan);
    await modal.getByRole("button", { name: "Back", exact: true }).click();
    await expect(input).toHaveValue(plan);
    await checkbox.uncheck();
    await modal.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(summary).toContainText("No additional action marked.");
    await expect(summary).not.toContainText(plan);
    await modal.getByRole("button", { name: "Back", exact: true }).click();
    await checkbox.check();
    await expect(input).toHaveValue(plan);
    await input.fill("");
    await modal.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(summary).toContainText(
      "Additional Action marked. No separate plan provided."
    );
    await modal.getByRole("button", { name: "Preview", exact: true }).click();
    await expect(summary).toContainText(
      "Additional Action marked. No separate plan provided."
    );
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    expect(runtimeErrors).toEqual([]);
    expect(sandbox.requests).toEqual([]);
  });

  test("shows saved Additional Action details and restores them for resubmission", async ({
    page,
  }, testInfo) => {
    page.setDefaultTimeout(15000);
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    const plan = "Send prints to the top five voters.\nShipping is included.";
    const metadata = [
      { data_key: "title", data_value: "Saved Additional Action" },
      { data_key: "additional_action_plan", data_value: plan },
      { data_key: "about_artist", data_value: "Saved artist biography." },
      {
        data_key: "commentary",
        data_value: "Saved artwork commentary.",
      },
    ];
    const artwork = {
      ...fixture.drops[0],
      id: entryDropId("alpha"),
      drop_type: "SUBMISSION",
      title: "Saved Additional Action",
      content: "A saved submission for browser QA.",
      media: [
        {
          url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/saved-action.png",
          mime_type: "image/png",
        },
      ],
      submission_context: {
        status: "ACTIVE",
        has_metadata: true,
        is_additional_action_promised: true,
        voting: {
          is_open: true,
          total_votes_given: 1,
          current_calculated_vote: 1,
          predicted_final_vote: 1,
          voters_count: 0,
          place: 1,
          context_profile_context: { can_vote: false, current: 0 },
        },
      },
    };
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () => [artwork]
    );
    await page.route(
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/**saved-action.png",
      (route) =>
        route.fulfill({
          contentType: "image/png",
          path: "public/artwork-documentation/examples/an-alteration.png",
        })
    );
    await page.route(
      (url) =>
        url.pathname === "/_next/image" &&
        (url.searchParams.get("url") ?? "").includes("saved-action.png"),
      (route) =>
        route.fulfill({
          contentType: "image/png",
          path: "public/artwork-documentation/examples/an-alteration.png",
        })
    );
    await page.route(`**/api/v2/drops/${artwork.id}/metadata`, (route) =>
      route.fulfill({ json: metadata })
    );
    await page.goto(
      `/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard&drop=${artwork.id}`
    );
    const summary = page.getByRole("region", {
      name: "Additional Action",
      exact: true,
    });
    await expect(summary).toContainText(plan);
    await expect(
      page.getByRole("heading", {
        name: "Saved Additional Action",
        exact: true,
      })
    ).toHaveCSS("font-weight", "600");
    await expect(page.getByText("Media Type:", { exact: true })).toHaveCSS(
      "font-weight",
      "400"
    );
    await expect(
      page
        .getByRole("main")
        .locator("[data-video-viewport]")
        .getByText("Title", { exact: true })
    ).toHaveCSS("font-weight", "500");
    const voteTotal = page
      .getByRole("main")
      .getByTestId("main-stage-inline-vote")
      .getByText("1", { exact: true });
    await expect(voteTotal).toHaveCSS("font-weight", "600");
    await expect(voteTotal).toHaveCSS("font-variant-numeric", "tabular-nums");
    await expect(
      page.getByText("Saved artist biography.", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Saved artwork commentary.", { exact: true })
    ).toBeVisible();
    await expect(summary).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    for (const width of [639, 640]) {
      await page.setViewportSize({ width, height: 900 });
      await summary.scrollIntoViewIfNeeded();
      await expectNoHorizontalOverflow(page);
      const box = await summary.boundingBox();
      expect(box).not.toBeNull();
      const sidebar = page.getByLabel("Primary sidebar", { exact: true });
      const sidebarBox = (await sidebar.isVisible())
        ? await sidebar.boundingBox()
        : null;
      expect(box!.x).toBeGreaterThanOrEqual(
        sidebarBox ? sidebarBox.x + sidebarBox.width : 0
      );
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    await page.screenshot({
      path: testInfo.outputPath("saved-additional-action-details.png"),
    });
    await page
      .getByRole("button", { name: "Resubmit Drop", exact: true })
      .click();
    const modal = page.getByRole("dialog", {
      name: "Resubmit Work to The Memes",
      exact: true,
    });
    await expect(modal).toBeVisible();
    await modal
      .getByRole("button", {
        name: "I Understand, Start Resubmission",
        exact: true,
      })
      .click();
    await termsAgreement(modal, false).click();
    await modal
      .getByRole("button", { name: "I Agree & Continue", exact: true })
      .click();
    await expect(
      modal.getByRole("checkbox", { name: "Additional Action", exact: true })
    ).toBeChecked();
    await expect(
      modal.getByRole("textbox", { name: "Your plan (optional)" })
    ).toHaveValue(plan);
    await page.keyboard.press("Escape");
    await expect(modal).toHaveCount(0);
    expect(sandbox.requests).toEqual([]);
  });

  test("conceals anonymous author navigation and reveals only the selected winning entry", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.setAnonymousEntry("alpha", true);
    sandbox.setAnonymousEntry("beta", true);
    await page.goto(`${ROOT}/alpha`, { waitUntil: "domcontentloaded" });
    const leaderboard = page.getByRole("region", {
      name: "Leaderboard",
      exact: true,
    });
    await expect(
      leaderboard.getByText("Anonymous", { exact: true })
    ).toBeVisible();
    await expect(
      leaderboard.getByRole("link", { name: /Anonymous/ })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("anonymous-submission.png"),
    });
    sandbox.setAnonymousEntry("alpha", false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible();
    await expect(
      leaderboard.getByText("Anonymous", { exact: true })
    ).toHaveCount(0);
    await page.goto(`${ROOT}/beta`, { waitUntil: "domcontentloaded" });
    await expect(
      leaderboard.getByText("Anonymous", { exact: true })
    ).toBeVisible();
    await expect(
      leaderboard.getByRole("link", { name: /Anonymous/ })
    ).toHaveCount(0);
  });

  test("keeps leaderboard post text separated from its author across header breakpoints", async ({
    page,
    baseURL,
  }, testInfo) => {
    await installCompetitionApi(page);
    await page.goto(`${ROOT}/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    const leaderboard = page.getByRole("list", { name: "Leaderboard drops" });
    const author = leaderboard.getByRole("link", {
      name: "playwright",
      exact: true,
    });
    const content = leaderboard.getByText("Immutable alpha entry content", {
      exact: true,
    });
    for (const width of testInfo.project.name === "web-desktop-chromium"
      ? [768, 1023, 1024, 1280]
      : [390]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(content).toBeVisible();
      await expect(author).toBeVisible();
      await expect
        .poll(async () => {
          const authorBox = await author.boundingBox();
          const contentBox = await content.boundingBox();
          if (!authorBox || !contentBox) return Number.NEGATIVE_INFINITY;
          return contentBox.y - (authorBox.y + authorBox.height);
        })
        .toBeGreaterThanOrEqual(6);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`leaderboard-author-spacing-${width}.png`),
      });
    }
    const open = leaderboard.getByRole("button", {
      name: "Open Recorded alpha entry",
      exact: true,
    });
    const profile = leaderboard.getByRole("link", {
      name: "View playwright's profile",
      exact: true,
    });
    await open.focus();
    await open.press("Tab");
    await expect(profile).toBeFocused();
    await profile.press("Shift+Tab");
    await expect(open).toBeFocused();
    await open.press("Enter");
    await expect
      .poll(() => new URL(page.url()).searchParams.get("drop"))
      .toBe(entryDropId("alpha"));
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("redirects a former competition link to its decision with the query intact", async ({
    page,
    baseURL,
  }) => {
    await installCompetitionApi(page);
    // Posts, notifications and push payloads still carry the former route.
    await page.goto(`/waves/${WAVE}/competitions/alpha?tab=leaderboard`);
    await expect(page).toHaveURL(
      (url) =>
        url.pathname === `${ROOT}/alpha` &&
        url.searchParams.get("tab") === "leaderboard",
      { timeout: 30000 }
    );
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  for (const surface of ["web", "app"] as const) {
    for (const mode of ["scheduled", "perpetual", "approve"] as const) {
      test(`keeps all decision editor steps and actions available for ${mode} on ${surface}`, async ({
        page,
        baseURL,
      }, testInfo) => {
        test.skip(
          surface === "app" && testInfo.project.name !== "web-mobile-chromium",
          "The app surface is a phone."
        );
        if (testInfo.project.name === "web-mobile-chromium")
          await page.setViewportSize({ width: 320, height: 844 });
        const runtimeErrors: string[] = [];
        page.on("pageerror", (error) => runtimeErrors.push(error.message));
        // At 320px the Next dev badge covers the Approve option on iOS.
        if (surface === "app" && mode === "approve")
          await hideNextDevOverlay(page.context());
        if (surface === "app")
          await installSurfaceSimulation(
            page.context(),
            "capacitor-ios-sim",
            baseURL
          );
        await installCompetitionApi(page);
        await page.goto(`${ROOT}/new`);
        await dismissNextDevTools(page);
        const name = page.getByLabel("Decision name", { exact: true });
        await expect(name).toBeVisible();
        await expect(page.getByText("Saved on this device")).toBeHidden();
        await name.fill(`Editor layout ${mode}`);
        if (mode === "approve") {
          await page
            .getByRole("combobox", { name: "Decision type", exact: true })
            .click();
          await page
            .getByRole("option", { name: "Approve", exact: true })
            .click();
        }
        if (mode === "perpetual")
          await page.getByText("Perpetual Ranking", { exact: true }).click();
        const steps = mode === "perpetual" ? 7 : 8;
        const editor = page.getByRole("dialog", {
          name: "New decision",
          exact: true,
        });
        for (const reopened of [false, true]) {
          if (reopened) {
            await page.addStyleTag({
              content: "nextjs-portal { visibility: hidden; }",
            });

            await page
              .getByRole("button", { name: "Close editor", exact: true })
              .click();
            await page.goto(`${ROOT}/draft`);
            await expect(name).toHaveValue(`Editor layout ${mode}`);
          }
          for (let step = 0; step < steps; step++) {
            await expect(
              editor.getByTestId("competition-step-progress").locator("span")
            ).toHaveCount(steps);
            await expect(
              editor
                .getByTestId("competition-step-progress")
                .locator(".tw-bg-iron-100")
            ).toHaveCount(step + 1);
            if (testInfo.project.name === "web-mobile-chromium") {
              await expect(
                editor.getByText(`Step ${step + 1} of ${steps}`, {
                  exact: true,
                })
              ).toBeVisible();
            } else {
              const currentStep = editor
                .getByRole("list", {
                  name: `Step ${step + 1} of ${steps}`,
                  exact: true,
                })
                .getByRole("listitem")
                .nth(step);
              await expect(currentStep).toBeVisible();
              await expect(currentStep).toHaveAttribute("aria-current", "step");
            }
            if (mode === "approve" && step === 4)
              await page
                .getByRole("textbox", {
                  name: "Approval threshold",
                  exact: true,
                })
                .fill("1");
            const action = editor.getByRole("button", {
              name: step === steps - 1 ? "Publish" : "Next",
              exact: true,
            });
            await expect(action).toBeInViewport({ ratio: 1 });
            if (
              step === 0 &&
              testInfo.project.name === "web-desktop-chromium"
            ) {
              await expect
                .poll(() =>
                  action.evaluate((button) => {
                    const { left, width, top, height } =
                      button.getBoundingClientRect();
                    return [0.1, 0.5, 0.9].every((fraction) =>
                      button.contains(
                        document.elementFromPoint(
                          left + width * fraction,
                          top + height / 2
                        )
                      )
                    );
                  })
                )
                .toBe(true);
            }
            if (step > 0)
              await expect(
                editor.getByRole("button", { name: "Previous", exact: true })
              ).toBeInViewport({ ratio: 1 });
            await expectNoHorizontalOverflow(page);
            if (testInfo.project.name === "web-mobile-chromium")
              await expect(action).toHaveCSS("height", "44px");
            const region = page.getByRole("region", {
              name: "New decision",
              exact: true,
            });
            if (step >= 2) {
              const heading = region.getByRole("heading", { level: 2 });
              await expect(heading).toHaveCount(1);
              await expect(heading).toHaveCSS(
                "font-size",
                testInfo.project.name === "web-mobile-chromium"
                  ? "15px"
                  : "20px"
              );
            }
            if (testInfo.project.name === "web-mobile-chromium") {
              const compactOptions = region.getByRole("radio", {
                name: /^(Standard drops|Identity nominations|Whole decision|Each drop)$/,
              });
              for (const radio of await compactOptions.all()) {
                const layout = await radio.evaluate((element) => {
                  const preview = element.closest("label")?.firstElementChild;
                  const content = element.parentElement;
                  if (!preview || !content)
                    throw new Error("Option layout missing");
                  const bounds = preview.getBoundingClientRect();
                  return {
                    width: bounds.width,
                    height: bounds.height,
                    sideBySide:
                      bounds.right <= content.getBoundingClientRect().left,
                  };
                });
                expect(layout).toEqual({
                  width: 56,
                  height: 44,
                  sideBySide: true,
                });
              }
              if (
                process.env["PLAYWRIGHT_EDITOR_VISUAL_REVIEW"] === "1" &&
                !reopened
              ) {
                const scrollport = page
                  .getByRole("region", { name: "New decision", exact: true })
                  .locator(":scope > div")
                  .first();
                const pages = await scrollport.evaluate((element) =>
                  Math.max(
                    1,
                    Math.ceil(
                      (element.scrollHeight - element.clientHeight) /
                        (element.clientHeight * 0.8)
                    ) + 1
                  )
                );
                for (let part = 0; part < pages; part++) {
                  await scrollport.evaluate((element, index) => {
                    element.scrollTop = index * element.clientHeight * 0.8;
                  }, part);
                  await page.screenshot({
                    path: testInfo.outputPath(
                      `visual-${mode}-step-${step}-part-${part}.png`
                    ),
                    animations: "disabled",
                    style: "nextjs-portal { visibility: hidden; }",
                  });
                }
                await scrollport.evaluate((element) => {
                  element.scrollTop = 0;
                });
              }
            }
            await page.screenshot({
              path: testInfo.outputPath(
                `${reopened ? "reopened" : "new"}-${mode}-step-${step}.png`
              ),
              animations: "disabled",
              style: "nextjs-portal { visibility: hidden; }",
            });
            if (step < steps - 1) await action.click();
          }
        }
        expect(runtimeErrors).toEqual([]);
      });
    }
  }

  test("keeps decision setup and progress across the phone breakpoint in German", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    await page.setViewportSize({ width: 768, height: 844 });
    await page.goto(`${ROOT}/new`);
    const name = page.getByLabel("Decision name", { exact: true });
    await name.fill("Testentscheidung");
    await page.getByText("Perpetual Ranking", { exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(page.getByText("Step 2 of 7", { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 320, height: 844 });
    const sheet = page.getByRole("dialog", {
      name: "New decision",
      exact: true,
    });
    await expect(sheet.getByText("Step 2 of 7", { exact: true })).toBeVisible();
    await page.evaluate(() => {
      Object.defineProperty(navigator, "languages", {
        configurable: true,
        value: ["de-DE"],
      });
      globalThis.dispatchEvent(new Event("languagechange"));
    });
    await expect(
      page.getByText("Schritt 2 von 7", { exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.getByRole("button", { name: "Zurück", exact: true }).click();
    const field = page.getByLabel("Name der Entscheidung", { exact: true });
    await expect(field).toHaveValue("Testentscheidung");
    await page.screenshot({
      path: testInfo.outputPath("decision-german.png"),
      animations: "disabled",
      scale: "css",
    });
    await page.setViewportSize({ width: 768, height: 844 });
    await expect(
      page
        .getByRole("dialog", { name: "Neue Entscheidung", exact: true })
        .getByLabel("Name der Entscheidung", { exact: true })
    ).toBeVisible();
    await expect(field).toHaveValue("Testentscheidung");
    await expect(
      page.getByText("Schritt 1 von 7", { exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("keeps the filtered list behind New decision and restores focus on close", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    await page.goto(ROOT);
    await selectCompetitionFilter(page, "All");
    const panel = page.getByRole("tabpanel", { name: "All", exact: true });
    const opener = page.getByRole("link", {
      name: /^(?:New decision|Decision)$/,
    });
    await expect(
      panel.getByRole("link", { name: /Parallel Alpha/ })
    ).toBeVisible();
    const listReads: string[] = [];
    page.on("request", (request) => {
      if (
        request.method() === "GET" &&
        new URL(request.url()).pathname.endsWith(`/waves/${WAVE}/competitions`)
      )
        listReads.push(request.url());
    });
    await opener.focus();
    await opener.press("Enter");
    const dialog = page.getByRole("dialog", {
      name: "New decision",
      exact: true,
    });
    await expect(
      dialog.getByLabel("Decision name", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText("Parallel Alpha", { exact: true })
    ).toBeVisible();
    await expect(page.getByRole("tabpanel")).toHaveCount(0);
    expect(listReads).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath("decision-over-list.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOT);
    await expect(panel).toBeVisible();
    await expect(opener).toBeFocused();
    await opener.click();
    const description = dialog.getByRole("textbox", {
      name: "Description",
      exact: true,
    });
    await description.fill("Keep this local edit");
    await page.goBack();
    await expect(page).toHaveURL(ROOT);
    await expect(panel).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await opener.click();
    await expect(description).toHaveValue("Keep this local edit");
    if (testInfo.project.name === "web-desktop-chromium") {
      await page.mouse.click(12, 12);
      await expect(page).toHaveURL(ROOT);
      await expect(panel).toBeVisible();
    }
  });

  test("uses the decision sheet below md and preserves drafts when its header closes", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    for (const width of [767, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${ROOT}/new`);
      await dismissNextDevTools(page);
      const name = page.getByRole("textbox", {
        name: "Decision name",
        exact: true,
      });
      await expect(name).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "New decision", exact: true })
      ).toHaveCount(1);
      const sheet = page.getByRole("dialog", {
        name: "New decision",
        exact: true,
      });
      const panel = page
        .getByRole("dialog", { name: "New decision", exact: true })
        .locator(".mobile-wrapper-dialog");
      await expect(sheet).toHaveAttribute("aria-modal", "true");
      await expect(
        page.getByText("Parallel Alpha", { exact: true })
      ).toBeVisible();
      await expect(panel).toBeVisible();
      await expect(
        sheet.getByRole("button", { name: "Close", exact: true })
      ).toBeVisible();
      if (width < 768) {
        await expect
          .poll(async () => {
            const bounds = await panel.boundingBox();
            return bounds && Math.round(bounds.y + bounds.height);
          })
          .toBe(844);
        const bounds = await panel.boundingBox();
        expect(bounds!.width).toBeCloseTo(width, 0);
        expect(bounds!.y).toBeGreaterThan(0);
      } else {
        await expect
          .poll(async () => (await panel.boundingBox())?.x)
          .toBeCloseTo(24, 0);
        expect((await panel.boundingBox())!.width).toBeCloseTo(width - 48, 0);
      }
      await expect(
        sheet.getByRole("button", { name: "Next", exact: true })
      ).toBeInViewport({ ratio: 1 });
      await expect(
        page.getByText("Step 1 of 8", { exact: true })
      ).toBeVisible();
      await name.fill(`Sheet draft ${width}`);
      await page.screenshot({
        path: testInfo.outputPath(`decision-presentation-${width}.png`),
        animations: "disabled",
      });
      await page
        .getByRole("button", {
          name: "Close",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(ROOT);
      await page.goto(`${ROOT}/draft`);
      await expect(name).toHaveValue(`Sheet draft ${width}`);
      await page
        .getByRole("button", { name: "Close editor", exact: true })
        .click();
      await expect(page).toHaveURL(ROOT);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("defaults anonymity off and includes an enabled choice in the saved competition draft", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`${ROOT}/new`);
    const choice = page.getByRole("checkbox", {
      name: "Anonymous submissions",
      exact: true,
    });
    await expect(choice).not.toBeChecked();
    await expect(choice).toHaveCSS("opacity", "0");
    const indicator = await choice.evaluate((element) => {
      const label = element.closest("label");
      const track = label?.querySelector(".tw-h-5.tw-w-9");
      if (!label || !track) throw new Error("Switch indicator missing");
      const bounds = track.getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        rightInset: Math.round(
          label.getBoundingClientRect().right - bounds.right
        ),
      };
    });
    expect(indicator).toEqual({ width: 36, height: 20, rightInset: 1 });
    if ((page.viewportSize()?.width ?? 1280) >= 768)
      await expect(
        page.getByRole("link", { name: "All decisions", exact: true })
      ).toHaveCount(0);
    await choice.check();
    await page
      .getByLabel("Decision name", { exact: true })
      .fill("Anonymous art competition");
    await expect
      .poll(() =>
        sandbox.requests.some((request) => {
          const config = request.body["config"] as
            | Record<string, unknown>
            | undefined;
          const participation = config?.["participation"] as
            | Record<string, unknown>
            | undefined;
          return participation?.["anonymous_submissions"] === true;
        })
      )
      .toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("decision-anonymity-switch.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    for (let step = 0; step < 4; step++)
      await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("checkbox", {
        name: "Require a wallet signature for votes",
        exact: true,
      })
    ).toHaveCSS("opacity", "0");
    const advanced = page.getByRole("button", {
      name: /^Vote limits and behavior/,
    });
    await advanced.click();
    for (const name of [/negative/i, /time.weighted/i]) {
      const alignment = await page
        .getByRole("checkbox", { name })
        .evaluate((element) => {
          const label = element.closest("label");
          const row = label?.parentElement;
          const heading = row?.querySelector("h3");
          if (!label || !row || !heading)
            throw new Error("Voting switch row missing");
          return {
            rightInset: Math.round(
              row.getBoundingClientRect().right -
                label.getBoundingClientRect().right
            ),
            fontSize: getComputedStyle(heading).fontSize,
            fontWeight: getComputedStyle(heading).fontWeight,
          };
        });
      expect(alignment).toEqual({
        rightInset: 0,
        fontSize: "14px",
        fontWeight: "500",
      });
    }
    await page
      .getByRole("button", { name: /^Vote limits and behavior/ })
      .locator("..")
      .screenshot({
        path: testInfo.outputPath("decision-voting-switches.png"),
        animations: "disabled",
      });
    await expectNoHorizontalOverflow(page);
  });
  for (const { delay, hiddenBy } of [
    { delay: 50, hiddenBy: "display" },
    { delay: 600, hiddenBy: "visibility" },
    { delay: 600, hiddenBy: "opacity" },
  ]) {
    test(`measures only visible cached Chat text from the browser click (${delay}ms ${hiddenBy} control)`, async ({
      page,
    }) => {
      await page.setContent(
        '<button>Chat</button><section aria-label="Wave chat file upload area"><span hidden>6529-composer-preview</span></section>'
      );
      await page.evaluate(
        ({ delay, hiddenBy }) => {
          const message = document.querySelector("span")!;
          // Retained text must not count until its display, visibility and opacity
          // permit painting, including opacity inherited from an ancestor.
          message.hidden = hiddenBy === "display";
          message.style.visibility =
            hiddenBy === "visibility" ? "hidden" : "visible";
          message.parentElement!.style.opacity =
            hiddenBy === "opacity" ? "0" : "1";
          document.querySelector("button")!.onclick = () => {
            setTimeout(() => {
              message.hidden = false;
              message.style.visibility = "visible";
              message.parentElement!.style.opacity = "1";
            }, delay);
          };
        },
        { delay, hiddenBy }
      );
      const response = await observeCachedChatResponse(page);
      try {
        await page.getByRole("button", { name: "Chat", exact: true }).click();
        await expect.poll(() => response.read()).not.toBeNull();
        const elapsed = await response.read();
        expect(elapsed).toBeGreaterThanOrEqual(delay);
        if (delay < 500) expect(elapsed).toBeLessThan(500);
        else expect(elapsed).toBeGreaterThan(500);
      } finally {
        await response.dispose();
      }
    });
  }

  test("cached Chat measurement ignores text that disappears before a browser frame", async ({
    page,
  }) => {
    await page.setContent(
      '<button>Chat</button><section aria-label="Wave chat file upload area"><span hidden>6529-composer-preview</span></section>'
    );
    await page.evaluate(() => {
      const message = document.querySelector("span")!;
      document.querySelector("button")!.onclick = () => {
        message.hidden = false;
        queueMicrotask(() => {
          message.hidden = true;
        });
        setTimeout(() => {
          message.hidden = false;
        }, 600);
      };
    });
    const response = await observeCachedChatResponse(page);
    try {
      await page.getByRole("button", { name: "Chat", exact: true }).click();
      await expect.poll(() => response.read()).not.toBeNull();
      expect(await response.read()).toBeGreaterThanOrEqual(600);
      const details = await response.details();
      expect(details.domVisibleMs).toBeLessThan(500);
      expect(details.frameVisibleMs).toBeGreaterThanOrEqual(600);
    } finally {
      await response.dispose();
    }
  });
  test("keeps message search open when delayed Main Stage data replaces the web header", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, false, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    // The generic server returns the ordinary composer wave for unknown IDs.
    // Bind the real Main Stage identity before resolving its delayed detail.
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Main Stage").permissions,
        submit: false,
        administer: false,
      },
    });
    let detailReads = 0;
    let releaseDetail = () => {};
    const detailReady = new Promise<void>((resolve) => {
      releaseDetail = resolve;
    });
    await page.route(
      `**/v3/waves/${MEMES_WAVE}/competitions/alpha`,
      async (route) => {
        detailReads += 1;
        await detailReady;
        await route.fallback();
      }
    );
    try {
      await page.goto(`/waves/${MEMES_WAVE}?tab=chat`, {
        waitUntil: "domcontentloaded",
      });
      const phone = page.viewportSize()!.width < 768;
      const searchName = phone
        ? "Search messages"
        : "Search messages in this wave";
      const actionScope = phone ? await openPhoneWaveActions(page) : page;
      await actionScope
        .getByRole("button", { name: searchName, exact: true })
        .click();
      const input = page.getByPlaceholder("Search messages", { exact: true });
      await expect(input).toBeVisible();
      await input.fill("xx");
      await expect.poll(() => detailReads).toBeGreaterThan(0);
      await expect(
        page.getByRole("button", { name: "How to Submit", exact: true })
      ).toHaveCount(0);
      releaseDetail();
      if (!phone) {
        await expect(
          page.getByRole("button", {
            name: searchName,
            exact: true,
            includeHidden: true,
          })
        ).toHaveAttribute(
          "data-tooltip-id",
          `my-stream-wave-meme-header-actions-${MEMES_WAVE}`
        );
      }
      await expect(input).toBeFocused();
      await expect(input).toHaveValue("xx");
      await page.keyboard.press("Escape");
      await expect(input).toBeHidden();
      await expect(
        phone
          ? waveHeaderMore(page)
          : page.getByRole("button", { name: searchName, exact: true })
      ).toBeFocused();
      expect(sandbox.requests).toEqual([]);
    } finally {
      releaseDetail();
    }
  });
  test("keeps phone wave actions mounted while Main Stage replaces its initial header", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Phone web header handoff."
    );
    const sandbox = await installCompetitionApi(page, false, false, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Main Stage").permissions,
        submit: false,
        administer: false,
      },
    });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let held = false;
    await page.route(
      `**/v3/waves/${MEMES_WAVE}/competitions/alpha`,
      async (route) => {
        held = true;
        await gate;
        await route.fallback();
      }
    );
    try {
      await page.goto(`/waves/${MEMES_WAVE}?tab=chat`);
      await expect.poll(() => held).toBe(true);
      const sheet = await openPhoneWaveActions(page);
      const search = sheet.getByRole("button", {
        name: "Search messages",
        exact: true,
      });
      const originalSearch = await search.elementHandle();
      expect(originalSearch).not.toBeNull();
      release();
      await expect(
        sheet.getByRole("button", { name: "How to Submit", exact: true })
      ).toBeVisible();
      expect(
        await originalSearch!.evaluate((element) => element.isConnected)
      ).toBe(true);
      await page.keyboard.press("Escape");
      await expect(sheet).toBeHidden();
      await expect(waveHeaderMore(page)).toBeFocused();
      const phoneViewport = page.viewportSize()!;
      await openPhoneWaveActions(page);
      await page.setViewportSize({ width: 1024, height: 800 });
      await expect(
        page.getByRole("button", {
          name: "Search messages in this wave",
          exact: true,
        })
      ).toBeVisible();
      await expect(sheet).toBeHidden();
      await page.setViewportSize(phoneViewport);
      await expect(waveHeaderMore(page)).toHaveAttribute(
        "aria-expanded",
        "false"
      );
      const reopened = await openPhoneWaveActions(page);
      await reopened
        .getByRole("button", { name: "Search messages", exact: true })
        .click();
      const input = page.getByPlaceholder("Search messages", { exact: true });
      await expect(input).toBeVisible();
      await expect(input).toBeFocused();
      expect(sandbox.requests).toEqual([]);
    } finally {
      release();
    }
  });

  for (const surface of ["web", "app"] as const) {
    test(`locks Main Stage submission at three active entries (${surface})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        surface === "app" && testInfo.project.name !== "web-mobile-chromium",
        "Native app simulation uses the mobile viewport."
      );
      if (surface === "app")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      const phone = page.viewportSize()!.width < 768;
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      sandbox.setCompetition("alpha", {
        participation: {
          ...competition("alpha", "Main Stage").participation,
          max_entries_per_participant: 3,
        },
        your_active_entries_count: 3,
      });
      for (const tab of ["chat", "leaderboard"]) {
        await page.goto(`/waves/${MEMES_WAVE}?tab=${tab}`, {
          waitUntil: "domcontentloaded",
        });
        if (tab === "leaderboard") {
          await expect(page).toHaveURL(
            new RegExp(
              `/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`
            ),
            { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
          );
        }
        await dismissNextDevTools(page);
        const actionScope = phone ? await openPhoneWaveActions(page) : page;
        const lock = actionScope.getByRole("button", {
          name: phone ? "How to Submit" : "Submission Limit Reached",
          exact: true,
        });
        await expect(lock).toBeVisible();
        await lock.press("Enter");
        const helpDialog = page.getByRole("dialog", {
          name: phone ? "How to Submit" : "Submission Limit Reached",
          exact: true,
        });
        // The shared sheet positions its visible panel inside a zero-size root.
        await expect(
          phone
            ? helpDialog.getByRole("heading", {
                name: "How to Submit",
                exact: true,
              })
            : helpDialog
        ).toBeVisible();
        await expect(
          page
            .getByText(
              "You have already submitted the maximum allowed (3 submissions)",
              { exact: true }
            )
            .last()
        ).toBeVisible();
        await expect(
          page.getByRole("dialog", {
            name: "Submit Work to The Memes",
            exact: true,
          })
        ).toHaveCount(0);
        await page.keyboard.press("Escape");
      }
      sandbox.setCompetition("alpha", { your_active_entries_count: 2 });
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(
        new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`),
        { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
      );
      const actionScope = phone ? await openPhoneWaveActions(page) : page;
      await expect(
        actionScope.getByRole("button", {
          name: phone ? "How to Submit" : "Submission Limit Reached",
          exact: true,
        })
      ).toHaveCount(0);
      const submit = actionScope.getByRole("button", {
        name: /^Submit (Work|Meme)/,
      });
      await expect(submit).toBeVisible();
      await submit.click();
      await expect(
        page.getByRole("dialog", {
          name: "Submit Work to The Memes",
          exact: true,
        })
      ).toBeVisible();
      expect(sandbox.requests).toEqual([]);
    });

    for (const eligible of [true, false]) {
      test(`keeps the Main Stage header action consistent in Chat and Leaderboard (${surface}, ${eligible ? "eligible" : "not eligible"})`, async ({
        page,
      }, testInfo) => {
        test.skip(
          surface === "app" && testInfo.project.name !== "web-mobile-chromium",
          "Native app simulation uses the mobile viewport."
        );
        if (testInfo.project.name === "web-desktop-chromium")
          await page.setViewportSize({ width: 1280, height: 800 });
        if (surface === "app")
          await installSurfaceSimulation(
            page.context(),
            "capacitor-ios-sim",
            testInfo.project.use.baseURL
          );
        const sandbox = await installCompetitionApi(
          page,
          false,
          true,
          MEMES_WAVE
        );
        sandbox.onlyCompetition("alpha");
        const wave = await sandbox.legacyPrimary("alpha");
        if (surface === "web") {
          wave.wave_score = {
            visibility_score: 96,
            quality_score: 95,
            hotness_score: 98,
            rep_sort_score: 85,
          };
        }
        wave.subscribed_actions = [];
        if (!eligible)
          sandbox.setCompetition("alpha", {
            permissions: {
              ...competition("alpha", "Main Stage").permissions,
              submit: false,
            },
          });
        await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`);
        await expect(page).toHaveURL(
          new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard`),
          { timeout: 30000 }
        );
        await dismissNextDevTools(page);
        const actions = page.getByTestId("leaderboard-submission-actions");
        const phone = testInfo.project.name === "web-mobile-chromium";
        const submitName = eligible ? /^Submit (Work|Meme)/ : "How to Submit";
        const moreActions = waveHeaderMore(page);
        const findSubmission = (scope: Page | Locator) =>
          scope.getByRole("button", { name: submitName });
        const submit = findSubmission(page);
        const phoneSubmit = page.getByRole("button", {
          name: "Submit",
          exact: true,
        });
        const submissionHelpDialogName = phone
          ? "How to Submit"
          : "Main Stage submission eligibility";
        const expectSubmissionAvailable = async () => {
          if (phone) {
            await expect(submit).toHaveCount(0);
            if (eligible)
              await expect(phoneSubmit).toBeInViewport({ ratio: 1 });
            else await expect(phoneSubmit).toHaveCount(0);
            const menu = await openPhoneWaveActions(page);
            await expect(findSubmission(menu)).toBeInViewport({ ratio: 1 });
            await expect(
              menu.getByRole("button", { name: "Wave details", exact: true })
            ).toBeVisible();
            await expect(
              menu.getByRole("button", { name: /Search messages/i })
            ).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(menu.getByRole("heading")).toBeHidden();
            await expect(moreActions).toBeFocused();
          } else {
            await expect(submit).toBeInViewport({ ratio: 1 });
          }
        };
        await expectSubmissionAvailable();
        if (!eligible && surface === "web" && !phone) {
          const more = page.getByRole("button", {
            name: "More wave actions",
            exact: true,
          });
          const utilityColor = await more.evaluate(
            (button) => getComputedStyle(button).color
          );
          const lock = page
            .getByRole("button", { name: "How to Submit", exact: true })
            .locator("svg")
            .first();
          await expect(lock).toHaveCSS("color", utilityColor);
          await expect(lock).toHaveCSS("opacity", "1");
          await expect(lock).toHaveCSS("width", "14px");
          await expect(lock).toHaveCSS("height", "14px");
          await expect(lock).toHaveAttribute("stroke-width", "1.75");
          await expect(submit).toHaveCSS("padding-left", "10px");
          await expect(submit).toHaveCSS("padding-right", "10px");
        }
        await expect(
          page.getByRole("button", { name: "Drop", exact: true })
        ).toHaveCount(0);
        await expect(
          actions.getByRole("button", { name: "My submissions" })
        ).toBeVisible();
        const expectHeaderPosition = async () => {
          if (phone) {
            await expect(moreActions).toBeInViewport({ ratio: 1 });
            const box = await moreActions.boundingBox();
            expect(box?.width).toBeGreaterThanOrEqual(44);
            expect(box?.height).toBeGreaterThanOrEqual(44);
            if (eligible) {
              const join = page.getByRole("button", { name: /^Join / });
              await expect(join).toBeInViewport({ ratio: 1 });
              const [joinBox, submitBox] = await Promise.all([
                join.boundingBox(),
                phoneSubmit.boundingBox(),
              ]);
              expect(submitBox!.x).toBeGreaterThanOrEqual(
                joinBox!.x + joinBox!.width
              );
              expect(
                Math.abs(
                  submitBox!.y +
                    submitBox!.height / 2 -
                    (joinBox!.y + joinBox!.height / 2)
                )
              ).toBeLessThanOrEqual(1);
            }
            await expect(
              page
                .getByRole("banner", { includeHidden: true })
                .locator('xpath=ancestor::*[@data-web-small-header="true"]')
            ).toBeHidden();
            return;
          }
          const actionBox = await submit.boundingBox();
          const nav =
            surface === "app"
              ? page.getByRole("navigation", { name: "Wave sections" })
              : waveTabStrip(page);
          const navBox = await nav.boundingBox();
          expect(actionBox).not.toBeNull();
          expect(navBox).not.toBeNull();
          expect(actionBox!.y + actionBox!.height).toBeLessThanOrEqual(
            navBox!.y
          );
          if (surface === "web") {
            const more = page.getByRole("button", {
              name: "More wave actions",
              exact: true,
            });
            const followingControls = [
              page.getByRole("button", {
                name: "Search messages in this wave",
                exact: true,
              }),
              more,
              ...(testInfo.project.name === "web-mobile-chromium"
                ? [
                    page.getByRole("button", {
                      name: "Wave details",
                      exact: true,
                    }),
                  ]
                : []),
            ];
            let previousBox = actionBox!;
            for (const control of followingControls) {
              const box = await control.boundingBox();
              expect(box).not.toBeNull();
              expect(
                Math.abs(box!.x - previousBox.x - previousBox.width - 8)
              ).toBeLessThanOrEqual(1);
              expect(
                Math.abs(
                  box!.y +
                    box!.height / 2 -
                    (previousBox.y + previousBox.height / 2)
                )
              ).toBeLessThanOrEqual(1);
              previousBox = box!;
            }
          }
        };
        await expectHeaderPosition();
        if (
          surface === "web" &&
          testInfo.project.name === "web-mobile-chromium"
        ) {
          const identity = page.getByRole("heading", { level: 1 });
          for (const width of [320, 375, 390, 430]) {
            await page.setViewportSize({ width, height: 900 });
            await expect(
              identity.getByRole("button", { name: /^About / })
            ).toBeInViewport({ ratio: 1 });
            const header = page
              .getByRole("main")
              .locator("header")
              .filter({ has: identity });
            await expect(header.getByLabel(/^Wave score 96/)).toBeInViewport({
              ratio: 1,
            });
            await expect(
              header.getByRole("button", { name: /^Wave score 96/ })
            ).toHaveCount(0);
            await expect(
              header.getByRole("button", { name: /^Join / })
            ).toBeInViewport({ ratio: 1 });
            await expect(moreActions).toBeInViewport({ ratio: 1 });
            await expect(submit).toHaveCount(0);
            if (eligible) await expectHeaderPosition();
            await expectNoHorizontalOverflow(page);
          }
        }
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(
            `main-stage-leaderboard-${surface}-${eligible}.png`
          ),
        });
        if (phone && eligible) {
          await phoneSubmit.tap();
        } else {
          const actionScope = phone ? await openPhoneWaveActions(page) : page;
          await findSubmission(actionScope).click();
        }
        if (eligible) {
          await expect(
            page.getByRole("dialog", {
              name: "Submit Work to The Memes",
              exact: true,
            })
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(
            page.getByRole("dialog", {
              name: "Submit Work to The Memes",
              exact: true,
            })
          ).toHaveCount(0);
        } else {
          if (phone) {
            const helpSheet = page.getByRole("dialog", {
              name: "How to Submit",
              exact: true,
            });
            await expect(helpSheet).toHaveAttribute("aria-modal", "true");
            await expect(
              helpSheet.getByRole("button", { name: "Close", exact: true })
            ).toBeVisible();
            await expect(
              page.getByRole("dialog", {
                name: "More wave actions",
                exact: true,
              })
            ).toBeHidden();
          }
          await expect(
            page
              .getByRole("dialog", {
                name: submissionHelpDialogName,
              })
              .getByText("Unlock submissions", { exact: true })
          ).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(
            page.getByRole("dialog", {
              name: submissionHelpDialogName,
            })
          ).toHaveCount(0);
        }
        const sections = phone
          ? page.getByRole("main").locator("[data-wave-phone-tabs]")
          : waveTabStrip(page);
        await sections
          .getByRole(surface === "app" ? "button" : "tab", {
            name: "Chat",
            exact: true,
          })
          .click();
        await expect(page).toHaveURL(
          new RegExp(`/waves/${MEMES_WAVE}\\?tab=chat`)
        );
        await expectSubmissionAvailable();
        await expectHeaderPosition();
        await sections
          .getByRole(surface === "app" ? "button" : "tab", {
            name: "Leaderboard",
            exact: true,
          })
          .click();
        await expectSubmissionAvailable();
        await expectHeaderPosition();
        await expectNoHorizontalOverflow(page);
        expect(sandbox.requests).toEqual([]);
      });
    }

    test(`keeps the active Main Stage phone button readable through submission states (${surface})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Main Stage phone header layout."
      );
      test.setTimeout(150000);
      if (surface === "app")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      const wave = await sandbox.legacyPrimary("alpha");
      const fixture = competition("alpha", "Main Stage");
      const hour = 60 * 60 * 1000;
      const now = Date.now();
      const submit = page.getByRole("button", { name: "Submit", exact: true });
      const url = `/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`;
      const states = [
        { name: "open", ends: 36, visible: true },
        {
          name: "under 24 hours",
          ends: 12,
          visible: true,
          color: "rgb(180, 83, 9)",
          description: /^Submissions close soon on /,
        },
        {
          name: "under 6 hours",
          ends: 3,
          visible: true,
          color: "rgb(180, 83, 9)",
          pulse: true,
          description: /^Submissions close in a few hours at /,
        },
        {
          name: "under 1 hour",
          ends: 0.5,
          visible: true,
          color: "rgb(190, 18, 60)",
          pulse: true,
          description: /^Urgent\. Submissions close in less than an hour at /,
        },
        { name: "not eligible", ends: 36, eligible: false },
        { name: "closed", ends: -1 },
        { name: "opens soon", starts: 3, ends: 36 },
        { name: "submission limit", ends: 36, count: 3 },
        ...(surface === "app"
          ? [{ name: "locked", ends: 36, vote: false }]
          : []),
      ];
      await page.setViewportSize({ width: 390, height: 900 });
      for (const [index, state] of states.entries()) {
        await test.step(state.name, async () => {
          const joined = index % 2 !== 0;
          wave.subscribed_actions = joined ? ["DROP_CREATED"] : [];
          sandbox.setCompetition("alpha", {
            permissions: {
              ...fixture.permissions,
              submit: state.eligible ?? true,
              vote: state.vote ?? true,
            },
            participation: {
              ...fixture.participation,
              starts_at: now + (state.starts ?? -24) * hour,
              ends_at: now + state.ends * hour,
              max_entries_per_participant: 3,
            },
            your_active_entries_count: state.count ?? 0,
          });
          await page.goto(url, { waitUntil: "domcontentloaded" });
          await dismissNextDevTools(page);
          await expect(waveHeaderMore(page)).toBeInViewport({
            ratio: 1,
            timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
          });
          if (!state.visible) {
            const menu = await openPhoneWaveActions(page);
            await expect(
              menu.getByRole("button", { name: "How to Submit", exact: true })
            ).toBeVisible();
            await page.keyboard.press("Escape");
            await expect(menu.getByRole("heading")).toBeHidden();
            await expect(submit).toHaveCount(0);
            return;
          }
          const join = page.getByRole("button", { name: /^Join / });
          await expect(submit).toBeInViewport({ ratio: 1 });
          if (state.description)
            await expect(submit).toHaveAccessibleDescription(state.description);
          if (joined) await expect(join).toHaveCount(0);
          else await expect(join).toBeInViewport({ ratio: 1 });
          await expect(submit).toHaveCSS("height", "32px");
          await expect(submit).toHaveCSS(
            "background-color",
            "rgb(236, 236, 238)"
          );
          const icon = page
            .getByRole("button", { name: "Submit", exact: true })
            .locator("svg");
          await expect(icon).toHaveCSS(
            "color",
            state.color ?? "rgb(19, 19, 22)"
          );
          await page.emulateMedia({ reducedMotion: "no-preference" });
          await expect(icon).toHaveCSS(
            "animation-name",
            state.pulse ? "tw-pulse" : "none"
          );
          await page.emulateMedia({ reducedMotion: "reduce" });
          await expect(icon).toHaveCSS("animation-name", "none");
          for (const width of [320, 375, 390, 430]) {
            await page.setViewportSize({ width, height: 900 });
            await expect(submit).toBeInViewport({ ratio: 1 });
            const label = submit.getByText("Submit", { exact: true });
            await expect(label).toHaveCSS("position", "static");
            await expect(icon).toHaveCSS(
              "display",
              width < 384 ? "none" : "block"
            );
            await expectNoHorizontalOverflow(page);
          }
          if (surface === "app") {
            await page.setViewportSize({ width: 768, height: 900 });
            await expect(
              submit.getByText("Submit", { exact: true })
            ).toBeVisible();
          }
          await page.setViewportSize({ width: 390, height: 900 });
        });
      }
      expect(sandbox.requests).toEqual([]);
    });
  }

  test("locks the Main Stage submit action at the active entry limit", async ({
    page,
  }) => {
    const phone = (page.viewportSize()?.width ?? 1280) < 768;
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      participation: {
        ...competition("alpha", "Main Stage").participation,
        max_entries_per_participant: 3,
      },
    });
    let activeEntries = 3;
    await page.route(
      `**/v3/waves/${MEMES_WAVE}/competitions/alpha/entries?**`,
      (route) => {
        const { searchParams } = new URL(route.request().url());
        if (
          searchParams.get("status") !== "ACTIVE" ||
          searchParams.get("submitter") !== PROFILE
        )
          return route.fallback();
        return route.fulfill({
          json: pageResult(
            Array.from({ length: activeEntries }, (_, i) => ({
              id: `active-${i}`,
              wave_id: MEMES_WAVE,
              competition_id: "alpha",
              submitter: { id: PROFILE },
              status: "ACTIVE",
            }))
          ),
        });
      }
    );
    await page.goto(`/waves/${MEMES_WAVE}?tab=chat`, {
      waitUntil: "domcontentloaded",
    });
    await dismissNextDevTools(page);

    const submit = page.getByRole("button", { name: /^Submit (Work|Meme)/ });
    const { action: limit, details } = await openSubmissionExplanation(
      page,
      "Submission Limit Reached"
    );
    await expect(
      details.getByText(
        "You have already submitted the maximum allowed (3 submissions)",
        { exact: true }
      )
    ).toBeVisible();
    await expect(submit).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(details).toBeHidden();

    activeEntries = 2;
    await page.reload({ waitUntil: "domcontentloaded" });
    if (phone) await openPhoneWaveActions(page);
    await expect(submit).toBeVisible();
    await expect(limit).toHaveCount(0);
  });

  test("uses competition resources for the original primary across navigation, votes and settings", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Alpha").permissions,
        edit_rules_after_activity: true,
        edit_credit_rules: false,
      },
    });
    const obsoleteReads: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        request.method() === "GET" &&
        (path === `/api/v2/waves/${WAVE}/leaderboard` ||
          path === `/api/waves/${WAVE}/decisions` ||
          path === `/api/waves/${WAVE}/voters`)
      )
        obsoleteReads.push(path);
    });
    await page.goto(`/waves/${WAVE}?tab=leaderboard`);
    await expect(page).toHaveURL(
      new RegExp(`/decisions/alpha\\?tab=leaderboard`),
      { timeout: 30000 }
    );
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Votes", exact: true }).click();
    await expect(
      page.getByRole("tabpanel", { name: "My Votes", exact: true })
    ).toBeVisible();
    const vote = myVotesInput(page);
    await vote.fill("3");
    await page.getByRole("button", { name: "Save vote", exact: true }).click();
    await expect
      .poll(
        () =>
          sandbox.requests.filter((request) =>
            request.path.endsWith("/votes/me")
          ).length
      )
      .toBe(1);
    const explainVote = page.getByRole("button", {
      name: "Explain vote",
      exact: true,
    });
    await expect(explainVote).toBeEnabled();
    await expect(explainVote).not.toHaveAttribute("title");
    await explainVote.focus();
    const explanationTooltip = page.getByRole("tooltip");
    await expect(explanationTooltip).toHaveText(
      "Post a public reply in the wave about your saved vote."
    );
    await expect(explanationTooltip).toHaveCSS(
      "background-color",
      "rgb(55, 55, 62)"
    );
    await expect(explanationTooltip).toHaveCSS("border-radius", "6px");
    await expect(explainVote).toHaveAttribute(
      "aria-describedby",
      (await explanationTooltip.getAttribute("id"))!
    );
    await explainVote.press("Escape");
    await expect(explanationTooltip).toBeHidden();
    if (testInfo.project.name === "web-mobile-chromium") {
      const bounds = (await explainVote.boundingBox())!;
      // The shared small button stays visually compact; its expanded touch
      // area must still open the composer just outside the visible border.
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y - 3);
    } else {
      await explainVote.click();
    }
    await expect(explanationTooltip).toHaveCount(0);
    const cancelRationale = page.getByRole("button", {
      name: "Cancel reply",
      exact: true,
    });
    await expect(cancelRationale).toBeVisible();
    await expect(
      page.getByText("Post a public reply in the wave about your saved vote.", {
        exact: true,
      })
    ).toBeVisible();
    await cancelRationale.click();
    await expect(explainVote).toBeFocused();
    await selectWaveSection(page, "Settings");
    await page
      .getByRole("button", { name: "Edit decision details", exact: true })
      .click();
    const description = page.getByLabel("Description", { exact: true });
    await expect(description).toBeEditable();
    await description.fill("Original competition description");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect
      .poll(
        () =>
          sandbox.requests.filter((request) =>
            request.path.endsWith("/competitions/alpha")
          ).length
      )
      .toBe(1);
    expect(sandbox.requests.at(-1)?.body["config"]).toMatchObject({
      description: "Original competition description",
    });
    await page
      .getByRole("button", { name: "Edit decision rules", exact: true })
      .click();
    await expect(
      page.getByRole("combobox", { name: "Decision type", exact: true })
    ).toBeDisabled();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await page.getByRole("button", { name: "Next", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Schedule", exact: true })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Close editor", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Edit decision rules", exact: true })
    ).toBeVisible();
    expect(obsoleteReads).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  test("repairs live state after a refresh marker and a server normal close", async ({
    page,
  }) => {
    const sockets: WebSocketRoute[] = [];
    const apiPort = new URL(
      getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])
    ).port;
    await page.routeWebSocket(
      (url) => url.port === apiPort,
      (socket) => {
        sockets.push(socket);
        socket.onMessage((message) => {
          const frame = JSON.parse(String(message)) as { type?: string };
          if (frame.type === "AUTHENTICATE")
            socket.send(JSON.stringify({ type: "AUTHENTICATED", data: {} }));
          if (frame.type === "SYNC_NOTIFICATION_IDENTITIES")
            socket.send(
              JSON.stringify({
                type: "NOTIFICATION_IDENTITIES_SYNCED",
                data: { profile_ids: [PROFILE] },
              })
            );
        });
      }
    );
    await installCompetitionApi(page);
    let reads = 0;
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.endsWith("/competitions/alpha"))
        reads++;
    });
    await page.goto(`${ROOT}/alpha`);
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect.poll(() => sockets.length).toBeGreaterThan(0);
    const beforeMarker = reads;
    sockets[sockets.length - 1]!.send(
      JSON.stringify({ type: "RESYNC_REQUIRED", data: {} })
    );
    await expect
      .poll(() => reads, { timeout: 15000 })
      .toBeGreaterThan(beforeMarker);
    const beforeClose = reads;
    const connectionCount = sockets.length;
    sockets[sockets.length - 1]!.close({
      code: 1000,
      reason: "Listener recovery",
    });
    await expect
      .poll(() => sockets.length, { timeout: 15000 })
      .toBeGreaterThan(connectionCount);
    // No competition event is sent after reconnect: recovery itself must refetch.
    await expect
      .poll(() => reads, { timeout: 15000 })
      .toBeGreaterThan(beforeClose);
  });

  test.afterEach(async ({ page }, testInfo) => {
    if (testInfo.status !== testInfo.expectedStatus) {
      const failurePath = testInfo.outputPath(
        "competition-sandbox-failure.png"
      );
      await page.screenshot({ path: failurePath });
      await testInfo.attach("competition-sandbox-failure", {
        path: failurePath,
        contentType: "image/png",
      });
    }
    // Let fixture responses finish before Playwright disposes their request context.
    await page.unrouteAll({ behavior: "wait" });
  });
  useLocalSandboxMutationGuard(
    test,
    "PLAYWRIGHT_AUTH_SANDBOX",
    "Native competition tests require an isolated local mock API."
  );
  test("separates pinned storm navigation from reactions in wave information", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
    );
    expect(response.ok()).toBe(true);
    const wave = await response.json();
    wave.description_drop.parts = [
      { part_id: 1, content: "Pinned storm first", media: [], attachments: [] },
      {
        part_id: 2,
        content: "Pinned storm second",
        media: [],
        attachments: [],
      },
    ];
    wave.description_drop.parts_count = 2;
    wave.description_drop.moderation = { status: "VISIBLE", can_view: true };
    wave.description_drop.reactions = [
      { reaction: ":+1:", count: 1, profiles: [] },
    ];
    await page.route(`**/api/waves/${WAVE}`, (route) =>
      route.fulfill({ json: wave })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await dismissNextDevTools(page);
    const information = await openWaveInformation(page);
    const pinned = information.getByRole("region", {
      name: "Pinned drop",
      exact: true,
    });
    const reaction = pinned.getByRole("button", { name: "👍 1", exact: true });
    const next = pinned.getByRole("button", { name: "Next part", exact: true });
    const previous = pinned.getByRole("button", {
      name: "Previous part",
      exact: true,
    });
    const expectSeparation = async () => {
      await expect(reaction).toBeVisible();
      await expect
        .poll(() =>
          reaction.evaluate((button) => {
            const navigation = Array.from(
              button
                .closest("section")
                ?.querySelectorAll('button[aria-label="Next part"]') ?? []
            ).find((part) => part.getBoundingClientRect().height > 0);
            if (!navigation) return Number.NEGATIVE_INFINITY;
            // Read both boxes together while the mobile sheet animates.
            const navigationBox = navigation.getBoundingClientRect();
            return button.getBoundingClientRect().y - navigationBox.bottom;
          })
        )
        .toBeGreaterThanOrEqual(12);
    };
    await expect(
      pinned.getByText("Pinned storm first", { exact: true })
    ).toBeVisible();
    await expect
      .poll(() =>
        pinned.evaluate((section) => {
          const links = Array.from(section.querySelectorAll("a"));
          const avatar = links.find(
            (link) =>
              link.getAttribute("aria-label")?.startsWith("View ") &&
              link.getBoundingClientRect().width > 0
          );
          const author = links.find(
            (link) =>
              link !== avatar &&
              link.getAttribute("href") === avatar?.getAttribute("href") &&
              link.getBoundingClientRect().width > 0
          );
          const date = Array.from(section.querySelectorAll("time")).find(
            (time) => time.getBoundingClientRect().width > 0
          );
          if (!avatar || !author || !date) return false;
          let identity = date.parentElement;
          while (identity && !identity.contains(author)) {
            identity = identity.parentElement;
          }
          if (!identity) return false;
          const avatarBox = avatar.getBoundingClientRect();
          const identityBox = identity.getBoundingClientRect();
          const authorBox = author.closest("p")!.getBoundingClientRect();
          const dateBox = date.closest("p")!.getBoundingClientRect();
          return (
            Math.abs(authorBox.x - dateBox.x) < 1 &&
            dateBox.y - authorBox.bottom >= 8 &&
            Math.abs(
              identityBox.y +
                identityBox.height / 2 -
                (avatarBox.y + avatarBox.height / 2)
            ) < 1
          );
        })
      )
      .toBe(true);
    await expectSeparation();
    await next.filter({ visible: true }).click();
    await expect(
      pinned.getByText("Pinned storm second", { exact: true })
    ).toBeVisible();
    await expectSeparation();
    await previous.filter({ visible: true }).click();
    await expect(
      pinned.getByText("Pinned storm first", { exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("pinned-storm-reaction-spacing.png"),
    });
    expect(sandbox.requests).toEqual([]);
  });

  test("keeps Wave action proportions consistent with full touch targets", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, false);
    await sandbox.legacyPrimary("alpha");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await dismissNextDevTools(page);
    const expectAction = async (action: Locator, iconOnly = false) => {
      await expect(action).toBeVisible();
      await expect(action).toHaveCSS("border-radius", "8px");
      expect(
        await action.evaluate((button) => {
          const style = getComputedStyle(button);
          const icon = button.querySelector("svg");
          return {
            height: button.getBoundingClientRect().height,
            iconWidth: icon?.getBoundingClientRect().width,
            iconHeight: icon?.getBoundingClientRect().height,
            iconMargin: icon ? getComputedStyle(icon).marginLeft : null,
            iconStrokeWidth: icon?.getAttribute("stroke-width"),
            paddingLeft: style.paddingLeft,
            paddingRight: style.paddingRight,
          };
        })
      ).toEqual({
        height: 32,
        iconWidth: iconOnly ? 16 : 14,
        iconHeight: iconOnly ? 16 : 14,
        iconMargin: "0px",
        iconStrokeWidth: iconOnly ? "1.5" : "1.75",
        paddingLeft: iconOnly ? "0px" : "12px",
        paddingRight: iconOnly ? "0px" : "14px",
      });
      if (testInfo.project.use.hasTouch) {
        expect(
          await action.evaluate((button) => {
            const box = button.getBoundingClientRect();
            return [-21, 21].every((offset) =>
              button.contains(
                document.elementFromPoint(
                  box.x + box.width / 2,
                  box.y + box.height / 2 + offset
                )
              )
            );
          })
        ).toBe(true);
      }
    };
    const create = page.getByRole("button", {
      name: "Create wave",
      exact: true,
    });
    await expectAction(create);
    await expect(create).toHaveCSS("background-color", "rgb(236, 236, 238)");
    await expectAction(
      page.getByRole("button", {
        name: "Join Local Composer Sandbox Wave",
        exact: true,
      })
    );
    const repName = /Add Wave REP|Edit your Wave REP/;
    await expectAction(page.getByRole("button", { name: repName }));
    await expect(
      page.getByRole("button", { name: repName })
    ).not.toHaveAttribute("class", /!tw-/);

    const details = await openWaveInformation(page);
    await details.getByRole("tab", { name: "About", exact: true }).click();
    await expectAction(
      details.getByRole("button", { name: "Join", exact: true })
    );
    await expect(
      details.getByRole("button", { name: repName })
    ).not.toHaveAttribute("class", /!tw-/);
    const pin = details.getByRole("button", { name: "Pin wave", exact: true });
    await expect(pin).toHaveCSS("color", "rgb(206, 207, 212)");
    const mute = details.getByRole("button", {
      name: "Open notification settings",
      exact: true,
    });
    await expect(mute).toHaveCSS("background-color", "rgb(38, 39, 43)");
    await expect(mute).toHaveCSS("border-color", "rgb(55, 55, 62)");
    await expect(mute).toHaveCSS("color", "rgb(206, 207, 212)");
    for (const action of [mute, pin]) {
      await expectAction(action, true);
      await expect(action).toHaveCSS("width", "32px");
      await expect(action).toHaveCSS("background-color", "rgb(38, 39, 43)");
      await expect(action).toHaveCSS("border-color", "rgb(55, 55, 62)");
    }
    if (!testInfo.project.use.hasTouch) {
      await mute.hover();
      await expect(mute).toHaveCSS("background-color", "rgb(55, 55, 62)");
      await expect(mute).toHaveCSS("border-color", "rgb(96, 96, 108)");
      await expect(mute).toHaveCSS("color", "rgb(206, 207, 212)");
      await pin.hover();
      await expect(pin).toHaveCSS("background-color", "rgb(55, 55, 62)");
      await expect(pin).toHaveCSS("border-color", "rgb(96, 96, 108)");
      await expect(pin).toHaveCSS("color", "rgb(206, 207, 212)");
    }
    await pin.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(pin).toBeFocused();
    await expect(pin).toHaveCSS("outline-width", "2px");
    await expect(pin).toHaveCSS("outline-color", "rgb(82, 139, 255)");
    for (const action of [
      details.getByRole("button", { name: repName }),
      details.getByRole("button", { name: /^(Share wave|Copy wave link)$/ }),
    ]) {
      await expectAction(action);
      await expect(action).toHaveCSS("border-top-width", "1px");
      await expect(action).not.toHaveAttribute("class", /!tw-/);
    }
    await expect(
      details
        .getByRole("button", { name: /^(Share wave|Copy wave link)$/ })
        .locator("span")
    ).toHaveCSS("font-weight", "500");
    const expandWaves = page.getByRole("button", {
      name: "Expand waves panel",
      exact: true,
    });
    await expect(expandWaves).toBeVisible();
    await expect
      .poll(async () => {
        const fadeBottom = await expandWaves.evaluate(
          (button) =>
            button.parentElement
              ?.querySelector('div[aria-hidden="true"]')
              ?.getBoundingClientRect().bottom ?? null
        );
        const createBox = await create.boundingBox();
        return (
          fadeBottom !== null && createBox !== null && createBox.y >= fadeBottom
        );
      })
      .toBe(true);
    const recentWaves = page.getByRole("region", {
      name: "All recent waves list",
      exact: true,
    });
    await expect(recentWaves.getByRole("link").first()).toBeVisible();
    const railItems = [
      expandWaves,
      create,
      page.getByRole("link", { name: "Profile Waves Feed", exact: true }),
      ...(await page
        .getByRole("region", { name: "Announcement waves", exact: true })
        .getByRole("link")
        .all()),
      ...(await recentWaves.getByRole("link").all()).slice(0, 3),
    ];
    await expect
      .poll(async () => {
        const boxes = await Promise.all(
          railItems.map((item) => item.boundingBox())
        );
        return boxes.every((box, index) => {
          if (!box) return false;
          const previous = boxes[index - 1];
          // Create wave clears the toggle fade; the remaining icons keep 44px spacing.
          const expectedStride = index === 1 ? 56 : 44;
          return (
            index === 0 ||
            (!!previous &&
              Math.abs(
                box.x + box.width / 2 - previous.x - previous.width / 2
              ) < 1 &&
              Math.abs(
                box.y +
                  box.height / 2 -
                  previous.y -
                  previous.height / 2 -
                  expectedStride
              ) < 1)
          );
        });
      })
      .toBe(true);
    await expect(recentWaves.getByRole("link").first()).toHaveCSS(
      "width",
      "44px"
    );
    await expect(recentWaves.getByRole("link").first()).toHaveCSS(
      "height",
      "44px"
    );
    const firstWaveLink = recentWaves.getByRole("link").first();
    await firstWaveLink.focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(firstWaveLink).toBeFocused();
    await expect(firstWaveLink).toHaveCSS("--tw-ring-inset", "inset");
    await expect(firstWaveLink).toHaveCSS("box-shadow", /rgb\(82, 139, 255\)/);
    await expect(firstWaveLink).toHaveCSS("box-shadow", /2px/);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("wave-action-proportions.png"),
    });
    if (!testInfo.project.use.hasTouch) {
      for (const trigger of [
        firstWaveLink,
        create,
        page.getByRole("link", { name: "Profile Waves Feed", exact: true }),
      ]) {
        await trigger.focus();
        await trigger.hover();
        const tooltip = page.getByRole("tooltip").filter({ visible: true });
        await expect(tooltip).toHaveCount(1);
        await expect(tooltip).toHaveCSS("padding", "6px 10px");
        await expect(tooltip).toHaveCSS("border-radius", "6px");
        await expect(tooltip).toHaveCSS("border-top-width", "0px");
        await expect(tooltip).toHaveCSS("background-color", "rgb(55, 55, 62)");
      }
      await page.screenshot({
        path: testInfo.outputPath("sidebar-shared-tooltip.png"),
      });
    }
    const repDialog = page.getByRole("dialog", { name: "Rate Wave REP" });
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await details.getByRole("button", { name: repName }).click();
      await expect(
        repDialog.getByRole("heading", { name: "Rate Wave REP", exact: true })
      ).toBeVisible();
      for (const title of ["Current Wave REP:", "Adjustment:"]) {
        await expect
          .poll(() =>
            repDialog.getByText(title, { exact: true }).evaluate((label) => {
              const value = label.nextElementSibling;
              if (!value) return false;
              const labelBox = label.getBoundingClientRect();
              const valueBox = value.getBoundingClientRect();
              return (
                valueBox.left >= labelBox.right &&
                Math.abs(
                  labelBox.y +
                    labelBox.height / 2 -
                    valueBox.y -
                    valueBox.height / 2
                ) < 1
              );
            })
          )
          .toBe(true);
      }
      const cancel = repDialog.getByRole("button", {
        name: "Cancel",
        exact: true,
      });
      if (width < 768) {
        await expect(cancel).toBeHidden();
        await repDialog
          .getByRole("button", { name: "Close Wave REP dialog", exact: true })
          .click();
      } else {
        await expect(cancel).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        await expect(cancel).toHaveCSS("border-top-width", "0px");
        await cancel.click();
      }
      await expect(repDialog).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    }
    expect(sandbox.requests).toHaveLength(0);
  });

  test("explains restricted submissions without interrupting a chat draft", async ({
    baseURL,
    page,
  }, testInfo) => {
    const groupResponse = await page.request.get(
      `${getSandboxApiOrigin(baseURL)}/api/groups/sandbox-submission-club`
    );
    expect(groupResponse.ok()).toBe(true);
    expect(await groupResponse.json()).toMatchObject({
      id: "sandbox-submission-club",
      name: "Sandbox Submission Club",
      visible: true,
      is_private: false,
      group: { tdh: { min: 100 }, level: { min: 1 } },
    });
    const sandbox = await installCompetitionApi(
      page,
      false,
      false,
      ACCESS_WAVE
    );
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Access").permissions,
        submit: false,
      },
    });
    await page.goto(`/waves/${ACCESS_WAVE}?tab=chat`);
    await dismissNextDevTools(page);
    const composer = page
      .getByRole("textbox", { name: "Write a message" })
      .last();
    const draft = "Chat access is independent of submission access.";
    await composer.fill(draft);
    // Submission restrictions must not add permission UI to an available chat.
    await expect(page.getByText("Access details", { exact: true })).toHaveCount(
      0
    );
    await expect(
      page.getByRole("link", { name: "View submission rules" })
    ).toHaveCount(0);
    await expect(composer).toContainText(draft);
    await expect(
      page.getByRole("button", { name: "Post", exact: true }).last()
    ).toBeEnabled();
    await expectNoHorizontalOverflow(page);

    const phone = testInfo.project.name === "web-mobile-chromium";
    const submitRestriction = page.getByRole("button", {
      name: phone ? "How to Submit" : "Submit drop",
      exact: true,
    });
    const repAction = page.getByRole("button", {
      name: /Add Wave REP|Edit your Wave REP/,
    });
    const initialViewport = page.viewportSize()!;
    const widths =
      testInfo.project.name === "web-mobile-chromium"
        ? [320, 375, 640, 768, 890]
        : [initialViewport.width];
    for (const width of widths) {
      await page.setViewportSize({ ...initialViewport, width });
      if (width < 768) {
        const menu = await openPhoneWaveActions(page);
        await expect(
          menu.getByRole("button", { name: "How to Submit", exact: true })
        ).toBeVisible();
        await page.keyboard.press("Escape");
      } else {
        await expectSubmissionLockAppearance(
          page,
          32,
          Boolean(testInfo.project.use.hasTouch),
          width === 320 ? 2 : 8
        );
      }
      await expectNoHorizontalOverflow(page);
    }
    await page.setViewportSize(initialViewport);
    if (testInfo.project.name === "web-desktop-chromium") {
      await expect(submitRestriction).toHaveCSS(
        "border-top-color",
        await repAction.evaluate(
          (button) => getComputedStyle(button).borderTopColor
        )
      );
      const repBox = await repAction.boundingBox();
      const lockBox = await submitRestriction.boundingBox();
      expect(repBox).not.toBeNull();
      expect(lockBox).not.toBeNull();
      expect(Math.abs(lockBox!.x - repBox!.x - repBox!.width - 8)).toBeLessThan(
        1
      );
    } else {
      // Compact web already omits REP; keep that existing responsive behavior.
      await expect(repAction).toHaveCount(0);
    }
    if (phone) await openPhoneWaveActions(page);
    await submitRestriction.press("Enter");
    const restriction = page.getByRole("dialog", {
      name: phone ? "How to Submit" : "Submit drop",
      exact: true,
    });
    if (phone) {
      await expect(restriction).toHaveAttribute("aria-modal", "true");
      await expect(
        restriction.getByRole("button", { name: "Close", exact: true })
      ).toBeVisible();
      await expect(
        page.getByRole("dialog", { name: "More wave actions", exact: true })
      ).toBeHidden();
    } else await expect(restriction).toBeFocused();
    await expect(restriction).toContainText(
      "You don't have permission to submit in this wave"
    );
    const memberCount = restriction.getByRole("link", {
      name: "25 users",
      exact: true,
    });
    const criteria = "TDH at least 100 and Level at least 1";
    await expect(memberCount).toBeVisible();
    await expect(memberCount).toHaveAttribute(
      "href",
      "/network?page=1&group=sandbox-submission-club"
    );
    await expect(memberCount).toHaveAccessibleDescription(criteria);
    await expect(memberCount).not.toHaveAttribute("title");
    await expect(
      restriction.getByText(criteria, { exact: true })
    ).toBeVisible();
    await expect(restriction).not.toContainText("Sandbox Submission Club");
    await expect
      .poll(() =>
        restriction
          .getByText("Submission group", { exact: true })
          .evaluate((label) => {
            const value = label.nextElementSibling;
            if (!value) return false;
            const labelBox = label.getBoundingClientRect();
            const valueBox = value.getBoundingClientRect();
            return (
              labelBox.right <= valueBox.left &&
              Math.abs(
                labelBox.y +
                  labelBox.height / 2 -
                  (valueBox.y + valueBox.height / 2)
              ) <= 1
            );
          })
      )
      .toBe(true);
    await expect(
      restriction.getByRole("link", { name: "View submission rules" })
    ).toHaveAttribute("href", `/waves/${ACCESS_WAVE}?tab=configuration`);
    await expect(restriction).toContainText(
      "Chat access is separate from submission access."
    );
    await expectNoHorizontalOverflow(page);
    const screenshot = testInfo.outputPath("submission-access-details.png");
    await page.screenshot({ path: screenshot });
    await testInfo.attach("submission-access-details", {
      path: screenshot,
      contentType: "image/png",
    });
    await page.keyboard.press("Escape");
    if (phone) {
      await expect(waveHeaderMore(page)).toBeFocused();
      await expect(restriction).toHaveCount(0);
      const menu = await openPhoneWaveActions(page);
      await menu
        .getByRole("button", { name: "How to Submit", exact: true })
        .press("Space");
      await expect(
        restriction.getByRole("heading", { name: "How to Submit", exact: true })
      ).toBeVisible();
      const close = restriction.getByRole("button", {
        name: "Close",
        exact: true,
      });
      await close.focus();
      await page.keyboard.press("Shift+Tab");
      await expect(
        restriction.getByRole("link", { name: "View submission rules" })
      ).toBeFocused();
    } else {
      const lockedSubmit = page.getByRole("button", {
        name: "Submit drop",
        exact: true,
      });
      await expect(lockedSubmit).toBeFocused();
      await expect(restriction).toHaveCount(0);
      // Capture the native next control before opening the body-level portal.
      await page.keyboard.press("Tab");
      const nextPageControl = await page.evaluateHandle(
        () => document.activeElement
      );
      await lockedSubmit.press("Space");
      await expect(restriction).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(lockedSubmit).toBeFocused();
      await expect(restriction).toHaveCount(0);
      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(lockedSubmit).toBeFocused();
      await expect(restriction).toHaveCount(0);
      await page.keyboard.press("Space");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await expect
        .poll(() =>
          nextPageControl.evaluate(
            (element) => element === document.activeElement
          )
        )
        .toBe(true);
      await expect(restriction).toHaveCount(0);
      await nextPageControl.dispose();
      await lockedSubmit.focus();
      await page.keyboard.press("Space");
      await expect(restriction).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(memberCount).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(
        restriction.getByRole("link", { name: "View submission rules" })
      ).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(selectedWaveSection(page, "Settings")).toBeVisible();
    await expect(
      page.getByRole("tabpanel").filter({
        has: page.getByRole("region", { name: "Settings", exact: true }),
      })
    ).toBeFocused();
    await page.getByRole("tab", { name: "Chat", exact: true }).first().click();
    await expect(
      page.getByRole("textbox", { name: "Write a message" }).last()
    ).toContainText(draft);
    await expect(page.getByText("Access details", { exact: true })).toHaveCount(
      0
    );
    await expect(
      page.getByRole("button", { name: "Post", exact: true }).last()
    ).toBeEnabled();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  for (const { timezoneId, fullDate, shortDate } of [
    {
      timezoneId: "UTC",
      fullDate: "December 3, 2024",
      shortDate: "Dec 3, 2024",
    },
    {
      timezoneId: "America/Los_Angeles",
      fullDate: "December 3, 2024",
      shortDate: "Dec 3, 2024",
    },
    {
      timezoneId: "Pacific/Auckland",
      fullDate: "December 3, 2024",
      shortDate: "Dec 3, 2024",
    },
    {
      timezoneId: "Pacific/Honolulu",
      fullDate: "December 2, 2024",
      shortDate: "Dec 2, 2024",
    },
  ]) {
    test.describe(`ended submission dates in ${timezoneId}`, () => {
      test.use({ timezoneId });

      test("explains ended submissions with a date and compact public group", async ({
        page,
        baseURL,
      }, testInfo) => {
        const sandbox = await installCompetitionApi(
          page,
          false,
          false,
          ACCESS_WAVE
        );
        await sandbox.legacyPrimary("alpha");
        const beta = competition("beta", "Beta");
        const closesAt = Date.UTC(2024, 11, 3, 8, 33);
        sandbox.setCompetition("beta", {
          participation: {
            ...beta.participation,
            ends_at: closesAt,
          },
          permissions: { ...beta.permissions, submit: false },
        });
        await page.goto(`/waves/${ACCESS_WAVE}?tab=chat&competition=beta`);
        await dismissNextDevTools(page);
        const { action, details, phone } = await openSubmissionExplanation(
          page,
          "Enter Beta"
        );
        if (!phone)
          await expect(action).toHaveAccessibleDescription(
            "Submission period has ended"
          );
        await expect(details).toContainText("Submission period has ended");
        await expect(details).toContainText(`Closed ${fullDate}`);
        await expect(
          details.getByText("Public", { exact: true })
        ).toBeVisible();
        await expect(details).not.toContainText("don't have permission");
        await expect(details).not.toContainText(
          "Other submission rules still apply"
        );
        await expect(details).not.toContainText("Chat access is separate");
        await expectNoHorizontalOverflow(page);
        const rules = phone
          ? await tabToSubmissionRules(page, details)
          : details.getByRole("link", { name: "View submission rules" });
        if (!phone) await page.keyboard.press("Tab");
        await expect(rules).toBeFocused();
        await rules.press("Enter");
        await expect(selectedWaveSection(page, "Settings")).toBeVisible();
        await page.goto(`/waves/${ACCESS_WAVE}/decisions/beta?tab=leaderboard`);
        const submissions = page.getByText("Submissions closed", {
          exact: true,
        });
        const voting = page.getByText("Voting open", { exact: true });
        const submissionsRow = page
          .getByText("Submissions closed", { exact: true })
          .locator("..");
        const votingRow = page
          .getByText("Voting open", { exact: true })
          .locator("..");
        await expect(submissions).toBeInViewport({ ratio: 1 });
        await expect(voting).toBeInViewport({ ratio: 1 });
        await expect(submissionsRow).toContainText(shortDate);
        await expect(votingRow).toContainText("No end date");
        for (const [status, detail] of [
          [submissions, submissionsRow.getByText(shortDate)],
          [voting, votingRow.getByText("No end date")],
        ] as const) {
          await expect
            .poll(async () => {
              const statusBox = await status.boundingBox();
              const detailBox = await detail.boundingBox();
              if (!statusBox || !detailBox) return Number.POSITIVE_INFINITY;
              return Math.abs(statusBox.y - detailBox.y);
            })
            .toBeLessThanOrEqual(3);
        }
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("submission-statuses.png"),
        });
        sandbox.setCompetition("beta", {
          lifecycle: "ENDED",
          ended_at: closesAt,
          participation: {
            ...beta.participation,
            ends_at: Date.UTC(2099, 11, 3, 8, 33),
          },
          permissions: { ...beta.permissions, submit: false },
        });
        await page.reload();
        await expect(submissions).toBeInViewport({ ratio: 1 });
        await expect(submissionsRow).toContainText(shortDate);
        await expect(submissionsRow).not.toContainText("2099");
        await expectNoUnsafeSandboxMutations(baseURL);
      });
    });
  }

  test("updates an open restriction card when submissions end", async ({
    page,
    baseURL,
  }) => {
    const startsAt = Date.UTC(2026, 10, 3, 12);
    await page.clock.install({ time: new Date(startsAt) });
    const sandbox = await installCompetitionApi(
      page,
      false,
      false,
      ACCESS_WAVE
    );
    await sandbox.legacyPrimary("alpha");
    const beta = competition("beta", "Beta");
    sandbox.setCompetition("beta", {
      participation: { ...beta.participation, ends_at: startsAt + 60_000 },
      permissions: { ...beta.permissions, submit: false },
    });
    await page.goto(`/waves/${ACCESS_WAVE}?tab=chat&competition=beta`);
    await dismissNextDevTools(page);
    const { action, details, phone } = await openSubmissionExplanation(
      page,
      "Enter Beta"
    );
    await expect(details).toContainText("don't have permission");
    await expect(details).toContainText("Other submission rules still apply");

    await page.clock.fastForward(61_000);

    if (!phone)
      await expect(action).toHaveAccessibleDescription(
        "Submission period has ended"
      );
    await expect(
      phone
        ? details.getByRole("heading", { name: "How to Submit", exact: true })
        : details
    ).toBeVisible();
    await expect(details).toContainText("Submission period has ended");
    await expect(details).not.toContainText("don't have permission");
    await expect(details).not.toContainText(
      "Other submission rules still apply"
    );
    await expect(
      details.getByRole("link", { name: "View submission rules" })
    ).toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });

  test("keeps the non-default competition in a copied submission rules link", async ({
    page,
    baseURL,
  }) => {
    const sandbox = await installCompetitionApi(
      page,
      false,
      false,
      ACCESS_WAVE
    );
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("beta", {
      permissions: {
        ...competition("beta", "Beta").permissions,
        submit: false,
      },
    });
    await page.goto(`/waves/${ACCESS_WAVE}?tab=chat&competition=beta`);
    await dismissNextDevTools(page);
    const { details } = await openSubmissionExplanation(page, "Enter Beta");
    await expect(details.getByText("Public", { exact: true })).toBeVisible();
    await expect(details).toContainText("Other submission rules still apply.");
    await expect(details).not.toContainText("Sandbox Submission Club");
    const href = await details
      .getByRole("link", { name: "View submission rules" })
      .getAttribute("href");
    expect(href).toBe(
      `/waves/${ACCESS_WAVE}?tab=configuration&competition=beta`
    );
    if (!href)
      throw new Error(
        "The submission rules link must have a real destination."
      );
    // Loading the copied URL bypasses the normal onNavigate callback.
    await page.goto(href);
    await expect(page).toHaveURL(
      `/waves/${ACCESS_WAVE}/decisions/beta?tab=rules`,
      {
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      }
    );
    await expect(selectedWaveSection(page, "Settings")).toBeVisible();
    await expectNoUnsafeSandboxMutations(baseURL);
  });
  test("opens locked submission rules on the web competition route and restores Chat", async ({
    page,
    baseURL,
  }) => {
    const sandbox = await installCompetitionApi(
      page,
      false,
      false,
      ACCESS_WAVE
    );
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Access").permissions,
        submit: false,
      },
    });
    await page.goto(`/waves/${ACCESS_WAVE}?tab=chat`);
    await dismissNextDevTools(page);
    const draft =
      "Keep my chat draft when opening competition submission rules.";
    await openLockedSubmissionRules(page, draft);
    await expect(page).toHaveURL(
      `/waves/${ACCESS_WAVE}/decisions/alpha?tab=rules`,
      { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
    );
    await expect(selectedWaveSection(page, "Settings")).toBeVisible();
    const configurationPanel = page.getByRole("tabpanel").filter({
      has: page.getByRole("region", { name: "Settings", exact: true }),
    });
    await expect(configurationPanel).toBeFocused();
    await expect(configurationPanel).toHaveCSS("outline-style", "solid");
    await expect(configurationPanel).toHaveCSS("outline-width", "2px");
    await page.getByRole("tab", { name: "Chat", exact: true }).first().click();
    await expect(
      page.getByRole("textbox", { name: "Write a message" }).last()
    ).toContainText(draft, { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
    await expectNoHorizontalOverflow(page);
    await expectNoUnsafeSandboxMutations(baseURL);
  });
  for (const destination of ["shared-wave", "default-competition"] as const) {
    test(`opens submission settings in the app and restores Chat (${destination})`, async ({
      page,
      baseURL,
    }, testInfo) => {
      // The native app shell has no desktop variant. Web keyboard navigation
      // remains covered by the access-details desktop and phone cases.
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Native app simulation uses the mobile viewport."
      );
      const sandbox = await installCompetitionApi(
        page,
        false,
        false,
        ACCESS_WAVE
      );
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      sandbox.setCompetition("alpha", {
        permissions: {
          ...competition("alpha", "Access").permissions,
          submit: false,
        },
      });
      if (destination === "shared-wave") sandbox.setDefault(null);
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
      await page.goto(`/waves/${ACCESS_WAVE}?tab=chat`);
      await dismissNextDevTools(page);
      const navigation = page.getByRole("navigation", {
        name: "Wave sections",
      });
      const chat = navigation.getByRole("button", {
        name: "Chat",
        exact: true,
      });
      await chat.click(); // Exercise an explicit mobile view selection as well.
      await expect(chat).toHaveAttribute("aria-current", "true");
      const draft = "Keep my chat draft when opening app submission rules.";
      const configuration = navigation.getByRole("button", {
        name: "Settings",
        exact: true,
      });
      if (destination === "shared-wave") {
        // Current main has no submission action without a selected/default competition.
        await expect(
          page.getByRole("button", { name: "Submit drop", exact: true })
        ).toHaveCount(0);
        await page
          .getByRole("textbox", { name: "Write a message" })
          .last()
          .fill(draft);
        await configuration.click();
      } else {
        const initialViewport = page.viewportSize()!;
        for (const width of [320, 375, 430, 768]) {
          await page.setViewportSize({ ...initialViewport, width });
          if (width < 768) {
            const menu = await openPhoneWaveActions(page);
            const help = menu.getByRole("button", {
              name: "How to Submit",
              exact: true,
            });
            await expect(help).toBeInViewport({ ratio: 1 });
            await expect(help).toHaveCSS("min-height", "48px");
            await page.keyboard.press("Escape");
          } else await expectSubmissionLockAppearance(page, 36, true);
          await expectNoHorizontalOverflow(page);
          if (width === 375) {
            await page.screenshot({
              path: testInfo.outputPath("submission-lock-app-375.png"),
              clip: { x: 0, y: 0, width, height: 200 },
            });
          }
        }
        await page.setViewportSize(initialViewport);
        await openLockedSubmissionRules(page, draft);
      }
      await expect(page).toHaveURL(
        destination === "shared-wave"
          ? `/waves/${ACCESS_WAVE}?tab=configuration`
          : `/waves/${ACCESS_WAVE}/decisions/alpha?tab=rules`,
        { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS }
      );
      await expect(configuration).toHaveAttribute("aria-current", "true");
      await expect(configuration).toBeFocused();
      await expect(chat).not.toHaveAttribute("aria-current", "true");
      await chat.click();
      await expect(chat).toHaveAttribute("aria-current", "true");
      await expect(
        page.getByRole("textbox", { name: "Write a message" }).last()
      ).toContainText(draft, { timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS });
      await expectNoHorizontalOverflow(page);
      await expectNoUnsafeSandboxMutations(baseURL);
    });
  }
  for (const app of [false, true]) {
    test(`keeps vote lists readable in the ${app ? "app" : "web"} layout`, async ({
      page,
    }, testInfo) => {
      const mobile = testInfo.project.name === "web-mobile-chromium";
      test.skip(app && !mobile, "The app variant uses the mobile viewport.");
      if (!mobile) await page.setViewportSize({ width: 1728, height: 1000 });
      const sandbox = await installCompetitionApi(page, false, false);
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const profiles = [
        {
          id: "layout-positive",
          handle: "long-voter-handle-for-layout-checks",
        },
        { id: "layout-negative", handle: "downvoter" },
      ];
      let releaseVoters!: () => void;
      let releaseProfile!: () => void;
      let releaseActivity!: () => void;
      const votersGate = new Promise<void>((resolve) => {
        releaseVoters = resolve;
      });
      const profileGate = new Promise<void>((resolve) => {
        releaseProfile = resolve;
      });
      const activityGate = new Promise<void>((resolve) => {
        releaseActivity = resolve;
      });
      for (const profile of profiles) {
        await page.route(`**/identities/${profile.id}`, async (route) => {
          if (profile.id === profiles[0]!.id) await profileGate;
          await route.fulfill({
            json: { ...profile, pfp: null, primary_wallet: null },
          });
        });
      }
      await page.route(
        "**/v3/waves/*/competitions/alpha/voters?**",
        async (route) => {
          await votersGate;
          await route.fulfill({
            json: pageResult([
              {
                profile_id: profiles[0]!.id,
                votes: 123456789,
                credit_spent: 123456789,
              },
              { profile_id: profiles[1]!.id, votes: -1000, credit_spent: 1000 },
            ]),
          });
        }
      );
      await page.route(
        "**/v3/waves/*/competitions/alpha/activity?**",
        async (route) => {
          await activityGate;
          await route.fulfill({
            json: [0, 5000, -1000].map((value, index) => ({
              id: `layout-log-${index}`,
              action: "DROP_VOTE_EDIT",
              wave_id: WAVE,
              drop_id: entryDropId("alpha"),
              invoker: { ...profiles[0], pfp: null },
              drop_author: {
                id: "creator",
                handle: "long-drop-creator-handle",
                pfp: null,
              },
              created_at: Date.now(),
              contents: {
                oldVote: value,
                newVote: index ? -1234567 : 1234567,
                reason: index === 2 ? "CREDIT_OVERSPENT" : null,
              },
            })),
          });
        }
      );
      const voters = page.getByRole("tabpanel", {
        name: "All votes",
        exact: true,
      });
      let pendingVoterHeight = 0;
      try {
        await page.goto(`${ROOT}/alpha?tab=votes&voteTab=all`);
        await expect(voters.getByRole("status")).toHaveText(
          "Loading decision…"
        );
        const selectedTab = page.getByRole("tab", {
          name: "All votes",
          exact: true,
        });
        await expect(selectedTab).toHaveCSS("font-weight", "500");
        await expect(selectedTab).toHaveCSS("height", "32px");
        await expect(selectedTab).toHaveCSS("border-radius", "9999px");
        await expect(selectedTab).toHaveCSS("border-bottom-width", "0px");
        await expect(selectedTab).toHaveCSS("font-size", "13px");
        await expect(
          page
            .getByRole("tab", { name: "All votes", exact: true })
            .locator("../../..")
        ).toHaveCSS("background-color", "rgb(19, 19, 22)");
        await expect(selectedTab).toHaveCSS("padding-left", "12px");
        await expect(
          page
            .getByRole("tab", { name: "All votes", exact: true })
            .locator("..")
        ).toHaveCSS("column-gap", "10px");
        const skeletons = voters.getByTestId("competition-voter-skeleton");
        await expect(skeletons).toHaveCount(6);
        await page.emulateMedia({ reducedMotion: "reduce" });
        await expect(skeletons.first()).toHaveCSS("animation-name", "none");
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("all-votes-loading.png"),
        });
        releaseVoters();
        await expect(
          voters.getByRole("link", { name: profiles[1]!.handle, exact: true })
        ).toBeVisible();
        await expect(skeletons).toHaveCount(1);
        pendingVoterHeight = (await skeletons.first().boundingBox())!.height;
        await expect(voters.getByRole("status")).toHaveCount(0);
      } finally {
        releaseVoters();
        releaseProfile();
      }
      await expect(
        voters.getByRole("link", { name: profiles[0]!.handle, exact: true })
      ).toBeVisible();
      const loadedVoterRow = voters
        .getByRole("link", {
          name: profiles[0]!.handle,
          exact: true,
        })
        .locator("../..");
      expect((await loadedVoterRow.boundingBox())!.height).toBe(
        pendingVoterHeight
      );
      await expect(
        voters.getByText("+123,456,789", { exact: true })
      ).toBeVisible();
      await expect(voters.getByText("-1,000", { exact: true })).toBeVisible();
      const totals = voters.getByText("123,456,789", { exact: true });
      await expect(totals).toBeInViewport();
      await expect(totals).toHaveCSS("font-weight", "600");
      await expect(totals).toHaveCSS("font-variant-numeric", "tabular-nums");
      await expect(voters.getByText("+123,456,789", { exact: true })).toHaveCSS(
        "font-variant-numeric",
        "tabular-nums"
      );
      await expect(voters.getByText("-1,000", { exact: true })).toHaveCSS(
        "font-variant-numeric",
        "tabular-nums"
      );
      const totalBox = await voters
        .getByText("1,000", { exact: true })
        .boundingBox();
      const totalLabelBox = await voters
        .getByText("TDH Total", { exact: true })
        .nth(1)
        .boundingBox();
      expect(totalBox).not.toBeNull();
      expect(totalLabelBox).not.toBeNull();
      expect(Math.abs(totalBox!.y - totalLabelBox!.y)).toBeLessThanOrEqual(2);
      expect(totalLabelBox!.x).toBeGreaterThan(totalBox!.x + totalBox!.width);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("all-votes-layout.png"),
        animations: "disabled",
      });

      const activity = page.getByRole("tabpanel", {
        name: "Activity",
        exact: true,
      });
      let pendingActivityHeight = 0;
      try {
        await page.getByRole("tab", { name: "Activity", exact: true }).click();
        await expect(activity.getByRole("status")).toHaveText(
          "Loading decision…"
        );
        const skeletons = activity.getByTestId("competition-activity-skeleton");
        await expect(skeletons).toHaveCount(6);
        await expect(skeletons.first()).toHaveCSS("animation-name", "none");
        pendingActivityHeight = (await skeletons.first().boundingBox())!.height;
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("activity-loading.png"),
        });
        if (!mobile) {
          for (const width of [640, 767, 768]) {
            await page.setViewportSize({ width, height: 1000 });
            await expect
              .poll(() =>
                skeletons
                  .first()
                  .evaluate(
                    (element) =>
                      getComputedStyle(element).gridTemplateColumns.split(" ")
                        .length
                  )
              )
              .toBe(width < 768 ? 2 : 4);
            await expectNoHorizontalOverflow(page);
            await page.screenshot({
              path: testInfo.outputPath(`activity-loading-${width}.png`),
            });
          }
          await page.setViewportSize({ width: 1728, height: 1000 });
        }
      } finally {
        releaseActivity();
      }
      const voter = activity
        .getByRole("link", { name: profiles[0]!.handle, exact: true })
        .first();
      const creator = activity
        .getByRole("link", { name: "long-drop-creator-handle", exact: true })
        .first();
      const viewDrop = activity
        .getByRole("button", { name: "View drop in chat", exact: true })
        .first();
      await expect(voter).toBeVisible();
      const activityRow = activity
        .getByRole("link", { name: profiles[0]!.handle, exact: true })
        .first()
        .locator("..");
      expect((await activityRow.boundingBox())!.height).toBe(
        pendingActivityHeight
      );
      await expect(activity.getByRole("status")).toHaveCount(0);
      await expect(
        page.getByRole("tab", { name: "Activity", exact: true })
      ).toHaveCSS("font-weight", "500");
      const activityAmount = activity.getByText("1,234,567 TDH", {
        exact: true,
      });
      await expect(activityAmount).toHaveCSS("font-weight", "600");
      await expect(activityAmount).toHaveCSS(
        "font-variant-numeric",
        "tabular-nums"
      );
      const timestamps = page
        .getByRole("tabpanel", { name: "Activity", exact: true })
        .locator("span.tw-font-medium.tw-normal-nums");
      await expect(timestamps.first()).toBeVisible();
      for (const timestamp of await timestamps.all()) {
        await expect(timestamp).toHaveCSS("font-weight", "400");
        await expect(timestamp).toHaveCSS("font-variant-numeric", "normal");
      }
      await expect(creator).toBeVisible();
      await expect(
        activity.getByText("System Adjustment", { exact: true })
      ).toBeVisible();
      const voterBox = await voter.boundingBox();
      const voteBox = await activity
        .getByText("1,234,567 TDH", { exact: true })
        .boundingBox();
      const creatorBox = await creator.boundingBox();
      const buttonBox = await viewDrop.boundingBox();
      expect(voterBox).not.toBeNull();
      expect(voteBox).not.toBeNull();
      expect(creatorBox).not.toBeNull();
      expect(buttonBox?.width).toBeGreaterThanOrEqual(40);
      expect(buttonBox?.height).toBeGreaterThanOrEqual(40);
      if (mobile) {
        expect(voteBox!.y).toBeGreaterThan(voterBox!.y + voterBox!.height);
        expect(creatorBox!.y).toBeGreaterThan(voteBox!.y + voteBox!.height);
      } else
        expect(
          Math.abs(
            creatorBox!.y +
              creatorBox!.height / 2 -
              voterBox!.y -
              voterBox!.height / 2
          )
        ).toBeLessThanOrEqual(1);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("activity-layout.png"),
        animations: "disabled",
      });
      if (!mobile) {
        for (const width of [639, 640, 767, 768]) {
          await page.setViewportSize({ width, height: 1000 });
          const responsiveVoter = await voter.boundingBox();
          const responsiveCreator = await creator.boundingBox();
          expect(responsiveVoter).not.toBeNull();
          expect(responsiveCreator).not.toBeNull();
          if (width < 768) {
            const responsiveVote = await activity
              .getByText("1,234,567 TDH", { exact: true })
              .boundingBox();
            expect(responsiveVote).not.toBeNull();
            expect(responsiveCreator!.y).toBeGreaterThan(
              responsiveVote!.y + responsiveVote!.height
            );
          } else {
            expect(
              Math.abs(
                responsiveCreator!.y +
                  responsiveCreator!.height / 2 -
                  responsiveVoter!.y -
                  responsiveVoter!.height / 2
              )
            ).toBeLessThanOrEqual(1);
          }
          await expectNoHorizontalOverflow(page);
          await page.screenshot({
            path: testInfo.outputPath(`activity-${width}.png`),
            animations: "disabled",
          });
        }
      }
      await viewDrop.focus();
      await expect(viewDrop).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(page).toHaveURL(new RegExp(`drop=${entryDropId("alpha")}`));
      expect(sandbox.requests).toHaveLength(0);
    });
  }

  test("keeps one vote snapshot while loading more and retries from the first page", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page, false, false);
    let replaced = false;
    const cursors: (string | null)[] = [];
    await page.route(
      "**/v3/waves/*/competitions/alpha/voters?**",
      async (route) => {
        const cursor = new URL(route.request().url()).searchParams.get(
          "cursor"
        );
        cursors.push(cursor);
        if (cursor) replaced = true;
        const firstHandle = replaced ? "new-list" : "old-list";
        const handle = cursor ? "other-page" : firstHandle;
        const amount = replaced ? 18 : 12;
        await route.fulfill({
          headers: {
            "access-control-expose-headers":
              "X-6529-Display, X-6529-Vote-Stamp",
            "x-6529-display": "completed",
            "x-6529-vote-stamp": `0x${"a".repeat(64)}:25:0x${"b".repeat(64)}:${(replaced ? "d" : "c").repeat(64)}`,
          },
          json: {
            data: [
              {
                profile_id: handle,
                voter: { id: handle, handle, pfp: null, primary_address: null },
                votes: amount,
                credit_spent: amount,
              },
            ],
            next_cursor: replaced ? null : "next",
            has_more: !replaced,
          },
        });
      }
    );
    await page.goto(`${ROOT}/alpha?tab=votes&voteTab=all`);
    const panel = page.getByRole("tabpanel", {
      name: "All votes",
      exact: true,
    });
    const link = (name: string) =>
      panel.getByRole("link", { name, exact: true });
    await expect(link("old-list")).toBeVisible();
    await expect(
      panel.getByText("Votes from a completed block can still change.")
    ).toBeVisible();
    const more = panel.getByRole("button", { name: "Load more", exact: true });
    await more.focus();
    await expect(more).toBeFocused();
    await more.press("Enter");
    const retry = panel.getByRole("button", { name: "Try again", exact: true });
    await expect(retry).toBeVisible();
    await expect(link("old-list")).toBeVisible();
    await expect(link("other-page")).toHaveCount(0);
    await expect(panel.getByRole("alert")).toBeVisible();
    await expect(
      panel.getByText(
        "Showing the previous list. Try again to refresh it from the start."
      )
    ).toBeVisible();
    await retry.focus();
    await expect(retry).toBeFocused();
    await retry.press("Enter");
    await expect(link("new-list")).toBeVisible();
    await expect(link("old-list")).toHaveCount(0);
    await expect(retry).toHaveCount(0);
    expect(cursors).toContain("next");
    expect(cursors.at(-1)).toBeNull();
    expect(sandbox.requests).toHaveLength(0);
  });

  test("loads voter profiles near the viewport and retries a failed profile in its row", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, false);
    const requestedProfiles: string[] = [];
    const voters = Array.from({ length: 50 }, (_, index) => ({
      profile_id: `nearby-voter-${index + 1}`,
      votes: 100000 + index,
      credit_spent: 100000 + index,
    }));
    await page.route("**/v3/waves/*/competitions/alpha/voters?**", (route) =>
      route.fulfill({ json: pageResult(voters) })
    );
    let failProfile = true;
    await page.route("**/identities/nearby-voter-*", (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
      requestedProfiles.push(id);
      if (id === "nearby-voter-4" && failProfile) {
        return route.fulfill({
          status: 429,
          headers: { "Retry-After": "1" },
          json: { error: "Rate limit exceeded" },
        });
      }
      return route.fulfill({
        json: { id, handle: id, pfp: null, primary_wallet: null },
      });
    });
    await page.goto(`${ROOT}/alpha?tab=votes&voteTab=all`);
    const panel = page.getByRole("tabpanel", {
      name: "All votes",
      exact: true,
    });
    await expect(
      panel.getByRole("link", { name: "nearby-voter-1", exact: true })
    ).toBeVisible();
    const failure = panel.getByRole("alert");
    await expect(failure).toContainText("Profile unavailable");
    await expect(failure).toContainText("100,003");
    await expect(panel).not.toContainText("This decision could not be loaded");
    const retry = failure.getByRole("button", {
      name: "Retry profile at rank 4",
    });
    await expect(retry).toHaveCSS("height", "32px");
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("voter-profile-retry.png"),
    });
    expect(requestedProfiles.length).toBeLessThan(25);
    expect(requestedProfiles).not.toContain("nearby-voter-50");

    failProfile = false;
    await retry.click();
    await expect(
      panel.getByRole("link", { name: "nearby-voter-4", exact: true })
    ).toBeVisible();
    await expect(failure).toHaveCount(0);
    expect(
      requestedProfiles.filter((id) => id === "nearby-voter-4")
    ).toHaveLength(2);
    await panel
      .getByTestId("competition-voter-skeleton")
      .last()
      .scrollIntoViewIfNeeded();
    await expect(
      panel.getByRole("link", { name: "nearby-voter-50", exact: true })
    ).toBeVisible();
    await expect(page).toHaveURL(new RegExp("tab=votes&voteTab=all"));
    expect(sandbox.requests).toHaveLength(0);
  });

  for (const legacy of [false, true]) {
    test(`fills the available width with ${legacy ? "legacy" : "native"} My Votes`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page);
      if (legacy) {
        await sandbox.legacyPrimary("alpha");
        const response = await page.request.get(
          `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
        );
        expect(response.ok()).toBe(true);
        const fixture = await response.json();
        await installArtworkCompetitionResources(
          page,
          WAVE,
          fixture.wave,
          () => [
            {
              ...fixture.drops[0],
              id: entryDropId("alpha"),
              drop_type: "SUBMISSION",
              title: "My voted artwork",
              submission_context: {
                status: "ACTIVE",
                has_metadata: false,
                voting: {
                  is_open: true,
                  total_votes_given: 100,
                  current_calculated_vote: 100,
                  predicted_final_vote: 120,
                  voters_count: 1,
                  place: 1,
                  context_profile_context: {
                    can_vote: true,
                    min: -1000,
                    max: 1000,
                    current: 100,
                  },
                },
              },
            },
          ]
        );
      }
      const selected = competition("alpha", "Parallel Alpha");
      selected.permissions.submit = false;
      await page.route("**/v3/waves/*/competitions/alpha", (route) =>
        route.fulfill({ json: selected })
      );
      await page.route("**/v3/waves/*/competitions/alpha/pauses?**", (route) =>
        route.fulfill({
          json: pageResult([{ start_time: Date.now() - 1000, end_time: null }]),
        })
      );
      if (testInfo.project.name === "web-desktop-chromium")
        await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto(`${ROOT}/alpha?tab=votes`);
      const panel = page.getByRole("tabpanel", {
        name: "My Votes",
        exact: true,
      });
      const row = panel.getByRole("article").first();
      await expect(row).toBeVisible();
      await expect(
        page.getByRole("tab", { name: "My Votes", exact: true })
      ).toHaveCSS("font-weight", "500");
      await expect(myVotesInput(row)).toHaveCSS(
        "font-variant-numeric",
        "tabular-nums"
      );
      for (const total of await page
        .getByRole("tabpanel", { name: "My Votes", exact: true })
        .getByRole("article")
        .first()
        .locator("span.tw-font-semibold.tw-tabular-nums")
        .all()) {
        await expect(total).toHaveCSS("font-weight", "600");
        await expect(total).toHaveCSS("font-variant-numeric", "tabular-nums");
      }
      const wavePane = page
        .getByRole("main")
        .locator("#my-stream-wave-tabpanel-my_votes");
      await expect(wavePane).toBeVisible();
      const pills = page
        .getByRole("tab", { name: "My Votes", exact: true })
        .locator("../../..");
      await expect(pills).toHaveCSS("padding-top", "6px");
      await expect(pills).toHaveCSS("padding-bottom", "6px");
      const submissionNotice = page.getByText(
        "Entries are currently closed or you are not eligible to submit.",
        { exact: true }
      );
      await expect(submissionNotice).toHaveCount(0);
      const pauseNotice = page.getByText(
        "Results are paused. Entries and voting continue within their configured periods.",
        { exact: true }
      );
      await expect(pauseNotice).toBeVisible();
      const pillBounds = (await pills.boundingBox())!;
      expect((await pauseNotice.boundingBox())!.y).toBeGreaterThanOrEqual(
        pillBounds.y + pillBounds.height
      );
      expect(
        Math.abs(
          (await pills.boundingBox())!.y - (await wavePane.boundingBox())!.y
        )
      ).toBeLessThanOrEqual(1);
      const available = await wavePane.evaluate((element) => {
        return {
          x: element.getBoundingClientRect().x,
          width: element.clientWidth,
        };
      });
      const bounds = (await row.boundingBox())!;
      expect(Math.abs(bounds.x - available.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(bounds.width - available.width)).toBeLessThanOrEqual(1);
      // The controls fill the row inside its 16px horizontal padding.
      const voteControls = panel
        .getByRole("article")
        .first()
        .locator("[data-vote-controls]");
      await expect(voteControls).toBeVisible();
      const controlsBounds = (await voteControls.boundingBox())!;
      if (testInfo.project.name === "web-mobile-chromium") {
        expect(Math.abs(controlsBounds.x - bounds.x - 16)).toBeLessThanOrEqual(
          1
        );
        expect(
          Math.abs(controlsBounds.width - bounds.width + 32)
        ).toBeLessThanOrEqual(1);
      } else {
        expect(controlsBounds.x).toBeGreaterThan(bounds.x + bounds.width / 2);
      }
      const selectAll = panel.getByRole("button", {
        name: "Select all",
        exact: true,
      });
      const resetVotes = panel.getByRole("button", {
        name: "Reset votes",
        exact: true,
      });
      await enterMyVotesSelection(panel);
      await expect(selectAll).toBeVisible();
      await expect(
        panel
          .getByRole("button", { name: "Select all", exact: true })
          .locator("span")
      ).toHaveCSS("font-weight", "500");
      await expect(resetVotes).toHaveCount(0);
      await page.mouse.move(0, 0);
      // My Votes keeps the bordered secondary surface; Create is now a ghost action.
      await expect(
        panel
          .getByRole("button", { name: "Select all", exact: true })
          .locator("span")
      ).toHaveCSS("background-color", "rgb(28, 28, 33)");
      await expect(
        panel
          .getByRole("button", { name: "Select all", exact: true })
          .locator("span")
      ).toHaveCSS("border-top-width", "1px");
      const selectionStyle = await selectAll.evaluate((button) => {
        const style = getComputedStyle(button.querySelector("span")!);
        return Object.fromEntries(
          [
            "height",
            "background-color",
            "border-color",
            "border-radius",
            "font-size",
            "font-weight",
            "padding-left",
            "padding-right",
            "color",
          ].map((property) => [property, style.getPropertyValue(property)])
        );
      });
      await selectAll.click();
      // Compare resting styles, not the hover state left by the selection click.
      await page.mouse.move(0, 0);
      for (const name of ["Deselect all", "Reset 1 vote"]) {
        const action = panel.getByRole("button", { name, exact: true });
        for (const [property, value] of Object.entries(selectionStyle)) {
          await expect(
            panel.getByRole("button", { name, exact: true }).locator("span")
          ).toHaveCSS(
            property,
            property === "font-weight" && name === "Reset 1 vote"
              ? "600"
              : value
          );
        }
        await expect(action).toHaveCSS(
          "height",
          testInfo.project.name === "web-mobile-chromium" ? "44px" : "32px"
        );
      }
      await expect(
        panel.getByRole("button", { name: "Deselect all", exact: true })
      ).toBeVisible();
      await expect(
        panel.getByRole("button", { name: "Reset 1 vote", exact: true })
      ).toBeEnabled();
      await page.keyboard.press("Tab");
      const createLabel =
        testInfo.project.name === "web-mobile-chromium"
          ? "More wave actions"
          : "Open create menu";
      for (const name of [createLabel, "Deselect all", "Reset 1 vote"]) {
        const action = page.getByRole("button", { name, exact: true });
        await action.focus();
        await expect(action).toBeFocused();
        const focusSurface =
          name === "More wave actions"
            ? action
            : page
                .getByRole("button", { name, exact: true })
                .locator("span")
                .first();
        await expect(focusSurface).toHaveCSS("outline-style", "solid");
        await expect(focusSurface).toHaveCSS("outline-width", "2px");
        await expect(focusSurface).toHaveCSS(
          "outline-color",
          name === "More wave actions"
            ? "rgb(82, 139, 255)"
            : "rgb(132, 173, 255)"
        );
      }
      await panel
        .getByRole("button", { name: "Deselect all", exact: true })
        .click();
      await expect(resetVotes).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("my-votes-full-width.png"),
      });
      if (!legacy && testInfo.project.name === "web-desktop-chromium") {
        await page.setViewportSize({ width: 320, height: 900 });
        for (const name of ["My Votes", "All votes", "Activity"]) {
          await expect(
            page.getByRole("tab", { name, exact: true })
          ).toBeInViewport({ ratio: 1 });
        }
        await expectNoHorizontalOverflow(page);
      }
      for (const name of ["All votes", "Activity"]) {
        await page.getByRole("tab", { name, exact: true }).click();
        await expect(
          page.getByRole("tabpanel", { name, exact: true })
        ).toBeVisible();
        await expect(submissionNotice).toHaveCount(0);
      }
      if (!legacy) {
        if (testInfo.project.name === "web-desktop-chromium")
          await page.setViewportSize({ width: 1920, height: 1080 });
        await page.goto(`${ROOT}/alpha?tab=leaderboard`);
        await expectNativeLeaderboardReady(page);
        await expect(submissionNotice).toHaveCount(0);
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath(
            "leaderboard-without-submission-notice.png"
          ),
        });
      }
      expect(sandbox.requests).toHaveLength(0);
    });
  }

  test("sorts complete My Votes pages, recovers errors and ignores a late previous order", async ({
    page,
  }, testInfo) => {
    const runtimeErrors: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /hydration|did not match|maximum update depth|too many re-renders/i.test(
          message.text()
        )
      )
        runtimeErrors.push(message.text());
    });
    const sandbox = await installCompetitionApi(page);
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
    );
    const fixture = await response.json();
    const artworks = Array.from({ length: 53 }, (_, index) => ({
      ...fixture.drops[0],
      id: `sorted-vote-${index}`,
      drop_type: "SUBMISSION",
      title: `Sorted artwork ${index}`,
    }));
    const resources = await installArtworkCompetitionResources(
      page,
      WAVE,
      fixture.wave,
      () => artworks
    );
    const orders: Record<string, typeof artworks> = {
      vote_amount: artworks,
      leaderboard: [artworks[52]!, ...artworks.slice(0, 52)],
      last_voted: [...artworks].reverse(),
    };
    const values = new Map(
      artworks.map((drop, index) => [drop.id, 53 - index])
    );
    const mutations: number[] = [];
    let releaseVote: (() => void) | undefined;
    await page.route(
      "**/v3/waves/*/competitions/alpha/credits/me**",
      (route) => {
        const entryId = new URL(route.request().url()).searchParams.get(
          "entry_id"
        );
        const drop = artworks.find(
          (item) => resources.entry(item.id).id === entryId
        );
        return route.fulfill({
          json: {
            competition_id: "alpha",
            profile_id: PROFILE,
            entry_id: entryId,
            credit_type: "TDH",
            credit_scope: "WAVE",
            available: 10000,
            spent: 1431,
            remaining: 8569,
            current_vote: drop ? values.get(drop.id) : 0,
            min_vote: -1000,
            max_vote: 1000,
          },
        });
      }
    );
    await page.route(
      "**/v3/waves/*/competitions/alpha/entries/*/votes/me",
      async (route) => {
        const entryId = new URL(route.request().url()).pathname
          .split("/")
          .at(-3);
        const drop = artworks.find(
          (item) => resources.entry(item.id).id === entryId
        )!;
        const { value } = route.request().postDataJSON() as { value: number };
        if (value !== 0)
          await new Promise<void>((resolve) => {
            releaseVote = resolve;
          });
        mutations.push(value);
        values.set(drop.id, value);
        orders["last_voted"] = [
          drop,
          ...orders["last_voted"]!.filter((item) => item !== drop),
        ];
        orders["vote_amount"] = [...artworks].sort(
          (a, b) => values.get(b.id)! - values.get(a.id)!
        );
        return route.fulfill({
          json: {
            competition_id: "alpha",
            profile_id: PROFILE,
            entry_id: entryId,
            credit_type: "TDH",
            credit_scope: "WAVE",
            available: 10000,
            spent: 1431,
            remaining: 8569,
            current_vote: value,
            min_vote: -1000,
            max_vote: 1000,
          },
        });
      }
    );
    const reads: { sort: string; cursor: string | null }[] = [];
    let holdRanking = true;
    let releaseRanking: (() => void) | undefined;
    let failRecent = true;
    await page.route(
      "**/v3/waves/*/competitions/alpha/votes/me?**",
      async (route) => {
        const url = new URL(route.request().url());
        const sort = url.searchParams.get("sort") ?? "vote_amount";
        const cursor = url.searchParams.get("cursor");
        reads.push({ sort, cursor });
        if (cursor && !cursor.startsWith(`${sort}:`)) {
          return route.fulfill({
            status: 400,
            json: { message: "Wrong sort cursor" },
          });
        }
        if (sort === "leaderboard" && holdRanking) {
          holdRanking = false;
          await new Promise<void>((resolve) => {
            releaseRanking = resolve;
          });
        }
        if (sort === "last_voted" && failRecent) {
          failRecent = false;
          return route.fulfill({
            status: 503,
            json: { message: "Temporary failure" },
          });
        }
        const start = cursor ? Number(cursor.split(":")[1]) : 0;
        const end = start + 50;
        const ordered = orders[sort]!.filter(
          (drop) => values.get(drop.id) !== 0
        );
        const items = ordered.slice(start, end);
        return route.fulfill({
          json: {
            data: items.map((drop) => ({
              entry_id: resources.entry(drop.id).id,
              drop_id: drop.id,
              value: values.get(drop.id),
              credit_spent: Math.abs(values.get(drop.id)!),
              entry_status: "ACTIVE",
            })),
            cards: items.map((drop) => ({
              ...resources.card(drop),
              vote_summary: {
                ...resources.card(drop).vote_summary,
                user_vote: values.get(drop.id),
                rank: orders["leaderboard"]!.indexOf(drop) + 1,
              },
            })),
            has_more: end < ordered.length,
            next_cursor: end < ordered.length ? `${sort}:${end}` : null,
          },
        });
      }
    );
    await page.goto(`${ROOT}/alpha?tab=votes`);
    const panel = page.getByRole("tabpanel", { name: "My Votes", exact: true });
    const sort = panel.getByRole("button", { name: /^Sort by:/ });
    const sortLabels: Record<string, string> = {
      vote_amount: "Your vote amount",
      leaderboard: "Leaderboard position",
      last_voted: "Last voted",
    };
    const isMobile = (page.viewportSize()?.width ?? 0) < 1024;
    const sortOptions = isMobile
      ? page.getByRole("dialog", { name: "Sort by", exact: true })
      : page.getByRole("menu");
    const selectSort = async (order: string) => {
      await sort.click();
      await sortOptions
        .getByRole(isMobile ? "button" : "menuitem", {
          name: sortLabels[order]!,
          exact: true,
        })
        .click();
      await expect(sortOptions).toHaveCount(0);
    };
    await expect(sort).toHaveAccessibleName("Sort by: Your vote amount");
    const readsBeforeSameSort = reads.length;
    for (let repeat = 0; repeat < 8; repeat++) await selectSort("vote_amount");
    expect(reads).toHaveLength(readsBeforeSameSort);
    const selectAll = panel.getByRole("button", {
      name: "Select all",
      exact: true,
    });
    const reset = panel.getByRole("button", { name: /^Reset / });
    await expect(reset).toHaveCount(0);
    await enterMyVotesSelection(panel);
    const sortBeforeSelection = (await sort.boundingBox())!;
    const selectBeforeSelection = (await selectAll.boundingBox())!;
    const firstCheckbox = panel
      .getByRole("article")
      .first()
      .getByRole("checkbox");
    await firstCheckbox.check();
    await expect(reset).toBeEnabled();
    const selectedCount = panel
      .getByRole("status")
      .filter({ hasText: "1 selected" });
    await expect(selectedCount).toHaveText("1 selected");
    const resetBounds = (await reset.boundingBox())!;
    const countBounds = (await selectedCount.boundingBox())!;
    expect(
      Math.abs(
        resetBounds.y +
          resetBounds.height / 2 -
          countBounds.y -
          countBounds.height / 2
      )
    ).toBeLessThanOrEqual(1);
    expect((await sort.boundingBox())!.x).toBe(sortBeforeSelection.x);
    expect((await sort.boundingBox())!.y).toBe(sortBeforeSelection.y);
    expect((await selectAll.boundingBox())!.x).toBe(selectBeforeSelection.x);
    expect((await selectAll.boundingBox())!.y).toBe(selectBeforeSelection.y);
    await page.screenshot({
      path: testInfo.outputPath("my-votes-reset-selected.png"),
      style: "nextjs-portal { display: none; }",
      animations: "disabled",
    });
    if ((page.viewportSize()?.width ?? 0) >= 1024) {
      const controls = await Promise.all([
        sort.boundingBox(),
        selectAll.boundingBox(),
        reset.boundingBox(),
      ]);
      expect(
        controls.every(
          (box) => box !== null && Math.abs(box.y - controls[0]!.y) < 1
        )
      ).toBe(true);
      expect(controls[0]!.height).toBe(32);
      await sort.click();
      const amountOption = sortOptions.getByRole("menuitem", {
        name: "Your vote amount",
        exact: true,
      });
      await amountOption.hover();
      await expect(amountOption).toHaveCSS("font-size", "14px");
      await expect(amountOption).toHaveCSS("box-shadow", "none");
      await page.screenshot({
        path: testInfo.outputPath("my-votes-sort-menu.png"),
        style: "nextjs-portal { display: none; }",
        animations: "disabled",
      });
      await page.keyboard.press("Home");
      await expect(amountOption).toHaveCSS("box-shadow", /2px/);
      await page.keyboard.press("Escape");
      await expect(sortOptions).toHaveCount(0);
    }
    await firstCheckbox.uncheck();
    await expect(reset).toHaveCount(0);
    await page.screenshot({
      path: testInfo.outputPath("my-votes-reset-unselected.png"),
      style: "nextjs-portal { display: none; }",
      animations: "disabled",
    });
    await sort.focus();
    await sort.press(isMobile ? "Enter" : "ArrowDown");
    await expect(
      sortOptions.getByRole(isMobile ? "button" : "menuitem", {
        name: "Your vote amount",
        exact: true,
      })
    ).toBeVisible();
    if (isMobile) {
      await expect(page.getByRole("menu")).toHaveCount(0);
      const option = sortOptions.getByRole("button", {
        name: "Your vote amount",
        exact: true,
      });
      expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({
        path: testInfo.outputPath("my-votes-sort-sheet.png"),
        style: "nextjs-portal { display: none; }",
        animations: "disabled",
      });
    }
    await page.keyboard.press("Escape");
    await expect(sortOptions).toHaveCount(0);
    await expect(sort).toBeFocused();
    await expect(panel.getByRole("article").first()).toHaveAccessibleName(
      "Sorted artwork 0"
    );
    if (isMobile) {
      await selectSort("leaderboard");
    } else {
      await sort.focus();
      await expect(sort).toBeFocused();
      await sort.press("ArrowDown");
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
    }
    await expect.poll(() => releaseRanking !== undefined).toBe(true);
    await expect(sort).toBeEnabled();
    await selectSort("last_voted");
    await expect(panel.getByRole("alert")).toBeVisible();
    await panel.getByRole("button", { name: "Try again", exact: true }).click();
    await expect(panel.getByRole("article").first()).toHaveAccessibleName(
      "Sorted artwork 52"
    );
    releaseRanking?.();
    await expect(sort).toHaveAccessibleName("Sort by: Last voted");
    for (const order of ["last_voted", "leaderboard", "vote_amount"]) {
      await selectSort(order);
      await expect(panel.getByRole("article").first()).toHaveAccessibleName(
        orders[order]![0]!.title
      );
      const more = panel.getByRole("button", {
        name: "Load more",
        exact: true,
      });
      if (await more.isVisible()) await more.scrollIntoViewIfNeeded();
      await expect(panel.getByRole("article")).toHaveCount(53);
      await expect(panel.getByRole("heading", { level: 3 })).toHaveText(
        orders[order]!.map((drop) => drop.title)
      );
      expect(reads).toContainEqual({ sort: order, cursor: `${order}:50` });
    }
    await sort.scrollIntoViewIfNeeded();
    await selectSort("leaderboard");
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("my-votes-sorting.png"),
    });
    await page.getByRole("tab", { name: "All votes", exact: true }).click();
    await page.getByRole("tab", { name: "My Votes", exact: true }).click();
    await expect(sort).toHaveAccessibleName("Sort by: Leaderboard position");
    await page.reload();
    await expect(sort).toHaveAccessibleName("Sort by: Leaderboard position");
    await expect(panel.getByRole("article").first()).toHaveAccessibleName(
      "Sorted artwork 52"
    );
    expect(sandbox.requests).toHaveLength(0);
    expect(mutations).toHaveLength(0);
    await selectSort("last_voted");
    const newest = panel.getByRole("article", {
      name: "Sorted artwork 52",
      exact: true,
    });
    const edited = panel.getByRole("article", {
      name: "Sorted artwork 51",
      exact: true,
    });
    await myVotesInput(newest).fill("4");
    await myVotesInput(edited).fill("99");
    await edited
      .getByRole("button", { name: "Save vote", exact: true })
      .click();
    await expect.poll(() => releaseVote !== undefined).toBe(true);
    await expect(sort).toBeDisabled();
    releaseVote?.();
    await expect(sort).toBeEnabled();
    await expect(panel.getByRole("article").first()).toHaveAccessibleName(
      "Sorted artwork 51"
    );
    await expect(myVotesInput(newest)).toHaveValue("4");
    await expect(sort).toHaveAccessibleName("Sort by: Last voted");
    await enterMyVotesSelection(panel);
    await edited.getByRole("checkbox").check();
    await selectSort("vote_amount");
    await expect(panel.getByRole("article").first()).toHaveAccessibleName(
      "Sorted artwork 51"
    );
    await expect(panel.getByRole("button", { name: /^Reset / })).toHaveCount(0);
    await edited.getByRole("checkbox").check();
    await panel
      .getByRole("button", { name: "Reset 1 vote", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Reset vote", exact: true })
      .click();
    await expect(edited).toHaveCount(0);
    await expect(reset).toHaveCount(0);
    await expect(sort).toHaveAccessibleName("Sort by: Your vote amount");
    expect(mutations).toEqual([99, 0]);
    if ((page.viewportSize()?.width ?? 0) < 1024) {
      await page.setViewportSize({ width: 320, height: 800 });
      await page.evaluate(() => {
        Object.defineProperty(navigator, "languages", {
          configurable: true,
          value: ["es-ES"],
        });
        globalThis.dispatchEvent(new Event("languagechange"));
      });
      const translatedSort = page.getByRole("button", {
        name: /^Ordenar por:/,
      });
      await translatedSort.click();
      const translatedSheet = page.getByRole("dialog", {
        name: "Ordenar por",
        exact: true,
      });
      await expect(
        translatedSheet.getByRole("heading", { name: "Ordenar por" })
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("my-votes-sort-sheet-narrow-es.png"),
        style: "nextjs-portal { display: none; }",
        animations: "disabled",
      });
      await translatedSheet
        .getByRole("button", {
          name: "Posición en la clasificación",
          exact: true,
        })
        .click();
      await expect(translatedSheet).toHaveCount(0);
      await expect(translatedSort).toHaveAccessibleName(
        "Ordenar por: Posición en la clasificación"
      );
      expect(
        (await translatedSort.boundingBox())!.height
      ).toBeGreaterThanOrEqual(44);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("my-votes-sorting-narrow-es.png"),
      });
    }
    expect(runtimeErrors).toEqual([]);
  });

  test("reuses fresh My Votes limits across sorts and refreshes them after voting", async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date());
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", 25);
    let creditReads = 0;
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.pathname.endsWith("/credits/me") &&
        url.searchParams.get("entry_id") === "entry-alpha"
      )
        creditReads++;
    });
    await page.goto(`${ROOT}/alpha?tab=votes`);
    const panel = page.getByRole("tabpanel", { name: "My Votes", exact: true });
    const vote = myVotesInput(panel);
    await expect(vote).toHaveValue("25");
    await expect(panel.getByText(/^Available in wave\s*75$/)).toBeVisible();
    expect(creditReads).toBe(1);
    const isMobile = (page.viewportSize()?.width ?? 0) < 1024;
    for (const label of [
      "Leaderboard position",
      "Last voted",
      "Your vote amount",
    ]) {
      await panel.getByRole("button", { name: /^Sort by:/ }).click();
      const options = isMobile
        ? page.getByRole("dialog", { name: "Sort by", exact: true })
        : page.getByRole("menu");
      await options
        .getByRole(isMobile ? "button" : "menuitem", {
          name: label,
          exact: true,
        })
        .click();
      await expect(options).toHaveCount(0);
      await expect(vote).toHaveValue("25");
      expect(creditReads).toBe(1);
    }
    expect(sandbox.requests).toHaveLength(0);
    await vote.fill("40");
    await panel.getByRole("button", { name: "Save vote", exact: true }).click();
    await expect.poll(() => creditReads).toBe(2);
    await expect(vote).toHaveValue("40");
    await expect(panel.getByText(/^Available in wave\s*60$/)).toBeVisible();
    expect(sandbox.requests).toHaveLength(1);
    expect(sandbox.requests[0]?.body["value"]).toBe(40);
  });

  test("loads My Votes cards without full drops and fetches more on scroll", async ({
    page,
  }) => {
    await installCompetitionApi(page);
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const artworks = Array.from({ length: 51 }, (_, index) => ({
      ...fixture.drops[0],
      id: `my-voted-drop-${index}`,
      drop_type: "SUBMISSION",
      title: `My voted artwork ${index}`,
      submission_context: {
        status: "ACTIVE",
        has_metadata: true,
        voting: {
          is_open: true,
          total_votes_given: 100,
          current_calculated_vote: 100,
          predicted_final_vote: 100,
          voters_count: 1,
          place: index + 1,
          context_profile_context: {
            can_vote: true,
            min: -1000,
            max: 1000,
            current: 1,
          },
        },
      },
    }));
    const resources = await installArtworkCompetitionResources(
      page,
      WAVE,
      fixture.wave,
      () => artworks
    );
    const listReads: URL[] = [];
    const budgetEntries = new Set<string>();
    const fullDropReads: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (
        url.pathname.endsWith("/credits/me") &&
        url.searchParams.has("entry_id")
      )
        budgetEntries.add(url.searchParams.get("entry_id")!);
      if (
        url.pathname === "/api/v2/drops" &&
        url.searchParams.get("ids")?.includes("my-voted-drop-")
      )
        fullDropReads.push(url.pathname);
      if (url.pathname.includes("/v2/drops/my-voted-drop-"))
        fullDropReads.push(url.pathname);
    });
    await page.route(
      "**/v3/waves/*/competitions/alpha/votes/me?**",
      (route) => {
        const url = new URL(route.request().url());
        listReads.push(url);
        const start = Number(url.searchParams.get("cursor") ?? 0);
        const end = start + Number(url.searchParams.get("limit") ?? 50);
        const items = artworks.slice(start, end);
        return route.fulfill({
          json: {
            data: items.map((drop) => ({
              entry_id: resources.entry(drop.id).id,
              drop_id: drop.id,
              value: 1,
              credit_spent: 1,
              entry_status: "ACTIVE",
            })),
            cards: items
              .filter((drop) => drop.id !== "my-voted-drop-9")
              .map(resources.card),
            has_more: end < artworks.length,
            next_cursor: end < artworks.length ? String(end) : null,
          },
        });
      }
    );
    await page.goto(`${ROOT}/alpha?tab=votes`);
    const panel = page.getByRole("tabpanel", { name: "My Votes", exact: true });
    await expect(panel.getByRole("article")).toHaveCount(50);
    await expect(myVotesInput(panel).first()).toBeVisible();
    expect(budgetEntries.size).toBeGreaterThan(0);
    expect(budgetEntries.size).toBeLessThan(50);
    expect(listReads[0]!.searchParams.get("include")).toBe("cards");
    expect(fullDropReads).toEqual([]);
    const unavailable = panel
      .getByRole("article")
      .filter({ hasText: "Preview unavailable" });
    await expect(unavailable).toHaveCount(1);
    await expect(
      unavailable.getByText("Your vote: 1", { exact: true })
    ).toBeVisible();
    await unavailable.scrollIntoViewIfNeeded();
    await expect(myVotesInput(unavailable)).toBeVisible();
    await panel
      .getByRole("button", { name: "Load more", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(panel.getByRole("article")).toHaveCount(51);
    expect(
      listReads.some((url) => url.searchParams.get("cursor") === "50")
    ).toBe(true);
    expect(fullDropReads).toEqual([]);
    await expectNoHorizontalOverflow(page);
  });

  for (const legacy of [false, true]) {
    test(`scrolls overflowing ${legacy ? "legacy" : "native"} Settings and vote Activity`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      if (legacy) await sandbox.legacyPrimary("alpha");
      const app = (testInfo.project.use.viewport?.width ?? 1280) < 640;
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const selected = competition("alpha", "Parallel Alpha");
      selected.permissions.administer = false;
      await page.route("**/v3/waves/*/competitions/alpha", (route) =>
        route.fulfill({
          json: {
            ...selected,
            participation: {
              ...selected.participation,
              terms: `${"Original artwork is required. ".repeat(160)}End of participation terms.`,
            },
          },
        })
      );
      await page.route(
        "**/v3/waves/*/competitions/alpha/activity?**",
        (route) =>
          route.fulfill({
            json: Array.from({ length: 30 }, (_, index) => ({
              id: `scroll-log-${index}`,
              action: "DROP_VOTE_EDIT",
              wave_id: WAVE,
              drop_id: entryDropId("alpha"),
              invoker: {
                id: PROFILE,
                handle: `scroll-voter-${index}`,
                pfp: null,
              },
              created_at: "2026-10-01T12:00:00Z",
              contents: { oldVote: 0, newVote: index + 1 },
            })),
          })
      );
      await page.goto(`${ROOT}/alpha?tab=rules`);
      const rules = page.getByRole("main").locator("#competition-alpha-rules");
      await expect(
        rules.getByRole("heading", { name: "Participation", exact: true })
      ).toBeVisible();
      await expectCompetitionScroll(
        page,
        page
          .getByRole("main")
          .locator("#competition-alpha-rules")
          .locator(".."),
        rules.getByRole("heading").last()
      );
      await page.screenshot({
        path: testInfo.outputPath("settings-scrolled.png"),
      });
      await page
        .getByRole(app ? "button" : "tab", { name: "Votes", exact: true })
        .click();
      await page.getByRole("tab", { name: "Activity", exact: true }).click();
      await expect(
        page.getByRole("tab", { name: "Activity", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      const activity = page.getByRole("tabpanel", {
        name: "Activity",
        exact: true,
      });
      const dropControls = activity.getByRole("button", {
        name: "View drop in chat",
        exact: true,
      });
      await expect(dropControls).toHaveCount(30);
      await expect(dropControls.first()).toBeVisible();
      await expectCompetitionScroll(
        page,
        page
          .getByRole("main")
          .locator("#competition-alpha-votes")
          .locator(".."),
        dropControls.last()
      );
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("activity-scrolled.png"),
      });
    });
  }
  test("keeps Edit Chat access behind a moving criterion editor", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Finger-driven phone navigation coverage."
    );
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    const sandbox = await installCompetitionApi(page, true);
    await page.goto(`/waves/${WAVE}?tab=chat`, {
      waitUntil: "domcontentloaded",
    });
    const information = await openWaveInformation(page);
    await information
      .getByRole("tab", { name: "Configuration", exact: true })
      .click();
    const trigger = information.getByRole("button", {
      name: "Edit Chat access",
      exact: true,
    });
    const configuration = information.getByRole("tab", {
      name: "Configuration",
      exact: true,
    });
    const openingAccess = await configuration.evaluateHandle((tab) => {
      const positions: number[] = [];
      let frame = 0;
      const sample = () => {
        const bounds = tab.getBoundingClientRect();
        positions.push(bounds.width > 0 ? bounds.x : Number.NaN);
        frame = requestAnimationFrame(sample);
      };
      frame = requestAnimationFrame(sample);
      return { positions, stop: () => cancelAnimationFrame(frame) };
    });
    const access = page.getByRole("dialog", {
      name: "Edit Chat access",
      exact: true,
    });
    try {
      await trigger.tap();
      await expect(access).toBeVisible();
      await expect
        .poll(async () =>
          Math.abs(
            (await access.getByTestId("mobile-dialog-header").boundingBox())!.x
          )
        )
        .toBeLessThan(1);
      const positions = await openingAccess.evaluate(
        (observer) => observer.positions
      );
      expect(positions.length).toBeGreaterThan(5);
      expect(positions.every((x) => Math.abs(x - positions[0]!) < 1)).toBe(
        true
      );
    } finally {
      await openingAccess.evaluate((observer) => observer.stop());
      await openingAccess.dispose();
    }
    const retainedAccess = page.getByRole("dialog", {
      name: "Edit Chat access",
      exact: true,
      includeHidden: true,
    });
    const parentHeader = retainedAccess.getByTestId("mobile-dialog-header");
    const retainedCriteria = retainedAccess.getByRole("button", {
      name: /^Identities/,
      includeHidden: true,
    });

    for (const name of ["Identities", "Level"]) {
      const criterion = access.getByRole("button", {
        name: new RegExp(`^${name}`),
      });
      const editor = page.getByRole("dialog", { name, exact: true });
      const editorHeader = editor.getByTestId("mobile-dialog-header");
      await expect
        .poll(async () => Math.abs((await parentHeader.boundingBox())!.x))
        .toBeLessThan(1);
      const opening = await parentHeader.evaluateHandle((parent) => {
        const frames: number[] = [];
        let frame = 0;
        const sample = () => {
          frames.push(parent.getBoundingClientRect().left);
          frame = requestAnimationFrame(sample);
        };
        frame = requestAnimationFrame(sample);
        return { frames, stop: () => cancelAnimationFrame(frame) };
      });
      try {
        await criterion.tap();
        await expect(editor).toBeVisible();
        await expect
          .poll(async () => Math.abs((await editorHeader.boundingBox())!.x))
          .toBeLessThan(1);
        const frames = await opening.evaluate((observer) => observer.frames);
        expect(frames.length).toBeGreaterThan(0);
        expect(Math.max(...frames.map(Math.abs))).toBeLessThan(1);
      } finally {
        await opening.evaluate((observer) => observer.stop());
        await opening.dispose();
      }

      await expect(access).toHaveCount(0);
      await expect(
        editor.getByRole("button", { name: "Save changes", exact: true })
      ).toBeInViewport({ ratio: 1 });
      if (name === "Level") {
        await editor
          .getByRole("button", { name: "View members", exact: true })
          .first()
          .tap();
        const members = page.getByRole("dialog", { name: "Who can chat" });
        await expect(members).toBeVisible();
        await members.getByRole("button", { name: "Back", exact: true }).tap();
        await expect(members).toHaveCount(0);
        await expect(editor).toBeVisible();
      }
      await swipeInformationBack(page, editor, 150, async () => {
        const box = await editorHeader.boundingBox();
        expect(box!.x).toBeCloseTo(150, 0);
        expect(Math.abs((await parentHeader.boundingBox())!.x)).toBeLessThan(1);
        await expect(retainedCriteria).toBeVisible();
      });
      await expect(editor).toHaveCount(0);
      await expect(access).toBeVisible();
      await expect(criterion).toBeFocused();
    }

    await access.getByRole("button", { name: /^Identities/ }).tap();
    const identities = page.getByRole("dialog", { name: "Identities" });
    await swipeInformationBack(page, identities, 45, async () => {
      await page.waitForTimeout(180);
    });
    await expect(identities).toBeVisible();
    await identities.getByRole("button", { name: "Back", exact: true }).tap();
    await expect(access).toBeVisible();
    const retainedConfiguration = page.getByRole("tab", {
      name: "Configuration",
      exact: true,
      includeHidden: true,
    });
    await swipeInformationBack(page, access, 150, async () => {
      expect((await parentHeader.boundingBox())!.x).toBeCloseTo(150, 0);
      await expect(retainedConfiguration).toBeVisible();
    });
    await expect(access).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await expect(access).toBeVisible();
    await page.goBack();
    await expect(access).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await trigger.tap();
    await access.getByRole("button", { name: /^Identities/ }).tap();
    await identities.getByRole("tab", { name: "Excluded", exact: true }).tap();
    await identities
      .getByLabel("Choose a CSV file of identities to exclude", { exact: true })
      .setInputFiles({
        name: "unsaved-identities.csv",
        mimeType: "text/csv",
        buffer: Buffer.from("0x0000000000000000000000000000000000000532"),
      });
    await identities.getByRole("button", { name: "Back", exact: true }).tap();
    await expect(access).toBeVisible();
    await page.goBack();
    const discard = page.getByRole("dialog", {
      name: "Discard changes?",
      exact: true,
    });
    await expect(discard.getByRole("heading")).toBeVisible();
    await discard.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(
      access.getByText(
        "1 explicitly included user and 1 explicitly excluded user",
        { exact: true }
      )
    ).toBeVisible();
    await page.goBack();
    await discard
      .getByRole("button", { name: "Discard changes", exact: true })
      .tap();
    await expect(access).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(sandbox.requests).toEqual([]);
  });

  test("slides the full-height Guidelines editor up and down over Configuration", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Phone sheet motion coverage."
    );
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    await installCompetitionApi(page, true);
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const information = await openWaveInformation(page);
    await information.getByRole("tab", { name: "Configuration" }).tap();
    const trigger = information.getByRole("button", {
      name: "Edit guidelines",
    });
    const configuration = page.getByRole("tab", {
      name: "Configuration",
      exact: true,
      includeHidden: true,
    });
    const opening = await configuration.evaluateHandle((tab) => {
      const positions: { x: number; y: number }[] = [];
      let frame = 0;
      const sample = () => {
        const editor = Array.from(
          document.querySelectorAll('[role="dialog"]')
        ).find(
          (dialog) =>
            dialog.querySelector("h2")?.textContent === "Edit guidelines"
        );
        const title = editor?.querySelector("h2")?.getBoundingClientRect();
        if (title && tab.getBoundingClientRect().width > 0) {
          positions.push({ x: title.x, y: title.y });
        }
        frame = requestAnimationFrame(sample);
      };
      frame = requestAnimationFrame(sample);
      return { positions, stop: () => cancelAnimationFrame(frame) };
    });
    const editor = page.getByRole("dialog", {
      name: "Edit guidelines",
      exact: true,
    });
    const input = editor.getByRole("textbox");
    try {
      await trigger.tap();
      await expect(input).toBeInViewport({ ratio: 1 });
      await expect
        .poll(async () =>
          Math.abs(
            (await editor.getByTestId("mobile-dialog-header").boundingBox())!.y
          )
        )
        .toBeLessThan(1);
      const positions = await opening.evaluate(
        (observer) => observer.positions
      );
      expect(positions.length).toBeGreaterThan(1);
      expect(
        Math.max(...positions.map(({ y }) => y)) -
          Math.min(...positions.map(({ y }) => y))
      ).toBeGreaterThan(30);
      expect(
        Math.max(...positions.map(({ x }) => x)) -
          Math.min(...positions.map(({ x }) => x))
      ).toBeLessThan(1);
    } finally {
      await opening.evaluate((observer) => observer.stop());
      await opening.dispose();
    }
    await expect(configuration).toBeVisible();
    const gap = await editor.evaluate((dialog) => {
      const header = dialog.querySelector(
        '[data-testid="mobile-dialog-header"]'
      );
      const label = dialog.querySelector("textarea")?.labels?.[0];
      if (!header || !label)
        throw new Error("Guidelines header or label missing");
      return (
        label.getBoundingClientRect().top -
        header.getBoundingClientRect().bottom
      );
    });
    expect(gap).toBeCloseTo(16, 0);
    await input.fill("A draft for this wave");
    await editor.getByRole("button", { name: "Close", exact: true }).tap();
    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await expect(
      discard.getByRole("heading", { name: "Discard changes?" })
    ).toBeVisible();
    await discard.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(discard).toHaveCount(0);
    await expect(input).toHaveValue("A draft for this wave");
    await page.goBack();
    await expect(discard.getByRole("heading")).toBeVisible();
    const retainedEditor = page.getByRole("dialog", {
      name: "Edit guidelines",
      exact: true,
      includeHidden: true,
    });
    const leaving = await retainedEditor
      .getByTestId("mobile-dialog-header")
      .evaluateHandle((header) => {
        const positions: { x: number; y: number }[] = [];
        let frame = 0;
        const sample = () => {
          if (header.isConnected) {
            const { x, y } = header.getBoundingClientRect();
            positions.push({ x, y });
          }
          frame = requestAnimationFrame(sample);
        };
        frame = requestAnimationFrame(sample);
        return { positions, stop: () => cancelAnimationFrame(frame) };
      });
    try {
      await discard
        .getByRole("button", { name: "Discard changes", exact: true })
        .tap();
      await expect(retainedEditor).toHaveCount(0);
      const positions = await leaving.evaluate(
        (observer) => observer.positions
      );
      expect(positions.length).toBeGreaterThan(1);
      expect(Math.max(...positions.map(({ y }) => y))).toBeGreaterThan(30);
      expect(Math.max(...positions.map(({ x }) => Math.abs(x)))).toBeLessThan(
        1
      );
      await expect(configuration).toBeVisible();
    } finally {
      await leaving.evaluate((observer) => observer.stop());
      await leaving.dispose();
    }
    await expect(trigger).toBeFocused();
  });

  test("reopens the compact Slow Mode editor after discarding a draft", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Phone sheet coverage."
    );
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    const sandbox = await installCompetitionApi(page, true);
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const information = await openWaveInformation(page);
    const configuration = information.getByRole("tab", {
      name: "Configuration",
      exact: true,
    });
    await configuration.tap();
    const trigger = information.getByRole("button", {
      name: "Edit slow mode",
      exact: true,
    });
    const editor = page.getByRole("dialog", {
      name: "Edit slow mode",
      exact: true,
    });
    const value = editor.getByRole("spinbutton", { name: "Slow mode value" });
    const close = editor.getByRole("button", { name: "Close", exact: true });

    await trigger.tap();
    await close.tap({ trial: true });
    const header = await editor
      .getByTestId("mobile-dialog-header")
      .boundingBox();
    expect(header!.y).toBeGreaterThan(160);
    const savedValue = await value.inputValue();
    const draftValue = String(Number(savedValue) + 1);
    await value.fill(draftValue);
    await close.tap();
    const discard = page.getByRole("dialog", { name: "Discard changes?" });
    await discard.getByRole("button", { name: "Cancel", exact: true }).tap();
    await expect(value).toHaveValue(draftValue);

    await page.goBack();
    await discard.getByRole("button", { name: "Discard changes" }).tap();
    await expect(
      page.getByRole("dialog", {
        name: "Edit slow mode",
        exact: true,
        includeHidden: true,
      })
    ).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.tap();
    await expect(value).toHaveValue(savedValue);
    await close.tap();
    await expect(configuration).toHaveAttribute("aria-selected", "true");
    expect(sandbox.requests).toEqual([]);
  });

  for (const surface of ["web", "ios", "android"] as const) {
    test(`keeps the parent information view stationary when returning from editors on ${surface}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone navigation motion coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      const sandbox = await installCompetitionApi(page, true);
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await openWaveInformation(page);
      const parentTitle = "About Local Composer Sandbox Wave";
      const sheet = page.getByRole("dialog", {
        name: parentTitle,
        exact: true,
      });
      const retainedParent = page.getByRole("dialog", {
        name: parentTitle,
        exact: true,
        includeHidden: true,
      });
      const access = page.getByRole("dialog", {
        name: "Edit Chat access",
        exact: true,
      });
      const rename = page.getByRole("dialog", {
        name: "Rename wave",
        exact: true,
      });
      for (const { trigger, dialog, tab } of [
        { trigger: "Edit wave name", dialog: rename, tab: "About" },
        { trigger: "Edit Chat access", dialog: access, tab: "Configuration" },
      ]) {
        await sheet.getByRole("tab", { name: tab, exact: true }).click();
        for (const method of ["swipe", "button"] as const) {
          await sheet
            .getByRole("button", { name: trigger, exact: true })
            .click();
          await expect(
            dialog.getByTestId("mobile-dialog-header")
          ).toBeVisible();
          const observer = await retainedParent.evaluateHandle(
            (dialog, title) => {
              const positions: number[] = [];
              let frame = 0;
              const sample = () => {
                const headerTitle = dialog.querySelector("header h2");
                const surface = dialog.querySelector(
                  "[data-mobile-navigation-view]"
                );
                if (headerTitle?.textContent === title && surface)
                  positions.push(surface.getBoundingClientRect().x);
                frame = requestAnimationFrame(sample);
              };
              frame = requestAnimationFrame(sample);
              return {
                stop: () => cancelAnimationFrame(frame),
                read: async () => {
                  for (let i = 0; i < 20; i++)
                    await new Promise<void>((resolve) =>
                      requestAnimationFrame(() => resolve())
                    );
                  return positions;
                },
              };
            },
            parentTitle
          );
          try {
            if (method === "swipe" && dialog === rename)
              await swipeVertically(
                page,
                dialog.getByTestId("mobile-dialog-header"),
                150
              );
            else if (method === "swipe")
              await swipeInformationBack(page, dialog);
            else
              await dialog
                .getByRole("button", {
                  name: dialog === rename ? "Close" : "Back",
                  exact: true,
                })
                .click();
            await expect(dialog).toHaveCount(0);
            const positions = await observer.evaluate((state) => state.read());
            expect(positions.length).toBeGreaterThan(5);
            expect(
              Math.max(...positions.map(Math.abs)),
              `${trigger} via ${method}: parent motion`
            ).toBeLessThanOrEqual(1);
            await expect(
              sheet.getByRole("tab", { name: tab, exact: true })
            ).toHaveAttribute("aria-selected", "true");
          } finally {
            await observer.evaluate((state) => state.stop());
            await observer.dispose();
          }
        }
      }
      if (surface === "android") {
        const trigger = sheet.getByRole("button", {
          name: "Edit Chat access",
          exact: true,
        });
        await trigger.tap();
        await expect(access).toBeVisible();
        await page.waitForFunction(() => {
          const runtime = globalThis as typeof globalThis & {
            __playwrightAppListeners?: string[];
          };
          return runtime.__playwrightAppListeners?.includes("backButton");
        });
        await page.evaluate(() =>
          globalThis.dispatchEvent(
            new CustomEvent("playwright:backButton", {
              detail: { canGoBack: true },
              cancelable: true,
            })
          )
        );
        await expect(access).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }
      expect(sandbox.requests).toEqual([]);
    });

    test(`catches and settles the wave-details spring without bounce on ${surface}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone spring trial."
      );
      const runtimeErrors: string[] = [];
      page.on("pageerror", (error) => runtimeErrors.push(error.message));
      page.on("console", (message) => {
        if (/hydration|hydrating|server rendered HTML/i.test(message.text()))
          runtimeErrors.push(message.text());
      });
      // The panel's spring runs on the page's frame clock, which Motion takes
      // when it loads: the clock goes in first, so the catch below can hold
      // time still. Until then time flows as usual.
      await page.clock.install();
      await installCompetitionApi(page);
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await page.goto(`/waves/${WAVE}?tab=chat`);
      const opener = page.getByRole("button", {
        name: "About Local Composer Sandbox Wave",
        exact: true,
      });
      await opener.waitFor();
      const capture = await page.evaluateHandle(() => {
        let active = true;
        const frames: Array<{ x: number; opacity: number; reduced: boolean }> =
          [];
        const tick = () => {
          const view = document.querySelector<HTMLElement>(
            "[data-wave-details-spring]"
          );
          if (view)
            frames.push({
              x: view.getBoundingClientRect().x,
              opacity: Number(getComputedStyle(view).opacity),
              reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
            });
          if (active) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        return {
          frames,
          stop: () => {
            active = false;
          },
        };
      });
      const session = await page.context().newCDPSession(page);
      // Catch the panel in flight with time held still: it opens one frame at
      // a time until it is mid-flight, and its box, the header and the touch
      // are read and sent on that frame, however slow the runner. Time runs
      // again once the finger holds the panel.
      await page.clock.pauseAt(Date.now() + 1_000);
      await opener.click();
      await expect
        .poll(
          async () => {
            await page.clock.runFor(16);
            return page.evaluate(() => {
              const x = document
                .querySelector("[data-wave-details-spring]")
                ?.getBoundingClientRect().x;
              return x !== undefined && x > 20 && x < innerWidth - 140;
            });
          },
          { intervals: [0] }
        )
        .toBe(true);
      const view = page
        .getByRole("dialog")
        .locator("[data-wave-details-spring]");
      const before = await view.boundingBox();
      const header = await page
        .getByTestId("mobile-dialog-header")
        .boundingBox();
      expect(before).not.toBeNull();
      expect(header).not.toBeNull();
      const x = before!.x + 85,
        y = header!.y + header!.height / 2;
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      const held = await view.evaluate(
        (element) => element.getBoundingClientRect().x
      );
      expect(held).toBeGreaterThan(1);
      await page.clock.resume();
      await page.waitForTimeout(120);
      expect(
        await view.evaluate((element) => element.getBoundingClientRect().x)
      ).toBeCloseTo(held, 0);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + 25, y }],
      });
      await expect
        .poll(() =>
          view.evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(held + 25, 0);
      // Holding the short drag makes its release slow: it must return, not close.
      await page.waitForTimeout(150);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect
        .poll(() =>
          view.evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(0, 0);
      const details = page.getByRole("dialog");
      await details.getByRole("button", { name: "Back", exact: true }).click();
      await expect(details).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await opener.click();
      await expect(view).toHaveCSS("opacity", "1");
      await details.getByRole("button", { name: "Back", exact: true }).click();
      await expect(details).toHaveCount(0);
      const frames = await capture.evaluate((value) => {
        value.stop();
        return value.frames;
      });
      const normal = frames.filter((frame) => !frame.reduced);
      const reduced = frames.filter((frame) => frame.reduced);
      expect(normal.some((frame) => frame.x > 10 && frame.x < 300)).toBe(true);
      expect(
        normal.every(
          (frame) =>
            frame.x >= -0.1 && frame.x <= page.viewportSize()!.width + 0.1
        )
      ).toBe(true);
      expect(reduced.length).toBeGreaterThan(1);
      expect(reduced.every((frame) => Math.abs(frame.x) < 0.1)).toBe(true);
      expect(
        reduced.some((frame) => frame.opacity > 0 && frame.opacity < 1)
      ).toBe(true);
      await capture.dispose();

      // Changing the OS preference while a finger holds the page must stop
      // movement immediately, and restoring it must not replay the entry.
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await opener.click();
      await expect
        .poll(() =>
          view.evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(0, 0);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: 85, y }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: 145, y }],
      });
      await expect
        .poll(() =>
          view.evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(60, 0);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect
        .poll(() =>
          view.evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(0, 0);
      await session.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.waitForTimeout(120);
      expect(
        await view.evaluate((element) => element.getBoundingClientRect().x)
      ).toBeCloseTo(0, 0);
      await details.getByRole("button", { name: "Back", exact: true }).click();
      await expect(details).toHaveCount(0);
      expect(runtimeErrors).toEqual([]);
      await session.detach();
    });

    test(`closes mobile ${surface} information back onto the selected Votes view`, async ({
      page,
    }, testInfo) => {
      // Desktop uses the sidebar; this scenario covers the mobile information modal.
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "The information overlay is specific to mobile web and app layouts."
      );
      // Owners now use the name to rename in-place. Retain the separate
      // name-link/history contract with a viewer who cannot edit the wave.
      await installCompetitionApi(page, false, false);
      const waveResponse = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
      );
      expect(waveResponse.ok()).toBe(true);
      const readOnlyWave = await waveResponse.json();
      readOnlyWave.author = {
        ...readOnlyWave.author,
        id: "00000000-0000-4000-8000-000000000999",
        handle: "sandbox-wave-author",
      };
      readOnlyWave.wave.authenticated_user_eligible_for_admin = false;
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: readOnlyWave })
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          testInfo.project.use.baseURL
        );
      const destination = `${ROOT}/beta?tab=votes&voteTab=activity`;
      await page.goto(destination);
      const activity = page.getByRole("tab", { name: "Activity", exact: true });
      await expect(activity).toHaveAttribute("aria-selected", "true", {
        timeout: 30000,
      });
      const opener = page.getByRole("button", {
        name: /^About Local Composer Sandbox Wave/,
      });
      await opener.click();
      const dialog = page
        .getByRole("dialog")
        .filter({ has: page.getByRole("tab", { name: "About", exact: true }) });
      await expect(dialog).toHaveAttribute("aria-modal", "true");
      await expect(
        dialog.getByRole("button", { name: "Edit wave name", exact: true })
      ).toHaveCount(0);
      await expect(dialog).toHaveAccessibleName(
        /^About Local Composer Sandbox Wave/
      );
      await expect(
        dialog.getByRole("button", { name: "Back", exact: true })
      ).toBeVisible();
      await expect(
        dialog.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
      await expect(page).toHaveURL(destination);
      await expectFullScreenInformationView(page, dialog);
      await page.screenshot({
        path: testInfo.outputPath("full-screen-wave-information.png"),
      });
      await dialog
        .getByRole("tab", { name: "Configuration", exact: true })
        .click();
      await expect(
        dialog.getByRole("heading", { name: "Chat", exact: true })
      ).toBeVisible();
      const content = page
        .getByRole("dialog")
        .locator(".tw-overflow-y-auto")
        .filter({
          has: page.getByRole("heading", { name: "Chat", exact: true }),
        })
        .last();
      await swipeVertically(page, content, -90);
      await expect
        .poll(() => content.evaluate((element) => element.scrollTop))
        .toBeGreaterThan(0);
      await expect(
        dialog.getByRole("button", { name: "Back", exact: true })
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("wave-information-mobile.png"),
        fullPage: true,
      });
      await page.goBack();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(destination);
      await expect(activity).toHaveAttribute("aria-selected", "true");
      await expect(opener).toBeFocused();
      await opener.click();
      await dialog.getByRole("button", { name: "Back", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(destination);
      await opener.click();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(opener).toBeFocused();
      await expect(activity).toHaveAttribute("aria-selected", "true");
      if (surface === "android") {
        await opener.click();
        await expect(dialog).toBeVisible();
        await page.waitForFunction(() => {
          const runtime = globalThis as typeof globalThis & {
            __playwrightAppListeners?: string[];
          };
          return runtime.__playwrightAppListeners?.includes("backButton");
        });
        await page.evaluate(() =>
          globalThis.dispatchEvent(
            new CustomEvent("playwright:backButton", {
              detail: { canGoBack: true },
              cancelable: true,
            })
          )
        );
        await expect(dialog).toHaveCount(0);
        await expect(page).toHaveURL(destination);
      }
      await opener.click();
      const header = dialog.getByTestId("mobile-dialog-header");
      await swipeVertically(page, header, 90);
      await expect(dialog).toBeVisible();
      await swipeInformationBack(page, dialog, 20);
      await expectFullScreenInformationView(page, dialog);
      await swipeInformationBack(page, dialog);
      await expect(dialog).toHaveCount(0);
      await expect(page).toHaveURL(destination);
      await expect(opener).toBeFocused();
      await expect(activity).toHaveAttribute("aria-selected", "true");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await opener.click();
      await expectFullScreenInformationView(page, dialog);
      await dialog.getByRole("button", { name: "Back", exact: true }).click();
      await expect(dialog).toHaveCount(0);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await opener.click();
      await dialog
        .getByRole("link", {
          name: "Local Composer Sandbox Wave",
          exact: true,
        })
        .click();
      await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
      await page.goBack();
      await expect(page).toHaveURL(destination);
      await expect(dialog).toHaveCount(0);
      await expect(activity).toHaveAttribute("aria-selected", "true");
      await page.goForward();
      await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
      await page.goBack();
      await expect(page).toHaveURL(destination);
      await expect(dialog).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });
  }
  test("centres a subwave parent and title beside its avatar without a description", async ({
    page,
    baseURL,
  }, testInfo) => {
    await installCompetitionApi(page);
    const response = await page.request.get(
      `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
    );
    expect(response.ok()).toBe(true);
    const wave = await response.json();
    // Match the reported joined subwave; Join availability is covered separately.
    wave.subscribed_actions = ["DROP_CREATED"];
    wave.parent_wave = {
      ...wave,
      id: PROFILE,
      name: "Parent wave",
      pfp: null,
      creator: wave.author,
      description_drop: { contents: null, media: [] },
    };
    wave.description_drop.parts = [];
    await page.route(`**/api/waves/${WAVE}`, (route) =>
      route.fulfill({ json: wave })
    );
    await page.goto(`/waves/${WAVE}`);
    const title = page.getByRole("button", {
      name: `About ${wave.name}`,
      exact: true,
    });
    const parent = page.getByRole("link", {
      name: "Subwave of Parent wave",
      exact: true,
    });
    for (const width of [320, 430, 651, 768, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(title).toBeVisible();
      await expect(parent).toHaveAttribute("href", `/waves/${PROFILE}`);
      await title.click({ trial: true });
      await parent.click({ trial: true });
      await expect
        .poll(() =>
          title.evaluate((element) => {
            const text = element.closest("h1")!.parentElement!.parentElement!;
            const avatar = text.parentElement!.firstElementChild!;
            const textBox = text.getBoundingClientRect();
            const avatarBox = avatar.getBoundingClientRect();
            return Math.abs(
              textBox.y +
                textBox.height / 2 -
                avatarBox.y -
                avatarBox.height / 2
            );
          })
        )
        .toBeLessThanOrEqual(1);
      for (const target of [parent, title]) {
        expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(24);
      }
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`subwave-header-${width}.png`),
      });
    }
  });

  test("keeps native wave identity compact without a description", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Native touch header layout."
    );
    await installCompetitionApi(page);
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
    );
    expect(response.ok()).toBe(true);
    const wave = await response.json();
    wave.parent_wave = {
      ...wave,
      id: PROFILE,
      name: "Follow the repository with an intentionally long parent wave name",
      pfp: null,
      creator: wave.author,
      description_drop: { contents: null, media: [] },
    };
    wave.description_drop.parts = [];
    await page.route(`**/api/waves/${WAVE}`, (route) =>
      route.fulfill({ json: wave })
    );
    await page.goto(`${ROOT}/beta?tab=votes`);
    const title = page.getByRole("button", {
      name: /^About Local Composer Sandbox Wave/,
    });
    const parent = page
      .getByRole("navigation", { name: "Wave hierarchy", exact: true })
      .first();
    for (const width of [320, 430, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(title).toBeVisible();
      await expect(parent).toBeVisible();
      await expect
        .poll(async () => {
          const parentBox = await parent.boundingBox();
          const titleBox = await title.boundingBox();
          if (!parentBox || !titleBox) return Number.POSITIVE_INFINITY;
          return Math.abs(titleBox.y - parentBox.y - parentBox.height);
        })
        .toBeLessThanOrEqual(1);
      await expect
        .poll(() =>
          title.evaluate((element) => element.getBoundingClientRect().height)
        )
        .toBe(width < 768 ? 44 : 24);
      if (width < 768) {
        const text = page
          .getByRole("button", { name: /^About Local Composer Sandbox Wave/ })
          .locator("span")
          .first();
        await expect(text).toHaveCSS("font-size", "14px");
        await expect(text).toHaveCSS("line-height", "18px");
        await expect(text).toHaveCSS("-webkit-line-clamp", "2");
        await expect
          .poll(() =>
            text.evaluate((element) => element.getBoundingClientRect().height)
          )
          .toBe(36);
      }
      await expect
        .poll(() =>
          parent.evaluate(
            (element) => element.scrollWidth - element.clientWidth
          )
        )
        .toBeLessThanOrEqual(1);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`compact-native-header-${width}.png`),
      });
    }
  });
  test("isolates parallel votes and content and preserves back, forward and shared chat", async ({
    page,
  }, testInfo) => {
    const consoleErrors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    const sandbox = await installCompetitionApi(page);
    const readPublicPreviewCount = async () => {
      const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
      const response = await page.request.get(
        `${origin}/__composer-sandbox/public-preview`
      );
      expect(response.ok()).toBe(true);
      return (await response.json()).reads as number;
    };
    await page.goto(ROOT);
    await dismissNextDevTools(page);
    await expectWaveSectionOffered(page, /^Decisions(?:\s+\d+\+?)?$/);
    await page.getByRole("link", { name: /Parallel Alpha/ }).click();
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("tab", { name: "Leaderboard", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await waveTabStrip(page)
      .getByRole("tab", { name: "Votes", exact: true })
      .click();
    const voteInput = myVotesInput(page);
    await expect(
      page.getByRole("button", {
        name: "Use an existing drop",
        exact: true,
        includeHidden: true,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: "End",
        exact: true,
        includeHidden: true,
      })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", {
        name: "Cancel decision",
        exact: true,
        includeHidden: true,
      })
    ).toHaveCount(0);
    await voteInput.fill("");
    await expect(voteInput).toHaveAttribute("aria-invalid", "true");
    await expect(voteInput).toHaveAccessibleDescription(
      /Enter a whole number between/
    );
    await voteInput.fill("25");
    await expect(voteInput).toHaveAttribute("aria-invalid", "false");
    await page.getByRole("button", { name: "Save vote", exact: true }).click();
    await expect(voteInput).toHaveValue("25");
    const savedVoteButton = page.getByRole("button", {
      name: "Save vote",
      exact: true,
    });
    await expect(savedVoteButton).toHaveCount(0);
    expect(sandbox.requests).toHaveLength(1);
    expect(sandbox.requests[0]?.path).toContain(
      "/alpha/entries/entry-alpha/votes/me"
    );
    expect(sandbox.requests[0]?.body).toMatchObject({
      config_version: 1,
      value: 25,
    });
    await selectWaveSection(page, /^Decisions(?:\s+\d+\+?)?$/);
    await page.getByRole("link", { name: /Parallel Beta/ }).click();
    await expect(
      page.getByRole("tab", { name: "Entries", exact: true })
    ).toHaveCount(0);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Leaderboard",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("heading", {
        name: /Local Composer Sandbox Wave/,
        level: 1,
      })
    ).toBeVisible({ timeout: 30000 });
    await expectWaveSectionOffered(page, /^Decisions(?:\s+\d+\+?)?$/);
    const backLink = (await phoneWaveMore(page).isVisible())
      ? phoneWaveMore(page)
      : waveSectionButton(page, /^Decisions(?:\s+\d+\+?)?$/, false);
    await backLink.scrollIntoViewIfNeeded();
    await expect(
      page.getByRole("button", { name: "Enter Beta", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Drop", exact: true })
    ).toHaveCount(0);
    const topNavigation = await backLink.evaluate((element) => {
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + 4);
      return {
        x: box.x,
        y: box.y,
        height: box.height,
        unobscured: hit?.closest("button") === element,
        hit: hit?.outerHTML.slice(0, 600),
      };
    });
    expect(topNavigation.unobscured, JSON.stringify(topNavigation)).toBe(true);
    await page.screenshot({
      path: testInfo.outputPath("native-competition-initial.png"),
      fullPage: true,
    });
    await writeFile(
      testInfo.outputPath("top-navigation.json"),
      JSON.stringify(topNavigation, null, 2)
    );
    await waveTabStrip(page)
      .getByRole("tab", { name: "Votes", exact: true })
      .click();
    await expect(myVotesInput(page)).toHaveValue("0");
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: /Withdraw entry|Disqualify entry/ })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("native-competition.png"),
      fullPage: true,
    });
    await expect(page).toHaveURL(/beta\?tab=votes$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/beta$/);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Leaderboard",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await expect(myVotesInput(page)).toHaveCount(0);
    await page.goForward();
    await expect(page).toHaveURL(/beta\?tab=votes$/);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Votes",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await expect(myVotesInput(page)).toHaveValue("0");
    expect(await readPublicPreviewCount()).toBe(0);
    await page.getByRole("tab", { name: "Chat", exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/waves/${WAVE}\\?tab=chat&competition=beta$`),
      {
        timeout: 30000,
      }
    );
    await expect(
      page.getByRole("link", {
        name: /^(?:New decision|Decision)$/,
        exact: true,
      })
    ).toHaveCount(0);
    expect(await readPublicPreviewCount()).toBe(0);
    await selectWaveSection(page, /^Decisions(?:\s+\d+\+?)?$/);
    await expect(
      selectedWaveSection(page, /^Decisions(?:\s*\d+\+?)?$/)
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Parallel Alpha/ })
    ).toBeVisible();
    await page.getByRole("tab", { name: "Chat", exact: true }).click();
    await page.goBack();
    await expect(
      page.getByRole("heading", {
        name: /Local Composer Sandbox Wave/,
        level: 1,
      })
    ).toBeVisible({ timeout: 30000 });
    await writeFile(
      testInfo.outputPath("console-errors.json"),
      JSON.stringify(consoleErrors, null, 2)
    );
    expect(
      consoleErrors.filter((error) =>
        /hydration|hydrated|cannot be a (?:child|descendant)/i.test(error)
      )
    ).toEqual([]);
    const documentResponse = await page.request.get(
      `/waves/${WAVE}?tab=chat&competition=beta`
    );
    expect(documentResponse.ok()).toBe(true);
    expect(await documentResponse.text()).toContain(
      `data-public-wave-feed="${WAVE}"`
    );
    expect(await readPublicPreviewCount()).toBe(1);
  });

  test("shows collaboration actors and named artwork in the standard notification header", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
    const response = await page.request.get(
      `${origin}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const pfp =
      "data:image/svg+xml;base64," +
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><rect width="28" height="28" fill="#9b7ec8"/></svg>'
      ).toString("base64");
    const notifications = ["INVITED", "ACCEPTED"].map((event, index) => ({
      id: 5000 - index,
      cause: "MEME_COLLABORATION",
      created_at: Date.now() - 3 * 60 * 60 * 1000,
      read_at: null,
      related_identity: {
        ...fixture.drops[0].author,
        id: `notification-actor-${index}`,
        handle: index === 0 ? "phoebeum" : "prxt0",
        pfp,
      },
      additional_context: {
        event_type: event,
        wave_id: WAVE,
        drop_id: entryDropId("alpha"),
        invitation_id: `invite-${index}`,
        artwork_name: "Test Cat",
      },
    }));
    await page.route("**/api/v2/notifications**", (route) => {
      const before = new URL(route.request().url()).searchParams.get(
        "id_less_than"
      );
      return route.fulfill({
        json: {
          unread_count: 2,
          notifications: notifications.filter(
            (item) => before === null || item.id < Number(before)
          ),
        },
      });
    });
    await page.goto("/notifications");
    for (const [handle, action, message] of [
      ["phoebeum", "Review invitation", "invited you to collaborate on"],
      ["prxt0", "View artwork", "accepted your collaboration invitation for"],
    ] as const) {
      const row = page
        .getByText(message, { exact: true })
        .locator("xpath=ancestor::div[3]");
      const actor = row.getByRole("link", { name: handle, exact: true });
      await expect(actor).toBeVisible();
      await expect(actor).toHaveAttribute("href", `/${handle}`);
      await expect(
        row.getByRole("img", { name: handle, exact: true })
      ).toBeVisible();
      await expect(row.getByText(message, { exact: true })).toBeVisible();
      const avatarBox = await row
        .getByRole("img", { name: handle, exact: true })
        .boundingBox();
      const textBox = await row
        .getByText(message, { exact: true })
        .locator("xpath=ancestor::div[1]")
        .boundingBox();
      expect(avatarBox).not.toBeNull();
      expect(textBox).not.toBeNull();
      expect(
        Math.abs(
          avatarBox!.y +
            avatarBox!.height / 2 -
            textBox!.y -
            textBox!.height / 2
        )
      ).toBeLessThanOrEqual(1);

      const artwork = row.getByRole("link", { name: "Test Cat", exact: true });
      await expect(artwork).toBeVisible();
      await expect(
        row.getByRole("link", { name: action, exact: true })
      ).toHaveCount(0);
      await expect(row.getByRole("link")).toHaveCount(2);
      const artworkHref = `/waves/${encodeURIComponent(WAVE)}?drop=${encodeURIComponent(entryDropId("alpha"))}`;
      await expect(artwork).toHaveAttribute("href", artworkHref);
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("collaboration-notifications.png"),
    });
  });

  test("shows returned voting credits after wins and author deletion without live drop previews", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const title = "Freedom To Transcend";
    const longTitle = "SubmissionWithAnUnbrokenName".repeat(8);
    const notifications = ["WIN", "AUTHOR_DELETED"].map((reason, index) => ({
      id: 6500 - index,
      cause: "VOTING_CREDITS_RETURNED",
      created_at: Date.now(),
      read_at: null,
      related_identity: null,
      related_drops: [],
      additional_context: {
        event_id: `release-${index}`,
        reason,
        wave_id: WAVE,
        competition_id: "alpha",
        competition_title: "The Memes - Main Stage",
        entry_id: "alpha-entry",
        drop_id: entryDropId("alpha"),
        submission_title: index === 0 ? title : longTitle,
        credit_type: "TDH",
        amount: 500,
        released_at: Date.now(),
      },
    }));
    await page.route("**/api/v2/notifications**", (route) => {
      const params = new URL(route.request().url()).searchParams;
      const before = params.get("id_less_than");
      const causes = params.get("cause")?.split(",");
      return route.fulfill({
        json: {
          unread_count: 2,
          notifications: notifications.filter(
            (item) =>
              (before === null || item.id < Number(before)) &&
              (!causes || causes.includes(item.cause))
          ),
        },
      });
    });
    await page.goto("/notifications");
    await expect(
      page.getByText("500 voting credits were returned to you.", {
        exact: false,
      })
    ).toHaveCount(2);
    const winner = page.getByRole("link", { name: title, exact: true });
    await expect(winner).toHaveAttribute(
      "href",
      `${ROOT}/alpha?entry=alpha-entry`
    );
    await expect(page.getByText(longTitle, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("link", { name: longTitle, exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: "The Memes - Main Stage", exact: true })
    ).toHaveCount(2);
    await expectNoHorizontalOverflow(page);
    await winner.focus();
    await expect(winner).toBeFocused();
    await page.screenshot({
      path: testInfo.outputPath("voting-credit-return-notifications.png"),
    });
  });

  test("aligns competition result notifications and wraps long titles", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const titles = [
      "The Memes - Main Stage",
      "CompetitionWithAnUnbrokenName".repeat(8),
    ];
    const notifications = titles.map((title, index) => ({
      id: 6000 - index,
      cause: "COMPETITION_LIFECYCLE",
      created_at: Date.now() - 3 * 60 * 60 * 1000,
      read_at: null,
      related_identity: null,
      related_drops: [],
      additional_context: {
        event_id: `results-${index}`,
        event_type: "COMPETITION_DECISION_COMPLETED",
        wave_id: WAVE,
        competition_id: "alpha",
        competition_title: title,
        ...(index === 0 ? { entry_id: "alpha-entry" } : {}),
      },
    }));
    await page.route("**/api/v2/notifications**", (route) => {
      const before = new URL(route.request().url()).searchParams.get(
        "id_less_than"
      );
      return route.fulfill({
        json: {
          unread_count: notifications.length,
          notifications: notifications.filter(
            (item) => before === null || item.id < Number(before)
          ),
        },
      });
    });
    await page.goto("/notifications");
    for (const [index, title] of titles.entries()) {
      const link = page.getByRole("link", { name: title, exact: true });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute(
        "href",
        `${ROOT}/alpha${index === 0 ? "?entry=alpha-entry" : ""}`
      );
      await link.scrollIntoViewIfNeeded();
      const layout = await link.evaluate((element) => {
        const content = element.parentElement!;
        const row = content.parentElement!;
        const icon = row.querySelector("svg")!;
        const iconBox = icon.getBoundingClientRect();
        const contentBox = content.getBoundingClientRect();
        const prefix = document.createRange();
        prefix.selectNodeContents(content.firstChild!);
        const prefixTop = prefix.getBoundingClientRect().top;
        const firstLinkTop = element.getClientRects()[0]!.top;
        return {
          text: content.textContent,
          links: row.querySelectorAll("a").length,
          iconHidden: icon.getAttribute("aria-hidden"),
          centered: Math.abs(
            iconBox.y +
              iconBox.height / 2 -
              contentBox.y -
              contentBox.height / 2
          ),
          separated: contentBox.left > iconBox.right,
          overflow: row.scrollWidth > row.clientWidth,
          wrapped: element.getClientRects().length > 1,
          sameLine: Math.abs(prefixTop - firstLinkTop) <= 1,
          fontSize: getComputedStyle(element).fontSize,
          bodyFontSize: getComputedStyle(content).fontSize,
          textDecoration: getComputedStyle(element).textDecorationLine,
        };
      });
      expect(layout.text).toContain(`Results are in for ${title}`);
      expect(layout.links).toBe(1);
      expect(layout.iconHidden).toBe("true");
      expect(layout.centered).toBeLessThanOrEqual(1);
      expect(layout.separated).toBe(true);
      expect(layout.overflow).toBe(false);
      expect(layout.fontSize).toBe(layout.bodyFontSize);
      expect(layout.textDecoration).toBe("none");
      if (index === 1) expect(layout.wrapped).toBe(true);
      if (index === 0 && page.viewportSize()!.width >= 1024)
        expect(layout.sameLine).toBe(true);
      await link.focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Shift+Tab");
      await expect(link).toBeFocused();
      await expect(link).toHaveCSS("outline-style", "solid");
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("competition-results-notifications.png"),
    });
  });

  test("keeps collaborator search, selected chips and disclosure usable", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
    const response = await page.request.get(
      `${origin}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    await installCollaborationDropFixture(page, () => ({
      wave: fixture.wave,
      drop: {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        submission_artist: "playwright",
        author: { ...fixture.drops[0].author, id: PROFILE },
        title: "Collaboration artwork",
      },
    }));
    let invitationsSent = false;
    await page.route(
      `**/drops/${entryDropId("alpha")}/collaborations`,
      (route) => {
        if (route.request().method() === "POST") {
          expect(route.request().postDataJSON()).toEqual({
            collaborator_ids: ["artist-c"],
          });
          invitationsSent = true;
        }
        return route.fulfill({
          json: {
            managed: true,
            can_invite: true,
            closed: false,
            artwork_hash: "a".repeat(64),
            terms_version: "b".repeat(64),
            acceptance_copy: "Acceptance is final.",
            terms: null,
            collaborators: [],
            invitations: [
              ...(invitationsSent
                ? [
                    {
                      id: "sent-invite",
                      profile: {
                        id: "artist-c",
                        handle: "artistC",
                        display: "artistC",
                        pfp: null,
                      },
                      status: "PENDING",
                    },
                  ]
                : []),
              {
                id: "existing-invite",
                profile: {
                  id: "artist-d",
                  handle: "artistD",
                  display: "artistD",
                  pfp: null,
                },
                status: "PENDING",
              },
            ],
          },
        });
      }
    );
    let releaseSearch!: () => void;
    const searchGate = new Promise<void>((resolve) => {
      releaseSearch = resolve;
    });
    await page.route("**/identities?**", async (route) => {
      await searchGate;
      return route.fulfill({
        json: [
          {
            id: "artist-c",
            handle: "artistC",
            display: "artistC",
            primary_wallet: "0x0000000000000000000000000000000000000003",
            consolidation_key: "0x0000000000000000000000000000000000000003",
            pfp: null,
          },
        ],
      });
    });
    await page.route("**/identities/artist-c", (route) =>
      route.fulfill({ json: { id: "artist-c", handle: "artistC", pfp: null } })
    );
    try {
      await page.goto(`${ROOT}/alpha?drop=${entryDropId("alpha")}`);
      await expect(
        page.getByRole("button", { name: "Close panel", exact: true })
      ).toBeVisible();
      const manage = page.getByRole("button", { name: /Manage collaborators/ });
      await expect(manage).toBeVisible({ timeout: 30000 });
      await expect(
        page.getByRole("dialog", { name: "Manage collaborators" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Add collaborators", exact: true })
      ).toHaveCount(0);
      await expect(manage).toHaveCSS("border-top-style", "solid");
      const summary = page
        .getByRole("button", { name: /Manage collaborators/ })
        .locator("xpath=ancestor::div[2]");
      const author = summary.getByRole("link", {
        name: fixture.drops[0].author.handle,
        exact: false,
      });
      const manageBox = await manage.boundingBox();
      const authorBox = await author.boundingBox();
      expect(manageBox).not.toBeNull();
      expect(authorBox).not.toBeNull();
      expect(Math.abs(manageBox!.x - authorBox!.x)).toBeLessThan(1);
      expect(manageBox!.height).toBeLessThanOrEqual(44);
      await manage.click();
      const manager = page.getByRole("dialog", {
        name: "Manage collaborators",
      });
      await expect(manager).toBeVisible();
      await expect(
        manager.getByText("@artistD", { exact: true })
      ).toBeVisible();
      const add = manager.getByRole("button", {
        name: "Add collaborators",
        exact: true,
      });
      await expect(add).toBeVisible();
      const search = page.getByRole("combobox", {
        name: "Invite a collaborating artist",
      });
      await expect(search).toHaveCount(0);
      await add.click();
      await search.fill("art");
      for (const offsetTop of [0, 40]) {
        await page.evaluate((offset) => {
          const viewport = globalThis.visualViewport!;
          Object.defineProperty(viewport, "height", {
            configurable: true,
            value: 320,
          });
          Object.defineProperty(viewport, "offsetTop", {
            configurable: true,
            value: offset,
          });
          viewport.dispatchEvent(new Event("resize"));
        }, offsetTop);
        await expect
          .poll(() =>
            manager
              .getByRole("button", { name: "Done", exact: true })
              .evaluate((element) => {
                const bounds = element.getBoundingClientRect();
                const viewport = globalThis.visualViewport!;
                return (
                  bounds.top >= viewport.offsetTop &&
                  bounds.bottom <= viewport.offsetTop + viewport.height
                );
              })
          )
          .toBe(true);
        await expect
          .poll(() =>
            manager
              .getByRole("button", {
                name: "Close collaborator management",
                exact: true,
              })
              .evaluate(
                (element) =>
                  element.getBoundingClientRect().top >=
                  globalThis.visualViewport!.offsetTop
              )
          )
          .toBe(true);
      }
      await page.evaluate(() => {
        const viewport = globalThis.visualViewport!;
        Reflect.deleteProperty(viewport, "height");
        Reflect.deleteProperty(viewport, "offsetTop");
        viewport.dispatchEvent(new Event("resize"));
      });
      await expect(
        page.getByRole("status").filter({ hasText: "Searching…" })
      ).toBeVisible();
      await expect(page.getByText("No results", { exact: true })).toHaveCount(
        0
      );
      releaseSearch();
      await page
        .getByRole("option")
        .filter({ hasText: "artistC" })
        .getByRole("button")
        .click();
      await expect(
        page.getByRole("button", { name: "Remove invitation for artistC" })
      ).toBeVisible();
      const fold = page.getByRole("button", {
        name: "Collaborators (1)",
        exact: true,
      });
      await fold.click();
      await expect(search).toHaveCount(0);
      await fold.click();
      await expect(page.getByText("@artistC", { exact: true })).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("collaborator-picker.png"),
      });
      await page
        .getByRole("button", { name: "Remove invitation for artistC" })
        .click();
      await expect(
        page.getByRole("button", { name: "Add collaborators", exact: true })
      ).toHaveAttribute("aria-expanded", "true");
      await search.fill("art");
      await page
        .getByRole("option")
        .filter({ hasText: "artistC" })
        .getByRole("button")
        .click();
      await manager
        .getByRole("button", {
          name: "Send collaborator invitations",
          exact: true,
        })
        .click();
      const toastMessage = page.getByText("Collaborator invitations sent.", {
        exact: true,
      });
      await expect(toastMessage).toBeVisible();
      await expect(manager).toBeVisible();
      const toastLayer = await toastMessage.evaluate((element) => {
        let layer = 0;
        for (
          let node: Element | null = element;
          node;
          node = node.parentElement
        ) {
          const value = Number.parseInt(getComputedStyle(node).zIndex, 10);
          if (Number.isFinite(value)) layer = Math.max(layer, value);
        }
        return layer;
      });
      const dialogLayer = await manager.evaluate((element) =>
        Number.parseInt(getComputedStyle(element).zIndex, 10)
      );
      expect(toastLayer).toBeGreaterThan(dialogLayer);
      await expect(
        manager.getByText("@artistC", { exact: true })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(manager).toHaveCount(0);
      await expect(manage).toBeFocused();
      await manage.click();
      await expect(manager).toBeVisible();
      await manager.getByRole("button", { name: "Done", exact: true }).click();
      await expect(manager).toHaveCount(0);
      await expect(manage).toBeFocused();
    } finally {
      releaseSearch();
    }
  });

  async function expectCollaboratorLayout(
    author: Locator,
    label: Locator,
    credits: Locator,
    isMobile: boolean
  ) {
    await expect(credits).toBeVisible();
    const labelBox = (await label.boundingBox())!;
    const authorBox = (await author.boundingBox())!;
    expect(labelBox.x).toBeCloseTo(authorBox.x, 0);
    expect(labelBox.y).toBeGreaterThanOrEqual(authorBox.y + authorBox.height);
    const creditsBox = (await credits.boundingBox())!;
    if (isMobile) {
      expect(creditsBox.y).toBeGreaterThanOrEqual(labelBox.y + labelBox.height);
    } else {
      expect(creditsBox.y).toBeCloseTo(labelBox.y, 0);
    }
  }

  test("aligns collaborator credits under the artist on Main Stage leaderboard cards", async ({
    page,
    isMobile,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
    const response = await page.request.get(
      `${origin}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const source = fixture.drops[0];
    const collaborators = ["artistOne", "artistTwo", "artistThree"].map(
      (handle) => ({
        id: handle.toLowerCase(),
        handle,
        display: handle,
        pfp: null,
      })
    );
    for (const profile of collaborators) {
      await page.route(`**/identities/${profile.id}`, (route) =>
        route.fulfill({
          json: {
            ...source.author,
            ...profile,
            level: 21,
            badges: { artist_of_memes: 1 },
          },
        })
      );
    }
    const drops = [3, 0, 1, 2].map((count, index) => ({
      ...source,
      id: `00000000-0000-4000-8000-00000000960${index}`,
      title: `Artwork ${index}`,
      drop_type: ApiDropMainType.Submission,
      collaborators: collaborators.slice(0, count),
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        voting: {
          is_open: true,
          total_votes_given: 100,
          current_calculated_vote: 100,
          predicted_final_vote: 100,
          voters_count: 1,
          place: index + 1,
          context_profile_context: { can_vote: false, current: 0 },
        },
      },
    }));
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      { ...fixture.wave, id: MEMES_WAVE },
      () => drops
    );
    await page.setViewportSize({ width: isMobile ? 390 : 1680, height: 900 });
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    await page.getByRole("tab", { name: "List view", exact: true }).click();
    const board = page.getByRole("list", { name: "Leaderboard drops" });
    const credits = board.getByRole("list", { name: "Collaborators" });
    await expect(credits).toHaveCount(3);
    for (const [index, count] of [3, 1, 2].entries()) {
      const list = credits.nth(index);
      await expect(list.getByRole("link")).toHaveCount(count);
      await expect(list.getByText("21", { exact: true })).toHaveCount(count);
      await expect(list.getByRole("button")).toHaveCount(count);
    }
    await expectCollaboratorLayout(
      board.getByText("playwright", { exact: true }).first(),
      board.getByText("Collaborators:", { exact: true }).first(),
      credits.first(),
      isMobile
    );
    const first = credits.first().getByRole("link", { name: "artistOne" });
    await expect(first).toHaveAttribute("href", "/artistOne");
    for (const link of await credits.first().getByRole("link").all()) {
      expect((await link.boundingBox())!.height).toBeLessThanOrEqual(24);
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("leaderboard-credits.png"),
      scale: "css",
    });
  });

  test("reviews collaborator consent in a modal and displays accepted credit once", async ({
    page,
    isMobile,
  }, testInfo) => {
    await installCompetitionApi(page);
    const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
    const response = await page.request.get(
      `${origin}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const profile = {
      id: PROFILE,
      handle: "playwright",
      display: "playwright",
      pfp: null,
    };
    await page.route(`**/identities/${PROFILE.toLowerCase()}`, (route) =>
      route.fulfill({
        json: {
          ...fixture.drops[0].author,
          id: PROFILE,
          handle: "playwright",
          level: 21,
        },
      })
    );
    let accepted = false;
    await installCollaborationDropFixture(page, () => ({
      wave: fixture.wave,
      drop: {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        drop_type: ApiDropMainType.Submission,
        author: {
          ...fixture.drops[0].author,
          id: "other-artist",
          handle: "otherArtist",
        },
        title: "Collaboration artwork",
        collaborators: accepted ? [profile] : [],
      },
    }));
    const state = () => ({
      managed: true,
      can_invite: false,
      closed: false,
      artwork_hash: "a".repeat(64),
      terms_version: "b".repeat(64),
      acceptance_copy:
        "Acceptance is final and admins control final mint credits.",
      artwork: {
        name: "Collaboration artwork",
        description: "The saved artwork description for invitation review.",
        image_url: "https://images.example.com/artwork.jpg",
        animation_url: null,
      },
      terms: `The submission and minting terms for this artwork.

${"Additional terms for review.\n\n".repeat(30)}End of submission terms.`,
      collaborators: accepted ? [profile] : [],
      invitations: [
        { id: "invite", profile, status: accepted ? "ACCEPTED" : "PENDING" },
      ],
    });
    await page.route(
      `**/drops/${entryDropId("alpha")}/collaborations`,
      (route) => route.fulfill({ json: state() })
    );
    await page.route(
      `**/drops/${entryDropId("alpha")}/collaborations/invite/response`,
      (route) => {
        expect(route.request().method()).toBe("POST");
        expect(route.request().postDataJSON()).toEqual({
          action: "ACCEPT",
          artist_name: "Playwright Artist",
          artwork_hash: "a".repeat(64),
          terms_version: "b".repeat(64),
        });
        accepted = true;
        return route.fulfill({ json: state() });
      }
    );
    await page.goto(`${ROOT}/alpha?drop=${entryDropId("alpha")}`);
    await expect(
      page.getByRole("button", { name: "Close panel", exact: true })
    ).toBeVisible();
    const review = page.getByRole("button", {
      name: "Review invitation",
      exact: true,
    });
    await expect(review).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByText("The submission and minting terms for this artwork.", {
        exact: true,
      })
    ).toHaveCount(0);
    await review.click();
    const dialog = page.getByRole("dialog", { name: "Review invitation" });
    await expect(dialog).toBeVisible();
    const accept = dialog.getByRole("button", {
      name: "Accept collaboration",
      exact: true,
    });
    await expect(accept).toBeDisabled();
    await expect(
      dialog.getByText("The submission and minting terms for this artwork.", {
        exact: true,
      })
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(review).toBeFocused();
    await review.click();
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    const artistName = dialog.getByRole("textbox", {
      name: "Artist credit name",
      exact: true,
    });
    await expect(artistName).toHaveValue("playwright");
    const panelWidth = await dialog
      .getByRole("heading", { name: "Review invitation", exact: true })
      .evaluate(
        (heading) =>
          heading.parentElement!.parentElement!.getBoundingClientRect().width
      );
    const viewport = page.viewportSize()!;
    expect(panelWidth).toBeGreaterThanOrEqual(
      Math.min(1280, viewport.width - 32) - 2
    );
    const checkboxBefore = await dialog.getByRole("checkbox").boundingBox();
    const nameBefore = await artistName.boundingBox();
    const reviewContents = dialog.getByRole("region", {
      name: "Artwork and terms",
      exact: true,
    });
    const contentsBox = await reviewContents.boundingBox();
    expect(contentsBox).not.toBeNull();
    expect(contentsBox!.height).toBeGreaterThan(viewport.height * 0.4);
    expect(
      await reviewContents.evaluate(
        (element) =>
          [...element.querySelectorAll<HTMLElement>("*")].filter(
            (child) =>
              /auto|scroll/.test(getComputedStyle(child).overflowY) &&
              child.scrollHeight > child.clientHeight
          ).length
      )
    ).toBe(0);
    await reviewContents.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(
      dialog.getByText("End of submission terms.", { exact: true })
    ).toBeInViewport();
    await expect(
      dialog.getByRole("heading", {
        name: "Collaboration artwork",
        exact: true,
      })
    ).not.toBeInViewport();
    const checkboxAfter = await dialog.getByRole("checkbox").boundingBox();
    const nameAfter = await artistName.boundingBox();
    expect(checkboxBefore).not.toBeNull();
    expect(checkboxAfter).not.toBeNull();
    expect(nameBefore).not.toBeNull();
    expect(nameAfter).not.toBeNull();
    expect(Math.abs(checkboxBefore!.y - checkboxAfter!.y)).toBeLessThanOrEqual(
      1
    );
    expect(Math.abs(nameBefore!.y - nameAfter!.y)).toBeLessThanOrEqual(1);
    expect(checkboxAfter!.y + checkboxAfter!.height).toBeLessThanOrEqual(
      viewport.height
    );

    // Short phones/landscape use one body-and-footer scroller, preserving the header.
    for (const size of [
      { width: 320, height: 480 },
      { width: viewport.width, height: 320 },
    ]) {
      await page.setViewportSize(size);
      await expect
        .poll(() =>
          reviewContents.evaluate((element) => ({
            bodyOverflow: getComputedStyle(element).overflowY,
            layoutOverflow: getComputedStyle(element.parentElement!).overflowY,
          }))
        )
        .toEqual({ bodyOverflow: "visible", layoutOverflow: "auto" });
      await artistName.scrollIntoViewIfNeeded();
      await expect(artistName).toBeInViewport({ ratio: 1 });
      await dialog.getByRole("checkbox").scrollIntoViewIfNeeded();
      await expect(dialog.getByRole("checkbox")).toBeInViewport({ ratio: 1 });
      await accept.scrollIntoViewIfNeeded();
      await expect(accept).toBeInViewport({ ratio: 1 });
      await expect(
        dialog.getByRole("button", {
          name: "Close invitation review",
          exact: true,
        })
      ).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(
          `collaboration-review-${size.width}-${size.height}.png`
        ),
      });
    }
    await page.setViewportSize(viewport);

    // Simulate browser and native keyboard heights without claiming physical-device coverage.
    for (const keyboard of ["browser", "native"] as const) {
      await artistName.focus();
      await page.evaluate((mode) => {
        const visual = globalThis.visualViewport!;
        if (mode === "native") {
          document.documentElement.style.setProperty(
            "--native-keyboard-inset-bottom",
            `${globalThis.innerHeight - 300}px`
          );
        } else {
          Object.defineProperty(visual, "height", {
            configurable: true,
            value: 300,
          });
          Object.defineProperty(visual, "offsetTop", {
            configurable: true,
            value: 12,
          });
          visual.dispatchEvent(new Event("resize"));
        }
      }, keyboard);
      await expect(artistName).toBeFocused();
      await expect
        .poll(() =>
          artistName.evaluate((element) => {
            let scroller = element.parentElement;
            while (
              scroller &&
              !/auto|scroll/.test(getComputedStyle(scroller).overflowY)
            )
              scroller = scroller.parentElement;
            if (!scroller)
              throw new Error("Invitation review scroller missing");
            const field = element.getBoundingClientRect();
            const visible = scroller.getBoundingClientRect();
            return field.top >= visible.top && field.bottom <= visible.bottom;
          })
        )
        .toBe(true);
      await expect(artistName).toHaveValue("playwright");
      await expect(dialog.getByRole("checkbox")).not.toBeChecked();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(
          `collaboration-review-${keyboard}-keyboard.png`
        ),
      });
      await artistName.evaluate((element) => element.blur());
      await page.evaluate(() => {
        document.documentElement.style.removeProperty(
          "--native-keyboard-inset-bottom"
        );
        const visual = globalThis.visualViewport!;
        Reflect.deleteProperty(visual, "height");
        Reflect.deleteProperty(visual, "offsetTop");
        visual.dispatchEvent(new Event("resize"));
      });
    }

    await artistName.fill("   ");
    await dialog.getByRole("checkbox").check();
    await expect(accept).toBeDisabled();
    await artistName.fill("Playwright Artist");
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await dialog.getByRole("checkbox").check();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("collaboration-review-modal.png"),
    });
    await accept.click();
    await expect(dialog).toHaveCount(0);
    const credits = page.getByRole("list", {
      name: "Collaborators",
      exact: true,
    });
    await expect(
      credits.getByRole("link", { name: "playwright", exact: true })
    ).toHaveCount(1);
    await expect(review).toHaveCount(0);
    await expect(credits.getByText("21", { exact: true })).toBeVisible();
    await expectCollaboratorLayout(
      page.getByRole("link", { name: /^otherArtist/ }).getByText("otherArtist"),
      page.getByText("Collaborators:", { exact: true }),
      credits,
      isMobile
    );
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("accepted-collaborator-profile.png"),
    });
  });

  test("prepares the first My Votes explanation without a loading layout jump", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", 25);
    let moderationReads = 0;
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(
      "**/content-moderation/profiles/*/status",
      async (route) => {
        moderationReads += 1;
        await gate;
        await route.fulfill({
          json: { profile_id: PROFILE, status: "ACTIVE" },
        });
      }
    );
    try {
      await page.goto(ROOT + "/alpha?tab=votes");
      const explain = page.getByRole("button", {
        name: "Explain vote",
        exact: true,
      });
      await expect(explain).toBeEnabled();
      await expect.poll(() => moderationReads).toBe(1);
      await expect(
        page.getByRole("textbox", { name: "Post a reply", exact: true })
      ).toHaveCount(0);
      const response = page.waitForResponse(
        (response) =>
          response.url().includes("/content-moderation/profiles/") &&
          response.url().endsWith("/status")
      );
      release();
      await (await response).finished();
      const firstOpening = page.evaluate(
        () =>
          new Promise<{ height: number; loading: boolean; text: string }[]>(
            (resolve) => {
              const frames: {
                height: number;
                loading: boolean;
                text: string;
              }[] = [];
              const sample = () => {
                const description = [...document.querySelectorAll("p")].find(
                  (element) =>
                    element.textContent ===
                    "Post a public reply in the wave about your saved vote."
                );
                const region = description?.parentElement;
                frames.push({
                  height: region?.getBoundingClientRect().height ?? 0,
                  loading: !!region?.querySelector(
                    '[data-testid="posting-access-skeleton"]'
                  ),
                  text:
                    region?.querySelector('[contenteditable="true"]')
                      ?.textContent ?? "",
                });
                if (frames.length < 20) requestAnimationFrame(sample);
                else resolve(frames);
              };
              const start = (event: MouseEvent) => {
                if (
                  !(event.target instanceof Element) ||
                  event.target.closest("button")?.textContent?.trim() !==
                    "Explain vote"
                )
                  return;
                document.removeEventListener("click", start, true);
                requestAnimationFrame(sample);
              };
              document.addEventListener("click", start, true);
            }
          )
      );
      await explain.click();
      const frames = (await firstOpening).filter((frame) => frame.height > 0);
      expect(frames.length).toBeGreaterThan(0);
      expect(
        frames.every(
          (frame) => !frame.loading && frame.text.includes("Vote rationale")
        )
      ).toBe(true);
      const heights = frames.map((frame) => frame.height);
      expect(Math.max(...heights) - Math.min(...heights)).toBeLessThanOrEqual(
        1
      );
      const rationale = page.getByRole("paragraph").filter({
        hasText: "Post a public reply in the wave about your saved vote.",
      });
      const firstHeight = await rationale.evaluate(
        (element) => element.parentElement!.getBoundingClientRect().height
      );
      await page
        .getByRole("button", { name: "Cancel reply", exact: true })
        .click();
      await explain.click();
      await expect(
        page.getByRole("textbox", { name: "Post a reply", exact: true })
      ).toBeEditable();
      const second = await rationale.evaluate(
        (element) => element.parentElement!.getBoundingClientRect().height
      );
      expect(second).toBe(firstHeight);
      expect(moderationReads).toBe(1);
      expect(sandbox.requests).toHaveLength(0);
      await writeFile(
        testInfo.outputPath("opening-geometry.json"),
        JSON.stringify({ frames, firstHeight, second })
      );
      await page.screenshot({
        path: testInfo.outputPath("first-explanation-open.png"),
      });
    } finally {
      release();
    }
  });

  test("matches My Votes editing with persistent desktop checkboxes", async ({
    page,
  }, testInfo) => {
    test.skip(
      Boolean(testInfo.project.use.hasTouch),
      "Desktop presentation is covered in the mouse profile."
    );
    await page.setViewportSize({ width: 1920, height: 1080 });
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", 25);
    await page.goto(ROOT + "/alpha?tab=votes");
    await dismissNextDevTools(page);
    const panel = page.getByRole("tabpanel", { name: "My Votes", exact: true });
    const row = panel.getByRole("article").first();
    const input = myVotesInput(row);
    const save = row.getByRole("button", { name: "Save vote", exact: true });
    const helper = row.getByText(/^Enter a whole number/);
    const checkbox = row.getByRole("checkbox");
    const checkmark = row
      .getByRole("checkbox")
      .locator("..")
      .locator('[aria-hidden="true"]');
    await expect(input).toHaveValue("25");
    await expect(panel.getByText(/^Available in wave\s*75$/)).toBeVisible();
    await expect(
      panel.getByRole("button", { name: "Select", exact: true })
    ).toHaveCount(0);
    await expect(
      panel.getByRole("button", { name: "Select all", exact: true })
    ).toBeVisible();
    await expect(save).toHaveCount(0);
    await expect(helper).toBeVisible();
    const checkboxLeft = (await checkmark.boundingBox())!.x;
    expect(checkboxLeft).toBe(
      (await panel.getByRole("button", { name: /^Sort by:/ }).boundingBox())!.x
    );
    const checkboxTarget = (await checkbox.boundingBox())!;
    const checkboxMark = (await checkmark.boundingBox())!;
    const artworkBounds = (await row
      .getByRole("button", { name: /^Open / })
      .boundingBox())!;
    expect(artworkBounds.x - checkboxMark.x - checkboxMark.width).toBe(24);
    expect(checkboxTarget.width).toBe(44);
    expect(checkboxTarget.height).toBe(44);
    expect(checkboxTarget.x + checkboxTarget.width).toBeLessThanOrEqual(
      artworkBounds.x
    );
    const balanceBounds = (await panel
      .getByText(/^Available in wave\s*75$/)
      .boundingBox())!;
    const sortBounds = (await panel
      .getByRole("button", { name: /^Sort by:/ })
      .boundingBox())!;
    const toolbarRowBounds = (await row.boundingBox())!;
    expect(balanceBounds.x + balanceBounds.width).toBe(
      toolbarRowBounds.x + toolbarRowBounds.width - 16
    );
    expect(
      Math.abs(
        balanceBounds.y +
          balanceBounds.height / 2 -
          sortBounds.y -
          sortBounds.height / 2
      )
    ).toBeLessThanOrEqual(1);
    const restingRowTop = (await row.boundingBox())!.y;
    await panel
      .getByRole("button", { name: "Select all", exact: true })
      .click();
    await expect(checkbox).toBeChecked();
    await expect(
      panel.getByRole("button", { name: "Done", exact: true })
    ).toHaveCount(0);
    expect((await row.boundingBox())!.y).toBe(restingRowTop);
    await panel
      .getByRole("button", { name: "Deselect all", exact: true })
      .click();
    await expect(checkbox).not.toBeChecked();
    expect((await row.boundingBox())!.y).toBe(restingRowTop);
    await expect(
      panel.getByRole("button", { name: "Done", exact: true })
    ).toHaveCount(0);
    await expect(checkmark).toHaveCSS("opacity", "1");
    await row.hover();
    await expect(checkmark).toHaveCSS("opacity", "1");
    await row.click({ position: { x: 8, y: 8 } });
    await expect(
      panel.getByRole("button", { name: "Done", exact: true })
    ).toHaveCount(0);
    await expect(
      panel.getByRole("button", { name: "Deselect all", exact: true })
    ).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(checkmark).toHaveCSS("opacity", "1");
    await expect(checkbox).toBeChecked();
    await panel
      .getByRole("button", { name: "Reset 1 vote", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Cancel", exact: true })
      .click();
    expect(sandbox.requests).toHaveLength(0);
    await panel
      .getByRole("button", { name: "Deselect all", exact: true })
      .click();
    await expect(checkbox).not.toBeChecked();
    await input.focus();
    await page.mouse.move(0, 0);
    await expect(checkmark).toHaveCSS("opacity", "1");
    await checkbox.focus();
    await expect(checkmark).toHaveCSS("opacity", "1");
    await checkbox.press("Space");
    await expect(checkbox).toBeChecked();
    await panel
      .getByRole("button", { name: "Deselect all", exact: true })
      .click();
    await input.focus();
    await expect(helper).toBeVisible();
    await input.press("Enter");
    expect(sandbox.requests).toHaveLength(0);
    await input.fill("40");
    await expect(save).toBeVisible();
    await expect(
      row.getByRole("button", { name: "Explain vote", exact: true })
    ).toHaveCSS("height", "36px");
    await expect(save).toHaveCSS("height", "36px");
    const compactField = await input.evaluate((element) => {
      const field = element.parentElement!;
      const bounds = field.getBoundingClientRect();
      return {
        width: bounds.width,
        height: bounds.height,
        right: bounds.right,
        containsSave: !!field.querySelector('button[type="submit"]'),
        containsUnit: field.textContent?.includes("TDH"),
      };
    });
    expect(compactField.containsUnit).toBe(true);
    expect(compactField.height).toBe(46);
    expect(compactField.containsSave).toBe(true);
    const saveBounds = (await save.boundingBox())!;
    expect(saveBounds.x + saveBounds.width).toBeLessThan(compactField.right);
    const explainBounds = (await row
      .getByRole("button", { name: "Explain vote", exact: true })
      .boundingBox())!;
    const actionCenterGap = await save.evaluate((button) => {
      const explain = button
        .closest("form")
        ?.querySelector('button[type="button"]');
      if (!explain) throw new Error("Explain vote action missing");
      const saveBounds = button.getBoundingClientRect();
      const explainBounds = explain.getBoundingClientRect();
      return (
        saveBounds.y +
        saveBounds.height / 2 -
        explainBounds.y -
        explainBounds.height / 2
      );
    });
    expect(Math.abs(actionCenterGap)).toBeLessThanOrEqual(1);
    const rowBounds = (await row.boundingBox())!;
    expect(
      Math.abs(
        explainBounds.x +
          explainBounds.width -
          rowBounds.x -
          rowBounds.width +
          16
      )
    ).toBeLessThanOrEqual(1);
    const saveSurface = row
      .getByRole("button", { name: "Save vote", exact: true })
      .locator("span");
    await expect(save).toHaveCSS("cursor", "pointer");
    await expect(saveSurface).toHaveCSS("cursor", "pointer");
    await expect(saveSurface).toHaveCSS(
      "background-color",
      "rgb(63, 105, 252)"
    );
    await save.hover({ position: { x: 2, y: 2 } });
    await expect(saveSurface).toHaveCSS("background-color", "rgb(57, 95, 228)");
    await saveSurface.hover();
    await expect(saveSurface).toHaveCSS("background-color", "rgb(57, 95, 228)");
    await input.fill("250");
    await expect(save).toBeDisabled();
    await expect(save).toHaveCSS("cursor", "not-allowed");
    await expect(saveSurface).toHaveCSS("cursor", "not-allowed");
    await save.hover();
    await expect(saveSurface).toHaveCSS(
      "background-color",
      "rgb(63, 105, 252)"
    );
    await input.fill("40");
    await page.setViewportSize({ width: 960, height: 1080 });
    await page.mouse.move(0, 0);
    await expect(save).toHaveCSS("background-color", "rgb(63, 105, 252)");
    await save.hover({ position: { x: 2, y: 2 } });
    await expect(save).toHaveCSS("background-color", "rgb(57, 95, 228)");
    await expect(save).toHaveCSS("cursor", "pointer");
    await row.screenshot({
      path: testInfo.outputPath("my-votes-medium-editing.png"),
      animations: "disabled",
    });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.mouse.move(0, 0);
    await row.screenshot({
      path: testInfo.outputPath("my-votes-desktop-editing.png"),
      animations: "disabled",
    });
    let releaseSave!: () => void;
    const pendingSave = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    let saveAttempts = 0;
    await page.route(
      "**/competitions/alpha/entries/entry-alpha/votes/me",
      async (route) => {
        saveAttempts += 1;
        await pendingSave;
        await route.fallback();
      }
    );
    try {
      await input.press("Enter");
      await expect.poll(() => saveAttempts).toBe(1);
      await expect(input).toBeEnabled();
      await expect(input).toHaveJSProperty("readOnly", true);
      await expect(input).toBeFocused();
      await input.press("Enter");
      expect(saveAttempts).toBe(1);
    } finally {
      releaseSave();
    }
    await expect(save).toHaveCount(0);
    await expect(input).toHaveJSProperty("readOnly", false);
    await expect(input).toBeFocused();
    expect(sandbox.requests).toHaveLength(1);
    expect(sandbox.requests[0]?.body).toMatchObject({ value: 40 });
    await input.fill("9999");
    await row.getByRole("heading").getByRole("button").focus();
    await expect(input).toHaveValue("9,999");
    await expect(helper).toBeVisible();
    await input.focus();
    await expect(input).toHaveValue("9999");
    await input.fill("40");
    await expect(input).toHaveValue("40");
    await row.getByRole("heading").getByRole("button").focus();
    await expect(helper).toBeVisible();
    await expect(save).toHaveCount(0);
    await expect(row.getByText("Total", { exact: true })).toHaveCSS(
      "font-size",
      "13px"
    );
    await expect(row.getByText("1 voter", { exact: true })).toHaveCSS(
      "font-size",
      "13px"
    );
    await expect(row.getByText("1st", { exact: true })).toBeVisible();
    await expect(
      row.getByRole("heading").locator("..").getByText("1st", { exact: true })
    ).toHaveCount(0);
    const rank = (await row.getByText("1st", { exact: true }).boundingBox())!;
    const voters = (await row
      .getByText("1 voter", { exact: true })
      .boundingBox())!;
    expect(rank.x).toBeGreaterThan(voters.x + voters.width);
    expect(
      Math.abs(rank.y + rank.height / 2 - voters.y - voters.height / 2)
    ).toBeLessThanOrEqual(1);
    await expect(row.getByText("1st", { exact: true })).toHaveCSS(
      "font-size",
      "13px"
    );
    const picture = (await row
      .getByRole("button", { name: /^Open / })
      .boundingBox())!;
    const field = (await input.boundingBox())!;
    const stats = (await row
      .getByText("Total", { exact: true })
      .boundingBox())!;
    const titleRow = (await row
      .getByRole("heading")
      .locator("..")
      .boundingBox())!;
    const author = (await row
      .getByRole("link", { name: "playwright", exact: true })
      .boundingBox())!;
    expect(author.y - (titleRow.y + titleRow.height)).toBeGreaterThanOrEqual(
      16
    );
    expect(author.y + author.height).toBeLessThanOrEqual(
      picture.y + picture.height + 1
    );
    await expect(
      row.getByRole("heading").locator("..").locator("[data-tooltip-content]")
    ).toHaveCount(1);
    await expect(
      row
        .getByRole("button", { name: /^Open / })
        .locator("..")
        .locator("[data-tooltip-content]")
    ).toHaveCount(0);
    expect(stats.y).toBeGreaterThanOrEqual(author.y + author.height + 8);
    // The profile image starts at the same left edge as the title row's media icon.
    expect(Math.abs(stats.x - titleRow.x)).toBeLessThanOrEqual(1);
    expect(field.x).toBeGreaterThan(stats.x);
    expect(field.y).toBeLessThan(picture.y + picture.height);
    expect(stats.y).toBeLessThan(picture.y + picture.height);
    await page.mouse.move(0, 0);
    await panel.screenshot({
      path: testInfo.outputPath("my-votes-desktop.png"),
      animations: "disabled",
    });
    await expectNoHorizontalOverflow(page);
  });

  test("left-aligns read-only My Votes artwork without a checkbox", async ({
    page,
  }, testInfo) => {
    const mobile = !!testInfo.project.use.hasTouch;
    await page.setViewportSize({ width: mobile ? 390 : 1920, height: 1000 });
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", 25);
    sandbox.setCompetition("alpha", {
      permissions: {
        ...competition("alpha", "Alpha").permissions,
        vote: false,
      },
    });
    await page.goto(ROOT + "/alpha?tab=votes");
    const row = page
      .getByRole("tabpanel", { name: "My Votes", exact: true })
      .getByRole("article")
      .first();
    const artwork = row.getByRole("button", { name: /^Open / });
    await expect(artwork).toBeVisible();
    await expect(row.getByRole("checkbox")).toHaveCount(0);
    const geometry = await artwork.evaluate((element) => {
      const box = element.getBoundingClientRect();
      return {
        left:
          box.left - element.closest("article")!.getBoundingClientRect().left,
        width: box.width,
        height: box.height,
      };
    });
    expect(geometry).toEqual({
      left: 16,
      width: mobile ? 64 : 96,
      height: mobile ? 64 : 96,
    });
    await expectNoHorizontalOverflow(page);
  });

  for (const artwork of [
    { orientation: "landscape", width: 160, height: 90, mime: "image/svg+xml" },
    { orientation: "portrait", width: 90, height: 160, mime: "image/svg+xml" },
    { orientation: "portrait-video", width: 64, height: 96, mime: "video/mp4" },
  ]) {
    test(`preserves ${artwork.orientation} artwork proportions in My Votes`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page);
      sandbox.setVote("alpha", 25);
      const api = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
      const response = await page.request.get(
        `${api}/api/v2/waves/${WAVE}/drops`
      );
      const fixture = await response.json();
      const waveResponse = await page.request.get(`${api}/api/waves/${WAVE}`);
      const wave = await waveResponse.json();
      const video = artwork.mime === "video/mp4";
      const filename = `my-votes-${artwork.orientation}.${video ? "mp4" : "svg"}`;
      const url = `https://d3lqz0a4bldqgf.cloudfront.net/drops/${entryDropId("alpha")}/${filename}`;
      const media = [{ url, mime_type: artwork.mime }];
      await installCollaborationDropFixture(page, () => ({
        wave,
        drop: {
          ...fixture.drops[0],
          id: entryDropId("alpha"),
          media,
        },
      }));
      await page.route(
        (url) =>
          url.pathname.endsWith(`/${filename}`) ||
          (url.pathname === "/api/og-metadata/image" &&
            (url.searchParams.get("url") ?? "").includes(filename)),
        (route) =>
          route.fulfill({
            contentType: artwork.mime,
            ...(video
              ? { path: "tests/media/fixtures/portrait.mp4" }
              : {
                  body: `<svg xmlns="http://www.w3.org/2000/svg" width="${artwork.width}" height="${artwork.height}" viewBox="0 0 ${artwork.width} ${artwork.height}"><rect x="2" y="2" width="${artwork.width - 4}" height="${artwork.height - 4}" fill="#143f54" stroke="#f9b248" stroke-width="4"/><circle cx="${artwork.width / 2}" cy="${artwork.height / 2}" r="20" fill="#d6efef"/></svg>`,
                }),
          })
      );
      await page.goto(`${ROOT}/alpha?tab=votes`);
      await dismissNextDevTools(page);
      const row = page
        .getByRole("tabpanel", { name: "My Votes", exact: true })
        .getByRole("article")
        .first();
      const thumbnail = row.getByRole("button", { name: /^Open / });
      const image = video
        ? row.getByRole("button", { name: /^Open / }).locator("video")
        : thumbnail.getByRole("img", {
            name: "Media content",
            exact: true,
          });
      for (const width of testInfo.project.use.hasTouch
        ? [390]
        : [1920, 960, 390]) {
        await page.setViewportSize({ width, height: 1000 });
        await expect(image).toBeVisible();
        await expect(image).toHaveJSProperty(
          video ? "videoWidth" : "naturalWidth",
          artwork.width
        );
        await expect(image).toHaveJSProperty(
          video ? "videoHeight" : "naturalHeight",
          artwork.height
        );
        await expect(image).toHaveCSS("object-fit", "contain");
        if (video) {
          await expect(image).toHaveJSProperty("controls", false);
          await expect(thumbnail.getByRole("button")).toHaveCount(0);
        }
        const size = width < 1024 ? 64 : 96;
        expect((await thumbnail.boundingBox())!.width).toBe(size);
        expect((await thumbnail.boundingBox())!.height).toBe(size);
        await row.screenshot({
          path: testInfo.outputPath(
            `my-votes-${artwork.orientation}-${width}.png`
          ),
          animations: "disabled",
        });
        await expectNoHorizontalOverflow(page);
      }
    });
  }

  test.describe("My Votes mobile presentation", () => {
    for (const surface of ["mobile web", "iOS app", "Android app"] as const) {
      test(`edits and selects compact votes in ${surface}`, async ({
        page,
        browserName,
      }, testInfo) => {
        await page.setViewportSize({ width: 390, height: 844 });
        if (surface !== "mobile web") {
          await installSurfaceSimulation(
            page.context(),
            surface === "iOS app"
              ? "capacitor-ios-sim"
              : "capacitor-android-sim",
            testInfo.project.use.baseURL
          );
          await page.emulateMedia({ reducedMotion: "reduce" });
        }
        const sandbox = await installCompetitionApi(page);
        sandbox.setVote("alpha", 25);
        sandbox.setTopRaters(["voter-one", "voter-two", "voter-three"]);
        await page.goto(`${ROOT}/alpha?tab=votes`);
        await dismissNextDevTools(page);
        const panel = page.getByRole("tabpanel", {
          name: "My Votes",
          exact: true,
        });
        const capture = async (state: "rest" | "selected") => {
          const contentBounds = (await panel.boundingBox())!;
          const surfaceBounds = (await page
            .getByRole("tabpanel", { name: "My Votes", exact: true })
            .locator("..")
            .boundingBox())!;
          await page.screenshot({
            path: testInfo.outputPath(`my-votes-mobile-${state}.png`),
            clip: {
              x: contentBounds.x,
              y: surfaceBounds.y,
              width: contentBounds.width,
              height: surfaceBounds.height,
            },
            animations: "disabled",
          });
        };
        const row = panel.getByRole("article").first();
        const input = row.getByRole("textbox", {
          name: "Your vote",
          exact: true,
        });
        await expect(input).toHaveValue("25");
        await expect(input).toHaveAttribute("inputmode", "text");
        await expect(panel.getByRole("checkbox")).toHaveCount(0);
        await expect(
          panel.getByRole("button", { name: "Select all", exact: true })
        ).toHaveCount(0);
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toHaveCount(0);
        await expect(row.getByText(/^Enter a whole number/)).toHaveCount(0);
        const balance = panel.getByText(/^Available in wave\s*75$/);
        const select = panel.getByRole("button", {
          name: "Select",
          exact: true,
        });
        await expect(select).not.toHaveAttribute("aria-pressed");
        await expect(balance).toBeVisible();
        await expect(select).toHaveCSS("color", "rgb(206, 207, 212)");
        await expect(select).toHaveCSS("height", "44px");
        const selectSpacing = await toolbarButtonSpacing(select);
        expect((await balance.boundingBox())!.y).toBeLessThan(
          (await select.boundingBox())!.y
        );
        const panelGap = await panel.evaluate((element) => {
          const strip = element.parentElement?.firstElementChild;
          if (!strip) throw new Error("Vote tabs are missing");
          return (
            element.getBoundingClientRect().top -
            strip.getBoundingClientRect().bottom
          );
        });
        expect(Math.abs(panelGap)).toBeLessThanOrEqual(1);
        const surfaceColors = await panel.evaluate((element) => {
          let surface = element.parentElement;
          while (surface && getComputedStyle(surface).overflowY !== "auto") {
            surface = surface.parentElement;
          }
          const card = element.querySelector("article");
          if (!surface || !card) throw new Error("My Votes surface is missing");
          return {
            surface: getComputedStyle(surface).backgroundColor,
            card: getComputedStyle(card).backgroundColor,
          };
        });
        expect(surfaceColors.surface).toBe(surfaceColors.card);
        const thumbnail = (await row
          .getByRole("button", { name: /^Open / })
          .boundingBox())!;
        const title = row.getByRole("heading").getByRole("button");
        const author = row.getByRole("link", {
          name: "playwright",
          exact: true,
        });
        for (const target of [title, author]) {
          expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(
            44
          );
        }
        const textBounds = await row
          .getByRole("heading")
          .getByRole("button")
          .or(row.getByRole("link", { name: "playwright", exact: true }))
          .evaluateAll((elements) =>
            elements.slice(0, 2).map((element) => {
              const range = document.createRange();
              range.selectNodeContents(element);
              const bounds = range.getBoundingClientRect();
              return { top: bounds.top, bottom: bounds.bottom };
            })
          );
        expect(textBounds[1]!.top).toBeGreaterThanOrEqual(
          textBounds[0]!.bottom
        );
        expect(textBounds[1]!.bottom).toBeLessThanOrEqual(
          thumbnail.y + thumbnail.height
        );
        const authorArtworkGap = await author.evaluate((element) => {
          const avatar = element.closest(
            "[data-my-vote-author]"
          )?.firstElementChild;
          const artwork = element
            .closest("article")
            ?.querySelector("[data-my-vote-open]");
          if (!avatar || !artwork)
            throw new Error("Vote author or artwork is missing");
          // Read both edges in the same frame while the native header settles.
          return (
            avatar.getBoundingClientRect().bottom -
            artwork.getBoundingClientRect().bottom
          );
        });
        expect(Math.abs(authorArtworkGap)).toBeLessThanOrEqual(1);
        await expectCompactVoteMediaLayout(row);
        const compactRank = (await row
          .getByText("1st", { exact: true })
          .boundingBox())!;
        const compactVoters = (await row
          .getByText("3 voters", { exact: true })
          .boundingBox())!;
        expect(compactRank.x).toBeGreaterThan(
          compactVoters.x + compactVoters.width
        );
        expect(
          Math.abs(
            compactRank.y +
              compactRank.height / 2 -
              compactVoters.y -
              compactVoters.height / 2
          )
        ).toBeLessThanOrEqual(1);
        const avatarBounds = await row
          .getByRole("link", { name: /^Voter voter-/ })
          .evaluateAll((links) =>
            links.map((link) => {
              const avatar = link.firstElementChild!.getBoundingClientRect();
              return { left: avatar.left, right: avatar.right };
            })
          );
        expect(avatarBounds).toHaveLength(3);
        for (let index = 1; index < avatarBounds.length; index += 1) {
          const gap =
            avatarBounds[index]!.left - avatarBounds[index - 1]!.right;
          expect(gap).toBeGreaterThanOrEqual(0);
          expect(gap).toBeLessThanOrEqual(1);
        }
        await capture("rest");
        await panel.getByRole("button", { name: /^Sort by:/ }).click();
        const sortSheet = page.getByRole("dialog", {
          name: "Sort by",
          exact: true,
        });
        const firstOption = sortSheet.getByRole("button", {
          name: "Your vote amount",
          exact: true,
        });
        await expect(firstOption).toBeVisible();
        await expect(firstOption).toHaveCSS("font-size", "15px");
        await expect(firstOption).toHaveCSS("color", "rgb(239, 239, 241)");
        // Measure in one frame while the sheet may still be sliding into view.
        const headerGap = await firstOption.evaluate((element) => {
          const header = element
            .closest('[role="dialog"]')
            ?.querySelector('[data-testid="mobile-dialog-header"]');
          if (!header) throw new Error("Sort sheet header is missing");
          return (
            element.getBoundingClientRect().top -
            header.getBoundingClientRect().bottom
          );
        });
        expect(headerGap).toBeGreaterThanOrEqual(12);
        await page
          .getByRole("dialog", { name: "Sort by", exact: true })
          .locator(".mobile-wrapper-dialog")
          .screenshot({
            path: testInfo.outputPath("my-votes-sort-spacing.png"),
            animations: "disabled",
          });
        await page.keyboard.press("Escape");
        await expect(sortSheet).toHaveCount(0);
        await page.screenshot({
          path: testInfo.outputPath("my-votes-full-height.png"),
          animations: "disabled",
        });
        await input.press("Enter");
        expect(sandbox.requests).toHaveLength(0);
        await input.focus();
        await expect(row.getByText(/^Enter a whole number/)).toBeVisible();
        const scrollPositions = () =>
          input.evaluate((field) => {
            const positions: number[] = [];
            for (
              let element: Element | null = field;
              element;
              element = element.parentElement
            ) {
              positions.push(element.scrollTop);
            }
            return positions;
          });
        const visiblePositions = await scrollPositions();
        // Catch the delayed keyboard fallback: a visible amount must not
        // receive a second scroll after the browser has focused it.
        await page.waitForTimeout(450);
        expect(await scrollPositions()).toEqual(visiblePositions);
        if (testInfo.project.use.hasTouch) {
          for (const height of surface === "mobile web" ? [420] : [420, 300]) {
            if (surface === "mobile web") {
              await input.blur();
              await page.setViewportSize({ width: 390, height });
              // Headless Chromium has no software keyboard. Refocus against the
              // smaller viewport to exercise the browser's native focus reveal.
              await input.focus();
            } else {
              await page.evaluate((height) => {
                const viewport = globalThis.visualViewport!;
                Object.defineProperty(viewport, "height", {
                  configurable: true,
                  value: height,
                });
                viewport.dispatchEvent(new Event("resize"));
              }, height);
            }
            await expect(input).toBeFocused();
            await expect
              .poll(() =>
                input.evaluate((field) => {
                  const bounds = field.getBoundingClientRect();
                  const viewport = globalThis.visualViewport!;
                  return (
                    bounds.top >= viewport.offsetTop &&
                    bounds.bottom <= viewport.offsetTop + viewport.height
                  );
                })
              )
              .toBe(true);
          }
          await page.screenshot({
            path: testInfo.outputPath("my-votes-focused-keyboard.png"),
            animations: "disabled",
          });
          if (surface === "mobile web") {
            await page.setViewportSize({ width: 390, height: 844 });
          } else {
            await page.evaluate(() => {
              const viewport = globalThis.visualViewport!;
              Reflect.deleteProperty(viewport, "height");
              viewport.dispatchEvent(new Event("resize"));
            });
          }
        }
        await input.fill("40");
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toBeEnabled();
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toHaveCSS(
          "background-color",
          testInfo.project.use.hasTouch
            ? "rgba(0, 0, 0, 0)"
            : "rgb(63, 105, 252)"
        );
        if (testInfo.project.use.hasTouch) {
          await expect(
            row.getByRole("button", { name: "Save vote", exact: true })
          ).toHaveCSS("color", "rgb(132, 173, 255)");
          await expect(
            row.getByRole("button", { name: "Explain vote", exact: true })
          ).toHaveCSS("border-width", "0px");
          await expect(
            row.getByRole("button", { name: "Explain vote", exact: true })
          ).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
          await row.screenshot({
            path: testInfo.outputPath("my-votes-mobile-text-actions.png"),
            animations: "disabled",
          });
        }
        await input.fill("25");
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toHaveCount(0);
        await input.fill("-40");
        await row
          .getByRole("button", { name: "Save vote", exact: true })
          .click();
        await expect(input).toHaveValue("-40");
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toHaveCount(0);
        expect(
          sandbox.requests.filter((request) =>
            request.path.endsWith("/votes/me")
          )
        ).toHaveLength(1);
        if (testInfo.project.use.hasTouch) await select.tap();
        else {
          await select.focus();
          await select.press("Enter");
        }
        await expect(
          panel.getByRole("button", { name: "Done", exact: true })
        ).toHaveCSS("height", "44px");
        if (testInfo.project.use.hasTouch) {
          await expect(
            panel.getByRole("button", { name: "Done", exact: true })
          ).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        }
        await expect(row.getByRole("checkbox")).toBeVisible();
        await expect(
          panel.getByRole("button", { name: "Select all", exact: true })
        ).toBeVisible();
        const selectAll = panel.getByRole("button", {
          name: "Select all",
          exact: true,
        });
        const referenceSpacing = await toolbarButtonSpacing(selectAll);
        expect(selectSpacing).toEqual(referenceSpacing);
        expect(
          await toolbarButtonSpacing(
            panel.getByRole("button", { name: "Done", exact: true })
          )
        ).toEqual(referenceSpacing);
        const sort = panel.getByRole("button", { name: /^Sort by:/ });
        for (const width of [320, 390]) {
          await page.setViewportSize({ width, height: 844 });
          const sortBounds = (await sort.boundingBox())!;
          const checkbox = row.getByRole("checkbox");
          const checkboxLeft = (await row
            .getByRole("checkbox")
            .locator("..")
            .locator('[aria-hidden="true"]')
            .boundingBox())!.x;
          expect(checkboxLeft).toBe(sortBounds.x);
          expect(checkboxLeft).toBe(
            (await panel.getByText(/^Available in wave/).boundingBox())!.x
          );
          expect((await checkbox.boundingBox())!.width).toBe(44);
          expect((await checkbox.boundingBox())!.height).toBe(44);
          await expectCompactVoteMediaLayout(row);
          const selectAllBounds = (await selectAll.boundingBox())!;
          expect(
            Math.abs(sortBounds.y - selectAllBounds.y)
          ).toBeLessThanOrEqual(1);
          expect(selectAllBounds.x).toBeGreaterThanOrEqual(
            sortBounds.x + sortBounds.width
          );
          await expectNoHorizontalOverflow(page);
        }
        await row.getByRole("checkbox").check();
        const reset = panel.getByRole("button", {
          name: "Reset 1 vote",
          exact: true,
        });
        await expect(reset).toBeEnabled();
        await reset.click();
        const confirmation = page.getByRole("dialog");
        await expect(
          confirmation.getByRole("heading", {
            name: "Reset 1 vote?",
            exact: true,
          })
        ).toBeVisible();
        await expect(
          confirmation.getByRole("button", { name: "Reset vote", exact: true })
        ).toBeVisible();
        await confirmation
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await expect(input).toHaveValue("-40");
        await capture("selected");
        const done = panel.getByRole("button", { name: "Done", exact: true });
        await expect(done).not.toHaveAttribute("aria-pressed");
        if (testInfo.project.use.hasTouch) await done.tap();
        else await done.click();
        if (testInfo.project.use.hasTouch) {
          await expect(select).toHaveCSS(
            "background-color",
            "rgba(0, 0, 0, 0)"
          );
        }
        await expect(row.getByRole("checkbox")).toHaveCount(0);
        await expect(reset).toHaveCount(0);
        const bounds = (await row.getByRole("heading").boundingBox())!;
        if (browserName === "chromium") {
          const touch = await page.context().newCDPSession(page);
          try {
            await touch.send("Input.dispatchTouchEvent", {
              type: "touchStart",
              touchPoints: [{ x: bounds.x + 8, y: bounds.y + 8 }],
            });
            await expect(row.getByRole("checkbox")).toBeChecked();
          } finally {
            await touch.send("Input.dispatchTouchEvent", {
              type: "touchEnd",
              touchPoints: [],
            });
            await touch.detach();
          }
        } else {
          const holdTarget = row.getByRole("heading").getByRole("button");
          await holdTarget.dispatchEvent("pointerdown", {
            pointerType: "touch",
            isPrimary: true,
            clientX: bounds.x + 8,
            clientY: bounds.y + 8,
          });
          try {
            await expect(row.getByRole("checkbox")).toBeChecked();
          } finally {
            await holdTarget.dispatchEvent("pointerup", {
              pointerType: "touch",
              isPrimary: true,
            });
          }
        }
        await expect(row.getByRole("checkbox")).toBeChecked();
        await expect(page.getByRole("dialog")).toHaveCount(0);
        await expectNoHorizontalOverflow(page);
      });
    }
  });

  test("keeps My Votes controls readable across row breakpoints and save errors", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.setCompetition("alpha", {
      voting: {
        ...competition("alpha", "Parallel Alpha").voting,
        credit_type: "TDH_PLUS_XTDH",
      },
    });
    let releaseCredits!: () => void;
    const creditsGate = new Promise<void>((resolve) => {
      releaseCredits = resolve;
    });
    await page.route("**/competitions/alpha/credits/me?**", async (route) => {
      if (new URL(route.request().url()).searchParams.has("entry_id"))
        await creditsGate;
      return route.fallback();
    });
    await page.goto(`${ROOT}/alpha?tab=votes`);
    await dismissNextDevTools(page);
    const row = page
      .getByRole("tabpanel", { name: "My Votes", exact: true })
      .getByRole("article")
      .first();
    try {
      const skeleton = row.getByRole("status", {
        name: "Loading decision…",
      });
      await expect(skeleton).toBeVisible();
      if (testInfo.project.use.hasTouch)
        await expect(skeleton).toHaveAttribute("aria-live", "off");
      const loadingHeight = (await row.boundingBox())!.height;
      releaseCredits();
      const controls = page
        .getByRole("tabpanel", { name: "My Votes", exact: true })
        .getByRole("article")
        .first()
        .locator("[data-vote-controls]");
      await expect(controls).toBeVisible();
      expect(
        Math.abs((await row.boundingBox())!.height - loadingHeight)
      ).toBeLessThanOrEqual(4);
      const input = myVotesInput(controls);
      const explain = controls.getByRole("button", {
        name: "Explain vote",
        exact: true,
      });
      await expect(explain).toBeDisabled();
      const widths =
        testInfo.project.name === "web-mobile-chromium"
          ? [320, 390, 430]
          : [320, 390, 430, 639, 640, 767, 768, 960, 1200, 1600, 1920];
      for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 });
        await expect(input).toHaveAttribute("type", "text");
        await input.fill("12345678");
        await input.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(input).toBeFocused();
        expect(
          await input.evaluate(
            (element) => getComputedStyle(element.parentElement!).boxShadow
          )
        ).toMatch(/inset.*2px/);
        const thumbnail = row.getByRole("button", { name: /^Open / });
        if (width < 1024) await expectCompactVoteMediaLayout(row);
        const statsGaps = await row
          .getByText("Total", { exact: true })
          .evaluate((label) => {
            const total = label.parentElement!;
            const value = label.nextElementSibling!;
            const voters = total.nextElementSibling!;
            const rank = voters.nextElementSibling!;
            const labelBounds = label.getBoundingClientRect();
            const valueBounds = value.getBoundingClientRect();
            const votersBounds = voters.getBoundingClientRect();
            const rankBounds = rank.getBoundingClientRect();
            const voterLabel = voters.lastElementChild!;
            const voterNumber = voterLabel.firstElementChild!;
            const numberStyle = (element: Element) => {
              const style = getComputedStyle(element);
              return {
                color: style.color,
                fontSize: style.fontSize,
                fontWeight: style.fontWeight,
                numerals: style.fontVariantNumeric,
                tracking: style.letterSpacing,
              };
            };
            return {
              labelToValue: valueBounds.left - labelBounds.right,
              totalToVoters: votersBounds.left - valueBounds.right,
              votersToRank: rankBounds.left - votersBounds.right,
              totalNumber: numberStyle(value),
              voterNumber: numberStyle(voterNumber),
              labelColorsMatch:
                getComputedStyle(label).color ===
                getComputedStyle(voterLabel).color,
            };
          });
        expect(statsGaps).toEqual({
          labelToValue: 6,
          totalToVoters: 12,
          votersToRank: 12,
          totalNumber: {
            color: "rgb(239, 239, 241)",
            fontSize: "13px",
            fontWeight: "600",
            numerals: "tabular-nums",
            tracking: "-0.13px",
          },
          voterNumber: {
            color: "rgb(239, 239, 241)",
            fontSize: "13px",
            fontWeight: "600",
            numerals: "tabular-nums",
            tracking: "-0.13px",
          },
          labelColorsMatch: true,
        });
        const thumbnailSize = width < 1024 ? 64 : 96;
        expect((await thumbnail.boundingBox())!.width).toBe(thumbnailSize);
        expect((await thumbnail.boundingBox())!.height).toBe(thumbnailSize);
        if (width < 1024) {
          await expect
            .poll(() =>
              thumbnail.evaluate(
                (element) =>
                  element.getBoundingClientRect().left -
                  element.closest("article")!.getBoundingClientRect().left
              )
            )
            .toBe(16);
        }
        await expect(explain).toHaveCSS(
          "border-width",
          width < 1024 && testInfo.project.use.hasTouch ? "0px" : "1px"
        );
        const actionHeight = testInfo.project.use.hasTouch ? 44 : 36;
        await expect(explain).toHaveCSS("padding-left", "12px");
        await expect(explain).toHaveCSS("padding-right", "12px");
        await expect(explain).toHaveCSS("height", `${actionHeight}px`);
        await expect(
          row.getByRole("button", { name: "Save vote", exact: true })
        ).toHaveCSS("height", `${actionHeight}px`);
        await expect(input).toHaveCSS(
          "font-size",
          width < 1024 ? "16px" : "14px"
        );
        const field = (await input.boundingBox())!;
        const action = (await explain.boundingBox())!;
        const contentWidth = await row.evaluate(
          (element) => element.clientWidth - 32
        );
        if (contentWidth >= 640) {
          expect((await controls.boundingBox())!.width).toBe(368);
        } else {
          expect((await controls.boundingBox())!.width).toBe(contentWidth);
        }
        const fieldBounds = await input.evaluate((element) => {
          const field = element.parentElement!;
          const bounds = field.getBoundingClientRect();
          return {
            right: bounds.right,
            height: bounds.height,
            containsSave: !!field.querySelector('button[type="submit"]'),
          };
        });
        expect(fieldBounds.containsSave).toBe(true);
        expect(fieldBounds.height).toBe(46);
        expect(Math.abs(action.x - fieldBounds.right - 8)).toBeLessThanOrEqual(
          1
        );
        const rowBounds = (await row.boundingBox())!;
        expect(
          Math.abs(action.x + action.width - rowBounds.x - rowBounds.width + 16)
        ).toBeLessThanOrEqual(1);
        expect(field.height).toBeGreaterThanOrEqual(44);
        expect(action.height).toBeGreaterThanOrEqual(actionHeight);
        expect(
          Math.abs(field.y + field.height / 2 - action.y - action.height / 2)
        ).toBeLessThanOrEqual(1);
        await expect(controls.getByText(/^Enter a whole number/)).toBeVisible();
        await expect(row.getByRole("heading").getByRole("button")).toHaveCSS(
          "white-space",
          "nowrap"
        );
        await expect(
          row.getByRole("link", { name: "playwright", exact: true })
        ).toHaveCSS("white-space", "nowrap");
        const boxes = await controls.evaluate((form) => {
          const bounds = form.getBoundingClientRect();
          return [...form.querySelectorAll("input, button, p")].map(
            (element) => {
              const rect = element.getBoundingClientRect();
              return {
                tag: element.tagName,
                elementWidth: rect.width,
                scrollWidth: element.scrollWidth,
                clientWidth: element.clientWidth,
                left: rect.left - bounds.left,
                right: bounds.right - rect.right,
                clipped: element.scrollWidth > element.clientWidth + 1,
              };
            }
          );
        });
        for (const box of boxes) {
          expect(box.left).toBeGreaterThanOrEqual(-1);
          expect(box.right).toBeGreaterThanOrEqual(-1);
          if (box.tag !== "INPUT" || width >= 1024)
            expect(box.clipped, JSON.stringify({ width, ...box })).toBe(false);
        }
        if (contentWidth >= 640) {
          const picture = (await thumbnail.boundingBox())!;
          const heading = (await row.getByRole("heading").boundingBox())!;
          // The title, stats and edit controls occupy the same desktop row.
          if (width >= 1024) {
            expect(heading.y).toBeGreaterThanOrEqual(picture.y);
            expect(heading.y + heading.height).toBeLessThanOrEqual(
              picture.y + picture.height
            );
          }
          expect(field.y).toBeLessThan(picture.y + picture.height);
          expect(field.x).toBeGreaterThan(heading.x + heading.width);
        }
        await expectNoHorizontalOverflow(page);
      }
      await input.fill("25");
      await page.route(
        "**/competitions/alpha/entries/entry-alpha/votes/me",
        (route) =>
          route.fulfill({
            status: 503,
            json: { message: "Vote save temporarily unavailable" },
          })
      );
      await controls
        .getByRole("button", { name: "Save vote", exact: true })
        .click();
      const error = controls.getByRole("alert");
      await expect(error).toBeVisible();
      await expect(input).toHaveAttribute(
        "aria-describedby",
        /competition-vote-entry-alpha-error/
      );
      await expect(input).toHaveValue("25");
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("compact-vote-save-error.png"),
      });
    } finally {
      releaseCredits();
    }
  });

  for (const { popup, app, android } of [
    { popup: "artist submissions", app: false, android: false },
    { popup: "artist submissions", app: true, android: false },
    { popup: "participant entries", app: false, android: false },
    { popup: "participant entries", app: true, android: false },
    { popup: "artist submissions", app: true, android: true },
  ]) {
    const appSuffix = android ? " in Android app" : " in app";
    test(`preserves Numeric votes and explanations in the ${popup} popup${app ? appSuffix : ""}`, async ({
      page,
    }, testInfo) => {
      test.skip(
        android && !testInfo.project.use.hasTouch,
        "Native Android keyboard coverage uses the touch viewport."
      );
      if (app) {
        await installSurfaceSimulation(
          page.context(),
          android ? "capacitor-android-sim" : "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      }
      const sandbox = await installCompetitionApi(page);
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = await response.json();
      const artwork = {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        title: "Inline voting artwork",
        rating: 123_456_789,
        rating_prediction: 123_456_999,
        drop_type: "SUBMISSION",
        media: [
          {
            url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS5cAAAAASUVORK5CYII=",
            mime_type: "image/png",
          },
        ],
        author: {
          ...fixture.drops[0].author,
          badges: {
            ...fixture.drops[0].author.badges,
            artist_of_main_stage_submissions: 1,
          },
          wave_participation: {
            is_participant: true,
            is_winner: popup === "participant entries",
          },
        },
        submission_context: {
          status: "ACTIVE",
          has_metadata: false,
          is_additional_action_promised: true,
          voting: {
            is_open: true,
            total_votes_given: 123_456_789,
            current_calculated_vote: 123_456_789,
            predicted_final_vote: 123_456_999,
            voters_count: 0,
            place: 1,
            context_profile_context: {
              can_vote: true,
              min: -100,
              max: 100,
              current: 0,
            },
          },
        },
      };
      await installCollaborationDropFixture(page, () => ({
        wave: fixture.wave,
        drop: artwork,
      }));
      if (popup === "artist submissions") {
        const winnerArtwork = {
          ...artwork,
          id: entryDropId("beta"),
          title: "Minted GIF artwork",
          media: [{ ...artwork.media[0], mime_type: "image/gif" }],
          submission_context: {
            ...artwork.submission_context,
            status: "WINNER",
          },
        };
        await installCollaborationDropFixture(page, () => ({
          wave: fixture.wave,
          drop: winnerArtwork,
        }));
        await page.route("**/api/nfts?**", (route) =>
          route.fulfill({
            json: {
              data: [
                {
                  id: 136,
                  name: "Older video Meme",
                  scaled: artwork.media[0]!.url,
                  image: artwork.media[0]!.url,
                  animation: "https://example.com/art.mp4",
                  metadata: { animation_details: { format: "MP4" } },
                  tdh: 1234,
                  tdh_rank: 20,
                },
              ],
              page: 1,
              next: false,
              count: 1,
            },
          })
        );
      }
      await page.route(
        `**/api/identities/${artwork.author.handle}*`,
        async (route) => {
          const identityResponse = await route.fetch();
          const identity = await identityResponse.json();
          return route.fulfill({
            json: {
              ...identity,
              active_main_stage_submission_ids: [artwork.id],
              ...(popup === "artist submissions"
                ? {
                    winner_main_stage_drop_ids: [entryDropId("beta")],
                    artist_of_prevote_cards: [136],
                  }
                : {}),
            },
          });
        }
      );
      await page.route(`**/v2/waves/${WAVE}/competition-drops?**`, (route) =>
        route.fulfill({ json: { data: [artwork], page: 1, next: false } })
      );
      let releaseCredits: (() => void) | undefined;
      if (popup === "artist submissions") {
        const creditsGate = new Promise<void>((resolve) => {
          releaseCredits = resolve;
        });
        await page.route(
          "**/competitions/alpha/credits/me?**",
          async (route) => {
            if (new URL(route.request().url()).searchParams.has("entry_id")) {
              await creditsGate;
            }
            return route.fallback();
          }
        );
      }
      await page.goto(`${ROOT}/alpha?drop=${artwork.id}`);
      await dismissNextDevTools(page);
      // The development issue badge can cover controls at the bottom of app sheets.
      await page.addStyleTag({
        content: "nextjs-portal { display: none !important; }",
      });
      const detail = page
        .getByRole("main")
        .locator("[data-video-viewport]")
        .filter({
          has: page.getByRole("button", { name: "Close panel", exact: true }),
        });
      const badge = detail.getByRole("button", {
        name:
          popup === "artist submissions"
            ? "View 1 art submission"
            : /View this participant’s decision entries/,
      });
      await badge.click();
      const dialog = page.getByRole("dialog").last();
      if (app) {
        const backdrop = dialog.getByTestId("artist-preview-app-backdrop");
        await expect(backdrop).toHaveCSS("backdrop-filter", "none");
        await expect(backdrop).toHaveCSS(
          "background-color",
          "rgba(96, 96, 108, 0.6)"
        );
      }
      if (android) {
        await expect(page.locator("html")).toHaveAttribute(
          "data-layout-viewport-locked",
          "true"
        );
      }
      if (popup === "participant entries") {
        const entryTabs = dialog.getByRole("tablist", {
          name: /decision entries$/,
        });
        await expect(entryTabs.getByRole("tab")).toHaveCount(2);
        for (const tab of await entryTabs.getByRole("tab").all()) {
          await expect(tab).toHaveCSS("font-size", "12px");
          await expect(tab).toHaveCSS("height", app ? "44px" : "28px");
        }
        const winning = entryTabs.getByRole("tab", {
          name: "Winning entries",
          exact: true,
        });
        await winning.click();
        await expect(winning).toHaveAttribute("aria-selected", "true");
        const active = entryTabs.getByRole("tab", {
          name: "Active entries",
          exact: true,
        });
        await active.click();
        await expect(active).toHaveAttribute("aria-selected", "true");
        await page.mouse.move(0, 0);
        await expect(active).toHaveCSS(
          "background-color",
          app ? "rgba(0, 0, 0, 0)" : "rgb(38, 39, 43)"
        );
        await page.screenshot({
          path: testInfo.outputPath("competition-entry-tabs.png"),
        });
      }
      if (popup === "artist submissions") {
        try {
          const loading = page
            .getByRole("dialog")
            .last()
            .locator(".is-mini")
            .getByRole("status")
            .filter({ hasText: "Loading decision…" });
          await expect(loading).toBeAttached();
          const card = page.getByRole("dialog").last().locator(".tw-shadow-sm");
          // Loading vote data must not reserve an empty footer below the artwork.
          await expect
            .poll(() =>
              card.evaluate((element) => {
                const content = element.firstElementChild!;
                return (
                  element.getBoundingClientRect().height -
                  content.getBoundingClientRect().height
                );
              })
            )
            .toBeLessThanOrEqual(2);
          await expect(
            dialog.getByRole("group", { name: "Vote input mode" })
          ).toBeHidden();
          await expect(loading).toHaveCSS("position", "absolute");
          await page.screenshot({
            path: testInfo.outputPath("artist-submissions-loading-no-gap.png"),
          });
        } finally {
          releaseCredits?.();
        }
        const promiseBadge = dialog.getByRole("button", {
          name: "Additional Action",
          exact: true,
        });
        await expect(promiseBadge).toBeVisible();
        const mediaBadge = dialog.getByLabel("Image - PNG", { exact: true });
        const rankBadge = dialog.getByText("1st", { exact: true });
        const artworkTitle = dialog.getByText("Inline voting artwork", {
          exact: true,
        });
        const openArtwork = dialog.getByRole("button", {
          name: "Open Inline voting artwork",
          exact: true,
        });
        await expect(mediaBadge).toBeVisible();
        await expect(rankBadge).toBeVisible();
        const originalViewport = page.viewportSize()!;
        const headerWidths =
          testInfo.project.name === "web-desktop-chromium"
            ? [800, originalViewport.width]
            : [originalViewport.width];
        for (const width of headerWidths) {
          await page.setViewportSize({ ...originalViewport, width });
          await expect
            .poll(async () => {
              const [media, promise, rank, title] = await Promise.all([
                mediaBadge.boundingBox(),
                promiseBadge.boundingBox(),
                rankBadge.boundingBox(),
                artworkTitle.boundingBox(),
              ]);
              if (!media || !promise || !rank || !title) return false;
              return (
                media.x + media.width <= promise.x &&
                promise.x + promise.width < rank.x &&
                Math.abs(
                  media.y + media.height / 2 - (rank.y + rank.height / 2)
                ) < 2 &&
                title.y >=
                  Math.max(
                    media.y + media.height,
                    promise.y + promise.height,
                    rank.y + rank.height
                  )
              );
            })
            .toBe(true);
          await expectArtworkTitleHitTarget(artworkTitle, openArtwork);
          await expectNoHorizontalOverflow(page);
          await page.screenshot({
            path: testInfo.outputPath(`artist-media-rank-row-${width}.png`),
          });
        }
        await openArtwork.focus();
        await page.keyboard.press("Tab");
        await expect(mediaBadge).toBeFocused();
        const mediaTooltip = page
          .getByRole("tooltip", { includeHidden: true })
          .filter({ hasText: /^Image - PNG$/ })
          .filter({ visible: true });
        await expect(mediaTooltip).toBeVisible();
        await expect(mediaTooltip).toHaveCSS("position", "fixed");
        await expect(mediaTooltip).toHaveCSS("z-index", "1000002");
        await expect(mediaTooltip).toBeInViewport({ ratio: 1 });
        await promiseBadge.focus();
        await expect(mediaTooltip).toBeHidden();
        const promiseTooltip = page
          .getByRole("tooltip", { includeHidden: true })
          .filter({
            hasText:
              "The creator marked this submission as promising an extra action",
          })
          .filter({ visible: true });
        await expect(promiseTooltip).toBeVisible();
        await expect(promiseTooltip).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() =>
            promiseTooltip.evaluate((element) => {
              const box = element.getBoundingClientRect();
              const previous = element.style.pointerEvents;
              element.style.pointerEvents = "auto";
              const hit = document.elementFromPoint(
                box.left + box.width / 2,
                box.top + box.height / 2
              );
              element.style.pointerEvents = previous;
              return hit !== null && element.contains(hit);
            })
          )
          .toBe(true);
        await promiseBadge.click();
        // The dialog wrapper has fixed-position children and no box of its own.
        await expect(promiseBadge).toBeVisible();
        const isAppPreview =
          app || testInfo.project.name.startsWith("capacitor-");
        const close = dialog.getByRole("button", {
          name: isAppPreview ? "Close panel" : "Close Gallery",
          exact: true,
        });
        await expect(close).toBeVisible();
        await expect(close).toHaveCSS("border-radius", "8px");
        await expect(close).toHaveCSS("width", "36px");
        await expect(close).toHaveCSS("height", "36px");
        await expect(close).toHaveCSS("border-top-width", "0px");
        await expect(close).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        if (isAppPreview) {
          await expect(close).toHaveCSS("color", "rgb(255, 255, 255)");
        }
        await expect(close).toHaveCSS("margin-right", "0px");
        expect(
          await close.evaluate((button) => {
            const icon = button.querySelector("svg")?.getBoundingClientRect();
            return {
              width: icon?.width,
              height: icon?.height,
              stroke: button
                .querySelector("path")
                ?.getAttribute("stroke-width"),
            };
          })
        ).toEqual({
          width: 16,
          height: 16,
          stroke: "2",
        });
        if (testInfo.project.use.hasTouch) {
          await expect
            .poll(() =>
              close.evaluate((button) => {
                const box = button.getBoundingClientRect();
                const centerX = box.x + box.width / 2;
                const centerY = box.y + box.height / 2;
                const offsets = [
                  [-21, 0],
                  [21, 0],
                  [0, -21],
                  [0, 21],
                ] as const;
                return offsets.every(([x, y]) =>
                  button.contains(
                    document.elementFromPoint(centerX + x, centerY + y)
                  )
                );
              })
            )
            .toBe(true);
        }
        await expect(page).toHaveURL(`${ROOT}/alpha?drop=${artwork.id}`);
        expect(sandbox.requests).toEqual([]);

        await close.focus();
        await expect(promiseTooltip).toBeHidden();
        const currentTotal = dialog.getByText("123,456,789", { exact: true });
        const projectedTotal = dialog.getByText("123,456,999", { exact: true });
        for (const property of [
          "font-family",
          "font-size",
          "font-weight",
          "font-variant-numeric",
          "letter-spacing",
        ]) {
          await expect(projectedTotal).toHaveCSS(
            property,
            await currentTotal.evaluate(
              (element, name) =>
                getComputedStyle(element).getPropertyValue(name),
              property
            )
          );
        }
        await projectedTotal.hover();
        const projectedTooltip = page
          .getByRole("tooltip", { includeHidden: true })
          .filter({
            hasText: "Projected vote count at result time: 123,456,999",
          })
          .filter({ visible: true });
        await expect(projectedTooltip).toBeVisible();
        await expect(projectedTooltip).toHaveCSS("opacity", "1");
        await expect(projectedTooltip).toBeInViewport({ ratio: 1 });
        await expect(projectedTooltip).toHaveCSS("position", "fixed");
        // Check the popup edges as well as its center: a clipped tooltip can
        // still have the right bounds and an unobscured center.
        await expect
          .poll(() =>
            projectedTooltip.evaluate((element) => {
              const box = element.getBoundingClientRect();
              const previous = element.style.pointerEvents;
              element.style.pointerEvents = "auto";
              try {
                return [
                  box.left + 8,
                  (box.left + box.right) / 2,
                  box.right - 8,
                ].every((x) => {
                  const hit = document.elementFromPoint(
                    x,
                    box.top + box.height / 2
                  );
                  return hit !== null && element.contains(hit);
                });
              } finally {
                element.style.pointerEvents = previous;
              }
            })
          )
          .toBe(true);
        await page.screenshot({
          path: testInfo.outputPath("artist-projected-total-tooltip.png"),
        });
      }
      const mode = dialog.getByRole("group", { name: "Vote input mode" });
      await expect(mode).toHaveCount(1);
      await expect(dialog.getByRole("slider").first()).toBeVisible();
      const closedVoteHeight = await expectVoteHeight(dialog);
      const numeric = mode.getByRole("button", {
        name: "Numeric",
        exact: true,
      });
      const expectCompactCenteredTabs = async () => {
        const label = dialog
          .getByRole("group", { name: "Vote controls", exact: true })
          .locator("[data-vote-panel-header]")
          .getByText("Your vote", { exact: true });
        await expect(label).toHaveCSS("font-size", "12px");
        const labelBox = (await label.boundingBox())!;
        const tabsBox = (await mode.boundingBox())!;
        expect(tabsBox.height).toBeLessThanOrEqual(32);
        expect(labelBox.x + labelBox.width).toBeLessThan(tabsBox.x);
        expect(
          Math.abs(
            labelBox.y + labelBox.height / 2 - tabsBox.y - tabsBox.height / 2
          )
        ).toBeLessThan(2);
      };
      await mode.scrollIntoViewIfNeeded();
      await expectCompactCenteredTabs();
      await expect(dialog.getByRole("slider")).toHaveAttribute(
        "aria-valuetext",
        "0 TDH"
      );
      if (testInfo.project.use.hasTouch) {
        for (const button of [
          mode.getByRole("button", { name: "Slider", exact: true }),
          numeric,
        ]) {
          expect(
            await button.evaluate((element) =>
              parseFloat(getComputedStyle(element, "::after").height)
            )
          ).toBeGreaterThanOrEqual(44);
        }
        const box = (await numeric.boundingBox())!;
        // The invisible touch target extends beyond the compact visible tab.
        await page.touchscreen.tap(box.x + box.width / 2, box.y - 8);
      } else {
        await numeric.focus();
        await page.keyboard.press("Enter");
      }
      await expect(numeric).toHaveAttribute("aria-pressed", "true");
      await expectCompactCenteredTabs();
      await expectVoteHeight(dialog, closedVoteHeight);
      await page.screenshot({
        path: testInfo.outputPath("compact-vote-tabs.png"),
      });
      const input = dialog.getByRole("spinbutton", { name: "Your vote" });
      await expectNumericVoteAppearance(input);
      await expect(
        dialog.getByRole("button", { name: /^(Increase|Decrease) vote$/ })
      ).toHaveCount(2);
      await expect(dialog.getByRole("button", { name: /%$/ })).toHaveCount(0);
      await dialog.getByRole("button", { name: "Increase vote" }).focus();
      await page.keyboard.press("Enter");
      await expect(input).toHaveValue("1");
      expect(sandbox.requests).toHaveLength(0);
      await expect(input).toHaveCSS(
        "height",
        testInfo.project.use.hasTouch ? "44px" : "36px"
      );
      await expect(input).toHaveCSS(
        "font-size",
        app || testInfo.project.use.hasTouch ? "16px" : "13px"
      );
      if (app && testInfo.project.use.hasTouch) {
        const originalScrollport = await dialog
          .getByTestId("artist-preview-app-scroll")
          .elementHandle();
        if (!originalScrollport)
          throw new Error("Submission scrollport missing");
        await input.focus();
        try {
          for (const height of [0, 160, 300, 0]) {
            const geometry = await input.evaluate(async (element, inset) => {
              const root = document.documentElement;
              // This checks layout/scrolling; physical-device QA checks native events.
              root.style.setProperty(
                "--native-keyboard-layout-transition-duration",
                "0ms"
              );
              root.style.setProperty(
                "--native-keyboard-inset-bottom",
                `${inset}px`
              );
              // Reveal the input on layout frames, without a keyboard-settle timer.
              for (let frame = 0; frame < 3; frame++) {
                await new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve())
                );
              }
              const scrollport = element.closest(
                '[data-testid="artist-preview-app-scroll"]'
              );
              const panel = scrollport?.parentElement;
              if (!scrollport || !panel)
                throw new Error("Submission scrollport missing");
              return {
                clearance:
                  scrollport.getBoundingClientRect().bottom -
                  element.getBoundingClientRect().bottom,
                bottomGap:
                  innerHeight - inset - panel.getBoundingClientRect().bottom,
              };
            }, height);
            expect(geometry.clearance).toBeGreaterThanOrEqual(0);
            expect(Math.abs(geometry.bottomGap)).toBeLessThanOrEqual(1);
            expect(
              await originalScrollport.evaluate(
                (element) => element.isConnected
              )
            ).toBe(true);
            await expect(input).toBeFocused();
            await expect(
              dialog.getByRole("button", { name: "Close panel", exact: true })
            ).toBeInViewport({ ratio: 1 });
          }
        } finally {
          await input.evaluate((element) => {
            element.blur();
            document.documentElement.style.removeProperty(
              "--native-keyboard-layout-transition-duration"
            );
            document.documentElement.style.removeProperty(
              "--native-keyboard-inset-bottom"
            );
          });
          await originalScrollport.dispose();
        }
      }
      await input.fill("-25");
      const save = dialog.getByRole("button", {
        name: "Vote -25 TDH",
        exact: true,
      });
      const explain = dialog.getByRole("switch", { name: "Explain vote" });
      const expectCompactVoteFooter = async (expanded: boolean) => {
        await expect(save).toHaveCSS("height", "32px");
        await expect(save).toHaveCSS("font-size", "12px");
        await expect(save).toHaveCSS("font-weight", "600");
        await expect(save).toHaveCSS("line-height", "16px");
        await expect(save).toHaveCSS("padding-inline", "12px");
        const label = dialog
          .getByRole("switch", { name: "Explain vote" })
          .locator("xpath=ancestor::label[1]");
        await expect(label).toHaveCSS("font-size", "12px");
        await expect(label).toHaveCSS("font-weight", "500");
        const credits = dialog
          .getByRole("group", { name: "Vote controls", exact: true })
          .locator("[data-vote-credits]");
        await expect(credits).toHaveCSS("font-size", "12px");
        await expect(credits).toHaveCSS("line-height", "16px");
        await expect(credits).toHaveCSS(
          "font-variant-numeric",
          "proportional-nums"
        );
        await expect(credits.getByText("100", { exact: true })).toHaveCSS(
          "font-weight",
          "600"
        );
        await expect(credits).toContainText("100 TDH left");
        await expect(credits).toContainText("0 of 100 spent");
        await expect
          .poll(async () => {
            const [inputBox, explainBox, saveBox, replyBox] = await Promise.all(
              [
                dialog
                  .getByRole("group", { name: "Vote controls", exact: true })
                  .locator("[data-vote-numeric-stepper]")
                  .boundingBox(),
                explain.boundingBox(),
                save.boundingBox(),
                expanded
                  ? dialog
                      .getByText(
                        "Posts a public reply in the wave after your vote is saved.",
                        { exact: true }
                      )
                      .boundingBox()
                  : Promise.resolve(null),
              ]
            );
            return {
              explainAtLeft:
                !!inputBox &&
                !!explainBox &&
                Math.abs(explainBox.x - inputBox.x) <= 1,
              actionAtRight:
                !!inputBox &&
                !!saveBox &&
                Math.abs(
                  saveBox.x + saveBox.width - inputBox.x - inputBox.width
                ) <= 1,
              sameRow:
                !!explainBox &&
                !!saveBox &&
                explainBox.x + explainBox.width + 8 <= saveBox.x &&
                Math.abs(
                  explainBox.y +
                    explainBox.height / 2 -
                    saveBox.y -
                    saveBox.height / 2
                ) <= 1,
              belowReply:
                !expanded ||
                (!!replyBox &&
                  !!explainBox &&
                  !!saveBox &&
                  Math.min(explainBox.y, saveBox.y) >=
                    replyBox.y + replyBox.height),
            };
          })
          .toEqual({
            explainAtLeft: true,
            actionAtRight: true,
            sameRow: true,
            belowReply: true,
          });
        if (testInfo.project.use.hasTouch) {
          await expect(label).toHaveCSS("position", "relative");
          for (const [target, pseudo] of [
            [save, "::after"],
            [label, "::before"],
          ] as const) {
            expect(
              await target.evaluate(
                (element, pseudo) =>
                  parseFloat(getComputedStyle(element, pseudo).height),
                pseudo
              )
            ).toBeGreaterThanOrEqual(44);
            await target.scrollIntoViewIfNeeded();
            expect(
              await target.evaluate((element) => {
                const box = element.getBoundingClientRect();
                return [-21, 21].every((offset) =>
                  element.contains(
                    document.elementFromPoint(
                      box.x + box.width / 2,
                      box.y + box.height / 2 + offset
                    )
                  )
                );
              })
            ).toBe(true);
          }
        }
      };
      await expectCompactVoteFooter(false);
      await explain.check();
      const rationale = dialog.getByLabel("Optional rationale reply");
      await expect(rationale).toHaveValue("");
      await expect(rationale).toHaveAttribute("rows", "3");
      await expect(rationale).toHaveCSS("height", "72px");
      await expect(rationale).toHaveCSS(
        "font-size",
        app || testInfo.project.use.hasTouch ? "16px" : "12px"
      );
      expect(
        await rationale.evaluate((element) => {
          const placeholder = getComputedStyle(element, "::placeholder");
          return {
            fontSize: placeholder.fontSize,
            lineHeight: placeholder.lineHeight,
            color: placeholder.color,
          };
        })
      ).toEqual({
        fontSize: "13px",
        lineHeight: "18px",
        color: "rgb(132, 132, 144)",
      });
      await expect(rationale).toHaveAttribute(
        "placeholder",
        /Vote rationale \(-25.*at time of posting\):/
      );
      await expect(
        dialog.getByText("Add rationale text or turn Explain vote off.")
      ).toHaveCount(0);
      await expect(
        dialog.getByRole("button", { name: "Vote -25 TDH", exact: true })
      ).toBeEnabled();
      if (popup === "artist submissions" && !app) {
        const longReply = Array.from(
          { length: 24 },
          (_, index) =>
            `Reply line ${index + 1}: artwork detail worth discussing.`
        ).join("\n");
        await rationale.fill(longReply);
        await rationale.evaluate((element) => {
          element.scrollTop = 0;
        });
        const scrollDistance = await rationale.evaluate(
          (element) => element.scrollHeight
        );
        await rationale.hover();
        await page.mouse.wheel(0, scrollDistance);
        await expect
          .poll(() =>
            rationale.evaluate(
              (element) =>
                element.scrollHeight - element.clientHeight - element.scrollTop
            )
          )
          .toBeLessThanOrEqual(1);
        await expect(rationale).toHaveValue(longReply);
        await expect(rationale).toHaveAttribute("rows", "3");
        await expect(rationale).toHaveCSS("height", "72px");
        await rationale.screenshot({
          path: testInfo.outputPath("compact-long-reply-last-lines.png"),
        });
        await page.mouse.wheel(0, -scrollDistance);
        await expect
          .poll(() => rationale.evaluate((element) => element.scrollTop))
          .toBe(0);
      }
      await rationale.fill("An explanation kept while changing input modes");
      await expect(
        dialog.getByRole("button", { name: "Vote -25 TDH", exact: true })
      ).toBeEnabled();
      const expandedVoteHeight = await expectVoteHeight(dialog);
      await mode.getByRole("button", { name: "Slider", exact: true }).click();
      // The range input uses a logarithmic position; the thumb shows the vote.
      await expect(dialog.getByText("-25", { exact: true })).toBeAttached();
      await expectVoteHeight(dialog, expandedVoteHeight);
      await expect(
        dialog.getByRole("button", { name: "Vote -25 TDH", exact: true })
      ).toBeEnabled();
      await numeric.click();
      await expect(input).toHaveValue("-25");
      await expect(rationale).toHaveValue(
        "An explanation kept while changing input modes"
      );
      await expectVoteHeight(dialog, expandedVoteHeight);
      if (popup === "artist submissions" && !app) {
        await verifyVoteBreakpoints(
          page,
          dialog,
          testInfo,
          "gallery-vote-layout"
        );
      }
      const publicReplyNote = dialog.getByText(
        "Posts a public reply in the wave after your vote is saved.",
        { exact: true }
      );
      await expect(publicReplyNote).toBeVisible();
      await expect(publicReplyNote).toHaveCSS("line-height", "16px");
      await expectCompactVoteFooter(true);
      await explain.focus();
      await page.keyboard.press("Tab");
      await expect(rationale).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(save).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(rationale).toBeFocused();
      await save.scrollIntoViewIfNeeded();
      await page.screenshot({
        path: testInfo.outputPath("compact-vote-footer-with-reply.png"),
      });
      await dialog
        .getByRole("group", { name: "Vote controls", exact: true })
        .screenshot({
          path: testInfo.outputPath("compact-vote-panel-with-reply.png"),
        });
      await input.scrollIntoViewIfNeeded();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("inline-vote-modes.png"),
      });
      await explain.uncheck();
      await expectCompactVoteFooter(false);
      await save.click();
      await expect.poll(() => sandbox.requests.length).toBe(1);
      expect(sandbox.requests[0]?.body).toMatchObject({ value: -25 });
      await expect(dialog.getByText("Saved", { exact: true })).toBeVisible();
      if (popup === "artist submissions") {
        let releaseMintedCards: (() => void) | undefined;
        const mintedCardsGate = new Promise<void>((resolve) => {
          releaseMintedCards = resolve;
        });
        await page.route("**/api/nfts?**", async (route) => {
          await mintedCardsGate;
          return route.fallback();
        });
        try {
          const panel = dialog.getByRole("tabpanel");
          // The vote explanation is still collapsing after Save finishes.
          // Compare the settled section with its replacement loading state.
          await panel.evaluate(async (element) => {
            const animations = element
              .getAnimations({ subtree: true })
              .filter((animation) =>
                Number.isFinite(animation.effect?.getTiming().iterations)
              );
            await Promise.all(
              animations.map((animation) =>
                animation.finished.catch(() => undefined)
              )
            );
          });
          const previousPanel = await panel.boundingBox();
          expect(previousPanel).not.toBeNull();
          await dialog
            .getByRole("tab", { name: "Minted to Memes", exact: true })
            .click();
          await expect(
            panel.getByText("Loading minted memes...", { exact: true })
          ).toBeVisible();
          const loadingPanel = await panel.boundingBox();
          expect(loadingPanel).not.toBeNull();
          expect(
            Math.abs(loadingPanel!.height - previousPanel!.height)
          ).toBeLessThan(1);
          await page.screenshot({
            path: testInfo.outputPath("artist-tab-loading-stable-height.png"),
          });
        } finally {
          releaseMintedCards?.();
        }
        const winnerCard = dialog.getByTestId("trophy-item-winner");
        const openWinner = winnerCard.getByRole("button", {
          name: "Open Minted GIF artwork",
          exact: true,
        });
        const olderCard = dialog.getByTestId("trophy-item-prevote");
        await expect(
          winnerCard.getByLabel("Image - GIF", { exact: true })
        ).toBeVisible();
        const olderIndicator = olderCard.getByLabel("Video - MP4", {
          exact: true,
        });
        await expect(olderIndicator).toBeVisible();
        const originalViewport = page.viewportSize()!;
        const mintedWidths =
          testInfo.project.name === "web-mobile-chromium"
            ? [320, originalViewport.width]
            : [originalViewport.width];
        for (const width of mintedWidths) {
          await page.setViewportSize({ ...originalViewport, width });
          for (const [card, label, title] of [
            [winnerCard, "Image - GIF", "Minted GIF artwork"],
            [olderCard, "Video - MP4", "Older video Meme"],
          ] as const) {
            await expect
              .poll(async () => {
                const media = await card
                  .getByLabel(label, { exact: true })
                  .boundingBox();
                const heading = await card
                  .getByRole("heading", { name: title })
                  .boundingBox();
                if (!media || !heading) return false;
                return (
                  media.x + media.width < heading.x &&
                  Math.abs(
                    media.y + media.height / 2 - heading.y - heading.height / 2
                  ) < 2
                );
              })
              .toBe(true);
          }
          if (width < 640) {
            const tablist = dialog.getByRole("tablist", {
              name: "Submission categories",
            });
            await expect
              .poll(() =>
                tablist.evaluate((element) => {
                  const group = element.firstElementChild!;
                  const buttons = [...element.querySelectorAll('[role="tab"]')];
                  const groupBox = group.getBoundingClientRect();
                  return (
                    Math.abs(groupBox.width - element.clientWidth) <= 1 &&
                    element.scrollWidth <= element.clientWidth &&
                    buttons.every(
                      (button) =>
                        button.getBoundingClientRect().width >=
                        groupBox.width / 2 - 10
                    )
                  );
                })
              )
              .toBe(true);
          }
          await expectArtworkTitleHitTarget(
            winnerCard.getByRole("heading", { name: "Minted GIF artwork" }),
            openWinner
          );
          await expectNoHorizontalOverflow(page);
        }
        await expect(olderCard.getByRole("link")).toHaveAttribute(
          "href",
          "/the-memes/136"
        );
        await olderIndicator.scrollIntoViewIfNeeded();
        await olderIndicator.focus();
        await olderIndicator.press("Enter");
        const tooltip = page
          .getByRole("tooltip", { includeHidden: true })
          .filter({ hasText: /^Video - MP4$/ })
          .filter({ visible: true });
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toHaveCSS("position", "fixed");
        await expect(tooltip).toHaveCSS("z-index", "1000002");
        await expect(tooltip).toHaveCSS("opacity", "1");
        await expect(tooltip).toBeInViewport({ ratio: 1 });
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("artist-minted-media-indicators.png"),
        });
        if (!app && testInfo.project.name === "web-desktop-chromium") {
          await openWinner.focus();
          await page.keyboard.press("Enter");
          await expect(winnerCard).toBeHidden();
          await expect
            .poll(() => new URL(page.url()).searchParams.get("drop"))
            .toBe(entryDropId("beta"));
        }
        expect(sandbox.requests).toHaveLength(1);
      }
      if (
        popup === "artist submissions" &&
        (app || testInfo.project.use.hasTouch)
      ) {
        await dialog
          .getByRole("tab", { name: "Active Submissions", exact: true })
          .click();
        const savedSlider = dialog.getByRole("slider");
        await expect(savedSlider).toBeVisible();
        await expect(savedSlider).toHaveAttribute("aria-valuetext", "-25 TDH");
        await expect(dialog.getByText("-25", { exact: true })).toBeVisible();
        await expect(explain).toBeVisible();
        await expect(
          dialog.getByRole("button", { name: "Edit vote" })
        ).toHaveCount(0);
        await savedSlider.focus();
        await expect(savedSlider).toBeFocused();
        await numeric.click();
        await expect(input).toHaveValue("-25");
        expect(sandbox.requests).toHaveLength(1);
      }
      if (app && testInfo.project.use.hasTouch) {
        if (popup === "participant entries") await numeric.click();
        await explain.check();
        await rationale.fill("A native preview reply draft");
        if (android) {
          await page.waitForFunction(() => {
            const runtime = globalThis as typeof globalThis & {
              __playwrightKeyboardListeners?: string[];
            };
            return runtime.__playwrightKeyboardListeners?.includes(
              "keyboardWillShow"
            );
          });
          const layout = dialog.getByTestId("artist-preview-app-layout");
          const root = page.locator("html");
          await expect(root).toHaveAttribute(
            "data-layout-viewport-locked",
            "true"
          );
          const viewportHeight = await page.evaluate(() => innerHeight);
          expect(await emitNativeKeyboard(page, "keyboardWillShow", 300)).toBe(
            false
          );
          await expect(page.locator("html")).toHaveCSS(
            "--native-keyboard-layout-transition-duration",
            "0ms"
          );
          await expect(layout).toHaveCSS("transition-duration", "0s");
          await expect(layout).toHaveCSS("height", `${viewportHeight - 300}px`);
          await expect(root).toHaveAttribute(
            "data-layout-viewport-locked",
            "true"
          );
          expect(await emitNativeKeyboard(page, "keyboardDidShow", 300)).toBe(
            false
          );
          await expect(rationale).toBeFocused();
          try {
            await expect(rationale).toBeInViewport({ ratio: 1 });
          } catch (error) {
            const geometry = await rationale
              .evaluate((field) => {
                const ancestors = [];
                let element: Element | null = field;
                while (element) {
                  const box = element.getBoundingClientRect();
                  const style = getComputedStyle(element);
                  ancestors.push({
                    tag: element.tagName,
                    id: element.id,
                    testId: element.getAttribute("data-testid"),
                    classes: element.getAttribute("class"),
                    rect: {
                      x: box.x,
                      y: box.y,
                      width: box.width,
                      height: box.height,
                      top: box.top,
                      bottom: box.bottom,
                    },
                    scrollTop: element.scrollTop,
                    scrollHeight: element.scrollHeight,
                    clientHeight: element.clientHeight,
                    overflowX: style.overflowX,
                    overflowY: style.overflowY,
                    gridTemplateRows: style.gridTemplateRows,
                  });
                  element = element.parentElement;
                }
                return {
                  viewport: {
                    width: innerWidth,
                    height: innerHeight,
                    visualHeight: visualViewport?.height,
                    visualOffsetTop: visualViewport?.offsetTop,
                  },
                  ancestors,
                };
              })
              .catch(() => null);
            const geometryPath = testInfo.outputPath(
              "android-rationale-clipping-geometry.json"
            );
            await writeFile(
              geometryPath,
              JSON.stringify(geometry, null, 2)
            ).catch(() => undefined);
            await testInfo
              .attach("android-rationale-clipping-geometry", {
                path: geometryPath,
                contentType: "application/json",
              })
              .catch(() => undefined);
            throw error;
          }
          await expect(rationale).toHaveValue("A native preview reply draft");
          await expect(input).toHaveValue("-25");
          await expect(save).toHaveAccessibleName("Vote -25 TDH");
          await expectNoHorizontalOverflow(page);
          await page.screenshot({
            path: testInfo.outputPath("android-artist-preview-keyboard.png"),
          });
          expect(await emitNativeKeyboard(page, "keyboardWillHide")).toBe(
            false
          );
          await expect(page.locator("html")).toHaveCSS(
            "--native-keyboard-layout-transition-duration",
            "0ms"
          );
          await expect(layout).toHaveCSS("height", `${viewportHeight}px`);
          expect(await emitNativeKeyboard(page, "keyboardDidHide")).toBe(false);
          await expect(root).toHaveAttribute(
            "data-layout-viewport-locked",
            "true"
          );
          await expect(rationale).toHaveValue("A native preview reply draft");
          await expect(input).toHaveValue("-25");
          expect(await emitNativeKeyboard(page, "keyboardWillShow", 300)).toBe(
            false
          );
          expect(await emitNativeKeyboard(page, "keyboardDidShow", 300)).toBe(
            false
          );
          await dialog
            .getByRole("button", { name: "Close panel", exact: true })
            .click();
          await expect(dialog).toHaveCount(0);
          await expect(root).toHaveAttribute(
            "data-layout-viewport-locked",
            "true"
          );
          expect(await emitNativeKeyboard(page, "keyboardWillHide")).toBe(
            false
          );
          expect(await emitNativeKeyboard(page, "keyboardDidHide")).toBe(false);
          await expect(root).not.toHaveAttribute("data-layout-viewport-locked");
        } else {
          await verifyNativePreviewKeyboard(
            page,
            dialog,
            page
              .getByRole("main", { includeHidden: true })
              .locator('[data-competition-entry="entry-alpha"]')
              .first(),
            dialog.getByRole("button", { name: "Close panel", exact: true }),
            testInfo,
            popup === "artist submissions"
              ? "artist-preview"
              : "participant-preview",
            rationale
          );
        }
        expect(sandbox.requests).toHaveLength(1);
      }
    });
  }

  test("restores Explain vote in the competition vote dialog", async ({
    page,
    browserName,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.setCreditType("alpha", "TDH_PLUS_XTDH");
    const replies: Record<string, unknown>[] = [];
    await page.route("**/api/drops", async (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      const body = route.request().postDataJSON() as Record<string, unknown>;
      replies.push(body);
      return route.fulfill({
        json: {
          ...body,
          id: "00000000-0000-4000-8000-000000000590",
          wave: { id: WAVE },
          author: { id: PROFILE },
          created_at: Date.now(),
          parts: [
            { part_id: 1, content: "My competition rationale", media: [] },
          ],
        },
      });
    });
    await page.goto(`${ROOT}/alpha?drop=${entryDropId("alpha")}`);
    await dismissNextDevTools(page);
    const detail = page
      .getByRole("main")
      .locator("[data-video-viewport]")
      .filter({
        has: page.getByRole("button", { name: "Close panel", exact: true }),
      });
    await expect(
      detail.getByText("Recorded alpha entry", { exact: true })
    ).toBeVisible({ timeout: 30000 });
    await detail.getByRole("button", { name: "Vote", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Vote for this artwork" });
    await expectVoteSurface(dialog, testInfo.project.use.hasTouch === true);
    const toggle = dialog.getByRole("switch", { name: "Explain vote" });
    await expect(toggle).not.toBeChecked();
    const voteHeading = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("[data-vote-panel-header]")
      .getByText("Your vote", { exact: true });
    const modeTabs = dialog.getByRole("group", { name: "Vote input mode" });
    const expectCenteredVoteHeader = async () => {
      const labelBox = await voteHeading.boundingBox();
      const tabsBox = await modeTabs.boundingBox();
      expect(labelBox).not.toBeNull();
      expect(tabsBox).not.toBeNull();
      expect(labelBox!.x + labelBox!.width).toBeLessThan(tabsBox!.x);
      expect(
        Math.abs(
          labelBox!.y + labelBox!.height / 2 - tabsBox!.y - tabsBox!.height / 2
        )
      ).toBeLessThan(2);
    };
    await expectCenteredVoteHeader();
    const creditSummary = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("dl");
    await expect(creditSummary).toHaveClass(/tw-sr-only/);
    await expect(creditSummary.getByRole("term")).toHaveText([
      "Remaining credits",
      "Spent credits",
      "Available credits",
    ]);
    await expect(creditSummary.getByRole("definition")).toHaveText([
      "100 TDH",
      "0",
      "100",
    ]);
    const creditGroups = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("[data-vote-credits] > span");
    await expect(creditGroups).toHaveText(["100 TDH left", "0 of 100 spent"]);
    const creditBoxes = await Promise.all([
      creditGroups.nth(0).boundingBox(),
      creditGroups.nth(1).boundingBox(),
    ]);
    for (const box of creditBoxes) {
      expect(box).not.toBeNull();
      // The summary can wrap between groups, but each group stays on one line.
      expect(box!.height).toBeLessThanOrEqual(18);
    }
    const range = dialog.getByRole("slider");
    await expect(range).toHaveCount(1);
    await expect(range).toHaveAccessibleName("Your vote amount");
    const voteSlider = await range.boundingBox();
    expect(voteSlider).not.toBeNull();
    expect(creditBoxes[0]!.y).toBeGreaterThan(voteSlider!.y);
    const closedVoteHeight = await expectVoteHeight(dialog);
    const thumb = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("[data-vote-slider-thumb]");
    await modeTabs
      .getByRole("button", { name: "Numeric", exact: true })
      .focus();
    // WebKit's default traversal includes range controls with Option-Tab.
    const tabKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
    // The track and thumb adjust the same vote and share one keyboard stop.
    await page.keyboard.press(tabKey);
    await expect(range).toBeFocused();
    await expect(thumb).toHaveCSS("outline-style", "solid");
    await expect(thumb).toHaveCSS("outline-width", "2px");
    await expect(
      dialog.getByRole("slider").locator("xpath=ancestor::fieldset[1]")
    ).toHaveCSS("box-shadow", "none");
    // One expanded native hit target covers both the track and the zero thumb.
    expect(
      await range.evaluate((input) => {
        const rect = input.getBoundingClientRect();
        const y = rect.top + rect.height / 2;
        return [0.1, 0.5, 0.9].every(
          (x) =>
            document.elementFromPoint(rect.left + rect.width * x, y) === input
        );
      })
    ).toBe(true);
    await page.keyboard.press("Home");
    await expect(range).toHaveValue("-100");
    await expect(range).toHaveAttribute("aria-valuetext", "-100 TDH");
    await page.keyboard.press("End");
    await expect(range).toHaveValue("100");
    await expect(range).toHaveAttribute("aria-valuetext", "100 TDH");
    // Restore the initial zero vote before exercising the numeric controls.
    for (let step = 0; step < 5; step++) {
      await page.keyboard.press("PageDown");
    }
    await expect(range).toHaveAttribute("aria-valuetext", "0 TDH");
    await page.keyboard.press(tabKey);
    await expect(range).not.toBeFocused();
    await page.keyboard.press(`Shift+${tabKey}`);
    await expect(range).toBeFocused();
    await expect(thumb).toHaveCSS("outline-style", "solid");
    await expect(thumb).toHaveCSS("outline-width", "2px");
    await voteHeading.click();
    await expect(thumb).not.toHaveCSS("outline-style", "solid");
    await dialog.getByRole("button", { name: "Numeric", exact: true }).click();
    await expectCenteredVoteHeader();
    await expectVoteHeight(dialog, closedVoteHeight);
    const input = dialog.getByRole("spinbutton", { name: "Your vote" });
    const stepper = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("[data-vote-numeric-stepper]");
    await expect(stepper).toHaveCSS("border-top-width", "1px");
    const increase = stepper.getByRole("button", { name: "Increase vote" });
    const decrease = stepper.getByRole("button", { name: "Decrease vote" });
    await expect(
      dialog.getByRole("button", { name: /^[+-]\d+%$/ })
    ).toHaveCount(4);
    await dialog.getByRole("button", { name: "+50%", exact: true }).click();
    await expect(input).toHaveValue("50");
    if (testInfo.project.use.hasTouch) await increase.tap();
    else await increase.click();
    await expect(input).toHaveValue("51");
    await decrease.focus();
    await page.keyboard.press("Enter");
    await expect(input).toHaveValue("50");
    await dialog.getByRole("button", { name: "-100%", exact: true }).click();
    await expect(input).toHaveValue("-100");
    expect(sandbox.requests).toHaveLength(0);
    await input.fill("25");
    await toggle.check();
    await expect(toggle).toBeChecked();
    const rationale = dialog.getByLabel("Optional rationale reply");
    await expect(rationale).toHaveValue("");
    await expect(rationale).toHaveAttribute(
      "placeholder",
      "Vote rationale (+25 at time of posting):"
    );
    await rationale.pressSequentially("My competition rationale");
    await expect(rationale).toHaveValue("My competition rationale");
    await verifyVoteBreakpoints(
      page,
      dialog,
      testInfo,
      "competition-vote-layout"
    );
    const expandedVoteHeight = await expectVoteHeight(dialog);
    await modeTabs.getByRole("button", { name: "Slider", exact: true }).click();
    await expectVoteHeight(dialog, expandedVoteHeight);
    await modeTabs
      .getByRole("button", { name: "Numeric", exact: true })
      .click();
    await expectVoteHeight(dialog, expandedVoteHeight);
    await expect(
      dialog.getByRole("spinbutton", { name: "Your vote" })
    ).toHaveValue("25");
    await expect(rationale).toHaveValue("My competition rationale");
    const save = dialog.getByRole("button", {
      name: "Vote +25 TDH",
      exact: true,
    });
    await expect(save).toBeEnabled();
    const inputBox = (await stepper.boundingBox())!;
    const explainBox = (await toggle.boundingBox())!;
    const rationaleBox = (await rationale.boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(explainBox.y).toBeGreaterThanOrEqual(inputBox.y + inputBox.height);
    expect(rationaleBox.y).toBeGreaterThanOrEqual(
      explainBox.y + explainBox.height
    );
    expect(saveBox.y).toBeGreaterThanOrEqual(
      rationaleBox.y + rationaleBox.height
    );
    expect(Math.abs(saveBox.x - inputBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(saveBox.width - inputBox.width)).toBeLessThanOrEqual(1);
    expect(saveBox.height).toBeGreaterThanOrEqual(44);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("competition-vote-with-reply.png"),
    });
    await save.click();
    await expect.poll(() => replies.length).toBe(1);
    expect(sandbox.requests[0]?.body).toMatchObject({ value: 25 });
    expect(replies[0]).toMatchObject({
      wave_id: WAVE,
      reply_to: { drop_id: entryDropId("alpha"), drop_part_id: 1 },
      parts: [expect.objectContaining({ content: "My competition rationale" })],
    });
    await expect(dialog).toHaveCount(0);
  });

  test("shares voting controls in a legacy drop dialog without competition context", async ({
    page,
    browserName,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const wave = {
      ...fixture.wave,
      wave: { ...fixture.wave.wave, type: "RANK" },
      voting: { ...fixture.wave.voting, credit_type: "TDH" },
    };
    const drop = {
      ...fixture.drops[0],
      id: entryDropId("alpha"),
      title: "Legacy voting artwork",
      drop_type: "PARTICIPATORY",
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        is_additional_action_promised: false,
        voting: {
          is_open: true,
          total_votes_given: 0,
          current_calculated_vote: 0,
          predicted_final_vote: 0,
          voters_count: 0,
          place: 1,
          context_profile_context: {
            can_vote: true,
            min: -10_000_000,
            max: 10_000_000,
            current: 0,
          },
        },
      },
    };
    await installCollaborationDropFixture(page, () => ({ wave, drop }));
    await page.route(
      `**/v3/waves/${WAVE}/drops/${drop.id}/competition-context`,
      (route) =>
        route.fulfill({
          json: { competition: null, entry: null, vote_summary: null },
        })
    );
    await page.goto(`${ROOT}/alpha?drop=${drop.id}`);
    await dismissNextDevTools(page);
    const detail = page
      .getByRole("main")
      .locator("[data-video-viewport]")
      .filter({
        has: page.getByRole("button", { name: "Close panel", exact: true }),
      });
    await detail.getByRole("button", { name: "Vote", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Vote for this artwork" });
    await expectVoteSurface(dialog, testInfo.project.use.hasTouch === true);
    const panel = dialog.getByRole("group", {
      name: "Vote controls",
      exact: true,
    });
    const header = dialog
      .getByRole("group", { name: "Vote controls", exact: true })
      .locator("[data-vote-panel-header]");
    await expect(header.getByText("Your vote", { exact: true })).toBeVisible();
    const mode = header.getByRole("group", { name: "Vote input mode" });
    await expect(mode).toHaveCount(1);
    const closedVoteHeight = await expectVoteHeight(dialog);
    await mode.getByRole("button", { name: "Numeric", exact: true }).click();
    await expectVoteHeight(dialog, closedVoteHeight);
    // The wave adapter retains its grouped text input inside the shared stepper.
    const input = panel.getByRole("textbox", {
      name: "Your vote",
      exact: true,
    });
    const decrease = panel.getByRole("button", { name: "Decrease vote" });
    const increase = panel.getByRole("button", { name: "Increase vote" });
    // WebKit follows Safari's default: Option-Tab includes clickable controls.
    const nextControlKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await decrease.focus();
    await page.keyboard.press("Enter");
    await expect(input).toHaveValue("-1");
    await page.keyboard.press(nextControlKey);
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS("outline-style", "solid");
    await expect(input).toHaveCSS("outline-width", "2px");
    await page.keyboard.press(nextControlKey);
    await expect(increase).toBeFocused();
    await page.keyboard.press(" ");
    await expect(input).toHaveValue("0");
    await increase.click();
    await expect(input).toHaveValue("1");
    if (testInfo.project.use.hasTouch) {
      await input.fill("0");
      await increase.tap();
      await expect(input).toHaveValue("1");
    }
    const shortcuts = panel.getByRole("button", { name: /^[+-]\d+%$/ });
    await expect(shortcuts).toHaveCount(4);
    await panel.getByRole("button", { name: "+100%", exact: true }).click();
    await expect(input).toHaveValue("10,000,000");
    await panel.getByRole("button", { name: "-50%", exact: true }).click();
    await expect(input).toHaveValue("-5,000,000");
    await input.fill("5000000");
    const viewport = page.viewportSize()!;
    try {
      await page.setViewportSize({ ...viewport, width: 320 });
      await expect(input).toHaveValue("5,000,000");
      const largeValue = await input.evaluate((element: HTMLInputElement) => {
        const style = getComputedStyle(element);
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Text measurement unavailable");
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        return {
          available:
            element.clientWidth -
            parseFloat(style.paddingLeft) -
            parseFloat(style.paddingRight),
          needed: context.measureText(element.value).width,
        };
      });
      expect(largeValue.available).toBeGreaterThanOrEqual(largeValue.needed);
      for (const button of [decrease, increase]) {
        const box = (await button.boundingBox())!;
        expect(box.width).toBeGreaterThanOrEqual(40);
        expect(box.height).toBeGreaterThanOrEqual(40);
      }
      await expectNoHorizontalOverflow(page);
      await panel.screenshot({
        path: testInfo.outputPath("legacy-large-numeric-320.png"),
      });
    } finally {
      await page.setViewportSize(viewport);
    }
    await input.fill("-25");
    const save = panel.getByRole("button", {
      name: "Vote -25 TDH",
      exact: true,
    });
    await expect(save).toBeEnabled();
    await mode.getByRole("button", { name: "Slider", exact: true }).click();
    await expect(panel.getByRole("slider").first()).toBeVisible();
    await expectVoteHeight(dialog, closedVoteHeight);
    await expect(save).toBeEnabled();
    await mode.getByRole("button", { name: "Numeric", exact: true }).click();
    await expect(input).toHaveValue("-25");
    await expectVoteHeight(dialog, closedVoteHeight);
    const explain = panel.getByRole("switch", { name: "Explain vote" });
    await explain.check();
    const rationale = panel.getByLabel("Optional rationale reply");
    await rationale.fill("A legacy rationale draft");
    const expandedVoteHeight = await expectVoteHeight(dialog);
    await mode.getByRole("button", { name: "Slider", exact: true }).click();
    await expectVoteHeight(dialog, expandedVoteHeight);
    await expect(rationale).toHaveValue("A legacy rationale draft");
    await verifyVoteBreakpoints(page, dialog, testInfo, "legacy-vote-layout");
    await expect(save).toHaveAccessibleName("Vote -25 TDH");
    const panelBox = (await panel.boundingBox())!;
    const explainBox = (await explain.boundingBox())!;
    const rationaleBox = (await rationale.boundingBox())!;
    const saveBox = (await save.boundingBox())!;
    expect(rationaleBox.y).toBeGreaterThanOrEqual(
      explainBox.y + explainBox.height
    );
    expect(saveBox.y).toBeGreaterThanOrEqual(
      rationaleBox.y + rationaleBox.height
    );
    expect(Math.abs(saveBox.x - panelBox.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(saveBox.width - panelBox.width)).toBeLessThanOrEqual(1);
    expect(saveBox.height).toBeGreaterThanOrEqual(44);
    await save.click({ trial: true });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("legacy-shared-voting-controls.png"),
    });
    expect(sandbox.requests).toHaveLength(0);
  });

  for (const { chatEnabled, hideGroupMetadata, label } of [
    { chatEnabled: true, hideGroupMetadata: false, label: "restricted" },
    {
      chatEnabled: true,
      hideGroupMetadata: true,
      label: "hidden without metadata",
    },
    { chatEnabled: false, hideGroupMetadata: true, label: "disabled" },
  ]) {
    test(`reviews competition access with parent chat ${label}`, async ({
      page,
    }) => {
      await installCompetitionApi(page);
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
      );
      const parent = await response.json();
      parent.visibility.scope.group = null;
      parent.chat.enabled = chatEnabled;
      parent.chat.scope.group = hideGroupMetadata
        ? { is_hidden: true }
        : {
            id: "parent-chat-club",
            name: "Parent Chat Club",
            is_hidden: true,
          };
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: parent })
      );
      await page.goto(ROOT);
      await openNewCompetition(page);
      await page
        .getByRole("combobox", { name: "Decision type", exact: true })
        .click();
      await page.getByRole("option", { name: "Approve", exact: true }).click();
      await page
        .getByLabel("Decision name", { exact: true })
        .fill("Parent chat review");
      await dismissNextDevTools(page);
      // Use normal keyboard activation so the development toolbar cannot cover Next.
      for (let step = 0; step < 4; step++) {
        await page
          .getByRole("button", { name: "Next", exact: true })
          .press("Enter");
      }
      await page
        .getByRole("textbox", { name: "Approval threshold", exact: true })
        .fill("50");
      await page
        .getByRole("button", { name: "Next", exact: true })
        .press("Enter");
      await expect(
        page.getByRole("radio", { name: /^(Rep|NIC)$/ })
      ).toHaveCount(0);
      await expect(
        page.getByRole("checkbox", { name: /Show outcomes/ })
      ).toHaveCount(0);
      if (!chatEnabled) {
        await page
          .getByRole("button", { name: "Add outcome", exact: true })
          .press("Enter");
        await page
          .getByRole("textbox", { name: "Manual action", exact: true })
          .fill("Recognize the winner");
        await page.getByRole("button", { name: "Save", exact: true }).click();
      }
      for (let step = 0; step < 2; step++) {
        await page
          .getByRole("button", { name: "Next", exact: true })
          .press("Enter");
      }
      await expect(
        page.getByText(
          chatEnabled
            ? "Chat is limited to its selected group. Submission group access is public. Voting access is separate."
            : "Chat is disabled. Submission group access is public. Voting access is separate.",
          { exact: true }
        )
      ).toBeVisible();
      // Competition review omits parent-wave access rows; only the accurate
      // summary above describes chat, including when its group ID is hidden.
      await expect(page.getByText("Chat access", { exact: true })).toHaveCount(
        0
      );
      await expectNoHorizontalOverflow(page);
    });
  }

  test("batches visible chat feed entries and skips ordinary chat context reads", async ({
    page,
    baseURL,
  }) => {
    await installCompetitionApi(page);
    const feedUrl = `/api/v2/waves/${WAVE}/drops`;
    const response = await page.request.get(
      `${getSandboxApiOrigin(baseURL)}${feedUrl}`
    );
    expect(response.ok()).toBe(true);
    const feed = await response.json();
    const first = feed.drops[0];
    const artworks = [entryDropId("alpha"), entryDropId("beta")].map(
      (id, index) => ({
        ...first,
        id,
        serial_no: first.serial_no + index + 1,
        content: `Feed entry ${index + 1}`,
        drop_type: "CHAT",
        submission_context: {
          voting: {
            current_calculated_vote: 12345 + index,
            context_profile_context: { current: index ? 0 : -123456789 },
          },
        },
      })
    );
    await installArtworkCompetitionResources(
      page,
      WAVE,
      feed.wave,
      () => artworks
    );
    const entryIds = ["entry-alpha", `entry-${entryDropId("beta")}`];
    const ordinaryId = "00000000-0000-4000-8000-000000000538";
    const fixtureDropIds = new Set([
      ordinaryId,
      ...artworks.map(({ id }) => id),
    ]);
    await page.route(`**${feedUrl}?**`, (route) =>
      route.fulfill({
        json: {
          wave: { ...feed.wave, has_competition: true },
          drops: [
            ...artworks
              .map((drop, index) => ({
                ...drop,
                submission_context: undefined,
                competition_entry: {
                  competition_id: "alpha",
                  entry_id: entryIds[index],
                },
              }))
              .reverse(),
            {
              ...first,
              id: ordinaryId,
              content: "Ordinary feed message",
              competition_entry: null,
            },
          ],
        },
      })
    );
    const batches: string[] = [];
    const perDrop: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.pathname.endsWith("/alpha/entry-contexts")) {
        batches.push(url.searchParams.get("entry_ids") ?? "");
      }
      const dropId = url.pathname.split("/").at(-2);
      // The sandbox's server seed also mounts legacy drops before the browser
      // feed fixture loads. The test follows the rows served by this fixture.
      if (
        url.pathname.endsWith("/competition-context") &&
        dropId &&
        fixtureDropIds.has(dropId)
      ) {
        perDrop.push(url.pathname);
      }
    });
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await expect(
      page.getByText("Ordinary feed message", { exact: true })
    ).toBeVisible();
    await expect(page.getByText("12,345", { exact: true })).toBeVisible();
    await expect(page.getByText("12,346", { exact: true })).toBeVisible();
    const posts = page.getByRole("main").locator("[data-wave-drop-id]");
    const voted = posts.filter({ hasText: "Feed entry 1" });
    const untouched = posts.filter({ hasText: "Feed entry 2" });
    await expect(
      voted.getByRole("button", {
        name: "You: -123,456,789 TDH Edit vote",
        exact: true,
      })
    ).toBeVisible();
    await expect(voted.getByText("Your votes:", { exact: true })).toHaveCount(
      0
    );
    await expect(
      untouched.getByRole("button", { name: "Vote", exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    expect(batches.length).toBeGreaterThan(0);
    // Each batch must cover both rows. A profile change or a polling refresh
    // can trigger another batch while the loaded page is settling.
    for (const batch of batches) {
      expect(new Set(batch.split(","))).toEqual(new Set(entryIds));
    }
    expect(perDrop).toEqual([]);
  });

  test("renders frozen CHAT deep links with submission voting controls", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`${ROOT}/alpha?drop=${entryDropId("alpha")}`);
    // The development-only indicator can cover the mobile vote action.
    await page.addStyleTag({
      content: "nextjs-portal { display: none !important; }",
    });
    const detail = page
      .getByRole("main")
      .locator("[data-video-viewport]")
      .filter({
        has: page.getByRole("button", { name: "Close panel", exact: true }),
      });
    await expect(
      detail.getByText("Recorded alpha entry", { exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect(
      detail.getByRole("button", { name: "Vote", exact: true })
    ).toBeVisible();
    await expect(page.getByTestId("single-drop-loading")).toHaveCount(0);
    // Finish the backing leaderboard's initial lookup before measuring modal requests.
    await expect(
      page
        .getByRole("main", { includeHidden: true })
        .locator('[data-competition-entry="entry-alpha"]')
    ).toBeAttached({ timeout: 30000 });
    let releaseContext!: () => void;
    const contextGate = new Promise<void>((resolve) => {
      releaseContext = resolve;
    });
    let releaseRefresh!: () => void;
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve;
    });
    try {
      // The detail polls context independently. Opening the known entry must
      // remain usable while that endpoint is unavailable, even during a poll.
      await page.route(
        `**/v3/waves/${WAVE}/drops/${entryDropId("alpha")}/competition-context`,
        async (route) => {
          await contextGate;
          return route.fulfill({
            status: 503,
            json: { message: "Unavailable" },
          });
        }
      );
      await detail.getByRole("button", { name: "Vote", exact: true }).click();
      const dialog = page.getByRole("dialog", {
        name: "Vote for this artwork",
      });
      const save = dialog.getByRole("button", {
        name: /^Vote [+-]?[\d,]+ TDH$/,
      });
      await expect(save).toBeVisible();
      await expect(save).toHaveAccessibleName("Vote 0 TDH");
      await expect(
        dialog.getByText(/Enter a whole number between/)
      ).toHaveCount(0);
      for (const limit of ["-100", "+100"]) {
        const label = dialog.getByText(limit, { exact: true });
        await expect(label).toBeVisible();
        await expect
          .poll(async () => {
            const labelBox = await label.boundingBox();
            const saveBox = await save.boundingBox();
            return labelBox && saveBox
              ? saveBox.y - labelBox.y - labelBox.height
              : Number.NEGATIVE_INFINITY;
          })
          .toBeGreaterThanOrEqual(12);
      }
      await page.screenshot({
        path: testInfo.outputPath("competition-vote-slider.png"),
      });
      await save.click({ trial: true });
      await expectNoHorizontalOverflow(page);
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      const input = dialog.getByRole("spinbutton", { name: "Your vote" });
      await expect(input).toHaveAttribute("min", "-100");
      await expect(input).toHaveAttribute("max", "100");
      await expect(
        dialog.getByText(/Enter a whole number between/)
      ).toHaveCount(0);
      await input.fill("-25");
      await expect(save).toHaveAccessibleName("Vote -25 TDH");
      let holdRefresh = false;
      await page.route("**/api/**", async (route) => {
        const request = route.request();
        if (request.method() === "PUT" && request.url().endsWith("/votes/me")) {
          holdRefresh = true;
        } else if (holdRefresh && request.method() === "GET") {
          await refreshGate;
        }
        return route.fallback();
      });
      await save.click();
      await expect(dialog).toHaveCount(0);
      expect(sandbox.requests).toHaveLength(1);
      expect(sandbox.requests[0]?.body).toMatchObject({ value: -25 });
      const saved = detail
        .getByText("Your votes:", { exact: true })
        .locator("..");
      await expect(saved).toHaveText("Your votes: -25 TDH");
      const reopenVote = detail.getByRole("button", {
        name: "Edit vote",
        exact: true,
      });
      await expect(reopenVote).toHaveCSS("height", "40px");
      if (!testInfo.project.use.hasTouch) {
        await expect(
          detail
            .getByRole("button", { name: "Edit vote", exact: true })
            .locator("..")
        ).toHaveCSS("height", "54px");
      }
      await reopenVote.focus();
      await expect(reopenVote).toBeFocused();
      await page.screenshot({
        path: testInfo.outputPath("saved-vote.png"),
        animations: "disabled",
      });
      await reopenVote.press("Enter");
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      await expect(input).toHaveValue("-25");
      await expect(
        dialog.getByText("75", { exact: true }).filter({ visible: true })
      ).toBeVisible();
      await expect(
        dialog.getByText("Loading decision…", { exact: true })
      ).toHaveCount(0);
      const refreshed = page.waitForResponse(
        (response) =>
          response.url().includes("/competitions/alpha/credits/me") &&
          response.ok()
      );
      releaseRefresh();
      await refreshed;
      await expect(input).toHaveValue("-25");
      await expect(
        dialog.getByText("75", { exact: true }).filter({ visible: true })
      ).toBeVisible();
    } finally {
      releaseContext();
      releaseRefresh();
    }
  });

  test("shows linked NFT artwork in grid and content-only leaderboard views", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const origin = getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]);
    const response = await page.request.get(
      `${origin}/api/v2/waves/${WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    const href =
      "https://www.transient.xyz/nfts/ethereum/0x29171a6d9471ff51f9501da8ef7373afeabd3eac/1";
    const mediaUri =
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/linked-nft.png";
    await page.route(
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/**/linked-nft.png",
      (route) =>
        route.fulfill({
          path: "public/artwork-documentation/examples/an-alteration.png",
          contentType: "image/png",
        })
    );
    await installCollaborationDropFixture(page, () => ({
      wave: fixture.wave,
      drop: {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        title: null,
        content: href,
        media: [],
      },
    }));
    let nftLinkReads = 0;
    await page.route(
      (url) => url.pathname === "/api/nft-link",
      (route) => {
        nftLinkReads += 1;
        return route.fulfill({
          headers: { "Access-Control-Allow-Origin": "*" },
          json: {
            is_enrichable: true,
            validation_error: null,
            data: {
              name: "Linked NFT artwork",
              media_uri: mediaUri,
              last_successfully_updated: Date.now(),
            },
          },
        });
      }
    );
    await page.goto(`${ROOT}/alpha?tab=leaderboard`, {
      waitUntil: "domcontentloaded",
    });
    for (const view of ["Grid view", "Content only"]) {
      await page.getByRole("tab", { name: view, exact: true }).click();
      const card = page.getByTestId(
        `wave-leaderboard-grid-item-${entryDropId("alpha")}`
      );
      await expect.poll(() => nftLinkReads).toBeGreaterThan(0);
      const artwork = card.getByTestId("manifold-item-media").locator("img");
      await expect(artwork).toBeVisible({ timeout: 30000 });
      await expect
        .poll(() =>
          artwork.evaluate((image: HTMLImageElement) => image.naturalWidth)
        )
        .toBeGreaterThan(0);
      await expect(artwork).toHaveCSS("opacity", "1");
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`linked-nft-${view}.png`),
      });
    }
  });

  for (const entryPoint of ["leaderboard", "single submission"] as const) {
    test(`keeps iPhone voting aligned with the keyboard and the background still from ${entryPoint}`, async ({
      page,
      context,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Exercises the iOS keyboard bridge at the mobile viewport."
      );
      await installSurfaceSimulation(context, "capacitor-ios-sim", baseURL);
      await installCompetitionApi(page);
      await page.goto(
        entryPoint === "single submission"
          ? `${ROOT}/alpha?drop=${entryDropId("alpha")}`
          : `${ROOT}/alpha`
      );
      // The page first renders inside the app layout's loading fallback, and
      // everything under it remounts once the layout resolves, which closes
      // an open voting sheet. Vote only inside the resolved phone layout. The
      // stack is layout state with no accessible role, so read it directly.
      await expect
        .poll(
          () =>
            page.evaluate(
              () =>
                document.querySelector("[data-phone-navigation-stack]") !== null
            ),
          { timeout: 30000 }
        )
        .toBe(true);
      const leaderboardCard = page
        .getByRole("main")
        .locator('[data-competition-entry="entry-alpha"]');
      const voteSource =
        entryPoint === "single submission"
          ? page
              .getByRole("main")
              .locator("[data-video-viewport]")
              .filter({
                has: page.getByRole("button", {
                  name: "Close panel",
                  exact: true,
                }),
              })
          : leaderboardCard;
      // Single detail is portaled outside the wave layout. Measure the wave
      // behind it through its leaderboard card for either voting entry point.
      // The layout can remount while the sheet opens and closes, so find its
      // container from the current card on every read instead of holding one.
      // The open sheet hides the page from assistive tech, so include hidden
      // elements when finding the card's main.
      const backgroundCard = page
        .getByRole("main", { includeHidden: true })
        .locator('[data-competition-entry="entry-alpha"]');
      const findBackground = () =>
        backgroundCard.evaluateHandle((element) => {
          let parent = element.parentElement;
          while (
            parent &&
            !parent.style.height.includes("--layout-viewport-height")
          ) {
            parent = parent.parentElement;
          }
          if (!parent) throw new Error("Wave layout container missing");
          return parent;
        });
      const readBackgroundHeight = async () => {
        const background = await findBackground();
        try {
          return await background.evaluate(
            (element) => element.getBoundingClientRect().height
          );
        } finally {
          await background.dispose();
        }
      };
      await voteSource
        .getByRole("button", { name: "Vote", exact: true })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Vote for this artwork",
      });
      const closedVoteHeight = await expectVoteHeight(dialog);
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      await expectVoteHeight(dialog, closedVoteHeight);
      const input = dialog.getByRole("spinbutton", { name: "Your vote" });
      await input.fill("25");
      const backgroundHeight = await readBackgroundHeight();
      const emitKeyboard = (eventName: string, keyboardHeight = 0) =>
        emitNativeKeyboard(page, eventName, keyboardHeight);
      const hideKeyboard = async () => {
        await emitKeyboard("keyboardWillHide");
        await emitKeyboard("keyboardDidHide");
      };
      await page.waitForFunction(() => {
        const runtime = globalThis as typeof globalThis & {
          __playwrightKeyboardListeners?: string[];
        };
        return runtime.__playwrightKeyboardListeners?.includes(
          "keyboardWillShow"
        );
      });
      const sampleMotionFrom = (
        background: Awaited<ReturnType<typeof findBackground>>,
        eventName: "keyboardWillShow" | "keyboardWillHide",
        keyboardHeight = 300
      ) =>
        dialog.evaluate(
          async (element, { eventName, background, keyboardHeight }) => {
            const panel = element.querySelector<HTMLElement>(
              ".mobile-wrapper-dialog"
            );
            if (!panel) throw new Error("Voting sheet missing");
            const surface =
              panel.querySelector<HTMLElement>(".tw-rounded-t-2xl");
            if (!surface) throw new Error("Voting surface missing");
            // This reference follows the app's keyboard curve. It verifies frame
            // alignment, rather than merely checking the final keyboard clearance.
            const reference = document.createElement("div");
            reference.style.cssText =
              "position:fixed;left:-10px;width:1px;" +
              "bottom:var(--native-keyboard-inset-bottom,0px);" +
              "transition:bottom var(--native-keyboard-layout-transition-duration,0ms) var(--native-keyboard-layout-transition-easing,ease-out),max-height var(--native-keyboard-layout-transition-duration,0ms) var(--native-keyboard-layout-transition-easing,ease-out)";
            reference.style.height = `${surface.firstElementChild?.scrollHeight ?? surface.scrollHeight}px`;
            reference.style.maxHeight = surface.style.maxHeight;
            reference.style.setProperty(
              "--mobile-wrapper-dialog-keyboard-inset",
              "var(--native-keyboard-inset-bottom,0px)"
            );
            document.body.append(reference);
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve())
            );
            reference.getBoundingClientRect();
            const starting = {
              bottom: panel.getBoundingClientRect().bottom,
              height: surface.getBoundingClientRect().height,
            };
            const expectedBottom =
              innerHeight -
              (eventName === "keyboardWillShow" ? keyboardHeight : 0);
            const reducedMotion = matchMedia(
              "(prefers-reduced-motion: reduce)"
            ).matches;
            const backgroundBefore = {
              height: background.getBoundingClientRect().height,
              scroll: background.scrollTop,
            };
            const delivered = !globalThis.dispatchEvent(
              new CustomEvent(`playwright:${eventName}`, {
                detail: { keyboardHeight },
                cancelable: true,
              })
            );
            const frames: {
              elapsed: number;
              drift: number;
              top: number;
              backgroundMovement: number;
              bottom: number;
              heightDrift: number;
            }[] = [];
            const start = performance.now();
            try {
              while (performance.now() - start < 350) {
                await new Promise<void>((resolve) =>
                  requestAnimationFrame(() => resolve())
                );
                const box = panel.getBoundingClientRect();
                frames.push({
                  elapsed: performance.now() - start,
                  drift: box.bottom - reference.getBoundingClientRect().bottom,
                  top: box.top,
                  bottom: box.bottom,
                  heightDrift:
                    surface.getBoundingClientRect().height -
                    reference.getBoundingClientRect().height,
                  backgroundMovement: Math.max(
                    Math.abs(
                      background.getBoundingClientRect().height -
                        backgroundBefore.height
                    ),
                    Math.abs(background.scrollTop - backgroundBefore.scroll)
                  ),
                });
              }
            } finally {
              reference.remove();
            }
            return {
              delivered,
              frames,
              starting,
              expectedBottom,
              keyboardHeight,
              reducedMotion,
              settled: {
                bottom: panel.getBoundingClientRect().bottom,
                height: surface.getBoundingClientRect().height,
              },
            };
          },
          { eventName, background, keyboardHeight }
        );
      const sampleMotion = async (
        eventName: "keyboardWillShow" | "keyboardWillHide",
        keyboardHeight = 300
      ) => {
        const background = await findBackground();
        try {
          return await sampleMotionFrom(background, eventName, keyboardHeight);
        } finally {
          await background.dispose();
        }
      };
      const expectAlignedMotion = (
        motion: Awaited<ReturnType<typeof sampleMotion>>
      ) => {
        expect(motion.delivered).toBe(true);
        expect(motion.frames.length).toBeGreaterThan(2);
        expect(motion.settled.bottom).toBeCloseTo(motion.expectedBottom, 0);
        expect(
          Math.abs(motion.settled.bottom - motion.starting.bottom)
        ).toBeCloseTo(motion.keyboardHeight, 0);
        if (!motion.reducedMotion) {
          const minimum = Math.min(
            motion.starting.bottom,
            motion.settled.bottom
          );
          const maximum = Math.max(
            motion.starting.bottom,
            motion.settled.bottom
          );
          expect(
            motion.frames.some(
              (frame) =>
                frame.bottom > minimum + 1 && frame.bottom < maximum - 1
            )
          ).toBe(true);
        }
        expect(
          Math.max(...motion.frames.map((frame) => Math.abs(frame.drift)))
        ).toBeLessThan(2);
        expect(
          Math.max(...motion.frames.map((frame) => Math.abs(frame.heightDrift)))
        ).toBeLessThan(2);
        expect(
          Math.max(...motion.frames.map((frame) => frame.backgroundMovement))
        ).toBeLessThan(1);
        expect(
          Math.min(...motion.frames.map((frame) => frame.top))
        ).toBeGreaterThanOrEqual(40);
      };
      const motion = await sampleMotion("keyboardWillShow");
      await testInfo.attach("iPhone-voting-keyboard-frames", {
        body: JSON.stringify(motion),
        contentType: "application/json",
      });
      expectAlignedMotion(motion);
      expect(await readBackgroundHeight()).toBeCloseTo(backgroundHeight, 0);
      await expect(input).toBeFocused();
      await emitKeyboard("keyboardDidShow", 300);
      await dialog.getByRole("switch", { name: "Explain vote" }).check();
      const rationale = dialog.getByLabel("Optional rationale reply");
      await rationale.fill("A reply preserved through keyboard dismissal");
      await expect(rationale).toBeFocused();
      await expect(rationale).toBeInViewport({ ratio: 1 });
      await expect(
        dialog.getByRole("button", { name: "Vote +25 TDH", exact: true })
      ).toBeInViewport({ ratio: 1 });
      const expandedVoteHeight = await expectVoteHeight(dialog);
      await dialog.getByRole("button", { name: "Slider", exact: true }).click();
      await expectVoteHeight(dialog, expandedVoteHeight);
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      await expectVoteHeight(dialog, expandedVoteHeight);
      await expect(input).toHaveValue("25");
      await expect(rationale).toHaveValue(
        "A reply preserved through keyboard dismissal"
      );
      const originalViewport = page.viewportSize()!;
      const retainedSheet = await dialog.elementHandle();
      if (!retainedSheet) throw new Error("Voting sheet missing");
      try {
        for (const width of [1100, originalViewport.width]) {
          await page.setViewportSize({ ...originalViewport, width });
          await expect(dialog).toHaveCount(1);
          expect(
            await retainedSheet.evaluate((element) => element.isConnected)
          ).toBe(true);
          await expect(input).toHaveValue("25");
          await expect(rationale).toHaveValue(
            "A reply preserved through keyboard dismissal"
          );
        }
      } finally {
        await page.setViewportSize(originalViewport);
        await retainedSheet.dispose();
      }
      await rationale.focus();
      await expect(
        dialog.getByRole("button", { name: "Vote +25 TDH", exact: true })
      ).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("iphone-voting-keyboard.png"),
      });
      const closingMotion = await sampleMotion("keyboardWillHide");
      expectAlignedMotion(closingMotion);
      await emitKeyboard("keyboardDidHide");
      await expect(rationale).toHaveValue(
        "A reply preserved through keyboard dismissal"
      );
      await expect(input).toHaveValue("25");
      // Closing a focused sheet must not unlock/reflow the wave until the
      // keyboard has finished. The next keyboard cycle proves the lock released.
      const replyMotion = await sampleMotion("keyboardWillShow", 400);
      expectAlignedMotion(replyMotion);
      expect(replyMotion.settled.height).toBeLessThan(
        replyMotion.starting.height - 20
      );
      await emitKeyboard("keyboardDidShow", 400);
      await dialog.getByRole("button", { name: /^Close(?: modal)?$/ }).click();
      await expect(dialog).toHaveCount(0);
      expect(await readBackgroundHeight()).toBeCloseTo(backgroundHeight, 0);
      await emitKeyboard("keyboardWillHide");
      await expect(page.locator("html")).toHaveCSS(
        "--native-keyboard-inset-bottom",
        "0px"
      );
      await expect(page.locator("html")).toHaveAttribute(
        "data-layout-viewport-locked",
        "true"
      );
      await emitKeyboard("keyboardDidHide");
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-layout-viewport-locked"
      );
      await emitKeyboard("keyboardWillShow", 300);
      await expect
        .poll(() => readBackgroundHeight())
        .toBeLessThan(backgroundHeight - 200);
      await hideKeyboard();
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 320, height: 568 });
      await voteSource
        .getByRole("button", { name: "Vote", exact: true })
        .click();
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      await input.fill("15");
      const reducedMotion = await sampleMotion("keyboardWillShow");
      expectAlignedMotion(reducedMotion);
      await expect(input).toBeFocused();
      await expect(input).toBeInViewport({ ratio: 1 });
      await expect(page.locator("html")).toHaveCSS(
        "--native-keyboard-layout-transition-duration",
        "0ms"
      );
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("iphone-voting-small-reduced-motion.png"),
      });
      await dialog.getByRole("button", { name: /^Close(?: modal)?$/ }).click();
      await hideKeyboard();
    });
  }

  test("opens the saved vote from both list and grid without voting again", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.setVote("alpha", -25);
    if (testInfo.project.use.hasTouch)
      await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${ROOT}/alpha`);
    const card = page
      .getByRole("main")
      .locator('[data-competition-entry="entry-alpha"]');
    for (const view of ["List view", "Grid view"]) {
      await page.getByRole("tab", { name: view, exact: true }).click();
      const editVote = card.getByRole("button", {
        name: "You: -25 TDH Edit vote",
        exact: true,
      });
      await expect(editVote).toBeVisible();
      await expect(
        editVote.getByText("You: -25 TDH", { exact: true })
      ).toHaveText("You: -25 TDH");
      await expect(card.getByText("Your votes:", { exact: true })).toHaveCount(
        0
      );
      await expect(
        card.getByRole("button").locator("[data-compact-vote]")
      ).toHaveCount(1);
      await editVote.scrollIntoViewIfNeeded();
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(view.split(" ")[0] + "-edit-vote.png"),
      });
      await editVote.click();
      const dialog = page.getByRole("dialog", {
        name: "Vote for this artwork",
      });
      await expect(
        dialog.getByRole("button", { name: "Vote -25 TDH", exact: true })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    }
    expect(sandbox.requests).toHaveLength(0);
  });

  test("reuses competition entry context when voting from list and grid cards", async ({
    page,
  }, testInfo) => {
    if (testInfo.project.use.hasTouch) {
      await page.setViewportSize({ width: 390, height: 844 });
    }
    await installCompetitionApi(page);
    await page.goto(`${ROOT}/alpha`);
    const card = page
      .getByRole("main")
      .locator('[data-competition-entry="entry-alpha"]');
    await expect(
      card.getByRole("button", { name: "Vote", exact: true })
    ).toBeVisible({ timeout: 30000 });
    let contextLookups = 0;
    await page.route(
      `**/v3/waves/${WAVE}/drops/${entryDropId("alpha")}/competition-context`,
      (route) => {
        contextLookups++;
        return route.fulfill({ status: 503, json: { message: "Unavailable" } });
      }
    );
    for (const view of ["List view", "Grid view"]) {
      if (view === "Grid view" && !testInfo.project.use.hasTouch) {
        await page.setViewportSize({ ...page.viewportSize()!, width: 768 });
      }
      await page.getByRole("tab", { name: view, exact: true }).click();
      const vote = card.getByRole("button", { name: "Vote", exact: true });
      if (view === "Grid view" && page.viewportSize()?.width === 390) {
        await expect(vote).toBeVisible();
        await expect
          .poll(() =>
            vote.evaluate((button) => {
              const footer = button.parentElement!.parentElement!;
              const bounds = button.getBoundingClientRect();
              const label = button.querySelector("span")!;
              return (
                bounds.height >= 44 &&
                bounds.width >= footer.getBoundingClientRect().width - 2 &&
                label.scrollWidth <= label.clientWidth
              );
            })
          )
          .toBe(true);
        await page.screenshot({ path: testInfo.outputPath("390px-grid.png") });
      }
      await vote.click();
      const dialog = page.getByRole("dialog", {
        name: "Vote for this artwork",
      });
      await expectVoteSurface(dialog, page.viewportSize()!.width < 1024);
      await expect(
        dialog.getByRole("button", { name: "Vote 0 TDH", exact: true })
      ).toBeVisible();
      expect(contextLookups).toBe(0);
      await dialog
        .getByRole("button", { name: "Numeric", exact: true })
        .click();
      const amount = dialog.getByRole("spinbutton", { name: "Your vote" });
      await dialog.getByRole("button", { name: "Increase vote" }).focus();
      await page.keyboard.press("Enter");
      await expect(amount).toHaveValue("1");
      await dialog.getByRole("switch", { name: "Explain vote" }).check();
      const reply = dialog.getByLabel("Optional rationale reply");
      await reply.fill("Long draft explanation.\n".repeat(30));
      await reply.press("ControlOrMeta+End");
      expect(
        await reply.evaluate((element) => element.scrollTop)
      ).toBeGreaterThan(0);
      await expectNoHorizontalOverflow(page);
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    }
  });

  for (const outcome of ["success", "unavailable"] as const) {
    test(`retains Archive confirmation while draft configuration becomes ${outcome}`, async ({
      page,
    }) => {
      const sandbox = await installCompetitionApi(page);
      sandbox.setCompetition("alpha", { lifecycle: "DRAFT" });
      let release = () => {};
      const ready = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        `**/api/v3/waves/${WAVE}/competitions/alpha/configuration`,
        async (route) => {
          await ready;
          if (outcome === "unavailable") {
            await route.fulfill({
              status: 503,
              json: { error: "Unavailable" },
            });
          } else {
            await route.fallback();
          }
        }
      );
      await page.goto(`${ROOT}/alpha?edit=1`);
      const archive = page.getByRole("button", {
        name: "Archive",
        exact: true,
      });
      await archive.click();
      const confirmation = page.getByRole("dialog", {
        name: "Archive: Parallel Alpha",
        exact: true,
      });
      const input = confirmation.getByRole("textbox", {
        name: "Decision name to confirm archival",
        exact: true,
      });
      await input.fill("Parallel");
      release();
      if (outcome === "success") {
        await expect(
          page.getByRole("textbox", {
            name: "Decision name",
            exact: true,
            includeHidden: true,
          })
        ).toHaveValue("Parallel Alpha");
      } else {
        await expect(
          page.getByRole("button", {
            name: "Try again",
            exact: true,
            includeHidden: true,
          })
        ).toBeAttached();
      }
      await expect(input).toBeVisible();
      await expect(input).toHaveValue("Parallel");
      await expect(input).toBeFocused();
      await expect(
        confirmation.getByRole("button", { name: "Confirm", exact: true })
      ).toBeDisabled();
      await input.fill("Parallel Alpha");
      await expect(
        confirmation.getByRole("button", { name: "Confirm", exact: true })
      ).toBeEnabled();
      await confirmation
        .getByRole("button", { name: "Go back", exact: true })
        .click();
      await expect(confirmation).toHaveCount(0);
      await expect(archive).toBeVisible();
      await expect(archive).toBeFocused();
      expect(sandbox.requests).toEqual([]);
    });
  }

  test("saves and resumes a native draft through the existing configuration controls", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(ROOT);
    await openNewCompetition(page);
    await expect(page.getByLabel("Decision name", { exact: true })).toBeVisible(
      { timeout: 30000 }
    );
    await page
      .getByLabel("Decision name", { exact: true })
      .fill("Native draft");
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true })
    ).toHaveCount(0);
    await expect.poll(() => sandbox.requests.length).toBe(1);
    await page.reload();
    await expect(page.getByLabel("Decision name", { exact: true })).toHaveValue(
      "Native draft"
    );
    expect(sandbox.requests[0]?.path).toBe(
      `/api/v3/waves/${WAVE}/competitions`
    );
    expect(sandbox.requests[0]?.body).toMatchObject({
      config: { title: "Native draft", rules: { type: "RANK" } },
    });
    await page
      .getByRole("button", { name: "Close editor", exact: true })
      .click();
    await expect(page).toHaveURL(ROOT);
    await selectCompetitionFilter(page, "Drafts");
    await page
      .getByRole("link")
      .filter({
        has: page.getByRole("heading", { name: "Native draft", exact: true }),
      })
      .click();
    await expect(page.getByLabel("Decision name", { exact: true })).toHaveValue(
      "Native draft"
    );
    // The modal keeps the wave tabs mounted behind the editor.
    const draftContent = page
      .getByRole("main", { includeHidden: true })
      .locator(
        '[data-competition-detail], [data-competition-navigation="flat"]'
      )
      .filter({ visible: true });
    const sharedTabs = page
      .getByRole("tablist", { includeHidden: true })
      .filter({
        has: page.getByRole("tab", {
          name: "Chat",
          exact: true,
          includeHidden: true,
        }),
      })
      .filter({ visible: true });
    await expect(draftContent).toBeVisible();
    await expect(
      sharedTabs.getByRole("tab", {
        name: "Leaderboard",
        exact: true,
        includeHidden: true,
      })
    ).toBeVisible();
    await expect(
      draftContent.getByRole("tab", {
        name: "Leaderboard",
        exact: true,
        includeHidden: true,
      })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expect(
      page
        .getByRole("dialog", { name: "New decision", exact: true })
        .getByRole("button", { name: "Archive", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Archive", exact: true }).click();
    const archiveDialog = page.getByRole("dialog").last();
    await expect(
      archiveDialog.getByRole("textbox", {
        name: "Decision name to confirm archival",
      })
    ).toBeVisible();
    await expect(
      archiveDialog.getByRole("button", { name: "Confirm", exact: true })
    ).toBeDisabled();
    await archiveDialog
      .getByRole("textbox", { name: "Decision name to confirm archival" })
      .fill("Native draft");
    await archiveDialog
      .getByRole("button", { name: "Confirm", exact: true })
      .click();
    await expect(page).toHaveURL(ROOT);
    expect(sandbox.requests.at(-1)?.path).toBe(
      `/api/v3/waves/${WAVE}/competitions/draft/actions/archive`
    );
  });

  test("archives only after exact name confirmation and preserves readable history", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`${ROOT}/alpha?tab=rules`);
    const archive = page.getByRole("button", {
      name: "Archive and stop decision",
      exact: true,
    });
    await expect(archive).toHaveCSS("border-top-color", "rgb(249, 112, 102)");
    await archive.click();
    const dialog = page.getByRole("dialog").last();
    await expect(
      dialog.getByText(/permanently stops new submissions/)
    ).toBeVisible();
    const confirm = dialog.getByRole("button", {
      name: "Confirm",
      exact: true,
    });
    await expect(confirm).toBeDisabled();
    await expect(
      dialog.getByText(/This action is permanent and cannot be undone/)
    ).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: /Reason/ })).toHaveCount(
      0
    );
    const confirmationName = dialog.getByRole("textbox", {
      name: "Decision name to confirm archival",
    });
    for (const mismatch of [
      "Parallel",
      "parallel Alpha",
      "Parallel alpha",
      " Parallel Alpha",
      "Parallel Alpha ",
    ]) {
      await confirmationName.fill(mismatch);
      await expect(confirm).toBeDisabled();
    }
    await confirmationName.fill("Parallel Alpha");
    await expect(confirm).toBeEnabled();
    await dialog.getByRole("button", { name: "Go back", exact: true }).click();
    await archive.click();
    await expect(confirmationName).toHaveValue("");
    await expect(confirm).toBeDisabled();
    await confirmationName.fill("Parallel Alpha");
    await expect(confirm).toBeEnabled();
    await expect(
      dialog.getByRole("heading", { name: /Archive and stop decision/ })
    ).toBeInViewport({ ratio: 1 });
    await expect(confirm).toBeInViewport({ ratio: 1 });
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("archive-confirmation.png"),
      animations: "disabled",
    });
    await confirm.click();
    await expect(dialog).toBeHidden();
    expect(sandbox.requests.at(-1)).toMatchObject({
      path: `/api/v3/waves/${WAVE}/competitions/alpha/actions/archive`,
      body: { config_version: 1 },
    });
    expect(sandbox.requests.at(-1)?.body).not.toHaveProperty("reason");
    await expect(
      page.getByRole("button", { name: "Clone as a draft" })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Archive and stop decision" })
    ).toHaveCount(0);
  });

  for (const [label, lineEnding] of [
    ["LF", "\n"],
    ["CRLF", "\r\n"],
    ["CR", "\r"],
  ] as const) {
    test(`matches competition names containing repeated spaces and line breaks exactly (${label})`, async ({
      page,
    }) => {
      const sandbox = await installCompetitionApi(page);
      const title = `The Memes  - Main Stage${lineEnding}Round 1`;
      const browserTitle = "The Memes  - Main Stage\nRound 1";
      sandbox.setCompetition("alpha", { title });
      await page.goto(`${ROOT}/alpha?tab=rules`);
      const archive = page.getByRole("button", {
        name: "Archive and stop decision",
        exact: true,
      });
      await archive.click();
      const dialog = page.getByRole("dialog").last();
      const name = dialog.getByRole("textbox", {
        name: "Decision name to confirm archival",
      });
      const exactName = dialog.getByText(title, { exact: true });
      expect(await exactName.textContent()).toBe(browserTitle);
      await expect(exactName).toHaveCSS("white-space", "pre-wrap");
      const confirm = dialog.getByRole("button", {
        name: "Confirm",
        exact: true,
      });
      await name.fill("The Memes - Main Stage Round 1");
      await expect(confirm).toBeDisabled();
      await name.fill(title);
      await expect(name).toHaveValue(browserTitle);
      await expect(confirm).toBeEnabled();
      await expectNoHorizontalOverflow(page);
      await name.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(archive).toBeFocused();
      expect(sandbox.requests).toHaveLength(0);
    });
  }

  test("fades overflowing wave tabs without covering Create or changing selection", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop tab overflow is unchanged."
    );
    await installCompetitionApi(page);
    // Keep this an overflow fixture as labels and control styling evolve.
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "overflow-highlights",
            name: "Community highlights",
            wave_id: WAVE,
            group_id: composerSandboxConstants.previewGroupId,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    await page.setViewportSize({ width: 780, height: 900 });
    await page.goto(`${ROOT}/alpha?tab=rules`);
    const selected = page.getByRole("tab", {
      name: "Settings",
      exact: true,
    });
    const scroller = page
      .getByRole("tab", { name: "Settings", exact: true })
      .locator("xpath=ancestor::div[@data-wave-tabs-scroll]");
    const leftFade = page
      .getByRole("tab", { name: "Settings", exact: true })
      .locator("xpath=ancestor::div[@data-wave-tabs-scroll]/..")
      .locator('[data-wave-tabs-fade="left"]');
    const rightFade = page
      .getByRole("tab", { name: "Settings", exact: true })
      .locator("xpath=ancestor::div[@data-wave-tabs-scroll]/..")
      .locator('[data-wave-tabs-fade="right"]');
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(selected).toHaveText("Settings");
    await expect
      .poll(() =>
        scroller.evaluate(
          (element) => element.scrollWidth - element.clientWidth
        )
      )
      .toBeGreaterThan(2);
    await scroller.evaluate((element) =>
      element.scrollTo({ left: 0, behavior: "instant" })
    );
    await expect(leftFade).toHaveCSS("opacity", "0");
    await expect(rightFade).toHaveCSS("opacity", "1");
    await expect(rightFade).toHaveCSS("pointer-events", "none");
    const colors = await rightFade.evaluate((element) => {
      let ancestor = element.parentElement;
      while (ancestor) {
        const background = getComputedStyle(ancestor).backgroundColor;
        if (background !== "rgba(0, 0, 0, 0)" && background !== "transparent")
          return {
            background,
            gradient: getComputedStyle(element).backgroundImage,
          };
        ancestor = ancestor.parentElement;
      }
      throw new Error("Tab strip background missing");
    });
    expect(colors.gradient).toContain(colors.background);
    const create = page.getByRole("button", {
      name: "Open create menu",
      exact: true,
    });
    await expect(create).toBeInViewport({ ratio: 1 });
    const createSurface = page
      .getByRole("button", { name: "Open create menu", exact: true })
      .locator("span")
      .first();
    await expect(createSurface).toHaveCSS("border-top-width", "0px");
    await expect(createSurface).toHaveCSS(
      "background-color",
      "rgba(0, 0, 0, 0)"
    );
    const fadeBounds = await rightFade.boundingBox();
    const createBounds = await create.boundingBox();
    expect(fadeBounds).not.toBeNull();
    expect(createBounds).not.toBeNull();
    expect(fadeBounds!.x + fadeBounds!.width).toBeLessThanOrEqual(
      createBounds!.x
    );
    await page.screenshot({
      path: testInfo.outputPath("wave-tabs-overflow-fade.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await scroller.evaluate((element) =>
      element.scrollTo({ left: element.scrollWidth, behavior: "instant" })
    );
    await expect(leftFade).toHaveCSS("opacity", "1");
    await expect(rightFade).toHaveCSS("opacity", "0");
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(selected).toHaveText("Settings");
    await create.click();
    await expect(page.getByText("New curation", { exact: true })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect
      .poll(() =>
        scroller.evaluate(
          (element) => element.scrollWidth - element.clientWidth
        )
      )
      .toBeLessThanOrEqual(2);
    await expect(leftFade).toHaveCSS("opacity", "0");
    await expect(rightFade).toHaveCSS("opacity", "0");
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(selected).toHaveText("Settings");
    await expectNoHorizontalOverflow(page);
  });

  for (const surface of [
    "web",
    "capacitor-ios-sim",
    "capacitor-android-sim",
  ] as const) {
    test(`fits the phone wave sections and opens secondary tabs in a sheet (${surface})`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone-only layout."
      );
      const app = surface !== "web";
      await installCompetitionApi(page);
      if (app) await installSurfaceSimulation(page.context(), surface, baseURL);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${ROOT}/alpha?tab=rules`);
      await dismissNextDevTools(page);

      const row = phoneWaveTabs(page);
      const more = phoneWaveMore(page);
      await expect(more).toHaveText("Settings");
      await expect(more).toHaveAttribute("aria-current", "true");
      const primary = row
        .getByRole(app ? "button" : "tab")
        .and(
          page
            .getByRole(app ? "button" : "tab")
            .locator(":scope:not([data-wave-phone-more])")
        );
      await expect(primary).toHaveText([
        "Chat",
        "Leaderboard",
        "Winners",
        "Votes",
      ]);
      for (const tab of await primary.all()) {
        await expect(tab).toHaveCSS("font-size", "14px");
        await expect(tab).toHaveCSS("font-weight", "500");
      }
      await more.click();
      const options = phoneWaveSections(page);
      await expect(
        options.getByRole("button", { name: "Settings", exact: true })
      ).toHaveAttribute("aria-current", "true");
      await expect(
        options.getByRole("button", { name: /^Decisions(?:\s+\d+\+?)?$/ })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(options).toBeHidden();
      await expect(more).toBeFocused();
      const indicator = page
        .getByRole("main")
        .getByTestId("wave-tab-indicator");
      const initialIndicator = await indicator.elementHandle();
      const votes = row.getByRole(app ? "button" : "tab", {
        name: "Votes",
        exact: true,
      });
      await votes.click();
      await expect(page).toHaveURL(/alpha\?tab=votes$/);
      expect(await initialIndicator.evaluate((node) => node.isConnected)).toBe(
        true
      );
      await expect(indicator).toHaveCSS("transition-duration", "0.2s");
      const votesLabel = page
        .getByRole("main")
        .getByRole(app ? "button" : "tab", { name: "Votes", exact: true })
        .getByText("Votes", { exact: true });
      await expect
        .poll(async () => {
          const [line, label] = await Promise.all([
            indicator.boundingBox(),
            votesLabel.boundingBox(),
          ]);
          return line && label ? Math.abs(line.x - label.x) : Infinity;
        })
        .toBeLessThan(1);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect(indicator).toHaveCSS("transition-property", "none");
      await selectWaveSection(page, "Settings", app);
      await expect(page).toHaveURL(/alpha\?tab=rules$/);
      await expect(selectedWaveSection(page, "Settings", app)).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath("phone-wave-tabs-390.png"),
      });
      await page.emulateMedia({ reducedMotion: null });

      await page.setViewportSize({ width: 320, height: 844 });
      await expect(row).toBeVisible();
      const bounds = await row.evaluate((element) => ({
        minimumTargetHeight: Math.min(
          ...[...element.querySelectorAll("button")].map(
            (button) => button.getBoundingClientRect().height
          )
        ),
      }));
      expect(bounds.minimumTargetHeight).toBeGreaterThanOrEqual(44);
      const chat = row.getByRole(app ? "button" : "tab", {
        name: "Chat",
        exact: true,
      });
      const chatBounds = await chat.boundingBox();
      expect(chatBounds!.width).toBeLessThan(64);
      await expect(more).toBeInViewport({ ratio: 1 });
      const moreLabel = page
        .getByRole("main")
        .locator("[data-wave-phone-more]")
        .locator("[data-wave-tab-label]");
      await expect(async () => {
        const [line, label] = await Promise.all([
          indicator.boundingBox(),
          moreLabel.evaluate((label) => {
            const text = document.createRange();
            text.selectNodeContents(label);
            return {
              width: text.getBoundingClientRect().width,
              lines: text.getClientRects().length,
            };
          }),
        ]);
        expect(line?.width).toBeCloseTo(label.width, 0);
        expect(line?.height).toBe(2);
        expect(label.lines).toBe(1);
      }).toPass({ timeout: 5000 });
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("phone-wave-tabs-320.png"),
      });
    });

    test(`shows five phone sections directly and overflows activities before setup (${surface})`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone tab roles and curation controls."
      );
      const app = surface !== "web";
      const sandbox = await installCompetitionApi(page);
      sandbox.clearCompetitions();
      if (app) await installSurfaceSimulation(page.context(), surface, baseURL);
      const curations = ["Art", "Photos", "Important", "Highlights"].map(
        (name, index) => ({
          id: `phone-role-${index}`,
          name,
          wave_id: WAVE,
          group_id: composerSandboxConstants.previewGroupId,
          created_at: 1,
          updated_at: 1,
          priority_order: index + 1,
        })
      );
      let curationCount = 3;
      await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
        route.fulfill({ json: curations.slice(0, curationCount) })
      );
      await page.setViewportSize({ width: 320, height: 844 });
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await dismissNextDevTools(page);
      const row = phoneWaveTabs(page);
      const tabRole = app ? "button" : "tab";
      await expect(row.getByRole(tabRole)).toHaveText([
        "Chat",
        "Art",
        "Photos",
        "Important",
        "Decisions",
      ]);
      await expect(phoneWaveMore(page)).toHaveCount(0);
      await expect(
        row
          .getByRole(tabRole, { name: "Chat", exact: true })
          .locator("span")
          .first()
      ).toHaveCSS("white-space", "nowrap");
      await expect(
        row
          .getByRole(tabRole, { name: "Decisions", exact: true })
          .locator("span")
          .first()
      ).toHaveCSS("white-space", "nowrap");
      await expectNoHorizontalOverflow(page);
      await row.getByRole(tabRole, { name: "Photos", exact: true }).click();
      await expect(page).toHaveURL(/curation=phone-role-1/);
      if (!app) {
        const curationMenu = row
          .getByRole("tab", { name: "Art", exact: true })
          .locator("..")
          .getByRole("button", { name: "Curation options", exact: true });
        await curationMenu.click();
        const actions = page.getByRole("dialog", {
          name: "Curation options",
          exact: true,
        });
        await expect(
          actions.getByRole("heading", {
            name: "Curation options",
            exact: true,
          })
        ).toBeVisible();
        await expect(
          actions.getByRole("button", { name: "Edit Curation", exact: true })
        ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(actions).toHaveCount(0);
        await expect(curationMenu).toBeFocused();
      }
      await page.screenshot({
        path: testInfo.outputPath("five-phone-sections.png"),
        animations: "disabled",
      });

      await row.getByRole(tabRole, { name: "Chat", exact: true }).click();
      await expect(page).not.toHaveURL(/curation=/);
      curationCount = 4;
      await page.reload();
      await expect(
        row
          .getByRole(tabRole)
          .and(
            page
              .getByRole(app ? "button" : "tab")
              .locator(":scope:not([data-wave-phone-more])")
          )
      ).toHaveText(["Chat", "Art", "Photos", "Important"]);
      const more = phoneWaveMore(page);
      await more.click();
      const sections = phoneWaveSections(page);
      await expect(
        sections.getByRole("button").locator(":scope[data-wave-tab-value]")
      ).toHaveText(["Highlights", "Decisions"]);
      await sections
        .getByRole("button", { name: "Highlights", exact: true })
        .click();
      await expect(page).toHaveURL(/curation=phone-role-3/);
      await expect(more).toHaveText("Highlights");
      await expect(more).toHaveAttribute("aria-current", "true");
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath("six-phone-sections.png"),
        animations: "disabled",
      });
    });
  }

  test("stacks decision rows and moves the next result below narrow content", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    const defaults = competition("alpha", "Parallel Alpha");
    const result = Date.UTC(2035, 6, 12, 14);
    sandbox.setCompetition("alpha", {
      participation: {
        ...defaults.participation,
        starts_at: result - 86400000,
      },
      decisions: { ...defaults.decisions, next_decision_time: result },
    });
    sandbox.setCompetition("beta", {
      title: "Long title ".repeat(12),
      description: "A long description ".repeat(30),
      type: "APPROVE",
      decisions: {
        ...defaults.decisions,
        next_decision_time: Date.UTC(9999, 0),
      },
    });
    await page.goto(ROOT);
    const list = page.getByRole("tabpanel", { name: "Active and upcoming" });
    const first = list.getByRole("link", { name: /Parallel Alpha/ });
    const second = list.getByRole("link", { name: /Long title/ });
    await expect(first).toContainText("Rank · Starts");
    const cardColor =
      testInfo.project.name === "web-mobile-chromium"
        ? "rgb(28, 28, 33)"
        : "rgb(19, 19, 22)";
    await expect(first).toHaveCSS("background-color", cardColor);
    await expect(second).toHaveCSS("background-color", cardColor);
    await expect(second).not.toContainText("Next result");
    await expect(second).not.toContainText("9999");
    const next = first.getByText("Next result", { exact: true });
    await expect(next).toBeVisible();
    await expect(first).toContainText(/Next result.*2035/);
    const row = (await first.boundingBox())!;
    const following = (await second.boundingBox())!;
    expect(following.x).toBeCloseTo(row.x, 0);
    expect(following.width).toBeCloseTo(row.width, 0);
    expect(following.y - row.y - row.height).toBeCloseTo(12, 0);
    const description = (await first
      .getByText(defaults.description)
      .boundingBox())!;
    const label = (await next.boundingBox())!;
    if (row.width <= 560) {
      expect(label.x).toBeCloseTo(description.x, 0);
      expect(label.y).toBeGreaterThanOrEqual(
        description.y + description.height
      );
    } else {
      expect(label.x).toBeGreaterThan(description.x + description.width);
    }
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("decision-rows.png"),
      animations: "disabled",
    });
    await selectCompetitionFilter(page, "All");
    const all = page.getByRole("tabpanel", { name: "All", exact: true });
    await expect(all.getByText("Parallel Alpha")).toBeVisible();
    await expect(all.getByRole("link", { name: /Parallel Alpha/ })).toHaveCSS(
      "background-color",
      cardColor
    );
    await expect(all).not.toContainText("Next result");
  });

  test("uses the existing More filters below md on the web without changing selections", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(ROOT);
    const collection = page.getByRole("region", {
      name: "Decisions",
      exact: true,
    });
    const active = collection.getByRole("tab", {
      name: "Active and upcoming",
      exact: true,
    });
    const more = collection.getByRole("button", {
      name: "More tabs",
      exact: true,
    });
    for (const width of [320, 767, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await expect(active).toHaveAttribute("aria-selected", "true");
      if (width < 768) {
        await expect(more).toBeVisible();
        await more.click();
        await page.keyboard.press("Escape");
        await expect(more).toBeFocused();
        await expect(active).toHaveAttribute("aria-selected", "true");
      } else {
        await expect(more).toHaveCount(0);
      }
      for (const label of ["Completed", "Drafts", "All"]) {
        if (width < 768) {
          await expect(
            collection.getByRole("tab", { name: label, exact: true })
          ).toHaveCount(0);
          await more.click();
          await page
            .getByRole("menuitem", { name: label, exact: true })
            .click();
          await expect(
            collection.getByRole("tab", { name: label, exact: true })
          ).toHaveAttribute("aria-selected", "true");
          await expect(more).toHaveText("More");
          await expect(more).toBeFocused();
        } else {
          const tab = collection.getByRole("tab", { name: label, exact: true });
          await tab.click();
          await expect(tab).toHaveAttribute("aria-selected", "true");
        }
        await expect(
          collection.getByRole("tabpanel", { name: label, exact: true })
        ).toBeVisible();
      }
      await page.screenshot({
        path: testInfo.outputPath(`decision-filters-${width}.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await selectCompetitionFilter(page, "Active and upcoming");
      await expectNoHorizontalOverflow(page);
    }
    await collection.getByRole("tab", { name: "Drafts", exact: true }).click();
    await page.setViewportSize({ width: 767, height: 844 });
    await expect(
      collection.getByRole("tab", { name: "Drafts", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect(
      collection.getByRole("tabpanel", { name: "Drafts", exact: true })
    ).toBeVisible();
    await page.setViewportSize({ width: 768, height: 844 });
    await expect(
      collection.getByRole("tab", { name: "Drafts", exact: true })
    ).toHaveAttribute("aria-selected", "true");
  });

  test("separates wave and competition creation while preserving the filter pills", async ({
    page,
  }, testInfo) => {
    const app = testInfo.project.name === "web-mobile-chromium";
    const sandbox = await installCompetitionApi(page);
    if (app)
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    await page.goto(ROOT);
    const collection = page.getByRole("region", {
      name: "Decisions",
      exact: true,
    });
    const active = collection.getByRole("tab", {
      name: "Active and upcoming",
      exact: true,
    });
    const collectionMore = collection.getByRole("button", {
      name: "More tabs",
      exact: true,
    });
    await expect(active).toHaveAttribute("aria-selected", "true");
    await expect(active).toHaveCSS("font-weight", "500");
    await expect(active).toHaveAttribute(
      "aria-controls",
      `competition-collection-${WAVE}-active`
    );
    await expect(active).toHaveCSS("height", "32px");
    await expect(active).toHaveCSS("border-radius", "9999px");
    const decisionSurface = collection
      .getByRole("link", { name: /^(?:New decision|Decision)$/, exact: true })
      .locator("span")
      .first();
    if (app) {
      const create = collection.getByRole("link", {
        name: "New decision",
        exact: true,
      });
      await expect(create).toHaveCSS("height", "32px");
      await expect(create).toHaveText("Decision");
      await expect(decisionSurface).toHaveCSS("font-size", "13px");
      await expect(create).toHaveCSS("position", "relative");
      expect(
        await create.evaluate(
          (element) => getComputedStyle(element, "::before").height
        )
      ).toBe("44px");
    } else {
      await expect(decisionSurface).toHaveCSS("border-top-width", "0px");
      await expect(decisionSurface).toHaveCSS(
        "background-color",
        "rgba(0, 0, 0, 0)"
      );
    }
    const activePanel = collection.getByRole("tabpanel", {
      name: "Active and upcoming",
      exact: true,
    });
    const firstCard = activePanel.getByRole("listitem").first();
    await expect(firstCard).toBeVisible();
    await expect(collection).toHaveCSS(
      "background-color",
      app ? "rgb(19, 19, 22)" : "rgba(0, 0, 0, 0)"
    );
    await expect(firstCard.getByRole("link")).toHaveCSS(
      "background-color",
      app ? "rgb(28, 28, 33)" : "rgb(19, 19, 22)"
    );
    if (app) {
      // The full-wave app view fills the viewport without bottom navigation.
      await expect
        .poll(() =>
          collection.evaluate((element) => {
            return Math.abs(
              element.getBoundingClientRect().bottom - innerHeight
            );
          })
        )
        .toBeLessThanOrEqual(2);
    }
    const panelBounds = await activePanel.boundingBox();
    const cardBounds = await firstCard.boundingBox();
    expect(panelBounds).not.toBeNull();
    expect(cardBounds).not.toBeNull();
    expect(cardBounds!.y - panelBounds!.y).toBeCloseTo(16, 0);
    if (app) {
      const viewport = page.viewportSize();
      await page.setViewportSize({ width: 320, height: 780 });
      const filtersScroller = page
        .getByRole("region", { name: "Decisions", exact: true })
        .locator("[data-competition-filters-scroll]");
      const rightFade = page
        .getByRole("region", { name: "Decisions", exact: true })
        .locator("[data-competition-filters-scroll]")
        .locator("..")
        .locator('[data-wave-tabs-fade="right"]');
      const leftFade = page
        .getByRole("region", { name: "Decisions", exact: true })
        .locator("[data-competition-filters-scroll]")
        .locator("..")
        .locator('[data-wave-tabs-fade="left"]');
      await expect(rightFade).toHaveCount(0);
      await expect(leftFade).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath("competition-filter-scroll.png"),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      const competitionAction = collection.getByRole("link", {
        name: /^(?:New decision|Decision)$/,
        exact: true,
      });
      await expect(competitionAction).toBeInViewport({ ratio: 1 });
      const alignment = await active.evaluate((element) => {
        const row = element.closest("[data-competition-filters-scroll]")
          ?.parentElement?.parentElement;
        const action = row?.querySelector("a");
        if (!action) throw new Error("Missing decision creation action");
        // Read both positions in one frame while the native header settles.
        const filterBounds = element.getBoundingClientRect();
        const actionBounds = action.getBoundingClientRect();
        return Math.abs(
          filterBounds.y +
            filterBounds.height / 2 -
            (actionBounds.y + actionBounds.height / 2)
        );
      });
      expect(alignment).toBeLessThanOrEqual(1);
      await collectionMore.scrollIntoViewIfNeeded();
      await expect(collectionMore).toBeInViewport({ ratio: 1 });
      await expect(rightFade).toHaveCount(0);
      await expect(leftFade).toHaveCount(0);
      await expect(active).toHaveAttribute("aria-selected", "true");
      await expect(
        page.getByRole("button", { name: "More wave actions", exact: true })
      ).toBeInViewport({ ratio: 1 });
      // A phone width where the filter row still overflows, so selecting a
      // hidden tab must scroll it into view. The shorter "+ Decision" action
      // (formerly "+ Competition") lets the whole row fit at 430px.
      await page.setViewportSize({ width: 360, height: 800 });
      await collectionMore.tap();
      await page.keyboard.press("Escape");
      await expect(collectionMore).toBeFocused();
      await expect(active).toHaveAttribute("aria-selected", "true");
      await collectionMore.press("Enter");
      await page
        .getByRole("menuitem", { name: "Completed", exact: true })
        .tap();
      await expect(
        collection.getByRole("tab", { name: "Completed", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await expect(
        collection.getByRole("tabpanel", { name: "Completed", exact: true })
      ).toBeVisible();
      await expect(
        collection.getByRole("tab", { name: "Completed", exact: true })
      ).toBeInViewport({ ratio: 1 });
      // Keep exercising overflow with the longer selected label on a phone.
      await page.setViewportSize({ width: 320, height: 800 });
      await selectCompetitionFilter(page, "Active and upcoming");
      await expect(active).toHaveAttribute("aria-selected", "true");
      await expect
        .poll(() =>
          filtersScroller.evaluate(
            (element) => element.scrollWidth - element.clientWidth
          )
        )
        .toBeGreaterThan(0);
      await expect
        .poll(async () => {
          const pill = await active.boundingBox();
          const row = await filtersScroller.boundingBox();
          return Boolean(
            pill &&
            row &&
            pill.x >= row.x - 1 &&
            pill.x + pill.width <= row.x + row.width + 1
          );
        })
        .toBe(true);
      await expect(rightFade).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath("selected-filter-in-view.png"),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await collectionMore.scrollIntoViewIfNeeded();
      await expect(collectionMore).toBeInViewport({ ratio: 1 });
      await collectionMore.press("Enter");
      await page.getByRole("menuitem", { name: "Drafts", exact: true }).tap();
      await expect(
        collection.getByRole("tab", { name: "Drafts", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await expect(collectionMore).toHaveAttribute("aria-expanded", "false");
      if (viewport) await page.setViewportSize(viewport);
    } else {
      await expect(collectionMore).toHaveCount(0);
      await collection
        .getByRole("tab", { name: "Drafts", exact: true })
        .click();
    }
    await expect(
      collection.getByRole("tabpanel", { name: "Drafts", exact: true })
    ).toBeVisible();
    await selectCompetitionFilter(page, "Active and upcoming");
    await page.screenshot({
      path: testInfo.outputPath("competition-collection-tabs.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    const newCompetition = collection.getByRole("link", {
      name: /^(?:New decision|Decision)$/,
      exact: true,
    });
    await expect(newCompetition).toBeVisible();
    await expect(newCompetition).toHaveAttribute("href", `${ROOT}/new`);
    const create = page.getByRole("button", {
      name: app ? "More wave actions" : "Open create menu",
      exact: true,
    });
    await expect(create).toHaveCount(1);
    await expect(create).toHaveCSS("height", app ? "44px" : "32px");
    if (app) {
      await expect(
        page.getByRole("button", { name: "Open create menu", exact: true })
      ).toHaveCount(0);
    } else {
      await expect(create).toHaveText("Create");
      await expect(
        page
          .getByRole("button", { name: "Open create menu", exact: true })
          .locator(":scope > span")
      ).toHaveCSS("height", "32px");
    }
    await create.click();
    const createOptions = app
      ? page.getByRole("dialog", { name: "More wave actions", exact: true })
      : page.getByRole("menu");
    for (const role of ["button", "link", "menuitem"] as const) {
      await expect(
        createOptions.getByRole(role, { name: /^(?:New )?Decision$/i })
      ).toHaveCount(0);
    }
    if (app) {
      await expect(
        createOptions.getByText("New curation", { exact: true })
      ).toHaveCount(0);
    } else {
      await expect(
        createOptions.getByText("New curation", { exact: true })
      ).toBeVisible();
    }
    await expect(
      createOptions.getByText("Local Composer Sandbox Wave", { exact: true })
    ).toHaveCount(0);
    if (!app) {
      await expect(createOptions).toHaveCSS("opacity", "1");
      await expect(createOptions).toBeFocused();
      await expect(createOptions).not.toHaveAttribute("aria-activedescendant");
      await expect(page.getByRole("menu").locator("[data-focus]")).toHaveCount(
        0
      );
    }
    await page.screenshot({
      path: testInfo.outputPath("wave-create-menu.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await page.keyboard.press("Escape");
    await expect(createOptions).toBeHidden();
    await expect(create).toBeFocused();
    if (!app) {
      for (const key of ["Enter", "ArrowDown"]) {
        await create.press(key);
        const curation = createOptions.getByRole("menuitem", {
          name: /^New curation/,
        });
        await expect(curation).toHaveAttribute("data-focus", "");
        await expect(createOptions).toHaveAttribute(
          "aria-activedescendant",
          (await curation.getAttribute("id")) ?? ""
        );
        await page.keyboard.press("Escape");
        await expect(createOptions).toBeHidden();
        await expect(create).toBeFocused();
      }
      await create.click();
      await page.keyboard.press("ArrowDown");
      await expect(
        createOptions.getByRole("menuitem", { name: /^New curation/ })
      ).toHaveAttribute("data-focus", "");
      await page.keyboard.press("Enter");
    } else {
      await page
        .getByRole("button", { name: "New curation", exact: true })
        .click();
    }
    const curationDialog = page.getByRole("dialog", {
      name: "Create curation",
      exact: true,
    });
    await expect(
      curationDialog.getByRole("textbox", { name: "Name", exact: true })
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(createOptions).toBeHidden();
    const cancelCuration = curationDialog.getByRole("button", {
      name: app ? "Close" : "Cancel",
      exact: true,
    });
    await expect(cancelCuration).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("wave-create-curation-handoff.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    // Published competitions share the primary row; Votes owns its secondary tabs.
    await page.goto(`${ROOT}/beta?tab=votes`);
    await expect(
      page.getByRole("link", {
        name: /^(?:New decision|Decision)$/,
        exact: true,
      })
    ).toHaveCount(0);
    const mine = page.getByRole("tab", {
      name: "My Votes",
      exact: true,
    });
    const allVotes = page.getByRole("tab", { name: "All votes", exact: true });
    await expect(mine).toHaveAttribute("aria-selected", "true");
    await expect(mine).toHaveAttribute(
      "aria-controls",
      "competition-beta-votes-mine"
    );
    await expect(mine).toHaveCSS("border-radius", "9999px");
    await expect(mine).toHaveCSS("height", "32px");
    await expect(mine).toHaveCSS("border-bottom-width", "0px");
    if (!app) {
      await expect(
        waveTabStrip(page).getByRole("tab", { name: "Votes", exact: true })
      ).toHaveCSS("border-bottom-width", "2px");
    }
    await mine.focus();
    await page.keyboard.press("ArrowRight");
    await expect(allVotes).toBeFocused();
    await expect(mine).toHaveAttribute("aria-selected", "true");
    await allVotes.click();
    await expect(page).toHaveURL(`${ROOT}/beta?tab=votes&voteTab=all`);
    await expect(
      page.getByRole("tabpanel", { name: "All votes", exact: true })
    ).toBeVisible();
    await page.reload();
    await expect(allVotes).toHaveAttribute("aria-selected", "true");
    await page.goBack();
    await expect(page).toHaveURL(ROOT);
    await expect(active).toHaveAttribute("aria-selected", "true");
    await page.goForward();
    await expect(allVotes).toHaveAttribute("aria-selected", "true");
    await expect(
      page.getByRole("tabpanel", { name: "All votes", exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: testInfo.outputPath("competition-vote-pills.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await expectNoHorizontalOverflow(page);
    expect(sandbox.requests).toHaveLength(0);
  });

  for (const collection of ["Joined", "All"] as const) {
    test(`keeps ${collection.toLowerCase()} waves complete across pagination failure, refresh, and the DMs round trip`, async ({
      page,
    }, testInfo) => {
      // This scenario exercises four independent page initializations on both
      // desktop and the simulated native shell.
      test.setTimeout(120000);
      const loadMoreLabel =
        collection === "Joined" ? "Load more joined waves" : "Load more waves";
      const retryLabel =
        collection === "Joined"
          ? "Retry loading joined waves"
          : "Retry loading all waves";
      const regionLabel =
        collection === "Joined"
          ? "Following waves list"
          : "All recent waves list";
      const app = testInfo.project.name === "web-mobile-chromium";
      await installCompetitionApi(page);
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const fixture = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
      );
      const { wave: overview } = await fixture.json();
      const joined = Array.from({ length: 45 }, (_, index) => ({
        ...overview,
        id: `00000000-0000-4000-8000-${String(index + 700).padStart(12, "0")}`,
        name: `Joined wave ${String(index + 1).padStart(2, "0")}`,
        parent_wave: null,
        has_subwaves: false,
        last_drop_time: Date.now() - index * 1000,
        context_profile_context: {
          ...overview.context_profile_context,
          subscribed: true,
          pinned: index === 44,
          followed_subwaves_count: 0,
        },
      }));
      await page.route("**/api/v2/waves/pinned", (route) =>
        route.fulfill({ json: [joined[44]] })
      );
      let failContinuation = true;
      let retryRecoveryArmed = false;
      const retryRequestedAttribute = "data-wave-pagination-retry-requested";
      const requested: string[] = [];
      const offsets = new Map([
        ["joined-continuation-alpha", 20],
        ["joined-continuation-beta", 40],
      ]);
      await page.route(
        `**/api/v2/waves/${collection.toLowerCase()}?**`,
        async (route) => {
          const cursor = new URL(route.request().url()).searchParams.get(
            "cursor"
          );
          requested.push(cursor ?? "first");
          if (cursor && failContinuation && retryRecoveryArmed) {
            failContinuation = !(await page.evaluate(
              (attribute) => document.documentElement.hasAttribute(attribute),
              retryRequestedAttribute
            ));
          }
          if (cursor && failContinuation) {
            await route.fulfill({
              status: 503,
              json: { error: "Joined waves temporarily unavailable" },
            });
            return;
          }
          const offset = cursor ? offsets.get(cursor) : 0;
          if (offset === undefined) {
            await route.fulfill({
              status: 400,
              json: { error: "Unknown cursor" },
            });
            return;
          }
          await route.fulfill({
            json: {
              data: joined.slice(offset, offset + 20),
              next_cursor:
                offset === 0
                  ? "joined-continuation-alpha"
                  : offset === 20
                    ? "joined-continuation-beta"
                    : null,
              snapshot_expires_at: Date.now() + 900000,
            },
          });
        }
      );
      const selectCollection = async () => {
        await page
          .getByRole("button", { name: collection, exact: true })
          .filter({ visible: true })
          .click();
      };
      const finishPagination = async () => {
        const lastWave = page
          .getByRole("link", {
            name: collection === "Joined" ? "Joined wave 45" : "Joined wave 44",
            exact: true,
          })
          .filter({ visible: true });
        for (let attempt = 0; attempt < 4; attempt += 1) {
          await page
            .getByRole("region", { name: regionLabel, exact: true })
            .evaluate((list) => {
              let container = list.parentElement;
              while (
                container &&
                !["auto", "scroll"].includes(
                  getComputedStyle(container).overflowY
                )
              )
                container = container.parentElement;
              if (container) container.scrollTop = container.scrollHeight;
            });
          const more = page.getByRole("button", {
            name: loadMoreLabel,
            exact: true,
          });
          if (await more.count()) {
            // Reaching the button can itself start automatic pagination. The final
            // response may remove it before Playwright finishes the click.
            await more
              .click({ timeout: 1500 })
              .catch(async (error: unknown) => {
                if (await more.count()) throw error;
              });
          }
          if (await lastWave.count()) break;
        }
        await expect(lastWave).toBeVisible();
        await expect(
          page.getByRole("button", {
            name: loadMoreLabel,
            exact: true,
          })
        ).toHaveCount(0);
      };
      await page.goto("/waves", { waitUntil: "domcontentloaded" });
      await page
        .getByRole("button", { name: "Pinned", exact: true })
        .filter({ visible: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Joined wave 45", exact: true })
      ).toBeVisible();
      await selectCollection();
      const more = page.getByRole("button", {
        name: loadMoreLabel,
        exact: true,
      });
      await more.click();
      const retry = page.getByRole("button", {
        name: retryLabel,
        exact: true,
      });
      await expect(retry).toBeVisible({ timeout: 30000 });
      // All keeps pins reachable during a failure; Joined follows its loaded batches.
      const pinnedWave = page.getByRole("link", {
        name: "Joined wave 45",
        exact: true,
      });
      if (collection === "Joined") await expect(pinnedWave).toHaveCount(0);
      else await expect(pinnedWave).toBeVisible();
      await expect(
        page.getByRole("status").filter({
          hasText:
            collection === "Joined"
              ? "Some joined waves could not be loaded."
              : "Some waves could not be loaded.",
        })
      ).toBeVisible();
      // Keep background refreshes failing until the real Retry click. Otherwise
      // they can recover the list and remove Retry before Playwright activates it.
      await retry.evaluate((button, attribute) => {
        button.addEventListener(
          "click",
          () => document.documentElement.setAttribute(attribute, "true"),
          { capture: true, once: true }
        );
      }, retryRequestedAttribute);
      retryRecoveryArmed = true;
      await retry.click();
      await finishPagination();
      await page.reload({ waitUntil: "domcontentloaded" });
      await finishPagination();
      // Both destinations rebuild the real sidebar and retain the saved collection.
      await page.goto("/messages", { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(/\/messages$/);
      await page.goto("/waves", { waitUntil: "domcontentloaded" });
      await finishPagination();
      expect(requested).toContain("joined-continuation-alpha");
      expect(requested).toContain("joined-continuation-beta");
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(
          `${collection.toLowerCase()}-waves-pagination.png`
        ),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
    });
  }

  test("aligns Waves collection filters with the search control", async ({
    page,
  }, testInfo) => {
    const app = testInfo.project.name === "web-mobile-chromium";
    const sandbox = await installCompetitionApi(page);
    if (app)
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    await page.goto("/waves");
    const filters = page
      .getByRole("group", { name: "Wave list filter", exact: true })
      .filter({ visible: true });
    const search = page
      .getByRole("button", { name: "Find a wave…", exact: true })
      .filter({ visible: true });
    const searchSurface = page
      .getByRole("button", { name: "Find a wave…", exact: true })
      .filter({ visible: true })
      .locator("span");
    await expect(filters).toHaveCSS("height", app ? "40px" : "36px");
    await expect(filters).toHaveCSS("border-top-width", "1px");
    await expect(searchSurface).toHaveCSS("height", app ? "40px" : "36px");
    await expect
      .poll(async () => {
        const filterBox = await filters.boundingBox();
        const searchBox = await searchSurface.boundingBox();
        return filterBox && searchBox
          ? Math.abs(
              filterBox.y +
                filterBox.height / 2 -
                (searchBox.y + searchBox.height / 2)
            )
          : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(1);
    if (app) await expect(search).toHaveCSS("height", "44px");
    for (const name of ["Pinned", "Joined", "All"]) {
      const filter = filters.getByRole("button", { name, exact: true });
      await expect(filter).toHaveCSS("height", app ? "34px" : "30px");
      await expect(filter).toHaveCSS("font-size", "12px");
      await expect(filter).toHaveCSS(
        "font-weight",
        name === "Pinned" ? "400" : "500"
      );
      await expect(filter).toHaveCSS("padding-left", "8px");
      await expect(filter).toHaveCSS("padding-right", "8px");
      if (app) {
        const touchArea = await filter.evaluate((element) => {
          const box = element.getBoundingClientRect();
          const centerX = box.x + box.width / 2;
          const centerY = box.y + box.height / 2;
          return {
            height: getComputedStyle(element, "::before").height,
            edgesReachTab: [-21, 21].every((offset) =>
              element.contains(
                document.elementFromPoint(centerX, centerY + offset)
              )
            ),
          };
        });
        expect(touchArea).toEqual({ height: "44px", edgesReachTab: true });
        const box = await filter.boundingBox();
        expect(box).not.toBeNull();
        await page.touchscreen.tap(box!.x + box!.width / 2, box!.y - 4);
      } else {
        await filter.click();
      }
      await expect(filter).toHaveAttribute("aria-pressed", "true");
      await expect(filter).toHaveCSS("font-weight", "500");
    }
    await search.click();
    const input = page.getByRole("searchbox", { name: "Find a wave…" });
    await expect(input).toBeFocused();
    await input.press("Escape");
    await expect(search).toBeFocused();
    await expect(filters).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("wave-filter-search-alignment.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    expect(sandbox.requests).toHaveLength(0);
  });

  test("offers Join in the wave header and keeps the first row pin tooltip above the list filter", async ({
    page,
  }, testInfo) => {
    const app = testInfo.project.name === "web-mobile-chromium";
    const sandbox = await installCompetitionApi(page);
    if (app)
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    await page.goto(`/waves/${WAVE}`);

    // The sandbox profile has not joined this wave, so Join is the header CTA
    // in both the web header and the native app header.
    const join = page
      .getByRole("button", {
        name: "Join Local Composer Sandbox Wave",
        exact: true,
      })
      .filter({ visible: true });
    await expect(join).toBeVisible({ timeout: 30000 });
    await expect(join).toHaveText("Join");
    await expect(join).toHaveCSS("height", app ? "36px" : "32px");
    await expect(join).toHaveCSS("padding-left", app ? "10px" : "12px");
    await expect(join).toHaveCSS("padding-right", app ? "10px" : "14px");
    const joinIcon = page
      .getByRole("button", {
        name: "Join Local Composer Sandbox Wave",
        exact: true,
      })
      .filter({ visible: true })
      .locator("svg")
      .first();
    await expect(joinIcon).toHaveCSS("width", app ? "16px" : "14px");
    await expect(joinIcon).toHaveAttribute("stroke-width", app ? "2" : "1.75");
    await expect(join).toHaveCSS("font-weight", "600");
    await expect(join.getByText("Join", { exact: true })).toHaveCSS(
      "font-weight",
      "600"
    );
    const waveName = page
      .getByRole("button", { name: /^About Local Composer Sandbox Wave/ })
      .filter({ visible: true });
    await expect(
      app
        ? waveName.getByText("Local Composer Sandbox Wave", { exact: true })
        : waveName
    ).toHaveCSS("font-weight", "500");
    await expect(join).toBeInViewport({ ratio: 1 });
    const joinBox = await join.boundingBox();
    expect(joinBox?.height).toBeGreaterThanOrEqual(24);
    expect(joinBox?.width).toBeGreaterThanOrEqual(24);
    await expectNoHorizontalOverflow(page);

    if (!app) {
      // The first row sits directly under the sticky All/Pinned/Joined filter.
      const waveList = page.getByRole("region", {
        name: /^(All recent waves list|Following waves list|Pinned)$/,
      });
      await waveList.getByRole("link").first().hover();
      const pin = waveList
        .getByRole("button", { name: /^(Pin|Unpin) wave$/ })
        .first();
      await pin.hover();
      await expect(pin).toHaveCSS("background-color", "rgb(28, 28, 33)");
      await expect(pin).toHaveCSS("color", "rgb(255, 255, 255)");
      const tooltip = page
        .getByRole("tooltip")
        .filter({ hasText: /^(Pin|Unpin)$/ });
      await expect(tooltip).toBeVisible();
      await expect
        .poll(() =>
          tooltip.evaluate((element) => {
            const box = element.getBoundingClientRect();
            const previous = (element as HTMLElement).style.pointerEvents;
            // Tooltips ignore the pointer; enable hit-testing briefly.
            (element as HTMLElement).style.pointerEvents = "auto";
            const hits = [0.15, 0.5, 0.85].map((fraction) => {
              const hit = document.elementFromPoint(
                box.left + box.width * fraction,
                box.top + box.height / 2
              );
              return hit !== null && element.contains(hit);
            });
            (element as HTMLElement).style.pointerEvents = previous;
            return hits.every(Boolean);
          })
        )
        .toBe(true);
    }
    expect(sandbox.requests).toHaveLength(0);
  });

  test("keeps the draft editor footer flush with its scroll container", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`${ROOT}/new`);
    const name = page.getByLabel("Decision name", { exact: true });
    await expect(name).toBeVisible({ timeout: 30000 });
    const footer = page
      .getByRole("button", { name: "Close editor", exact: true })
      .locator("..");

    for (const draft of ["new", "reopened"]) {
      if (draft === "reopened") {
        await name.fill("Footer layout draft");
        await expect.poll(() => sandbox.requests.length).toBe(1);
        await page.goto(`${ROOT}/draft`);
        await expect(name).toHaveValue("Footer layout draft");
      }
      for (const progress of [0, 0.5, 1]) {
        await name.evaluate((element, fraction) => {
          let container = element.parentElement;
          while (
            container &&
            !/(auto|scroll)/.test(getComputedStyle(container).overflowY)
          ) {
            container = container.parentElement;
          }
          if (!container) throw new Error("Draft scroll container missing");
          container.scrollTop =
            fraction * (container.scrollHeight - container.clientHeight);
        }, progress);
        await expect
          .poll(() =>
            footer.evaluate((element) => {
              let container = element.parentElement;
              while (
                container &&
                !/(auto|scroll)/.test(getComputedStyle(container).overflowY)
              ) {
                container = container.parentElement;
              }
              if (!container) throw new Error("Draft scroll container missing");
              return Math.abs(
                container.getBoundingClientRect().bottom -
                  element.getBoundingClientRect().bottom
              );
            })
          )
          .toBeLessThanOrEqual(1);
        await expect(
          footer.getByRole("button", { name: "Next", exact: true })
        ).toBeInViewport({ ratio: 1 });
        if (progress === 0.5) {
          await page.screenshot({
            path: testInfo.outputPath(`${draft}-draft-footer.png`),
          });
        }
      }
      await expect
        .poll(() =>
          footer.evaluate((element) => {
            const fields = element
              .closest("section")
              ?.querySelector("fieldset");
            if (!fields) throw new Error("Draft fields missing");
            return (
              fields.getBoundingClientRect().bottom -
              element.getBoundingClientRect().top
            );
          })
        )
        .toBeLessThanOrEqual(0);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps the editor in place when option cards receive focus", async ({
    page,
  }, testInfo) => {
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Viewport missing");
    const { name, footer } = await openAppearanceDraft(page, {
      width: Math.min(viewport.width, 730),
      height: 800,
    });
    for (const draft of ["new", "reopened"]) {
      if (draft === "reopened") {
        await page.goto(`${ROOT}/draft`);
        await expect(name).toHaveValue("Appearance layout draft");
      }
      await expect
        .poll(() =>
          footer.evaluate((element) => element.getBoundingClientRect().bottom)
        )
        .toBeCloseTo(800, 0);
      const restingBottom = await footer.evaluate(
        (element) => element.getBoundingClientRect().bottom
      );
      await page.getByText("Perpetual Ranking", { exact: true }).click();
      await page
        .getByRole("button", { name: /^Appearance and labels/ })
        .click();
      for (const { mode, key } of [
        { mode: "Summary card", key: null },
        { mode: "Full proposal", key: null },
        { mode: "Summary card", key: "ArrowDown" },
        { mode: "Full proposal", key: "ArrowUp" },
      ]) {
        if (key) await page.keyboard.press(key);
        else await page.getByText(mode, { exact: true }).click();
        const radio = page.getByRole("radio", { name: new RegExp(`^${mode}`) });
        await expect(radio).toBeChecked();
        await expect(radio).toBeFocused();
        // Compare with the resting viewport position, not the scroll container:
        // an out-of-bounds radio can scroll a hidden ancestor and move both.
        const largestDrift = await footer.evaluate(
          async (element, bottom) =>
            new Promise<number>((resolve) => {
              const startedAt = performance.now();
              let maximum = 0;
              const sample = () => {
                maximum = Math.max(
                  maximum,
                  Math.abs(element.getBoundingClientRect().bottom - bottom)
                );
                if (performance.now() - startedAt >= 750) resolve(maximum);
                else requestAnimationFrame(sample);
              };
              requestAnimationFrame(sample);
            }),
          restingBottom
        );
        expect(largestDrift).toBeLessThanOrEqual(1);
      }
      await page.screenshot({
        path: testInfo.outputPath(`${draft}-option-focus-footer.png`),
      });
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps the draft footer at the bottom when proposal appearance changes", async ({
    page,
  }, testInfo) => {
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Viewport missing");
    const { name, footer } = await openAppearanceDraft(page, {
      ...viewport,
      height: 1600,
    });

    for (const draft of ["new", "reopened"]) {
      if (draft === "reopened") {
        await page.goto(`${ROOT}/draft`);
        await expect(name).toHaveValue("Appearance layout draft");
      }
      await page
        .getByRole("button", { name: /^Appearance and labels/ })
        .click();
      for (const mode of ["Full proposal", "Summary card", "Full proposal"]) {
        await page.getByText(mode, { exact: true }).click();
        await expect(
          page.getByRole("radio", { name: new RegExp(`^${mode}`) })
        ).toBeChecked();
        // Sample throughout the height animation so a passing initial position
        // cannot hide a footer jump after the appearance controls settle.
        const largestGap = await footer.evaluate(async (element) => {
          let container = element.parentElement;
          while (
            container &&
            !/(auto|scroll)/.test(getComputedStyle(container).overflowY)
          ) {
            container = container.parentElement;
          }
          if (!container) throw new Error("Draft scroll container missing");
          const scrollContainer = container;
          return new Promise<number>((resolve) => {
            const startedAt = performance.now();
            let maximum = 0;
            const sample = () => {
              maximum = Math.max(
                maximum,
                Math.abs(
                  scrollContainer.getBoundingClientRect().bottom -
                    element.getBoundingClientRect().bottom
                )
              );
              if (performance.now() - startedAt >= 750) resolve(maximum);
              else requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          });
        });
        expect(largestGap).toBeLessThanOrEqual(1);
        await expect(
          footer.getByRole("button", { name: "Next", exact: true })
        ).toBeInViewport({ ratio: 1 });
        await page
          .getByRole("group", { name: "Proposal card appearance", exact: true })
          .screenshot({
            path: testInfo.outputPath(
              `${draft}-${mode === "Full proposal" ? "full" : "summary"}-appearance.png`
            ),
            animations: "disabled",
          });
      }
      await page.screenshot({
        path: testInfo.outputPath(`${draft}-appearance-footer.png`),
      });
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps competition fields above the app keyboard and restores the footer", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "App keyboard layout"
    );
    const sandbox = await installCompetitionApi(page);
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    await page.goto(`${ROOT}/new`);
    const name = page.getByLabel("Decision name", { exact: true });
    const footer = page
      .getByRole("button", { name: "Close editor", exact: true })
      .locator("..");

    for (const draft of ["new", "reopened"]) {
      if (draft === "reopened") {
        await name.fill("Keyboard layout draft");
        await expect.poll(() => sandbox.requests.length).toBe(1);
        await page.setViewportSize({ width: 375, height: 667 });
        await page.goto(`${ROOT}/draft`);
        await expect(name).toHaveValue("Keyboard layout draft");
      }
      await expect(name).toBeVisible({ timeout: 30000 });
      await expect(footer).toBeInViewport();
      let restingBottom = 0;
      // Capture the rendered viewport baseline in the poll that validates it.
      await expect
        .poll(async () => {
          const bounds = await footer.boundingBox();
          restingBottom = bounds ? bounds.y + bounds.height : 0;
          return restingBottom;
        })
        .toBeCloseTo(page.viewportSize()!.height, 0);
      for (const label of ["Decision name", "Description"]) {
        const field = page.getByLabel(label, { exact: true });
        expect(
          await field.evaluate((element) =>
            Number.parseFloat(getComputedStyle(element).fontSize)
          )
        ).toBeGreaterThanOrEqual(16);
        await field.tap();
        for (const keyboardHeight of draft === "new"
          ? [320, 400]
          : [260, 320]) {
          await page.evaluate((height) => {
            const viewport = globalThis.visualViewport;
            if (!viewport) throw new Error("Visual viewport missing");
            Object.defineProperty(viewport, "height", {
              configurable: true,
              value: globalThis.innerHeight - height,
            });
            viewport.dispatchEvent(new Event("resize"));
          }, keyboardHeight);
          await expect(page.locator("html")).toHaveAttribute(
            "data-native-keyboard-visible",
            "true"
          );
          await expect(field).toBeFocused();
          await expect
            .poll(() =>
              field.evaluate((element) => {
                let container = element.parentElement;
                while (
                  container &&
                  !/(auto|scroll)/.test(getComputedStyle(container).overflowY)
                ) {
                  container = container.parentElement;
                }
                if (!container)
                  throw new Error("Draft scroll container missing");
                const bounds = element.getBoundingClientRect();
                return {
                  aboveKeyboard:
                    bounds.bottom <=
                    (globalThis.visualViewport?.height ?? 0) - 8,
                  belowHeader:
                    bounds.top >= container.getBoundingClientRect().top + 8,
                };
              })
            )
            .toEqual({ aboveKeyboard: true, belowHeader: true });
        }
        await expect
          .poll(
            async () => {
              const fieldBox = await field.boundingBox();
              const footerBox = await footer.boundingBox();
              return fieldBox && footerBox
                ? fieldBox.y + fieldBox.height - footerBox.y
                : Number.POSITIVE_INFINITY;
            },
            { message: `${draft} ${label} must not be covered by the footer` }
          )
          .toBeLessThanOrEqual(-8);
      }
      await page.screenshot({
        path: testInfo.outputPath(`${draft}-description-keyboard.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await name.evaluate(() => {
        if (document.activeElement instanceof HTMLElement)
          document.activeElement.blur();
        const viewport = globalThis.visualViewport;
        if (!viewport) throw new Error("Visual viewport missing");
        Reflect.deleteProperty(viewport, "height");
        viewport.dispatchEvent(new Event("resize"));
      });
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-native-keyboard-visible",
        "true"
      );
      await expect
        .poll(() =>
          footer.evaluate((element) => element.getBoundingClientRect().bottom)
        )
        .toBeCloseTo(restingBottom, 0);
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps decision validation feedback visible above phone navigation", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const widths =
      testInfo.project.name === "web-mobile-chromium"
        ? [498, 320, 768]
        : [1280];
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === 320 ? 560 : 844 });
      await page.goto(`${ROOT}/new`);
      const name = page.getByRole("textbox", {
        name: "Decision name",
        exact: true,
      });
      await name.fill("");
      const next = page.getByRole("button", { name: "Next", exact: true });
      const footer = page
        .getByRole("button", { name: "Next", exact: true })
        .locator("..");
      await expect(name).toHaveAttribute("required", "");
      await expect(
        page.getByLabel("Decision name", { exact: true })
      ).toHaveCount(1);
      await expect(name).toHaveAttribute("aria-invalid", "false");
      await expect(name).toHaveAccessibleDescription("");
      await next.click();
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(name).toBeFocused();
      await expect(name).toHaveCSS("border-width", "1px");
      await expect(name).toHaveCSS("outline-width", "1px");
      await expect(name).toBeInViewport({ ratio: 1 });
      const message = page.getByRole("alert").filter({
        hasText: "Complete the required fields before continuing.",
      });
      await expect(message).toHaveCount(1);
      await expect(message).toBeVisible();
      await expect(name).toHaveAccessibleDescription(
        "Complete the required fields before continuing."
      );
      await expect(
        page.getByRole("alert", { includeHidden: true }).filter({
          hasText: "Complete the required fields before continuing.",
        })
      ).toHaveCount(1);
      if (width < 768) {
        await expect(message).toBeInViewport({ ratio: 1 });
        await expect(next).toBeInViewport({ ratio: 1 });
        await expect(footer).toContainText(
          "Complete the required fields before continuing."
        );
        const messageBounds = await message.boundingBox();
        const actionBounds = await next.boundingBox();
        expect(messageBounds!.y + messageBounds!.height).toBeLessThanOrEqual(
          actionBounds!.y - 8
        );
      } else {
        await expect(footer.getByRole("alert")).toHaveCount(0);
      }
      await page.screenshot({
        path: testInfo.outputPath(`decision-validation-${width}px.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await name.fill("Validation placement draft");
      await expect(name).toHaveAttribute("aria-invalid", "false");
      await expect(name).not.toHaveAttribute("aria-describedby", /.+/);
      await expect(name).toHaveAccessibleDescription("");
      await expect(message).toHaveCount(0);
      await name.fill("   ");
      await next.click();
      await expect(name).toHaveAttribute("aria-invalid", "true");
      await expect(name).toHaveAccessibleDescription(
        "Complete the required fields before continuing."
      );
      await name.fill("Validation placement draft");
      await expect(name).toHaveAccessibleDescription("");
      await next.click();
      await expect(
        page.getByRole("group", { name: "Who can drop", exact: true })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps phone web decision type options on the sheet surface", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "The sheet surface is specific to the phone viewport."
    );
    await page.setViewportSize({ width: 498, height: 844 });
    await installCompetitionApi(page);
    await page.goto(`${ROOT}/new`);
    const trigger = page.getByRole("combobox", {
      name: "Decision type",
      exact: true,
    });
    await trigger.click();
    const sheet = page.getByRole("dialog", {
      name: "Decision type",
      exact: true,
    });
    const choices = sheet.getByRole("listbox", {
      name: "Decision type",
      exact: true,
    });
    await expect(choices).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(
      choices.getByRole("option", { name: "Rank", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await page.screenshot({
      path: testInfo.outputPath("phone-web-decision-type-surface.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await choices.getByRole("option", { name: "Approve", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(trigger).toHaveText("Approve");
    await expect(trigger).toBeFocused();
    await expectNoHorizontalOverflow(page);
  });

  test("uses the shared competition type dropdown and app bottom sheet", async ({
    page,
  }, testInfo) => {
    const app = testInfo.project.name === "web-mobile-chromium";
    await installCompetitionApi(page);
    if (app) {
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    }
    await page.goto(`${ROOT}/new`);
    const trigger = page.getByRole("combobox", {
      name: "Decision type",
      exact: true,
      includeHidden: true,
    });
    await expect(trigger).toHaveText("Rank");
    const name = page.getByLabel("Decision name", { exact: true });
    const description = page.getByLabel("Description", { exact: true });
    await name.focus();
    await page.keyboard.press("Tab");
    await expect(description).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(trigger).toBeFocused();
    await expect
      .poll(async () => {
        const nameBox = await name.boundingBox();
        const typeBox = await trigger.boundingBox();
        const descriptionBox = await description.boundingBox();
        if (!nameBox || !typeBox || !descriptionBox) return false;
        return (
          Math.abs(nameBox.width - descriptionBox.width) <= 1 &&
          descriptionBox.y >= nameBox.y + nameBox.height &&
          typeBox.y >= descriptionBox.y + descriptionBox.height &&
          Math.abs(typeBox.x + typeBox.width - nameBox.x - nameBox.width) <= 1
        );
      })
      .toBe(true);
    await expect(trigger).toHaveAttribute(
      "aria-haspopup",
      app ? "dialog" : "listbox"
    );
    await expect
      .poll(() =>
        trigger.evaluate((element) => {
          const icon = element.querySelector("svg");
          if (!icon) throw new Error("Dropdown chevron missing");
          return (
            element.getBoundingClientRect().right -
            icon.getBoundingClientRect().right
          );
        })
      )
      .toBeGreaterThanOrEqual(8);

    if (app) await trigger.tap();
    else await trigger.press("ArrowDown");
    const choices = page.getByRole("listbox", {
      name: "Decision type",
      exact: true,
    });
    await expect(choices).toBeVisible();
    if (app)
      await expect(choices).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(
      choices.getByRole("option", { name: "Rank", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    if (app) {
      const sheet = page.getByRole("dialog", {
        name: "Decision type",
        exact: true,
      });
      await expect(sheet).toHaveAttribute("aria-modal", "true");
      await expect(sheet).toHaveAttribute(
        "id",
        (await trigger.getAttribute("aria-controls"))!
      );
      const sheetPanel = page
        .getByRole("dialog", { name: "Decision type", exact: true })
        .locator(".mobile-wrapper-dialog");
      await expect(sheetPanel).toBeVisible();
      await expect
        .poll(() =>
          sheetPanel.evaluate((element) =>
            Math.abs(innerHeight - element.getBoundingClientRect().bottom)
          )
        )
        .toBeLessThanOrEqual(1);
    } else {
      await expect(choices).toHaveAttribute(
        "id",
        (await trigger.getAttribute("aria-controls"))!
      );
      await expect(
        page.getByRole("dialog", { name: "Decision type", exact: true })
      ).toHaveCount(0);
      await expect(
        choices.getByRole("option", { name: "Rank", exact: true })
      ).toBeFocused();
    }
    await page.screenshot({
      path: testInfo.outputPath("competition-type-open.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    if (app)
      await choices.getByRole("option", { name: "Approve", exact: true }).tap();
    else {
      await page.keyboard.press("ArrowDown");
      await expect(
        choices.getByRole("option", { name: "Approve", exact: true })
      ).toBeFocused();
      await page.keyboard.press("Enter");
    }
    await expect(trigger).toHaveText("Approve");
    await expect(choices).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(page.getByText("Ranking mode", { exact: true })).toHaveCount(
      0
    );
    const appearanceSettings = page.getByRole("button", {
      name: /^Appearance and labels/,
    });
    await appearanceSettings.click();
    await page
      .getByLabel("Submission button label", { exact: true })
      .locator("..")
      .screenshot({
        animations: "disabled",
        path: testInfo.outputPath("submission-label-input.png"),
      });
    await page
      .getByRole("heading", { name: "Tab labels", exact: true })
      .locator("..")
      .screenshot({
        animations: "disabled",
        path: testInfo.outputPath("approval-label-inputs.png"),
      });
    await appearanceSettings.click();
    await trigger.focus();
    await trigger.click();
    await expect(
      choices.getByRole("option", { name: "Approve", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Escape");
    await expect(choices).toBeHidden();
    await expect(trigger).toHaveText("Approve");
    await expect(trigger).toBeFocused();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trigger.click();
    await choices.getByRole("option", { name: "Rank", exact: true }).click();
    await expect(trigger).toHaveText("Rank");
    await expect(choices).toBeHidden();
    await page.getByText("Perpetual Ranking", { exact: true }).click();
    const ranking = page.getByRole("group", {
      name: "Ranking mode",
      exact: true,
    });
    await ranking.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("compact-ranking-options.png"),
    });
    await page
      .getByRole("button", { name: "Appearance and labels", exact: true })
      .click();
    const appearance = page.getByRole("group", {
      name: "Proposal card appearance",
      exact: true,
    });
    const mediaChoice = appearance.getByRole("checkbox", {
      name: "Image on summary card",
      exact: true,
    });
    await mediaChoice.scrollIntoViewIfNeeded();
    await expect(mediaChoice).toBeInViewport({ ratio: 1 });
    await appearance.screenshot({
      animations: "disabled",
      path: testInfo.outputPath("compact-appearance-options.png"),
    });
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Viewport missing");
    for (const width of app
      ? [viewport.width, 320]
      : [viewport.width, 639, 640, 768]) {
      await page.setViewportSize({ ...viewport, width });
      await expect(mediaChoice).toHaveCSS("opacity", "0");
      for (const options of [ranking, appearance]) {
        await expect
          .poll(() =>
            options.getByRole("radio").evaluateAll((radios) =>
              radios.every((radio) => {
                const preview = radio.closest("label")?.firstElementChild;
                const content = radio.parentElement;
                if (!preview || !content) return false;
                const previewBox = preview.getBoundingClientRect();
                const contentBox = content.getBoundingClientRect();
                return previewBox.right <= contentBox.left;
              })
            )
          )
          .toBe(true);
      }
      if (width < 768) {
        for (const options of [ranking, appearance]) {
          const previews = await options
            .getByRole("radio")
            .evaluateAll((radios) =>
              radios.map((radio) => {
                const preview = radio.closest("label")!.firstElementChild!;
                const bounds = preview.getBoundingClientRect();
                return { width: bounds.width, height: bounds.height };
              })
            );
          expect(previews).toEqual([
            { width: 56, height: 44 },
            { width: 56, height: 44 },
          ]);
        }
        await expect(
          page.getByRole("button", { name: "Next", exact: true })
        ).toHaveCSS("height", "44px");
        await expect(
          page.getByRole("button", { name: "Next", exact: true })
        ).toHaveCSS("flex-grow", "0");
        const limit = page.getByRole("spinbutton", {
          name: "Maximum proposal preview characters",
          exact: true,
        });
        const image = page.getByRole("checkbox", {
          name: "Image on summary card",
          exact: true,
        });
        await expect(limit).toHaveCSS("width", "80px");
        await expect(
          page
            .getByRole("button", { name: "Appearance and labels", exact: true })
            .locator("..")
        ).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
        expect(
          await limit.evaluate((element) => {
            const row = element.parentElement!.parentElement!;
            return row.scrollWidth - row.clientWidth;
          })
        ).toBeLessThanOrEqual(1);
        if (width === 320)
          await appearance.screenshot({
            path: testInfo.outputPath("appearance-options-320px.png"),
            animations: "disabled",
          });
        const firstRow = await limit.boundingBox();
        const secondRow = await image.boundingBox();
        expect(firstRow).not.toBeNull();
        expect(secondRow).not.toBeNull();
        expect(secondRow!.y).toBeGreaterThan(firstRow!.y + firstRow!.height);
      }
      await expectNoHorizontalOverflow(page);
      if (width === 639 || width === 640) {
        await ranking.screenshot({
          animations: "disabled",
          path: testInfo.outputPath(`ranking-options-${width}px.png`),
        });
        await appearance.screenshot({
          animations: "disabled",
          path: testInfo.outputPath(`appearance-options-${width}px.png`),
        });
      }
    }
    await page.setViewportSize(viewport);
  });

  test("protects an unfinished draft when browser storage is unavailable", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key.startsWith("competition-editor:"))
          throw new DOMException("Storage unavailable", "QuotaExceededError");
        return setItem.call(this, key, value);
      };
    });
    const sandbox = await installCompetitionApi(page);
    await page.goto(ROOT);
    await openNewCompetition(page);
    await page
      .getByRole("combobox", { name: "Decision type", exact: true })
      .click();
    await page.getByRole("option", { name: "Approve", exact: true }).click();
    await page
      .getByLabel("Decision name", { exact: true })
      .fill("Unsaved approve draft");
    const dialogPromise = page.waitForEvent("dialog");
    const reload = page.evaluate(() => {
      globalThis.location.reload();
    });
    const dialog = await dialogPromise;
    expect(dialog.type()).toBe("beforeunload");
    await dialog.dismiss();
    await reload;
    await expect(page.getByLabel("Decision name", { exact: true })).toHaveValue(
      "Unsaved approve draft"
    );
    expect(sandbox.requests).toHaveLength(0);
  });

  test("creates one native identity entry with dedicated immutable drop content", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page, true);
    await page.goto(`${ROOT}/alpha`);
    await expectSubmissionActionsGrouped(page);
    await expectNoHorizontalOverflow(page);
    const initialViewport = page.viewportSize();
    await page.setViewportSize({ width: 653, height: 897 });
    await expectPhoneSubmissionRow(page);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 442, height: 897 });
    await expectPhoneSubmissionRow(page);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 320, height: 780 });
    await expectPhoneSubmissionRow(page);
    await expectNoHorizontalOverflow(page);
    if (initialViewport) await page.setViewportSize(initialViewport);
    await page.getByRole("button", { name: "Drop", exact: true }).click();
    const composer = page.getByRole("region", {
      name: "Submit an entry",
      exact: true,
    });
    await composer
      .getByLabel("Entry title", { exact: true })
      .fill("New native entry");
    await expect(
      composer.getByText("Nominating yourself: playwright", { exact: true })
    ).toBeVisible();
    const editor = composer.getByRole("textbox", {
      name: "Describe your wave",
      exact: true,
    });
    await editor.fill("Entry body in shared chat");
    const terms = composer.getByRole("checkbox", {
      name: "I agree to this decision’s terms.",
      exact: true,
    });
    await expect(terms).toHaveAccessibleDescription(
      "Keep submissions original and follow this competition’s rules."
    );
    await terms.check();
    await composer
      .getByRole("button", { name: "Submit an entry", exact: true })
      .click();
    await expect(page).toHaveURL(/\?entry=entry-alpha$/, { timeout: 30000 });
    await expect(
      page.getByRole("status").filter({ hasText: "Your entry is in" })
    ).toBeVisible();
    await page
      .getByRole("button", { name: "My submissions", exact: true })
      .click();
    const ownEntries = page.getByRole("dialog", {
      name: "My submissions",
      exact: true,
    });
    await expect(
      ownEntries.getByText("Recorded alpha entry", { exact: true })
    ).toBeVisible();
    await expect(
      ownEntries.getByText("Recorded beta entry", { exact: true })
    ).toHaveCount(0);
    await ownEntries
      .getByRole("button", { name: "Close my submissions" })
      .click();
    await expect(ownEntries).toHaveCount(0);
    const mySubmissions = page.getByRole("button", {
      name: "My submissions",
      exact: true,
    });
    await expect(mySubmissions).toBeFocused();
    await expect(page).toHaveURL(/\?entry=entry-alpha$/);
    await mySubmissions.click();
    await page.keyboard.press("Escape");
    await expect(ownEntries).toHaveCount(0);
    await expect(mySubmissions).toBeFocused();
    await mySubmissions.click();
    await ownEntries.getByText("Recorded alpha entry", { exact: true }).click();
    await expect(ownEntries).toHaveCount(0);
    await expect(page).toHaveURL(
      new RegExp(`entry=entry-alpha&drop=${entryDropId("alpha")}`)
    );
    await expectNoHorizontalOverflow(page);
    expect(sandbox.requests).toHaveLength(1);
    expect(sandbox.requests[0]?.path).toContain("/alpha/entries");
    expect(sandbox.requests[0]?.body).toMatchObject({
      config_version: 1,
      drop: {
        wave_id: WAVE,
        drop_type: "PARTICIPATORY",
        title: "New native entry",
        signature: null,
        metadata: [
          {
            data_key: "identity",
            data_value: "0x0000000000000000000000000000000000000529",
          },
        ],
        parts: [{ content: "Entry body in shared chat" }],
      },
    });
  });

  test("opens personal entry actions through explicit competition navigation", async ({
    page,
    isMobile,
  }) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`${ROOT}/alpha?tab=leaderboard&default=1`);
    await expect(page).toHaveURL(/tab=leaderboard&default=1$/);
    await page
      .getByRole("button", { name: "My submissions", exact: true })
      .click();
    const ownEntries = page.getByRole("dialog", {
      name: "My submissions",
      exact: true,
    });
    const entry = page
      .getByRole("dialog", { name: "My submissions", exact: true })
      .locator('[data-competition-entry="entry-alpha"]');
    const title = entry.getByText("Recorded alpha entry", { exact: true });
    await expect(title).toBeVisible();
    if (isMobile) {
      const touchTarget = await title.elementHandle();
      if (!touchTarget) throw new Error("Personal entry title was not mounted");
      await touchTarget.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const touch = new Touch({
          identifier: 1,
          target: element,
          clientX: box.x + box.width / 2,
          clientY: box.y + box.height / 2,
        });
        element.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            cancelable: true,
            touches: [touch],
            changedTouches: [touch],
          })
        );
      });
      await expect(
        page.getByRole("button", { name: "Open drop", exact: true })
      ).toBeVisible();
      await touchTarget.evaluate((element) => {
        const box = element.getBoundingClientRect();
        const touch = new Touch({
          identifier: 1,
          target: element,
          clientX: box.x + box.width / 2,
          clientY: box.y + box.height / 2,
        });
        element.dispatchEvent(
          new TouchEvent("touchend", {
            bubbles: true,
            touches: [],
            changedTouches: [touch],
          })
        );
      });
      await page
        .getByRole("button", { name: "Open drop", exact: true })
        .click();
    } else {
      await entry
        .getByRole("button", { name: "Open drop", exact: true })
        .click();
    }
    await expect(ownEntries).toHaveCount(0);
    await expect(page).toHaveURL(
      `${ROOT}/alpha?tab=leaderboard&drop=${entryDropId("alpha")}`
    );
    expect(sandbox.requests).toHaveLength(0);
  });

  test("recovers a failed first legacy leaderboard load without changing its view", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    let failLeaderboard = true;
    await page.route(
      `**/v3/waves/${WAVE}/competitions/alpha/leaderboard*`,
      async (route) => {
        if (!failLeaderboard) return route.fallback();
        return route.fulfill({
          status: 503,
          json: { message: "Temporary leaderboard failure" },
        });
      }
    );
    await page.goto(`${ROOT}/alpha`);
    const error = page
      .getByRole("alert")
      .filter({ hasText: "Couldn’t load submissions." });
    await expect(error).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("button", { name: "My submissions", exact: true })
    ).toBeVisible();
    await expectSubmissionActionsGrouped(page);
    failLeaderboard = false;
    await error.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(error).toHaveCount(0);
    await expect(
      page.getByRole("tab", { name: "List view", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expectNoHorizontalOverflow(page);
    expect(sandbox.requests).toHaveLength(0);
  });

  for (const app of [false, true]) {
    for (const view of ["List view", "Grid view"]) {
      test(`keeps live Main Stage artwork anchored after ranking refresh (${app ? "app" : "web"}, ${view})`, async ({
        page,
      }, testInfo) => {
        test.skip(
          app && testInfo.project.name !== "web-mobile-chromium",
          "Native branch simulation uses the mobile viewport."
        );
        if (app)
          await installSurfaceSimulation(
            page.context(),
            "capacitor-android-sim",
            process.env["PLAYWRIGHT_BASE_URL"]
          );
        const sockets: WebSocketRoute[] = [];
        await page.routeWebSocket(
          (url) =>
            url.port ===
            new URL(getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"]))
              .port,
          (socket) => {
            sockets.push(socket);
            socket.onMessage((message) => {
              const frame = JSON.parse(String(message)) as { type?: string };
              if (frame.type === "AUTHENTICATE")
                socket.send(
                  JSON.stringify({ type: "AUTHENTICATED", data: {} })
                );
              if (frame.type === "SYNC_NOTIFICATION_IDENTITIES")
                socket.send(
                  JSON.stringify({
                    type: "NOTIFICATION_IDENTITIES_SYNCED",
                    data: { profile_ids: [PROFILE] },
                  })
                );
            });
          }
        );
        const sandbox = await installCompetitionApi(
          page,
          false,
          true,
          MEMES_WAVE
        );
        sandbox.onlyCompetition("alpha");
        await sandbox.legacyPrimary("alpha");
        const response = await page.request.get(
          `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
        );
        const fixture = await response.json();
        fixture.wave.id = MEMES_WAVE;
        let order = Array.from({ length: 80 }, (_, index) => index);
        let refreshed = false;
        let leaderboardReads = 0;
        await installArtworkCompetitionResources(
          page,
          MEMES_WAVE,
          fixture.wave,
          () =>
            order.map((index) => ({
              ...fixture.drops[0],
              id: `00000000-0000-4000-8000-${String(index + 9000).padStart(12, "0")}`,
              serial_no: index + 9000,
              title: `Live artwork ${index}`,
              media: [
                {
                  url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS5cAAAAASUVORK5CYII=",
                  mime_type: "image/png",
                },
              ],
              drop_type: "SUBMISSION",
              submission_context: {
                status: "ACTIVE",
                has_metadata: false,
                voting: {
                  is_open: true,
                  total_votes_given: refreshed ? 900000 : 1000,
                  current_calculated_vote: refreshed ? 900000 : 1000,
                  predicted_final_vote: refreshed ? 900000 : 1000,
                  voters_count: 1,
                  place: order.indexOf(index) + 1,
                  context_profile_context: {
                    can_vote: true,
                    min: -1000,
                    max: 1000,
                    current: 0,
                  },
                },
              },
            })),
          () => {
            leaderboardReads++;
          }
        );
        await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
        await page.getByRole("tab", { name: view, exact: true }).click();
        const list = page.getByRole("list", {
          name: "Leaderboard drops",
          exact: true,
        });
        await expect(list).toBeVisible({ timeout: 30000 });
        const scroller = page
          .getByRole("list", { name: "Leaderboard drops", exact: true })
          .locator(
            'xpath=ancestor::div[contains(@class,"tw-overflow-y-auto")][1]'
          );
        await scroller.evaluate((element) =>
          element.scrollTo({ top: element.scrollHeight, behavior: "instant" })
        );
        if (view === "Grid view")
          await page
            .getByRole("button", { name: "Load more drops", exact: true })
            .click();
        await expect.poll(() => leaderboardReads).toBeGreaterThanOrEqual(2);
        await expect(list.getByRole("listitem").first()).toHaveAttribute(
          "aria-setsize",
          "80"
        );
        const markedScroller = await scroller.evaluateHandle((element) => {
          element.setAttribute("data-scroll-visit", "original");
          element.scrollTo({
            top: element.scrollHeight * 0.6,
            behavior: "instant",
          });
          return element;
        });
        await expect
          .poll(() => scroller.evaluate((element) => element.scrollTop))
          .toBeGreaterThan(1000);
        await expect(
          page
            .getByRole("list", { name: "Leaderboard drops", exact: true })
            .locator('[aria-busy="true"]')
        ).toHaveCount(0);
        const readAnchor = () =>
          list.evaluate((element) => {
            const container = element.closest(".tw-overflow-y-auto")!;
            const viewport = container.getBoundingClientRect();
            const card = Array.from(
              element.querySelectorAll<HTMLElement>(
                "[data-leaderboard-drop-id]"
              )
            ).find((candidate) => {
              const bounds = candidate.getBoundingClientRect();
              return (
                bounds.bottom > viewport.top + 100 &&
                bounds.top < viewport.bottom - 100
              );
            });
            return card
              ? {
                  id: card.dataset["leaderboardDropId"]!,
                  logicalIndex: Number(card.dataset["leaderboardLogicalIndex"]),
                  offset: card.getBoundingClientRect().top - viewport.top,
                }
              : null;
          });
        let currentAnchor = await readAnchor();
        await expect
          .poll(async () => {
            currentAnchor = await readAnchor();
            return currentAnchor !== null;
          })
          .toBe(true);
        const anchor = currentAnchor;
        if (!anchor) throw new Error("Visible artwork anchor missing");
        await list.evaluate((element) =>
          element.setAttribute("data-list-visit", "original")
        );
        const anchorCard = page
          .getByRole("list", { name: "Leaderboard drops", exact: true })
          .locator(`[data-leaderboard-drop-id="${anchor.id}"]`);
        await expect(anchorCard).toContainText("1,000");
        anchor.offset = await anchorCard.evaluate((element) => {
          const container = element.closest(".tw-overflow-y-auto")!;
          return (
            element.getBoundingClientRect().top -
            container.getBoundingClientRect().top
          );
        });
        const originalPosition = await anchorCard.getAttribute(
          "data-leaderboard-logical-index"
        );
        const readsBefore = leaderboardReads;
        expect(
          await markedScroller.evaluate((element) => element.isConnected),
          "the leaderboard scroller was replaced before the touch section"
        ).toBe(true);
        await markedScroller.dispose();
        const touch = app ? await page.context().newCDPSession(page) : null;
        if (touch) {
          await scroller.evaluate((element) => {
            for (const type of ["touchstart", "touchend", "touchcancel"])
              element.addEventListener(
                type,
                () => element.setAttribute("data-last-touch", type),
                { passive: true }
              );
          });
          const box = await scroller.boundingBox();
          await touch.send("Input.dispatchTouchEvent", {
            type: "touchStart",
            touchPoints: [{ x: box!.x + 2, y: box!.y + 200, id: 1 }],
          });
          await expect(scroller).toHaveAttribute(
            "data-last-touch",
            "touchstart"
          );
        }
        order = [...order.slice(12), ...order.slice(0, 12)];
        refreshed = true;
        await expect.poll(() => sockets.length).toBeGreaterThan(0);
        sockets[sockets.length - 1]!.send(
          JSON.stringify({
            type: "COMPETITION_UPDATE",
            data: {
              event_id: "live-ranking",
              event_version: 1,
              event_type: "COMPETITION_LEADERBOARD_UPDATED",
              wave_id: MEMES_WAVE,
              competition_id: "alpha",
            },
          })
        );
        await expect.poll(() => leaderboardReads).toBeGreaterThan(readsBefore);
        await expect(anchorCard).toContainText("900,000");
        await expect(scroller).toHaveAttribute("data-scroll-visit", "original");
        await expect(list).toHaveAttribute("data-list-visit", "original");
        if (touch) {
          await expect(scroller).toHaveAttribute(
            "data-last-touch",
            "touchstart"
          );
          await expect(anchorCard).toHaveAttribute(
            "data-leaderboard-logical-index",
            originalPosition!
          );
          await touch.send("Input.dispatchTouchEvent", {
            type: "touchEnd",
            touchPoints: [],
          });
          await touch.detach();
        }
        await expect(anchorCard).not.toHaveAttribute(
          "data-leaderboard-logical-index",
          originalPosition!
        );
        await expect
          .poll(() =>
            anchorCard.evaluate((element) => {
              const container = element.closest(".tw-overflow-y-auto")!;
              return (
                element.getBoundingClientRect().top -
                container.getBoundingClientRect().top
              );
            })
          )
          .toBeCloseTo(anchor.offset, 0);
        await expect(scroller).toHaveAttribute("data-scroll-visit", "original");
        const currentIndex = Number(
          await anchorCard.getAttribute("data-leaderboard-logical-index")
        );
        const distance = Math.ceil(
          Math.max(600, (await anchorCard.boundingBox())!.height + 100)
        );
        const move = async (direction: -1 | 1) => {
          if (app) {
            await swipeWithinScroller(page, scroller, -direction * distance);
          } else {
            await scroller.hover();
            const before = await scroller.evaluate(
              (element) => element.scrollTop
            );
            await page.mouse.wheel(0, direction * distance);
            // Wait for the wheel scroll to start before waiting for it to end.
            await expect
              .poll(() => scroller.evaluate((element) => element.scrollTop))
              .not.toBe(before);
            await waitForScrollRest(scroller);
          }
        };
        const readScrollPosition = async (dropId?: string) => {
          const position = await list.evaluate((element, id) => {
            const container = element.closest(".tw-overflow-y-auto")!;
            const viewport = container.getBoundingClientRect();
            const cards = Array.from(
              element.querySelectorAll<HTMLElement>(
                "[data-leaderboard-drop-id]"
              )
            );
            // Follow the lowest artwork on screen, which stays rendered while
            // the list scrolls forward.
            const card = id
              ? cards.find(
                  (candidate) => candidate.dataset["leaderboardDropId"] === id
                )
              : cards
                  .filter((candidate) => {
                    const bounds = candidate.getBoundingClientRect();
                    return (
                      bounds.bottom > viewport.top &&
                      bounds.top < viewport.bottom
                    );
                  })
                  .sort(
                    (first, second) =>
                      second.getBoundingClientRect().top -
                      first.getBoundingClientRect().top
                  )[0];
            const row = card?.closest("[data-index]");
            return card && row
              ? {
                  id: card.dataset["leaderboardDropId"]!,
                  offset: card.getBoundingClientRect().top - viewport.top,
                  rowHeight: row.getBoundingClientRect().height,
                  scrollTop: container.scrollTop,
                }
              : null;
          }, dropId);
          if (!position)
            throw new Error("Artwork to measure scrolling missing");
          return position;
        };
        await move(-1);
        await expect
          .poll(
            async () =>
              (await readAnchor())?.logicalIndex ?? Number.POSITIVE_INFINITY
          )
          .toBeLessThan(currentIndex);
        await expect(
          page
            .getByRole("list", { name: "Leaderboard drops", exact: true })
            .locator('[aria-busy="true"]')
        ).toHaveCount(0);
        await waitForScrollRest(scroller);
        const reverseIndex = (await readAnchor())!.logicalIndex;
        const beforeForward = await readScrollPosition();
        await move(1);
        let afterForward = await readScrollPosition(beforeForward.id);
        await expect
          .poll(async () => {
            afterForward = await readScrollPosition(beforeForward.id);
            return afterForward.scrollTop - beforeForward.scrollTop;
          })
          .toBeGreaterThanOrEqual(beforeForward.rowHeight);
        const scrolled = afterForward.scrollTop - beforeForward.scrollTop;
        expect(
          Math.abs(beforeForward.offset - afterForward.offset - scrolled)
        ).toBeLessThanOrEqual(1);
        await expect
          .poll(
            async () =>
              (await readAnchor())?.logicalIndex ?? Number.NEGATIVE_INFINITY
          )
          .toBeGreaterThan(reverseIndex);
        await expect(
          page
            .getByRole("list", { name: "Leaderboard drops", exact: true })
            .locator('[aria-busy="true"]')
        ).toHaveCount(0);
        await page.screenshot({
          path: testInfo.outputPath(
            `live-scroll-${app ? "app" : "web"}-${view.split(" ")[0]}.png`
          ),
        });
        expect(sandbox.requests).toHaveLength(0);
      });
    }
  }

  test("creates a chat-only hub with no implicit competition", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto("/waves/create");
    await expect(page.getByText(/Configure the first decision/)).toHaveCount(0);
    await expect(page.getByRole("radio", { name: "Chat only" })).toHaveCount(0);
    await page.getByLabel(/Wave Name/).fill("Native shared hub");
    await page
      .getByRole("textbox", { name: "First post", exact: true })
      .fill("A shared chat with independently configured competitions.");
    await page
      .getByRole("button", { name: "Review wave", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm and create", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`), {
      timeout: 30000,
    });
    await expect(
      page.getByText("Your wave is ready", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Copy wave link", exact: true })
    ).toBeVisible();
    expect(sandbox.requests).toHaveLength(1);
    expect(sandbox.requests[0]?.path).toBe("/api/v3/waves");
    expect(sandbox.requests[0]?.body).toMatchObject({
      name: "Native shared hub",
      chat: { enabled: true },
    });
    expect(sandbox.requests[0]?.body).not.toHaveProperty("participation");
    expect(sandbox.requests[0]?.body).not.toHaveProperty("voting");
  });

  for (const mode of [
    "native-multi",
    "native-single",
    "legacy-single",
    "native-app",
  ] as const) {
    test(`keeps rendered Chat after delayed default resolution (${mode})`, async ({
      page,
    }, testInfo) => {
      // The native mobile shell has no desktop variant; web entry is covered above.
      test.skip(
        mode === "native-app" &&
          testInfo.project.name !== "web-mobile-chromium",
        "Native app simulation uses the mobile viewport."
      );
      const sandbox = await installCompetitionApi(page, false, false);
      if (mode.endsWith("single")) sandbox.onlyCompetition("alpha");
      if (mode === "legacy-single") await sandbox.legacyPrimary("alpha");
      if (mode === "native-app")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const { releaseDefault, waitForDefaultResponse } =
        await deferDefaultCompetition(page);
      const selectionResponse = waitForDefaultResponse();
      try {
        await page.goto(`/waves/${WAVE}`);
        const chatContent = page
          .getByText("6529-composer-preview", { exact: false })
          .first();
        const chatTab = page.getByRole(
          mode === "native-app" ? "button" : "tab",
          {
            name: "Chat",
            exact: true,
          }
        );
        await expect(chatContent).toBeVisible({ timeout: 30000 });
        await expect(chatTab).toHaveAttribute(
          mode === "native-app" ? "aria-current" : "aria-selected",
          "true"
        );
        releaseDefault();
        await (await selectionResponse).finished();
        if (mode.endsWith("single"))
          await expectWaveSectionOffered(page, /^Decisions/, {
            available: false,
          });
        const leaderboard = page.getByRole(
          mode === "native-app" ? "button" : "tab",
          { name: "Leaderboard", exact: true }
        );
        await expect(leaderboard).toBeVisible({ timeout: 30000 });
        await expect(chatContent).toBeVisible();
        await expect(chatTab).toHaveAttribute(
          mode === "native-app" ? "aria-current" : "aria-selected",
          "true"
        );
        await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
        await expect(
          page.getByText("Immutable alpha entry content", { exact: true })
        ).toHaveCount(0);
        await leaderboard.click();
        await expect(page).toHaveURL(/decisions\/alpha\?tab=leaderboard$/);
        if (mode === "legacy-single")
          await expectLegacySectionContent(page, "leaderboard");
        else
          await expect(
            page.getByText("Immutable alpha entry content", { exact: true })
          ).toBeVisible();
        await page.goBack();
        await expect(chatContent).toBeVisible({ timeout: 30000 });
        await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
        await page.goForward();
        await expect(page).toHaveURL(/decisions\/alpha\?tab=leaderboard$/);
      } finally {
        releaseDefault();
      }
    });
  }

  for (const mode of ["native", "legacy", "app"] as const) {
    test(`remembers independent wave tabs on an ordinary round trip (${mode})`, async ({
      page,
    }, testInfo) => {
      // The app simulation is mobile-only; desktop web is covered by native and legacy cases.
      test.skip(
        mode === "app" && testInfo.project.name !== "web-mobile-chromium",
        "The shared app layout uses the mobile viewport."
      );
      if (mode === "app")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const BAR = "00000000-0000-4000-8000-000000000536";
      const mainStage = await installCompetitionApi(page, false, false, WAVE);
      mainStage.onlyCompetition("alpha");
      if (mode !== "native") await mainStage.legacyPrimary("alpha");
      await page.route(`**/v3/waves/${BAR}**`, (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/default-competition"))
          return route.fulfill({
            json: {
              competition_id: null,
              evaluated_at: Date.now(),
              next_refresh_at: null,
            },
          });
        if (path.endsWith("/competitions"))
          return route.fulfill({ json: pageResult([]) });
        return route.fulfill({
          json: {
            id: BAR,
            name: "The Memes - Maybes Bar",
            legacy_primary_competition_id: null,
            permissions: {
              view: true,
              administer: false,
              create_competition: false,
            },
          },
        });
      });
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${BAR}/drops`
      );
      const data = await response.json();
      const overview = data.wave;
      const main = {
        ...overview,
        id: WAVE,
        name: "The Memes - Main Stage",
      };
      const bar = { ...overview, id: BAR, name: "The Memes - Maybes Bar" };
      const waveResponse = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
      );
      expect(waveResponse.ok()).toBe(true);
      const wave = await waveResponse.json();
      await page.route(`**/api/waves/${BAR}`, (route) =>
        route.fulfill({
          json: {
            ...wave,
            id: BAR,
            name: bar.name,
            description_drop: {
              ...wave.description_drop,
              wave: { ...wave.description_drop.wave, id: BAR, name: bar.name },
            },
          },
        })
      );
      await page.route(/\/api\/v2\/waves(?:\/all)?(?:\?|$)/, (route) =>
        route.fulfill({
          json: {
            data: [main, bar],
            page: 1,
            next: false,
            next_cursor: null,
            snapshot_expires_at: Date.now() + 900000,
          },
        })
      );
      await page.route("**/api/v2/official-waves", (route) =>
        route.fulfill({ json: [main, bar] })
      );
      const openWaveFromList = async (name: string) => {
        const list = page.getByRole("region", {
          name: /All recent waves list|Regular waves list/,
        });
        await expect(list).toBeVisible({ timeout: 30000 });
        await list.getByRole("link").filter({ hasText: name }).first().click();
      };
      const returnToList = async () => {
        if (mode === "app")
          await page.getByRole("button", { name: "Back", exact: true }).click();
        else if (testInfo.project.name === "web-mobile-chromium")
          await page
            .getByRole("button", { name: "Go back", exact: true })
            .click();
        else
          await page
            .getByRole("link", { name: "Waves", exact: true })
            .filter({ visible: true })
            .first()
            .click();
        await expect(page).toHaveURL(
          (url) => url.pathname === "/waves" && !url.searchParams.has("wave")
        );
      };
      const chat = page.getByRole("region", {
        name: "Wave chat file upload area",
        exact: true,
      });
      const leaderboard = page.getByRole(mode === "app" ? "button" : "tab", {
        name: "Leaderboard",
        exact: true,
      });
      await page.goto("/waves");
      const desktopSidebar =
        testInfo.project.name === "web-desktop-chromium"
          ? await retainDesktopWaveSidebar(page)
          : null;
      const prepareWaveSwitch = async () => {
        if (!desktopSidebar) await returnToList();
      };
      await openWaveFromList("The Memes - Main Stage");
      await expect(chat).toBeVisible({ timeout: 30000 });
      await leaderboard.click();
      if (mode === "native")
        await expect(
          page.getByText("Immutable alpha entry content", { exact: true })
        ).toBeVisible();
      else await expectLegacySectionContent(page, "leaderboard");
      await desktopSidebar?.expectRetained();
      await prepareWaveSwitch();
      await openWaveFromList("The Memes - Maybes Bar");
      await expect(chat).toBeVisible({ timeout: 30000 });
      await page
        .getByRole(mode === "app" ? "button" : "tab", {
          name: "Chat",
          exact: true,
        })
        .click();
      await desktopSidebar?.expectRetained();
      await prepareWaveSwitch();
      const expectNoDetour = await monitorRememberedLeaderboard(
        page,
        `/waves/${WAVE}`,
        wave.name
      );
      await openWaveFromList("The Memes - Main Stage");
      await expect(page).toHaveURL(
        new RegExp(`/waves/${WAVE}/decisions/alpha\\?tab=leaderboard$`)
      );
      if (mode === "native")
        await expect(
          page.getByText("Immutable alpha entry content", { exact: true })
        ).toBeVisible();
      else await expectLegacySectionContent(page, "leaderboard");
      await expect(chat).toHaveCount(0);
      await expectNoDetour();
      await desktopSidebar?.expectRetained();
      if (mode === "app") {
        try {
          await expect(
            leaderboard.getByText("Leaderboard", { exact: true })
          ).toBeInViewport({ ratio: 1 });
        } finally {
          await testInfo.attach("remembered-app-tab-geometry", {
            body: JSON.stringify(
              await leaderboard.evaluate((button) => {
                const row = button.closest(
                  "[data-wave-phone-tabs], [data-wave-tabs-scroll=app]"
                );
                const label = button.querySelector("span");
                return {
                  row: row?.getBoundingClientRect().toJSON(),
                  button: button.getBoundingClientRect().toJSON(),
                  label: label?.getBoundingClientRect().toJSON(),
                  scrollLeft: row?.scrollLeft,
                  scrollWidth: row?.scrollWidth,
                  clientWidth: row?.clientWidth,
                };
              })
            ),
            contentType: "application/json",
          });
        }
      }
      await expectWaveSectionOffered(page, /^Decisions/, {
        app: mode === "app",
        available: false,
      });
      await page.screenshot({
        path: testInfo.outputPath(`remembered-${mode}-leaderboard.png`),
        fullPage: true,
      });
      await desktopSidebar?.dispose();
      await page.reload();
      if (mode === "native")
        await expect(
          page.getByText("Immutable alpha entry content", { exact: true })
        ).toBeVisible();
      else await expectLegacySectionContent(page, "leaderboard");
      await returnToList();
      await openWaveFromList("The Memes - Maybes Bar");
      await expect(chat).toBeVisible({ timeout: 30000 });
      await expect(page).toHaveURL(new RegExp(`/waves/${BAR}$`));
      await page.screenshot({
        path: testInfo.outputPath(`remembered-${mode}-chat.png`),
        fullPage: true,
      });

      // A competition page retained by the fast Leaderboard -> Chat transition
      // must still follow the next wave selected from the real wave list.
      await prepareWaveSwitch();
      await openWaveFromList("The Memes - Main Stage");
      await expect(leaderboard).toHaveAttribute(
        mode === "app" ? "aria-current" : "aria-selected",
        "true"
      );
      await page
        .getByRole(mode === "app" ? "button" : "tab", {
          name: "Chat",
          exact: true,
        })
        .click();
      await expect(chat).toBeVisible();
      const editor = page.getByRole("textbox", {
        name: "Write a message",
        exact: true,
      });
      await editor.fill("Main Stage draft stays in Main Stage");
      await prepareWaveSwitch();
      await openWaveFromList("The Memes - Maybes Bar");
      await expect(page).toHaveURL(new RegExp(`/waves/${BAR}$`));
      await expect(
        page.getByRole("button", { name: `About ${bar.name}`, exact: true })
      ).toBeVisible();
      await expect(chat).toBeVisible();
      await expect(editor).not.toContainText(
        "Main Stage draft stays in Main Stage"
      );
      if (testInfo.project.name === "web-desktop-chromium") {
        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}\\?tab=chat`));
        await expect(editor).toContainText(
          "Main Stage draft stays in Main Stage"
        );
        await page.goForward();
        await expect(
          page.getByRole("button", { name: `About ${bar.name}`, exact: true })
        ).toBeVisible();
        await expect(editor).not.toContainText(
          "Main Stage draft stays in Main Stage"
        );
      }
    });
  }

  test("keeps one desktop wave sidebar while an unvisited wave page streams", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "The page-loading sidebar is only rendered in the desktop layout."
    );
    const targetWaveId = "00000000-0000-4000-8000-000000000536";
    const sandbox = await installCompetitionApi(page, false, false);
    sandbox.onlyCompetition("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${targetWaveId}/drops`
    );
    expect(response.ok()).toBe(true);
    const { wave: overview } = await response.json();
    const waves = [
      { ...overview, id: WAVE, name: "Warmed Competition Wave" },
      { ...overview, id: targetWaveId, name: "Previously Unvisited Wave" },
    ];
    await page.route(/\/api\/v2\/waves(?:\/all)?(?:\?|$)/, (route) =>
      route.fulfill({
        json: {
          data: waves,
          page: 1,
          next: false,
          next_cursor: null,
          snapshot_expires_at: Date.now() + 900000,
        },
      })
    );
    await page.route("**/api/v2/official-waves", (route) =>
      route.fulfill({ json: waves })
    );
    await page.goto(`${ROOT}/alpha?tab=leaderboard`);
    const entry = page.getByText("Immutable alpha entry content", {
      exact: true,
    });
    await expect(entry).toBeVisible();
    const sidebar = await retainDesktopWaveSidebar(page);
    const pane = page
      .getByRole("region", {
        name: /All recent waves list|Regular waves list/,
      })
      .filter({ visible: true })
      .locator(
        "xpath=ancestor::div[contains(concat(' ', normalize-space(@class), ' '), ' tw-h-full ') and contains(concat(' ', normalize-space(@class), ' '), ' tw-border-r ')][1]"
      );
    const monitor = await pane.evaluateHandle((retainedPane) => {
      const loadingFrames: {
        sidebarRight: number;
        shellLeft: number;
        placeholderAsideWidths: number[];
      }[] = [];
      let frameId = 0;
      const sample = () => {
        const paneRect = retainedPane.getBoundingClientRect();
        if (retainedPane.isConnected && paneRect.width > 0) {
          for (const shell of document.querySelectorAll(
            '[data-testid="stream-route-loading-shell"]'
          )) {
            const shellRect = shell.getBoundingClientRect();
            if (
              shellRect.width > 0 &&
              shellRect.height > 0 &&
              shellRect.left >= paneRect.right - 1
            ) {
              loadingFrames.push({
                sidebarRight: paneRect.right,
                shellLeft: shellRect.left,
                placeholderAsideWidths: Array.from(
                  shell.querySelectorAll("aside"),
                  (aside) => aside.getBoundingClientRect().width
                ).filter((width) => width > 0),
              });
            }
          }
        }
        frameId = requestAnimationFrame(sample);
      };
      frameId = requestAnimationFrame(sample);
      return {
        stop: () => {
          cancelAnimationFrame(frameId);
          return loadingFrames;
        },
      };
    });
    let releasePage!: () => void;
    const pendingPage = new Promise<void>((resolve) => {
      releasePage = resolve;
    });
    let pageHeld = false;
    await page.route(
      (url) =>
        url.pathname === `/waves/${targetWaveId}` &&
        url.searchParams.has("_rsc"),
      async (route) => {
        pageHeld = true;
        await pendingPage;
        await route.continue();
      }
    );
    try {
      await page
        .getByRole("region", {
          name: /All recent waves list|Regular waves list/,
        })
        .getByRole("link")
        .filter({ hasText: "Previously Unvisited Wave" })
        .first()
        .click();
      await expect.poll(() => pageHeld).toBe(true);
      await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
      await expect(entry).toBeVisible();
      await sidebar.expectRetained();
      releasePage();
      await expect(page).toHaveURL(`/waves/${targetWaveId}`);
      await expect(
        page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        })
      ).toBeVisible();
      await sidebar.expectRetained();
      const loadingFrames = await monitor.evaluate(async (state) => {
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
        );
        return state.stop();
      });
      await testInfo.attach("streamed-page-loading-frames", {
        body: JSON.stringify(loadingFrames),
        contentType: "application/json",
      });
      expect(
        loadingFrames.filter((frame) => frame.placeholderAsideWidths.length),
        "A page loader beside the mounted wave sidebar must not paint another sidebar"
      ).toEqual([]);
      expect(sandbox.requests).toEqual([]);
    } finally {
      releasePage();
      await monitor.evaluate((state) => state.stop());
      await monitor.dispose();
      await sidebar.dispose();
    }
  });

  test("keeps the current Chat mounted while wave information is open and default data loads", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    if (testInfo.project.name === "web-mobile-chromium")
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    const { releaseDefault, waitForDefaultResponse } =
      await deferDefaultCompetition(page);
    const response = waitForDefaultResponse();
    try {
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await expect(
        page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        })
      ).toBeVisible({ timeout: 30000 });
      const originalUrl = page.url();
      const information = await openWaveInformation(page);
      await expect(
        information.getByRole("region", { name: "Pinned drop", exact: true })
      ).toBeVisible();
      releaseDefault();
      await (await response).finished();
      await expect(
        information.getByRole("tab", { name: "About", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(originalUrl);
      // The modal hides background content from accessibility while it stays mounted.
      await expect(
        page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
          includeHidden: true,
        })
      ).toHaveCount(1);
    } finally {
      releaseDefault();
    }
  });

  test("honors a Leaderboard click before default selection completes", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await sandbox.legacyPrimary("alpha");
    const app = testInfo.project.name === "web-mobile-chromium";
    if (app)
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    const { releaseDefault } = await deferDefaultCompetition(page);
    try {
      await page.goto(`/waves/${WAVE}`);
      await expect(
        page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        })
      ).toBeVisible({ timeout: 30000 });
      const leaderboard = page.getByRole(app ? "button" : "tab", {
        name: "Leaderboard",
        exact: true,
      });
      await leaderboard.click();
      await expect(page).toHaveURL(
        new RegExp(`/waves/${WAVE}\\?tab=leaderboard$`)
      );
      releaseDefault();
      await expect(page).toHaveURL(
        /decisions\/alpha\?tab=leaderboard&default=1$/,
        { timeout: 30000 }
      );
      await expectLegacySectionContent(page, "leaderboard");
    } finally {
      releaseDefault();
    }
  });

  for (const scenario of [
    { surface: "web", supersededBy: null, from: "Chat", keyboard: true },
    { surface: "web", supersededBy: null, from: "Chat" },
    { surface: "capacitor-ios-sim", supersededBy: null, from: "Chat" },
    { surface: "capacitor-android-sim", supersededBy: null, from: "Chat" },
    { surface: "capacitor-ios-sim", supersededBy: "FAQ", from: "Chat" },
    { surface: "web", supersededBy: "Review art", from: "Chat" },
    { surface: "web", supersededBy: null, from: "Polls" },
    { surface: "capacitor-ios-sim", supersededBy: null, from: "Polls" },
    { surface: "capacitor-ios-sim", supersededBy: null, from: "FAQ" },
  ] as const) {
    const { surface, supersededBy, from } = scenario;
    const keyboard = "keyboard" in scenario;
    const chatLabel = keyboard ? " using keyboard" : "";
    const sourceLabel = from === "Chat" ? chatLabel : ` from ${from}`;
    const name = supersededBy
      ? `selects ${supersededBy} during the first Main Stage Leaderboard navigation`
      : `selects Main Stage Leaderboard on the first input${sourceLabel} (${surface})`;
    test(name, async ({ page, baseURL }, testInfo) => {
      const phone = testInfo.project.name === "web-mobile-chromium";
      const wideFaq = supersededBy === "FAQ";
      const widePolls = from === "Polls" && surface === "capacitor-ios-sim";
      const app = surface !== "web" && (!wideFaq || phone);
      // FAQ and Polls exercise wide Capacitor tabs in the touch project.
      test.skip(
        app && !phone,
        "Native input is covered in the mobile project."
      ); // NOSONAR -- the desktop project duplicates this case without touch.
      test.setTimeout(120_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (app) await installSurfaceSimulation(page.context(), surface, baseURL);
      if (phone || app) {
        const phoneWidth = surface === "capacitor-ios-sim" ? 360 : 390;
        await page.setViewportSize({
          width: phone && !wideFaq && !widePolls ? phoneWidth : 900,
          height: 844,
        });
      }
      const sandbox = await installCompetitionApi(
        page,
        false,
        false,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      const wave = await sandbox.legacyPrimary("alpha");
      if (from === "Chat" && !supersededBy) {
        // The last decision precedes the end of the voting window.
        const now = Date.now();
        wave.wave.decisions_strategy = {
          first_decision_time: now - 3_600_000,
          subsequent_decisions: [86_400_000],
          is_rolling: true,
        };
        wave.voting.period = { min: now - 86_400_000, max: now + 3_600_000 };
        sandbox.setCompetition("alpha", {
          computed_phase: "PARTICIPATION_OPEN",
        });
      }
      await page.route("**/api/settings", (route) =>
        route.fulfill({
          json: { memes_wave_id: MEMES_WAVE, curation_wave_id: WAVE },
        })
      );
      if (from === "Polls") {
        await page.route(`**/api/v2/waves/${MEMES_WAVE}/polls?**`, (route) =>
          route.fulfill({ json: { data: [], count: 1, page: 1, next: false } })
        );
      }

      const curationId = "main-stage-review-art";
      const curationNavigation = Promise.withResolvers<void>();
      if (supersededBy === "Review art") {
        // The sandbox serves its base wave for SSR and the Main Stage fixture
        // for browser reads. Both must expose the same curation after routing.
        await page.route(/\/api\/waves\/[^/]+\/curations$/, (route) =>
          route.fulfill({
            json: [
              {
                id: curationId,
                name: supersededBy,
                wave_id: new URL(route.request().url()).pathname.split("/")[3],
                group_id: composerSandboxConstants.previewGroupId,
                created_at: 1,
                updated_at: 1,
                priority_order: 1,
              },
            ],
          })
        );
        await page.route(
          (url) =>
            url.pathname === `/waves/${MEMES_WAVE}` &&
            url.searchParams.get("curation") === curationId &&
            url.searchParams.has("_rsc"),
          async (route) => {
            await curationNavigation.promise;
            await route.continue();
          }
        );
      }

      const sourcePath = `/waves/${MEMES_WAVE}?tab=${from.toLowerCase()}`;
      const decisionPath = `/waves/${MEMES_WAVE}/decisions/alpha`;
      const navigation = Promise.withResolvers<void>();
      const isLeaderboardNavigation = (request: Request) => {
        const url = new URL(request.url());
        return (
          url.pathname === decisionPath &&
          url.searchParams.get("tab") === "leaderboard" &&
          url.searchParams.has("_rsc")
        );
      };
      await page.route(`**${decisionPath}?**`, async (route) => {
        if (isLeaderboardNavigation(route.request())) await navigation.promise;
        await route.continue();
      });

      try {
        const defaultDecision = page.waitForResponse(
          (response) =>
            response
              .url()
              .endsWith(`/waves/${MEMES_WAVE}/default-competition`) &&
            response.ok()
        );
        await page.goto(sourcePath, { waitUntil: "domcontentloaded" });
        await defaultDecision;
        await dismissNextDevTools(page);
        await expect(selectedWaveSection(page, from, app)).toBeVisible();
        const tab = waveSectionButton(page, "Leaderboard", app);
        const leaderboardRequest = page.waitForRequest(isLeaderboardNavigation);
        if (keyboard) {
          const chat = waveSectionButton(page, "Chat", app);
          await chat.focus();
          if (phone) {
            const lastTab = phoneWaveTabs(page).getByRole("tab").last();
            await page.keyboard.press("End");
            await expect(lastTab).toBeFocused();
            await page.setViewportSize({ width: 320, height: 844 });
            await expect(lastTab).toBeInViewport({ ratio: 1 });
            await expect(lastTab).toBeFocused();
            await expect(chat).toHaveAttribute("aria-selected", "true");
            await page.keyboard.press("Home");
            await expect(chat).toBeFocused();
            const forward = page.getByRole("button", {
              name: "Scroll wave sections right",
              exact: true,
            });
            const back = page.getByRole("button", {
              name: "Scroll wave sections left",
              exact: true,
            });
            await forward.tap();
            await expect(lastTab).toBeInViewport();
            if (await forward.isVisible()) await forward.tap();
            await expect(lastTab).toBeInViewport({ ratio: 1 });
            await back.tap();
            if (await back.isVisible()) await back.tap();
            await expect(chat).toBeInViewport({ ratio: 1 });
            await page.setViewportSize({ width: 390, height: 844 });
            await chat.focus();
          }
          await page.keyboard.press("ArrowRight");
          await expect(tab).toBeFocused();
          await expect(chat).toHaveAttribute("aria-selected", "true");
          await page.keyboard.press("Enter");
        } else if (app || phone) await tab.tap();
        else await tab.click();
        await expect(
          selectedWaveSection(page, "Leaderboard", app)
        ).toBeVisible();
        await expect(selectedWaveSection(page, from, app)).toBeHidden();
        await expect(tab).toHaveAttribute("aria-busy", "true");
        await expect(
          page.getByText("Loading section…", { exact: true })
        ).toBeAttached();
        const waveContent = page.getByTestId("wave-content");
        const loading = waveContent.getByText("Loading decision…", {
          exact: true,
        });
        await expect(loading).toBeVisible();
        await expect(page).toHaveURL(sourcePath);
        await expect(
          waveContent.getByRole("region", {
            name: "Wave chat file upload area",
          })
        ).toBeHidden();

        if (supersededBy) {
          const settled = waitForWaveNavigationToSettle(
            page,
            await leaderboardRequest
          );
          const selected = selectedWaveSection(page, supersededBy, app);
          await selectWaveSection(page, supersededBy, app);
          await expect(loading).toBeHidden();
          curationNavigation.resolve();
          await expect(selected).toBeVisible();
          navigation.resolve();
          await settled;
          await expect(loading).toBeHidden();
          await expect(page).toHaveURL(
            wideFaq
              ? `/waves/${MEMES_WAVE}?tab=faq`
              : `${sourcePath}&curation=${curationId}`
          );
          if (wideFaq) {
            await expect(tab).not.toHaveAttribute("aria-busy", "true");
            await expect(
              page.getByRole("button", { name: "How Does Voting Work?" })
            ).toBeVisible();
          } else {
            await expect(
              page.getByText("Curation is empty", { exact: true })
            ).toBeVisible();
          }
          await expect(selected).toBeVisible();
        } else {
          await leaderboardRequest;
          navigation.resolve();
          await expect(page).toHaveURL(`${decisionPath}?tab=leaderboard`, {
            timeout: 45_000,
          });
          await expect(tab).not.toHaveAttribute("aria-busy", "true");
          await expect(
            selectedWaveSection(page, "Leaderboard", app)
          ).toBeVisible();
          if (keyboard) await expect(tab).toBeFocused();
          await selectWaveSection(page, "Winners", app);
          await expect(page).toHaveURL(`${decisionPath}?tab=decisions`);
          await selectWaveSection(page, "Votes", app);
          await expect(page).toHaveURL(`${decisionPath}?tab=votes`);
        }
        expect(sandbox.requests).toEqual([]);
      } finally {
        navigation.resolve();
        curationNavigation.resolve();
      }
    });
  }

  for (const mode of ["native", "legacy", "app"] as const) {
    test(`acknowledges tab navigation and avoids page requests for same-page tabs (${mode})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        mode === "app" && testInfo.project.name !== "web-mobile-chromium",
        "The app simulation uses the mobile viewport."
      );
      const sandbox = await installCompetitionApi(page);
      if (mode !== "native") await sandbox.legacyPrimary("alpha");
      if (mode === "app")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      await page.goto(`/waves/${WAVE}`);
      const role = mode === "app" ? "button" : "tab";
      const selectedAttribute =
        mode === "app" ? "aria-current" : "aria-selected";
      const chat = page.getByRole(role, { name: "Chat", exact: true });
      const leaderboard = page.getByRole(role, {
        name: "Leaderboard",
        exact: true,
      });
      await expect(chat).toHaveAttribute(selectedAttribute, "true");
      await expect(leaderboard).toBeVisible();

      let releaseNavigation!: () => void;
      const navigation = new Promise<void>((resolve) => {
        releaseNavigation = resolve;
      });
      await page.route(`**/waves/${WAVE}/decisions/alpha?**`, async (route) => {
        if (new URL(route.request().url()).searchParams.has("_rsc"))
          await navigation;
        await route.continue();
      });
      try {
        await page.emulateMedia({ reducedMotion: "reduce" });
        const before = await leaderboard.boundingBox();
        await leaderboard.click();
        await expect(leaderboard).toHaveAttribute("aria-busy", "true");
        await expect(chat).toHaveAttribute(selectedAttribute, "true");
        const pending = await leaderboard.boundingBox();
        expect(pending?.width).toBe(before?.width);
        expect(pending?.height).toBe(before?.height);
        await expect(
          page
            .getByRole(role, { name: "Leaderboard", exact: true })
            .locator(':scope > [aria-hidden="true"]')
        ).toHaveCount(0);
        await page.screenshot({ path: testInfo.outputPath("pending-tab.png") });
        releaseNavigation();
        await expect(page).toHaveURL(/alpha\?tab=leaderboard$/, {
          timeout: 30000,
        });
        await expect(leaderboard).toHaveAttribute(selectedAttribute, "true");
        await expect(leaderboard).not.toHaveAttribute("aria-busy", "true");
        if (mode === "native")
          await expect(
            page.getByText("Immutable alpha entry content", { exact: true })
          ).toBeVisible();
        else await expectLegacySectionContent(page, "leaderboard");

        const pageRequests: string[] = [];
        page.on("request", (request) => {
          const url = new URL(request.url());
          if (url.pathname === `${ROOT}/alpha` && url.searchParams.has("_rsc"))
            pageRequests.push(url.pathname);
        });
        const winners = page.getByRole(role, { name: "Winners", exact: true });
        const outcome = selectedWaveSection(page, "Settings", mode === "app");
        const outcomeContent = page
          .getByRole("heading", { name: "Participation", exact: true })
          .first();
        const winnersContent = page.getByText(
          mode === "native" ? "No Winners to Display" : "No Winners Yet",
          { exact: true }
        );
        await winners.click();
        await expect(winners).toHaveAttribute(selectedAttribute, "true");
        await expect(page).toHaveURL(/alpha\?tab=decisions$/);
        await expect(winners).not.toHaveAttribute("aria-busy", "true");
        await expect(winners).toBeFocused();
        await expect(winnersContent).toBeVisible();
        await selectWaveSection(page, "Settings", mode === "app");
        await expect(outcome).toBeVisible();
        await expect(page).toHaveURL(/alpha\?tab=rules$/);
        await expect(outcomeContent).toBeVisible();
        await expect(winnersContent).toHaveCount(0);
        await page.goBack();
        await expect(winners).toHaveAttribute(selectedAttribute, "true");
        await expect(page).toHaveURL(/alpha\?tab=decisions$/);
        await expect(winnersContent).toBeVisible();
        await page.goForward();
        await expect(outcome).toBeVisible();
        await expect(page).toHaveURL(/alpha\?tab=rules$/);
        await expect(outcomeContent).toBeVisible();
        // Two quick choices must settle on the last one, without a stuck cue.
        if (await phoneWaveMore(page).isVisible()) {
          await winners.click();
          await selectWaveSection(page, "Settings", mode === "app");
        } else {
          await winners.evaluate((button) => {
            (button as HTMLButtonElement).click();
            const next = Array.from(document.querySelectorAll("button")).find(
              (candidate) => candidate.textContent?.trim() === "Settings"
            );
            next?.click();
          });
        }
        await expect(outcome).toBeVisible();
        await expect(page).toHaveURL(/alpha\?tab=rules$/);
        await expect(winners).not.toHaveAttribute("aria-busy", "true");
        await expect(outcomeContent).toBeVisible();
        expect(pageRequests).toEqual([]);
      } finally {
        releaseNavigation();
      }
    });
  }

  for (const mode of ["native", "legacy", "app"] as const) {
    for (const entry of ["leaderboard", "chat"] as const) {
      test(`shows cached Chat immediately while route and feed responses are held (${mode}, ${entry} document)`, async ({
        page,
      }, testInfo) => {
        test.skip(
          mode === "app" && testInfo.project.name !== "web-mobile-chromium",
          "The app simulation uses the mobile viewport."
        );
        const sandbox = await installCompetitionApi(page);
        if (mode === "legacy") await sandbox.legacyPrimary("alpha");
        if (mode === "app")
          await installSurfaceSimulation(
            page.context(),
            "capacitor-ios-sim",
            testInfo.project.use.baseURL
          );
        const role = mode === "app" ? "button" : "tab";
        const chat = page.getByRole(role, { name: "Chat", exact: true });
        const leaderboard = page.getByRole(role, {
          name: "Leaderboard",
          exact: true,
        });
        const messages = page
          .getByRole("region", {
            name: "Wave chat file upload area",
            exact: true,
          })
          .getByText("6529-composer-preview", { exact: false })
          .first();
        const chatUrl = `/waves/${WAVE}?tab=chat&competition=alpha`;
        let releaseRoutes!: () => void;
        const routesHeld = new Promise<void>((resolve) => {
          releaseRoutes = resolve;
        });
        let releaseFeed!: () => void;
        let feedHeld = new Promise<void>((resolve) => {
          releaseFeed = resolve;
        });
        const initialReads: string[] = [];
        await page.route(`**/api/v2/waves/${WAVE}/drops?**`, async (route) => {
          const url = new URL(route.request().url());
          if (!url.searchParams.has("serial_no_limit"))
            initialReads.push(url.search);
          await feedHeld;
          await route.fallback();
        });
        try {
          if (entry === "leaderboard") {
            // Leaderboard already starts the browser feed. Tab churn must reuse it.
            await page.goto(`${ROOT}/alpha?tab=leaderboard`);
            await expect(leaderboard).toBeVisible({ timeout: 30000 });
            await expect.poll(() => initialReads.length).toBe(1);
            await chat.click();
            await expect(page).toHaveURL(chatUrl, { timeout: 500 });
            await leaderboard.click();
            await chat.click();
            expect(initialReads).toHaveLength(1);
          } else {
            releaseFeed();
            await page.goto(chatUrl);
          }
          releaseFeed();
          await expect(messages).toBeVisible({ timeout: 30000 });
          const editor = page.getByRole("textbox", {
            name: "Write a message",
            exact: true,
          });
          await editor.fill("Draft survives a same-wave tab visit");
          // Cached data alone is insufficient: rebuilding the composer/feed can
          // exceed the response budget. Retain the actual visited DOM as well.
          const cachedEditor = await editor.elementHandle();
          await leaderboard.click();
          await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
          await expect(messages).toHaveCount(0);
          // Hold both Next route responses (including intent prefetch) and newest
          // feed syncs. Real cached messages must render without releasing either.
          await page.route(`**/waves/${WAVE}**`, async (route) => {
            if (new URL(route.request().url()).searchParams.has("_rsc"))
              await routesHeld;
            await route.fallback();
          });
          feedHeld = new Promise<void>((resolve) => {
            releaseFeed = resolve;
          });
          const beforeReads = initialReads.length;
          const response = await observeCachedChatResponse(page);
          let elapsed: number | null = null;
          const driverStarted = performance.now();
          try {
            await chat.click();
            await expect(messages).toBeVisible({ timeout: 500 });
            await expect.poll(() => response.read()).not.toBeNull();
            elapsed = await response.read();
            expect(elapsed).toBeLessThan(500);
          } finally {
            await testInfo.attach("cached-chat-response", {
              body: JSON.stringify({
                elapsedMs: elapsed ?? (await response.read()),
                ...(await response.details()),
                driverElapsedMs: performance.now() - driverStarted,
                routeResponsesHeld: true,
                feedResponsesHeld: true,
              }),
              contentType: "application/json",
            });
            await response.dispose();
          }
          await expect(editor).toContainText(
            "Draft survives a same-wave tab visit"
          );
          expect(
            await editor.evaluate(
              (node, cached) => node === cached,
              cachedEditor
            )
          ).toBe(true);
          await cachedEditor?.dispose();
          await editor.fill("Composer stays usable during background sync");
          await page.goBack();
          await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
          await expect(messages).toHaveCount(0);
          await page.goForward();
          await expect(messages).toBeVisible({ timeout: 500 });
          await expect(editor).toContainText(
            "Composer stays usable during background sync"
          );
          for (let visit = 0; visit < 2; visit++) {
            await leaderboard.click();
            await chat.click();
            await expect(messages).toBeVisible({ timeout: 500 });
          }
          // Cached activation now refreshes the newest page without a serial
          // cursor. While it is held, tab churn must reuse that single request.
          expect(initialReads).toHaveLength(beforeReads + 1);
          await expectNoHorizontalOverflow(page);
          await page.screenshot({
            path: testInfo.outputPath(`immediate-chat-${mode}-${entry}.png`),
          });
          releaseRoutes();
          releaseFeed();
          await expect(messages).toBeVisible();
          await expect(editor).toContainText(
            "Composer stays usable during background sync"
          );
        } finally {
          releaseRoutes();
          releaseFeed();
        }
      });
    }
  }

  test("opens Chat on wave entry and preserves explicit tabs, reload, back and forward", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    await page.goto(`/waves/${WAVE}`);
    await expect(page.getByRole("tabpanel")).toContainText(
      "6529-composer-preview",
      { timeout: 30000 }
    );
    await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
    await waveTabStrip(page)
      .getByRole("tab", { name: "Leaderboard", exact: true })
      .click();
    await expect(page).toHaveURL(/decisions\/alpha\?tab=leaderboard$/);
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible();
    await expectFamiliarWaveTabs(page);
    await expect(
      page.getByRole("main").locator("[data-competition-detail]")
    ).toHaveCount(0);
    await expect(waveTabStrip(page).filter({ visible: true })).toHaveCount(1);
    await page.screenshot({
      path: testInfo.outputPath("flat-default-competition.png"),
      fullPage: true,
    });
    await waveTabStrip(page)
      .getByRole("tab", { name: "Winners", exact: true })
      .click();
    await expect(page).toHaveURL(/alpha\?tab=decisions$/);
    await expectFamiliarWaveTabs(page);
    await selectWaveSection(page, "Settings");
    await expect(page).toHaveURL(/alpha\?tab=rules$/);
    await waveTabStrip(page)
      .getByRole("tab", { name: "Votes", exact: true })
      .click();
    await expect(page).toHaveURL(/alpha\?tab=votes$/);
    sandbox.setDefault("beta");
    await page.reload();
    await expect(
      page.getByRole("heading", {
        name: /Local Composer Sandbox Wave/,
        level: 1,
      })
    ).toBeVisible();
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Votes",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await expectFamiliarWaveTabs(page);
    await page.goBack();
    await expect(page).toHaveURL(/alpha\?tab=rules$/);
    await expect(selectedWaveSection(page, "Settings")).toBeVisible();
    await expectFamiliarWaveTabs(page);
    await page.goForward();
    await expect(page).toHaveURL(/alpha\?tab=votes$/);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Votes",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await expectFamiliarWaveTabs(page);
    await waveTabStrip(page)
      .getByRole("tab", { name: "Winners", exact: true })
      .click();
    await expect(page).toHaveURL(/alpha\?tab=decisions$/);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Winners",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await selectWaveSection(page, /^Decisions(?:\s+\d+\+?)?$/);
    await expect(page).toHaveURL(ROOT, { timeout: 30000 });
    // The collection has no selected decision whose Settings could be shown.
    await expectFamiliarWaveTabs(page, false);
    await page.getByRole("link", { name: /Parallel Alpha/ }).click();
    await expect(page).toHaveURL(`${ROOT}/alpha`);
    await expect(
      page.getByRole("heading", {
        name: /Local Composer Sandbox Wave/,
        level: 1,
      })
    ).toBeVisible();
    await expectFamiliarWaveTabs(page);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("default-competition-navigation.png"),
      fullPage: true,
    });
  });

  test("shows curation group criteria and opens its member list from Wave Configuration", async ({
    page,
  }, testInfo) => {
    const groupId = composerSandboxConstants.previewGroupId;
    const criteria = "TDH at least 100 and Level at least 1";
    await installCompetitionApi(page);
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "art-curation",
            name: "Art",
            wave_id: WAVE,
            group_id: groupId,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const waveUrl = page.url();
    const information = await openWaveInformation(page);
    const configuration = information.getByRole("tab", {
      name: "Configuration",
      exact: true,
    });
    await configuration.click();
    const curations = information
      .getByRole("heading", { name: "Curations", exact: true })
      .locator("xpath=ancestor::section[1]");
    const memberLink = curations.getByRole("link", {
      name: "25 users",
      exact: true,
    });
    await expect(memberLink.getByText(criteria, { exact: true })).toBeVisible();
    await expect(memberLink).toHaveAccessibleDescription(criteria);
    await expect(memberLink).toHaveAttribute("title", "25 users");
    await expect(curations.getByText("Art", { exact: true })).toBeVisible();
    await expect(
      curations.getByText("Active collectors", { exact: true })
    ).toHaveCount(0);
    await expect(
      curations.getByRole("button", { name: "Configure Art", exact: true })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await curations.screenshot({
      path: testInfo.outputPath("curation-group-criteria.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });

    await memberLink.focus();
    await expect(memberLink).toBeFocused();
    await memberLink.press("Enter");
    await expect(page).toHaveURL(`/network?page=1&group=${groupId}`, {
      timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
    });
    await expect(
      page.getByRole("button", { name: "Clear selected group", exact: true })
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(waveUrl);
    if (testInfo.project.name === "web-mobile-chromium") {
      await expect(configuration).toHaveAttribute("aria-selected", "true");
      await expect(memberLink).toBeVisible();
    }
  });

  test("keeps Cancel in desktop Wave setting popovers", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop popover coverage."
    );
    await installCompetitionApi(page);
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await openWaveInformation(page);
    await page.getByRole("tab", { name: "Configuration", exact: true }).click();
    const trigger = page.getByRole("button", {
      name: "Edit links",
      exact: true,
    });
    await trigger.click();
    const editor = page.getByRole("dialog", {
      name: "Edit links",
      exact: true,
    });
    const checkbox = editor.getByRole("checkbox", {
      name: "Disable links",
      exact: true,
    });
    const checked = await checkbox.isChecked();
    await checkbox.setChecked(!checked);
    await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.click();
    await expect(checkbox).toBeChecked({ checked });
  });

  test("switches curation actions to a phone sheet below md and preserves both dialogs", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.clearCompetitions();
    await page.route("**/api/profiles/*/wave", (route) =>
      route.fulfill({
        json: { profile_wave_id: WAVE, profile_curation_id: "phone-actions" },
      })
    );
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "phone-actions",
            name: "Art",
            wave_id: WAVE,
            group_id: composerSandboxConstants.previewGroupId,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    for (const width of [767, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/playwright/curations");
      await dismissNextDevTools(page);
      await page
        .getByRole("button", {
          name: "Open source Wave Local Composer Sandbox Wave",
          exact: true,
        })
        .click();
      await expect(
        page.getByRole("tab", {
          name: /^(Profile curation )?Art( Profile curation)?$/,
        })
      ).toHaveAttribute("aria-selected", "true");
      const trigger = page.getByRole("button", {
        name: "Curation options",
        exact: true,
      });
      const phone = width < 768;
      const actions = page.getByRole(phone ? "dialog" : "menu", {
        name: "Curation options",
        exact: true,
      });
      await expect(trigger).toHaveAttribute(
        "aria-haspopup",
        phone ? "dialog" : "menu"
      );
      await trigger.click();
      if (phone) {
        await expect(
          actions.getByRole("heading", {
            name: "Curation options",
            exact: true,
          })
        ).toBeVisible();
      } else {
        await expect(actions).toBeVisible();
      }
      const actionRole = phone ? "button" : "menuitem";
      await expect(
        actions.getByRole(actionRole, { name: "Edit Curation", exact: true })
      ).toBeVisible();
      await expect(
        actions.getByRole(actionRole, { name: "Delete Curation", exact: true })
      ).toBeVisible();
      if (phone) {
        const panel = page
          .getByRole("dialog", { name: "Curation options", exact: true })
          .locator(".mobile-wrapper-dialog");
        await expect
          .poll(async () => {
            const bounds = await panel.boundingBox();
            return bounds && Math.round(bounds.y + bounds.height);
          })
          .toBe(844);
        const bounds = await panel.boundingBox();
        expect(bounds).not.toBeNull();
        expect(bounds!.width).toBeCloseTo(width, 0);
      }
      await page.screenshot({
        path: testInfo.outputPath(`curation-actions-${width}.png`),
        animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(actions).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await actions
        .getByRole(actionRole, { name: "Edit Curation", exact: true })
        .click();
      const edit = page.getByRole("dialog", {
        name: "Edit curation",
        exact: true,
      });
      await expect(
        edit.getByRole("textbox", { name: "Name", exact: true })
      ).toHaveValue("Art");
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await edit
        .getByRole("button", { name: phone ? "Close" : "Cancel", exact: true })
        .click();
      await expect(edit).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await actions
        .getByRole(actionRole, { name: "Delete Curation", exact: true })
        .click();
      const confirmation = page.getByRole("dialog", {
        name: "Delete Curation?",
        exact: true,
      });
      await expect(
        confirmation.getByRole("button", {
          name: "Delete Curation",
          exact: true,
        })
      ).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(1);
      await confirmation
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(confirmation).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expectNoHorizontalOverflow(page);
    }
  });

  test("keeps profile curation permissions collapsible in the shared editor", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    await page.route("**/api/profiles/*/wave", (route) =>
      route.fulfill({
        json: { profile_wave_id: WAVE, profile_curation_id: null },
      })
    );
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({ json: [] })
    );
    await page.goto("/playwright/curations");
    await page
      .getByRole("button", { name: "Create curation", exact: true })
      .click();
    const curation = page.getByRole("dialog", {
      name: "Create curation",
      exact: true,
    });
    const name = curation.getByRole("textbox", { name: "Name", exact: true });
    const preset = curation.getByRole("button", { name: "Art", exact: true });
    await preset.click();
    await expect(name).toHaveValue("Art");
    await expect(name).toBeFocused();
    const presetRow = curation
      .getByRole("button", { name: "Art", exact: true })
      .locator("..");
    if (page.viewportSize()!.width < 768) {
      await name.press("Tab");
      await expect(presetRow.getByRole("button").first()).toBeFocused();
      await page.keyboard.press("Shift+Tab");
    } else {
      await name.press("Shift+Tab");
      await expect(presetRow.getByRole("button").last()).toBeFocused();
      await page.keyboard.press("Tab");
    }
    await expect(name).toBeFocused();
    const summary = curation.getByText("Advanced permissions", { exact: true });
    const details = curation
      .getByText("Advanced permissions", { exact: true })
      .locator("..");
    const chevron = curation
      .getByText("Advanced permissions", { exact: true })
      .locator("svg");
    await expect(summary).toHaveText("Advanced permissions");
    await expect(details).not.toHaveAttribute("open");
    await summary.click();
    await expect(details).toHaveAttribute("open", "");
    const editCriteria = details.getByRole("button", {
      name: "Edit criteria",
      exact: true,
    });
    await expect(editCriteria).toBeVisible();
    if (testInfo.project.name === "web-mobile-chromium") {
      await expect(summary).toHaveCSS("min-height", "44px");
      await expect(chevron).toBeVisible();
      await expect(name).toHaveCSS("font-size", "16px");
    } else {
      await expect(chevron).toBeHidden();
    }
    await page.screenshot({
      path: testInfo.outputPath("profile-curation-permissions.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await editCriteria.click();
    const editor = page.getByRole(
      testInfo.project.name === "web-mobile-chromium" ? "group" : "dialog",
      { name: "Edit criteria", exact: true }
    );
    await expect(
      editor.getByRole("button", { name: /^Identities/ })
    ).toBeVisible();
    await editor
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(name).toHaveValue("Art");
    await expect(details).toHaveAttribute("open", "");
    await expect(details.getByText("1 explicitly included user")).toBeVisible();
    await expect(
      curation.getByRole("button", { name: "Create", exact: true })
    ).toBeEnabled();
    await expectNoHorizontalOverflow(page);
  });

  test("retains curation criteria loading, unavailable and retry states", async ({
    page,
  }) => {
    await installCompetitionApi(page);
    const groupId = "curation-retry-group";
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/groups/${composerSandboxConstants.previewGroupId}`
    );
    expect(response.ok()).toBe(true);
    const group = await response.json();
    let fail = true;
    let release: () => void = () => undefined;
    const ready = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(`**/api/groups/${groupId}`, async (route) => {
      await ready;
      await route.fulfill(
        fail
          ? { status: 404, json: { error: "Sandbox criteria unavailable" } }
          : { json: { ...group, id: groupId } }
      );
    });
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          { id: "retry-art", name: "Art", wave_id: WAVE, group_id: groupId },
        ],
      })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await openWaveInformation(page);
    await page.getByRole("tab", { name: "Configuration", exact: true }).click();
    await page
      .getByRole("button", { name: "Configure Art", exact: true })
      .click();
    await page
      .getByRole(page.viewportSize()!.width < 768 ? "button" : "menuitem", {
        name: "Edit Curation",
        exact: true,
      })
      .click();
    const curation = page.getByRole("dialog", {
      name: "Edit curation",
      exact: true,
    });
    await expect(
      curation.getByText("Loading group criteria…", { exact: true })
    ).toBeVisible();
    release();
    await expect(
      curation.getByText("Current criteria unavailable", { exact: true })
    ).toBeVisible();
    fail = false;
    await curation
      .getByRole("button", { name: "Try again", exact: true })
      .click();
    await expect(curation.getByText(/TDH at least 100/)).toBeVisible();
    await expect(
      curation.getByRole("textbox", { name: "Name", exact: true })
    ).toHaveValue("Art");
    await expect(
      curation.getByRole("button", { name: "Save", exact: true })
    ).toBeEnabled();
    await expectNoHorizontalOverflow(page);
  });

  test("opens curator criteria inside one desktop dialog", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-desktop-chromium",
      "Desktop criteria editor coverage."
    );
    await installCompetitionApi(page);
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await openWaveInformation(page);
    await page.getByRole("tab", { name: "Configuration", exact: true }).click();
    await page
      .getByRole("button", { name: "Create curation", exact: true })
      .click();
    const curation = page.getByRole("dialog", {
      name: "Create curation",
      exact: true,
    });
    await page.screenshot({
      path: testInfo.outputPath("curation-create-desktop.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await curation
      .getByRole("textbox", { name: "Name", exact: true })
      .fill("Art");
    const editCriteria = curation.getByRole("button", {
      name: "Edit criteria",
      exact: true,
    });
    await editCriteria.click();
    const editor = page.getByRole("dialog", {
      name: "Edit criteria",
      exact: true,
    });
    await expect(
      editor.getByRole("button", { name: /^Identities/ })
    ).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("curation-criteria-editor-desktop.png"),
      animations: "disabled",
      style: "nextjs-portal { visibility: hidden; }",
    });
    await editor.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(editCriteria).toBeFocused();
    await expect(
      curation.getByRole("textbox", { name: "Name", exact: true })
    ).toHaveValue("Art");
  });

  test("keeps tablet settings in the panel and opens access editing in a modal", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Tablet touch coverage."
    );
    await page.setViewportSize({ width: 768, height: 1024 });
    await installCompetitionApi(page);
    await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
      route.fulfill({
        json: [
          {
            id: "tablet-art",
            name: "Art",
            wave_id: WAVE,
            group_id: composerSandboxConstants.previewGroupId,
            created_at: 1,
            updated_at: 1,
            priority_order: 1,
          },
        ],
      })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await openWaveInformation(page);
    const panel = page.getByRole("dialog");
    const configuration = panel.getByRole("tab", {
      name: "Configuration",
      exact: true,
    });
    await configuration.click();
    for (const label of [
      "Edit links",
      "Edit Visibility access",
      "Edit Chat access",
      "Edit Admins access",
    ]) {
      const trigger = panel.getByRole("button", { name: label, exact: true });
      await trigger.click();
      await expect(panel).toHaveCount(1);
      await expect(panel).toHaveAccessibleName(label);
      await expect(configuration).toBeHidden();
      if (label === "Edit links")
        await expect(
          panel.getByRole("button", { name: "Cancel", exact: true })
        ).toHaveCount(0);
      else {
        const search = panel.getByRole("textbox", {
          name: "Find an identity to include",
          exact: true,
        });
        expect((await search.boundingBox())!.width).toBeGreaterThan(328);
      }
      await panel
        .getByRole("button", {
          name: label === "Edit links" ? "Save" : "Save changes",
          exact: true,
        })
        .click({ trial: true });
      await page.screenshot({
        path: testInfo.outputPath(`tablet-${label.split(" ")[1]}.png`),
      });
      if (label === "Edit Admins access") await page.keyboard.press("Escape");
      else
        await panel
          .getByRole("button", {
            name: label === "Edit links" ? "Back" : "Close dialog",
            exact: true,
          })
          .click();
      await expect(trigger).toBeFocused();
      await expect(configuration).toHaveAttribute("aria-selected", "true");
      await expectNoHorizontalOverflow(page);
    }
    await panel
      .getByRole("button", { name: "Edit links", exact: true })
      .click();
    await panel
      .getByRole("button", { name: "Close wave details", exact: true })
      .click();
    await expect(panel).toHaveCount(0);
    await openWaveInformation(page);
    await expect(configuration).toBeVisible();
    await configuration.click();
    const curationTrigger = panel.getByRole("button", {
      name: "Configure Art",
      exact: true,
    });
    await curationTrigger.click();
    await page
      .getByRole("menuitem", { name: "Edit Curation", exact: true })
      .click();
    const curationEditor = page.getByRole("dialog", {
      name: "Edit curation",
      exact: true,
    });
    await expect(
      curationEditor.getByRole("textbox", { name: "Name", exact: true })
    ).toHaveValue("Art");
    await expect(page.getByRole("dialog")).toHaveCount(1);
    await expect(
      curationEditor.getByRole("button", { name: "Cancel", exact: true })
    ).toHaveCount(0);
    await curationEditor
      .getByRole("button", { name: "Back", exact: true })
      .click();
    await expect(curationEditor).toHaveCount(0);
    await expect(configuration).toHaveAttribute("aria-selected", "true");
    await expect(curationTrigger).toBeFocused();
  });

  test("uses decision permission independently of curation-admin access in the Decisions view", async ({
    page,
    baseURL,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "web-mobile-chromium",
      "Native phone menu coverage."
    );
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      baseURL
    );
    await installCompetitionApi(page, true);
    const wave = await (
      await page.request.get(
        `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
      )
    ).json();
    wave.wave.authenticated_user_eligible_for_admin = false;
    let allowed = true;
    await page.route(`**/api/waves/${WAVE}`, (route) =>
      route.fulfill({ json: wave })
    );
    await page.route(`**/api/v3/waves/${WAVE}`, (route) =>
      route.fulfill({
        json: {
          id: WAVE,
          name: wave.name,
          picture: wave.picture,
          permissions: {
            view: true,
            chat: true,
            administer: false,
            create_competition: allowed,
          },
          configuration: wave,
        },
      })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const menu = await openPhoneWaveActions(page);
    await expect(
      menu.getByRole("button", { name: "New curation", exact: true })
    ).toHaveCount(0);
    await expect(
      menu.getByRole("button", { name: "New subwave", exact: true })
    ).toHaveCount(0);
    await expect(
      menu.getByRole("button", { name: "New decision", exact: true })
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "New curation", exact: true })
    ).toHaveCount(0);
    await page.goto(ROOT);
    await page.getByRole("link", { name: "New decision", exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${ROOT}/new$`));
    await expect(
      page.getByRole("heading", { name: "New decision", exact: true })
    ).toBeVisible();
    allowed = false;
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await page.reload();
    await page.goto(ROOT);
    await expect(
      page.getByRole("region", { name: "Decisions", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "New decision", exact: true })
    ).toHaveCount(0);
  });

  for (const surface of ["web", "ios", "android"] as const) {
    test(`groups phone wave actions and keeps decision creation in Decisions on ${surface}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone action sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      const sandbox = await installCompetitionApi(page, true);
      const parent = await (
        await page.request.get(
          `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
        )
      ).json();
      parent.wave.admin_group.group = {
        id: composerSandboxConstants.previewGroupId,
        name: "Active collectors",
        is_hidden: false,
      };
      parent.has_subwaves = false;
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: parent })
      );
      await page.goto(`/waves/${WAVE}?tab=chat`);
      let menu = await openPhoneWaveActions(page);
      const ids = await page
        .getByRole("dialog", { name: "More wave actions", exact: true })
        .locator("[data-menu-item-id]")
        .evaluateAll((elements) =>
          elements.map((element) => element.getAttribute("data-menu-item-id"))
        );
      expect(ids.slice(0, 3)).toEqual([
        "wave-details",
        "search-messages",
        "wave-link",
      ]);
      expect(ids.at(-1)).toBe("create-subwave");
      expect(ids).not.toContain("create-curation");
      expect(ids).not.toContain("create-decision");
      await expect(menu.getByRole("separator")).toHaveCount(2);
      for (const label of ["Expanded", "Compact", "Hidden"]) {
        await expect(
          menu.getByRole("button", { name: label, exact: true })
        ).toBeVisible();
      }
      const utcToggle = menu.getByRole("button", {
        name: "Show times in UTC for now",
        exact: true,
      });
      await expect(utcToggle).toHaveAttribute("aria-pressed", "false");
      await utcToggle.click();
      await expect(menu).toHaveCount(0);
      menu = await openPhoneWaveActions(page);
      await expect(utcToggle).toHaveAttribute("aria-pressed", "true");
      await expect(
        page
          .getByRole("button", {
            name: "Show times in UTC for now",
            exact: true,
          })
          .locator("svg")
      ).toHaveCount(2);
      await page.screenshot({
        path: testInfo.outputPath(`phone-actions-grouped-${surface}.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await utcToggle.click();
      menu = await openPhoneWaveActions(page);
      await expect(
        menu.getByRole("button", { name: "New decision", exact: true })
      ).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(
        page.getByRole("button", { name: "New subwave", exact: true })
      ).toHaveCount(0);
      const newCuration = page.getByRole("button", {
        name: "New curation",
        exact: true,
      });
      await expect(newCuration).toBeVisible();
      await expect(newCuration).toHaveText("Curation");
      await expect(
        page
          .getByRole("button", { name: "New curation", exact: true })
          .locator(":scope > span")
      ).toHaveCSS("font-size", "13px");
      await expect(
        page
          .getByRole("button", { name: "New curation", exact: true })
          .locator(":scope > span")
      ).toHaveCSS("font-weight", "500");
      const tabs = page.getByRole("main").locator("[data-wave-phone-tabs]");
      const [tabBounds, curationBounds] = await Promise.all([
        tabs.boundingBox(),
        newCuration.boundingBox(),
      ]);
      expect(curationBounds!.x).toBeGreaterThanOrEqual(
        tabBounds!.x + tabBounds!.width
      );
      await newCuration.click();
      const curationSheet = page.getByRole("dialog", {
        name: "Create curation",
        exact: true,
      });
      await expectCreationSheet(page, curationSheet);
      await curationSheet
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await expect(curationSheet).toHaveCount(0);
      sandbox.clearCompetitions();
      await page.goto(ROOT);
      const collection = page.getByRole("region", {
        name: "Decisions",
        exact: true,
      });
      const newDecision = collection.getByRole("link", {
        name: "New decision",
        exact: true,
      });
      await expect(newDecision).toBeVisible();
      await expect(newDecision).toHaveText("Decision");
      await expect(
        collection
          .getByRole("link", { name: "New decision", exact: true })
          .locator(":scope > span")
      ).toHaveCSS("font-size", "13px");
      await expect(
        collection
          .getByRole("link", { name: "New decision", exact: true })
          .locator(":scope > span")
      ).toHaveCSS("font-weight", "500");
      await expect
        .poll(
          () =>
            newCuration.or(newDecision).evaluateAll((actions) => {
              const [first, second] = actions;
              if (!first || !second || actions.length !== 2) {
                return Number.POSITIVE_INFINITY;
              }
              return (
                first.getBoundingClientRect().right -
                second.getBoundingClientRect().right
              );
            }),
          { message: "Curation and Decision actions should align on the right" }
        )
        .toBeCloseTo(0, 0);
      await page.screenshot({
        path: testInfo.outputPath(`phone-decisions-empty-${surface}.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await newDecision.click();
      await expect(page).toHaveURL(new RegExp(`${ROOT}/new$`));
      expect(sandbox.requests).toEqual([]);
    });

    test(`renames a wave within the ${surface} information sheet`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page, true);
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await openWaveInformation(page);
      const sheet = page.getByRole("dialog", {
        name: "About Local Composer Sandbox Wave",
        exact: true,
      });
      const editor = page.getByRole("dialog", {
        name: "Rename wave",
        exact: true,
      });
      const close = editor.getByRole("button", { name: "Close", exact: true });
      const trigger = sheet.getByRole("button", {
        name: "Edit wave name",
        exact: true,
      });
      await trigger.click({ trial: true });
      const aboutHeader = await sheet
        .getByTestId("mobile-dialog-header")
        .boundingBox();
      expect(aboutHeader).not.toBeNull();
      await trigger.click();
      await expect(editor.getByTestId("mobile-dialog-header")).toBeVisible();
      await expect(close).toBeVisible();
      await expect(
        editor.getByRole("textbox", { name: "Wave name", exact: true })
      ).toBeFocused();
      const controlledTrigger = page.getByRole("button", {
        name: "Edit wave name",
        exact: true,
        includeHidden: true,
      });
      await expect(controlledTrigger).toHaveAttribute("aria-expanded", "true");
      await expect(controlledTrigger).toHaveAttribute(
        "aria-haspopup",
        "dialog"
      );
      await expect
        .poll(async () => {
          const header = await editor
            .getByTestId("mobile-dialog-header")
            .boundingBox();
          return header?.y ?? 0;
        })
        .toBeGreaterThan(160);
      const name = editor.getByRole("textbox", {
        name: "Wave name",
        exact: true,
      });
      await expect(name).toHaveValue("Local Composer Sandbox Wave");
      await name.fill("Unsaved rename");
      await page.evaluate((native) => {
        if (native)
          globalThis.dispatchEvent(
            new CustomEvent("playwright:keyboardWillShow", {
              detail: { keyboardHeight: 350 },
            })
          );
        const viewport = globalThis.visualViewport!;
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: globalThis.innerHeight - 350,
        });
        viewport.dispatchEvent(new Event("resize"));
        if (native)
          globalThis.dispatchEvent(
            new CustomEvent("playwright:keyboardDidShow", {
              detail: { keyboardHeight: 350 },
            })
          );
      }, surface !== "web");
      if (surface !== "web")
        await expect(page.locator("html")).toHaveAttribute(
          "data-native-keyboard-visible",
          "true"
        );
      await expect
        .poll(() =>
          name.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const viewport = globalThis.visualViewport!;
            return (
              bounds.top >= viewport.offsetTop &&
              bounds.bottom <= viewport.offsetTop + viewport.height
            );
          })
        )
        .toBe(true);
      await page.evaluate((native) => {
        if (native)
          globalThis.dispatchEvent(
            new CustomEvent("playwright:keyboardWillHide")
          );
        const viewport = globalThis.visualViewport!;
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: globalThis.innerHeight,
        });
        viewport.dispatchEvent(new Event("resize"));
        if (native)
          globalThis.dispatchEvent(
            new CustomEvent("playwright:keyboardDidHide")
          );
      }, surface !== "web");
      await close.click();
      const discard = page.getByRole("dialog", {
        name: "Discard changes?",
        exact: true,
      });
      await expect(
        discard.getByRole("heading", { name: "Discard changes?", exact: true })
      ).toBeVisible();
      await discard
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(name).toHaveValue("Unsaved rename");
      await page.goBack();
      await expect(
        discard.getByRole("heading", { name: "Discard changes?", exact: true })
      ).toBeVisible();
      await discard
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();

      await expect(trigger).toBeFocused();
      await expect(trigger).toHaveAttribute("aria-expanded", "false");
      await expectSheetTop(sheet, aboutHeader!.y);
      await trigger.click();
      await expect(name).toHaveValue("Local Composer Sandbox Wave");
      await close.click();
      await expect(
        sheet.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await openWaveInformation(page);
      await expect(trigger).toBeVisible();
      const titleTrigger = sheet.getByRole("button", {
        name: "Local Composer Sandbox Wave",
        exact: true,
      });
      const currentUrl = page.url();
      await titleTrigger.click();
      await expect(page).toHaveURL(currentUrl);
      await expect(editor.getByTestId("mobile-dialog-header")).toBeVisible();
      await expect(name).toHaveValue("Local Composer Sandbox Wave");
      await close.click();
      await expect(titleTrigger).toBeFocused();
      await trigger.click();
      await close.click();
      await expect(trigger).toBeFocused();
      await titleTrigger.click();
      await swipeVertically(
        page,
        editor.getByTestId("mobile-dialog-header"),
        150
      );
      await expect(
        sheet.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
      await expect
        .poll(() =>
          page
            .getByRole("dialog")
            .locator("[data-wave-details-spring]")
            .evaluate((element) => element.getBoundingClientRect().x)
        )
        .toBeCloseTo(0, 0);
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
    });

    test(`edits a wave picture within the ${surface} information sheet`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page, true);
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await openWaveInformation(page);
      const sheet = page.getByRole("dialog", {
        name: "About Local Composer Sandbox Wave",
        exact: true,
      });
      const editor = page.getByRole("dialog", {
        name: "Update wave picture",
        exact: true,
      });
      const edit = sheet.getByRole("button", {
        name: "Edit wave picture",
        exact: true,
      });
      const chooserEvent = page.waitForEvent("filechooser");
      await edit.click();
      const chooser = await chooserEvent;
      await expect(sheet).toHaveAccessibleName(
        "About Local Composer Sandbox Wave"
      );
      await chooser.setFiles({
        name: "wave.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWa0AAAAASUVORK5CYII=",
          "base64"
        ),
      });
      await expect(editor.getByTestId("mobile-dialog-header")).toBeVisible();
      await expect(
        editor.getByRole("img", { name: "Wave picture preview" })
      ).toBeVisible();
      await expect(editor.getByText(/drag and drop/)).toHaveCount(0);
      const save = editor.getByRole("button", { name: "Save", exact: true });
      await expect(save).toBeEnabled();
      if (surface === "ios") {
        const portrait = page.viewportSize()!;
        await page.setViewportSize({ ...portrait, width: 900 });
        await expect(
          editor.getByRole("img", { name: "Wave picture preview" })
        ).toBeVisible();
        await expect(save).toBeEnabled();
        await page.setViewportSize(portrait);
      }
      await editor.getByRole("button", { name: "Close", exact: true }).click();
      const discard = page.getByRole("dialog", {
        name: "Discard changes?",
        exact: true,
      });
      await discard
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
      await expect(edit).toBeFocused();
      const cancelEvent = page.waitForEvent("filechooser");
      await edit.click();
      await (await cancelEvent).setFiles([]);
      await expect(
        sheet.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    });

    test(`opens curation create and edit as bottom sheets from the ${surface} Wave sheet`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page);
      let curation = {
        id: "sheet-art",
        name: "Art",
        wave_id: WAVE,
        group_id: composerSandboxConstants.previewGroupId,
        created_at: 1,
        updated_at: 1,
        priority_order: 1,
      };
      await page.route(`**/api/waves/${WAVE}/curations`, (route) =>
        route.fulfill({ json: [curation] })
      );
      let failSave = true;
      let writes = 0;
      await page.route(
        `**/api/waves/${WAVE}/curations/${curation.id}`,
        async (route) => {
          expect(route.request().method()).toBe("POST");
          expect(route.request().postDataJSON()).toEqual({
            name: "Updated art",
            criteria: {
              group: {
                tdh: { min: 200, max: null, inclusion_strategy: "TDH" },
                cic: {
                  min: null,
                  max: null,
                  direction: "RECEIVED",
                  user_identity: null,
                },
                rep: {
                  min: null,
                  max: null,
                  direction: "RECEIVED",
                  user_identity: null,
                  category: null,
                },
                level: { min: 1, max: null },
                owns_nfts: [],
                identity_addresses: null,
                excluded_identity_addresses: null,
              },
              is_private: true,
            },
          });
          writes++;
          if (failSave)
            return route.fulfill({
              status: 500,
              json: { error: "Sandbox curation save failed" },
            });
          const body = route.request().postDataJSON();
          curation = {
            ...curation,
            name: body.name,
            group_id: "curation-criteria",
          };
          await route.fulfill({ json: curation });
        }
      );
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await openWaveInformation(page);
      const sheet = page.getByRole("dialog");
      const configuration = sheet.getByRole("tab", {
        name: "Configuration",
        exact: true,
      });
      await configuration.click();
      const create = sheet.getByRole("button", {
        name: "Create curation",
        exact: true,
      });
      await create.click({ trial: true });
      const header = await sheet
        .getByTestId("mobile-dialog-header")
        .boundingBox();
      expect(header).not.toBeNull();
      await create.click();
      await expect(sheet).toHaveCount(1);
      await expect(sheet).toHaveAccessibleName("Create curation");
      await expectCreationSheet(page, sheet);
      const closeButton = sheet
        .getByTestId("mobile-dialog-header")
        .getByRole("button", { name: "Close", exact: true });
      await expect(closeButton).toBeVisible();
      const closeBounds = await closeButton.boundingBox();
      expect(closeBounds).not.toBeNull();
      expect(closeBounds!.x).toBeGreaterThan(page.viewportSize()!.width / 2);
      await expect(
        sheet.getByRole("button", { name: "Cancel", exact: true })
      ).toHaveCount(0);
      const name = sheet.getByRole("textbox", { name: "Name", exact: true });
      await expect(name).toHaveAttribute("maxlength", "50");
      await expect(name).toHaveCSS("font-size", "16px");
      await expect(name).toHaveCSS("height", "48px");
      const preset = sheet.getByRole("button", { name: "Art", exact: true });
      await expect(preset).toHaveCSS("height", "32px");
      await expect(preset).toHaveCSS("font-size", "13px");
      const nameBounds = await name.boundingBox();
      const presetBounds = await preset.boundingBox();
      expect(presetBounds!.y).toBeGreaterThanOrEqual(
        nameBounds!.y + nameBounds!.height
      );
      await preset.click();
      await expect(name).toHaveValue("Art");
      await expect(name).toBeFocused();
      await expect(preset).toHaveAttribute("aria-pressed", "true");
      const createAction = sheet.getByRole("button", {
        name: "Create",
        exact: true,
      });
      await expect(createAction).toHaveCSS("height", "44px");
      await name.fill("Unsaved curation");
      await expect(
        sheet.getByRole("button", { name: "Create", exact: true })
      ).toBeDisabled();
      const editCriteria = sheet.getByRole("button", {
        name: "Edit criteria",
        exact: true,
      });
      await editCriteria.click();
      await expect(
        sheet.getByRole("button", { name: "Back", exact: true })
      ).toHaveCount(1);
      await expect(closeButton).toHaveCount(0);
      const criteriaEditor = sheet.getByRole("group", {
        name: "Edit criteria",
        exact: true,
      });
      await criteriaEditor.getByRole("button", { name: /^Identities/ }).click();
      const identitySearch = criteriaEditor.getByPlaceholder(
        "Search identities to include..."
      );
      await identitySearch.click();
      await expect(identitySearch).toBeFocused();
      await page.evaluate(() => {
        const viewport = globalThis.visualViewport!;
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: globalThis.innerHeight - 350,
        });
        viewport.dispatchEvent(new Event("resize"));
      });
      await expect
        .poll(() =>
          identitySearch.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            let container = element.parentElement;
            while (
              container &&
              !/(auto|scroll)/.test(getComputedStyle(container).overflowY)
            )
              container = container.parentElement;
            if (!container)
              throw new Error("Curation scroll container missing");
            const visible = container.getBoundingClientRect();
            const bottom = Math.min(
              visible.bottom,
              globalThis.visualViewport?.height ?? innerHeight
            );
            return bounds.top >= visible.top && bounds.bottom <= bottom;
          })
        )
        .toBe(true);
      await page.evaluate(() => {
        const viewport = globalThis.visualViewport!;
        Object.defineProperty(viewport, "height", {
          configurable: true,
          value: globalThis.innerHeight,
        });
        viewport.dispatchEvent(new Event("resize"));
      });
      await expect(sheet).toHaveCount(1);
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Discard changes?", exact: true })
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
      await expect(editCriteria).toBeFocused();
      await expect(name).toHaveValue("Unsaved curation");
      await editCriteria.click();
      await criteriaEditor
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect(name).toHaveValue("Unsaved curation");
      await expect(sheet.getByText("1 explicitly included user")).toBeVisible();
      const criteriaLine = sheet.getByText("1 explicitly included user", {
        exact: true,
      });
      await expect(criteriaLine).toHaveCSS("font-size", "14px");
      await expect(criteriaLine).toHaveCSS("font-weight", "500");
      const criteriaBounds = await criteriaLine.boundingBox();
      const membersBounds = await sheet
        .getByRole("button", { name: "View members", exact: true })
        .boundingBox();
      expect(membersBounds!.y).toBeGreaterThanOrEqual(
        criteriaBounds!.y + criteriaBounds!.height
      );
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(`curation-compact-${surface}.png`),
        animations: "disabled",
        style: "nextjs-portal { visibility: hidden; }",
      });
      await expect(
        sheet.getByRole("button", { name: "Create", exact: true })
      ).toBeEnabled();
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
      await page
        .getByRole("dialog", { name: "Discard changes?", exact: true })
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
      await expect(create).toBeFocused();
      await expect(configuration).toHaveAttribute("aria-selected", "true");
      await create.click();
      await expect(name).toHaveValue("");
      await page.goBack();
      await expect(create).toBeFocused();
      const configure = sheet.getByRole("button", {
        name: "Configure Art",
        exact: true,
      });
      await configure.click();
      await page
        .getByRole("button", { name: "Edit Curation", exact: true })
        .click();
      await expect(sheet).toHaveCount(1);
      await expect(sheet).toHaveAccessibleName("Edit curation");
      await expectCreationSheet(page, sheet);
      await expect(name).toHaveValue("Art");
      await expect(
        sheet.getByText("Active collectors", { exact: true })
      ).toBeHidden();
      await expect(
        sheet.getByText("25 users", { exact: true }).filter({ visible: true })
      ).toBeVisible();
      await expect(
        sheet.getByText(/TDH at least 100/).filter({ visible: true })
      ).toBeVisible();
      await sheet
        .getByRole("button", { name: "View members", exact: true })
        .click();
      const curatorsDialog = page.getByRole("dialog", {
        name: "Eligible curators",
        exact: true,
      });
      await expect(
        curatorsDialog.getByText("collector-01", { exact: true })
      ).toBeVisible();
      await curatorsDialog
        .getByRole("button", { name: "Back", exact: true })
        .click();
      await expect(sheet).toHaveAccessibleName("Edit curation");
      await name.fill("Updated art");
      await editCriteria.click();
      await criteriaEditor.getByRole("button", { name: /^TDH/ }).click();
      const tdh = criteriaEditor.getByLabel("TDH at least", { exact: true });
      await expect(tdh).toHaveValue("100");
      await tdh.fill("200");
      await criteriaEditor
        .getByText("Hide criteria and members", { exact: true })
        .click();
      await criteriaEditor
        .getByRole("button", { name: "Save changes", exact: true })
        .click();
      await expect(sheet.getByText(/TDH at least 200/)).toBeVisible();
      await sheet.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "Sandbox curation save failed" })
      ).toBeVisible();
      await expect(name).toHaveValue("Updated art");
      await expect(sheet.getByText(/TDH at least 200/)).toBeVisible();
      await expect(sheet).toHaveAccessibleName("Edit curation");
      failSave = false;
      await sheet.getByRole("button", { name: "Save", exact: true }).click();
      await expect(configuration).toHaveAttribute("aria-selected", "true");
      await expect(
        sheet.getByRole("button", {
          name: "Configure Updated art",
          exact: true,
        })
      ).toBeFocused();
      expect(writes).toBe(2);
      await create.click();
      await page.screenshot({
        path: testInfo.outputPath(`embedded-curation-${surface}.png`),
      });
      await swipeInformationBack(page, sheet);
      await expect(sheet).toHaveAccessibleName("Create curation");
      await sheet.getByRole("button", { name: "Close", exact: true }).click();
      await expect(configuration).toBeVisible();
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await openWaveInformation(page);
      await expect(configuration).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });

    test(`opens owner options inside the ${surface} Wave sheet and returns with Back`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page);
      await page.goto(`/waves/${WAVE}?tab=chat`);
      const originalUrl = page.url();
      const initialSheet = await openWaveInformation(page);
      const options = page.getByRole("button", {
        name: "Open options",
        exact: true,
      });
      await options.click({ trial: true });
      // Measure the baseline after the sheet's entrance transition settles.
      await expect
        .poll(() =>
          initialSheet.evaluate(
            (element) =>
              element
                .getAnimations({ subtree: true })
                .filter(
                  (animation) =>
                    animation.playState === "running" &&
                    animation.effect?.getTiming().iterations !== Infinity
                ).length
          )
        )
        .toBe(0);
      const initialHeader = await page
        .getByTestId("mobile-dialog-header")
        .boundingBox();
      expect(initialHeader).not.toBeNull();
      for (const backAction of ["button", "escape", "browser"] as const) {
        await options.click();
        const sheet = page.getByRole("dialog", {
          name: "Wave options",
          exact: true,
        });
        await expect(sheet.getByTestId("mobile-dialog-header")).toBeVisible();
        const header = sheet.getByTestId("mobile-dialog-header");
        const deleteAction = sheet.getByRole("button", {
          name: "Delete",
          exact: true,
        });
        await deleteAction.click({ trial: true });
        const optionsHeader = await header.boundingBox();
        expect(optionsHeader).not.toBeNull();
        expect(optionsHeader!.y).toBeGreaterThan(160);
        await expect(
          sheet.getByRole("heading", { name: "Wave options", exact: true })
        ).toBeVisible();
        await deleteAction.click();
        const confirmation = page.getByRole("dialog", {
          name: "Delete wave",
          exact: true,
        });
        await expect(
          confirmation.getByRole("heading", {
            name: "Delete wave",
            exact: true,
          })
        ).toBeVisible();
        await confirmation
          .getByRole("button", { name: "Cancel", exact: true })
          .click();
        await expect(confirmation).toHaveCount(0);
        await expectSheetTop(sheet, optionsHeader!.y);
        await expect(
          sheet.getByRole("heading", { name: "Wave options", exact: true })
        ).toBeVisible();
        await sheet
          .getByRole("button", { name: "Delete", exact: true })
          .click({ trial: true });
        if (backAction === "button")
          await sheet
            .getByRole("button", { name: "Close panel", exact: true })
            .click();
        else if (backAction === "escape") await page.keyboard.press("Escape");
        else await page.goBack();
        await expect(options).toBeFocused();
        await expectSheetTop(initialSheet, initialHeader!.y);
        await expect(
          page.getByRole("tab", { name: "About", exact: true })
        ).toBeVisible();
      }
      await options.click();
      await page.screenshot({
        path: testInfo.outputPath(`owner-options-${surface}.png`),
      });
      await page
        .getByRole("button", { name: "Close panel", exact: true })
        .click();
      await expect(
        page.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
      await page.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page).toHaveURL(originalUrl);
      await openWaveInformation(page);
      await expect(options).toBeVisible();
      await expectNoHorizontalOverflow(page);
    });

    test(`returns from Network to the ${surface} Wave Configuration sheet`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page);
      const response = await page.request.get(
        `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
      );
      const wave = await response.json();
      wave.wave.admin_group.group = {
        id: composerSandboxConstants.previewGroupId,
        name: "Active collectors",
        is_hidden: false,
      };
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: wave })
      );
      await page.goto(`/waves/${WAVE}?tab=chat&search=art%20work`);
      await openWaveInformation(page);
      const sheet = page.getByRole("dialog");
      const configuration = sheet.getByRole("tab", {
        name: "Configuration",
        exact: true,
      });
      await configuration.click();
      const memberLink = sheet.getByRole("link", {
        name: /^[\d,]+ users?$/,
      });
      await expect(memberLink).toBeVisible();
      await expect(memberLink).toHaveAttribute("title", /^[\d,]+ users?$/);
      await memberLink.evaluate((element) => {
        let parent = element.parentElement;
        while (parent && getComputedStyle(parent).overflowY !== "auto")
          parent = parent.parentElement;
        if (!parent)
          throw new Error("Wave information scroll container missing");
        parent.scrollTop = 60;
      });
      await memberLink.scrollIntoViewIfNeeded();
      const scrollTop = await memberLink.evaluate((element) => {
        let parent = element.parentElement;
        while (parent && getComputedStyle(parent).overflowY !== "auto")
          parent = parent.parentElement;
        if (!parent)
          throw new Error("Wave information scroll container missing");
        return parent.scrollTop;
      });
      expect(scrollTop).toBeGreaterThan(0);
      const originalUrl = page.url();
      await memberLink.click();
      await expect(page).toHaveURL(
        new RegExp(
          `/network\\?.*group=${composerSandboxConstants.previewGroupId}`
        ),
        { timeout: 30000 }
      );
      await expect(
        page.getByRole("button", { name: "Clear selected group", exact: true })
      ).toBeVisible();
      await expect(sheet).toHaveCount(0);
      if (surface === "web") await page.goBack();
      else
        await page.getByRole("button", { name: "Back", exact: true }).click();
      await expect(page).toHaveURL(originalUrl);
      await expect(configuration).toHaveAttribute("aria-selected", "true");
      await expect(memberLink).toBeVisible();
      await expect
        .poll(() =>
          memberLink.evaluate((element) => {
            let parent = element.parentElement;
            while (parent && getComputedStyle(parent).overflowY !== "auto")
              parent = parent.parentElement;
            return parent?.scrollTop;
          })
        )
        .toBe(scrollTop);
      await page.screenshot({
        path: testInfo.outputPath(`network-return-${surface}.png`),
      });
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(originalUrl);
    });

    test(`protects the tall New subwave sheet on ${surface} phones`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone creation coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page, true);
      const parent = await (
        await page.request.get(
          `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
        )
      ).json();
      parent.wave.admin_group.group = {
        id: composerSandboxConstants.previewGroupId,
        name: "Active collectors",
        is_hidden: false,
      };
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: parent })
      );
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await page
        .getByRole("button", { name: "More wave actions", exact: true })
        .click();
      await page
        .getByRole("dialog", { name: "More wave actions", exact: true })
        .getByText("New subwave", { exact: true })
        .click();
      const form = page.getByRole("dialog", {
        name: 'Create subwave of "Local Composer Sandbox Wave"',
        exact: true,
      });
      await expectCreationSheet(page, form);
      await expect(
        form.getByRole("button", { name: "Next", exact: true })
      ).toBeVisible();
      await expect(
        form.getByRole("heading", {
          name: 'Create subwave of "Local Composer Sandbox Wave"',
          exact: true,
        })
      ).toHaveCount(1);
      await expect(
        form.getByRole("button", { name: "Close", exact: true })
      ).toHaveCount(1);
      const name = form.getByRole("textbox", { name: /Subwave Name/ });
      await name.fill("An unfinished subwave");
      const viewport = page.viewportSize()!;
      const inputBeforeRotation = await name.elementHandle();
      await page.setViewportSize({ width: 844, height: 390 });
      await expect(name).toHaveValue("An unfinished subwave");
      expect(
        await name.evaluate(
          (element, original) => element === original,
          inputBeforeRotation
        )
      ).toBe(true);
      await page.setViewportSize(viewport);
      await expect(name).toHaveValue("An unfinished subwave");
      expect(
        await name.evaluate(
          (element, original) => element === original,
          inputBeforeRotation
        )
      ).toBe(true);
      await inputBeforeRotation?.dispose();
      await swipeInformationBack(page, form);
      await expect(name).toHaveValue("An unfinished subwave");
      await page.goBack();
      const discard = page.getByRole("dialog", {
        name: "Discard your changes?",
        exact: true,
      });
      await discard
        .getByRole("button", { name: "Keep editing", exact: true })
        .click();
      await expect(name).toHaveValue("An unfinished subwave");
      await form.getByRole("button", { name: "Close", exact: true }).click();
      await discard
        .getByRole("button", { name: "Discard changes", exact: true })
        .click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}\\?tab=chat$`));
    });

    test(`keeps avatar, score, Members and switch confirmations consistent on ${surface} phones`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Phone details coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page, true);
      const wave = await (
        await page.request.get(
          `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
        )
      ).json();
      wave.wave.type = "RANK";
      wave.metrics.subscribers_count = 1331;
      wave.wave_score = {
        visibility_score: 96,
        quality_score: 95,
        hotness_score: 98,
        rep_sort_score: 85,
      };
      wave.wave_rep = {
        total_rep: 494061,
        authenticated_user_contribution: null,
      };
      let writes = 0;
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: wave })
      );
      await page.route(
        `**/api/identity-subscriptions/incoming/WAVE/${WAVE}**`,
        (route) => route.fulfill({ json: { data: [], page: 1, next: false } })
      );
      await page.route(`**/api/v3/waves/${WAVE}`, async (route) => {
        if (route.request().method() === "PATCH") {
          expect(route.request().postDataJSON()).toEqual({
            chat: { enabled: false },
          });
          wave.chat.enabled = false;
          writes++;
        }
        await route.fulfill({
          json: {
            id: WAVE,
            name: wave.name,
            picture: wave.picture,
            permissions: {
              view: true,
              administer: true,
              create_competition: true,
            },
            configuration: wave,
          },
        });
      });
      await page.goto(`/waves/${WAVE}?tab=chat`);
      const avatar = page.getByRole("button", {
        name: "Open wave details",
        exact: true,
      });
      await expect(avatar.getByRole("button")).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: /^Wave score 96/ })
      ).toHaveCount(0);
      await avatar.click();
      const details = page.getByRole("dialog");
      const stats = details.getByLabel("Wave trust stats", { exact: true });
      await expect(stats).toBeVisible();
      const alignment = await stats.evaluate((element) =>
        [...element.children].map((stat) => {
          const label = stat.querySelector("dt");
          const value = stat.querySelector("dd");
          if (!label || !value) throw new Error("Missing wave statistic");
          return {
            label: label.textContent?.trim(),
            labelY: label.getBoundingClientRect().y,
            valueY: value.getBoundingClientRect().y,
          };
        })
      );
      expect(alignment.map((stat) => stat.label)).toEqual([
        "Score",
        "Quality",
        "Hot",
        "Wave REP",
      ]);
      for (const stat of alignment) expect(stat.labelY).toBe(stat.valueY);
      expect(alignment[0]?.labelY).toBe(alignment[1]?.labelY);
      expect(alignment[2]?.labelY).toBe(alignment[3]?.labelY);
      const score = details.getByRole("button", { name: "Score", exact: true });
      await expect(score).toHaveCSS("text-decoration-line", "underline");
      expect(
        await score.evaluate((button) => {
          const r = button.getBoundingClientRect();
          const x = r.x + r.width / 2;
          const y = r.y + r.height / 2;
          const points = [
            [x - 21, y],
            [x + 21, y],
            [x, y - 21],
            [x, y + 21],
          ] as const;
          return points.every(([px, py]) =>
            button.contains(document.elementFromPoint(px, py))
          );
        })
      ).toBe(true);
      await score.click();
      await expect(
        page.getByRole("link", { name: "Learn more", exact: true })
      ).toBeVisible();
      await page.keyboard.press("Escape");
      await details
        .getByRole("button", { name: "1,331 Joined", exact: true })
        .click();
      await expect(details).toHaveAccessibleName("Members");
      await expect(
        details.getByRole("button", { name: "Back", exact: true })
      ).toHaveCount(1);
      await details.getByRole("button", { name: "Back", exact: true }).click();
      await details
        .getByRole("tab", { name: "Configuration", exact: true })
        .click();
      const chat = details.getByRole("switch", {
        name: "Chat status",
        exact: true,
      });
      await chat.click();
      const confirm = page.getByRole("dialog", {
        name: "Turn off chat?",
        exact: true,
      });
      await confirm
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      await expect(chat).toBeChecked();
      expect(writes).toBe(0);
      await chat.click();
      await confirm
        .getByRole("button", { name: "Turn off chat", exact: true })
        .click();
      await expect(chat).not.toBeChecked();
      expect(writes).toBe(1);
      await page.screenshot({
        path: testInfo.outputPath(`phone-details-switches-${surface}.png`),
      });
      await details.getByRole("button", { name: "Back", exact: true }).click();
      await expect(avatar).toBeFocused();
    });

    test(`edits Configuration inside the ${surface} Wave sheet and returns with Back`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        testInfo.project.name !== "web-mobile-chromium",
        "Touch sheet coverage."
      );
      if (surface !== "web")
        await installSurfaceSimulation(
          page.context(),
          surface === "ios" ? "capacitor-ios-sim" : "capacitor-android-sim",
          baseURL
        );
      await installCompetitionApi(page);
      const response = await page.request.get(
        `${getSandboxApiOrigin(baseURL)}/api/waves/${WAVE}`
      );
      const wave = await response.json();
      wave.chat.links_disabled = false;
      wave.visibility.scope.group = {
        id: composerSandboxConstants.previewGroupId,
        name: "Active collectors",
        is_hidden: false,
      };
      let failSave = true;
      let writes = 0;
      await page.route(`**/api/waves/${WAVE}`, (route) =>
        route.fulfill({ json: wave })
      );
      await page.route(`**/api/v3/waves/${WAVE}`, async (route) => {
        if (route.request().method() === "PATCH") {
          writes++;
          const patch = route.request().postDataJSON();
          expect(patch).toEqual({ chat: { links_disabled: true } });
          if (failSave)
            return route.fulfill({
              status: 500,
              json: { error: "Sandbox save failed" },
            });
          wave.chat = { ...wave.chat, ...patch.chat };
        }
        await route.fulfill({
          json: {
            id: WAVE,
            name: wave.name,
            picture: wave.picture,
            legacy_primary_competition_id: null,
            default_competition_id: "alpha",
            permissions: {
              view: true,
              administer: true,
              create_competition: true,
            },
            configuration: wave,
          },
        });
      });
      await page.goto(`/waves/${WAVE}?tab=chat`);
      await openWaveInformation(page);
      const sheet = page.getByRole("dialog");
      await sheet
        .getByRole("tab", { name: "Configuration", exact: true })
        .click();
      const links = sheet.getByRole("switch", { name: "Links", exact: true });
      await expect(links).toBeChecked();
      await expect(
        sheet.getByRole("button", { name: "Edit links", exact: true })
      ).toHaveCount(0);
      const originalUrl = page.url();
      await links.click();
      await expect(
        page.getByText("Couldn't save these wave settings.", { exact: true })
      ).toBeVisible();
      await expect(links).toBeChecked();
      expect(writes).toBe(1);
      failSave = false;
      await links.click();
      await expect(links).not.toBeChecked();
      expect(writes).toBe(2);
      await expect(
        sheet.getByRole("switch", {
          name: "Anyone who can see this wave can reply",
          exact: true,
        })
      ).toBeVisible();
      await expect(
        sheet.getByRole("switch", {
          name: "Collapse replies under each drop",
          exact: true,
        })
      ).toBeVisible();
      await page.screenshot({
        path: testInfo.outputPath(`configuration-${surface}.png`),
      });
      for (const label of [
        "Edit Visibility access",
        "Edit Chat access",
        "Edit Admins access",
      ]) {
        const trigger = sheet.getByRole("button", { name: label, exact: true });
        await trigger.click();
        await expect(sheet).toHaveAccessibleName(label);
        if (label === "Edit Visibility access") {
          await sheet
            .getByRole("button", { name: "Make wave public", exact: true })
            .click();
          const confirmation = page.getByRole("dialog", {
            name: "Make wave public?",
            exact: true,
          });
          await expect(
            confirmation.getByRole("heading", {
              name: "Make wave public?",
              exact: true,
            })
          ).toBeVisible();
          await confirmation
            .getByRole("button", { name: "Make public", exact: true })
            .click({ trial: true });
          await confirmation
            .getByRole("button", { name: "Cancel", exact: true })
            .click();
          await expect(confirmation).toHaveCount(0);
          await expect(sheet).toHaveCount(1);
          await expect(sheet).toHaveAccessibleName(label);
        }
        await expect(
          sheet.getByRole("button", { name: "Back", exact: true })
        ).toHaveCount(1);
        await expect(
          sheet.getByRole("button", { name: "Cancel", exact: true })
        ).toHaveCount(0);
        await sheet.getByRole("button", { name: /^Level/ }).click();
        await expect(sheet).toHaveAccessibleName("Level");
        await expect(
          sheet.getByRole("button", { name: "Back", exact: true })
        ).toHaveCount(1);
        await sheet.getByRole("button", { name: "Back", exact: true }).click();
        await expect(sheet).toHaveAccessibleName(label);
        if (label === "Edit Chat access") await page.goBack();
        else if (label === "Edit Admins access")
          await page.keyboard.press("Escape");
        else
          await sheet
            .getByRole("button", { name: "Back", exact: true })
            .click();
        await expect(trigger).toBeFocused();
        await expect(
          sheet.getByRole("tab", { name: "Configuration", exact: true })
        ).toHaveAttribute("aria-selected", "true");
        await expect(page).toHaveURL(originalUrl);
      }
      expect(writes).toBe(2);
      await sheet.getByRole("button", { name: "Back", exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await expect(page).toHaveURL(originalUrl);
    });
  }

  test("aligns Joined members with chat handles and keeps loading compact", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    const wave = await sandbox.legacyPrimary("alpha");
    wave.metrics.subscribers_count = 3;
    let releaseFollowers: (() => void) | undefined;
    let followersRequested = false;
    const followersReady = new Promise<void>((resolve) => {
      releaseFollowers = resolve;
    });
    await page.route(
      `**/identity-subscriptions/incoming/WAVE/${WAVE}**`,
      async (route) => {
        followersRequested = true;
        await followersReady;
        await route.fulfill({
          json: {
            data: [
              "playwright",
              "second-member",
              "a-member-with-a-long-handle",
            ].map((handle, index) => ({
              identity: {
                ...wave.author,
                id: `00000000-0000-4000-8000-${String(8000 + index).padStart(12, "0")}`,
                handle,
              },
              actions: [],
            })),
            page: 1,
            next: false,
          },
        });
      }
    );
    try {
      await page.goto(`/waves/${WAVE}?tab=chat`);
      const chatHandle = page
        .getByRole("link", { name: "playwright", exact: true })
        .first();
      await expect(chatHandle).toBeVisible();
      const chatTypography = await chatHandle.evaluate((element) => {
        const style = getComputedStyle(element);
        return [
          style.fontSize,
          style.fontWeight,
          style.lineHeight,
          style.color,
        ];
      });
      const information = await openWaveInformation(page);
      const aboutContent = information
        .getByTestId("wave-creation-date")
        .locator("..");
      await aboutContent.scrollIntoViewIfNeeded();
      const aboutBounds = await aboutContent.boundingBox();
      await activateControl(
        information.getByRole("button", { name: "3 Joined", exact: true })
      );
      await expect.poll(() => followersRequested).toBe(true);
      const loading = page.getByRole("status", {
        name: "Loading followers",
        exact: true,
      });
      await expect(loading).toBeVisible();
      const loader = page
        .getByRole("status", { name: "Loading followers", exact: true })
        .locator("svg");
      await expect(loader).toHaveCSS("width", "16px");
      await expect(loader).toHaveCSS("height", "16px");
      await page.screenshot({
        path: testInfo.outputPath("joined-loading.png"),
      });
      releaseFollowers?.();
      const members = page.getByRole("list", {
        name: "Followers",
        exact: true,
      });
      const handle = members.getByRole("link", {
        name: "View playwright's profile",
        exact: true,
      });
      await expect(handle).toBeVisible();
      await handle.scrollIntoViewIfNeeded();
      await expect(loading).toHaveCount(0);
      await expect(handle).toHaveAttribute("href", "/playwright");
      const memberTypography = await handle.evaluate((element) => {
        const style = getComputedStyle(element);
        return [
          style.fontSize,
          style.fontWeight,
          style.lineHeight,
          style.color,
        ];
      });
      expect(memberTypography).toEqual(chatTypography);
      // Check the focus treatment in keyboard modality across browser tab preferences.
      await page.keyboard.press("Tab");
      await handle.focus();
      await expect(handle).toBeFocused();
      await expect(handle).not.toHaveCSS("box-shadow", "none");
      const rowBounds = await handle.evaluate((element) => {
        const bounds = element
          .closest("[data-follower-row]")!
          .getBoundingClientRect();
        return { x: bounds.x, width: bounds.width };
      });
      expect(rowBounds.x).toBeCloseTo(aboutBounds!.x, 0);
      expect(rowBounds.width).toBeCloseTo(aboutBounds!.width, 0);
      await expect(members.getByRole("listitem")).toHaveCount(3);
      await page.screenshot({
        path: testInfo.outputPath("joined-members.png"),
      });
      await expectNoHorizontalOverflow(page);
      await activateControl(
        page.getByRole("button", { name: "Back", exact: true })
      );
      await expect(
        information.getByRole("tab", { name: "About", exact: true })
      ).toBeVisible();
    } finally {
      releaseFollowers?.();
    }
  });

  test("keeps Wave information readable and aligned across About REP and Configuration", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    const wave = await sandbox.legacyPrimary("alpha");
    wave.description_drop.moderation = { status: "VISIBLE", can_view: true };
    wave.wave_score = {
      visibility_score: 96,
      quality_score: 95,
      hotness_score: 98,
      rep_sort_score: 85,
    };
    wave.wave_rep = {
      total_rep: 42,
      authenticated_user_contribution: 0,
    };
    const contributor = {
      contribution: 47,
      profile: {
        id: PROFILE,
        handle: "playwright",
        primary_address: "0x0000000000000000000000000000000000000529",
        pfp: null,
      },
    };
    await page.route(`**/waves/${WAVE}/rep/overview**`, (route) =>
      route.fulfill({
        json: {
          total_rep: 42,
          positive_rep: 47,
          negative_rep: -5,
          authenticated_user_contribution: 0,
          contributor_count: 2,
          contributors: { data: [contributor], page: 1, next: false },
        },
      })
    );
    await page.route(`**/waves/${WAVE}/rep/categories**`, (route) =>
      route.fulfill({
        json: {
          data: route.request().url().includes("/contributors")
            ? [contributor]
            : [{ category: "quality", total_rep: 42, contributor_count: 2 }],
          page: 1,
          next: false,
        },
      })
    );
    await page.route(`**/api/profile-logs?**`, (route) =>
      route.fulfill({
        json: {
          data: [
            {
              id: "rep-positive",
              profile_handle: "playwright",
              created_at: new Date(Date.now() - 60_000).toISOString(),
              contents: {
                old_rating: 10,
                new_rating: 31,
                rating_category: "quality",
                change_reason: "USER_EDIT",
              },
            },
            {
              id: "rep-negative",
              profile_handle: null,
              created_at: new Date(Date.now() - 120_000).toISOString(),
              contents: {
                old_rating: 31,
                new_rating: -5,
                rating_category: null,
                change_reason: "LOST_TDH",
              },
            },
          ],
          page: 1,
          next: false,
        },
      })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const information = await openWaveInformation(page);
    await expect(information.getByText(wave.name, { exact: true })).toHaveCSS(
      "font-weight",
      "500"
    );
    const aboutContent = information
      .getByTestId("wave-creation-date")
      .locator("..");
    await aboutContent.scrollIntoViewIfNeeded();
    const contentBounds = await aboutContent.boundingBox();
    expect(contentBounds).not.toBeNull();
    const tabsBounds = await information.getByRole("tablist").boundingBox();
    expect(tabsBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    const statsBounds = await information
      .getByLabel("Wave trust stats", { exact: true })
      .locator(":scope > div")
      .first()
      .boundingBox();
    expect(statsBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    const pinned = information.getByRole("region", {
      name: "Pinned drop",
      exact: true,
    });
    const pinnedAvatar = pinned
      .getByRole("link", { name: /^View .+'s profile$/ })
      .first();
    await expect(pinnedAvatar).toHaveCSS("width", "32px");
    await expect(pinnedAvatar).toHaveCSS("height", "32px");
    const avatarBounds = await pinnedAvatar.boundingBox();
    expect(avatarBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    await expect(
      pinned.getByRole("link", { name: "playwright", exact: true })
    ).toHaveCSS("font-size", "14px");
    await information.screenshot({
      path: testInfo.outputPath("about-compact-pinned-post.png"),
    });
    await activateControl(
      information.getByRole("tab", { name: "REP", exact: true })
    );
    const summary = information.getByRole("region", {
      name: "Wave REP",
      exact: true,
    });
    const categories = information.getByRole("region", {
      name: "Categories",
      exact: true,
    });
    const heading = categories.getByRole("heading", {
      name: "Categories",
      exact: true,
    });
    await expect(heading).toHaveCSS("font-size", "11px");
    await expect(heading).toHaveCSS("font-weight", "600");
    await expect(heading).toHaveCSS("text-transform", "uppercase");
    for (const name of ["Contributors", "Activity"]) {
      await expect(
        information.getByRole("button", { name, exact: true })
      ).toHaveCSS("font-size", "13px");
    }
    const phone = page.viewportSize()!.width < 768;
    const search = categories.getByRole("searchbox", {
      name: "Search Wave REP categories",
    });
    await expect(search).toHaveCSS("font-size", phone ? "16px" : "14px");
    await expect(search).toHaveCSS("height", phone ? "44px" : "40px");
    const quality = categories.getByRole("button", {
      name: /^Show contributors in quality,/,
    });
    await expect(quality).toHaveCSS("min-height", phone ? "52px" : "44px");
    await expect(quality).toHaveCSS("border-radius", "8px");
    await expect(quality.getByText("quality", { exact: true })).toHaveCSS(
      "font-size",
      "14px"
    );
    const searchBounds = await search.boundingBox();
    expect(searchBounds).not.toBeNull();
    expect(searchBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    expect(searchBounds!.width).toBeCloseTo(contentBounds!.width, 0);
    const contributors = information.getByRole("region", {
      name: "All contributors by Wave REP",
      exact: true,
    });
    for (const row of [quality, contributors.getByRole("link").first()]) {
      const rowBounds = await row.boundingBox();
      expect(rowBounds).not.toBeNull();
      expect(rowBounds!.x).toBeCloseTo(searchBounds!.x, 0);
      expect(rowBounds!.width).toBeCloseTo(searchBounds!.width, 0);
    }
    await search.fill("missing");
    await expect(
      categories.getByText("No matching categories", { exact: true })
    ).toBeVisible();
    await search.fill("");
    await quality.press("Space");
    await expect(quality).toBeFocused();
    await expect(quality).toHaveAttribute("aria-pressed", "true");
    await expect(
      information.getByRole("heading", {
        name: "Contributors in quality",
        exact: true,
      })
    ).toBeVisible();
    await categories
      .getByRole("button", { name: /^Show all contributors,/ })
      .press("Enter");
    await quality.focus();
    await expect(quality).not.toHaveCSS("box-shadow", "none");
    const rowAlignment = await quality
      .getByText("quality", { exact: true })
      .evaluate((name) => {
        const sectionHeading = name.closest("section")!.querySelector("h2")!;
        return (
          name.getBoundingClientRect().left -
          sectionHeading.getBoundingClientRect().left
        );
      });
    expect(rowAlignment).toBe(8);
    await expect(summary.getByText("Total", { exact: true })).toHaveCSS(
      "font-size",
      "14px"
    );
    await expect(summary.getByText("0", { exact: true })).toHaveCSS(
      "font-size",
      "13px"
    );
    const total = summary
      .getByText("Total", { exact: true })
      .locator("..")
      .locator("..");
    await expect(total).toHaveCSS("border-radius", "8px");
    await expect(total).toHaveCSS("border-width", "0px");
    await expect(total.getByText("+42", { exact: true })).toHaveCSS(
      "font-size",
      "14px"
    );
    await expect(total.getByText("2 contributors", { exact: true })).toHaveCSS(
      "font-size",
      "13px"
    );
    const totalLayout = await total.evaluate((block) => {
      const [content, count] = Array.from(block.children);
      const [label, value] = Array.from(content!.children);
      return {
        valueBelowLabel:
          value!.getBoundingClientRect().top >=
          label!.getBoundingClientRect().bottom,
        countOnRight:
          count!.getBoundingClientRect().left >
          content!.getBoundingClientRect().right,
      };
    });
    expect(totalLayout).toEqual({ valueBelowLabel: true, countOnRight: true });
    const stats = summary
      .getByText("Your REP", { exact: true })
      .locator("..")
      .locator("..");
    const statAppearance = await stats.evaluate((grid) =>
      Array.from(grid.children).map((tile) => ({
        label: tile.firstElementChild?.textContent?.trim(),
        radius: getComputedStyle(tile).borderRadius,
      }))
    );
    expect(statAppearance).toEqual([
      { label: "Positive", radius: "8px" },
      { label: "Negative", radius: "8px" },
      { label: "Your REP", radius: "8px" },
    ]);
    await information.screenshot({
      path: testInfo.outputPath("rep-contributors.png"),
    });

    // The sidebar's container query must also work below the three-column threshold.
    await summary.evaluate((section) => {
      section.parentElement!.style.width = "272px";
    });
    await expect(stats).toHaveCSS("grid-template-columns", /^\S+$/);
    await information.screenshot({
      path: testInfo.outputPath("rep-narrow-summary.png"),
    });
    await summary.evaluate((section) => {
      section.parentElement!.style.removeProperty("width");
    });
    await expect(stats).toHaveCSS("grid-template-columns", /^\S+ \S+ \S+$/);

    await activateControl(
      information.getByRole("button", { name: "Activity", exact: true })
    );
    const activity = information.getByRole("region", {
      name: "Wave REP activity",
      exact: true,
    });
    const positive = activity
      .getByRole("link", { name: "playwright", exact: true })
      .locator("..")
      .locator("..");
    const activityBounds = await positive.boundingBox();
    expect(activityBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    expect(activityBounds!.width).toBeCloseTo(contentBounds!.width, 0);
    await expect(positive.getByText("+21", { exact: true })).toHaveCSS(
      "font-size",
      "14px"
    );
    await expect(positive.getByText("quality", { exact: true })).toHaveCSS(
      "font-size",
      "12px"
    );
    await expect(positive).toContainText("to");
    await expect(positive.getByText("(+21)", { exact: true })).toHaveCount(0);
    const negative = activity
      .getByText("Unknown", { exact: true })
      .locator("..")
      .locator("..");
    await expect(negative.getByRole("link")).toHaveCount(0);
    await expect(negative.getByText("-36", { exact: true })).toBeVisible();
    await expect(negative.getByText("Lost TDH", { exact: true })).toBeVisible();
    await expect(negative).toHaveCSS("border-bottom-width", "0px");
    const geometry = await positive.evaluate((row) => {
      const [rater, change, ratings, time] = Array.from(row.children).map(
        (child) => child.getBoundingClientRect()
      );
      return {
        firstLine: rater!.top === change!.top,
        secondLine: ratings!.top === time!.top,
        rightEdge: change!.right === time!.right,
      };
    });
    expect(geometry).toEqual({
      firstLine: true,
      secondLine: true,
      rightEdge: true,
    });
    await activity.scrollIntoViewIfNeeded();
    await information.screenshot({
      path: testInfo.outputPath("rep-activity.png"),
    });
    await activateControl(
      information.getByRole("tab", { name: "Configuration", exact: true })
    );
    await expect(
      information.getByRole("heading", { name: "Chat", exact: true })
    ).toBeVisible();
    await expect(
      information.getByRole("heading", { name: "Chat", exact: true })
    ).toHaveCSS("font-size", "11px");
    const configurationInsets = await information
      .getByRole("heading", { level: 2 })
      .evaluateAll((headings) =>
        headings.flatMap((heading) => {
          const section = heading.closest("section");
          // The mobile panel title sits outside the content sections.
          if (!section) return [];
          const block = section.getBoundingClientRect();
          return Array.from(section.children)
            .map((child) => child.getBoundingClientRect())
            .filter((child) => child.width > 0)
            .map((child) => ({
              left: child.left - block.left,
              right: block.right - child.right,
            }));
        })
      );
    expect(configurationInsets.length).toBeGreaterThan(0);
    for (const inset of configurationInsets) {
      expect(inset.left).toBeCloseTo(16, 0);
      expect(inset.right).toBeCloseTo(16, 0);
    }
    const deleteBounds = await information
      .getByRole("button", {
        name: "Delete all my messages from this wave",
        exact: true,
      })
      .boundingBox();
    expect(deleteBounds!.x).toBeCloseTo(contentBounds!.x, 0);
    expect(deleteBounds!.width).toBeCloseTo(contentBounds!.width, 0);
    await information.screenshot({
      path: testInfo.outputPath("configuration-block-padding.png"),
    });
    await expectNoHorizontalOverflow(page);
  });

  test("keeps wave Configuration in the information panel and competition appearance in Settings", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await page.route(`**/waves/${WAVE}/rep/overview**`, (route) =>
      route.fulfill({
        json: {
          total_rep: 42,
          positive_rep: 47,
          negative_rep: -5,
          authenticated_user_contribution: 7,
          contributor_count: 2,
          contributors: { data: [], page: 1, next: false },
        },
      })
    );
    await page.route(`**/waves/${WAVE}/rep/categories**`, (route) =>
      route.fulfill({ json: { data: [], page: 1, next: false } })
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const information = await openWaveInformation(page);
    await expect(
      information.getByRole("tab", { name: "About", exact: true })
    ).toHaveCSS("font-weight", "500");
    for (const name of ["About", "REP", "Configuration"]) {
      const section = information.getByRole("tab", { name, exact: true });
      await expect(section).toHaveCSS("height", "32px");
      await expect(section).toHaveCSS("border-radius", "9999px");
    }
    await activateControl(
      information.getByRole("tab", { name: "REP", exact: true })
    );
    await expect(
      information.getByRole("tab", { name: "REP", exact: true })
    ).toHaveCSS("font-weight", "500");
    for (const value of ["+42", "+7", "+47", "-5"]) {
      await expect(
        information
          .getByRole("region", { name: "Wave REP", exact: true })
          .getByText(value, { exact: true })
      ).toHaveCSS("font-variant-numeric", "normal");
    }
    await activateControl(
      information.getByRole("tab", { name: "Configuration", exact: true })
    );
    await expect(
      information.getByRole("tab", { name: "Configuration", exact: true })
    ).toHaveCSS("font-weight", "500");
    await expect(
      information.getByRole("button", {
        name: "Delete all my messages from this wave",
        exact: true,
      })
    ).toHaveCSS("font-weight", "500");
    await expect(
      information.getByRole("button", { name: "Edit proposal card settings" })
    ).toHaveCount(0);
    await expect(
      information.getByRole("heading", { name: "Chat", exact: true })
    ).toBeVisible();
    await expect(information.getByText("Slow mode", { exact: true })).toHaveCSS(
      "color",
      "rgb(132, 132, 144)"
    );
    await expect(
      information.getByRole("tab", { name: "Voters", exact: true })
    ).toHaveCount(0);
    await expect(
      information.getByRole("tab", { name: "Activity", exact: true })
    ).toHaveCount(0);
    await page.goto(`${ROOT}/alpha?tab=rules`);
    const appearance = page.getByRole("button", {
      name: "Appearance and labels",
      exact: true,
    });
    await activateControl(appearance);
    const full = page.getByRole("radio", { name: /^Full proposal/ });
    const summary = page.getByRole("radio", { name: /^Summary card/ });
    await expect(full).toBeChecked();
    await activateControl(page.getByText("Summary card", { exact: true }));
    await expect(summary).toBeChecked();
    const limit = page.getByRole("spinbutton", {
      name: "Maximum proposal preview characters",
      exact: true,
    });
    await limit.fill("119");
    await expect(limit).toHaveAttribute("aria-invalid", "true");
    await expect(limit).toHaveAccessibleDescription(/120/);
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true })
    ).toBeDisabled();
    await activateControl(
      page.getByRole("button", { name: "Cancel", exact: true })
    );
    await expect(appearance).toHaveAttribute("aria-expanded", "false");
    await activateControl(appearance);
    await expect(full).toBeChecked();
    await expectNoHorizontalOverflow(page);
  });

  for (const legacy of [false, true]) {
    test(`renders a ${legacy ? "legacy" : "native"} single competition in the wave row without a detail shell`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page);
      sandbox.onlyCompetition("alpha");
      if (legacy) await sandbox.legacyPrimary("alpha");
      await page.goto(`${ROOT}/alpha`);
      await expect(
        waveTabStrip(page).getByRole("tab", {
          name: "Leaderboard",
          exact: true,
        })
      ).toBeVisible({ timeout: 30000 });
      await expect(waveTabStrip(page).filter({ visible: true })).toHaveCount(1);
      await expect(
        page.getByRole("main").locator("[data-competition-detail]")
      ).toHaveCount(0);
      await expectWaveSectionOffered(page, "Settings");
      await expectWaveSectionOffered(page, "About", { available: false });
      await selectWaveSection(page, "Settings");
      await expect(page).toHaveURL(/alpha\?tab=rules$/);
      await expect(
        page
          .getByRole("heading", {
            name: "Participation",
            exact: true,
          })
          .first()
      ).toBeVisible();
      if (legacy) {
        await expect(
          waveTabStrip(page).getByRole("tab", { name: "Voters", exact: true })
        ).toHaveCount(0);
      }
      await expect(
        page.getByRole("link", { name: "All decisions", exact: true })
      ).toHaveCount(0);
      await waveTabStrip(page)
        .getByRole("tab", { name: "Chat", exact: true })
        .click();
      await expect(page).toHaveURL(
        new RegExp(`/waves/${WAVE}\\?tab=chat&competition=alpha$`)
      );
      await waveTabStrip(page)
        .getByRole("tab", { name: "Leaderboard", exact: true })
        .click();
      await expect(page).toHaveURL(/alpha\?tab=leaderboard$/);
      await expect(
        page.getByRole("main").locator("[data-competition-detail]")
      ).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(
          `flat-${legacy ? "legacy" : "native"}-single-competition.png`
        ),
        fullPage: true,
      });
    });
  }

  for (const legacy of [false, true]) {
    test(`hides the sole default collection for a non-admin and retains readable ${legacy ? "legacy" : "native"} configuration`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      if (legacy) await sandbox.legacyPrimary("alpha");
      await page.goto(`${ROOT}/alpha?tab=rules`);
      const tabs = waveTabStrip(page).filter({ visible: true });
      await expect(selectedWaveSection(page, "Settings")).toBeVisible({
        timeout: 30000,
      });
      await expectWaveSectionOffered(page, /^Decisions/, { available: false });
      await expectWaveSectionOffered(page, "About", { available: false });
      await expect(
        page
          .getByRole("heading", {
            name: "Participation",
            exact: true,
          })
          .first()
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Edit decision details" })
      ).toHaveCount(0);
      await expect(
        page.getByRole("button", { name: "Pause results", exact: true })
      ).toHaveCount(0);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({
        path: testInfo.outputPath(
          `configuration-${legacy ? "legacy" : "native"}-non-admin.png`
        ),
        fullPage: true,
      });
      await tabs.getByRole("tab", { name: "Chat", exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`tab=chat&competition=alpha$`));
      await selectWaveSection(page, "Settings");
      await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
      await page.goBack();
      await expect(page).toHaveURL(/tab=chat&competition=alpha$/);
      await page.goForward();
      await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
      await page.goto(ROOT);
      await expect(
        page.getByRole("link", { name: /Parallel Alpha/ })
      ).toBeVisible();
      await expectWaveSectionOffered(page, /^Decisions/, { available: false });
    });
  }

  for (const app of [false, true]) {
    test(`recovers the selected Leaderboard after an initial missing wave metadata response (${app ? "app" : "web"})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        app && testInfo.project.name !== "web-mobile-chromium",
        "The native app layout is covered in the mobile project."
      );
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      let waveMissing = true;
      let metadataReads = 0;
      let releaseRecovery!: () => void;
      const recoveryGate = new Promise<void>((resolve) => {
        releaseRecovery = resolve;
      });
      await page.route(`**/api/waves/${WAVE}`, async (route) => {
        metadataReads += 1;
        if (waveMissing)
          return route.fulfill({
            status: 404,
            json: { message: `Wave ${WAVE} not found` },
          });
        await recoveryGate;
        return route.fallback();
      });
      try {
        await page.goto(`${ROOT}/alpha?tab=leaderboard`);
        const unavailable = page
          .getByRole("alert")
          .filter({ hasText: "This decision could not be loaded" });
        const retry = unavailable.getByRole("button", {
          name: "Try again",
          exact: true,
        });
        await expect(unavailable).toBeVisible();
        expect(metadataReads).toBeGreaterThan(0);
        await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
        if (app)
          await expect(
            page.getByRole("button", { name: "Back", exact: true })
          ).toBeVisible();
        const entry = page.getByText("Immutable alpha entry content", {
          exact: true,
        });
        const chat = page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        });
        await expect(entry).toHaveCount(0);
        await expect(chat).toHaveCount(0);
        waveMissing = false;
        // Keep successful metadata pending while late 404 observers settle.
        // The user must retain the selected route and its retry action.
        await page.waitForTimeout(500);
        await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
        await expect(unavailable).toBeVisible();
        await expect(retry).toBeVisible();
        await expect(entry).toHaveCount(0);
        await expect(chat).toHaveCount(0);
        await page.screenshot({
          path: testInfo.outputPath("selected-competition-metadata-error.png"),
        });
        await retry.click();
        releaseRecovery();
        await expect(entry).toBeVisible();
        await expect(unavailable).toHaveCount(0);
        await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
        await expect(
          page.getByRole(app ? "button" : "tab", {
            name: "Leaderboard",
            exact: true,
          })
        ).toHaveAttribute(app ? "aria-current" : "aria-selected", "true");
        await expect(chat).toHaveCount(0);
        await expectWaveSectionOffered(page, /^Decisions/, {
          app,
          available: false,
        });
        expect(sandbox.requests).toEqual([]);
      } finally {
        releaseRecovery();
      }
    });

    test(`ignores a previous ordinary wave's delayed missing metadata after another competition commits (${app ? "app" : "web"})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        app && testInfo.project.name !== "web-mobile-chromium",
        "The native app layout is covered in the mobile project."
      );
      const previousWave = "00000000-0000-4000-8000-000000000536";
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      await page.route(`**/v3/waves/${previousWave}**`, (route) => {
        const path = new URL(route.request().url()).pathname;
        if (path.endsWith("/default-competition"))
          return route.fulfill({
            json: {
              competition_id: null,
              evaluated_at: Date.now(),
              next_refresh_at: null,
            },
          });
        if (path.endsWith("/competitions"))
          return route.fulfill({ json: pageResult([]) });
        return route.fulfill({
          json: {
            id: previousWave,
            name: "Pending ordinary wave",
            legacy_primary_competition_id: null,
            permissions: {
              view: true,
              administer: false,
              create_competition: false,
            },
          },
        });
      });
      const overviewResponse = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${WAVE}/drops`
      );
      expect(overviewResponse.ok()).toBe(true);
      const overview = (await overviewResponse.json()).wave;
      const targetWave = {
        ...overview,
        id: WAVE,
        name: "Selected competition wave",
      };
      await page.route(/\/api\/v2\/waves(?:\/all)?(?:\?|$)/, (route) =>
        route.fulfill({
          json: {
            data: [targetWave],
            page: 1,
            next: false,
            next_cursor: null,
            snapshot_expires_at: Date.now() + 900000,
          },
        })
      );
      await page.route("**/api/v2/official-waves", (route) =>
        route.fulfill({ json: [targetWave] })
      );
      const metadataResponse = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/waves/${WAVE}`
      );
      expect(metadataResponse.ok()).toBe(true);
      const metadata = await metadataResponse.json();
      const ordinaryWave = {
        ...metadata,
        id: previousWave,
        name: "Pending ordinary wave",
        description_drop: {
          ...metadata.description_drop,
          wave: {
            ...metadata.description_drop.wave,
            id: previousWave,
            name: "Pending ordinary wave",
          },
        },
      };
      await page.clock.install();
      let waveMissing = false;
      let metadataPending = false;
      let releaseMissing!: () => void;
      const missingGate = new Promise<void>((resolve) => {
        releaseMissing = resolve;
      });
      await page.route(`**/api/waves/${previousWave}`, async (route) => {
        if (!waveMissing) return route.fulfill({ json: ordinaryWave });
        metadataPending = true;
        await missingGate;
        return route.fulfill({
          status: 404,
          json: { message: `Wave ${previousWave} not found` },
        });
      });
      const committedRoutes: string[] = [];
      const observeRoute = (frame: Frame) => {
        if (frame === page.mainFrame()) committedRoutes.push(page.url());
      };
      try {
        await page.goto(`/waves/${previousWave}`);
        await expect(
          page.getByRole("button", {
            name: "About Pending ordinary wave",
            exact: true,
          })
        ).toBeVisible();
        waveMissing = true;
        // Reconnecting refetches mounted, stale metadata. Unlike a cold
        // ViewContext lookup, this request survives leaving its view.
        await page.clock.fastForward(60_100);
        await page.context().setOffline(true);
        await page.context().setOffline(false);
        await expect.poll(() => metadataPending).toBe(true);
        if (app) {
          await page.getByRole("button", { name: "Back", exact: true }).click();
          await expect(page).toHaveURL(/\/waves$/);
        } else if (testInfo.project.name === "web-mobile-chromium") {
          await page
            .getByRole("button", { name: "Go back", exact: true })
            .click();
          await expect(page).toHaveURL(/\/waves$/);
        }
        await page
          .getByRole("region", {
            name: /All recent waves list|Regular waves list/,
          })
          .getByRole("link")
          .filter({ hasText: targetWave.name })
          .first()
          .click();
        const leaderboard = page.getByRole(app ? "button" : "tab", {
          name: "Leaderboard",
          exact: true,
        });
        await leaderboard.click();
        const selectedUrl = `${ROOT}/alpha?tab=leaderboard`;
        const entry = page.getByText("Immutable alpha entry content", {
          exact: true,
        });
        await expect(page).toHaveURL(selectedUrl);
        await expect(entry).toBeVisible();
        await expect(leaderboard).toHaveAttribute(
          app ? "aria-current" : "aria-selected",
          "true"
        );
        const missingResponse = page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === `/api/waves/${previousWave}` &&
            response.status() === 404
        );
        committedRoutes.push(page.url());
        page.on("framenavigated", observeRoute);
        releaseMissing();
        const response = await missingResponse;
        expect(await response.finished()).toBeNull();
        // Exercise callbacks from the previous wave after the new route is ready.
        await page.waitForTimeout(500);
        await expect(page).toHaveURL(selectedUrl);
        await expect(entry).toBeVisible();
        await expect(leaderboard).toHaveAttribute(
          app ? "aria-current" : "aria-selected",
          "true"
        );
        page.off("framenavigated", observeRoute);
        expect(committedRoutes).toEqual(
          committedRoutes.map(() => new URL(selectedUrl, page.url()).href)
        );
        await writeFile(
          testInfo.outputPath("stale-wave-response-sequence.json"),
          JSON.stringify({
            previousWave,
            selectedUrl,
            responseUrl: response.url(),
            responseStatus: response.status(),
            committedRoutes,
          })
        );
        await expect(
          page.getByRole("region", {
            name: "Wave chat file upload area",
            exact: true,
          })
        ).toHaveCount(0);
        await page.screenshot({
          path: testInfo.outputPath("selected-competition-after-stale-404.png"),
        });
        expect(sandbox.requests).toEqual([]);
      } finally {
        page.off("framenavigated", observeRoute);
        releaseMissing();
      }
    });

    test(`keeps the selected Leaderboard during loading and transient refresh errors, and rejects revoked access (${app ? "app" : "web"})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        app && testInfo.project.name !== "web-mobile-chromium",
        "The native app layout is covered in the mobile project."
      );
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      // Advance the actual query refresh interval without adding a 30-second
      // sleep or loosening the test's timeout.
      await page.clock.install();
      let releaseInitial!: () => void;
      const initialGate = new Promise<void>((resolve) => {
        releaseInitial = resolve;
      });
      let loading = true;
      let refreshStatus = 200;
      await page.route("**/v3/waves/*/competitions/alpha", async (route) => {
        if (loading) await initialGate;
        if (refreshStatus !== 200)
          return route.fulfill({
            status: refreshStatus,
            json: { message: "Selected competition refresh failed" },
          });
        return route.fallback();
      });
      const tabs = app
        ? page.getByRole("navigation", { name: "Wave sections" })
        : waveTabStrip(page).filter({ visible: true });
      const leaderboard = tabs.getByRole(app ? "button" : "tab", {
        name: "Leaderboard",
        exact: true,
      });
      const collection = tabs.getByRole(app ? "button" : "tab", {
        name: /^Decisions(?:\s+\d+\+?)?$/,
      });
      const modes = page.getByRole("tablist", {
        name: "Leaderboard view modes",
      });
      const expectSelectedSection = async () => {
        await expect(leaderboard).toHaveAttribute(
          app ? "aria-current" : "aria-selected",
          "true"
        );
        await expect(collection).toHaveCount(0);
        await expect(
          page.getByRole("region", {
            name: "Wave chat file upload area",
            exact: true,
          })
        ).toHaveCount(0);
        await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
      };
      try {
        await page.goto(`${ROOT}/alpha?tab=leaderboard`);
        await expect(
          page.getByRole("status").filter({ hasText: "Loading decision…" })
        ).toBeVisible({ timeout: 30000 });
        await expectSelectedSection();
        loading = false;
        releaseInitial();
        await expectLegacySectionContent(page, "leaderboard");
        await expectSelectedSection();
        const retainedModes = await modes.elementHandle();
        expect(retainedModes).not.toBeNull();
        const refresh = async (status: number) => {
          refreshStatus = status;
          const response = page.waitForResponse(
            (candidate) =>
              new URL(candidate.url()).pathname ===
                `/api/v3/waves/${WAVE}/competitions/alpha` &&
              candidate.status() === status
          );
          await page.clock.fastForward(30_100);
          await (await response).finished();
        };
        await refresh(503);
        await expectSelectedSection();
        await expect(modes).toBeVisible();
        expect(
          await retainedModes!.evaluate((element) => element.isConnected),
          "A transient refresh failure must retain the mounted Leaderboard"
        ).toBe(true);
        await expect(
          page.getByText(/This decision could not be loaded/)
        ).toHaveCount(0);
        await refresh(403);
        await expectSelectedSection();
        await expect(
          page.getByText(/This decision could not be loaded/)
        ).toBeVisible();
        await expect(modes).toHaveCount(0);
        await expect(
          page.getByText("No drops to show", { exact: true })
        ).toHaveCount(0);
        refreshStatus = 200;
        await page
          .getByRole("button", { name: "Try again", exact: true })
          .click();
        await expectLegacySectionContent(page, "leaderboard");
        await expectSelectedSection();
        await retainedModes!.dispose();
        expect(sandbox.requests).toEqual([]);
        await expectNoHorizontalOverflow(page);
      } finally {
        loading = false;
        releaseInitial();
      }
    });

    test(`keeps settled tabs still during an unchanged competition refresh (${app ? "app" : "web"})`, async ({
      page,
    }, testInfo) => {
      test.skip(
        app && testInfo.project.name !== "web-mobile-chromium",
        "The native app layout is covered in the mobile project."
      );
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.onlyCompetition("alpha");
      sandbox.refreshAtBoundary();
      if (app)
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      let holdRefresh = false;
      let refreshStarted = false;
      let releaseRefresh!: () => void;
      const refreshGate = new Promise<void>((resolve) => {
        releaseRefresh = resolve;
      });
      await page.route("**/v3/waves/**/default-competition", async (route) => {
        if (holdRefresh) {
          refreshStarted = true;
          await refreshGate;
        }
        await route.fallback();
      });
      try {
        await page.goto(`${ROOT}/alpha?tab=rules`);
        const settings = selectedWaveSection(page, "Settings", app);
        await expect(settings).toBeVisible();
        const tabs = (await phoneWaveTabs(page).isVisible())
          ? phoneWaveTabs(page)
          : waveTabStrip(page).filter({ visible: true });
        const collection = tabs.getByRole(app ? "button" : "tab", {
          name: /^Decisions/,
        });
        await expectWaveSectionOffered(page, /^Decisions/, {
          app,
          available: false,
        });
        await expect(collection).toHaveCount(0);
        await expect(settings).toBeVisible();
        await tabs.screenshot({
          path: testInfo.outputPath("tabs-before-refresh.png"),
        });
        const before = await settings.boundingBox();
        expect(before).not.toBeNull();
        // Observe the whole refresh, not only its endpoints, so a brief extra tab fails.
        const monitor = await tabs.evaluateHandle((element) => {
          const labels = () =>
            Array.from(
              element.querySelectorAll('button, [role="tab"]'),
              (item) => item.textContent?.trim()
            )
              .filter(Boolean)
              .join("|");
          const initial = labels();
          const changes: string[] = [];
          const observer = new MutationObserver(() => {
            const current = labels();
            if (current !== initial) changes.push(current);
          });
          observer.observe(element, {
            childList: true,
            subtree: true,
            characterData: true,
          });
          return { observer, changes };
        });
        holdRefresh = true;
        await expect.poll(() => refreshStarted, { timeout: 10000 }).toBe(true);
        await expect(collection).toHaveCount(0);
        await tabs.screenshot({
          path: testInfo.outputPath("tabs-during-refresh.png"),
        });
        expect((await settings.boundingBox())?.x).toBeCloseTo(before!.x, 0);
        const response = page.waitForResponse(
          "**/v3/waves/**/default-competition"
        );
        holdRefresh = false;
        releaseRefresh();
        await response;
        await tabs.screenshot({
          path: testInfo.outputPath("tabs-after-refresh.png"),
        });
        await expect(collection).toHaveCount(0);
        expect((await settings.boundingBox())?.x).toBeCloseTo(before!.x, 0);
        expect(
          await monitor.evaluate(({ observer, changes }) => {
            observer.disconnect();
            return changes;
          })
        ).toEqual([]);
        await monitor.dispose();
        expect(sandbox.requests).toEqual([]);
      } finally {
        holdRefresh = false;
        releaseRefresh();
      }
    });
  }

  for (const phase of ["COMPLETED", "UPCOMING"]) {
    test(`retains the collection for a non-admin with an active default plus ${phase}`, async ({
      page,
    }) => {
      const sandbox = await installCompetitionApi(page, false, false);
      sandbox.setPhase("beta", phase);
      await page.goto(`${ROOT}/alpha`);
      await expectWaveSectionOffered(page, /^Decisions/);
      await selectWaveSection(page, /^Decisions/);
      await expect(page).toHaveURL(ROOT);
      await selectCompetitionFilter(page, "All");
      await expect(
        page.getByRole("link", { name: /Parallel Beta/ })
      ).toBeVisible();
    });
  }

  test("hides the sole native default collection in the app and resolves Configuration links", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "web-mobile-chromium");
    const sandbox = await installCompetitionApi(page, false, false);
    sandbox.onlyCompetition("alpha");
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    const navigation = page.getByRole("navigation", { name: "Wave sections" });
    await page.goto(`/waves/${WAVE}?tab=chat`);
    await expect(
      navigation.getByRole("button", { name: "Chat", exact: true })
    ).toHaveAttribute("aria-current", "true");
    await selectWaveSection(page, "Settings", true);
    await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
    await page.goto(`/waves/${WAVE}?tab=configuration&competition=alpha`);
    await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
    await expect(
      navigation.getByRole("button", { name: "Settings", exact: true })
    ).toHaveAttribute("aria-current", "true");
    await expectWaveSectionOffered(page, /^Decisions/, {
      app: true,
      available: false,
    });
    await expectWaveSectionOffered(page, "About", {
      app: true,
      available: false,
    });
    await expect(
      page.getByRole("heading", { name: "Participation", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Edit decision details" })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({
      path: testInfo.outputPath("configuration-native-non-admin-app.png"),
      fullPage: true,
    });
  });

  for (const legacy of [false, true]) {
    test(`keeps visible app tabs still when selecting Settings and Votes (${legacy ? "legacy" : "native"})`, async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "web-mobile-chromium");
      // Match the server fixture's admin identity, keeping the create control stable.
      const sandbox = await installCompetitionApi(page);
      sandbox.onlyCompetition("alpha");
      if (legacy) await sandbox.legacyPrimary("alpha");
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
      await page.goto(`${ROOT}/alpha?tab=rules`);
      const navigation = page.getByRole("navigation", {
        name: "Wave sections",
      });
      const row = phoneWaveTabs(page);
      const settings = phoneWaveMore(page);
      const votes = row.getByRole("button", { name: "Votes", exact: true });
      await expect(settings).toHaveText("Settings");
      await expect(settings).toHaveAttribute("aria-current", "true");
      const initialVotes = await votes.boundingBox();
      const initialMore = await settings.boundingBox();
      const initialScroll = await row.evaluate((element) => element.scrollLeft);
      if (!initialVotes || !initialMore) throw new Error("Missing phone tabs");

      await page.touchscreen.tap(
        initialVotes.x + initialVotes.width / 2,
        initialVotes.y + initialVotes.height / 2
      );
      await expect(votes).toHaveAttribute("aria-current", "true");
      await expect(settings).toHaveText("More");
      await selectWaveSection(page, "Settings", true);
      await expect(settings).toHaveAttribute("aria-current", "true");
      expect((await votes.boundingBox())?.x).toBeCloseTo(initialVotes.x, 0);
      expect((await settings.boundingBox())?.x).toBeCloseTo(initialMore.x, 0);
      expect(await row.evaluate((element) => element.scrollLeft)).toBe(
        initialScroll
      );
      await expectNoHorizontalOverflow(page);
      await navigation.screenshot({
        path: testInfo.outputPath("stable-app-tab-row.png"),
      });
    });
  }

  test("retains sole legacy Configuration in the app on a wave URL without a competition selection", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "web-mobile-chromium");
    const sandbox = await installCompetitionApi(page, false, false);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    await page.goto(`/waves/${WAVE}?tab=chat`);
    const navigation = page.getByRole("navigation", { name: "Wave sections" });
    await expectWaveSectionOffered(page, /^Decisions/, {
      app: true,
      available: false,
    });
    await selectWaveSection(page, "Settings", true);
    const configuration = navigation.getByRole("button", {
      name: "Settings",
      exact: true,
    });
    await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
    await expect(configuration).toHaveAttribute("aria-current", "true");
    await expect(
      page.getByRole("heading", { name: "Participation", exact: true }).first()
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Pause results", exact: true })
    ).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL(`/waves/${WAVE}?tab=chat`);
    await expectWaveSectionOffered(page, "Settings", { app: true });
    await expectNoHorizontalOverflow(page);
  });

  test("keeps legacy flat app sections synchronized on click and reload", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "web-mobile-chromium");
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    await page.goto(`${ROOT}/alpha`);
    const navigation = page.getByRole("navigation", { name: "Wave sections" });
    await expect(
      navigation.getByRole("button", { name: "Leaderboard", exact: true })
    ).toHaveAttribute("aria-current", "true", { timeout: 30000 });
    for (const [label, tab] of [
      ["Winners", "decisions"],
      ["Votes", "votes"],
      ["Settings", "rules"],
      ["Leaderboard", "leaderboard"],
    ] as const) {
      const button = navigation.getByRole("button", {
        name: label,
        exact: true,
      });
      await selectWaveSection(page, label, true);
      await expect(page).toHaveURL(`${ROOT}/alpha?tab=${tab}`);
      await expect(button).toHaveAttribute("aria-current", "true");
      await expectLegacySectionContent(page, tab);
      await page.reload();
      await expect(button).toHaveAttribute("aria-current", "true");
      await expectLegacySectionContent(page, tab);
      await expect(page.getByRole("tabpanel")).toHaveCount(
        tab === "votes" ? 1 : 0
      );
      await expect(
        page.getByRole("region", {
          name: "Local Composer Sandbox Wave",
          exact: true,
        })
      ).toBeVisible();
    }
    await page.goBack();
    await expect(page).toHaveURL(`${ROOT}/alpha?tab=rules`);
    await expectLegacySectionContent(page, "rules");
    await page.goForward();
    await expect(page).toHaveURL(`${ROOT}/alpha?tab=leaderboard`);
    await expectLegacySectionContent(page, "leaderboard");
    await navigation.getByRole("button", { name: "Chat", exact: true }).click();
    await expect(page).toHaveURL(
      new RegExp(`/waves/${WAVE}\\?tab=chat&competition=alpha$`)
    );
    await expect(
      navigation.getByRole("button", { name: "Chat", exact: true })
    ).toHaveAttribute("aria-current", "true");
  });

  test("renders ended legacy submissions and sends retired Outcome links to Settings", async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "web-mobile-chromium");
    const sandbox = await installCompetitionApi(page);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha", true);
    sandbox.setCompetition("alpha", {
      presentation: [
        { data_key: "wave_display.outcomes.visible", data_value: "false" },
      ],
    });
    await page.route(
      `**/api/v3/waves/${WAVE}/competitions/alpha/leaderboard*`,
      (route) => route.fulfill({ json: pageResult([]) })
    );
    await page.route(`**/api/v2/waves/${WAVE}/metadata`, (route) =>
      route.fulfill({
        json: [
          {
            id: 1,
            data_key: "wave_display.outcomes.visible",
            data_value: "false",
          },
        ],
      })
    );
    await installSurfaceSimulation(
      page.context(),
      "capacitor-ios-sim",
      testInfo.project.use.baseURL
    );
    await page.goto(`${ROOT}/alpha?tab=leaderboard`);
    const navigation = page.getByRole("navigation", { name: "Wave sections" });
    const submissions = navigation.getByRole("button", {
      name: "Submissions",
      exact: true,
    });
    await expect(submissions).toHaveAttribute("aria-current", "true", {
      timeout: 30000,
    });
    await expect(
      page.getByText("No submissions to show.", { exact: true })
    ).toBeVisible();
    await expect(
      navigation.getByRole("button", { name: "Outcome", exact: true })
    ).toHaveCount(0);
    await page.reload();
    await expect(submissions).toHaveAttribute("aria-current", "true");
    await expect(
      page.getByText("No submissions to show.", { exact: true })
    ).toBeVisible();
    await page.goto(`${ROOT}/alpha?tab=outcomes`);
    await expect(
      navigation.getByRole("button", { name: "Settings", exact: true })
    ).toHaveAttribute("aria-current", "true");
    await expect(
      page.getByRole("heading", { name: "Participation", exact: true }).first()
    ).toBeVisible();
    await expect(
      navigation.getByRole("button", { name: "Outcome", exact: true })
    ).toHaveCount(0);
    await expect(
      page.getByText("Nothing to show yet.", { exact: true })
    ).toHaveCount(0);
  });

  test("waits for competition navigation before exposing legacy leaderboard controls", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    // Compile the destination on the local dev server before holding navigation.
    const destination = await page.request.get(
      `/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`
    );
    expect(destination.ok()).toBe(true);
    let releaseNavigation!: () => void;
    const pendingNavigation = new Promise<void>((resolve) => {
      releaseNavigation = resolve;
    });
    let navigationRequested!: () => void;
    const navigationRequest = new Promise<void>((resolve) => {
      navigationRequested = resolve;
    });
    await page.route(
      `**/waves/${MEMES_WAVE}/decisions/alpha?**`,
      async (route) => {
        navigationRequested();
        await pendingNavigation;
        await route.fallback();
      }
    );
    try {
      const defaultResponse = page.waitForResponse(
        (response) =>
          response.url().endsWith("/default-competition") && response.ok()
      );
      await page.goto(`/waves/${MEMES_WAVE}`);
      await defaultResponse;
      await expect(
        waveTabStrip(page).getByRole("tab", { name: "Chat", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await expect(
        page.getByRole("region", {
          name: "Wave chat file upload area",
          exact: true,
        })
      ).toBeVisible();
      await waveTabStrip(page)
        .getByRole("tab", { name: "Leaderboard", exact: true })
        .click();
      await navigationRequest;
      await expect(
        page.getByRole("tablist", { name: "Leaderboard view modes" })
      ).toHaveCount(0);
      await expect(page).toHaveURL(new RegExp(`/waves/${MEMES_WAVE}$`));
      releaseNavigation();
      await expect(page).toHaveURL(
        new RegExp(`/waves/${MEMES_WAVE}/decisions/alpha\\?tab=leaderboard$`),
        { timeout: 30000 }
      );
      await expect(
        page.getByRole("tablist", { name: "Leaderboard view modes" })
      ).toBeVisible();
      await selectLegacyNewestSort(
        page,
        testInfo.project.name === "web-mobile-chromium"
      );
      expect(sandbox.requests).toEqual([]);
    } finally {
      releaseNavigation();
    }
  });

  for (const proposalCard of [false, true]) {
    test(`keeps winner chat reply actions reachable for ${proposalCard ? "proposal" : "standard"} cards`, async ({
      page,
      baseURL,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page);
      sandbox.onlyCompetition("alpha");
      const presentation = proposalCard
        ? [
            {
              id: 1,
              data_key: "wave_display.proposals.card_recipe",
              data_value:
                '{"version":1,"layout":"summary","excerpt_max_characters":420,"show_media_thumbnail":false}',
            },
          ]
        : [];
      sandbox.setCompetition("alpha", { presentation });
      await page.route(`**/api/v2/waves/${WAVE}/metadata`, (route) =>
        route.fulfill({ json: presentation })
      );
      await page.route("**/api/waves/*/curations**", (route) =>
        route.fulfill({ json: [] })
      );
      await page.route("**/api/drops/*/curations**", (route) =>
        route.fulfill({ json: [] })
      );
      const response = await page.request.get(
        `${getSandboxApiOrigin(baseURL)}/api/v2/waves/${WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = await response.json();
      const winner = {
        ...fixture.drops[0],
        drop_type: "SUBMISSION",
        title: "Winner hover menu regression",
        content: "Winner card reply and reaction actions remain available.",
        media: [],
        submission_context: {
          status: "WINNER",
          has_metadata: false,
          won_at: 2000,
          voting: {
            is_open: false,
            total_votes_given: 123,
            current_calculated_vote: 123,
            predicted_final_vote: 123,
            voters_count: 0,
            place: 1,
          },
        },
      };
      await page.route(`**/api/v2/waves/${WAVE}/drops?*`, (route) =>
        route.fulfill({ json: { ...fixture, drops: [winner] } })
      );
      await page.goto(`/waves/${WAVE}?tab=chat&competition=alpha`);
      const title = page.getByText(winner.title, { exact: true });
      await expect(title).toBeVisible({ timeout: 30000 });
      const row = page
        .getByRole("tabpanel")
        .locator(".tw-group")
        .filter({ has: title });
      await expect(row.getByTestId("proposal-card-context-label")).toHaveCount(
        proposalCard ? 1 : 0
      );
      const isMobile = testInfo.project.name === "web-mobile-chromium";
      const reply = page.getByRole("button", {
        name: isMobile ? "Reply" : "Reply to drop",
        exact: true,
      });
      if (isMobile) {
        await longPressMessage(page, row);
      } else {
        await row.hover();
        await expect(
          row.getByRole("button", { name: "React with Thumbs up", exact: true })
        ).toBeVisible();
        // Visibility alone does not catch an ancestor clipping the button.
        await reply.click({ trial: true });
        await page.mouse.move(0, 0);
        await reply.focus();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await expect(reply).toBeFocused();
      }
      await testInfo.attach("winner-chat-actions", {
        body: await page.screenshot(),
        contentType: "image/png",
      });
      await reply.click();
      await expect(
        page.getByRole("button", { name: "Cancel reply", exact: true })
      ).toBeVisible();
      await expectNoHorizontalOverflow(page);
      expect(sandbox.requests).toEqual([]);
    });
  }

  for (const waveId of [MEMES_WAVE, WAVE]) {
    test(`renders winners without legacy drop or metadata loading in ${waveId === WAVE ? "QUORUM approval" : "Main Stage"}`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(page, false, true, waveId);
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      if (waveId === WAVE) {
        sandbox.setCompetition("alpha", {
          type: "APPROVE",
          capabilities: ["QUORUM"],
        });
      }
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${waveId}/drops`
      );
      const fixture = await response.json();
      const winner = {
        id: "entry-alpha",
        wave_id: waveId,
        competition_id: "alpha",
        drop_id: entryDropId("alpha"),
        submitter: { id: PROFILE, handle: "playwright", pfp: null },
        status: "WINNER",
        config_version: 1,
        submitted_at: 1,
        won_at: 2000,
        decision_id: "winner-decision",
        rank: 1,
      };
      const isMainStage = waveId === MEMES_WAVE;
      const rating = isMainStage ? 1_272_035_497_118 : 123;
      const title = isMainStage
        ? "Direct native winner with a long artwork title that wraps on a phone"
        : "Direct native winner";
      await page.route(
        `**/v3/waves/${waveId}/competitions/alpha/winners*`,
        (route) => {
          expect(
            new URL(route.request().url()).searchParams.get("include")
          ).toBe("cards");
          return route.fulfill({
            json: {
              ...pageResult([winner]),
              cards: [
                {
                  entry: winner,
                  awards: [],
                  metadata: [
                    { data_key: "Artist", data_value: "Direct artist" },
                  ],
                  vote_summary: {
                    rating,
                    realtime_rating: rating,
                    rating_prediction: rating,
                    user_vote: 1,
                    rank: 1,
                    raters_count: 11,
                    top_raters: Array.from({ length: 5 }, (_, index) => ({
                      profile: {
                        ...fixture.drops[0].author,
                        id: `winner-voter-${index}`,
                        handle: `voter${index}`,
                        pfp: null,
                      },
                      rating: 1,
                    })),
                  },
                  drop: {
                    ...fixture.drops[0],
                    id: winner.drop_id,
                    title,
                    media: isMainStage
                      ? [
                          {
                            url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aS5cAAAAASUVORK5CYII=",
                            mime_type: "image/png",
                          },
                        ]
                      : [],
                    submission_context: {
                      status: "WINNER",
                      meme_card_id: isMainStage ? 1 : null,
                      voting: {
                        is_open: false,
                        total_votes_given: rating,
                        current_calculated_vote: rating,
                        predicted_final_vote: rating,
                        voters_count: 2,
                        place: 1,
                      },
                    },
                  },
                },
              ],
            },
          });
        }
      );
      let legacyReads = 0;
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route(
        (url) =>
          url.pathname === "/api/v2/drops" ||
          /^\/api\/v2\/drops\/[^/]+(?:\/metadata)?$/.test(url.pathname),
        async (route) => {
          legacyReads += 1;
          await gate;
          return route.fallback();
        }
      );
      try {
        await page.goto(`/waves/${waveId}/decisions/alpha?tab=decisions`);
        if (isMainStage) {
          const artworkTitle = page
            .getByRole("heading", {
              name: title,
              exact: true,
            })
            .first();
          await expect(artworkTitle).toBeVisible();
          await expect(artworkTitle).toHaveCSS("font-weight", "600");
          const voteTotal = page
            .getByRole("main")
            .locator('[data-wave-typography="preserve"].tw-tabular-nums')
            .filter({ hasText: "1,272,035,497,118" });
          await expect(voteTotal).toHaveCSS("font-weight", "600");
          await expect(voteTotal).toHaveCSS(
            "font-variant-numeric",
            "tabular-nums"
          );

          const card = page.getByTestId("memes-winner-card").filter({
            has: artworkTitle,
          });
          const artwork = card.getByTestId("memes-winner-artwork");
          const author = card.getByRole("link", {
            name: fixture.drops[0].author.handle,
            exact: true,
          });
          const mintLink = card.getByRole("link", { name: "The Memes #1" });
          const votersGroup = card.getByTestId("memes-winner-voters");
          const voters = votersGroup.getByRole("button", {
            name: "View voters and vote log for 11 voters",
            exact: true,
          });
          await expect(mintLink).toHaveAttribute("href", "/the-memes/1");
          await expect(voters).toBeVisible();
          await expectWinnerCardFocus(card, title);
          const widths =
            testInfo.project.name === "web-mobile-chromium"
              ? [360, 390, 640, 767, 768]
              : [1440];
          for (const width of widths) {
            await page.setViewportSize({ width, height: 1000 });
            await expect(artwork).toHaveCSS("height", "384px");
            const artworkBox = (await artwork.boundingBox())!;
            const titleBox = (await artworkTitle.boundingBox())!;
            const authorBox = (await author.boundingBox())!;
            const rail = page.getByTestId("winners-timeline-rail");
            if (width < 768) {
              await expect(rail).toBeHidden();
              expect(titleBox.y).toBeGreaterThan(
                artworkBox.y + artworkBox.height
              );
              expect(authorBox.y).toBeGreaterThan(titleBox.y + titleBox.height);
            } else {
              await expect(rail).toBeVisible();
              expect(titleBox.y).toBeGreaterThan(authorBox.y);
              expect(artworkBox.y).toBeGreaterThan(
                titleBox.y + titleBox.height
              );
            }
            if (width === 360) {
              const totalBox = (await voteTotal.boundingBox())!;
              const votersGroupBox = (await votersGroup.boundingBox())!;
              expect(votersGroupBox.y).toBeGreaterThan(
                totalBox.y + totalBox.height
              );
              expect(votersGroupBox.x).toBeCloseTo(totalBox.x, 0);
            }
            await expectNoHorizontalOverflow(page);
          }
        }
        if (waveId === WAVE) {
          const voters = page.getByRole("button", {
            name: "View voters and vote log for 11 voters",
            exact: true,
          });
          await expect(voters).toBeVisible();
          const card = page
            .getByRole("tabpanel")
            .locator(".tw-group.tw-cursor-pointer")
            .filter({ has: voters });
          await expect(card).toHaveCount(1);
          await expectWinnerCardFocus(card, title);
          const widths =
            testInfo.project.name === "web-mobile-chromium"
              ? [320, 440]
              : [1440];
          for (const width of widths) {
            await page.setViewportSize({ width, height: 1000 });
            // Document overflow alone misses content clipped by the scroll container.
            await expect
              .poll(() =>
                card.evaluate((element) => {
                  const bounds = element.getBoundingClientRect();
                  return Array.from(
                    element.querySelectorAll("a, button, span")
                  ).every((child) => {
                    const rect = child.getBoundingClientRect();
                    return (
                      rect.width === 0 ||
                      (rect.left >= bounds.left - 1 &&
                        rect.right <= bounds.right + 1)
                    );
                  });
                })
              )
              .toBe(true);
            await testInfo.attach(`winner-vote-wrapping-${width}`, {
              body: await card.screenshot(),
              contentType: "image/png",
            });
          }
        }
        expect(legacyReads).toBe(0);
        await expectNoHorizontalOverflow(page);
        expect(sandbox.requests).toEqual([]);
      } finally {
        release();
      }
    });
  }

  for (const variant of ["empty", "populated", "text-only"] as const) {
    test(`validates the live native leaderboard contract with ${variant} data`, async ({
      page,
    }, testInfo) => {
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      if (testInfo.project.name === "web-mobile-chromium")
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = await response.json();
      fixture.wave.id = MEMES_WAVE;
      const artworkId = "00000000-0000-4000-8000-000000009529";
      const drops =
        variant !== "empty"
          ? [
              {
                ...fixture.drops[0],
                id: entryDropId("alpha"),
                title: "Text entry before artwork",
                drop_type: "SUBMISSION",
                media: [],
              },
              {
                ...fixture.drops[0],
                id: artworkId,
                title:
                  variant === "populated"
                    ? "Native response artwork"
                    : "Another native text entry",
                drop_type: "SUBMISSION",
                media:
                  variant === "populated"
                    ? [
                        {
                          url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/live-native-contract.png",
                          mime_type: "image/png",
                        },
                      ]
                    : [],
              },
            ]
          : [];
      await page.route(
        /https:\/\/d3lqz0a4bldqgf\.cloudfront\.net\/drops\/(?:[^?]*\/)?live-native-contract\.png(?:\?.*)?$/,
        (route) =>
          route.fulfill({
            contentType: "image/png",
            path: "public/test-wave-icon.png",
          })
      );
      await installArtworkCompetitionResources(
        page,
        MEMES_WAVE,
        fixture.wave,
        () => drops
      );
      let releaseHydration = () => {};
      let heldDrops = 0;
      if (variant === "text-only") {
        const hydrationReady = new Promise<void>((resolve) => {
          releaseHydration = resolve;
        });
        await page.route(
          (url) =>
            url.pathname === "/api/v2/drops" ||
            /^\/api\/v2\/drops\/[^/]+$/.test(url.pathname),
          async (route) => {
            heldDrops += 1;
            await hydrationReady;
            return route.fallback();
          }
        );
      }
      const observed = observeNativeLeaderboard(page, MEMES_WAVE);
      try {
        await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`);
        const { competition: selected, data } =
          await observed.originalLeaderboard();
        expect(data.data).toHaveLength(variant === "empty" ? 0 : 2);
        await expectNativeLeaderboardReady(page, variant === "empty");
        await expectNativeLeaderboardArtwork(
          page,
          selected,
          data,
          observed.reads
        );
        if (variant === "text-only") {
          // Native list cards must render while the legacy readers remain stalled.
          expect(heldDrops).toBe(0);
        }
        if (variant !== "empty") {
          const card = page
            .getByRole("list", { name: "Leaderboard drops", exact: true })
            .locator(`[data-leaderboard-drop-id="${artworkId}"]`)
            .locator(`[data-competition-entry="entry-${artworkId}"]`);
          await expect(card).toContainText(
            variant === "populated"
              ? "Native response artwork"
              : "Another native text entry"
          );
          if (variant === "populated")
            await expect(
              page
                .getByRole("list", {
                  name: "Leaderboard drops",
                  exact: true,
                })
                .locator(`[data-leaderboard-drop-id="${artworkId}"]`)
                .locator(`[data-competition-entry="entry-${artworkId}"]`)
                .locator('img[alt="Media content"]')
            ).toBeVisible();
        }
        expect(sandbox.requests).toEqual([]);
        await expectNoHorizontalOverflow(page);
      } finally {
        releaseHydration();
        observed.dispose();
      }
    });
  }

  for (const surface of ["web", "ios", "android"] as const) {
    test(`keeps Main Stage submission details and voting reachable on ${surface}`, async ({
      page,
      browserName,
      baseURL,
    }, testInfo) => {
      const isPhone = testInfo.project.use.hasTouch === true;
      test.skip(
        !isPhone && surface !== "web",
        "Native simulations use phone widths."
      );
      if (isPhone) {
        await page.setViewportSize({
          width: surface === "android" ? 360 : 390,
          height: 780,
        });
      }
      if (surface !== "web") {
        await installSurfaceSimulation(
          page.context(),
          `capacitor-${surface}-sim`,
          testInfo.project.use.baseURL
        );
      }
      const bottomInset =
        surface === "ios" && browserName === "chromium" ? 34 : 0;
      if (bottomInset) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Emulation.setSafeAreaInsetsOverride", {
          insets: { top: 59, bottom: bottomInset },
        });
      }
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      const currentVote = surface === "web" ? 0 : 25;
      sandbox.setVote("alpha", currentVote);
      await sandbox.legacyPrimary("alpha");
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = await response.json();
      const author = {
        ...fixture.drops[0].author,
        handle: "submission-artist",
        pfp: null,
      };
      const title = "Main Stage submission layout";
      const description = "A line of the artwork description.";
      const metadata = [
        {
          data_key: "description",
          data_value: Array.from({ length: 14 }, () => description).join("\n"),
        },
        {
          data_key: "commentary",
          data_value: Array.from(
            { length: 35 },
            (_, index) => `Artwork commentary paragraph ${index + 1}.`
          ).join("\n"),
        },
      ];
      const imageUrl = new URL("/test-wave-icon.png", baseURL).href;
      const artwork = {
        ...fixture.drops[0],
        author,
        id: entryDropId("alpha"),
        drop_type: "SUBMISSION",
        title,
        content: "",
        media: [
          {
            url: imageUrl,
            mime_type: "image/png",
          },
        ],
        priority_metadata: metadata,
        submission_context: {
          status: "ACTIVE",
          has_metadata: true,
          voting: {
            is_open: true,
            total_votes_given: 1234567890,
            current_calculated_vote: 1234567890,
            predicted_final_vote: 2345678901,
            voters_count: 1,
            place: 1,
            context_profile_context: {
              can_vote: true,
              min: 0,
              max: 1000,
              current: currentVote,
            },
          },
        },
      };
      await installArtworkCompetitionResources(
        page,
        MEMES_WAVE,
        { ...fixture.wave, id: MEMES_WAVE },
        () => [artwork]
      );
      await page.route(`**/api/v2/drops/${artwork.id}/metadata`, (route) =>
        route.fulfill({ json: metadata })
      );
      await page.goto(
        `/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard&drop=${artwork.id}`,
        { waitUntil: "domcontentloaded" }
      );
      await dismissNextDevTools(page);
      const overlay = page
        .getByRole("button", { name: "Close panel", exact: true })
        .locator("xpath=ancestor::*[@data-video-viewport]");
      const heading = overlay.getByRole("heading", {
        name: title,
        exact: true,
      });
      const artist = overlay
        .getByRole("link", { name: /submission-artist/ })
        .first();
      const inlineCard = overlay.getByTestId("main-stage-inline-vote");
      const inlineTotal = inlineCard.getByText("TDH Total", { exact: true });
      const action = currentVote ? "Edit vote" : "Vote";
      const inlineVote = inlineCard.getByRole("button", {
        name: action,
        exact: true,
      });
      const body = overlay.getByText(description, { exact: false });
      const sticky = overlay.getByTestId("main-stage-sticky-vote");
      await expect(heading).toBeVisible({
        timeout: LOCAL_SANDBOX_NAVIGATION_TIMEOUT_MS,
      });
      await expect(body).toBeVisible();
      await expect(inlineVote).toBeVisible();
      await expect(inlineVote).toHaveCSS("height", "40px");
      const expectSavedAmount = async (container: Locator) => {
        const label = container.getByText("Your votes:", { exact: true });
        if (currentVote) {
          await expect(
            container.getByText("Your votes:", { exact: true }).locator("..")
          ).toHaveText(`Your votes: ${currentVote} TDH`);
        } else {
          await expect(label).toHaveCount(0);
          await expect(container.getByText("25", { exact: true })).toHaveCount(
            0
          );
        }
      };
      await expectSavedAmount(inlineCard);
      await expect(inlineVote).toHaveCSS(
        "background-color",
        "rgb(236, 236, 238)"
      );
      await expect(sticky).toBeHidden();
      // The phone apps label the file action "Save or share" after the share
      // panel it opens, and a Capacitor project simulates the app on the web
      // surface too. The voters export reads "Save or share" there as well, so
      // the label is found inside the file action, named after its file.
      const showsAppLabels =
        surface !== "web" ||
        isCapacitorSimulationProject(testInfo.project.name);
      const fileActionLabel = showsAppLabels
        ? overlay
            .getByRole("button", {
              name: new RegExp(
                `^Save or share ${title}(?: for .+)? by @${author.handle}\\.png$`
              ),
            })
            .getByText(NATIVE_DOWNLOAD_CONTROL_NAME, { exact: true })
        : overlay.getByText("Download", { exact: true });
      for (const label of [
        overlay.getByText("Top voters", { exact: true }),
        overlay.getByText("View voters", { exact: true }),
        overlay.getByText("Activity log", { exact: true }),
        fileActionLabel,
      ]) {
        await expect(label).toHaveCSS("color", "rgba(206, 207, 212, 0.8)");
      }
      await expect(overlay.getByText("Media Type:", { exact: true })).toHaveCSS(
        "color",
        "rgb(132, 132, 144)"
      );

      const expectedOrder = isPhone
        ? [heading, artist, inlineTotal, body]
        : [inlineTotal, heading, body, artist];
      const positions = await Promise.all(
        expectedOrder.map((element) =>
          element.evaluate((node) => node.getBoundingClientRect().top)
        )
      );
      expect(positions).toEqual([...positions].sort((a, b) => a - b));

      const descriptionToggle = overlay.getByRole("button", {
        name: /^(Read more|Show less)$/,
      });
      if (!isPhone) {
        await expect(descriptionToggle).toBeHidden();
        await expect(
          overlay.getByText("TDH Total", { exact: true })
        ).toHaveCount(1);
        return;
      }

      await expect(descriptionToggle).toBeVisible();
      await expect(descriptionToggle).toHaveText("Read more");
      await expect(descriptionToggle).toHaveAttribute("aria-expanded", "false");
      const descriptionHeight = () =>
        body.evaluate(
          (node) => node.parentElement!.getBoundingClientRect().height
        );
      const clampedHeight = await descriptionHeight();
      await descriptionToggle.tap();
      await expect(descriptionToggle).toHaveText("Show less");
      await expect(descriptionToggle).toHaveAttribute("aria-expanded", "true");
      await expect.poll(descriptionHeight).toBeGreaterThan(clampedHeight);
      await descriptionToggle.tap();
      await expect(descriptionToggle).toHaveText("Read more");
      await expect(descriptionToggle).toHaveAttribute("aria-expanded", "false");

      const stickyVote = sticky.getByRole("button", {
        name: action,
        exact: true,
      });
      const scrollToBottom = () =>
        heading.evaluate((node) => {
          const scroller = node.closest("[data-single-drop-scroll]")!;
          scroller.scrollTop = scroller.scrollHeight;
        });
      await expect(stickyVote).toBeHidden();
      await scrollToBottom();
      await expect(stickyVote).toBeInViewport();
      await expect(stickyVote).toHaveCSS("height", "44px");
      await sticky.screenshot({
        path: testInfo.outputPath("sticky-vote.png"),
        style: "nextjs-portal { visibility: hidden; }",
        scale: "css",
      });
      await expectSavedAmount(sticky);
      await expect(sticky).toContainText("1,234,567,890");
      await expect(sticky).toContainText("2,345,678,901");
      await expect(sticky).toContainText("TDH Total");
      await expect
        .poll(() =>
          sticky.evaluate((node) =>
            Math.abs(
              node.getBoundingClientRect().bottom -
                node
                  .closest("[data-single-drop-scroll]")!
                  .getBoundingClientRect().bottom
            )
          )
        )
        .toBeLessThan(1);
      await scrollToBottom();
      const fileType = overlay.getByText("Media Type:", { exact: true });
      const barTop = () =>
        sticky.evaluate((node) => node.getBoundingClientRect().top);
      await expect
        .poll(
          async () =>
            (await barTop()) -
            (await fileType.evaluate(
              (node) => node.getBoundingClientRect().bottom
            ))
        )
        .toBeGreaterThan(0);
      if (bottomInset) {
        await expect
          .poll(() =>
            stickyVote.evaluate((button) => {
              const bar = button.closest(
                '[data-testid="main-stage-sticky-vote"]'
              )!;
              return (
                bar.getBoundingClientRect().bottom -
                button.getBoundingClientRect().bottom
              );
            })
          )
          .toBeGreaterThanOrEqual(bottomInset);
      }
      await stickyVote.tap();
      const voteSheet = page.getByRole("dialog", {
        name: "Vote for this artwork",
      });
      const voteHeading = voteSheet.getByRole("heading", {
        name: "Vote for this artwork",
      });
      await expect(voteHeading).toBeVisible();
      await expect(voteSheet.getByRole("slider")).toHaveAttribute(
        "aria-valuetext",
        `${currentVote} TDH`
      );
      await voteSheet
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await expect(voteHeading).toBeHidden();

      await inlineVote.evaluate((node) =>
        node.scrollIntoView({ block: "center" })
      );
      await expect(stickyVote).toBeHidden();
      await inlineVote.tap();
      await expect(voteHeading).toBeVisible();
      await expect(voteSheet.getByRole("slider")).toHaveAttribute(
        "aria-valuetext",
        `${currentVote} TDH`
      );
      expect(sandbox.requests).toEqual([]);
      await expectNoHorizontalOverflow(page);
      if (surface === "android") {
        await voteSheet
          .getByRole("button", { name: "Close", exact: true })
          .tap();
        await page.setViewportSize({ width: 320, height: 780 });
        await page.evaluate(() => {
          Object.defineProperty(navigator, "languages", {
            configurable: true,
            value: ["de-DE"],
          });
          globalThis.dispatchEvent(new Event("languagechange"));
        });
        const germanVote = page
          .getByTestId("main-stage-inline-vote")
          .getByRole("button", { name: "Stimme ändern", exact: true });
        await expect(germanVote).toBeVisible();
        await expect(page.getByTestId("main-stage-inline-vote")).toContainText(
          "Deine Stimmen: 25 TDH"
        );
        await germanVote.scrollIntoViewIfNeeded();
        await expectNoHorizontalOverflow(page);
        await page.screenshot({
          path: testInfo.outputPath("vote-de.png"),
          animations: "disabled",
        });
      }
    });
  }

  test("hides empty personal submissions and previews saved Main Stage artwork", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, false, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    const artwork = {
      ...fixture.drops[0],
      id: entryDropId("alpha"),
      drop_type: "SUBMISSION",
      title: "Sample artwork — An Alteration",
      content: "",
      media: [
        {
          url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/personal-submission-preview.png",
          mime_type: "image/png",
        },
      ],
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        is_additional_action_promised: true,
        voting: {
          is_open: true,
          total_votes_given: 1250,
          current_calculated_vote: 1250,
          predicted_final_vote: 1250,
          voters_count: 3,
          place: 1,
          context_profile_context: { can_vote: false, current: 0 },
        },
      },
    };
    await page.route(
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/**personal-submission-preview.png",
      (route) =>
        route.fulfill({
          contentType: "image/png",
          path: "public/artwork-documentation/examples/an-alteration.png",
        })
    );
    const resources = await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () => [artwork]
    );
    let hasEntry = false;
    let failRead = false;
    let personalReads = 0;
    await page.route(
      `**/v3/waves/${MEMES_WAVE}/competitions/alpha/entries?**`,
      (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.get("submitter") !== PROFILE)
          return route.fallback();
        personalReads += 1;
        if (failRead)
          return route.fulfill({
            status: 503,
            json: { message: "Temporary personal entries failure" },
          });
        return route.fulfill({
          json: pageResult(hasEntry ? [resources.entry(artwork.id)] : []),
        });
      }
    );
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    await expect.poll(() => personalReads).toBeGreaterThan(0);
    const trigger = page.getByRole("button", {
      name: "My submissions",
      exact: true,
    });
    await expect(trigger).toHaveCount(0);
    failRead = true;
    await page.reload();
    await trigger.click();
    const dialog = page.getByRole("dialog", {
      name: "My submissions",
      exact: true,
    });
    await expect(dialog.getByRole("alert")).toContainText(
      "Couldn’t load submissions."
    );
    await expect(
      dialog.getByText("You haven’t submitted an entry to this decision yet.")
    ).toHaveCount(0);
    failRead = false;
    hasEntry = true;
    await dialog.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      dialog.getByText(artwork.title, { exact: true })
    ).toBeVisible();
    const close = dialog.getByRole("button", {
      name: "Close my submissions",
      exact: true,
    });
    const closeBox = await close.boundingBox();
    expect(closeBox).not.toBeNull();
    expect(closeBox!.width).toBe(44);
    expect(closeBox!.height).toBe(44);
    await expectNoHorizontalOverflow(page);
    await testInfo.attach("my-submissions-with-artwork", {
      body: await page.screenshot({
        path: testInfo.outputPath("my-submissions-with-artwork.png"),
      }),
      contentType: "image/png",
    });
    await close.click();
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    expect(sandbox.requests).toHaveLength(0);
    if (testInfo.project.use.hasTouch) {
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
      await page.reload();
      await dismissNextDevTools(page);
      await trigger.click();
      await expect(
        dialog.getByText(artwork.title, { exact: true })
      ).toBeVisible();
      await verifyNativePreviewKeyboard(
        page,
        dialog,
        page
          .getByRole("main", { includeHidden: true })
          .locator("[data-competition-entry]")
          .first(),
        close,
        testInfo,
        "my-submissions-preview"
      );
      await expect(trigger).toBeFocused();
      expect(sandbox.requests).toHaveLength(0);
    }
  });

  test("filters Additional Action across pages, views, retries and narrow layouts", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    let artwork = Array.from({ length: 111 }, (_, index) => ({
      ...fixture.drops[0],
      id: `00000000-0000-4000-8000-${String(index + 8000).padStart(12, "0")}`,
      serial_no: index + 8000,
      drop_type: "SUBMISSION",
      title: `${index < 51 ? "Ordinary" : "Promised"} artwork ${index}`,
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        is_additional_action_promised: index >= 51,
        voting: {
          is_open: true,
          total_votes_given: 100,
          current_calculated_vote: 100,
          predicted_final_vote: 100,
          voters_count: 1,
          place: index + 1,
          context_profile_context: { can_vote: false, current: 0 },
        },
      },
    }));
    const reads: URL[] = [];
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () => artwork,
      (url) => reads.push(url)
    );
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    const toggle = page.getByRole("checkbox", {
      name: "Additional Action",
      exact: true,
    });
    const list = page.getByRole("list", {
      name: "Leaderboard drops",
      exact: true,
    });
    await expect(toggle).not.toBeChecked();
    await expect(list).toContainText("Ordinary artwork 0");
    // Clicking the label is the complete interaction, including on touch screens.
    await page
      .getByRole("checkbox", { name: "Additional Action", exact: true })
      .locator("..")
      .getByText("Additional Action", { exact: true })
      .click();
    await expect(toggle).toBeChecked();
    await expect(list).toContainText("Promised artwork 51");
    await expect(list).not.toContainText("Ordinary artwork");
    const scroller = page
      .getByRole("list", { name: "Leaderboard drops", exact: true })
      .locator('xpath=ancestor::div[contains(@class,"tw-overflow-y-auto")][1]');
    await scroller.evaluate((element) =>
      element.scrollTo({ top: element.scrollHeight, behavior: "instant" })
    );
    await page
      .getByRole("button", { name: "Load more drops", exact: true })
      .click();
    await expect
      .poll(() =>
        reads.some(
          (url) =>
            url.searchParams.get("cursor") === "50" &&
            url.searchParams.get("is_additional_action_promised") === "true"
        )
      )
      .toBe(true);
    await expect(list.getByRole("listitem").first()).toHaveAttribute(
      "aria-setsize",
      "60"
    );
    await scroller.evaluate((element) =>
      element.scrollTo({ top: 0, behavior: "instant" })
    );
    if (testInfo.project.name === "web-desktop-chromium") {
      await expect(
        page.getByRole("tab", { name: "Current Vote", exact: true })
      ).toHaveAttribute("aria-selected", "true");
      await page.getByRole("tab", { name: "Newest", exact: true }).click();
    } else {
      await page
        .getByRole("button", { name: "Sort: Current Vote", exact: true })
        .click();
      await page.getByRole("menuitem", { name: "Newest", exact: true }).click();
    }
    await expect
      .poll(() => reads.at(-1)?.searchParams.get("sort"))
      .toBe("submitted_at");
    await expect(toggle).toBeChecked();
    for (const width of testInfo.project.name === "web-desktop-chromium"
      ? [1440, 1024, 390, 320]
      : [390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      await scroller.evaluate((element) =>
        element.scrollTo({ top: 0, behavior: "instant" })
      );
      const navigationTab = await page
        .getByRole("tab", { name: "Leaderboard", exact: true })
        .boundingBox();
      const timeline = await page
        .getByRole("button", { name: "Toggle results timeline", exact: true })
        .boundingBox();
      expect(navigationTab).not.toBeNull();
      expect(timeline).not.toBeNull();
      const countdown = page
        .getByRole("button", { name: "Toggle results timeline", exact: true })
        .locator('span[aria-hidden="true"]')
        .filter({ hasText: /\d/ });
      await expect(countdown).toHaveCount(1);
      await expect(countdown).toHaveCSS("font-variant-numeric", "normal");
      // The page already supplies the gap below navigation; do not double it.
      const timelineGap =
        timeline!.y - (navigationTab!.y + navigationTab!.height);
      expect(timelineGap).toBeGreaterThanOrEqual(16);
      expect(timelineGap).toBeLessThanOrEqual(20);
      if (width >= 1024) {
        await expect(
          page.getByRole("tablist", { name: "Sort options", exact: true })
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Current Vote", exact: true })
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Hot", exact: true })
        ).toBeVisible();
        await expect(
          page.getByRole("tab", { name: "Newest", exact: true })
        ).toHaveAttribute("aria-selected", "true");
      } else {
        await expect(
          page.getByRole("button", { name: "Sort: Newest", exact: true })
        ).toHaveCSS("height", "32px");
      }
      for (const name of width >= 1024
        ? ["Leaderboard view modes", "Sort options"]
        : ["Leaderboard view modes"]) {
        await expect(
          page.getByRole("tablist", { name, exact: true })
        ).toHaveCSS("height", "38px");
        await expect(
          page
            .getByRole("tablist", { name, exact: true })
            .getByRole("tab")
            .first()
        ).toHaveCSS("height", "32px");
        if (name === "Sort options") {
          await expect(
            page
              .getByRole("tablist", { name, exact: true })
              .getByRole("tab")
              .first()
          ).toHaveCSS("font-size", "13px");
        }
      }
      for (const view of ["List view", "Grid view"]) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        await expect(toggle).toBeChecked();
        await expect(list).not.toContainText("Ordinary artwork");
        await expectNoHorizontalOverflow(page);
        await expect(
          page
            .getByRole("checkbox", { name: "Additional Action", exact: true })
            .locator("..")
        ).toBeInViewport({ ratio: 1 });
        expect(
          (await page
            .getByRole("checkbox", { name: "Additional Action", exact: true })
            .locator("..")
            .boundingBox())!.height
        ).toBe(width >= 1024 ? 38 : 32);
      }
      await testInfo.attach(`additional-action-${width}px`, {
        body: await page.screenshot(),
        contentType: "image/png",
      });
    }
    await toggle.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(toggle).toBeFocused();
    await expect(
      page
        .getByRole("checkbox", { name: "Additional Action", exact: true })
        .locator("..")
    ).toHaveCSS("outline-style", "solid");
    await page.keyboard.press("Space");
    await expect(toggle).not.toBeChecked();
    await expect(list).toContainText("Ordinary artwork");
    await expect(
      page.getByRole("button", { name: "Sort: Newest", exact: true })
    ).toBeVisible();

    // A fresh filtered request fails; all-results cards must not masquerade as filtered results.
    await page.reload();
    let fail = true;
    await page.route(
      `**/api/v3/waves/${MEMES_WAVE}/competitions/alpha/leaderboard*`,
      (route) => {
        if (
          fail &&
          new URL(route.request().url()).searchParams.has(
            "is_additional_action_promised"
          )
        )
          return route.fulfill({
            status: 503,
            json: { error: "Temporarily unavailable" },
          });
        return route.fallback();
      }
    );
    await page
      .getByRole("checkbox", { name: "Additional Action", exact: true })
      .locator("..")
      .click();
    await expect(
      page.getByRole("alert").filter({ hasText: "Couldn’t load submissions." })
    ).toBeVisible();
    await expect(list).toHaveCount(0);
    fail = false;
    artwork = artwork.filter(
      (drop) => !drop.submission_context.is_additional_action_promised
    );
    await page.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(
      page.getByText("No submissions marked Additional Action.", {
        exact: true,
      })
    ).toBeVisible();
    await page
      .getByRole("checkbox", { name: "Additional Action", exact: true })
      .locator("..")
      .click();
    await expect(list).toContainText("Ordinary artwork");

    // A late response from an abandoned filtered request cannot replace all results.
    await page.reload();
    let releaseLate!: () => void;
    const lateResponse = new Promise<void>((resolve) => {
      releaseLate = resolve;
    });
    let held = false;
    let completed = false;
    await page.route(
      `**/api/v3/waves/${MEMES_WAVE}/competitions/alpha/leaderboard*`,
      async (route) => {
        if (
          !new URL(route.request().url()).searchParams.has(
            "is_additional_action_promised"
          )
        )
          return route.fallback();
        held = true;
        await lateResponse;
        await route.fulfill({
          json: { data: [], cards: [], has_more: false, next_cursor: null },
        });
        completed = true;
      }
    );
    try {
      await page
        .getByRole("checkbox", { name: "Additional Action", exact: true })
        .locator("..")
        .click();
      await expect.poll(() => held).toBe(true);
      await page
        .getByRole("checkbox", { name: "Additional Action", exact: true })
        .locator("..")
        .click();
      await expect(list).toContainText("Ordinary artwork");
    } finally {
      releaseLate();
    }
    await expect.poll(() => completed).toBe(true);
    await expect(toggle).not.toBeChecked();
    await expect(list).toContainText("Ordinary artwork");
  });

  test("keeps Additional Action tooltips above cards and inside the viewport", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    expect(response.ok()).toBe(true);
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    // One promised action and one ordinary submission prove conditional visibility.
    const artwork = ["alpha", "beta"].map((id, index) => ({
      ...fixture.drops[0],
      id: entryDropId(id),
      drop_type: "SUBMISSION",
      title: `Tooltip artwork ${index + 1}`,
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        is_additional_action_promised: index === 0,
        voting: {
          is_open: true,
          total_votes_given: 100,
          current_calculated_vote: 100,
          predicted_final_vote: 100,
          voters_count: 1,
          place: index + 1,
          context_profile_context: { can_vote: false, current: 0 },
        },
      },
    }));
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () => artwork
    );
    const url = `/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`;
    const isNativeApp = testInfo.project.name === "web-mobile-chromium";
    if (isNativeApp) {
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    }
    await page.goto(url);
    await dismissNextDevTools(page);
    await expectNativeLeaderboardReady(page, false);
    const widths =
      testInfo.project.name === "web-desktop-chromium" ? [1440, 390] : [390];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      for (const view of ["Grid view", "List view"]) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        const badge = page
          .getByRole("list", { name: "Leaderboard drops", exact: true })
          .getByText("Additional Action", { exact: true });
        await expect(badge).toHaveCount(1);
        await expect
          .poll(() => badge.evaluate((element) => element.tagName))
          .toBe(isNativeApp ? "SPAN" : "BUTTON");
        await badge.hover();
        const tooltip = page.getByRole("tooltip").filter({
          hasText:
            "The creator marked this submission as promising an extra action",
        });
        await expect(tooltip).toBeVisible();
        await expect(tooltip).toBeInViewport({ ratio: 1 });
        await expect
          .poll(() =>
            tooltip.evaluate((element) => {
              const box = element.getBoundingClientRect();
              return box.left >= 0 && box.right <= window.innerWidth;
            })
          )
          .toBe(true);
        await expect
          .poll(() =>
            tooltip.evaluate((element) => {
              const box = element.getBoundingClientRect();
              const previous = element.style.pointerEvents;
              // Include the tooltip in hit testing to detect neighboring cards painting over it.
              element.style.pointerEvents = "auto";
              const unobscured = [0.1, 0.5, 0.9].every((fraction) => {
                const hit = document.elementFromPoint(
                  box.left + box.width * fraction,
                  box.top + box.height / 2
                );
                return hit !== null && element.contains(hit);
              });
              element.style.pointerEvents = previous;
              return unobscured;
            })
          )
          .toBe(true);
        // Native touch cards own the focus target in both grid and list views.
        if (!isNativeApp) {
          await badge.click();
          await expect(page).toHaveURL(url);
          await badge.press("Escape");
          await expect(tooltip).toBeHidden();
          await expect(badge).toBeFocused();
        } else {
          await page.keyboard.press("Escape");
          await expect(tooltip).toBeHidden();
        }
      }
    }
    expect(sandbox.requests).toEqual([]);
  });

  test("aligns Main Stage gallery footers and keeps full titles and totals", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setVote("alpha", 69);
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    const items = [
      { title: "Short", current: 369, projected: 1690, saved: 69 },
      {
        title:
          "A deliberately long artwork title that remains readable on every line of the grid card",
        current: 9_876_543_210_987,
        projected: 8_765_432_109_876,
        saved: 123_456_789,
      },
      { title: "Zero votes", current: 0, projected: 0, saved: 0 },
      { title: "Saved vote", current: 10, projected: 10, saved: 1 },
    ];
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () =>
        items.map((item, index) => ({
          ...fixture.drops[0],
          id:
            index === 0
              ? entryDropId("alpha")
              : `00000000-0000-4000-8000-${String(9700 + index).padStart(12, "0")}`,
          title: item.title,
          drop_type: "SUBMISSION",
          submission_context: {
            status: "ACTIVE",
            has_metadata: false,
            voting: {
              is_open: true,
              total_votes_given: item.current,
              current_calculated_vote: item.current,
              predicted_final_vote: item.projected,
              voters_count: item.saved ? 114 : 1,
              place: index + 1,
              context_profile_context: {
                can_vote: true,
                min: 0,
                max: 200_000_000,
                current: item.saved,
              },
            },
          },
        }))
    );
    const mobile = testInfo.project.name === "web-mobile-chromium";
    await page.setViewportSize({ width: mobile ? 360 : 1680, height: 900 });
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    const entries = page
      .getByRole("list", { name: "Leaderboard drops", exact: true })
      .locator("[data-competition-entry]");
    const small = entries.filter({
      has: page.getByRole("heading", { name: "Short", exact: true }),
    });
    const large = entries.filter({
      has: page.getByRole("heading", { name: items[1]!.title, exact: true }),
    });
    await expect(small).toBeVisible({ timeout: 30_000 });
    await expect(large).toBeVisible();
    const savedVote = small.getByRole("button", {
      name: "You: 69 TDH Edit vote",
      exact: true,
    });
    const voters = small.getByRole("button", {
      name: "View voters and vote log for 114 voters",
    });
    await expect(savedVote).toBeVisible();
    await expect(
      savedVote.getByText("You: 69 TDH", { exact: true })
    ).toHaveText("You: 69 TDH");
    const largeButton = large.getByRole("button", {
      name: "You: 123,456,789 TDH Edit vote",
      exact: true,
    });
    const largeAmount = largeButton.getByText("You: 123,456,789 TDH", {
      exact: true,
    });
    await expect(largeAmount).toHaveText("You: 123,456,789 TDH");
    await expect(entries.getByText("Your votes:", { exact: true })).toHaveCount(
      0
    );
    const widths = mobile ? [360, 390] : [1680, 1240, 1100];
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect(async () => {
        const [smallCard, largeCard, smallVote, largeVote] = await Promise.all([
          small.evaluate((entry) => {
            const { y, height } =
              entry.firstElementChild!.getBoundingClientRect();
            return { y, height };
          }),
          large.evaluate((entry) => {
            const { y, height } =
              entry.firstElementChild!.getBoundingClientRect();
            return { y, height };
          }),
          savedVote.boundingBox(),
          largeButton.boundingBox(),
        ]);
        expect(smallCard?.y).toBeCloseTo(largeCard!.y, 0);
        expect(smallCard?.height).toBeCloseTo(largeCard!.height, 0);
        expect(smallVote?.y).toBeCloseTo(largeVote!.y, 0);
        expect(largeVote?.height).toBe(mobile ? 44 : 36);
        const zero = entries.filter({ hasText: "Zero votes" });
        const zeroButton = zero.getByRole("button", {
          name: "Vote",
          exact: true,
        });
        await expect(
          zero.getByText("Your votes:", { exact: true })
        ).toHaveCount(0);
        const zeroBox = (await zero.boundingBox())!;
        const neighbor =
          Math.abs(zeroBox.y - smallCard.y) < 1
            ? small
            : entries.filter({ hasText: "Saved vote" });
        const neighborBox = (await neighbor.boundingBox())!;
        expect(zeroBox.y).toBeCloseTo(neighborBox.y, 0);
        expect((await zeroButton.boundingBox())!.y).toBeCloseTo(
          (await neighbor
            .getByRole("button", { name: /^You: .* TDH Edit vote$/ })
            .boundingBox())!.y,
          0
        );
        if (!mobile) {
          const voterBox = (await voters.boundingBox())!;
          expect(voterBox.x + voterBox.width).toBeLessThanOrEqual(smallVote!.x);
          expect(voterBox.y + voterBox.height / 2).toBeCloseTo(
            smallVote!.y + smallVote!.height / 2,
            0
          );
        }
      }).toPass({ timeout: 10_000 });
      const amount = largeAmount.getByText("123,456,789", { exact: true });
      await expect(amount).toBeVisible();
      await expect(largeAmount).toHaveCSS(
        "font-variant-numeric",
        "tabular-nums"
      );
      expect(
        await amount.evaluate((number) => number.getClientRects().length)
      ).toBe(1);
      expect(
        await largeAmount.evaluate(
          (line) => line.scrollWidth <= line.clientWidth
        )
      ).toBe(true);
      const amountBox = (await largeAmount.boundingBox())!;
      const buttonBox = (await largeButton.boundingBox())!;
      expect(amountBox.y).toBeGreaterThanOrEqual(buttonBox.y);
      expect(amountBox.y + amountBox.height).toBeLessThanOrEqual(
        buttonBox.y + buttonBox.height
      );
      expect(amountBox.x).toBeGreaterThanOrEqual(buttonBox.x);
      expect(amountBox.x + amountBox.width).toBeLessThanOrEqual(
        buttonBox.x + buttonBox.width
      );
      const current = small.getByText("369", { exact: true });
      const projected = small.getByText("1,690", { exact: true });
      const [currentBox, projectedBox] = await Promise.all([
        current.boundingBox(),
        projected.boundingBox(),
      ]);
      expect(currentBox!.y + currentBox!.height / 2).toBeCloseTo(
        projectedBox!.y + projectedBox!.height / 2,
        0
      );
      const largeCurrent = large.getByText("9,876,543,210,987", {
        exact: true,
      });
      const largeProjected = large.getByText("8,765,432,109,876", {
        exact: true,
      });
      await expect(largeCurrent).toHaveCSS("white-space", "nowrap");
      await expect(largeProjected).toHaveCSS("white-space", "nowrap");
      if (mobile)
        expect((await largeProjected.boundingBox())!.y).toBeGreaterThan(
          (await largeCurrent.boundingBox())!.y
        );
      await expectNoHorizontalOverflow(page);
    }
    await expect(
      entries.filter({ hasText: "Zero votes" }).getByText("0", { exact: true })
    ).toBeVisible();
    await expect(
      entries
        .filter({ hasText: "Zero votes" })
        .getByRole("button", { name: "Vote", exact: true })
    ).toBeVisible();
    await savedVote.focus();
    await expect(savedVote).toBeFocused();
    await savedVote.press("Enter");
    await expect(
      page
        .getByRole("dialog", { name: "Vote for this artwork" })
        .getByRole("button", { name: "Vote +69 TDH", exact: true })
    ).toBeVisible();
    expect(sandbox.requests).toEqual([]);
  });

  test("orders Main Stage by checkpoint projection and retains it after reload", async ({
    page,
  }, testInfo) => {
    const sandbox = await installCompetitionApi(page, false, true, MEMES_WAVE);
    sandbox.onlyCompetition("alpha");
    await sandbox.legacyPrimary("alpha");
    sandbox.setCompetition("alpha", {
      decisions: {
        ...competition("alpha", "Main Stage").decisions,
        strategy: {
          first_decision_time: 1,
          subsequent_decisions: [86400000],
          is_rolling: true,
        } as never,
        time_lock_ms: 60000,
      },
    });
    const response = await page.request.get(
      `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
    );
    const fixture = await response.json();
    fixture.wave.id = MEMES_WAVE;
    const artworks = [
      {
        id: entryDropId("alpha"),
        title: "Late votes",
        raw: 100,
        current: 10,
        projected: 50,
      },
      {
        id: entryDropId("beta"),
        title: "Earlier votes",
        raw: 70,
        current: 41,
        projected: 69,
      },
    ].map((item) => ({
      ...fixture.drops[0],
      id: item.id,
      title: item.title,
      drop_type: "SUBMISSION",
      submission_context: {
        status: "ACTIVE",
        has_metadata: false,
        voting: {
          is_open: true,
          total_votes_given: item.raw,
          current_calculated_vote: item.current,
          predicted_final_vote: item.projected,
          voters_count: 1,
          place: 1,
        },
      },
    }));
    let projected = false;
    const sorts: string[] = [];
    await installArtworkCompetitionResources(
      page,
      MEMES_WAVE,
      fixture.wave,
      () => (projected ? [...artworks].reverse() : artworks),
      (url) => {
        const sort = url.searchParams.get("sort") ?? "rating";
        sorts.push(sort);
        projected = sort === "decision_rating";
      },
      (drop) => (drop.id === entryDropId("alpha") ? 30 : 23)
    );
    await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
    await dismissNextDevTools(page);
    const entries = page
      .getByRole("list", { name: "Leaderboard drops" })
      .locator("[data-competition-entry]");
    await expect(entries.first()).toHaveAttribute(
      "data-competition-entry",
      "entry-alpha",
      { timeout: 30000 }
    );
    await expect(entries.first()).toContainText("30th");
    const mobile = testInfo.project.name === "web-mobile-chromium";
    if (mobile) {
      await page
        .getByRole("button", { name: "Sort: Current Vote", exact: true })
        .click();
    }
    const option = page.getByRole(mobile ? "menuitem" : "tab", {
      name: "Projected Vote",
      exact: true,
    });
    await expect(option).toBeVisible();
    await option.click();
    await expect.poll(() => sorts.at(-1)).toBe("decision_rating");
    await expect(entries.first()).toHaveAttribute(
      "data-competition-entry",
      `entry-${entryDropId("beta")}`
    );
    await expect(entries.first()).toContainText("Earlier votes");
    await expect(entries.first()).toContainText("1st");
    await expect(entries.nth(1)).toContainText("2nd");
    await expect(entries.first()).not.toContainText("23rd");
    await page.reload();
    await expect(entries.first()).toHaveAttribute(
      "data-competition-entry",
      `entry-${entryDropId("beta")}`
    );
    await expect(entries.first()).toContainText("1st");
    await page.getByRole("tab", { name: "List view", exact: true }).click();
    await expect(entries.first()).toContainText("Earlier votes");
    await expect(entries.first()).toContainText("1st");
    await expect(entries.nth(1)).toContainText("2nd");
    expect(sorts).toContain("rating");
    expect(sandbox.requests).toEqual([]);
  });

  for (const surface of ["web", "app"] as const) {
    test(`animates a video submission's GIF preview image on the Main Stage leaderboard on ${surface}`, async ({
      page,
      baseURL,
    }, testInfo) => {
      test.skip(
        surface === "app" && testInfo.project.name !== "web-mobile-chromium",
        "The app simulation uses the mobile viewport."
      );
      if (surface === "app") {
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          baseURL
        );
      }
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      const response = await page.request.get(
        `${getSandboxApiOrigin(baseURL)}/api/v2/waves/${MEMES_WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = (await response.json()) as {
        wave: ApiWaveOverview;
        drops: ApiDropV2[];
      };
      const mediaRoot =
        "https://d3lqz0a4bldqgf.cloudfront.net/drops/leaderboard-gif-fixture/";
      const original = `${mediaRoot}preview.gif`;
      const artwork = {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        drop_type: ApiDropMainType.Submission,
        title: "Leaderboard GIF preview",
        media: [{ url: `${mediaRoot}artwork.mp4`, mime_type: "video/mp4" }],
        priority_metadata: [
          {
            data_key: "additional_media",
            data_value: JSON.stringify({ preview_image: original }),
          },
        ],
      };
      await installArtworkCompetitionResources(
        page,
        MEMES_WAVE,
        { ...fixture.wave, id: MEMES_WAVE },
        () => [artwork]
      );
      await page.route(`${mediaRoot}**/preview.gif`, (route) => {
        const url = route.request().url();
        if (url === original) {
          return route.fulfill({
            contentType: "image/gif",
            path: "tests/media/fixtures/animation.gif",
          });
        }
        if (url.includes("_gifv2/")) {
          return route.fulfill({
            status: 422,
            json: { code: "DECODED_IMAGE_TOO_LARGE" },
          });
        }
        return route.fulfill({
          contentType: "image/png",
          path: "public/test-wave-icon.png",
        });
      });
      await page.route(`${mediaRoot}artwork.mp4`, (route) =>
        route.fulfill({
          contentType: "video/mp4",
          path: "tests/media/fixtures/portrait.mp4",
        })
      );
      await page.goto(`/waves/${MEMES_WAVE}/decisions/alpha?tab=leaderboard`);
      await dismissNextDevTools(page);
      for (const view of ["Grid view", "List view"]) {
        await page.getByRole("tab", { name: view, exact: true }).click();
        await page
          .getByRole("listitem")
          .getByText(artwork.title, { exact: true })
          .scrollIntoViewIfNeeded();
        if (view === "List view" && surface === "web") {
          await expect(
            page
              .getByRole("listitem")
              .filter({ hasText: artwork.title })
              .locator("video")
          ).toBeVisible();
          continue;
        }
        const image = page
          .getByRole("listitem")
          .filter({ hasText: artwork.title })
          .locator(`img[src="${original}"]`);
        await expect(image).toBeVisible();
        await expect
          .poll(() =>
            image.evaluate((element: HTMLImageElement) => element.naturalWidth)
          )
          .toBeGreaterThan(0);
        const firstFrame = await image.screenshot();
        await expect.poll(() => image.screenshot()).not.toEqual(firstFrame);
      }
      expect(sandbox.requests).toEqual([]);
    });
  }

  for (const surface of ["web", "app"] as const) {
    test(`preserves populated legacy Main Stage artwork in ${surface} views`, async ({
      page,
    }, testInfo) => {
      test.skip(
        surface === "app" && testInfo.project.name !== "web-mobile-chromium",
        "The app simulation uses the mobile viewport."
      );
      const sandbox = await installCompetitionApi(
        page,
        false,
        true,
        MEMES_WAVE
      );
      sandbox.onlyCompetition("alpha");
      await sandbox.legacyPrimary("alpha");
      if (surface === "app") {
        await installSurfaceSimulation(
          page.context(),
          "capacitor-ios-sim",
          testInfo.project.use.baseURL
        );
      }
      const response = await page.request.get(
        `${getSandboxApiOrigin(process.env["PLAYWRIGHT_BASE_URL"])}/api/v2/waves/${MEMES_WAVE}/drops`
      );
      expect(response.ok()).toBe(true);
      const fixture = await response.json();
      fixture.wave.id = MEMES_WAVE;
      const sorts: string[] = [];
      const artwork = {
        ...fixture.drops[0],
        id: entryDropId("alpha"),
        drop_type: "SUBMISSION",
        title: "Legacy Main Stage artwork",
        content: "Existing artwork preserved on the legacy leaderboard.",
        media: [
          {
            url: "https://d3lqz0a4bldqgf.cloudfront.net/drops/legacy-main-stage.png",
            mime_type: "image/png",
          },
        ],
        submission_context: {
          status: "ACTIVE",
          has_metadata: false,
          voting: {
            is_open: true,
            total_votes_given: 100,
            current_calculated_vote: 100,
            predicted_final_vote: 120,
            voters_count: 1,
            place: 1,
            context_profile_context: {
              can_vote: true,
              min: -1000,
              max: 1000,
              current: 100,
            },
          },
        },
      };
      await page.route(
        "https://d3lqz0a4bldqgf.cloudfront.net/drops/**/legacy-main-stage.png",
        (route) =>
          route.fulfill({
            contentType: "image/png",
            path: "public/test-wave-icon.png",
          })
      );
      await page.route(
        "https://d3lqz0a4bldqgf.cloudfront.net/drops/legacy-main-stage.png",
        (route) =>
          route.fulfill({
            contentType: "image/png",
            path: "public/test-wave-icon.png",
          })
      );
      await installArtworkCompetitionResources(
        page,
        MEMES_WAVE,
        fixture.wave,
        () => [artwork],
        (url) => {
          sorts.push(url.searchParams.get("sort") ?? "");
        }
      );
      const root = `/waves/${MEMES_WAVE}/decisions/alpha`;
      await page.goto(`/waves/${MEMES_WAVE}?tab=leaderboard`);
      await expect(page).toHaveURL(`${root}?tab=leaderboard&default=1`, {
        timeout: 30000,
      });
      await dismissNextDevTools(page);
      const sections =
        surface === "app"
          ? page
              .getByRole("navigation", { name: "Wave sections" })
              .getByRole("button", {
                name: /^(Chat|Leaderboard|Winners|Votes)$/,
              })
          : waveTabStrip(page).getByRole("tab", {
              name: /^(Chat|Leaderboard|Winners|Votes)$/,
            });
      await expect(sections).toHaveText([
        "Chat",
        "Leaderboard",
        "Winners",
        "Votes",
      ]);
      await expect(sections.filter({ hasText: /^Chat$/ })).toHaveCSS(
        "color",
        "rgba(206, 207, 212, 0.8)"
      );
      await expect(sections.filter({ hasText: /^Leaderboard$/ })).toHaveCSS(
        "color",
        "rgb(239, 239, 241)"
      );
      const modes = page.getByRole("tablist", {
        name: "Leaderboard view modes",
      });
      const expectArtwork = async (view: "grid" | "list") => {
        await expect(
          page.getByRole("list", { name: "Leaderboard drops" })
        ).toBeVisible();
        await expect(
          page.getByText("Legacy Main Stage artwork", { exact: true }).first()
        ).toBeVisible();
        await expect(
          page.getByText("No drops to show", { exact: true })
        ).toHaveCount(0);
        await expect(
          page.getByText("No artwork submissions yet", { exact: true })
        ).toHaveCount(0);
        const waveView = page
          .getByRole("main")
          .locator('[data-wave-view="true"]');
        await expect(waveView).toBeVisible();
        await expect(
          page.getByText("Legacy Main Stage artwork", { exact: true }).first()
        ).toHaveCSS("font-weight", "600");
        const totalLabel = page
          .getByRole("main")
          .locator('[data-wave-view="true"] [data-wave-vote-total]')
          .first();
        if (await totalLabel.isVisible()) {
          await expect(totalLabel).toHaveCSS("font-weight", "400");
          await expect(totalLabel).toHaveCSS("text-transform", "none");
          await expect(totalLabel).toHaveCSS("font-size", "15px");
        }
        const protectedControls = page
          .getByRole("main")
          .locator('[data-wave-view="true"] [data-wave-typography="preserve"]')
          .filter({ visible: true });
        for (const control of await protectedControls.all()) {
          const originalWeight = await control.evaluate((element) =>
            element.classList.contains("tw-font-bold")
              ? "700"
              : element.classList.contains("tw-font-semibold")
                ? "600"
                : element.classList.contains("tw-font-medium")
                  ? "500"
                  : "400"
          );
          await expect(control).toHaveCSS("font-weight", originalWeight);
        }
        const vote = waveView.getByRole("button", {
          name: "You: 100 TDH Edit vote",
          exact: true,
        });
        const saved = vote.getByText("You: 100 TDH", { exact: true });
        await expect(saved).toBeVisible();
        await expect(saved).toHaveText("You: 100 TDH");
        await expect(
          waveView.getByText("Your votes:", { exact: true })
        ).toHaveCount(0);
        await expect(saved).toHaveCSS("font-weight", "600");
        await expect(vote).toHaveCSS("background-color", "rgb(57, 95, 228)");
        await expect(saved).toHaveCSS("font-size", "14px");
        await expect(vote).toHaveCSS("font-weight", "600");
        const voters = waveView.getByRole("button", {
          name: "View voters and vote log for 1 voter",
        });
        const voterLabel = voters.getByText(/^1 voter$/);
        await expect(voterLabel).toHaveCSS("color", "rgba(206, 207, 212, 0.8)");
        if (view === "list") {
          expect(
            await saved.evaluate((line) => line.clientHeight)
          ).toBeLessThanOrEqual(16);
          const [totalBox, savedBox, votersBox, buttonBox] = await Promise.all([
            totalLabel.boundingBox(),
            saved.boundingBox(),
            voters.boundingBox(),
            vote.boundingBox(),
          ]);
          expect(savedBox!.x).toBeGreaterThan(totalBox!.x + totalBox!.width);
          expect(savedBox!.y + savedBox!.height / 2).toBeCloseTo(
            buttonBox!.y + buttonBox!.height / 2,
            0
          );
          expect(buttonBox!.x).toBeGreaterThan(votersBox!.x + votersBox!.width);
          expect(buttonBox!.y).toBeLessThan(votersBox!.y + votersBox!.height);
          expect(buttonBox!.height).toBe(36);
          if (testInfo.project.use.hasTouch) {
            await vote.scrollIntoViewIfNeeded();
            expect(
              await vote.evaluate((button) => {
                const box = button.getBoundingClientRect();
                const x = box.left + box.width / 2;
                const y = box.top + box.height / 2;
                return [-21, 21].every((offset) =>
                  button.contains(document.elementFromPoint(x, y + offset))
                );
              })
            ).toBe(true);
          }
        }
        if (!testInfo.project.use.hasTouch) {
          await voters.hover();
          await expect(voterLabel).toHaveCSS("color", "rgb(206, 207, 212)");
          await vote.hover();
          await expect(vote).toHaveCSS("background-color", "rgb(29, 78, 216)");
          await page.mouse.move(0, 0);
        }
        // Both card templates must retain a real border after typography settles.
        const card = page
          .getByRole("list", { name: "Leaderboard drops" })
          .locator('[class~="tw-border"][class~="tw-border-solid"]')
          .first();
        await expect(card).toHaveCSS("border-top-width", "1px");
        const numericStyles = await page
          .getByRole("main")
          .locator('[data-wave-view="true"] [class~="tw-tabular-nums"]')
          .evaluateAll((elements) =>
            elements.map((element) => ({
              actual: getComputedStyle(element).fontVariantNumeric,
              expected: element.closest('[data-wave-typography="preserve"]')
                ? "tabular-nums"
                : "normal",
            }))
          );
        expect(numericStyles.length).toBeGreaterThan(0);
        expect(
          numericStyles.every(({ actual, expected }) => actual === expected)
        ).toBe(true);
      };
      await modes.getByRole("tab", { name: "Grid view", exact: true }).click();
      await expectArtwork("grid");
      const image = page
        .getByRole("img", { name: "Media content", exact: true })
        .first();
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate(
            (element) => (element as HTMLImageElement).naturalWidth
          )
        )
        .toBeGreaterThan(0);
      const selectedSort = await selectLegacyNewestSort(
        page,
        testInfo.project.name === "web-mobile-chromium"
      );
      await expectArtwork("grid");
      await modes.getByRole("tab", { name: "List view", exact: true }).click();
      await expectArtwork("list");
      await modes.getByRole("tab", { name: "Grid view", exact: true }).click();
      await expectArtwork("grid");
      await page.reload();
      await expect(selectedSort).toBeVisible();
      if (testInfo.project.name === "web-desktop-chromium") {
        await expect(selectedSort).toHaveAttribute("aria-selected", "true");
      }
      await expectArtwork("grid");
      expect(sorts).toContain("rating");
      expect(sorts).toContain("submitted_at");
      expect(sandbox.requests).toEqual([]);
      await expectNoHorizontalOverflow(page);
      const screenshotPath = testInfo.outputPath(
        `main-stage-chat-first-${surface}-tabs.png`
      );
      await page.screenshot({ path: screenshotPath });
      await testInfo.attach(`main-stage-chat-first-${surface}-tabs`, {
        path: screenshotPath,
        contentType: "image/png",
      });
      if (testInfo.project.use.hasTouch && surface === "web") {
        await page.setViewportSize({ width: 360, height: 800 });
        await page.evaluate(() => {
          Object.defineProperty(navigator, "languages", {
            configurable: true,
            value: ["fr-FR"],
          });
          globalThis.dispatchEvent(new Event("languagechange"));
        });
        const expectFullLabel = async () => {
          const label = page
            .getByRole("button", {
              name: "Vous : 100 TDH Modifier le vote",
              exact: true,
            })
            .locator("[data-compact-vote]");
          await expect(label).toBeVisible();
          await expect(label).toHaveText("Vous : 100 TDH");
          expect(
            await label.evaluate((node) => {
              const line = Number.parseFloat(getComputedStyle(node).lineHeight);
              return (
                Number.isFinite(line) &&
                node.clientHeight <= line &&
                node.scrollWidth <= node.clientWidth
              );
            })
          ).toBe(true);
          await expectNoHorizontalOverflow(page);
        };
        await expectFullLabel();
        await page
          .getByRole("tab", { name: "Vue en liste", exact: true })
          .click();
        await expectFullLabel();
      }
    });
  }

  test("keeps explicit My Votes and serial chat targets available when selection fails", async ({
    page,
  }) => {
    await installCompetitionApi(page);
    await page.route("**/v3/waves/**/default-competition", (route) =>
      route.fulfill({ status: 503, json: { message: "Unavailable" } })
    );
    await page.goto(`${ROOT}/alpha`);
    await expect(
      page.getByRole("heading", {
        name: /Local Composer Sandbox Wave/,
        level: 1,
      })
    ).toBeVisible({ timeout: 30000 });
    const myVotes = waveTabStrip(page).getByRole("tab", {
      name: "Votes",
      exact: true,
    });
    await expect(myVotes).toBeVisible();
    await myVotes.click();
    await expect(page).toHaveURL(/alpha\?tab=votes$/);
    await expect(
      waveTabStrip(page).getByRole("tab", {
        name: "Votes",
        exact: true,
      })
    ).toHaveAttribute("aria-selected", "true");
    await page.goto(`/waves/${WAVE}?tab=chat&competition=alpha`);
    await expect(myVotes).toBeVisible({ timeout: 30000 });
    await myVotes.click();
    await expect(page).toHaveURL(/alpha\?tab=votes$/);
    await page.goto(
      `/waves/${WAVE}?tab=leaderboard&competition=alpha&serialNo=1`
    );
    await expect(
      waveTabStrip(page).getByRole("tab", { name: "Chat", exact: true })
    ).toHaveAttribute("aria-selected", "true", { timeout: 30000 });
    await expect(page).toHaveURL(/serialNo=1$/);
    await expect(
      page.getByRole("heading", { name: "Parallel Alpha", level: 1 })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("refreshes implicit selection at server time boundaries and pins an open entry form", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page);
    sandbox.refreshAtBoundary();
    await page.goto(`/waves/${WAVE}?tab=leaderboard`);
    await expect(page).toHaveURL(
      /decisions\/alpha\?tab=leaderboard&default=1$/,
      {
        timeout: 30000,
      }
    );
    sandbox.setDefault("beta");
    await expect(page).toHaveURL(
      /decisions\/beta\?tab=leaderboard&default=1$/,
      {
        timeout: 15000,
      }
    );
    await expect(
      page.getByRole("button", { name: "Enter Beta", exact: true })
    ).toBeVisible();
    await page.getByRole("button", { name: "Enter Beta", exact: true }).click();
    const form = page.getByRole("region", {
      name: "Submit an entry",
      exact: true,
    });
    await expect(form).toBeVisible();
    await expect(page).toHaveURL(/decisions\/beta\?tab=leaderboard$/);
    sandbox.setDefault("alpha");
    const reads = sandbox.selectionReads();
    await expect.poll(() => sandbox.selectionReads()).toBeGreaterThan(reads);
    await expect(form).toBeVisible();
    await expect(page).toHaveURL(/decisions\/beta\?tab=leaderboard$/);
    await expect(
      page.getByRole("button", { name: "Enter Beta", exact: true })
    ).toBeVisible();
  });

  test("keeps a zero-competition wave usable as shared chat", async ({
    page,
  }) => {
    const sandbox = await installCompetitionApi(page, false, false);
    sandbox.clearCompetitions();
    await page.goto(`/waves/${WAVE}`);
    await expect(
      page.getByRole("tab", { name: "Chat", exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
    await expectWaveSectionOffered(page, /^Decisions/, { available: false });
    await expect(
      page.getByRole("heading", {
        name: /Parallel Alpha|Parallel Beta/,
        level: 1,
      })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("resolves legacy desktop and simulated app entry and keeps selection failure recoverable in shared chat", async ({
    page,
  }, testInfo) => {
    await installCompetitionApi(page);
    const mobile = testInfo.project.name === "web-mobile-chromium";
    if (mobile) {
      await installSurfaceSimulation(
        page.context(),
        "capacitor-ios-sim",
        testInfo.project.use.baseURL
      );
    }
    // Desktop retains the old alias; mobile app entry uses the canonical wave route.
    await page.goto(
      mobile
        ? `/waves/${WAVE}?tab=leaderboard`
        : `/my-stream?wave=${WAVE}&tab=leaderboard`
    );
    await expect(page).toHaveURL(
      /decisions\/alpha\?tab=leaderboard&default=1$/,
      {
        timeout: 30000,
      }
    );
    await expect(
      page.getByText("Immutable alpha entry content", { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("main").locator("[data-competition-detail]")
    ).toHaveCount(0);
    if (mobile) {
      const navigation = page.getByRole("navigation", {
        name: "Wave sections",
        exact: true,
      });
      await expect(navigation).toHaveCount(1);
      await expect(
        navigation.getByRole("button", { name: "Leaderboard", exact: true })
      ).toHaveAttribute("aria-current", "true");
      await expect(
        page.getByRole("main").locator('[data-competition-navigation="detail"]')
      ).toHaveCount(0);
      await page.screenshot({
        path: testInfo.outputPath("flat-default-native-app.png"),
        fullPage: true,
      });
    }
    await page.route("**/v3/waves/**/default-competition", (route) =>
      route.fulfill({ status: 503, json: { message: "Unavailable" } })
    );
    await page.goto(`/waves/${WAVE}`);
    await expect(
      page.getByText("6529-composer-preview", { exact: false }).first()
    ).toBeVisible({ timeout: 30000 });
    await expect(page).toHaveURL(new RegExp(`/waves/${WAVE}$`));
    await expect(
      page.getByRole(mobile ? "button" : "tab", { name: "Chat", exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole("button", {
        name: /^(?:Save vote|Vote [+-]?[\d,]+ TDH)$/,
      })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });

  test("keeps failed deep links inside a recoverable competition state", async ({
    page,
  }) => {
    await installCompetitionApi(page);
    await page.goto(`${ROOT}/missing`);
    await expect(
      page.getByText(/This decision could not be loaded/)
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("tab", { name: "Chat", exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("button", { name: "Try again", exact: true })
    ).toBeVisible({ timeout: 30000 });
    await expect(
      page.getByRole("button", {
        name: /^(?:Save vote|Vote [+-]?[\d,]+ TDH)$/,
      })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
  });
});
