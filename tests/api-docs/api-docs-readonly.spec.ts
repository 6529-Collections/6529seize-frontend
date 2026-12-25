import { existsSync } from "node:fs";

import type { Page } from "@playwright/test";

import {
  expect,
  expectNoHorizontalOverflow,
  test,
  waitForRouteReady,
} from "../testHelpers";
import { inferPlaywrightEnvironment } from "../support/readonlyMutationGuard";
import { gotoDocumentWithTransientRetry } from "../support/routeReadiness";
import { expectUrlState } from "../support/urlState";

// The API docs are a static export that deploy builds copy into public/ and
// the app serves at /tools/api through rewrites (config/apiDocs.ts). Jest
// covers the rewrites; this checks a deployed site end to end: the page
// files and their assets are in the deploy, the app's CSP lets them hydrate,
// client navigation finds the export's payload files, and search reads its
// index. Guide wording and endpoint pages are checked by `api-docs:check`.

/**
 * Waits until React has hydrated the page. Before that, a link loads the next
 * page in full instead of fetching its payload, and the search button does
 * nothing.
 */
async function waitForHydration(page: Page) {
  await page.waitForFunction(() => {
    const link = document.querySelector("main a[href]");
    // React stores an element's props under a `__reactProps$` key once it
    // has hydrated the element.
    return (
      link !== null &&
      Object.keys(link).some((key) => key.startsWith("__reactProps$"))
    );
  });
}

test.describe("API docs @surface @readonly", () => {
  // Only deploy builds bundle the docs into public/. A local app serves them
  // only after `6529 run api-docs:bundle`, so local runs without it skip.
  test.skip(
    ({ baseURL }) =>
      inferPlaywrightEnvironment(baseURL) === "local" &&
      !existsSync("public/tools/api/index.html"),
    "the API docs are bundled by deploy builds; run `6529 run api-docs:bundle` before building the app to run this locally"
  );

  test("serves the docs, navigates between pages and searches", async ({
    page,
  }) => {
    const response = await gotoDocumentWithTransientRetry(page, "/tools/api");
    expect(response?.status()).toBe(200);
    await waitForRouteReady(page);
    await expect(page).toHaveTitle("Welcome | 6529 API docs");
    await expect(
      page.getByRole("heading", { level: 1, name: "Welcome" })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await waitForHydration(page);

    // A link in the page body, so it is visible on every viewport. A value
    // set on window lasts only through a client navigation, which reads the
    // next page's payload file.
    await page.evaluate(() => {
      Object.assign(window, { apiDocsClientNavigation: true });
    });
    await page
      .getByRole("main")
      .getByRole("link", { name: "Key concepts", exact: true })
      .click();
    await expectUrlState(page, (url) => url.pathname === "/tools/api/concepts");
    await expect(
      page.getByRole("heading", { level: 1, name: "Key concepts" })
    ).toBeVisible();
    expect(await page.evaluate(() => "apiDocsClientNavigation" in window)).toBe(
      true
    );

    // "Search" in the sidebar on desktop, "Open Search" in the mobile header.
    await page
      .getByRole("button", { name: /^(Open )?Search/ })
      .filter({ visible: true })
      .first()
      .click();
    const search = page.getByRole("dialog", { name: "Search" });
    await search.getByRole("combobox", { name: "Search" }).fill("identity");
    // The reference page's own result: its name is its breadcrumbs and
    // title. Guide passages that link to the page end in a full stop.
    const result = search
      .getByRole("option", { name: /Look up an identity$/ })
      .first();
    await expect(result).toBeVisible({ timeout: 15000 });
    await result.click();
    await expectUrlState(
      page,
      (url) =>
        url.pathname === "/tools/api/reference/identities/get-identity-by-key"
    );
    await expect(
      page.getByRole("heading", { level: 1, name: "Look up an identity" })
    ).toBeVisible();
  });

  test("uses the saved language for the live JSON link without changing its endpoint", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem("6529-language-preference", "fr-FR");
    });
    await gotoDocumentWithTransientRetry(page, "/tools/api/first-request");
    await waitForRouteReady(page);
    const link = page.getByRole("link", {
      name: "Ouvrir le JSON en direct (s’ouvre dans un nouvel onglet)",
      exact: true,
    });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
      "href",
      "https://api.6529.io/api/identities/6529museum"
    );
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link.getByText("Ouvrir le JSON en direct")).toHaveAttribute(
      "lang",
      "fr-FR"
    );
    await expectNoHorizontalOverflow(page);
  });

  test("redirects a trailing slash and answers a missing page with 404", async ({
    page,
  }) => {
    const redirect = await page.request.get("/tools/api/concepts/", {
      maxRedirects: 0,
    });
    expect(redirect.status()).toBe(308);
    expect(redirect.headers()["location"]).toMatch(/\/tools\/api\/concepts$/);

    const missing = await page.request.get("/tools/api/no-such-page", {
      maxRedirects: 0,
    });
    expect(missing.status()).toBe(404);
  });
});
