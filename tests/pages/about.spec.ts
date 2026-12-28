import {
  expect,
  expectKeyboardFocusOutline,
  expectNoHorizontalOverflow,
  expectNoOutlineOnPointerFocus,
  test,
  waitForRouteReady,
} from "../testHelpers";

test.use({ devRoutes: ["/about"] });

test.describe("About Pages @smoke @medium @large", () => {
  test("Desktop version text aligns with the title-strip controls", async ({
    page,
  }) => {
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    const toolbar = page.getByRole("toolbar", {
      name: "6529 Desktop window title",
    });

    for (const height of [28, 34]) {
      await page.evaluate((stripHeight) => {
        const root = document.documentElement;
        root.setAttribute("data-desktop-titlebar", "overlay");
        root.style.setProperty("--desktop-titlebar-height", `${stripHeight}px`);
        root.style.setProperty("--desktop-app-version", '"0.1.0-rc.2"');
      }, height);

      await expect(toolbar).toBeVisible();
      const geometry = await toolbar
        .getByText("Version", { exact: true })
        .locator("..")
        .evaluate((version) => {
          const button = version
            .closest('[role="toolbar"]')
            ?.querySelector("button");
          if (!button) throw new Error("Title-strip control is missing");
          const text = version.getBoundingClientRect();
          const control = button.getBoundingClientRect();
          return {
            textHeight: text.height,
            centerDifference: Math.abs(
              text.y + text.height / 2 - control.y - control.height / 2
            ),
          };
        });

      expect(geometry.textHeight).toBeGreaterThan(0);
      expect(geometry.centerDifference).toBeLessThanOrEqual(0.5);
    }
  });

  test("shows direct desktop downloads and independent macOS 12 recovery", async ({
    page,
    isMobile,
  }) => {
    const legacyMirrorUrl = "https://arweave.net/" + "a".repeat(43);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgentData", {
        configurable: true,
        value: { platform: "macOS", mobile: false },
      });
      Object.defineProperty(navigator, "maxTouchPoints", {
        configurable: true,
        value: 0,
      });
    });
    await page.route(
      "https://6529bucket.s3.eu-west-1.amazonaws.com/6529-core-app/**",
      async (route) => {
        const url = route.request().url();
        const legacy = /(?:latest-macos-12\.yml|links\/0\.3\.15\.json)$/.test(
          url
        );
        const version = legacy ? "0.3.15" : "0.3.18";
        if (url.endsWith(".json")) {
          await route.fulfill({
            json: {
              version,
              files: legacy
                ? [
                    {
                      url: "6529-DESKTOP-mac-arm64-0.3.15.dmg",
                      arweaveUrl: legacyMirrorUrl,
                    },
                  ]
                : [],
            },
          });
          return;
        }
        const file = url.includes("/win/")
          ? `6529-DESKTOP-win-x64-${version}.exe`
          : url.includes("/linux/")
            ? `6529-DESKTOP-linux-x86_64-${version}.AppImage`
            : `6529-DESKTOP-mac-arm64-${version}.dmg`;
        await route.fulfill({
          json: {
            version,
            files: [{ url: file }],
            minimumSystemVersion: legacy ? "21.0.0" : "22.0.0",
          },
        });
      }
    );
    const classic = page.getByRole("button", { name: "6529 Desktop Classic" });
    let releaseScripts = () => {};
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/_next/static/**", async (route) => {
      if (route.request().resourceType() === "script") await scriptsReady;
      await route.fallback();
    });
    try {
      await page.goto("/about/6529-apps", { waitUntil: "commit" });
      await expect(classic).toBeDisabled();
    } finally {
      releaseScripts();
    }
    await waitForRouteReady(page);
    await expect(classic).toBeEnabled();
    await expect(classic).toHaveAttribute("aria-expanded", "false");
    await expect(
      page
        .getByRole("region", { name: "6529 Desktop Classic" })
        .locator("#desktop-classic-downloads")
    ).toHaveCSS("height", "0px");
    if (isMobile) {
      await classic.tap();
    } else {
      await classic.press("Enter");
    }
    await expect(classic).toHaveAttribute("aria-expanded", "true");
    const mac = page.getByRole("group").filter({
      has: page.getByText("macOS", { exact: true }),
    });
    const macSummary = page
      .getByText("macOS", { exact: true })
      .locator("xpath=ancestor::summary");
    await expect(macSummary).toHaveText("macOS");
    if (isMobile) {
      await expect(mac).not.toHaveAttribute("open");
      await macSummary.click();
    }
    await expect(mac).toHaveAttribute("open");
    await expect(mac.getByText("Requires macOS 13 or later")).toBeVisible();
    await expect(
      mac.getByText("Last compatible version for macOS 12 Monterey")
    ).toBeVisible();
    const currentRelease = mac
      .getByRole("heading", { name: "Version 0.3.18", exact: true })
      .locator("xpath=ancestor::section[1]");
    const legacyRelease = mac
      .getByRole("heading", { name: "Version 0.3.15", exact: true })
      .locator("xpath=ancestor::section[1]");
    const currentDownload = currentRelease.getByRole("link", {
      name: /^Download .*version 0\.3\.18, Apple silicon$/,
    });
    const legacyDownloadName = /^Download .*version 0\.3\.15, Apple silicon$/;
    const legacyDownload = legacyRelease.getByRole("link", {
      name: legacyDownloadName,
    });
    const legacyMirror = legacyRelease.getByRole("link", {
      name: /^Arweave mirror .*version 0\.3\.15, Apple silicon$/,
    });
    await expect(currentDownload).toHaveAttribute(
      "href",
      /6529-DESKTOP-mac-arm64-0\.3\.18\.dmg$/
    );
    await expect(legacyDownload).toHaveAttribute(
      "href",
      /6529-DESKTOP-mac-arm64-0\.3\.15\.dmg$/
    );
    await expect(
      currentRelease.getByText("Arweave mirror · Coming soon")
    ).toBeVisible();
    await expect(legacyMirror).toHaveAttribute("href", legacyMirrorUrl);
    await expect(mac.getByText(/Keep your existing app data/)).toBeVisible();
    if (!isMobile) {
      const { color, backgroundColor } = await currentDownload.evaluate(
        (link) => {
          const style = getComputedStyle(link);
          return { color: style.color, backgroundColor: style.backgroundColor };
        }
      );
      await currentDownload.hover();
      await expect(currentDownload).toHaveCSS("color", color);
      await expect(currentDownload).not.toHaveCSS(
        "background-color",
        backgroundColor
      );

      const contentBox = await legacyRelease.boundingBox();
      const mirrorBox = await legacyMirror.boundingBox();
      expect(contentBox).not.toBeNull();
      expect(mirrorBox).not.toBeNull();
      if (contentBox && mirrorBox) {
        expect(Math.round(mirrorBox.x + mirrorBox.width)).toBe(
          Math.round(contentBox.x + contentBox.width)
        );
      }
    }
    await expectNoHorizontalOverflow(page);
    const windows = page
      .getByText("Windows", { exact: true })
      .locator("xpath=ancestor::summary");
    await windows.focus();
    await page.keyboard.press("Enter");
    await expect(mac).not.toHaveAttribute("open");
    await expect(
      mac
        .getByRole("link", {
          name: legacyDownloadName,
          includeHidden: true,
        })
        .locator("xpath=ancestor::*[@inert]")
    ).toHaveCount(1);
    await expect(
      page.getByRole("link", { name: /Windows, version 0.3.18, x64/ })
    ).toHaveAttribute("href", /win-x64-0\.3\.18\.exe$/);
    await expectNoHorizontalOverflow(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await expectNoHorizontalOverflow(page);

    await classic.click();
    await expect(classic).toHaveAttribute("aria-expanded", "false");
    await classic.focus();
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: "6529 Validator" })
    ).toBeFocused();
    await classic.click();
    await expect(classic).toHaveAttribute("aria-expanded", "true");
    if (isMobile) {
      await expect(mac).not.toHaveAttribute("open");
    } else {
      await expect(mac).toHaveAttribute("open");
    }

    const validator = page.getByRole("link", {
      name: "6529 Validator",
    });
    await expect(validator).toHaveAttribute("href", "/validator");
    await expect(validator).toHaveAccessibleDescription(
      "Read more about 6529 validator"
    );
    await expect(
      validator.getByRole("region", { name: "6529 Validator" })
    ).toHaveCount(0);
    await expectKeyboardFocusOutline(page, validator);
    const ai = page.getByRole("main").getByRole("link", { name: "6529 AI" });
    await expect(ai).toHaveAttribute("href", "/ai");
    await expect(ai).toHaveAccessibleDescription(
      "Run open-weights AI models on your own computer, and chat with them in your browser"
    );
    // Hit the card padding to verify that the entire section is a link.
    await validator.click({ position: { x: 12, y: 12 } });
    await expect(page).toHaveURL(/\/validator$/, { timeout: 20_000 });
  });

  test("should load the about index page", async ({ page }) => {
    await page.goto("/about", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(page).toHaveTitle("About");
    const skipLink = page.getByRole("link", { name: "Skip to main content" });
    await expectKeyboardFocusOutline(page, skipLink);
    await expect(skipLink).toBeInViewport();
    const beforeSkip = page.url();
    await page.keyboard.press("Enter");
    const main = page.getByRole("main");
    await expect(main).toHaveCount(1);
    await expect(main).toHaveAttribute("id", "main-content");
    await expect(main).toBeFocused();
    expect(page.url()).toBe(beforeSkip);
    await page.keyboard.press("Tab");
    await expect(page.getByRole("main").locator(":focus")).toHaveCount(1);
    await expect(
      page
        .getByRole("main")
        .getByRole("link", { name: /prenodes/i, includeHidden: true })
    ).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expect(
      page.getByRole("heading", { level: 1, name: "About 6529" })
    ).toBeVisible();
    await expect(
      page
        .getByRole("main")
        .getByRole("heading", { level: 2, name: "Safe Collecting" })
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Open page: GDRC" })
    ).toHaveAttribute("href", "/about/gdrc1");
    await expect(
      page.getByText(/Global Delegation Rights Contract/i)
    ).toHaveCount(0);
  });

  test.describe("Danish browser language", () => {
    test.use({ locale: "da-DK" });
    test("keeps delegation text inside the disclosure at 320px with 200% text", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.goto("/about/subscriptions", {
        waitUntil: "domcontentloaded",
      });
      await waitForRouteReady(page);
      await page.evaluate(() => {
        document.documentElement.style.setProperty(
          "font-size",
          "200%",
          "important"
        );
      });
      await expect(
        page.getByRole("heading", { name: "Abonnementsminting", level: 1 })
      ).toBeVisible();
      const title = page.getByText("Delegation", { exact: true });
      const panel = page
        .getByRole("main")
        .getByRole("group")
        .filter({ has: title });
      await panel.getByText("Delegation", { exact: true }).click();
      await expect(
        panel.getByText(/^Den delegerede adresse .*anvendelsestilfældet/u)
      ).toHaveCount(4);
      const overflow = await panel.evaluate(async (disclosure) => {
        await document.fonts.ready;
        const bounds = disclosure.getBoundingClientRect();
        const range = document.createRange();
        const items = Array.from(disclosure.querySelectorAll("h3, ol li"));
        const textOverflow = items.map((item) => {
          range.selectNodeContents(item);
          const text = range.getBoundingClientRect();
          if (!text.width || !text.height)
            throw new Error("Missing delegation text");
          return Math.max(
            bounds.left - text.left,
            text.right - bounds.right,
            item.scrollWidth - item.clientWidth
          );
        });
        return {
          textOverflow,
          panelOverflow: disclosure.scrollWidth - disclosure.clientWidth,
        };
      });
      expect(overflow.textOverflow).toHaveLength(5);
      expect(
        Math.max(overflow.panelOverflow, ...overflow.textOverflow)
      ).toBeLessThanOrEqual(2);
      await expectNoHorizontalOverflow(page);
    });
  });

  test.describe("German browser language", () => {
    test.use({ locale: "de-DE" });
    test("keeps translated minting actions readable at 320 pixels", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 320, height: 720 });
      await page.goto("/about/minting", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      await expect(page).toHaveTitle("Prägen | Über");
      const article = page.getByRole("main").getByRole("article");
      await expect(article).toHaveAttribute("lang", "de-DE");
      const action = article.getByRole("link", {
        name: "Die neueste Meme Card minten",
        exact: true,
      });
      await expect(action).toBeVisible();
      await expect(action).toHaveAttribute("href", "/the-memes/mint");
      expect(
        await action.evaluate(
          (link) =>
            link.scrollWidth <= link.clientWidth &&
            link.scrollHeight <= link.clientHeight
        )
      ).toBe(true);
      await expectNoHorizontalOverflow(page);
    });
  });

  test.describe("Persian browser language", () => {
    test.use({ locale: "fa-IR" });

    test("keeps Automatic below the Desktop title bar and the version left to right", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1282, height: 640 });
      await page.goto("/about", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await page.evaluate(() => {
        const root = document.documentElement;
        root.dataset["desktopTitlebar"] = "overlay";
        root.style.setProperty("--desktop-titlebar-height", "34px");
        root.style.setProperty("--desktop-app-version", '"0.1.0-rc.12"');
      });
      const title = { name: "عنوان پنجره 6529 Desktop" };
      const toolbar = page.getByRole("toolbar", title);
      await expect(page.getByRole("toolbar", title).locator("bdi")).toHaveCSS(
        "direction",
        "ltr"
      );
      const trigger = page.getByRole("button", {
        name: "زبان فارسی آزمایشی",
        exact: true,
      });
      await trigger.press("Enter");
      const automatic = page.getByRole("option", {
        name: "خودکار (زبان مرورگر)",
        selected: true,
      });
      await expect(automatic).toBeInViewport({ ratio: 1 });
      await automatic.click({ trial: true });
      const bounds = await toolbar.boundingBox();
      const option = await automatic.boundingBox();
      expect(bounds && option && option.y >= bounds.y + bounds.height).toBe(
        true
      );
      await page.keyboard.press("Escape");
      await expect(trigger).toBeFocused();
    });

    test("keeps the English policy readable inside the Persian interface", async ({
      page,
    }) => {
      await page.goto("/about/privacy-policy", {
        waitUntil: "domcontentloaded",
      });
      await waitForRouteReady(page);
      const panel = page.getByTestId("legal-reader");
      await expect(panel).toHaveAttribute("lang", "fa-IR");
      await expect(panel).toHaveCSS("direction", "rtl");
      const title = page.getByRole("main").getByRole("heading", { level: 1 });
      await expect(title).toHaveText("Privacy Policy");
      await expect(title).toHaveCSS("direction", "ltr");
      const toggle = panel.getByRole("button");
      await toggle.focus();
      await page.keyboard.press("Enter");
      await expect(toggle).toBeFocused();
      await expect(title).toHaveCSS("direction", "rtl");
      await expect(title).not.toHaveText("Privacy Policy");
      await expectNoHorizontalOverflow(page);
      await page.keyboard.press("Space");
      await expect(toggle).toBeFocused();
      await expect(title).toHaveText("Privacy Policy");
      await expect(title).toHaveCSS("direction", "ltr");
      await expect(panel).toHaveCSS("direction", "rtl");
    });
  });

  test.describe("Japanese browser language", () => {
    test.use({
      locale: "ja-JP",
      devRoutes: ["/about", "/about/tech", "/about/tech/wallet-authentication"],
    });
    test("keeps Tech and the wallet guide in Japanese across navigation", async ({
      page,
    }) => {
      await page.goto("/about/tech", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      await expect(page).toHaveTitle("技術 | 概要");
      const main = page.getByRole("main");
      await expect(
        main.getByRole("heading", { level: 1, name: "技術アップデート" })
      ).toBeVisible();
      const note = main.getByRole("link", {
        name: "ウォレット認証のアップグレード",
        exact: true,
      });
      await expect(note).toBeVisible();
      await expectNoHorizontalOverflow(page);
      await note.click();
      await expect(page).toHaveURL(/\/about\/tech\/wallet-authentication\/?$/);
      await expect(
        main.getByRole("heading", { level: 1, name: "ウォレット認証の更新" })
      ).toBeVisible();
      await expect(page).toHaveTitle("ウォレット認証の更新");
      await expect(main.getByRole("article")).toHaveAttribute("lang", "ja-JP");
      await expect(
        main.getByRole("link", { name: "技術に戻る" })
      ).toHaveAttribute("href", "/about/tech");
      await expectNoHorizontalOverflow(page);
    });

    test("keeps the English legal original available after switching with the keyboard", async ({
      page,
    }) => {
      await page.goto("/about/privacy-policy", {
        waitUntil: "domcontentloaded",
      });
      await waitForRouteReady(page);
      const heading = page.getByRole("main").getByRole("heading", { level: 1 });
      await expect(heading).toHaveText("Privacy Policy");
      const language = () =>
        heading.evaluate((element) =>
          element.closest("[lang]")?.getAttribute("lang")
        );
      await expect.poll(language).toBe("en-US");
      const panel = page.getByTestId("legal-reader");
      await expect(panel).toHaveAttribute("lang", "ja-JP");
      const button = panel.getByRole("button");
      await expect(button).toHaveAccessibleName(/\S+/);
      const initial = await button.innerText();
      await expectKeyboardFocusOutline(page, button);
      await page.keyboard.press("Enter");
      await expect(button).toBeFocused();
      await expect(button).not.toHaveText(initial);
      await expect(panel.getByRole("status")).toHaveText(/\S+/);
      await expect.poll(language).toBe("ja-JP");
      await expect(heading).not.toHaveText("Privacy Policy");
      await expectNoHorizontalOverflow(page);
      await page.keyboard.press("Space");
      await expect(button).toBeFocused();
      await expect(button).toHaveText(initial);
      await expect(heading).toHaveText("Privacy Policy");
      await expect.poll(language).toBe("en-US");
    });

    test("localizes the About index and keyboard skip link after hydration", async ({
      page,
    }) => {
      await page.goto("/about", { waitUntil: "domcontentloaded" });
      await waitForRouteReady(page);
      const heading = page.getByRole("heading", {
        level: 1,
        name: "6529について",
        exact: true,
      });
      await expect(heading).toBeVisible();
      await expect
        .poll(() =>
          heading.evaluate((element) =>
            element.closest("[lang]")?.getAttribute("lang")
          )
        )
        .toBe("ja-JP");
      const skipLink = page.getByRole("link", {
        name: "メインコンテンツへスキップ",
        exact: true,
      });
      await expect(skipLink).toHaveAttribute("lang", "ja-JP");
      await expectKeyboardFocusOutline(page, skipLink);
      await expect(skipLink).toBeInViewport();
      const beforeSkip = page.url();
      await page.keyboard.press("Enter");
      const main = page.getByRole("main");
      await expect(main).toHaveCount(1);
      await expect(main).toHaveAttribute("id", "main-content");
      await expect(main).toBeFocused();
      expect(page.url()).toBe(beforeSkip);
      await expectNoHorizontalOverflow(page);
    });
  });

  test("should load the about/the-memes page", async ({ page }) => {
    await page.goto("/about/the-memes", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(page).toHaveTitle("The Memes | About");
    await expectNoHorizontalOverflow(page);
    const text = page.getByText("large edition, CC0 (public domain) NFTs");
    await expect(text).toBeVisible();
  });

  test("should display AboutGradients Page", async ({ page }) => {
    await page.goto("/about/6529-gradient", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(page).toHaveTitle("6529 Gradient | About");
    await expectNoHorizontalOverflow(page);

    const gradients = page.locator('[src="/gradients-preview.png"]');
    await expect(gradients).toBeVisible();

    const text = page.getByText("We encourage social experimentation");
    await expect(text).toBeVisible();
  });

  test("should display AboutSubscriptions Page", async ({ page }) => {
    await page.goto("/about/subscriptions", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);
    await expect(page).toHaveTitle("Subscription Minting | About");
    await expectNoHorizontalOverflow(page);

    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Subscription Minting",
      })
    ).toBeVisible();
    await expect(
      page.getByRole("heading", {
        level: 2,
        name: "How it Works",
      })
    ).toBeVisible();
    await expect(page.getByText("Fill Balance", { exact: true })).toBeVisible();

    await page
      .getByRole("button", { name: /Open About contents navigation/i })
      .click();
    const contentsMenu = page.getByRole("menu");
    await expect(contentsMenu).toBeVisible();
    await expect(
      contentsMenu.getByRole("menuitem", { name: /prenodes/i })
    ).toHaveCount(0);
    await expect(
      contentsMenu.getByText("About", { exact: true })
    ).toBeVisible();
    await expect(
      contentsMenu.getByRole("group", { name: "Safe Collecting", exact: true })
    ).toBeVisible();
    await expect(
      contentsMenu.getByRole("menuitem", { name: /Go to page: GDRC/i })
    ).toBeVisible();
    await expectNoHorizontalOverflow(page);
  });

  test("keeps About contents inactive until hydration makes the first click usable", async ({
    page,
  }) => {
    let releaseScripts = () => {};
    const scriptsReady = new Promise<void>((resolve) => {
      releaseScripts = resolve;
    });
    await page.route("**/*", async (route) => {
      if (route.request().resourceType() === "script") await scriptsReady;
      await route.continue();
    });
    try {
      // A section whose copy is in the server HTML. Minting and Subscription
      // Minting copy mounts only after hydration (purchasing content is never
      // server-rendered), so it cannot show the pre-hydration state.
      await page.goto("/about/faq", { waitUntil: "commit" });
      await expect(
        page.getByRole("heading", {
          level: 1,
          name: "6529 FAQ",
          exact: true,
        })
      ).toBeVisible();
      const contents = page.getByRole("button", {
        name: /Open About contents navigation/i,
      });
      await expect(contents).toBeDisabled();
      releaseScripts();
      await expect(contents).toBeEnabled();
      await contents.click();
      await expect(page.getByRole("menu")).toBeVisible();
      await expect(contents).toHaveAttribute("aria-expanded", "true");
    } finally {
      releaseScripts();
    }
  });

  test("should keep GDRC in view beside the narrow desktop menu", async ({
    page,
  }) => {
    // Reproduce the reported failure inside the narrow desktop sidebar band.
    await page.setViewportSize({ width: 1054, height: 900 });
    await page.goto("/about/gdrc1", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);

    const layoutRoot = page.locator(".layout-root");
    await expect(layoutRoot).toHaveAttribute("data-mobile", "false");
    await expect(layoutRoot).toHaveAttribute("data-narrow", "true");
    await expect(layoutRoot).toHaveAttribute("data-right-open", "false");

    await page
      .getByRole("button", { name: "Primary navigation", exact: true })
      .click();
    await expect(layoutRoot).toHaveAttribute("data-offcanvas", "true");

    const gdrcArticle = layoutRoot.getByRole("article");
    await expect(gdrcArticle).toHaveCount(1);
    await expect
      .poll(() =>
        gdrcArticle.evaluate((article) => {
          const { left, right } = article.getBoundingClientRect();
          return left >= 0 && right <= document.documentElement.clientWidth;
        })
      )
      .toBe(true);
    await expectNoHorizontalOverflow(page);
  });

  test("should paint a keyboard focus outline on button links", async ({
    page,
  }) => {
    await page.goto("/about/minting", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);

    const mintLink = page.getByRole("link", {
      name: "Mint the latest Meme Card",
    });
    await expect(mintLink).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);

    // The global link reset used to cancel every focus-visible:tw-outline-*
    // utility, so a Tab stop on a ButtonLink painted no indicator at all.
    await expectKeyboardFocusOutline(page, mintLink);
  });

  test("should not paint a focus outline on button links for pointer focus", async ({
    page,
  }) => {
    await page.goto("/about/minting", { waitUntil: "domcontentloaded" });
    await waitForRouteReady(page);

    const mintLink = page.getByRole("link", {
      name: "Mint the latest Meme Card",
    });
    await expect(mintLink).toBeVisible();

    await expectNoOutlineOnPointerFocus(page, mintLink);
  });
});
