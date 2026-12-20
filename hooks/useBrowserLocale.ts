"use client";

import { useCallback, useSyncExternalStore } from "react";
import { subscribeToLanguageChanges } from "@/i18n/languagePreference";
import {
  DEFAULT_LOCALE,
  getBrowserLocale,
  type MessageLocale,
  type MessageLocaleScope,
  type RouteLocale,
  type SupportedLocale,
} from "@/i18n/locales";
import { hasLocaleMessages, loadLocaleMessages } from "@/i18n/messages";

// Publish one ready language for the whole page, including newly mounted
// controls. Keep the previous copy and document language during a chunk load.
const listeners = new Set<() => void>();
let readyLocale: MessageLocale = DEFAULT_LOCALE;
let unsubscribe: (() => void) | undefined;

function publish(locale: MessageLocale) {
  if (readyLocale === locale) return;
  readyLocale = locale;
  for (const listener of listeners) listener();
}

function refresh() {
  const target = getBrowserLocale();
  if (hasLocaleMessages(target)) {
    publish(target);
    return;
  }
  void loadLocaleMessages(target)
    .then(() => {
      if (listeners.size && getBrowserLocale() === target) publish(target);
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) {
    unsubscribe = subscribeToLanguageChanges(refresh);
    refresh();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      unsubscribe?.();
      unsubscribe = undefined;
      readyLocale = DEFAULT_LOCALE;
    }
  };
}

export function useBrowserLocale(
  scope: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale;
export function useBrowserLocale(): SupportedLocale;
export function useBrowserLocale(
  _scope?: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale {
  const subscribeToLocale = useCallback(
    (listener: () => void) => {
      if (!override) return subscribe(listener);
      let active = true;
      if (!hasLocaleMessages(override)) {
        void loadLocaleMessages(override)
          .then(() => {
            if (active) listener();
          })
          .catch(() => undefined);
      }
      return () => {
        active = false;
      };
    },
    [override]
  );
  const routeLocale = () =>
    override && hasLocaleMessages(override) ? override : DEFAULT_LOCALE;
  return useSyncExternalStore(
    subscribeToLocale,
    () => (override ? routeLocale() : readyLocale),
    routeLocale
  );
}
