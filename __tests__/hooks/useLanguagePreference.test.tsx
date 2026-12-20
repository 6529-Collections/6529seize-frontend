import { act, render, renderHook } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import DocumentLanguage from "@/components/providers/DocumentLanguage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  setLanguagePreference,
  useLanguagePreference,
} from "@/hooks/useLanguagePreference";
import { getBrowserLocale, MESSAGE_LOCALES } from "@/i18n/locales";

const key = "6529-language-preference";

function useLanguages() {
  return {
    choice: useLanguagePreference(),
    page: useBrowserLocale(),
    search: useBrowserLocale("headerSearch"),
    artwork: useBrowserLocale("artworkShare"),
    share: useBrowserLocale("pageShare", "de-DE"),
  };
}

function simulateStorageChange(
  value: string | null,
  changedKey: string | null = key
) {
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(
    new StorageEvent("storage", {
      storageArea: localStorage,
      key: changedKey,
      newValue: value,
    })
  );
}

let languages: readonly string[];

beforeEach(() => {
  languages = ["fr-FR"];
  jest.spyOn(navigator, "languages", "get").mockImplementation(() => languages);
});

afterEach(() => {
  jest.restoreAllMocks();
  act(() => setLanguagePreference(null));
  document.documentElement.removeAttribute("lang");
});

it.each(MESSAGE_LOCALES)("shares the %s choice across the page", (locale) => {
  const first = renderHook(useLanguages);
  const second = renderHook(() => useBrowserLocale());
  act(() => setLanguagePreference(locale));
  expect(first.result.current).toEqual({
    choice: locale,
    page: locale,
    search: locale,
    artwork: locale,
    share: "de-DE",
  });
  expect(second.result.current).toBe(locale);
  expect(getBrowserLocale()).toBe(locale);
  expect(localStorage.getItem(key)).toBe(locale);
  first.unmount();
  second.unmount();
  expect(renderHook(useLanguagePreference).result.current).toBe(locale);
});

it("keeps a choice until reset and follows later browser changes", () => {
  const { result } = renderHook(useLanguages);
  render(<DocumentLanguage />);
  expect(result.current.choice).toBeNull();
  expect(result.current.page).toBe("fr-FR");
  act(() => setLanguagePreference("ja-JP"));
  languages = ["zh-TW"];
  act(() => {
    window.dispatchEvent(new Event("languagechange"));
  });
  expect(document.documentElement.lang).toBe("ja-JP");
  act(() => setLanguagePreference(null));
  expect(localStorage.getItem(key)).toBeNull();
  expect(document.documentElement.lang).toBe("zh-Hant");
  languages = ["ko-KR"];
  act(() => {
    window.dispatchEvent(new Event("languagechange"));
  });
  expect(result.current.search).toBe("ko-KR");
  expect(result.current.share).toBe("de-DE");
  expect(document.documentElement.lang).toBe("ko-KR");
});

it("follows other tabs, including removal and clearing storage", () => {
  localStorage.setItem(key, "unsupported");
  const { result } = renderHook(useLanguages);
  expect(result.current.choice).toBeNull();
  act(() => simulateStorageChange("tr-TR"));
  expect(result.current.page).toBe("tr-TR");
  act(() => simulateStorageChange(null));
  expect(result.current.page).toBe("fr-FR");
  act(() => simulateStorageChange("en-US"));
  expect(result.current.page).toBe("en-US");
  act(() => simulateStorageChange(null, null));
  expect(result.current.choice).toBeNull();
  expect(result.current.page).toBe("fr-FR");
});

it("keeps a tab-local choice if storage is blocked", () => {
  jest.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Access denied", "SecurityError");
  });
  const { result } = renderHook(useLanguages);
  expect(result.current.page).toBe("fr-FR");
  act(() => setLanguagePreference("ru-RU"));
  expect(result.current.page).toBe("ru-RU");
  expect(result.current.choice).toBe("ru-RU");
  act(() => setLanguagePreference(null));
  expect(result.current.page).toBe("fr-FR");
});

it("keeps a new choice in this tab if an older choice cannot be overwritten", () => {
  localStorage.setItem(key, "en-GB");
  const { result } = renderHook(useLanguages);
  expect(result.current.choice).toBe("en-GB");
  jest.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {
    throw new DOMException("Storage full", "QuotaExceededError");
  });
  act(() => setLanguagePreference("ru-RU"));
  expect(result.current.choice).toBe("ru-RU");
  expect(result.current.page).toBe("ru-RU");
  expect(localStorage.getItem(key)).toBe("en-GB");
});

it("retains the latest choice when only storage reads are blocked", () => {
  const { result } = renderHook(useLanguages);
  jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new DOMException("Read blocked", "SecurityError");
  });
  act(() => setLanguagePreference("tr-TR"));
  expect(result.current.choice).toBe("tr-TR");
  expect(result.current.page).toBe("tr-TR");
  act(() => simulateStorageChange("ko-KR"));
  expect(result.current.page).toBe("ko-KR");
  act(() => setLanguagePreference(null));
  expect(result.current.choice).toBeNull();
  expect(result.current.page).toBe("fr-FR");
});

it("hydrates a saved choice from the server snapshot", async () => {
  localStorage.setItem(key, "pt-BR");
  function Probe() {
    const { choice, page, share } = useLanguages();
    return <span>{[choice ?? "auto", page, share].join("/")}</span>;
  }
  const container = document.createElement("div");
  container.innerHTML = renderToString(<Probe />);
  expect(container).toHaveTextContent("auto/en-US/de-DE");
  const onRecoverableError = jest.fn();
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    await act(async () => {
      root = hydrateRoot(container, <Probe />, { onRecoverableError });
    });
    expect(container).toHaveTextContent("pt-BR/pt-BR/de-DE");
    expect(onRecoverableError).not.toHaveBeenCalled();
  } finally {
    act(() => root?.unmount());
  }
});
