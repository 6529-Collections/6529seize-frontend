import type { Locator, Page } from "@playwright/test";

import {
  expect,
  expectNoHorizontalOverflow,
  waitForRouteReady,
} from "../testHelpers";
import { gotoDocumentWithTransientRetry } from "../support/routeReadiness";

export const PROFILE_HANDLE = "punk6529";

// Compact controls extend their tap area beyond the visible border.
export async function expectProfileTouchTarget(control: Locator) {
  await control.scrollIntoViewIfNeeded();
  // A closing editor can still intercept taps until its exit animation ends.
  const hits = () =>
    control.evaluate((link) => {
      const { x, y, width, height } = link.getBoundingClientRect();
      const cx = x + width / 2;
      const cy = y + height / 2;
      return [
        [cx, cy - 21.5],
        [cx, cy + 21.5],
        [cx - 21.5, cy],
        [cx + 21.5, cy],
      ].map(([left, top]) =>
        link.contains(document.elementFromPoint(left!, top!))
      );
    });
  await expect.poll(hits).toEqual([true, true, true, true]);
}

export async function gotoReady(page: Page, path: string) {
  await gotoDocumentWithTransientRetry(page, path);
  await waitForRouteReady(page);
  await expectNoHorizontalOverflow(page);
}

function getProfileSections(page: Page) {
  return page.getByRole("navigation", {
    name: "Identity sections",
  });
}

export async function expectProfileShell(
  page: Page,
  activeTab: string | RegExp = "Identity"
) {
  const profileSections = getProfileSections(page);

  await expect(profileSections).toBeVisible();
  await expect(
    page.locator("main").getByText(PROFILE_HANDLE, { exact: true }).first()
  ).toBeVisible();
  await expect(
    profileSections.getByRole("link", { name: activeTab })
  ).toHaveAttribute("aria-current", "page");
}

export async function expectProfileTabLinks(page: Page) {
  const profileSections = getProfileSections(page);

  await expect(
    profileSections.getByRole("link", { name: "Curation" })
  ).toHaveAttribute("href", `/${PROFILE_HANDLE}/curations`);
  await expect(
    profileSections.getByRole("link", { name: "Collected" })
  ).toHaveAttribute("href", `/${PROFILE_HANDLE}/collected`);
  await expect(profileSections.getByRole("link", { name: /xTDH/ })).toHaveCount(
    0
  );
}

export async function expectPersonalCollectedActionsAbsent(page: Page) {
  await expect(page.getByTestId("collected-purchase-actions")).toHaveCount(0);
  for (const action of ["Manage orders", "Complete my set"]) {
    await expect(
      page.getByRole("link", { name: action, exact: true })
    ).toHaveCount(0);
  }
}
