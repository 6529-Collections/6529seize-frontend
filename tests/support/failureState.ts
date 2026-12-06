import type { Page, TestInfo } from "@playwright/test";

// Failure diagnostics for the phone sheet, Drop overlay and feed tests. They
// add nothing to a passing test: the console tail is kept in memory and the
// page state is read and attached only when the test did not pass.

const CONSOLE_TAIL_LENGTH = 20;
const STATE_READ_TIMEOUT_MS = 5_000;
const consoleTails = new WeakMap<Page, string[]>();

/** Keep the page's last console lines for attachFailureState(). */
export function trackConsoleTail(page: Page) {
  const tail: string[] = [];
  consoleTails.set(page, tail);
  page.on("console", (message) => {
    tail.push(`${message.type()}: ${message.text().slice(0, 300)}`);
    if (tail.length > CONSOLE_TAIL_LENGTH) tail.shift();
  });
}

function readPageState(page: Page) {
  return page.evaluate(() => {
    const describe = (element: Element | null) =>
      element
        ? {
            tag: element.tagName,
            testId: element.getAttribute("data-testid"),
            label: element.getAttribute("aria-label"),
            text: (element.textContent ?? "").trim().slice(0, 40),
          }
        : null;
    const dialogs = Array.from(
      document.querySelectorAll('[role="dialog"]')
    ).map((dialog) => ({
      label:
        dialog.getAttribute("aria-label") ??
        document
          .getElementById(dialog.getAttribute("aria-labelledby") ?? "")
          ?.textContent?.trim()
          .slice(0, 40) ??
        null,
      state: dialog.getAttribute("data-headlessui-state"),
      entering: dialog.querySelector("[data-enter]") !== null,
      leaving: dialog.querySelector("[data-leave]") !== null,
      transitioning: dialog.querySelector("[data-transition]") !== null,
    }));
    const overlay = document.querySelector('[data-testid="wave-drop-overlay"]');
    const feed = document.querySelector(
      '[data-testid="wave-swipe-surface"] section'
    );
    const viewport = feed?.getBoundingClientRect();
    const rows =
      feed && viewport
        ? Array.from(feed.querySelectorAll("article"))
            .map((article) => {
              const rect = article.getBoundingClientRect();
              return {
                top: Math.round(rect.top),
                bottom: Math.round(rect.bottom),
                hidden: getComputedStyle(article).visibility === "hidden",
              };
            })
            .filter(
              (row) => row.bottom > viewport.top && row.top < viewport.bottom
            )
        : [];
    const newSubwave = Array.from(document.querySelectorAll("button"))
      .filter(
        (button) =>
          button.getAttribute("aria-label") === "New subwave" ||
          button.textContent?.trim() === "New subwave"
      )
      .map((button) => ({
        inDialog: button.closest('[role="dialog"]') !== null,
        parent: describe(button.parentElement),
      }));
    return {
      url: location.pathname + location.search,
      // False on the phone app while the page is still in the app layout's
      // loading fallback, which remounts the page once the layout resolves.
      phoneNavigationStack:
        document.querySelector("[data-phone-navigation-stack]") !== null,
      active: describe(document.activeElement),
      dialogs,
      overlay: overlay
        ? {
            inert: overlay.hasAttribute("inert"),
            ariaHidden: overlay.getAttribute("aria-hidden"),
          }
        : null,
      feed:
        feed && viewport
          ? {
              top: Math.round(viewport.top),
              bottom: Math.round(viewport.bottom),
              innerHeight,
              scrollTop: Math.round(feed.scrollTop),
              rows,
            }
          : null,
      newSubwave,
    };
  });
}

/**
 * Wrap the page fixture: keep its console tail, and attach the state it ended
 * with when the test did not pass. Tests that never use the page are untouched.
 */
export async function withFailureState(
  page: Page,
  use: (page: Page) => Promise<void>,
  testInfo: TestInfo
) {
  trackConsoleTail(page);
  await use(page);
  await attachFailureState(page, testInfo);
}

/** When the test did not pass, attach the page state and console tail. */
export async function attachFailureState(page: Page, testInfo: TestInfo) {
  if (testInfo.status === testInfo.expectedStatus) return;
  let state: unknown;
  try {
    state = await Promise.race([
      readPageState(page),
      new Promise((resolve) =>
        setTimeout(
          () => resolve({ error: "page state read timed out" }),
          STATE_READ_TIMEOUT_MS
        )
      ),
    ]);
  } catch (error) {
    state = { error: String(error) };
  }
  await testInfo.attach("failure-state.txt", {
    body: JSON.stringify(
      { state, consoleTail: consoleTails.get(page) ?? [] },
      null,
      2
    ),
    contentType: "text/plain",
  });
}
