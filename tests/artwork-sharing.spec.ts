import type { Locator, Page, Route } from "@playwright/test";
import { readFile } from "node:fs/promises";

import ar from "../i18n/catalogs/artwork-share/ar.json";
import de from "../i18n/catalogs/artwork-share/de-DE.json";
import en from "../i18n/catalogs/artwork-share/en-US.json";
import fr from "../i18n/catalogs/artwork-share/fr-FR.json";
import ja from "../i18n/catalogs/artwork-share/ja-JP.json";
import { gotoDocumentWithTransientRetry } from "./support/routeReadiness";
import {
  expect,
  expectAxeClean,
  expectNoHorizontalOverflow,
  test,
} from "./testHelpers";

// Image preparation has a 30-second application timeout; allow it to settle
// before checking layout, including a small margin for rendering the PNG.
const ARTWORK_PREPARATION_TIMEOUT_MS = 35000;

const FORMATS = [
  { name: "Feed · 4:5", key: "portrait", width: 1080, height: 1350 },
  { name: "Square · 1:1", key: "square", width: 1080, height: 1080 },
  { name: "Story · 9:16", key: "story", width: 1080, height: 1920 },
  { name: "Landscape · 1.91:1", key: "landscape", width: 1200, height: 630 },
] as const;

const ARTWORKS = [
  { name: "Meme", path: "/the-memes/1", kind: "memes", tokenId: "1" },
  {
    name: "Gradient",
    path: "/6529-gradient/1",
    kind: "gradient",
    tokenId: "1",
  },
  {
    name: "NextGen",
    path: "/nextgen/token/10000000315",
    kind: "nextgen",
    tokenId: "10000000315",
  },
] as const;

async function expectDialogFits(page: Page, dialog: Locator) {
  await expectNoHorizontalOverflow(page);
  const dimensions = await dialog.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
    left: element.getBoundingClientRect().left,
    right: element.getBoundingClientRect().right,
    viewportWidth: window.innerWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(
    dimensions.clientWidth + 1
  );
  expect(dimensions.left).toBeGreaterThanOrEqual(0);
  expect(dimensions.right).toBeLessThanOrEqual(dimensions.viewportWidth);
}

async function expectCanonicalShareLinks(
  dialog: Locator,
  canonicalUrl: string
) {
  const x = dialog.getByRole("link", { name: "Share on X", exact: true });
  const facebook = dialog.getByRole("link", { name: "Facebook", exact: true });
  const farcaster = dialog.getByRole("link", {
    name: "Farcaster",
    exact: true,
  });
  for (const link of [x, facebook, farcaster]) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
  const xUrl = new URL((await x.getAttribute("href"))!);
  expect(xUrl.hostname).toBe("x.com");
  expect(xUrl.searchParams.get("text")).toContain(`\n${canonicalUrl}`);
  const facebookUrl = new URL((await facebook.getAttribute("href"))!);
  expect(facebookUrl.hostname).toBe("www.facebook.com");
  expect(facebookUrl.searchParams.get("u")).toBe(canonicalUrl);
  const farcasterUrl = new URL((await farcaster.getAttribute("href"))!);
  expect(farcasterUrl.hostname).toBe("farcaster.xyz");
  expect(farcasterUrl.searchParams.get("embeds[]")).toBe(canonicalUrl);
  await dialog
    .getByRole("button", { name: "Caption and link", exact: true })
    .click();
  await expect(
    dialog.getByRole("textbox", { name: "Caption and link" })
  ).toHaveValue(
    new RegExp(`${canonicalUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`)
  );
  await dialog
    .getByRole("button", { name: "Caption and link", exact: true })
    .click();
}

test.describe("Individual artwork sharing @readonly @surface", () => {
  for (const artwork of ARTWORKS) {
    test(`${artwork.name} offers accessible link sharing and social image downloads`, async ({
      page,
    }, testInfo) => {
      test.setTimeout(180000);
      // Native projects open a device share sheet; component tests cover that File handoff.
      test.skip(
        !testInfo.project.name.startsWith("web-"),
        "Browser downloads use the web flow; native sharesheets need device verification."
      );
      await gotoDocumentWithTransientRetry(
        page,
        `${artwork.path}?locale=en-US`
      );
      const trigger = page.getByTestId("artwork-share-trigger");
      await expect(trigger).toBeVisible({ timeout: 45000 });
      if (artwork.kind === "nextgen") {
        const originalImage = page
          .locator('section[aria-label$=" artwork"] img')
          .first();
        await expect
          .poll(() =>
            originalImage.evaluate(
              (image: HTMLImageElement) =>
                image.complete && image.naturalWidth > 0
            )
          )
          .toBe(true);
        await expect(originalImage).not.toHaveAttribute(
          "src",
          /pebbles-loading/
        );
      }
      await trigger.scrollIntoViewIfNeeded();
      await expect(trigger).toHaveAccessibleName("Share artwork");
      await expect(trigger).toHaveText("");
      await page.screenshot({
        path: testInfo.outputPath(`${artwork.kind}-artwork-controls.png`),
      });
      await trigger.click({ trial: true });
      await expect
        .poll(() =>
          trigger.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            return [0.5, 0.75].map((fraction) => {
              const target = document.elementFromPoint(
                bounds.left + bounds.width * fraction,
                bounds.top + bounds.height / 2
              );
              return target !== null && element.contains(target);
            });
          })
        )
        .toEqual([true, true]);
      await trigger.focus();
      await trigger.press("Enter");
      const dialog = page.getByRole("dialog", {
        name: "Share artwork",
        exact: true,
      });
      const close = dialog.getByRole("button", {
        name: "Close artwork sharing",
      });
      await expect(dialog).toBeVisible();
      await expect(close).toBeFocused();
      const initialPreview = dialog.getByRole("img", {
        name: /^Share image for /,
      });
      await expect(initialPreview).toBeVisible({
        timeout: ARTWORK_PREPARATION_TIMEOUT_MS,
      });
      await expect(initialPreview).toBeInViewport();
      await expect(
        dialog.getByTestId("artwork-image-primary")
      ).toBeInViewport();
      await expectCanonicalShareLinks(dialog, `https://6529.io${artwork.path}`);
      await expect(
        dialog.getByRole("button", { name: "Copy link", exact: true })
      ).toBeVisible();
      await expect(
        dialog.getByRole("button", { name: "Copy caption", exact: true })
      ).toBeVisible();
      await expectDialogFits(page, dialog);

      await close.press("Shift+Tab");
      const reverseFocus = await dialog.evaluate((element) => ({
        insideDialog: element.contains(document.activeElement),
        browserChrome:
          !document.hasFocus() && document.activeElement === document.body,
      }));
      // Native dialogs may cycle through browser chrome, but never the background page.
      expect(reverseFocus.insideDialog || reverseFocus.browserChrome).toBe(
        true
      );
      await page.keyboard.press("Tab");
      await expect(close).toBeFocused();

      const formats = artwork.kind === "memes" ? FORMATS : [FORMATS[0]];
      for (const format of formats) {
        await test.step(`${format.name} exports a ${format.width}×${format.height} PNG`, async () => {
          const formatSelect = dialog.getByRole("combobox", {
            name: "Image format",
          });
          await formatSelect.selectOption(format.key);
          await expect(formatSelect).toHaveValue(format.key);
          const preview = dialog.getByRole("img", {
            name: /^Share image for /,
          });
          await expect(preview).toBeVisible({
            timeout: ARTWORK_PREPARATION_TIMEOUT_MS,
          });
          await expect
            .poll(() =>
              preview.evaluate((image: HTMLImageElement) => image.naturalWidth)
            )
            .toBe(format.width);
          expect(
            await preview.evaluate(
              (image: HTMLImageElement) => image.naturalHeight
            )
          ).toBe(format.height);
          await expectDialogFits(page, dialog);
          await dialog.screenshot({
            path: testInfo.outputPath(
              `${artwork.kind}-${format.key}-share-dialog.png`
            ),
          });

          const downloadPromise = page.waitForEvent("download");
          await dialog
            .getByRole("link", { name: "Download image", exact: true })
            .click();
          const download = await downloadPromise;
          expect(download.suggestedFilename()).toBe(
            `6529-${artwork.kind}-${artwork.tokenId}-${format.key}.png`
          );
          const downloadedPath = await download.path();
          expect(downloadedPath).not.toBeNull();
          const png = await readFile(downloadedPath!);
          expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
          expect(png.readUInt32BE(16)).toBe(format.width);
          expect(png.readUInt32BE(20)).toBe(format.height);
        });
      }

      await expectAxeClean(page, {
        include: ["dialog[open]"],
        route: artwork.path,
      });
      await dialog.evaluate((element) => element.scrollTo({ top: 0 }));
      await dialog.screenshot({
        path: testInfo.outputPath(`${artwork.kind}-share-dialog.png`),
      });
      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });
  }
});

// The real PNG downloads are covered above. Isolate keyboard and language
// transitions from the export service's latency and availability.
const EXPORT_ROUTE = "**/api/og-metadata/nfts/**";
const PREVIEW_RESPONSE = {
  contentType: "image/png",
  body: Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
    "base64"
  ),
};

async function openArtwork(
  page: Page,
  path = ARTWORKS[0].path + "?locale=en-US",
  locale = "en-US",
  labels = en
): Promise<{ dialog: Locator; trigger: Locator }> {
  await gotoDocumentWithTransientRetry(page, path);
  const trigger = page.getByTestId("artwork-share-trigger");
  await expect(trigger).toBeVisible({ timeout: 45000 });
  await expect(trigger).toHaveAttribute("lang", locale);
  await expect(trigger).toHaveAccessibleName(labels["artworkShare.title"]);
  await expectAxeClean(page, {
    include: ['[data-testid="artwork-share-trigger"]'],
  });
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await expect(trigger).toBeFocused();
  await trigger.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAttribute("lang", locale);
  await expect(dialog).toHaveAccessibleName(labels["artworkShare.title"]);
  const close = dialog.getByRole("button", {
    name: labels["artworkShare.close"],
  });
  await expect(close).toBeFocused();
  return { dialog, trigger };
}

test.describe("Artwork sharing keyboard and languages @readonly @surface", () => {
  test.describe.configure({ timeout: 120000 });
  test("keyboard retry, focus continuity and late responses", async ({
    page,
  }) => {
    await page.route(EXPORT_ROUTE, (route) =>
      route.fulfill({ contentType: "text/plain", body: "invalid" })
    );
    const { dialog, trigger } = await openArtwork(page);
    const status = dialog.getByRole("figure").getByRole("status");
    const error = dialog.getByRole("alert");
    const retry = dialog.getByRole("button", { name: "Try again" });
    const format = dialog.getByRole("combobox", { name: "Image format" });
    const captionAndLink = dialog.getByRole("button", {
      name: "Caption and link",
    });
    const held: Route[] = [];
    await expect(error).toBeVisible();
    await expect(status).toHaveText("");
    await page.route(EXPORT_ROUTE, (route) => {
      held.push(route);
    });
    await page.keyboard.press("Tab");
    await expect(retry).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("Preparing your image…");
    const live = await status.evaluateHandle((node) => node);
    await expect.poll(() => held.length).toBe(1);
    await expect(format).toBeFocused();
    await expect(format).toBeInViewport();
    await held[0]!.fulfill({ contentType: "text/plain", body: "invalid" });
    await expect(error).toBeVisible();
    await expect(format).toBeFocused();
    await expectDialogFits(page, dialog);
    await expectAxeClean(page, { include: ["dialog[open]"] });
    await page.keyboard.press("Shift+Tab");
    await expect(retry).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("Preparing your image…");
    await expect.poll(() => held.length).toBe(2);
    await expect(format).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(captionAndLink).toBeFocused();
    await held[1]!.fulfill(PREVIEW_RESPONSE);
    await expect(status).toHaveText("Image ready to share.");
    expect(
      await live.evaluate((node) => node.isConnected && node.textContent)
    ).toBe("Image ready to share.");
    await expect(captionAndLink).toBeFocused();
    await format.focus();
    await page.keyboard.press("ArrowDown");
    await expect(status).toHaveText("Preparing your image…");
    await expect.poll(() => held.length).toBe(3);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await held[2]!.fulfill({ contentType: "text/plain", body: "invalid" });
    await expect(trigger).toBeFocused();
  });

  test("repeated keyboard copy announces fresh results and prevents duplicate writes", async ({
    page,
  }) => {
    await page.route(EXPORT_ROUTE, (route) => route.fulfill(PREVIEW_RESPONSE));
    const { dialog, trigger } = await openArtwork(page);
    const clipboard = await page.evaluateHandle(() => {
      const fixture = {
        writes: 0,
        settle: undefined as ((allowed: boolean) => void) | undefined,
        writeText() {
          fixture.writes += 1;
          return new Promise<void>((resolve, reject) => {
            fixture.settle = (allowed) => {
              if (allowed) resolve();
              else reject(new DOMException("denied", "NotAllowedError"));
            };
          });
        },
      };
      Object.defineProperty(navigator, "clipboard", {
        configurable: true,
        value: fixture,
      });
      return fixture;
    });
    const statuses = dialog.getByRole("status");
    const success = en["artworkShare.copied"];
    const failure = en["artworkShare.copyError"];
    const link = dialog.getByRole("textbox", { name: "Artwork link" });
    const caption = dialog.getByRole("textbox", { name: "Caption and link" });
    const linkCopy = dialog.getByRole("button", { name: /copy link/i });
    const captionCopy = dialog.getByRole("button", { name: /copy caption/i });
    const pendingState = async (button: Locator) => {
      await expect(button).toHaveAttribute("aria-disabled", "true");
      await expect(button).toHaveAttribute("aria-busy", "true");
      await expect(button).toBeFocused();
      await expect(statuses.filter({ hasText: success })).toHaveCount(0);
    };
    let denials = 0;
    const deniedState = async (field: Locator) => {
      denials += 1;
      await expect(statuses.filter({ hasText: failure })).toHaveCount(denials);
      await expect(field).toBeFocused();
      await expect
        .poll(async () =>
          field.evaluate((el) => {
            const input = el as HTMLInputElement | HTMLTextAreaElement;
            return (
              input.selectionStart === 0 &&
              input.selectionEnd === input.value.length &&
              input.value.length > 0
            );
          })
        )
        .toBe(true);
    };
    let writes = 0;
    for (const [button, field] of [
      [linkCopy, link],
      [captionCopy, caption],
    ] as const) {
      await button.focus();
      for (const allowed of [true, true, false]) {
        writes += 1;
        await page.keyboard.press("Enter");
        await pendingState(button);
        await page.keyboard.press("Space");
        expect(await clipboard.evaluate((state) => state.writes)).toBe(writes);
        await clipboard.evaluate((state, ok) => state.settle!(ok), allowed);
        if (allowed) {
          await expect(statuses.filter({ hasText: success })).toHaveCount(1);
        } else {
          await deniedState(field);
        }
      }
    }
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test.describe("Arabic artwork caption", () => {
    test.use({ locale: "ar" });

    test("keeps artist and collection separate in the RTL caption", async ({
      page,
    }) => {
      await page.route(EXPORT_ROUTE, (route) => route.fulfill(PREVIEW_RESPONSE));
      const { dialog } = await openArtwork(page, ARTWORKS[0].path, "ar", ar);
      const name = ar["artworkShare.captionLabel"];
      await dialog.getByRole("button", { name, exact: true }).click();
      const caption = dialog.getByRole("textbox", { name });
      await expect(caption).toHaveCSS("direction", "rtl");
      await expect(caption).toHaveValue(/\u2068[^\n]+\u2069 · \u2068[^\n]+\u2069/u);
    });
  });

  // The explicit French query should win over a Japanese browser preference.
  for (const { locale, path, labels } of [
    { locale: "fr-FR", path: ARTWORKS[0].path + "?locale=fr-FR", labels: fr },
    { locale: "de-DE", path: ARTWORKS[1].path, labels: de },
    { locale: "ja-JP", path: ARTWORKS[2].path, labels: ja },
  ]) {
    test.describe(`${locale} artwork share`, () => {
      test.use({
        locale: locale === "fr-FR" ? "ja-JP" : locale,
        viewport: { width: 320, height: 680 },
      });
      test("switches format with keyboard and exposes localized caption", async ({
        page,
      }, testInfo) => {
        await page.route(EXPORT_ROUTE, (route) =>
          route.fulfill(PREVIEW_RESPONSE)
        );
        const { dialog, trigger } = await openArtwork(
          page,
          path,
          locale,
          labels
        );
        await expect(page.locator("html")).toHaveAttribute(
          "lang",
          locale === "fr-FR" ? "ja-JP" : locale
        );
        const select = dialog.getByRole("combobox", {
          name: labels["artworkShare.format"],
        });
        await expect(select).toBeVisible();
        await expect(dialog.getByRole("img")).toBeVisible();
        await page.keyboard.press("Tab");
        await expect(select).toBeFocused();
        await page.keyboard.press("ArrowDown");
        await expect(select).toHaveValue("square");
        await expect(select).toBeFocused();
        await expect(select.getByRole("option", { selected: true })).toHaveText(
          labels["artworkShare.format.square"]
        );
        const status = dialog.getByRole("figure").getByRole("status");
        await expect(status).toHaveText(labels["artworkShare.ready"], {
          timeout: ARTWORK_PREPARATION_TIMEOUT_MS,
        });
        const copy = dialog.getByRole("button", {
          name: labels["artworkShare.copyCaption"],
        });
        await expect(copy).toBeVisible();
        await expect(copy).toHaveText(labels["artworkShare.copyCaption"]);
        await expectDialogFits(page, dialog);
        await expectAxeClean(page, { include: ["dialog[open]"] });
        await dialog.screenshot({ path: testInfo.outputPath(`${locale}.png`) });
        await page.keyboard.press("Escape");
        await expect(dialog).toBeHidden();
        await expect(trigger).toBeFocused();
      });
    });
  }
});
