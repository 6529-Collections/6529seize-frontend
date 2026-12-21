import { expect, test } from "../testHelpers";

test.use({ timezoneId: "Pacific/Auckland" });

for (const path of ["/punk6529", "/network", "/the-memes/1", "/nextgen"]) {
  test(`hydrates the public data shell before opening search at ${path} @performance @readonly`, async ({
    page,
  }) => {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    const search = page.getByRole("button", { name: /^Search(?: 6529)?$/ });
    // Visibility alone only establishes that the server preview is present.
    await expect(search).toBeEnabled({ timeout: 15000 });
    await search.click();
    await expect(page.getByRole("dialog").getByRole("combobox")).toBeVisible();
    await page.keyboard.press("Escape");
  });
}

test("preserves the first calculator input after hydration @performance @readonly", async ({
  page,
}) => {
  await page.goto("/network/wave-score", { waitUntil: "domcontentloaded" });
  const input = page.getByLabel("Wave name or URL", { exact: true });
  await expect(input).toBeEnabled();
  await input.fill("x");
  await page.getByRole("button", { name: "Score", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Enter a wave name, wave id, or wave URL."
  );
});

test("keeps server-rendered calculator controls inactive until JavaScript is ready @performance @readonly", async ({
  page,
}) => {
  let releaseScripts: () => void = () => undefined;
  const scriptsReady = new Promise<void>((resolve) => {
    releaseScripts = resolve;
  });
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await scriptsReady;
    await route.continue();
  });
  try {
    await page.goto("/network/wave-score", { waitUntil: "commit" });
    await expect(
      page.getByRole("heading", {
        name: "Wave score transparency",
        exact: true,
      })
    ).toBeVisible();
    const input = page.getByLabel("Wave name or URL", { exact: true });
    const score = page.getByRole("button", { name: "Score", exact: true });
    await expect(input).toBeDisabled();
    await expect(score).toBeDisabled();
    // Native disabled controls keep their name/role/state in the accessibility
    // snapshot while unavailable, rather than advertising an inert action.
    await expect(input).toMatchAriaSnapshot(
      '- textbox "Wave name or URL" [disabled]'
    );
    await expect(score).toMatchAriaSnapshot('- button "Score" [disabled]');
    // Native public links remain usable in the preview; no global inert gate.
    await expect(
      page
        .getByRole("main")
        .getByRole("link")
        .filter({ hasText: "About" })
        .first()
    ).toBeVisible();
    releaseScripts();
    await input.fill("x");
    await score.click();
    await expect(page.getByRole("main").getByRole("alert")).toContainText(
      "Enter a wave name, wave id, or wave URL."
    );
  } finally {
    releaseScripts();
  }
});

for (const { clientTime, tableName, firstMintTime } of [
  {
    clientTime: "2026-09-16T00:01:30Z",
    tableName: "Bevorstehende Mints für SZN 16",
    firstMintTime: "2026-09-18T14:40:00Z",
  },
  {
    // September 30 is the last SZN 16 mint and belongs in the Next Mint card.
    clientTime: "2026-09-29T00:01:30Z",
    tableName: "Bevorstehende SZN 17",
    firstMintTime: "2026-10-02T14:40:00Z",
  },
]) {
  test(`hydrates browser-local calendar clocks with a different client time and timezone: ${tableName} @performance @readonly`, async ({
    page,
  }) => {
    // Pin only the browser clock; SSR retains the server clock. Using today's
    // date makes the expected table change when only the season's last mint remains.
    await page.clock.setFixedTime(new Date(clientTime));
    await page.goto("/meme-calendar?locale=de-DE", {
      waitUntil: "domcontentloaded",
    });
    const table = page.getByRole("table", { name: tableName, exact: true });
    await expect(table).toBeVisible();
    const firstMintRow = table.getByRole("row").nth(1);
    const formatMintTime = (timeZone: string) =>
      new Date(firstMintTime).toLocaleString("de-DE", {
        weekday: "short",
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone,
      });
    await expect(firstMintRow).toContainText(
      formatMintTime("Pacific/Auckland")
    );
    await page.getByRole("tab", { name: "UTC", exact: true }).click();
    await expect(
      page.getByRole("tab", { name: "UTC", exact: true })
    ).toHaveAttribute("aria-selected", "true");
    await expect(firstMintRow).toContainText(`${formatMintTime("UTC")} UTC`);
  });
}

for (const { path, walletHeading } of [
  {
    path: "/messages",
    walletHeading: "This content is only available to connected wallets.",
  },
  {
    path: "/waves/create",
    walletHeading: "Connect to create a wave",
  },
]) {
  test(`keeps ${path} neutral until wallet restoration can run @critical-shell @readonly`, async ({
    page,
  }) => {
    let releaseScripts: () => void = () => undefined;
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await scriptsReady;
      await route.continue();
    });
    try {
      await page.goto(path, { waitUntil: "commit" });
      if (path === "/messages") {
        const inbox = '[data-messages-skeleton="inbox"]';
        await expect(page.getByRole("main").locator(inbox)).toBeVisible();
        await expect(
          page
            .getByRole("main")
            .locator(inbox)
            .locator('[data-messages-skeleton="rows"]')
        ).toBeVisible();
        await expect(
          page
            .getByRole("main")
            .locator(
              '[data-messages-skeleton="chat"], [data-messages-skeleton="compose"]'
            )
        ).toHaveCount(0);
        await expect(
          page.getByRole("status").filter({ hasText: "Loading messages" })
        ).toHaveCount(1);
      } else {
        await expect(
          page
            .getByRole("status")
            .filter({ hasText: "Loading account" })
            .first()
        ).toBeVisible();
      }
      await expect(
        page.getByRole("heading", {
          name: walletHeading,
        })
      ).toHaveCount(0);
      await expect(
        page.getByText("You need to set up a profile to continue.")
      ).toHaveCount(0);
      releaseScripts();
      // Cold hydration also loads the lazy wave layout. Match the public
      // search readiness deadline without relaxing the neutral-state checks.
      await expect(
        page.getByRole("heading", {
          name: walletHeading,
        })
      ).toBeVisible({ timeout: 15000 });
    } finally {
      releaseScripts();
    }
  });
}
