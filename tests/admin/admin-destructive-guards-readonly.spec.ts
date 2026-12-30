import type { Locator, Page } from "@playwright/test";

import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import { gotoDocumentWithTransientRetry } from "../support/routeReadiness";

function exactName(label: string) {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);
}

const NEXTGEN_ADMIN_ACTIONS: readonly RegExp[] = [
  "Create Collection",
  "Airdrop Tokens",
  "Update Images and Attributes",
  "Set Final Supply",
  "Initialize Burn",
  "Initialize External Burn/Swap",
  "Mint & Auction",
  "Set Splits",
  "Propose Primary Addresses and Percentages",
  "Propose Secondary Addresses and Percentages",
  "Accept Addresses and Percentages",
  "Pay Artist",
  "Global Admins",
  "Function Admins",
  "Collection Admins",
  "Add Randomizer",
  "Set Data",
  "Set Costs",
  "Upload Allowlist",
  "Set Phases",
  "Update Info",
  "Update Base URI",
  "Update Script By Index",
  "Change Metadata View",
  "Sign Collection",
].map(exactName);

const DROP_FORGE_WRITE_ACTIONS: readonly RegExp[] = [
  /^Top Up ETH$/,
  /^Review top-up$/,
  /^Confirm in wallet$/,
  /^Launch$/,
  /^Update Claim$/,
  /^Process and Finalize$/,
  /^Prepare manually$/,
  /^(Resume|Pause) (automation|automatic execution)$/,
  /^Retry now$/,
  /^Record transaction$/,
  /^Register transaction$/,
  /^I didn’t submit$/,
  /^Confirm and release$/,
  /^Airdrop (?:to )?Network Museum(?: [x×]\d+)?$/,
  /^Save Network Museum completion$/,
  /^Cancel unsubmitted manual operation$/,
  /^Add Admin$/,
  /^Set limit$/,
  /^Edit limit$/,
  /^Save & Enable$/,
  /^Enable$/,
  /^Disable$/,
  /^Revoke admin /,
  /^Back to Drop Forge$/,
  /^View Claim/,
  /^Complete$/,
  /^Completed$/,
  /^Review$/,
  /^Publish$/,
  /^Save$/,
  /^Refresh$/,
  /^Transaction$/,
  /^Run Transaction$/,
  /^Update$/,
];

type VisibleCandidate = {
  readonly label: string;
  readonly locator: Locator;
};

async function gotoReady(page: Page, path: string) {
  await gotoDocumentWithTransientRetry(page, path);
  await waitForRouteReady(page, { readySelector: "main" });
  await expectNoHorizontalOverflow(page);
}

async function expectNoMainButtons(page: Page, labels: readonly RegExp[]) {
  const main = page.locator("main");
  for (const label of labels) {
    await expect(main.getByRole("button", { name: label })).toHaveCount(0);
  }
}

async function expectNoMainLinks(page: Page, labels: readonly RegExp[]) {
  const main = page.locator("main");
  for (const label of labels) {
    await expect(main.getByRole("link", { name: label })).toHaveCount(0);
  }
}

async function expectAnyVisible(
  candidates: readonly VisibleCandidate[],
  description: string
) {
  await expect
    .poll(
      async () => {
        for (const { locator } of candidates) {
          if (
            await locator
              .first()
              .isVisible({ timeout: 250 })
              .catch(() => false)
          ) {
            return true;
          }
        }
        return false;
      },
      {
        intervals: [250, 500, 1000],
        message: `Expected one visible ${description}: ${candidates
          .map(({ label }) => label)
          .join(", ")}`,
        timeout: 30000,
      }
    )
    .toBe(true);
}

async function expectDropForgeDenied(
  page: Page,
  route: { path: string; heading: string }
) {
  await gotoReady(page, route.path);

  await expect(page).toHaveURL((url) => url.pathname === route.path);
  await expect(
    page.getByRole("heading", { level: 1, name: route.heading })
  ).toBeVisible();
  await expect(page.getByText("You have no power here")).toBeVisible({
    timeout: 8000,
  });
  await expectNoMainButtons(page, DROP_FORGE_WRITE_ACTIONS);
  await expect(
    page.getByRole("switch", {
      name: /Automatic launch/,
    })
  ).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Maximum ETH per payout" })
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Contract Admins" })
  ).toHaveCount(0);
  await expectNoMainLinks(page, [
    /^Craft Claims$/,
    /^Launch Claims$/,
    ...DROP_FORGE_WRITE_ACTIONS,
  ]);
}

test.describe("Admin and destructive route guards @surface @medium @large @readonly", () => {
  test("keeps the NextGen manager fail-closed without admin authority", async ({
    page,
  }) => {
    await gotoReady(page, "/nextgen/manager");

    await expect(page).toHaveURL((url) => url.pathname === "/nextgen/manager");
    await expect(page).toHaveTitle(/NextGen Admin/i);
    await expect(
      page.getByRole("heading", { level: 1, name: "NextGen Admin" })
    ).toBeVisible();
    await expectAnyVisible(
      [
        {
          label: "Connect wallet button",
          locator: page.getByRole("button", { name: "Connect" }),
        },
        {
          label: "admin-wallet-only heading",
          locator: page.getByRole("heading", {
            level: 4,
            name: "ONLY ADMIN WALLETS CAN USE THIS dAPP.",
          }),
        },
      ],
      "NextGen admin permission boundary"
    );
    await expectNoMainButtons(page, NEXTGEN_ADMIN_ACTIONS);
  });

  test("keeps Drop Forge routes fail-closed without wallet authority", async ({
    page,
  }) => {
    for (const route of [
      { path: "/drop-forge", heading: "Drop Forge" },
      { path: "/drop-forge/craft", heading: "Craft Claims" },
      { path: "/drop-forge/launch", heading: "Launch Claims" },
    ]) {
      await expectDropForgeDenied(page, route);
    }
  });

  // Exercise the detail route guards without relying on a deployed claim.
  const unseededClaimId = 9999;
  for (const { section, title } of [
    { section: "craft", title: "Craft" },
    { section: "launch", title: "Launch" },
  ]) {
    test(`keeps direct Drop Forge ${section} claim access fail-closed`, async ({
      page,
    }) => {
      await expectDropForgeDenied(page, {
        path: `/drop-forge/${section}/${unseededClaimId}`,
        heading: `${title} Claim #${unseededClaimId}`,
      });
    });
  }
});
