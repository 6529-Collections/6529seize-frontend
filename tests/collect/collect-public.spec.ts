import { expect, test, type Locator, type Page } from "@playwright/test";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { installSectionTrackingFixture } from "../support/sectionTrackingFixture";
import {
  routeAppKitConnectorImages,
  routeAppKitHostedReads,
} from "../support/appKitHostedReads";
import { installLocalCountryCheck } from "../support/localCountryCheck";
import { installSurfaceSimulation } from "../support/surfaceSimulation";

test.beforeEach(async ({ page, baseURL }) => {
  await installLocalCountryCheck(page, baseURL);
});

test("Collected tracking follows nested scrolling and keyboard actions", async ({
  page,
}) => {
  // Exercise real browser geometry and activation without sending analytics.
  const { seen, clicked } = await installSectionTrackingFixture(
    page,
    `
    <main aria-label="Collected test" style="height:240px;overflow:auto">
      <section data-profile-section="Collection summary" style="height:110px">
        <h1 data-profile-section-anchor="Collection summary">Collection</h1>
        <button data-profile-action="Details">Details</button>
        <span data-profile-action="Complete my set"><a href="/collect?address=private">Complete my set</a></span>
      </section>
      <section data-profile-section="Collection details" hidden style="height:110px">
        <h2>Collection details</h2>
      </section>
      <div style="height:700px"></div>
      <section data-profile-section="Artwork">
        <article data-profile-section-anchor="Artwork" style="height:160px"><a href="/the-memes/1" data-profile-action="Open artwork">First artwork</a></article>
        <div style="height:700px"></div>
        <article data-profile-section-anchor="Artwork" style="height:160px"><a href="/the-memes/2" data-profile-action="Open artwork"><span>Artwork</span></a></article>
      </section>
    </main>
  `,
    `
        import { COLLECTED_SECTIONS, getCollectedClick } from './components/user/collected/collectedTracking';
        import { observeAnalyticsSections } from './services/analytics/sectionVisibility';
        const root = document.querySelector('main');
        observeAnalyticsSections({ root, attribute: 'data-profile-section-anchor', sections: COLLECTED_SECTIONS, seen: new Set(), onSeen: section => append('Sections seen', section) });
        root.addEventListener('click', event => {
          const click = getCollectedClick(root, event.target);
          if (click) append('Actions clicked', click.section + ': ' + click.action);
        }, true);
        root.querySelector('button').addEventListener('click', event => {
          event.stopPropagation();
          const details = root.querySelector('[data-profile-section="Collection details"]');
          details.hidden = false;
          details.querySelector('h2').setAttribute('data-profile-section-anchor', 'Collection details');
        });
        root.querySelectorAll('a').forEach(link => link.addEventListener('click', event => event.preventDefault()));
      `
  );
  await expect(seen).toHaveText(["Collection summary"]);
  await page.getByRole("button", { name: "Details", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(seen).toHaveText(["Collection summary", "Collection details"]);
  await page.getByRole("link", { name: "Complete my set" }).click();
  await page.getByRole("link", { name: "Artwork", exact: true }).click();
  await expect(seen).toHaveText([
    "Collection summary",
    "Collection details",
    "Artwork",
  ]);
  await expect(clicked).toHaveText([
    "Collection summary: Details",
    "Collection summary: Complete my set",
    "Artwork: Open artwork",
  ]);
  await page
    .getByRole("heading", { name: "Collection", exact: true })
    .scrollIntoViewIfNeeded();
  await expect(seen).toHaveText([
    "Collection summary",
    "Collection details",
    "Artwork",
  ]);
});

const MEMES = "0x33fd426905f149f8376e227d0c9d3340aad17af1";
const ZERO = "0x0000000000000000000000000000000000000000";
const WETH = "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2";
const ROUTE_TRANSITION_TIMEOUT_MS = 20_000;
const assets = [1, 2, 3].map((id) => ({
  asset_key: `1:${MEMES}:${id}`,
  chain_id: 1,
  contract: MEMES,
  token_id: String(id),
  family: "memes",
  name: `Catalog artwork ${id}`,
  image_url: "https://collect-fixtures.test/art.jpeg",
  artist_ids: ["artist-1"],
  season: 1,
  traits: [],
  hodl_rate: 1,
  tdh_eligible: true,
}));
const catalog = {
  version: "fixture-catalog",
  chain_id: 1,
  seasons: [
    {
      id: 1,
      name: "Season 1",
      asset_keys: assets.map((asset) => asset.asset_key),
      current: false,
    },
  ],
  artists: [
    {
      id: "artist-1",
      name: "Catalog artist",
      asset_keys: assets.map((asset) => asset.asset_key),
      collaboration_asset_keys: [],
    },
  ],
  pebbles_traits: [
    { trait: "Palette", values: ["Blue", "Red"] },
    { trait: "Size", values: ["Small", "Large"] },
    { trait: "Traced", values: ["Yes", "No"] },
  ],
  tdh_snapshot: null,
};

const listings = assets.slice(0, 2).map((asset, index) => ({
  asset,
  order: {
    identity: {
      protocol_address: "0x0000000000000068f116a894984e2db1123eb395",
      order_hash: `0x${String(index + 1).repeat(64)}`,
    },
    asset_key: asset.asset_key,
    maker: "0x0000000000000000000000000000000000000011",
    recipient: ZERO,
    side: "LISTING",
    quantity: "1",
    currency: ZERO,
    total_wei: index ? "24217345000000000" : "10000000000000000",
    net_wei: index ? "24217345000000000" : "10000000000000000",
    fees: [],
    start_time: "1",
    end_time: "2000000000",
  },
}));

function listingsFor(family: string | null) {
  if (family !== "gradients" && family !== "pebbles") return listings;
  const contract =
    family === "gradients"
      ? "0x0c58ef43ff3032005e472cb5709f8908acb00205"
      : "0x45882f9bc325e14fbb298a1df930c43a874b83ae";
  return listings.map((item, index) => {
    const token_id = String(family === "pebbles" ? 10000000001 + index : index);
    const asset_key = `1:${contract}:${token_id}`;
    return {
      ...item,
      asset: { ...item.asset, family, contract, token_id, asset_key },
      order: { ...item.order, asset_key },
    };
  });
}

async function waitForCollectClientReady(page: Page) {
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Build your collection",
      exact: true,
    })
  ).toHaveAttribute("data-client-ready", "true", {
    timeout: ROUTE_TRANSITION_TIMEOUT_MS,
  });
}

async function mockCatalog(
  page: Page,
  state: {
    fail: boolean;
    empty?: boolean;
    offerCount?: number;
    waitForListings?: Promise<void>;
  } = { fail: false }
) {
  const mutations: string[] = [];
  const listing = listings[0]!.order;
  const offers = Array.from({ length: state.offerCount ?? 0 }, (_, index) => ({
    ...listing,
    identity: {
      ...listing.identity,
      order_hash: `0x${(index + 1).toString(16).padStart(64, "0")}`,
    },
    side: "OFFER",
    currency: WETH,
  }));
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) {
      if (/\/(collect|market)\//.test(url.pathname))
        mutations.push(url.pathname);
      await route.abort("blockedbyclient");
      return;
    }
    if (url.hostname === "collect-fixtures.test") {
      await route.fulfill({
        path: path.resolve("public/the-memes-4.jpeg"),
        contentType: "image/jpeg",
      });
      return;
    }
    if (url.pathname === "/api/collect/catalog") {
      await route.fulfill({ json: catalog });
      return;
    }
    if (url.pathname === "/api/collect/capabilities") {
      await route.fulfill({
        json: {
          version: "fixture",
          chain_id: 1,
          profile_scope: "PROFILE",
          families: ["memes", "gradients", "pebbles"],
          actions: ["BUY", "OFFER", "LIST", "ACCEPT"].map((action) => ({
            action,
            enabled: true,
            reason: null,
          })),
          provider: "fixture",
          creator_fees: "REQUIRED",
          platform_fee_bps: 0,
        },
      });
      return;
    }
    if (url.pathname === "/api/market/batch-capabilities") {
      await route.fulfill({
        json: {
          available: true,
          chain_id: 1,
          currency: ZERO,
          execution_policy: "ALL_OR_REVERT",
          max_orders: 128,
          max_allocations: 256,
          max_calldata_bytes: 1048576,
        },
      });
      return;
    }
    if (url.pathname === "/api/collect/assets") {
      if (state.fail)
        await route.fulfill({
          status: 503,
          json: { error: "Catalog temporarily unavailable" },
        });
      else {
        const query = url.searchParams.get("query") ?? "";
        const data = assets.filter(
          (asset) => asset.name.includes(query) || asset.token_id === query
        );
        await route.fulfill({
          json: {
            data,
            count: data.length,
            page: 1,
            next: false,
            catalog_version: catalog.version,
          },
        });
      }
      return;
    }
    if (url.pathname === "/api/market/listings") {
      await state.waitForListings;
      if (state.fail) {
        await route.fulfill({
          status: 503,
          json: { error: "Listings temporarily unavailable" },
        });
        return;
      }
      await route.fulfill({
        json: {
          entries: state.empty
            ? []
            : listingsFor(url.searchParams.get("family")),
          next: null,
          checked_at: new Date().toISOString(),
          complete: true,
        },
      });
      return;
    }
    if (url.pathname === "/api/collect/tdh-listings") {
      await route.fulfill({
        json: {
          family: url.searchParams.get("family") ?? "memes",
          snapshot_id: "tdh-fixture",
          catalog_version: catalog.version,
          status: "FRESH",
          coverage_complete: true,
          evaluated_ask_count: 2,
          observed_at: new Date().toISOString(),
          next: null,
          entries: [...listingsFor(url.searchParams.get("family"))]
            .reverse()
            .map((item, index) => ({
              ...item,
              available_quantity: "1",
              purchase_quantity: "1",
              purchase_cost_wei: item.order.total_wei,
              rate_hundredths: index === 0 ? "400" : "100",
              base_tdh_per_day_hundredths: index === 0 ? "400" : "100",
            })),
        },
      });
      return;
    }
    if (url.pathname === "/api/market/orders") {
      const isForFirstArtwork =
        url.searchParams.get("side") === "OFFER" &&
        url.searchParams.get("asset_key") === listing.asset_key;
      await route.fulfill({
        json: { orders: isForFirstArtwork ? offers : [], next: null },
      });
      return;
    }
    await route.continue();
  });
  return mutations;
}

async function noHorizontalOverflow(page: Page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
}

async function listingActionsFit(page: Page, selectedId?: number) {
  await noHorizontalOverflow(page);
  for (const id of [1, 2]) {
    const action = page.getByRole("button", {
      name:
        id === selectedId
          ? `Remove Catalog artwork ${id} from selection`
          : `Add Catalog artwork ${id} to selection`,
      exact: true,
    });
    const card = page.locator("article").filter({ has: action });
    const artwork = card.getByRole("img", {
      name: `Catalog artwork ${id}`,
      exact: true,
    });
    await expect
      .poll(() =>
        artwork.evaluate(
          (node) =>
            node instanceof HTMLImageElement &&
            node.complete &&
            node.naturalWidth > 0
        )
      )
      .toBe(true);
    const actionBounds = (await action.boundingBox())!;
    const cardBounds = (await card.boundingBox())!;
    const phone = page.viewportSize()!.width < 640;
    const minTarget = phone ? 40 : 44;
    const menu = card.getByRole("button", {
      name: `More trading actions for Catalog artwork ${id}`,
      exact: true,
    });
    const menuBounds = (await menu.boundingBox())!;
    expect(actionBounds.width).toBeGreaterThanOrEqual(minTarget);
    expect(actionBounds.height).toBeGreaterThanOrEqual(minTarget);
    expect(menuBounds.y).toBeCloseTo(actionBounds.y, 0);
    expect(actionBounds.x).toBeCloseTo(cardBounds.x, 0);
    expect(menuBounds.x - actionBounds.x - actionBounds.width).toBeCloseTo(
      8,
      0
    );
    expect(menuBounds.x + menuBounds.width).toBeCloseTo(
      cardBounds.x + cardBounds.width,
      0
    );
    const price = card.getByText(id === 1 ? "0.01 ETH" : "0.0243 ETH", {
      exact: true,
    });
    await expect(price).toBeVisible();
    const priceBounds = (await price.boundingBox())!;
    expect(priceBounds.y + priceBounds.height).toBeLessThan(actionBounds.y);
    if (phone) {
      expect(actionBounds.height).toBe(40);
      expect(menuBounds.width).toBe(40);
      expect(menuBounds.height).toBe(40);
    }
    if (id === 2) expect(priceBounds.height).toBeLessThanOrEqual(24);
  }
}

test.beforeEach(async ({ baseURL, context }, info) => {
  if (info.project.name === "capacitor-android-sim") {
    await installSurfaceSimulation(context, info.project.name, baseURL);
  }
  expect(
    new URL(baseURL ?? "").hostname,
    "Fixture tests only run against an isolated local frontend"
  ).toMatch(/^(localhost|127\.0\.0\.1)$/);
  await context.addCookies([
    { name: "essential-cookies-consent", value: "true", url: baseURL! },
    { name: "performance-cookies-consent", value: "false", url: baseURL! },
  ]);
});

test("listing selection carries across browsing and opens one wallet-gated purchase review", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.goto("/collect?collection=memes&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  await expect(
    page.getByRole("heading", { name: "Build your collection", exact: true })
  ).toBeVisible();
  const addFirst = page.getByRole("button", {
    name: "Add Catalog artwork 1 to selection",
    exact: true,
  });
  await addFirst.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const selection = page.getByRole("region", {
    name: "Selected NFTs",
    exact: true,
  });
  await expect(
    selection.getByText("1 selected", { exact: true })
  ).toBeVisible();
  await listingActionsFit(page, 1);
  await page
    .getByRole("button", {
      name: "Add Catalog artwork 2 to selection",
      exact: true,
    })
    .click();
  await expect(
    selection.getByText("2 selected", { exact: true })
  ).toBeVisible();
  await expect(selection).toBeInViewport();
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-catalog-selection.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "TDH", exact: true }).click();
  await expect(
    selection.getByText("2 selected", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Remove Catalog artwork 1 from selection",
      exact: true,
    })
    .click();
  await expect(
    selection.getByText("1 selected", { exact: true })
  ).toBeVisible();
  await page
    .getByRole("button", {
      name: "Add Catalog artwork 1 to selection",
      exact: true,
    })
    .click();
  const review = selection.getByRole("button", {
    name: "Review purchase",
    exact: true,
  });
  await review.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog).toHaveAttribute("aria-modal", "true");
  await expect(dialog).toHaveCSS("font-family", /Montserrat/);
  const checkoutSurface = page
    .getByRole("dialog")
    .locator(":scope > div")
    .first();
  const checkoutBounds = await checkoutSurface.evaluate((node) => {
    const rect = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    return {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      position: style.position,
      transform: style.transform,
      className: node.className,
    };
  });
  await info.attach("checkout-bounds", {
    body: JSON.stringify(checkoutBounds),
    contentType: "application/json",
  });
  expect(checkoutBounds.position).toBe("fixed");
  expect(checkoutBounds.x).toBe(0);
  expect(checkoutBounds.y).toBe(0);
  expect(checkoutBounds.width).toBe(page.viewportSize()!.width);
  expect(checkoutBounds.height).toBe(page.viewportSize()!.height);
  if (info.project.name === "capacitor-android-sim") {
    await expect(
      dialog.getByText("Trading is not available in the mobile app yet.", {
        exact: false,
      })
    ).toBeVisible();
  } else {
    await expect(
      dialog.getByRole("button", { name: "Connect wallet", exact: true })
    ).toBeVisible();
  }
  await expect(
    dialog.getByRole("button", { name: "Review live total", exact: true })
  ).toBeDisabled();
  await expect(
    dialog.getByRole("button", { name: "Review live total", exact: true })
  ).toBeInViewport();
  if (page.viewportSize()!.width < 1024) {
    const changeDestination = dialog.getByRole("button", {
      name: "Change",
      exact: true,
    });
    await changeDestination.click();
    const destinationSheet = page.getByRole("dialog", { name: "Deliver to" });
    await expect(
      destinationSheet.getByRole("textbox", {
        name: "Or enter a wallet address directly",
        exact: true,
      })
    ).toBeVisible();
    await destinationSheet.getByRole("button", { name: "Done" }).click();
    await expect(destinationSheet).toHaveCount(0);
    await expect(changeDestination).toBeFocused();
  }
  const all = dialog.getByRole("checkbox", { name: "Select all", exact: true });
  await expect(all).toBeChecked();
  const firstItem = dialog.getByRole("checkbox", {
    name: "Select Catalog artwork 1",
    exact: true,
  });
  await firstItem.uncheck();
  await expect(all).toHaveJSProperty("indeterminate", true);
  await expect(firstItem).toHaveCSS("background-color", "rgb(38, 39, 43)");
  await expect(
    dialog.getByText("1 of 2 selected", { exact: true })
  ).toBeVisible();
  await all.check();
  await expect(all).toHaveJSProperty("indeterminate", false);
  await expect(
    dialog.getByText("2 of 2 selected", { exact: true })
  ).toBeVisible();
  await expect
    .poll(() =>
      dialog.evaluate((node) => node.contains(document.activeElement))
    )
    .toBe(true);
  await page.keyboard.press("Tab");
  await expect
    .poll(() =>
      dialog.evaluate((node) => node.contains(document.activeElement))
    )
    .toBe(true);
  const backgroundReview = page.getByRole("button", {
    name: "Review purchase",
    exact: true,
    includeHidden: true,
  });
  await expect
    .poll(() =>
      backgroundReview.evaluate((node) => Boolean(node.closest("[inert]")))
    )
    .toBe(true);
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-selection-review.png"),
    fullPage: false,
  });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(review).toBeFocused();
  // The local Next.js issues badge can cover this bottom bar on a phone.
  // Collapse the developer control without bypassing the product's click target.
  const collapseIssues = page.getByRole("button", {
    name: "Collapse issues badge",
    exact: true,
  });
  if (await collapseIssues.isVisible()) await collapseIssues.click();
  await selection.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(selection).toHaveCount(0);
  expect(mutations).toEqual([]);
});

test("listing action choices hand off to one review and return focus to the card", async ({
  page,
}, info) => {
  const offerCount = 20;
  const mutations = await mockCatalog(page, { fail: false, offerCount });
  await page.goto("/collect?collection=memes&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  const title = "Catalog artwork 1";
  const trigger = page.getByRole("button", {
    name: `More trading actions for ${title}`,
    exact: true,
  });
  const viewport = page.viewportSize()!;
  const mobile = viewport.width < 1024;
  const role = mobile ? "button" : "menuitem";
  const choices = ["Make an offer", "List", "Review offers"];
  const chooser = mobile
    ? page.getByRole("dialog", { name: title, exact: true }).filter({
        has: page.getByRole(role, {
          name: `Review offers: ${title}`,
          exact: true,
        }),
      })
    : page.getByRole("menu");
  const dialogs = page.getByRole("dialog");
  const reviewContent = page
    .getByRole("dialog")
    .locator("[data-collect-trade-content]");

  for (const width of mobile ? [360, 390] : [viewport.width]) {
    await page.setViewportSize({
      width,
      height: width === 360 ? 640 : viewport.height,
    });
    await trigger.scrollIntoViewIfNeeded();
    const scrollBefore = await page.evaluate(() => window.scrollY);
    for (const name of choices) {
      await trigger.press("Enter");
      const choice = chooser.getByRole(role, {
        name: `${name}: ${title}`,
        exact: true,
      });
      await expect(choice).toBeVisible();
      await expect(dialogs).toHaveCount(mobile ? 1 : 0);
      if (mobile && name === choices[0]) {
        await page.screenshot({
          path: info.outputPath(`collect-artwork-actions-${width}.png`),
          animations: "disabled",
        });
      }

      await choice.click();
      await expect(reviewContent).toBeVisible();
      await expect(chooser).toHaveCount(0);
      await expect(dialogs).toHaveCount(1);
      if (mobile && name === "Make an offer") {
        const duration = reviewContent.getByRole("button", {
          name: /^Order duration/,
        });
        await expect(duration).toContainText("7 days");
        await duration.click();
        const durationSheet = page.getByRole("dialog", {
          name: "Order duration",
        });
        await durationSheet
          .getByRole("radio", { name: "Custom…" })
          .locator("..")
          .click();
        await expect(durationSheet).toHaveCount(0);
        await expect(duration).toBeFocused();
        await expect(
          reviewContent.getByLabel("Expiry date and time")
        ).toBeVisible();
      }
      if (name === "Review offers") {
        const orderBook = page
          .getByRole("dialog")
          .locator("[data-collect-order-book]");
        const footer = page
          .getByRole("dialog")
          .locator("[data-collect-order-footer]");
        const orders = orderBook.getByRole("radio");
        const reviewTerms = footer.getByRole("button", {
          name: "Review exact terms",
          exact: true,
        });
        await expect(orders).toHaveCount(offerCount);
        await expect(orderBook).toHaveCSS("overflow-y", "auto");
        await expect(reviewTerms).toBeInViewport({ ratio: 1 });
        await page.screenshot({
          path: info.outputPath(`collect-pinned-order-footer-${width}.png`),
          animations: "disabled",
        });
        const beforeSelection = (await footer.boundingBox())!;

        await orderBook.getByRole("radio").last().locator("..").click();
        await expect(orders.last()).toBeChecked();
        expect(
          await orderBook.evaluate((element) => element.scrollTop)
        ).toBeGreaterThan(0);
        const afterSelection = (await footer.boundingBox())!;
        expect(afterSelection.y + afterSelection.height).toBeCloseTo(
          beforeSelection.y + beforeSelection.height,
          0
        );
        await expect(reviewTerms).toBeInViewport({ ratio: 1 });
        await expect(
          footer.getByRole("textbox", { name: "Quantity", exact: true })
        ).toBeInViewport({ ratio: 1 });
        await expect(
          page.getByRole("dialog").locator("[data-collect-trade-wallet]")
        ).toBeInViewport({ ratio: 1 });
      }
      await dialogs.getByRole("button", { name: "Close", exact: true }).click();
      await expect(dialogs).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect
        .poll(() => page.evaluate(() => window.scrollY))
        .toBe(scrollBefore);
    }
  }
  expect(mutations).toEqual([]);
});

test("group offer prices remain per NFT and survive a return to browsing", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.goto("/collect?collection=memes&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  for (const id of [1, 2]) {
    await page
      .getByRole("button", {
        name: `Add Catalog artwork ${id} to selection`,
        exact: true,
      })
      .click();
  }
  const open = page.getByRole("button", { name: "Plan offers", exact: true });
  await open.click();
  await expect(
    page.getByRole("heading", { name: "Plan offers", exact: true })
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const first = page.getByRole("textbox", {
    name: "WETH price per NFT for Catalog artwork 1",
    exact: true,
  });
  const second = page.getByRole("textbox", {
    name: "WETH price per NFT for Catalog artwork 2",
    exact: true,
  });
  await first.fill("0.005");
  await second.fill("0.012");
  await expect(
    page.getByRole("textbox", { name: "Offer budget (WETH)", exact: true })
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Review offer for Catalog artwork 1",
      exact: true,
    })
  ).toBeDisabled();
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-group-offers.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Back to collecting", exact: true })
    .click();
  await expect(open).toBeFocused();
  await expect(
    page.getByRole("heading", { name: "Plan offers", exact: true })
  ).toBeHidden();
  await open.click();
  await expect(first).toHaveValue("0.005");
  await expect(second).toHaveValue("0.012");
  expect(mutations).toEqual([]);
});

test("set planning is the default and navigation opens observed listings", async ({
  page,
  isMobile,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.goto("/collect", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  await expect(
    page.getByRole("form", { name: "Complete a full set", exact: true })
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(
    page.getByRole("heading", { name: "Build your collection", exact: true })
  ).toHaveCSS("font-family", /Montserrat/);
  expect(
    await page.evaluate(() =>
      Array.from(document.fonts).some(
        (face) =>
          (face.family === "Montserrat" || face.family === '"Montserrat"') &&
          face.status === "loaded"
      )
    )
  ).toBe(true);
  const copies = page.getByRole("textbox", {
    name: "Copies per NFT",
    exact: true,
  });
  const copiesHint =
    "Total copies to hold of each NFT, including copies already in your profile.";
  await expect(copies).toHaveAccessibleDescription(copiesHint);
  if (page.viewportSize()!.width >= 1024) {
    await expect(copies).toHaveCSS("width", "112px");
    const hintBounds = (await page.getByText(copiesHint).boundingBox())!;
    expect(hintBounds.width).toBeGreaterThan(112);
    expect(hintBounds.height).toBeLessThanOrEqual(40);
  }
  const accessibility = await new AxeBuilder({ page })
    .include("[data-collect-page]")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations).toEqual([]);
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-default-planner.png"),
    fullPage: true,
  });
  const lowestListings = page.getByRole("button", {
    name: "Lowest listings",
    exact: true,
  });
  if (isMobile) await lowestListings.tap();
  else await lowestListings.click();
  await expect(lowestListings).toHaveAttribute("aria-pressed", "true", {
    timeout: ROUTE_TRANSITION_TIMEOUT_MS,
  });
  await expect(page.getByText("0.01 ETH", { exact: true })).toBeVisible({
    timeout: ROUTE_TRANSITION_TIMEOUT_MS,
  });
  const priceDisclosure = page
    .getByText("0.0243 ETH", { exact: true })
    .locator("xpath=ancestor::summary");
  const exactPrice = page.getByText("0.024217345 ETH", { exact: true });
  await expect(priceDisclosure).toBeVisible();
  await expect(exactPrice).toBeHidden();
  const viewport = page.viewportSize()!;
  const widths =
    viewport.width < 640 ? [320, 360, 390] : [640, 1232, viewport.width];
  for (const width of widths) {
    await page.setViewportSize({ ...viewport, width });
    await priceDisclosure.focus();
    await page.keyboard.press("Enter");
    await expect(exactPrice).toBeVisible();
    await listingActionsFit(page);
    await page.screenshot({
      path: info.outputPath(`collect-listing-prices-${width}.png`),
      fullPage: true,
    });
    await priceDisclosure.click();
    await expect(exactPrice).toBeHidden();
  }
  await page.setViewportSize(viewport);
  await page.screenshot({
    path: info.outputPath("collect-lowest.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Complete a set", exact: true })
    .click();
  await expect(
    page.getByRole("form", { name: "Complete a full set", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("tablist", { name: "Build toward", exact: true })
  ).toHaveCSS("height", "32px");
  const fullSet = page.getByRole("tab", { name: "Full set", exact: true });
  const season = page.getByRole("tab", { name: "Season", exact: true });
  await fullSet.focus();
  await fullSet.press("ArrowRight");
  await expect(season).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("form", { name: "Complete a season", exact: true })
  ).toBeVisible();
  await expect(season).toBeFocused();
  if (page.viewportSize()!.width < 1024) {
    const target = page.getByRole("button", { name: /^Season / });
    await target.click();
    const sheet = page.getByRole("dialog", { name: "Season" });
    await expect(sheet.getByRole("heading", { name: "Season" })).toBeVisible();
    await expect(sheet.getByRole("searchbox")).toHaveCount(0);
    await sheet
      .getByRole("radio", { name: "Season 1" })
      .locator("xpath=..")
      .click();
    await expect(sheet).toHaveCount(0);
    await expect(target).toContainText("Season 1");
    await expect(target).toBeFocused();
  } else {
    const target = page.getByRole("combobox", { name: "Season", exact: true });
    await target.fill("Season 1");
    await target.press("ArrowDown");
    await target.press("Enter");
    await expect(target).toHaveValue("Season 1");
    await expect(target).toBeFocused();
  }
  await expect(
    page.getByRole("button", { name: "Connect wallet", exact: true }).last()
  ).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-season-public.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("collecting tools stay on one line and scroll into keyboard focus on narrow screens", async ({
  page,
  browserName,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto("/collect", { waitUntil: "domcontentloaded" });
  await waitForCollectClientReady(page);
  await page.evaluate(() => document.fonts.ready);
  const navigation = page.getByRole("group", { name: "Collecting tools" });
  const completeSet = navigation.getByRole("button", {
    name: "Complete a set",
    exact: true,
  });
  const lowest = navigation.getByRole("button", {
    name: "Lowest listings",
    exact: true,
  });
  const tdh = navigation.getByRole("button", { name: "TDH", exact: true });
  for (const name of ["Complete a set", "Lowest listings", "TDH"]) {
    const button = navigation.getByRole("button", { name, exact: true });
    const label = button.getByText(name, { exact: true });
    await expect(label).toHaveCSS("white-space", "nowrap");
    const dimensions = await label.evaluate((element) => ({
      height: element.getBoundingClientRect().height,
      lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
    }));
    expect(dimensions.height).toBeLessThanOrEqual(dimensions.lineHeight + 1);
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  expect(
    await navigation.evaluate(
      (element) => element.scrollWidth > element.clientWidth
    )
  ).toBe(true);
  // WebKit's default settings use Option-Tab to include clickable controls.
  const nextToolKey = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const previousToolKey =
    browserName === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab";
  await completeSet.focus();
  await page.keyboard.press(nextToolKey);
  await expect(lowest).toBeFocused();
  await page.keyboard.press(nextToolKey);
  await expect(tdh).toBeFocused();
  await expect
    .poll(() => navigation.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  const navigationBox = (await navigation.boundingBox())!;
  const tdhBox = (await tdh.boundingBox())!;
  expect(tdhBox.x + tdhBox.width).toBeLessThanOrEqual(
    navigationBox.x + navigationBox.width
  );
  await page.screenshot({
    path: info.outputPath("collect-tools-scrolled-focus.png"),
    fullPage: true,
  });
  await page.keyboard.press("Enter");
  await expect(tdh).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/intent=tdh/);
  await page.keyboard.press(previousToolKey);
  await page.keyboard.press(previousToolKey);
  await expect(completeSet).toBeFocused();
  await expect
    .poll(() => navigation.evaluate((element) => element.scrollLeft))
    .toBe(0);
  await page.keyboard.press("Enter");
  await expect(completeSet).toHaveAttribute("aria-pressed", "true");
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-tools-one-line.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("collecting tools stay pinned while scrolling each phone view", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.setViewportSize({ width: 360, height: 420 });
  await page.goto("/collect?intent=artist", { waitUntil: "domcontentloaded" });
  await waitForCollectClientReady(page);
  const collectPage = page.getByRole("main").locator("[data-collect-page]");
  await expect(
    page.getByText(
      "Complete a set, discover listings or find the most TDH for your ETH.",
      { exact: true }
    )
  ).toHaveCSS("text-wrap-style", "pretty");
  const navigation = page.getByRole("group", { name: "Collecting tools" });
  const bar = page
    .getByRole("group", { name: "Collecting tools" })
    .locator("..");
  await expect(bar).toHaveCSS("position", "sticky");
  await expect(bar).toHaveCSS("border-bottom-width", "1px");

  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 420 });
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const name of ["Complete a set", "Lowest listings", "TDH"]) {
      const mode = navigation.getByRole("button", { name, exact: true });
      await mode.click();
      await expect(mode).toHaveAttribute("aria-pressed", "true");
      if (name === "Complete a set") {
        await page.getByRole("tab", { name: "Artist", exact: true }).click();
        const form = page.getByRole("form", { name: "Collect an artist" });
        await expect(form).toHaveCSS("padding-top", "0px");
        await expect(form).toHaveCSS("border-top-width", "0px");
      } else {
        await expect(page.getByRole("article").first()).toBeVisible();
      }

      await collectPage.evaluate((element) => {
        const bottom = window.scrollY + element.getBoundingClientRect().bottom;
        window.scrollTo(0, bottom - window.innerHeight / 2);
      });
      await expect
        .poll(() =>
          bar.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const pageBounds = element.parentElement?.getBoundingClientRect();
            return {
              fullBleed:
                bounds.left === pageBounds?.left &&
                bounds.right === pageBounds?.right,
              pinned:
                Math.abs(
                  bounds.top - parseFloat(getComputedStyle(element).top)
                ) < 1,
              visibleAtTop: element.contains(
                document.elementFromPoint(bounds.left + 24, bounds.top + 24)
              ),
            };
          })
        )
        .toEqual({ fullBleed: true, pinned: true, visibleAtTop: true });
      if (info.project.use.isMobile) {
        expect(await bar.boundingBox()).toMatchObject({ x: 0, width });
      }
      await noHorizontalOverflow(page);
      await page.screenshot({
        path: info.outputPath(
          `collect-sticky-${width}-${name.toLowerCase().replaceAll(" ", "-")}.png`
        ),
      });
    }
  }

  if (info.project.name === "capacitor-android-sim") {
    await page.evaluate(() => window.scrollTo(0, 0));
    const nativeHeader = page
      .getByRole("main")
      .locator("xpath=ancestor::*[@data-wave-swipe-page]/*[1]");
    const header = (await nativeHeader.boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const x = header.x + header.width / 2;
    const y = header.y + header.height / 2;
    try {
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x, y }],
      });
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x, y: y + 180 }],
      });
      await expect(page.locator("html")).toHaveAttribute(
        "data-pull-to-refresh-active",
        "true"
      );
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await expect(page.locator("html")).not.toHaveAttribute(
        "data-pull-to-refresh-active"
      );
    } finally {
      await touch.detach();
    }
  }
  expect(mutations).toEqual([]);
});

async function expectCenteredCollectPage(heading: Locator) {
  const geometry = await heading.evaluate((element) => {
    const container = element.closest("header")?.parentElement;
    const parent = container?.parentElement;
    if (!container || !parent) {
      throw new Error("Collecting page container is missing");
    }
    const bounds = container.getBoundingClientRect();
    const parentBounds = parent.getBoundingClientRect();
    const style = getComputedStyle(parent);
    const left = parentBounds.left + parseFloat(style.paddingLeft);
    const right = parentBounds.right - parseFloat(style.paddingRight);
    return {
      width: bounds.width,
      center: (bounds.left + bounds.right) / 2,
      availableCenter: (left + right) / 2,
    };
  });
  expect(geometry.width).toBeLessThanOrEqual(768);
  expect(geometry.center).toBeCloseTo(geometry.availableCenter, 0);
}

test("collecting and orders center their content, use the app font and keep private activity wallet gated", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  if ((page.viewportSize()?.width ?? 0) > 600) {
    await page.setViewportSize({ width: 1920, height: 900 });
  }
  await page.goto("/collect", { waitUntil: "domcontentloaded" });
  const collectHeading = page.getByRole("heading", {
    name: "Build your collection",
    exact: true,
  });
  await expect(collectHeading).toHaveAttribute("data-client-ready", "true");
  await expectCenteredCollectPage(collectHeading);
  const collectBounds = await collectHeading.boundingBox();
  await page.goto("/collect/orders", { waitUntil: "domcontentloaded" });
  const heading = page.getByRole("heading", { name: "Orders", exact: true });
  await expect(heading).toBeVisible();
  await expectCenteredCollectPage(heading);
  const ordersBounds = await heading.boundingBox();
  expect(ordersBounds?.x).toBeCloseTo(collectBounds?.x ?? -1, 0);
  expect(ordersBounds?.width).toBeLessThanOrEqual(768);
  await page.evaluate(() => document.fonts.ready);
  await expect(heading).toHaveCSS("font-family", /Montserrat/);
  const main = page.getByRole("main");
  await expect(
    main.getByText("Connect to view your private order activity.", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    main.getByRole("button", { name: "Connect wallet", exact: true })
  ).toBeEnabled();
  await expect(
    main.getByRole("button", { name: "Cancel order", exact: true })
  ).toHaveCount(0);
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-orders-guest.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("returning from an artwork restores the collection and collecting mode", async ({
  page,
  baseURL,
}) => {
  if (
    baseURL &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)
  ) {
    // Prepare the dev route before measuring navigation and browser Back.
    const ready = await page.request.get("/6529-gradient/0");
    expect(ready.ok()).toBe(true);
  }
  const mutations = await mockCatalog(page);
  await page.goto("/collect?collection=gradients&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  const artwork = page.getByRole("link", {
    name: "View Catalog artwork 1",
    exact: true,
  });
  await expect(artwork).toBeVisible();
  await artwork.click();
  await expect(page).toHaveURL(/\/6529-gradient\/0$/);
  await page.goBack();
  await waitForCollectClientReady(page);
  await expect(
    page.getByRole("button", { name: /^Collection\b/ })
  ).toContainText("Gradients");
  await expect(
    page.getByRole("button", { name: "Lowest listings", exact: true })
  ).toHaveAttribute("aria-pressed", "true");
  await expect(artwork).toBeVisible();
  await noHorizontalOverflow(page);
  expect(mutations).toEqual([]);
});

test("short set setups gain keyboard scroll clearance", async ({ page }) => {
  await mockCatalog(page);
  for (const intent of ["season", "full_set"] as const) {
    await page.goto(`/collect?collection=memes&intent=${intent}`, {
      waitUntil: "domcontentloaded",
    });
    const formName =
      intent === "season" ? "Complete a season" : "Complete a full set";
    await expect(
      page.getByRole("form", { name: formName, exact: true })
    ).toBeVisible();
    const surface = page
      .getByRole("form", { name: formName, exact: true })
      .locator("xpath=ancestor::div[contains(@class, 'tailwind-scope')][1]");
    const readPadding = () =>
      surface.evaluate((element) =>
        Number.parseFloat(getComputedStyle(element).paddingBottom)
      );
    for (const name of ["Copies per NFT", "Budget cap (ETH, optional)"]) {
      await expect(page.getByRole("textbox", { name, exact: true })).toHaveCSS(
        "font-size",
        "16px"
      );
    }
    const restingPadding = await readPadding();
    await page.evaluate(() =>
      document.documentElement.style.setProperty(
        "--native-keyboard-inset-bottom",
        "320px"
      )
    );
    await expect.poll(readPadding).toBeGreaterThan(restingPadding + 300);
  }
});

test("artist choices stay scrollable and searchable on mobile and desktop", async ({
  page,
}, info) => {
  await mockCatalog(page);
  await page.route("**/api/collect/catalog", async (route) => {
    await route.fulfill({
      json: {
        ...catalog,
        artists: Array.from({ length: 30 }, (_, index) => ({
          id: `artist-${index + 1}`,
          name: `Catalog artist ${index + 1}`,
          asset_keys: assets.map((asset) => asset.asset_key),
          collaboration_asset_keys: [],
        })),
      },
    });
  });
  await page.goto("/collect?collection=memes&intent=artist", {
    waitUntil: "domcontentloaded",
  });
  if (page.viewportSize()!.width < 1024) {
    const artist = page.getByRole("button", { name: /^Artist / });
    await artist.click();
    const sheet = page.getByRole("dialog", { name: "Artist" });
    await expect(sheet.getByRole("heading", { name: "Artist" })).toBeVisible();
    const search = sheet.getByRole("combobox", { name: "Search artists" });
    await expect(search).toBeVisible();
    const choices = sheet.getByRole("listbox", { name: "Artist" });
    expect(await choices.getByRole("option").count()).toBeLessThan(30);
    expect(
      await choices.evaluate(
        (element) => element.scrollHeight > element.clientHeight
      )
    ).toBe(true);
    await search.focus();
    await expect(search).toHaveAttribute("aria-expanded", "true");
    await search.press("End");
    const lastArtist = choices.getByRole("option", {
      name: "Catalog artist 30",
    });
    await expect(lastArtist).toBeVisible();
    await expect(lastArtist).toHaveCSS("background-color", "rgb(38, 39, 43)");
    await expect(lastArtist).toHaveCSS("box-shadow", "none");
    await search.press("Enter");
    await expect(sheet).toHaveCount(0);
    await expect(artist).toContainText("Catalog artist 30");
    await artist.click();
    await search.fill("Catalog artist 30");
    await expect(
      choices.getByRole("option", { name: "Catalog artist 30" })
    ).toBeVisible();
    await page.screenshot({
      path: info.outputPath("collect-artist-sheet.png"),
    });
    await search.fill("not in this catalog");
    await expect(
      sheet.getByText("No matches. Try another name.")
    ).toBeVisible();
    await search.fill("Catalog artist 20");
    await expect(
      choices.getByRole("option", { name: "Catalog artist 30" })
    ).toHaveCount(0);
    await choices.getByRole("option", { name: "Catalog artist 20" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(artist).toContainText("Catalog artist 20");
    await expect(artist).toBeFocused();
  } else {
    const artist = page.getByRole("combobox", { name: "Artist", exact: true });
    await artist.click();
    const choices = page.getByRole("listbox");
    await expect(choices).toBeVisible();
    expect(
      await choices.evaluate(
        (element) => element.getBoundingClientRect().height
      )
    ).toBeLessThanOrEqual(257);
    const lastArtist = choices.getByRole("option", {
      name: "Catalog artist 30",
      exact: true,
    });
    await lastArtist.hover();
    await expect(lastArtist).toHaveCSS("background-color", "rgb(38, 39, 43)");
    await expect(lastArtist).toHaveCSS("box-shadow", "none");
    await choices
      .getByRole("option", { name: "Catalog artist 30", exact: true })
      .click();
    await expect(artist).toHaveValue("Catalog artist 30");
    await artist.click();
    await artist.fill("Catalog artist 20");
    await expect(
      choices.getByRole("option", { name: "Catalog artist 20", exact: true })
    ).toBeVisible();
  }
  await noHorizontalOverflow(page);
});

test("one collection selector stays available across set, listings and future TDH", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.goto("/collect?collection=gradients&intent=full_set", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  const collection = page.getByRole("button", { name: /^Collection\b/ });
  await expect(collection).toContainText("Gradients");
  await expect(
    page.getByRole("textbox", { name: "Copies per NFT", exact: true })
  ).toHaveCount(0);
  const mobileLayout = page.viewportSize()!.width < 1024;
  const chooseCollection = (name: string) =>
    mobileLayout
      ? page
          .getByRole("dialog", { name: "Collection" })
          .getByRole("radio", { name, exact: true })
          .locator("..")
          .click()
      : page.getByRole("option", { name, exact: true }).click();

  await collection.focus();
  await collection.press("Enter");
  if (mobileLayout) {
    const sheet = page.getByRole("dialog", { name: "Collection" });
    await expect(
      sheet.getByRole("heading", { name: "Collection" })
    ).toBeVisible();
    await expect(sheet.getByRole("searchbox")).toHaveCount(0);
    const choices = sheet.getByRole("radio");
    await expect(choices).toHaveCount(3);
    await expect(choices.first()).toHaveAccessibleName("The Memes");
    await expect(choices.nth(1)).toHaveAccessibleName("Gradients");
    await expect(choices.nth(1)).toBeChecked();
    await expect(choices.last()).toHaveAccessibleName("Pebbles · NextGen");
    await page.screenshot({
      path: info.outputPath("collect-collection-sheet.png"),
      animations: "disabled",
    });
    const close = sheet.getByRole("button", { name: "Close", exact: true });
    const firstOption = sheet.getByRole("radio").first().locator("..");
    const closeBounds = (await close.boundingBox())!;
    const optionBounds = (await firstOption.boundingBox())!;
    expect(
      optionBounds.y - closeBounds.y - closeBounds.height
    ).toBeGreaterThanOrEqual(15);
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(collection).toBeFocused();
    await collection.click();
  } else {
    const options = page.getByRole("option");
    await expect(options.first()).toHaveCSS("font-family", /Montserrat/);
    await expect(options).toHaveText([
      "The Memes",
      "Gradients",
      "Pebbles · NextGen",
    ]);
    const listbox = page.getByRole("listbox");
    await expect(listbox).toBeFocused();
    await expect(listbox).toHaveCSS("outline-color", "rgba(0, 0, 0, 0)");
    await listbox.press("ArrowDown");
    const keyboardOption = page.getByRole("option", {
      name: "Pebbles · NextGen",
      exact: true,
    });
    await expect(keyboardOption).toHaveAttribute("data-focus");
    await expect(keyboardOption).toHaveCSS(
      "background-color",
      "rgb(38, 39, 43)"
    );
    await expect(keyboardOption).toHaveCSS(
      "box-shadow",
      /rgb\(147, 147, 159\).*2px 0px 0px 0px inset/
    );
    await listbox.press("Escape");
    await collection.click();
    const hoveredOption = page.getByRole("option", {
      name: "The Memes",
      exact: true,
    });
    await hoveredOption.hover();
    await expect(hoveredOption).toHaveCSS(
      "background-color",
      "rgb(38, 39, 43)"
    );
    await expect(hoveredOption).toHaveCSS("box-shadow", "none");
    await page.screenshot({
      path: info.outputPath("collect-option-hover.png"),
    });
  }
  await chooseCollection("Pebbles · NextGen");
  await expect(collection).toBeFocused();
  await expect(page).toHaveURL(/collection=pebbles/);
  await expect(
    page.getByRole("form", { name: "Complete a Pebbles set", exact: true })
  ).toBeVisible();
  if (mobileLayout) {
    const set = page.getByRole("button", { name: /^Set\b/ });
    await set.click();
    const setSheet = page.getByRole("dialog", { name: "Set", exact: true });
    await setSheet
      .getByRole("combobox", { name: "Search", exact: true })
      .fill("Palette");
    await setSheet
      .getByRole("option", { name: "Palette", exact: true })
      .click();
    await expect(setSheet).toHaveCount(0);
    await expect(set).toContainText("Palette");
    await expect(set).toBeFocused();
  }
  await page
    .getByRole("button", { name: "Lowest listings", exact: true })
    .click();
  await expect(collection).toContainText("Pebbles · NextGen");
  await page.getByRole("button", { name: "TDH", exact: true }).click();
  await expect(collection).toContainText("Pebbles · NextGen");
  await page
    .getByRole("button", { name: "Reach target TDH", exact: true })
    .click();
  await expect(collection).toContainText("Pebbles · NextGen");
  await expect(
    page.getByRole("form", { name: "Reach target TDH", exact: true })
  ).toBeVisible();
  await expect(page).toHaveURL(/collection=pebbles/);
  await collection.click();
  await chooseCollection("Gradients");
  await expect(page).toHaveURL(/collection=gradients/);
  await expect(page).toHaveURL(/view=projection/);
  await expect(
    page.getByRole("form", { name: "Reach target TDH", exact: true })
  ).toBeVisible();
  const viewport = page.viewportSize()!;
  for (const width of viewport.width < 640 ? [360, 390] : [1440]) {
    await page.setViewportSize({ ...viewport, width });
    await noHorizontalOverflow(page);
    const view = page.getByRole("link", {
      name: "View Gradients",
      exact: true,
    });
    const inHeader = page
      .getByRole("heading", { name: "Build your collection", exact: true })
      .locator("xpath=ancestor::header[1]")
      .getByRole("link", { name: "View Gradients", exact: true });
    await expect(view).toBeVisible();
    if (width < 640) {
      await expect(inHeader).toHaveCount(0);
      const viewBounds = (await view.boundingBox())!;
      const triggerBounds = (await collection.boundingBox())!;
      expect(viewBounds.y + viewBounds.height).toBeLessThanOrEqual(
        triggerBounds.y
      );
      expect(viewBounds.x + viewBounds.width).toBeCloseTo(
        triggerBounds.x + triggerBounds.width,
        0
      );
    } else {
      await expect(inHeader).toBeVisible();
    }
    await page.screenshot({
      path: info.outputPath(`collect-collection-target-${width}.png`),
      fullPage: true,
    });
  }
  await page
    .getByRole("button", { name: "Complete a set", exact: true })
    .click();
  await expect(collection).toContainText("Gradients");
  await expect(
    page.getByRole("textbox", { name: "Copies per NFT", exact: true })
  ).toHaveCount(0);
  await collection.click();
  await chooseCollection("The Memes");
  await expect(
    page.getByRole("textbox", { name: "Copies per NFT", exact: true })
  ).toBeVisible();
  expect(mutations).toEqual([]);
});

test("loading listings and an empty result stay clear without a wallet action", async ({
  page,
}, info) => {
  let releaseListings: (() => void) | undefined;
  const waitForListings = new Promise<void>((resolve) => {
    releaseListings = resolve;
  });
  const mutations = await mockCatalog(page, {
    fail: false,
    empty: true,
    waitForListings,
  });
  await page.goto("/collect?collection=memes&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  await expect(
    page.getByRole("status", { name: "Loading artwork", exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("collect-loading.png"),
    fullPage: true,
  });
  releaseListings?.();
  await expect(
    page.getByRole("heading", { name: "No listings found", exact: true })
  ).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Lowest listings", exact: true })
      .getByRole("alert")
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Review purchase", exact: true })
  ).toHaveCount(0);
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("collect-empty.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("listing errors remain distinct from empty results and support retry", async ({
  page,
}, info) => {
  const state = { fail: true };
  const mutations = await mockCatalog(page, state);
  await page.goto("/collect?collection=memes&intent=lowest", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  const alert = page
    .getByRole("alert")
    .filter({ hasText: "The catalog could not be loaded" });
  await expect(alert).toBeVisible({ timeout: 30000 });
  await page.screenshot({
    path: info.outputPath("collect-error.png"),
    fullPage: true,
  });
  state.fail = false;
  await alert.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Catalog artwork 1" })
  ).toBeVisible();
  await expect(alert).toHaveCount(0);
  await noHorizontalOverflow(page);
  expect(mutations).toEqual([]);
});

test("TDH preserves the selected collection and keeps projection as a separate keyboard-accessible view", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  await page.goto("/collect?intent=lowest&collection=pebbles", {
    waitUntil: "domcontentloaded",
  });
  await waitForCollectClientReady(page);
  const tab = page.getByRole("button", { name: "TDH", exact: true });
  await tab.focus();
  await tab.press("Enter");
  await expect(tab).toHaveAttribute("aria-pressed", "true", {
    timeout: ROUTE_TRANSITION_TIMEOUT_MS,
  });
  await expect(tab).toBeFocused();
  const collection = page.getByRole("button", { name: /^Collection\b/ });
  await expect(collection).toContainText("Pebbles · NextGen");
  await expect(page).toHaveURL(/collection=pebbles/);
  await expect(
    page.getByRole("region", { name: "Lowest cost TDH", exact: true })
  ).toBeVisible({ timeout: ROUTE_TRANSITION_TIMEOUT_MS });
  await expect(page.getByRole("article").first()).toContainText(
    "Catalog artwork 2"
  );
  const dailyTdh = page.getByRole("region", { name: "Find your daily TDH" });
  const placeholderColors = await dailyTdh
    .getByRole("textbox")
    .evaluateAll((fields) =>
      fields.map((field) => getComputedStyle(field, "::placeholder").color)
    );
  expect(placeholderColors).toEqual([
    "rgb(147, 147, 159)",
    "rgb(147, 147, 159)",
  ]);
  await expect(
    page.getByRole("combobox", { name: "Timeframe", exact: true })
  ).toHaveCount(0);
  const projection = page.getByRole("button", {
    name: "Reach target TDH",
    exact: true,
  });
  await projection.focus();
  await projection.press("Enter");
  const back = page.getByRole("button", {
    name: "Back to TDH listings",
    exact: true,
  });
  await expect(back).toBeFocused();
  await expect(
    page.getByRole("form", { name: "Reach target TDH", exact: true })
  ).toBeVisible();
  await expect(collection).toContainText("Pebbles · NextGen");
  await expect(page).toHaveURL(/collection=pebbles/);
  const mobileLayout = page.viewportSize()!.width < 1024;
  if (mobileLayout) {
    const timeframe = page.getByRole("button", { name: /^Timeframe\b/ });
    await expect(timeframe).toContainText("30 days");
    await timeframe.click();
    const timeframeSheet = page.getByRole("dialog", { name: "Timeframe" });
    await expect(
      timeframeSheet.getByRole("radio", { name: "30 days" })
    ).toBeChecked();
    await timeframeSheet
      .getByRole("radio", { name: "90 days" })
      .locator("..")
      .click();
    await expect(timeframeSheet).toHaveCount(0);
    await expect(timeframe).toContainText("90 days");
    await expect(timeframe).toBeFocused();
  } else {
    await expect(
      page.getByRole("combobox", { name: "Timeframe", exact: true })
    ).toHaveValue("30");
  }
  await expect(page.getByLabel("Target TDH", { exact: true })).toHaveValue("");
  const advanced = page.getByText("Advanced options", { exact: true });
  const details = page
    .getByText("Advanced options", { exact: true })
    .locator("..");
  const chevron = page
    .getByText("Advanced options", { exact: true })
    .locator("svg");
  await expect(advanced).toHaveCSS("list-style-type", "none");
  await expect(details).toHaveJSProperty("open", false);
  await advanced.press("Enter");
  await expect(details).toHaveJSProperty("open", true);
  await expect(chevron).toHaveCSS("transform", "matrix(-1, 0, 0, -1, 0, 0)");
  if (mobileLayout) {
    const targetDefinition = page.getByRole("button", {
      name: /^Target definition\b/,
    });
    await targetDefinition.click();
    const targetSheet = page.getByRole("dialog", { name: "Target definition" });
    await expect(
      targetSheet.getByRole("radio", { name: "Total TDH at the end" })
    ).toBeChecked();
    await targetSheet
      .getByRole("radio", { name: "Additional TDH above my baseline" })
      .locator("..")
      .click();
    await expect(targetSheet).toHaveCount(0);
    await expect(targetDefinition).toContainText(
      "Additional TDH above my baseline"
    );
    await expect(targetDefinition).toBeFocused();
  }
  await advanced.press("Enter");
  await expect(details).toHaveJSProperty("open", false);
  await expect(chevron).toHaveCSS("transform", "none");
  await page.screenshot({
    path: info.outputPath("collect-tdh-target.png"),
    fullPage: true,
  });
  await expect(
    page.getByRole("region", { name: "Lowest cost TDH", exact: true })
  ).toHaveCount(0);
  await back.press("Enter");
  await expect(projection).toBeFocused();
  await expect(page.getByRole("article").first()).toContainText(
    "Catalog artwork 2"
  );
  const viewport = page.viewportSize()!;
  const widths = viewport.width < 640 ? [320, 360, 390] : [viewport.width];
  for (const width of widths) {
    await page.setViewportSize({ ...viewport, width });
    await listingActionsFit(page);
    await page.screenshot({
      path: info.outputPath(`collect-tdh-prices-${width}.png`),
      fullPage: true,
    });
  }
  await page.setViewportSize(viewport);
  await page.screenshot({
    path: info.outputPath("collect-tdh-listings.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("Pebbles shows one profile row with two custody wallets and canonical Ultimate coverage", async ({
  page,
}, info) => {
  const mutations = await mockCatalog(page);
  const firstWallet = "0x0000000000000000000000000000000000000011";
  const secondWallet = "0x0000000000000000000000000000000000000022";
  const row = {
    owner: firstWallet,
    account_key: `${firstWallet}-${secondWallet}`,
    profile_id: "fixture-profile",
    custody_wallets: [firstWallet, secondWallet],
    handle: "fixture-collector",
    normalised_handle: "fixture-collector",
    consolidation_display: "fixture-collector",
    level: 1,
    tdh: 10,
    rep_score: 0,
    distinct_values_count: 2,
    token_values: [
      {
        value: "Blue",
        tokens: [10000000001],
        token_owners: [{ token_id: 10000000001, wallet: firstWallet }],
      },
      {
        value: "Red",
        tokens: [10000000002],
        token_owners: [{ token_id: 10000000002, wallet: secondWallet }],
      },
    ],
    trait_sets: { palette: 2, size: 2, traced: 2 },
  };
  await page.route("**/api/nextgen/collections/1/traits", (route) =>
    route.fulfill({ json: catalog.pebbles_traits })
  );
  await page.route("**/api/nextgen/collections/1/trait_sets/**", (route) =>
    route.fulfill({ json: { count: 1, data: [row], page: 1, next: false } })
  );
  await page.route(
    "**/api/nextgen/collections/1/ultimate_trait_set?**",
    (route) =>
      route.fulfill({ json: { count: 1, data: [row], page: 1, next: false } })
  );
  await page.goto("/nextgen/collection/pebbles/trait-sets", {
    waitUntil: "domcontentloaded",
  });
  await expect(
    page.getByText("Collector profiles: 1", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByText(
      "Set coverage includes all confirmed wallets in each profile.",
      { exact: true }
    )
  ).toBeVisible();
  await page
    .locator("details")
    .filter({ has: page.getByRole("link", { name: /fixture-collector/ }) })
    .locator("summary")
    .press("Enter");
  await expect(
    page.getByRole("link", {
      name: `Pebbles #1, held by ${firstWallet}`,
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("link", {
      name: `Pebbles #2, held by ${secondWallet}`,
      exact: true,
    })
  ).toBeVisible();
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("pebbles-profile-custody.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Ultimate", exact: true }).click();
  await expect(
    page.getByText("Palette values: 2", { exact: true })
  ).toBeVisible();
  await expect(page.getByText("Size values: 2", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Traced values: 2", { exact: true })
  ).toBeVisible();
  await expect(page.getByText("[object Object]", { exact: true })).toHaveCount(
    0
  );
  await noHorizontalOverflow(page);
  await page.screenshot({
    path: info.outputPath("pebbles-profile-ultimate.png"),
    fullPage: true,
  });
  expect(mutations).toEqual([]);
});

test("guest Orders restores focus on keyboard and pointer dismissal", async ({
  page,
  baseURL,
}) => {
  const mutations = await mockCatalog(page);
  // Keep the dev server's own hydration channel available. Wallet and
  // remote sockets stay offline for both keyboard and pointer activation.
  const local = new URL(baseURL!);
  await page.routeWebSocket(
    (url) =>
      url.protocol !== "ws:" ||
      url.host !== local.host ||
      url.pathname !== "/_next/hmr",
    (socket) => socket.close()
  );
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin !== local.origin) {
      await route.abort("blockedbyclient");
      return;
    }
    await route.fallback();
  });
  await installLocalCountryCheck(page, baseURL);
  await routeAppKitHostedReads(page);
  await routeAppKitConnectorImages(page);
  // Visit the same guest collection shell as the Orders privacy check.
  await page.goto("/collect", { waitUntil: "domcontentloaded" });
  const heading = page.getByRole("heading", {
    name: "Build your collection",
    exact: true,
  });
  await expect(heading).toHaveAttribute("data-client-ready", "true");
  await page.goto("/collect/orders", { waitUntil: "domcontentloaded" });
  const trigger = page.getByRole("main").getByRole("button", {
    name: "Connect wallet",
    exact: true,
  });
  const card = page.getByTestId("w3m-modal-card");
  await expect(trigger).toBeEnabled();
  await trigger.focus();
  await trigger.press("Enter");
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card).toHaveRole("dialog");
  await expect(card).toHaveAccessibleName("Connect Wallet");
  await expect(card).toHaveAttribute("aria-modal", "true");
  await expect(card).toBeFocused();
  const help = card.getByRole("button", {
    name: "What is a Wallet?",
    exact: true,
  });
  const close = card.getByRole("button", { name: "Close", exact: true });
  const search = card.getByRole("button", { name: /^Search Wallet\b/ });
  await expect(search).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(help).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(search).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(help).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await expect(close).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await expect(card).toBeVisible();
  await page.getByTestId("w3m-header-close").click();
  await expect(card).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(trigger).toBeEnabled();
  expect(mutations).toEqual([]);
});
