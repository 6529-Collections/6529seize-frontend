import fs from "node:fs";
import path from "node:path";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";

const sitewideLocales = MESSAGE_LOCALES.filter(
  (locale) => locale !== "en-US" && locale !== "en-GB"
);

const indexKeys = (Object.keys(EN_US_MESSAGES) as MessageKey[]).filter((key) =>
  /^(about|tools)\.(index|contents\.(groups|pages|descriptions))\./u.test(key)
);

it.each(sitewideLocales)(
  "provides all About and Tools index labels in %s",
  (locale) => {
    expect(indexKeys).toContain("about.index.title");
    expect(indexKeys).toContain("tools.index.title");
    expect(
      indexKeys.filter((key) => getMessageLocale(locale, key) !== locale)
    ).toEqual([]);
  }
);

function placeholders(text: string): string {
  return (text.match(/\{\w+\}/gu) ?? []).sort().join(",");
}

it.each(sitewideLocales)(
  "loads the %s overlay with source placeholders intact",
  (locale) => {
    const file = path.join(
      process.cwd(),
      "i18n",
      "catalogs",
      "sitewide",
      locale + ".json"
    );
    const overlay: Record<string, unknown> = JSON.parse(
      fs.readFileSync(file, "utf8")
    );
    const dictionary = getLocaleDictionary(locale);
    const errors: string[] = [];

    for (const key of [
      "navigation.skipToMain",
      "waves.create.quick.firstPost",
      "wave.navigation.sales",
      "dropForge.admins.cancel",
    ]) {
      expect(overlay[key]).toBeDefined();
    }
    expect(getMessageLocale(locale, "navigation.skipToMain")).toBe(locale);
    expect(t(locale, "navigation.skipToMain")).not.toBe(
      EN_US_MESSAGES["navigation.skipToMain"]
    );

    // Collect failures by key instead of creating an assertion per message.
    for (const [key, text] of Object.entries(overlay)) {
      const messageKey = key as MessageKey;
      if (
        !Object.hasOwn(EN_US_MESSAGES, key) ||
        typeof text !== "string" ||
        !text.trim() ||
        dictionary?.[messageKey] !== text ||
        t(locale, messageKey) !== text ||
        placeholders(EN_US_MESSAGES[messageKey]) !== placeholders(text)
      ) {
        errors.push(key);
      }
    }

    expect(errors).toEqual([]);
  }
);

it("labels UK English source fallback with its actual language", () => {
  expect(getMessageLocale("en-GB", "navigation.skipToMain")).toBe("en-US");
  expect(t("en-GB", "navigation.skipToMain")).toBe("Skip to main content");
});
