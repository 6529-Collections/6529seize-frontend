"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_LOCALE,
  getBrowserLocale,
  type MessageLocale,
  type MessageLocaleScope,
  type RouteLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import { hasLocaleMessages, loadLocaleMessages } from "@/i18n/messages";

export function useBrowserLocale(
  scope: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale;
export function useBrowserLocale(): SupportedLocale;
export function useBrowserLocale(
  scope?: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale {
  // SSR and hydration use the route language when available. Apply browser
  // preferences only after hydration.
  const [locale, setLocale] = useState<MessageLocale>(DEFAULT_LOCALE);

  useEffect(() => {
    let active = true;

    const resolveLocale = () => override ?? getBrowserLocale(scope);

    const updateLocale = () => {
      const targetLocale = resolveLocale();
      if (hasLocaleMessages(targetLocale)) {
        setLocale(targetLocale);
        return;
      }

      // Keep the current locale until the dictionary arrives, so copy and
      // formatting switch together. If it cannot load, stay where we are.
      loadLocaleMessages(targetLocale)
        .then(() => {
          if (active && resolveLocale() === targetLocale) {
            setLocale(targetLocale);
          }
        })
        .catch(() => undefined);
    };

    updateLocale();
    if (!override) {
      globalThis.addEventListener("languagechange", updateLocale);
    }

    return () => {
      active = false;
      globalThis.removeEventListener("languagechange", updateLocale);
    };
  }, [scope, override]);

  if (override) return hasLocaleMessages(override) ? override : DEFAULT_LOCALE;
  return locale;
}
