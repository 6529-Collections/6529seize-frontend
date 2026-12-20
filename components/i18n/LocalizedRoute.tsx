"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeLocale,
  type SupportedLocale,
} from "@/i18n/locales";

const DisplayLanguage = createContext<SupportedLocale | undefined>(undefined);
const LinkLanguage = createContext<SupportedLocale | null | undefined>(
  undefined
);

/** Keep standalone panels in the locale their callers supply. */
export function usePageLanguage(fallback: SupportedLocale) {
  return useContext(DisplayLanguage) ?? fallback;
}

/** Only an explicit route locale may travel in links and filters. */
export function usePageLinkLocale(fallback: SupportedLocale) {
  const selected = useContext(LinkLanguage);
  return selected === undefined ? fallback : (selected ?? DEFAULT_LOCALE);
}

// Some lists rewrite their filters on mount. Dropping an explicit en-US
// would switch languages underneath a visitor with a different preference.
export function useKeepDefaultLocale() {
  return useContext(LinkLanguage) === DEFAULT_LOCALE;
}

export function LocalizedRoute({
  as: Element = "main",
  requestedLocale,
  children,
  ...attributes
}: {
  readonly as?: "main" | "div";
  readonly requestedLocale?: string | readonly string[] | null | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly "data-nft-card-page"?: boolean;
}) {
  const first =
    typeof requestedLocale === "string"
      ? requestedLocale
      : requestedLocale?.[0];
  const override = isSupportedLocale(first)
    ? normalizeLocale(first)
    : undefined;
  const language = useBrowserLocale("page", override);

  return (
    <Element {...attributes} lang={language}>
      <DisplayLanguage.Provider value={language}>
        <LinkLanguage.Provider value={override ?? null}>
          {children}
        </LinkLanguage.Provider>
      </DisplayLanguage.Provider>
    </Element>
  );
}
