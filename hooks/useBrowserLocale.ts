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

interface BrowserLocaleLoad {
  readonly target: MessageLocale;
  readonly status: "pending" | "failed";
}

let load: BrowserLocaleLoad | null = null;
let unsubscribe: (() => void) | undefined;

function publish(locale: MessageLocale, next: BrowserLocaleLoad | null = null) {
  if (readyLocale === locale && load === next) return;
  readyLocale = locale;
  load = next;
  for (const listener of listeners) listener();
}

function refresh() {
  const target = getBrowserLocale();
  if (hasLocaleMessages(target)) {
    publish(target);
    return;
  }
  if (load?.status === "pending" && load.target === target) return;

  // The request identity also protects against A → B → A and unmount races.
  const request: BrowserLocaleLoad = { target, status: "pending" };
  publish(readyLocale, request);
  void loadLocaleMessages(target).then(
    () => {
      if (load === request && getBrowserLocale() === target) publish(target);
    },
    () => {
      if (load === request && getBrowserLocale() === target) {
        publish(readyLocale, { target, status: "failed" });
      }
    }
  );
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
      load = null;
    }
  };
}

/** Selectors subscribe to load feedback without changing the page snapshot. */
export function useBrowserLocaleLoad(): BrowserLocaleLoad | null {
  return useSyncExternalStore(
    subscribe,
    () => load,
    () => null
  );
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
  // Explicit routes render with the route dictionary on the server. Hydration
  // waits for that dictionary, so both snapshots must read the same override.
  // Unscoped controls start in US English, then follow the ready browser locale.
  const routeLocale = () =>
    override && hasLocaleMessages(override) ? override : DEFAULT_LOCALE;
  return useSyncExternalStore(
    subscribeToLocale,
    () => (override ? routeLocale() : readyLocale),
    routeLocale
  );
}
