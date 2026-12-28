import path from "node:path";
import { preferenceDictionaries } from "@/i18n/browserPreferenceDictionaries.server";
import { waitFor } from "@testing-library/react";
import type { PublicEnv } from "@/config/env.schema";
import { sharedConfig } from "@/config/nextConfig";
import {
  getBrowserLocale,
  isSupportedLocale,
  resolveExplicitLocale,
  MESSAGE_LOCALES,
  type MessageLocale,
} from "@/i18n/locales";
import * as serverDictionaries from "@/i18n/localeDictionaries";
import * as browserDictionaries from "@/i18n/localeDictionaries.browser";

type LocaleDictionariesModule = typeof serverDictionaries;
type MessagesModule = typeof import("@/i18n/messages");

const POSTING_KEY = "waves.header.postLabel.inProgress";
const publicEnv = {
  API_ENDPOINT: "https://api.6529.io",
  BASE_ENDPOINT: "https://6529.io",
  IPFS_GATEWAY_ENDPOINT: "https://ipfs.6529.io",
} as PublicEnv;
const BROWSER_MODULE = "@/i18n/localeDictionaries.browser";

// The browser variant must stay a drop-in replacement for the server module.
const browserModuleContract: LocaleDictionariesModule = browserDictionaries;

const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(
  globalThis.navigator,
  "languages"
);

// Evaluate the browser modules from scratch, as a fresh page load would,
// resolving `@/i18n/localeDictionaries` the way the Turbopack alias does.
function loadBrowserModules(): {
  readonly dictionaries: LocaleDictionariesModule;
  readonly messages: MessagesModule;
} {
  let dictionaries: LocaleDictionariesModule | undefined;
  let messages: MessagesModule | undefined;
  jest.isolateModules(() => {
    jest.doMock("@/i18n/localeDictionaries", () =>
      jest.requireActual<LocaleDictionariesModule>(BROWSER_MODULE)
    );
    dictionaries = jest.requireActual<LocaleDictionariesModule>(BROWSER_MODULE);
    messages = jest.requireActual<MessagesModule>("@/i18n/messages");
  });
  if (!dictionaries || !messages) {
    throw new Error("Browser i18n modules did not load");
  }
  return { dictionaries, messages };
}

function setBrowserLanguages(languages: readonly string[]) {
  Object.defineProperty(globalThis.navigator, "languages", {
    configurable: true,
    value: languages,
  });
}

afterEach(() => {
  globalThis.history.replaceState(null, "", "/");
  if (originalLanguagesDescriptor) {
    Object.defineProperty(
      globalThis.navigator,
      "languages",
      originalLanguagesDescriptor
    );
  } else {
    Reflect.deleteProperty(globalThis.navigator, "languages");
  }
  jest.dontMock("@/i18n/localeDictionaries");
  jest.dontMock("@/i18n/messages/es-ES");
  jest.dontMock("@/i18n/messages/de-DE");
});

describe("server locale dictionaries", () => {
  it("serves every non-default dictionary synchronously", async () => {
    expect(serverDictionaries.getLocaleDictionary("de-DE")).toEqual(
      expect.objectContaining({ [POSTING_KEY]: "Beitrag wird veröffentlicht" })
    );
    await expect(
      serverDictionaries.loadLocaleDictionary("fr-FR")
    ).resolves.toBe(serverDictionaries.getLocaleDictionary("fr-FR"));
    expect(serverDictionaries.getPendingRouteLocaleLoad()).toBeNull();
  });

  it("keeps every explicit route dictionary without bundling browser preferences on the server", async () => {
    const alias = sharedConfig(publicEnv, "").turbopack?.resolveAlias?.[
      "@/i18n/browserPreferenceDictionaries"
    ];
    expect(alias).toBe("./i18n/browserPreferenceDictionaries.server.ts");
    expect(Object.keys(preferenceDictionaries)).toEqual([]);
    await jest.isolateModulesAsync(async () => {
      jest.doMock("@/i18n/browserPreferenceDictionaries", () => ({
        preferenceDictionaries,
      }));
      try {
        const runtime = jest.requireActual<LocaleDictionariesModule>(
          "@/i18n/localeDictionaries"
        );
        for (const locale of MESSAGE_LOCALES) {
          if (locale === "en-US") continue;
          if (isSupportedLocale(locale)) {
            expect(runtime.getLocaleDictionary(locale)).toEqual(
              serverDictionaries.getLocaleDictionary(locale)
            );
          } else {
            expect(runtime.getLocaleDictionary(locale)).toBeUndefined();
          }
        }
        await expect(
          runtime.loadLocaleDictionary("ja-JP")
        ).resolves.toBeUndefined();
        await expect(runtime.loadLocaleDictionary("de-DE")).resolves.toBe(
          runtime.getLocaleDictionary("de-DE")
        );
      } finally {
        jest.dontMock("@/i18n/browserPreferenceDictionaries");
      }
    });
  });

  it("is replaced by the browser module only in Turbopack browser bundles", () => {
    const browserAlias = sharedConfig(publicEnv, "").turbopack?.resolveAlias?.[
      "@/i18n/localeDictionaries"
    ];

    expect(browserAlias).toEqual({
      browser: "./i18n/localeDictionaries.browser.ts",
    });
    expect(path.resolve("i18n/localeDictionaries.browser.ts")).toBe(
      require.resolve(BROWSER_MODULE)
    );
    expect(Object.keys(browserModuleContract).sort()).toEqual(
      Object.keys(serverDictionaries).sort()
    );
  });
});

describe("browser locale dictionaries", () => {
  it.each([
    ["eu", "eu-ES"],
    ["eu-FR", "eu-ES"],
    ["lt", "lt-LT"],
    ["lt-Latn-LT", "lt-LT"],
    ["fa-Arab-IR", "fa-IR"],
    ["ar-EG", "ar"],
    ["ar-SA", "ar"],
    ["ar-Arab-MA", "ar"],
    ["he-Hebr", "he-IL"],
    ["iw-IL", "he-IL"],
    ["ur", "ur-PK"],
    ["ur-IN", "ur-PK"],
  ])("matches %s as a browser preference only", (preference, locale) => {
    setBrowserLanguages([preference, "en-US"]);
    expect(getBrowserLocale()).toBe(locale);
    expect(isSupportedLocale(locale)).toBe(false);
    expect(
      resolveExplicitLocale(new URLSearchParams({ locale }))
    ).toBeUndefined();
  });

  it.each([
    "pa-PK",
    "pa-Arab",
    "az-IR",
    "uz-Arab",
    "kk-Latn",
    "fa-Latn",
    "ar-Latn",
    "he-Latn",
    "ur-Latn",
  ])(
    "continues to the next browser preference for an unavailable script in %s",
    (language) => {
      setBrowserLanguages([language, "fr-CA"]);
      expect(getBrowserLocale()).toBe("fr-FR");
    }
  );

  it.each(
    MESSAGE_LOCALES.filter(
      (locale): locale is Exclude<MessageLocale, "en-US"> =>
        locale !== "en-US" && !isSupportedLocale(locale)
    )
  )(
    "loads only the preferred %s dictionary without blocking route hydration",
    async (locale) => {
      globalThis.history.replaceState(null, "", `/the-memes?locale=${locale}`);
      setBrowserLanguages([locale, "es-MX"]);
      const { dictionaries, messages } = loadBrowserModules();

      expect(dictionaries.getPendingRouteLocaleLoad()).toBeNull();
      expect(messages.t(locale, "headerSearch.clear")).toBe("Clear search");

      expect(messages.hasLocaleMessages(locale)).toBe(false);

      expect(messages.t(locale, "artworkShare.title")).toBe("Share artwork");
      expect(messages.getMessageLocale(locale, "artworkShare.title")).toBe(
        "en-US"
      );
      await waitFor(() =>
        expect(messages.hasLocaleMessages(locale)).toBe(true)
      );
      expect(messages.hasLocaleMessages("es-ES")).toBe(false);
      expect(messages.getMessageLocale(locale, "artworkShare.title")).toBe(
        locale
      );
      const dictionary = serverDictionaries.getLocaleDictionary(locale);
      expect(dictionaries.getLocaleDictionary(locale)).toEqual(dictionary);
      expect(messages.t(locale, "artworkShare.title")).toBe(
        dictionary?.["artworkShare.title"]
      );
      expect(messages.t(locale, "headerSearch.clear")).toBe(
        dictionary?.["headerSearch.clear"]
      );
      expect(messages.t(locale, "navigation.skipToMain")).toBe(
        dictionary?.["navigation.skipToMain"]
      );
      expect(messages.t(locale, "headerSearch.clear")).not.toBe("Clear search");
      expect(messages.t(locale, "artworkShare.ready")).toBe(
        dictionary?.["artworkShare.ready"]
      );
      expect(messages.t(locale, "saveToDevice.denied")).toBe(
        dictionary?.["saveToDevice.denied"]
      );
    }
  );

  it("renders en-US copy until a non-default dictionary loads", async () => {
    const { messages } = loadBrowserModules();

    expect(messages.hasLocaleMessages("en-US")).toBe(true);
    expect(messages.hasLocaleMessages("de-DE")).toBe(false);
    expect(messages.t("de-DE", POSTING_KEY)).toBe("Posting");

    await messages.loadLocaleMessages("de-DE");

    expect(messages.hasLocaleMessages("de-DE")).toBe(true);
    expect(messages.t("de-DE", POSTING_KEY)).toBe(
      "Beitrag wird veröffentlicht"
    );
  });

  it("requests each dictionary once", async () => {
    const { dictionaries } = loadBrowserModules();

    const firstLoad = dictionaries.loadLocaleDictionary("fr-FR");
    expect(dictionaries.loadLocaleDictionary("fr-FR")).toBe(firstLoad);
    await expect(firstLoad).resolves.toEqual(
      expect.objectContaining({ [POSTING_KEY]: "Publication en cours" })
    );
    expect(dictionaries.getLocaleDictionary("fr-FR")).toBe(await firstLoad);
  });

  it("retries a dictionary whose chunk failed to load", async () => {
    let attempts = 0;
    jest.doMock("@/i18n/messages/es-ES", () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error("chunk request failed");
      }
      return jest.requireActual<typeof import("@/i18n/messages/es-ES")>(
        "@/i18n/messages/es-ES"
      );
    });
    const { dictionaries, messages } = loadBrowserModules();

    await expect(dictionaries.loadLocaleDictionary("es-ES")).rejects.toThrow(
      "chunk request failed"
    );
    expect(messages.t("es-ES", POSTING_KEY)).toBe("Posting");

    await expect(dictionaries.loadLocaleDictionary("es-ES")).resolves.toEqual(
      expect.objectContaining({ [POSTING_KEY]: "Publicando" })
    );
    expect(messages.t("es-ES", POSTING_KEY)).toBe("Publicando");
  });

  it("starts the ?locale= dictionary at page load and holds hydration until it arrives", async () => {
    globalThis.history.replaceState(null, "", "/the-memes?locale=fr-FR");
    const { dictionaries } = loadBrowserModules();

    const pendingLoad = dictionaries.getPendingRouteLocaleLoad();
    expect(pendingLoad).not.toBeNull();
    expect(dictionaries.getLocaleDictionary("fr-FR")).toBeUndefined();

    await pendingLoad;

    expect(dictionaries.getLocaleDictionary("fr-FR")).toBeDefined();
    expect(dictionaries.getPendingRouteLocaleLoad()).toBeNull();
  });

  it("stops holding hydration when the ?locale= dictionary fails to load", async () => {
    // de-DE: no other test mocks it, so Jest has no cached mock module.
    globalThis.history.replaceState(null, "", "/the-memes?locale=de-DE");
    jest.doMock("@/i18n/messages/de-DE", () => {
      throw new Error("chunk request failed");
    });
    const { dictionaries, messages } = loadBrowserModules();

    const pendingLoad = dictionaries.getPendingRouteLocaleLoad();
    expect(pendingLoad).not.toBeNull();
    await pendingLoad;

    expect(dictionaries.getPendingRouteLocaleLoad()).toBeNull();
    expect(messages.t("de-DE", POSTING_KEY)).toBe("Posting");
  });

  it.each(["/the-memes", "/the-memes?locale=en-US", "/the-memes?locale=xx-XX"])(
    "never holds hydration for %s",
    (url) => {
      globalThis.history.replaceState(null, "", url);
      const { dictionaries } = loadBrowserModules();

      expect(dictionaries.getPendingRouteLocaleLoad()).toBeNull();
    }
  );

  it("preloads both saved and explicit languages", async () => {
    globalThis.history.replaceState(null, "", "/the-memes?locale=de-DE");
    setBrowserLanguages(["es-ES"]);
    localStorage.setItem("6529-language-preference", "pt-BR");
    try {
      const { dictionaries, messages } = loadBrowserModules();
      const pending = dictionaries.getPendingRouteLocaleLoad();
      expect(pending).not.toBeNull();
      await pending;
      expect(messages.hasLocaleMessages("de-DE")).toBe(true);
      await waitFor(() =>
        expect(messages.hasLocaleMessages("pt-BR")).toBe(true)
      );
      expect(messages.hasLocaleMessages("es-ES")).toBe(false);
    } finally {
      localStorage.removeItem("6529-language-preference");
    }
  });

  it("preloads the browser's preferred locale at page load", async () => {
    setBrowserLanguages(["es-ES", "en-US"]);
    const { dictionaries } = loadBrowserModules();

    await waitFor(() => {
      expect(dictionaries.getLocaleDictionary("es-ES")).toBeDefined();
    });
    expect(dictionaries.getLocaleDictionary("de-DE")).toBeUndefined();
  });
});
