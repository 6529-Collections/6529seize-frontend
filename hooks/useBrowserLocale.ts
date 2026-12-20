"use client";

import { useCallback, useContext, useSyncExternalStore } from "react";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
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

const noop = () => undefined;

function subscribeToOverride(locale: RouteLocale, listener: () => void) {
  if (hasLocaleMessages(locale)) return noop;

  let active = true;
  let stopRetry: (() => void) | undefined;
  function request() {
    void loadLocaleMessages(locale).then(
      () => {
        stopRetry?.();
        if (active) listener();
      },
      () => {
        // A retry from the picker must also wake a failed route subscription.
        if (active) stopRetry ??= subscribeToLanguageChanges(request);
      }
    );
  }
  request();
  return () => {
    active = false;
    stopRetry?.();
  };
}

export function useBrowserLocale(
  scope: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale;
export function useBrowserLocale(): SupportedLocale;
export function useBrowserLocale(
  scope?: MessageLocaleScope,
  override?: RouteLocale
): MessageLocale {
  const pageLanguage = useContext(RouteLanguageContext);
  // Only ordinary page controls inherit. Explicitly scoped controls keep
  // their own route resolution and the provider never reads its own output.
  const inherited = scope === undefined ? pageLanguage : undefined;
  const subscribeToLocale = useCallback(
    (listener: () => void) => {
      if (inherited) return noop;
      return override
        ? subscribeToOverride(override, listener)
        : subscribe(listener);
    },
    [inherited, override]
  );
  const routeLocale = () =>
    override && hasLocaleMessages(override) ? override : DEFAULT_LOCALE;
  return useSyncExternalStore(
    subscribeToLocale,
    () => inherited ?? (override ? routeLocale() : readyLocale),
    () => inherited ?? routeLocale()
  );
}
