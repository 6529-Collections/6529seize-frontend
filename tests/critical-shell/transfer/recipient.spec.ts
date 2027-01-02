import { build } from "esbuild";
import path from "node:path";
import postcss from "postcss";
import tailwind from "tailwindcss";
import loadConfig from "tailwindcss/loadConfig";
import { test, expect } from "../../testHelpers";

test("keeps the selected transfer wallet visible through signing and confirmation", async ({
  page,
}) => {
  const fixture = path.resolve("tests/critical-shell/transfer/fixture.tsx");
  const script = await build({
    entryPoints: [fixture],
    bundle: true,
    write: false,
    jsx: "automatic",
    platform: "browser",
    define: { "process.env": "{}", "process.env.NODE_ENV": '"production"' },
    alias: Object.fromEntries(
      [
        "wagmi",
        "@/hooks/useIdentity",
        "@/hooks/useBrowserLocale",
        "@/hooks/useResolvedIpfsUrl",
        "@/helpers/image.helpers",
        "@/helpers/Helpers",
        "@/helpers/server.helpers",
        "@/services/api/identity-search-api",
        "@/hooks/desktop/useIsDesktopBrowserWallet",
        "@/services/desktop/desktopBrowserWallet",
        "@/services/desktop/continueInBrowser",
        "@/i18n/localeDictionaries",
      ].map((name) => [name, fixture])
    ),
  });
  const { css } = await postcss([
    tailwind({
      ...loadConfig(path.resolve("tailwind.config.ts")),
      content: [
        "components/nft-transfer/*.tsx",
        "components/common/Recipient*.tsx",
        "components/utils/button/*.ts",
      ],
    }),
  ]).process("@tailwind base; @tailwind utilities;", { from: undefined });
  await page.setContent(
    "<style>*{box-sizing:border-box}body{font:16px sans-serif}button,input{font:inherit}</style>"
  );
  await page.addStyleTag({ content: css });
  await page.addScriptTag({ content: script.outputFiles[0]!.text });
  await page.getByRole("button", { name: "Review", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Review transfer and select recipient",
  });
  const transfer = dialog.getByRole("button", {
    name: "Transfer",
    exact: true,
  });
  const input = dialog.getByRole("textbox", { name: "Recipient" });
  await expect(input).toBeFocused();
  await expect(transfer).toBeDisabled();
  const card = dialog.getByText("The Memes #595");
  await input.fill("collect");
  const result = dialog.getByRole("button", {
    name: /collector.*TDH: 128,450.*Level: 82/,
  });
  await expect(result).toBeVisible();
  const rect = await card.boundingBox();
  expect((await result.boundingBox())!.y).toBeGreaterThan(
    rect!.y + rect!.height
  );
  await input.fill("co");
  await expect(result).toHaveCount(0);
  await input.fill("collect");
  await result.press("Enter");
  await expect(dialog.getByRole("button", { name: "Change" })).toBeFocused();
  await expect(transfer).toBeDisabled();
  const wallet = dialog.getByRole("button", { name: /vault\.collector\.eth/ });
  const address = "0x2222222222222222222222222222222222222222";
  await wallet.click();
  await expect(wallet).toHaveAttribute("aria-pressed", "true");
  await expect(wallet.getByText(address)).toBeInViewport({ ratio: 1 });
  await expect(transfer).toBeEnabled();
  await dialog.getByRole("button", { name: "Change" }).click();
  await expect(input).toBeFocused();
  await expect(transfer).toBeDisabled();
  await input.fill("collect");
  await result.click();
  await expect(transfer).toBeDisabled();
  await wallet.click();
  await page.setViewportSize({ width: 390, height: 640 });
  await wallet.scrollIntoViewIfNeeded();
  await expect(wallet.getByText(address)).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true
  );
  await transfer.click();
  const receipt = page.getByRole("dialog");
  await expect(receipt).toHaveAccessibleName("Approve in your wallet");
  await page.keyboard.press("Escape");
  await expect(receipt.getByText(address)).toBeVisible();
  await page.evaluate(() => globalThis.dispatchEvent(new Event("approve")));
  await expect(receipt).toHaveAccessibleName("Waiting for confirmation");
  await expect(
    receipt.getByRole("link", { name: "View transaction" })
  ).toHaveAttribute("href", "https://example.org/tx/0x1234");
  await page.evaluate(() => globalThis.dispatchEvent(new Event("confirm")));
  await expect(receipt).toHaveAccessibleName("Transfer successful");
  await expect(receipt.getByText("Quantity: 4")).toBeVisible();
  await expect(receipt.getByText(address)).toBeVisible();
  await receipt.getByRole("button", { name: "Done" }).click();
  await expect(receipt).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Review", exact: true })
  ).toBeFocused();
});
