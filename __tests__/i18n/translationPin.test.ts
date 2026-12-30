import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getLocaleDictionary } from "@/i18n/localeDictionaries";
import { MESSAGE_LOCALES } from "@/i18n/locales";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { searchTimeZones } from "@/lib/display-time-zone/timeZoneSearch";

type Text = Readonly<Record<string, string>>;
type Registry = Readonly<Record<string, Text>>;
type Hashes = Readonly<Record<string, string>>;

const { catalogs } = require("../../scripts/translations/catalog.cjs") as {
  catalogs: string[];
};
const { makeLock, checkLocale, catalogDigests } =
  require("../../scripts/translations/snapshot.cjs") as {
    makeLock: (
      revision: string,
      dictionaries: Registry,
      files: Hashes
    ) => unknown;
    checkLocale: (source: Text, locale: string, entries: Text) => void;
    catalogDigests: (root: string, domains: string[]) => Hashes;
  };

const folder = path.resolve(__dirname, "../../i18n/catalogs");
const pin = JSON.parse(
  fs.readFileSync(path.join(folder, "translation-lock.json"), "utf8")
) as { revision: string };

it("serves the pinned dictionaries for every language without an external checkout", () => {
  const registry: Record<string, Text> = {};
  for (const locale of MESSAGE_LOCALES) {
    const messages =
      locale === "en-US" ? EN_US_MESSAGES : getLocaleDictionary(locale);
    if (!messages) throw new Error("Missing dictionary " + locale);
    if (locale !== "en-GB") {
      for (const key of [
        "languageNotice.title",
        "languageNotice.warning",
        "languageNotice.english",
      ] as const) {
        expect(messages[key]).toEqual(expect.any(String));
        expect(messages[key]?.trim()).toBeTruthy();
      }
    }
    registry[locale] = messages;
  }
  expect(
    makeLock(pin.revision, registry, catalogDigests(folder, catalogs))
  ).toEqual(pin);
});

it("preserves the French prompt placeholder and suggests searchable time zones", () => {
  const zones = ["Europe/Lisbon"];
  expect(searchTimeZones("Lisbon", zones)).toEqual(zones);
  expect(searchTimeZones("Europe/Lisbon", zones)).toEqual(zones);
  const french = getLocaleDictionary("fr-FR");
  expect(french?.["displayTimeZone.search.empty"]).toBe(
    "Aucun fuseau ne correspond à « {query} ». Essayez le nom anglais d’une ville, comme Lisbon, ou un fuseau, comme Europe/Lisbon."
  );
});

it("keeps UK overrides separate and checks placeholder names and counts", () => {
  const source = {
    "a.message": "Safe{Wallet}: {name} + {name}",
    "a.more": "More",
  };
  const partial = { "a.message": "{name} + {name}: Safe{Wallet}" };
  checkLocale(source, "en-GB", partial);
  expect(() => checkLocale(source, "fr-FR", partial)).toThrow(/Missing/);
  expect(() => checkLocale(source, "en-GB", { "a.unknown": "More" })).toThrow(
    /Unknown/
  );
  for (const value of [
    "Safe{Wallet} {name}",
    "Safe{Wallet} {name} {who}",
    "{name} {name}",
    "  ",
  ]) {
    expect(() =>
      checkLocale(source, "en-GB", { "a.message": value })
    ).toThrow();
  }
});

it("rejects untranslated IDs and invisible or damaged text even with a fresh pin", () => {
  for (const value of ["a.message", "\u200B", "Envoy\uFFFD"]) {
    expect(() =>
      checkLocale({ "a.message": "Sent" }, "fr-FR", { "a.message": value })
    ).toThrow(/a\.message/);
  }
});

it("rejects a translation change or an unregistered English addition", () => {
  const source = { "a.message": "Old" };
  const locales = { "en-US": source, "fr-FR": { "a.message": "Ancien" } };
  const original = makeLock(pin.revision, locales, {});
  expect(
    makeLock(
      pin.revision,
      { ...locales, "fr-FR": { "a.message": "Nouveau" } },
      {}
    )
  ).not.toEqual(original);
  expect(() =>
    makeLock(
      pin.revision,
      { ...locales, "en-US": { ...source, "a.more": "More" } },
      {}
    )
  ).toThrow(/Missing/);
});

it("restores protected parts only from the matching US source", () => {
  const { restoreMessages } =
    require("../../scripts/translations/restore.mjs") as {
      restoreMessages: (
        english: Text,
        source: Text,
        translated: Text,
        context: unknown
      ) => Text;
    };
  const key = "a.help";
  const us = "Read <highlight>{title}</highlight> now";
  const text = "Read {fixed0}{title}{fixed1} now";
  const binding = {
    sha256: createHash("sha256").update(us).digest("hex"),
    ranges: [
      [5, 16],
      [23, 35],
    ],
  };
  const source = { [key]: text };
  const context = { protectedParts: { [key]: binding } };
  const translated = "Lisez {fixed0}{title}{fixed1} maintenant";
  const restore = (value: string, original = us) =>
    restoreMessages({ [key]: original }, source, { [key]: value }, context);
  expect(restore(translated)[key]).toBe(
    "Lisez <highlight>{title}</highlight> maintenant"
  );
  expect(() => restore(translated, us.replaceAll("highlight", "em"))).toThrow();
  expect(() => restore(translated.replace("{fixed1}", "{fixed0}"))).toThrow();
  expect(() => restore(translated.replace("{title}", "{other}"))).toThrow();
  expect(() => restore(translated + "<br>")).toThrow();
  expect(() =>
    restoreMessages({ [key]: us }, source, { [key]: translated }, {})
  ).toThrow(/Unbound slot/);
  expect(restoreMessages({ [key]: us }, source, {}, context)).toEqual({});
});

it("does not duplicate existing translations in the sitewide payloads", () => {
  const legacy = ["en-GB", "fr-FR", "es-ES", "de-DE"] as const;
  jest.isolateModules(() => {
    for (const locale of legacy) {
      jest.doMock(path.join(folder, "sitewide", locale + ".json"), () => ({}));
    }
    const isolated =
      require("@/i18n/localeDictionaries") as typeof import("@/i18n/localeDictionaries");
    for (const locale of legacy) {
      const overlay = JSON.parse(
        fs.readFileSync(path.join(folder, "sitewide", locale + ".json"), "utf8")
      ) as Text;
      const native = isolated.getLocaleDictionary(locale);
      if (!native) throw new Error("Missing legacy messages for " + locale);
      expect(
        Object.keys(overlay).filter((id) => Object.hasOwn(native, id))
      ).toEqual([]);
    }
  });
});

it.each(MESSAGE_LOCALES)(
  "matches the exact wallet prompts and identity action in %s",
  (locale) => {
    const dictionary: Text | undefined =
      locale === "en-US" ? EN_US_MESSAGES : getLocaleDictionary(locale);
    if (!dictionary) throw new Error("Missing dictionary " + locale);
    const messages: Text =
      locale === "en-GB" ? { ...EN_US_MESSAGES, ...dictionary } : dictionary;
    expect(messages["memes.submission.signing.review"]).toContain(
      "Submit a Meme Card to The Memes"
    );
    expect(messages["memes.submission.signing.rabbyDescription"]).toContain(
      "Unknown Signature Type"
    );
    expect(messages["tools.botGrant.walletShows"]).toContain(
      "6529 Device Grant"
    );
    const device = messages["tools.botGrant.walletDevice"];
    expect(device).toContain("this device");
    expect(device).toContain("your posts");
    expect(device).toContain("{bot}");
    const action = messages["chainIdentity.wallets.leave"];
    expect(action?.trim().length).toBeGreaterThan(0);
    expect(messages["chainIdentity.error.REMOVE_NOT_SELF"]).toContain(action);
  }
);
