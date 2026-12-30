"use client";

import { createContext, useContext, type ReactNode } from "react";
import { RouteLanguageContext } from "./RouteLanguageContext";
import { textDirection } from "@/i18n/direction";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  normalizeLocale,
  type SupportedLocale,
} from "@/i18n/locales";

const LinkLanguage = createContext<SupportedLocale | null | undefined>(
  undefined
);

/** Keep standalone panels in the locale their callers supply. */
export function usePageLanguage(fallback: SupportedLocale) {
  return useContext(RouteLanguageContext) ?? fallback;
}

/** Only an explicit route locale may travel in links and filters. */
function usePageLinkLocale(fallback: SupportedLocale) {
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
  readonly as?: "div";
  readonly requestedLocale?: string | readonly string[] | null | undefined;
  readonly children: ReactNode;
  readonly className?: string | undefined;
  readonly "data-nft-card-page"?: boolean;
}

export function LocalizedRoute({ as = "div", ...props }: LocalizedRouteProps) {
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
    <RouteLanguageContext.Provider value={language}>
      <LinkLanguage.Provider value={override ?? null}>
        {children}
      </LinkLanguage.Provider>
    </RouteLanguageContext.Provider>
  );

  return Element ? (
    <Element {...attributes} lang={language} dir={textDirection(language)}>
      {content}
    </Element>
  ) : (
    content
  );
}
