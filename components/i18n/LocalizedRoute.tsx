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

export interface PageLinkOptions {
  readonly locale: SupportedLocale;
  readonly keepDefaultLocale: boolean;
}

export function usePageLinkOptions(fallback: SupportedLocale): PageLinkOptions {
  const locale = usePageLinkLocale(fallback);
  const keepDefaultLocale = useKeepDefaultLocale();
  return { locale, keepDefaultLocale };
}

interface LocalizedRouteProps {
  readonly as?: "main" | "div";
  readonly requestedLocale?: string | readonly string[] | null | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly "data-nft-card-page"?: boolean;
}

export function LocalizedRoute({ as = "main", ...props }: LocalizedRouteProps) {
  return <LocalizedRouteProvider as={as} {...props} />;
}

/** Omit the element when the caller needs to own its existing route root. */
export function LocalizedRouteProvider({
  as: Element,
  requestedLocale,
  children,
  ...attributes
}: LocalizedRouteProps) {
  const first =
    typeof requestedLocale === "string"
      ? requestedLocale
      : requestedLocale?.[0];
  const override = isSupportedLocale(first)
    ? normalizeLocale(first)
    : undefined;
  const language = useBrowserLocale("page", override);

  const content = (
    <DisplayLanguage.Provider value={language}>
      <LinkLanguage.Provider value={override ?? null}>
        {children}
      </LinkLanguage.Provider>
    </DisplayLanguage.Provider>
  );

  return Element ? (
    <Element {...attributes} lang={language}>
      {content}
    </Element>
  ) : (
    content
  );
}
