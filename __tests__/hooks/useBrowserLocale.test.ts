import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

const originalLanguagesDescriptor = Object.getOwnPropertyDescriptor(
  globalThis.navigator,
  "languages"
);
const originalLanguageDescriptor = Object.getOwnPropertyDescriptor(
  globalThis.navigator,
  "language"
);

const setNavigatorValue = (
  property: "language" | "languages",
  value: string | readonly string[] | undefined
) => {
  Object.defineProperty(globalThis.navigator, property, {
    configurable: true,
    value,
  });
};

const restoreNavigatorProperty = (
  property: "language" | "languages",
  descriptor: PropertyDescriptor | undefined
) => {
  if (descriptor) {
    Object.defineProperty(globalThis.navigator, property, descriptor);
  } else {
    Reflect.deleteProperty(globalThis.navigator, property);
  }
};

describe("useBrowserLocale", () => {
  afterEach(() => {
    restoreNavigatorProperty("languages", originalLanguagesDescriptor);
    restoreNavigatorProperty("language", originalLanguageDescriptor);
  });

  it("uses the first supported browser locale", async () => {
    setNavigatorValue("languages", ["fr-FR", "en-US"]);
    setNavigatorValue("language", "en-US");

    const { result } = renderHook(() => useBrowserLocale());

    await waitFor(() => {
      expect(result.current).toBe("fr-FR");
    });
  });

  it.each([
    { languages: ["ja-JP", "de-DE"], expected: "ja-JP" },
    { languages: ["es-MX", "de-DE"], expected: "es-ES" },
    { languages: ["fr", "en-GB"], expected: "fr-FR" },
    { languages: ["bad_tag", "fr-Cyrl", "de-AT"], expected: "de-DE" },
    { languages: ["en-GB-u-nu-latn"], expected: "en-GB" },
    { languages: ["en-AU", "de-DE"], expected: "en-US" },
    { languages: ["sr-RS", "fr-FR"], expected: "sr-Cyrl-RS" },
    { languages: ["sr-Latn-RS", "nl-BE"], expected: "nl-NL" },
    { languages: ["sw-TZ", "de-DE"], expected: "sw-KE" },
    { languages: ["hy", "de-DE"], expected: "hy-AM" },
    { languages: ["cy", "de-DE"], expected: "cy-GB" },
    { languages: ["mn", "de-DE"], expected: "mn-Cyrl-MN" },
    { languages: ["mn-Mong-CN", "et"], expected: "et-EE" },
    { languages: ["ta-LK", "de-DE"], expected: "ta-IN" },
    { languages: ["tl-PH", "de-DE"], expected: "fil-PH" },
    { languages: ["nb", "de-DE"], expected: "nb-NO" },
    { languages: ["no", "de-DE"], expected: "nb-NO" },
    { languages: ["no-NO", "de-DE"], expected: "nb-NO" },
    { languages: ["nn-NO", "de-DE"], expected: "de-DE" },
  ])(
    "matches browser preference order in $languages",
    ({ languages, expected }) => {
      setNavigatorValue("languages", languages);
      setNavigatorValue("language", "fr-FR");

      const { result } = renderHook(() => useBrowserLocale());

      expect(result.current).toBe(expected);
    }
  );

  it("selects the same browser and search language in production builds", () => {
    setNavigatorValue("languages", ["pt-BR", "fr-FR"]);
    const env = jest.replaceProperty(process, "env", {
      ...process.env,
      NODE_ENV: "production",
    });
    try {
      jest.isolateModules(() => {
        const { getBrowserLocale } =
          jest.requireActual<typeof import("@/i18n/locales")>("@/i18n/locales");
        expect(getBrowserLocale("headerSearch")).toBe("pt-BR");
        expect(getBrowserLocale()).toBe("pt-BR");
      });
    } finally {
      env.restore();
    }
  });

  it.each([
    ["zh-TW", "zh-Hant"],
    ["zh-HK", "zh-Hant"],
    ["zh-CN", "zh-Hans"],
    ["zh-SG", "zh-Hans"],
    ["zh-Hant-CN", "zh-Hant"],
    ["zh", "zh-Hans"],
    ["ja", "ja-JP"],
    ["pt-PT", "pt-BR"],
    ["zh-Hans-TW", "zh-Hans"],
    ["ja-Latn", "fr-FR"],
    ["ko", "ko-KR"],
    ["tr", "tr-TR"],
    ["ru", "ru-RU"],
    ["ru-Latn", "fr-FR"],
    ["zh-Latn", "fr-FR"],
  ])(
    "matches %s across the page, search and artwork sharing",
    (language, expected) => {
      setNavigatorValue("languages", [language, "fr-FR"]);
      const { result } = renderHook(() => ({
        page: useBrowserLocale(),
        search: useBrowserLocale("headerSearch"),
        artwork: useBrowserLocale("artworkShare"),
      }));
      expect(result.current).toEqual({
        page: expected,
        search: expected,
        artwork: expected,
      });
    }
  );

  it("uses Brazilian Portuguese for both scoped surfaces and updates on language change", () => {
    setNavigatorValue("languages", ["pt-BR", "es-MX"]);
    setNavigatorValue("language", "pt-BR");
    const { result } = renderHook(() => ({
      page: useBrowserLocale(),
      search: useBrowserLocale("headerSearch"),
      artwork: useBrowserLocale("artworkShare"),
    }));
    expect(result.current).toEqual({
      page: "pt-BR",
      search: "pt-BR",
      artwork: "pt-BR",
    });

    setNavigatorValue("languages", ["en-GB", "pt-BR"]);
    act(() => {
      globalThis.dispatchEvent(new Event("languagechange"));
    });

    expect(result.current).toEqual({
      page: "en-GB",
      search: "en-GB",
      artwork: "en-GB",
    });
  });

  it("falls back to navigator.language when languages is unavailable", async () => {
    setNavigatorValue("languages", undefined);
    setNavigatorValue("language", "de-DE");

    const { result } = renderHook(() => useBrowserLocale());

    await waitFor(() => {
      expect(result.current).toBe("de-DE");
    });
  });

  it("falls back to en-US when browser locale data is malformed", async () => {
    setNavigatorValue("languages", undefined);
    setNavigatorValue("language", undefined);

    const { result } = renderHook(() => useBrowserLocale());

    await waitFor(() => {
      expect(result.current).toBe("en-US");
    });
  });

  it("falls back to en-US when the browser locale is unsupported", async () => {
    setNavigatorValue("languages", ["xx-XX"]);
    setNavigatorValue("language", "xx-XX");

    const { result } = renderHook(() => useBrowserLocale());

    await waitFor(() => {
      expect(result.current).toBe("en-US");
    });
  });

  it("hydrates with the SSR locale before applying the browser locale", async () => {
    setNavigatorValue("languages", ["fr-FR"]);
    setNavigatorValue("language", "fr-FR");

    const Probe = () => createElement("span", null, useBrowserLocale());
    const container = document.createElement("div");
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    container.innerHTML = renderToString(createElement(Probe));
    document.body.appendChild(container);
    expect(container).toHaveTextContent("en-US");

    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, createElement(Probe));
      });

      await waitFor(() => expect(container).toHaveTextContent("fr-FR"));
      expect(consoleError.mock.calls.flat().join(" ")).not.toMatch(
        /hydration|did not match/i
      );
    } finally {
      act(() => root?.unmount());
      container.remove();
      consoleError.mockRestore();
    }
  });
});
