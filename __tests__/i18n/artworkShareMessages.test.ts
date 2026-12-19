import fs from "node:fs";
import path from "node:path";
import source from "@/i18n/catalogs/artwork-share/en-US.json";
import { MESSAGE_LOCALES, DEFAULT_LOCALE } from "@/i18n/locales";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { EN_US_ROOT_MESSAGES } from "@/i18n/messages/en-US";
import { SAVE_TO_DEVICE_MESSAGES } from "@/i18n/namespaces/save-to-device";

function placeholderNames(message: string) {
  return (message.match(/\{\w+\}/gu) ?? []).sort();
}

it.each(MESSAGE_LOCALES)(
  "serves the artwork-sharing catalog for %s",
  (locale) => {
    const filePath = path.join(
      process.cwd(),
      "i18n",
      "catalogs",
      "artwork-share",
      `${locale}.json`
    );
    const catalog: typeof source = JSON.parse(
      fs.readFileSync(filePath, "utf8")
    );
    const dictionary =
      locale === DEFAULT_LOCALE ? EN_US_MESSAGES : getLocaleDictionary(locale);
    expect(Object.keys(catalog).sort()).toEqual(Object.keys(source).sort());
    expect(dictionary).toMatchObject(catalog);
    for (const key of Object.keys(source) as (keyof typeof source)[]) {
      expect(catalog[key].trim()).not.toBe("");
      expect(placeholderNames(catalog[key])).toEqual(
        placeholderNames(source[key])
      );
    }
  }
);

it("registers the four shared save outcomes in the save-to-device namespace alone", () => {
  const outcomes = Object.keys(source).filter((key) =>
    key.startsWith("saveToDevice.")
  );
  expect(outcomes).toHaveLength(4);
  for (const key of outcomes) {
    expect(Object.hasOwn(SAVE_TO_DEVICE_MESSAGES, key)).toBe(true);
    expect(Object.hasOwn(EN_US_ROOT_MESSAGES, key)).toBe(false);
  }
});
