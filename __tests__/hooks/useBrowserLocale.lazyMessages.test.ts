import { act, renderHook, waitFor } from "@testing-library/react";
import {
  useBrowserLocale,
  useBrowserLocaleLoad,
} from "@/hooks/useBrowserLocale";
import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import { formatInteger } from "@/i18n/format";
import { loadLocaleMessages, t } from "@/i18n/messages";

// Resolve dictionaries the way Turbopack browser bundles do.
jest.mock("@/i18n/localeDictionaries", () =>
  jest.requireActual<typeof import("@/i18n/localeDictionaries")>(
    "@/i18n/localeDictionaries.browser"
  )
);

const POSTING_KEY = "waves.header.postLabel.inProgress";

const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(
  globalThis.navigator,
  "languages"
);

function setBrowserLanguages(languages: readonly string[]) {
  Object.defineProperty(globalThis.navigator, "languages", {
    configurable: true,
    value: languages,
  });
}

function renderPostingLabel() {
  const labels: string[] = [];
  const hook = renderHook(() => {
    const locale = useBrowserLocale();
    const label = t(locale, POSTING_KEY);
    labels.push(label);
    return { locale, label };
  });
  return { ...hook, labels };
}

afterEach(() => {
  if (originalLanguagesDescriptor) {
    Object.defineProperty(
      globalThis.navigator,
      "languages",
      originalLanguagesDescriptor
    );
  } else {
    Reflect.deleteProperty(globalThis.navigator, "languages");
  }
  jest.dontMock("@/i18n/messages/de-DE");
});

describe("useBrowserLocale with on-demand dictionaries", () => {
  it.each([
    { scope: "headerSearch", language: "pt-BR" },
    { scope: "artworkShare", language: "ja-JP" },
  ] as const)(
    "ignores a stale $scope dictionary when the user switches languages from $language",
    async ({ scope, language }) => {
      setBrowserLanguages([language]);
      const { result } = renderHook(() => useBrowserLocale(scope));
      expect(result.current).toBe("en-US");

      await act(async () => {
        setBrowserLanguages(["en-US"]);
        globalThis.dispatchEvent(new Event("languagechange"));
        await loadLocaleMessages(language);
      });

      expect(result.current).toBe("en-US");
    }
  );

  it("loads a route override after navigation and resumes the browser locale when cleared", async () => {
    setBrowserLanguages(["en-US"]);
    const initialProps: { override: "fr-FR" | undefined } = {
      override: undefined,
    };
    const { result, rerender } = renderHook(
      ({ override }) => useBrowserLocale("artworkShare", override),
      { initialProps }
    );
    expect(result.current).toBe("en-US");
    rerender({ override: "fr-FR" });
    expect(result.current).toBe("en-US");
    await waitFor(() => expect(result.current).toBe("fr-FR"));
    rerender({ override: undefined });
    expect(result.current).toBe("en-US");
  });

  it("keeps page and scoped copy in sync during a language change", async () => {
    setBrowserLanguages(["ko-KR"]);
    const { result } = renderHook(() => ({
      page: useBrowserLocale(),
      search: useBrowserLocale("headerSearch"),
      share: useBrowserLocale("artworkShare", "fr-FR"),
    }));
    expect(result.current.page).toBe("en-US");
    await act(async () => {
      setBrowserLanguages(["pt-BR"]);
      globalThis.dispatchEvent(new Event("languagechange"));
      await Promise.all([
        loadLocaleMessages("ko-KR"),
        loadLocaleMessages("pt-BR"),
        loadLocaleMessages("fr-FR"),
      ]);
    });
    expect(result.current).toEqual({
      page: "pt-BR",
      search: "pt-BR",
      share: "fr-FR",
    });
    expect(formatInteger(result.current.page, 12345)).toBe("12.345");
  });

  it("keeps the latest choice when dictionaries race", async () => {
    setBrowserLanguages(["en-US"]);
    const { result } = renderHook(() => ({
      page: useBrowserLocale(),
      search: useBrowserLocale("headerSearch"),
      share: useBrowserLocale("pageShare", "en-US"),
    }));
    try {
      act(() => setLanguagePreference("tr-TR"));
      expect(result.current.page).toBe("en-US");
      await act(async () => {
        setLanguagePreference("zh-Hant");
        await Promise.all([
          loadLocaleMessages("zh-Hant"),
          loadLocaleMessages("tr-TR"),
        ]);
      });
      expect(result.current).toEqual({
        page: "zh-Hant",
        search: "zh-Hant",
        share: "en-US",
      });
      act(() => setLanguagePreference("ru-RU"));
      expect(result.current.page).toBe("zh-Hant");
      await act(async () => {
        setLanguagePreference(null);
        await loadLocaleMessages("ru-RU");
      });
      expect(result.current.page).toBe("en-US");
    } finally {
      act(() => setLanguagePreference(null));
    }
  });

  it("keeps en-US copy until the browser locale's dictionary loads", async () => {
    setBrowserLanguages(["es-ES", "en-US"]);

    const { result, labels } = renderPostingLabel();

    await waitFor(() => {
      expect(result.current).toEqual({ locale: "es-ES", label: "Publicando" });
    });
    expect(labels[0]).toBe("Posting");
    expect(new Set(labels)).toEqual(new Set(["Posting", "Publicando"]));
  });

  it("stays on en-US when the dictionary cannot load", async () => {
    jest.doMock("@/i18n/messages/de-DE", () => {
      throw new Error("chunk request failed");
    });
    setBrowserLanguages(["de-DE"]);

    const { result } = renderPostingLabel();
    const feedback = renderHook(useBrowserLocaleLoad);
    const route = renderHook(() => useBrowserLocale("page", "de-DE"));
    expect(feedback.result.current).toEqual({
      status: "pending",
      target: "de-DE",
    });
    await act(async () => {
      await expect(loadLocaleMessages("de-DE")).rejects.toThrow(
        "chunk request failed"
      );
    });

    expect(result.current).toEqual({ locale: "en-US", label: "Posting" });
    expect(feedback.result.current).toEqual({
      status: "failed",
      target: "de-DE",
    });

    expect(route.result.current).toBe("en-US");
    // Retry the same automatic preference after the chunk becomes available.
    jest.dontMock("@/i18n/messages/de-DE");
    await act(async () => {
      setLanguagePreference(null);
      await loadLocaleMessages("de-DE");
    });
    expect(result.current.locale).toBe("de-DE");
    expect(route.result.current).toBe("de-DE");
    expect(feedback.result.current).toBeNull();
  });

  it("ignores a rejected request after a different choice is ready", async () => {
    jest.doMock("@/i18n/messages/en-GB", () => {
      throw new Error("obsolete language request");
    });
    setBrowserLanguages(["en-US"]);
    const { result } = renderHook(() => ({
      language: useBrowserLocale(),
      feedback: useBrowserLocaleLoad(),
    }));
    try {
      await act(async () => {
        setLanguagePreference("en-GB");
        setLanguagePreference("en-US");
        await expect(loadLocaleMessages("en-GB")).rejects.toThrow(
          "obsolete language request"
        );
      });
      expect(result.current).toEqual({ language: "en-US", feedback: null });
    } finally {
      jest.dontMock("@/i18n/messages/en-GB");
      act(() => setLanguagePreference(null));
    }
  });
});
