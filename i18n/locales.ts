export const DEFAULT_LOCALE = "en-US" as const;

export const SUPPORTED_LOCALES = [
  DEFAULT_LOCALE,
  "en-GB",
  "fr-FR",
  "es-ES",
  "de-DE",
] as const;

export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

// Brazilian Portuguese currently covers header search only. Keep it out of
// document language selection and routes that accept an explicit locale.
const HEADER_SEARCH_LOCALES = [...SUPPORTED_LOCALES, "pt-BR"] as const;
export type MessageLocale = (typeof HEADER_SEARCH_LOCALES)[number];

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

export function normalizeLocale(
  locale: string | null | undefined
): SupportedLocale {
  return findExactLocale(locale, SUPPORTED_LOCALES) ?? DEFAULT_LOCALE;
}

export function normalizeMessageLocale(
  locale: string | null | undefined
): MessageLocale {
  return findExactLocale(locale, HEADER_SEARCH_LOCALES) ?? DEFAULT_LOCALE;
}

function matchPreference(
  preference: unknown,
  available: readonly MessageLocale[]
): MessageLocale | undefined {
  if (typeof preference !== "string") return undefined;
  const exact = findExactLocale(preference, available);
  if (exact) return exact;

  try {
    const { language, region, script } = new Intl.Locale(preference);
    // All current translations use Latin script. A different script is
    // not interchangeable even if the language is the same.
    if (script && script !== "Latn") return undefined;
    if (region) {
      const regional = findExactLocale(`${language}-${region}`, available);
      if (regional) return regional;
    }
    if (language === "en") return DEFAULT_LOCALE;
    const choices = available.filter((locale) =>
      locale.startsWith(`${language}-`)
    );
    return choices.length === 1 ? choices[0] : undefined;
  } catch {
    // A malformed preference must not hide later valid ones.
    return undefined;
  }
}

/** Prefer the user's language order, then fall back to the source language. */
export function getBrowserLocale(): SupportedLocale;
export function getBrowserLocale(scope?: "headerSearch"): MessageLocale;
export function getBrowserLocale(scope?: "headerSearch"): MessageLocale {
  const available =
    scope === "headerSearch" ? HEADER_SEARCH_LOCALES : SUPPORTED_LOCALES;
  const browser = (globalThis as { navigator?: Navigator }).navigator;
  const languages: unknown = browser?.languages;
  if (Array.isArray(languages)) {
    for (const preference of languages) {
      const match = matchPreference(preference, available);
      if (match) return match;
    }
  }
  return matchPreference(browser?.language, available) ?? DEFAULT_LOCALE;
}
