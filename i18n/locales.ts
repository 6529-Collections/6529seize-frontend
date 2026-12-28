import { readLanguagePreference } from "@/i18n/languagePreference";

export const DEFAULT_LOCALE = "en-US" as const;

// Explicit route tags stay strict, independently of browser preferences.
export const SUPPORTED_LOCALES = [
  DEFAULT_LOCALE,
  "en-GB",
  "fr-FR",
  "es-ES",
  "de-DE",
] as const;

export type RouteLocale = (typeof SUPPORTED_LOCALES)[number];

export type MessageLocaleScope =
  | "headerSearch"
  | "artworkShare"
  | "pageShare"
  | "page";

// Browser-selected UI and scoped controls share the same dictionaries.
export const MESSAGE_LOCALES = [
  ...SUPPORTED_LOCALES,
  "pt-BR",
  "ja-JP",
  "zh-Hans",
  "zh-Hant",
  "ko-KR",
  "tr-TR",
  "ru-RU",
  "af-ZA",
  "az-Latn-AZ",
  "bn-BD",
  "bs-Latn-BA",
  "ca-ES",
  "cs-CZ",
  "da-DK",
  "el-GR",
  "gl-ES",
  "hi-IN",
  "ka-GE",
  "kk-Cyrl-KZ",
  "lv-LV",
  "mk-MK",
  "ml-IN",
  "mr-IN",
  "ms-MY",
  "or-IN",
  "pa-Guru-IN",
  "ro-RO",
  "si-LK",
  "sk-SK",
  "te-IN",
  "uz-Latn-UZ",
  "bg-BG",
  "fi-FI",
  "hu-HU",
  "hy-AM",
  "id-ID",
  "it-IT",
  "nl-NL",
  "pl-PL",
  "sr-Cyrl-RS",
  "sv-SE",
  "sw-KE",
  "th-TH",
  "uk-UA",
  "vi-VN",
  "as-IN",
  "cy-GB",
  "et-EE",
  "fil-PH",
  "gu-IN",
  "hr-HR",
  "is-IS",
  "jv-ID",
  "kn-IN",
  "ky-KG",
  "lo-LA",
  "mn-Cyrl-MN",
  "mt-MT",
  "my-MM",
  "nb-NO",
  "ne-NP",
  "sl-SI",
  "sq-AL",
  "ta-IN",
  "zu-ZA",
  "fa-IR",
  "ar",
  "he-IL",
  "ur-PK",
  "eu-ES",
  "lt-LT",
] as const;
export type MessageLocale = (typeof MESSAGE_LOCALES)[number];
export type SupportedLocale = MessageLocale;

function findExactLocale<T extends string>(
  locale: string | null | undefined,
  available: readonly T[]
): T | undefined {
  if (typeof locale !== "string") return undefined;
  const key = locale.toLowerCase();
  return available.find((candidate) => candidate.toLowerCase() === key);
}

export function isSupportedLocale(locale: string | null | undefined): boolean {
  return findExactLocale(locale, SUPPORTED_LOCALES) !== undefined;
}

export function resolveExplicitLocale(
  searchParams: Pick<URLSearchParams, "get"> | null | undefined
): RouteLocale | undefined {
  return findExactLocale(searchParams?.get("locale"), SUPPORTED_LOCALES);
}

export function normalizeLocale(
  locale: string | null | undefined
): RouteLocale {
  return findExactLocale(locale, SUPPORTED_LOCALES) ?? DEFAULT_LOCALE;
}

export function normalizeMessageLocale(
  locale: string | null | undefined
): MessageLocale {
  return findExactLocale(locale, MESSAGE_LOCALES) ?? DEFAULT_LOCALE;
}

function matchPreference(
  preference: unknown,
  available: readonly MessageLocale[]
): MessageLocale | undefined {
  if (typeof preference !== "string") return undefined;
  const exact = findExactLocale(preference, available);
  if (exact) return exact;

  try {
    const requested = new Intl.Locale(preference);
    const { region } = requested;
    // Match generic Norwegian to Bokmål and keep Nynorsk (nn) separate.
    const language = requested.language === "no" ? "nb" : requested.language;
    if (language === "zh") {
      const writingSystem = requested.maximize().script;
      return writingSystem
        ? findExactLocale(`zh-${writingSystem}`, available)
        : undefined;
    }
    if (
      new Intl.Locale(language).maximize().script !==
      requested.maximize().script
    )
      return undefined;
    if (region) {
      const regional = findExactLocale(`${language}-${region}`, available);
      if (regional) return regional;
    }
    if (language === "en") return DEFAULT_LOCALE;
    const choices = available.filter(
      (locale) => locale === language || locale.startsWith(`${language}-`)
    );
    return choices.length === 1 ? choices[0] : undefined;
  } catch {
    // A malformed preference must not hide later valid ones.
    return undefined;
  }
}

/** A missing or unrecognized setting follows the browser. */
export function getLanguagePreference(): MessageLocale | null {
  return findExactLocale(readLanguagePreference(), MESSAGE_LOCALES) ?? null;
}

/** Resolve the saved choice before consulting the browser's language order. */
export function getBrowserLocale(_scope?: MessageLocaleScope): MessageLocale {
  const selected = getLanguagePreference();
  if (selected) return selected;

  const browser = (globalThis as { navigator?: Navigator }).navigator;
  const languages: unknown = browser?.languages;
  if (Array.isArray(languages)) {
    for (const preference of languages) {
      const match = matchPreference(preference, MESSAGE_LOCALES);
      if (match) return match;
    }
  }
  return matchPreference(browser?.language, MESSAGE_LOCALES) ?? DEFAULT_LOCALE;
}
