"use client";

import { App } from "@capacitor/app";
import {
  Capacitor,
  registerPlugin,
  type PluginListenerHandle,
} from "@capacitor/core";

/**
 * Shared native-shell state for `useCapacitor` and `useAppStorefront`.
 *
 * Every `useCapacitor` consumer used to run its own `App.getState()` read plus
 * `appStateChange` and `orientationchange` listeners, so the cost multiplied
 * with the number of mounted chat rows. These stores keep ONE of each for the
 * whole app: the first subscriber starts them, the last one to leave tears them
 * down (after a microtask, so rows swapped in one commit keep the session), and
 * they never start outside a native shell.
 */

const ORIENTATION_PORTRAIT_QUERY = "(orientation: portrait)";

/**
 * Builds a `subscribe` function for `useSyncExternalStore` that starts
 * `start` for the first subscriber and runs its teardown once the last one has
 * left. Teardown waits a microtask: React runs a commit's unsubscribes before
 * its subscribes, so a row replaced by another in the same commit momentarily
 * leaves zero subscribers and must not restart the native session.
 */
function createSharedSubscribe(
  start: (notify: () => void) => () => void
): (onChange: () => void) => () => void {
  const subscriptions = new Set<() => void>();
  let stop: (() => void) | undefined;

  const notify = () => {
    for (const subscription of subscriptions) {
      subscription();
    }
  };
  const stopWhenUnused = () => {
    if (subscriptions.size === 0) {
      stop?.();
      stop = undefined;
    }
  };

  return (onChange) => {
    if (!Capacitor.isNativePlatform()) {
      return () => undefined;
    }

    // A wrapper per subscription keeps repeated subscriptions of the same
    // callback independent instead of collapsing into one Set entry.
    const subscription = () => onChange();
    subscriptions.add(subscription);
    stop ??= start(notify);

    return () => {
      subscriptions.delete(subscription);
      if (subscriptions.size === 0) {
        void Promise.resolve().then(stopWhenUnused);
      }
    };
  };
}

let appIsActive = false;

/** Whether the native app is in the foreground (`false` until first known). */
export const getCapacitorAppActive = (): boolean => appIsActive;

export const subscribeCapacitorAppState = createSharedSubscribe((notify) => {
  let cancelled = false;
  let receivedStateChange = false;
  let handle: PluginListenerHandle | undefined;

  const setActive = (isActive: boolean) => {
    if (appIsActive === isActive) {
      return;
    }
    appIsActive = isActive;
    notify();
  };
  const removeHandle = async (listener: PluginListenerHandle) => {
    try {
      await listener.remove();
    } catch (error) {
      console.error("Capacitor app state listener cleanup error:", error);
    }
  };
  const listen = async () => {
    try {
      const listener = await App.addListener("appStateChange", (state) => {
        if (cancelled) {
          return;
        }
        receivedStateChange = true;
        setActive(state.isActive);
      });
      if (cancelled) {
        await removeHandle(listener);
      } else {
        handle = listener;
      }
    } catch (error) {
      console.error("Capacitor app state listener error:", error);
    }
  };
  const readInitialState = async () => {
    try {
      const state = await App.getState();
      // A lifecycle event that arrived first is newer than this read.
      if (!cancelled && !receivedStateChange) {
        setActive(state.isActive);
      }
    } catch (error) {
      console.error("Capacitor app state error:", error);
    }
  };

  void listen();
  void readInitialState();

  return () => {
    cancelled = true;
    // The last known state is kept: the next session re-reads the real value,
    // and consumers that remount meanwhile never flash inactive.
    if (handle) {
      void removeHandle(handle);
    }
  };
});

const readIsPortrait = (): boolean => {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return true;
  }

  return window.matchMedia(ORIENTATION_PORTRAIT_QUERY).matches;
};

// The orientation snapshot. `useSyncExternalStore` requires `getSnapshot` to
// return the same value until the store notifies, so it is replaced only by
// the subscription (when it starts, and from `orientationchange`) and cleared
// on teardown. Never by a timer: a re-read at commit must match the render.
let isPortraitSnapshot: boolean | undefined;

/** Whether the native shell is in portrait (always `true` outside native). */
export const getCapacitorIsPortrait = (): boolean => {
  if (!Capacitor.isNativePlatform()) {
    return true;
  }
  // Every consumer of an initial mount renders before the first subscription:
  // the first read is cached so they share one `matchMedia` lookup.
  isPortraitSnapshot ??= readIsPortrait();
  return isPortraitSnapshot;
};

export const subscribeCapacitorOrientation = createSharedSubscribe((notify) => {
  // React re-checks the snapshot right after subscribing, so a change since
  // the pre-subscription read still reaches every consumer.
  isPortraitSnapshot = readIsPortrait();

  const handleOrientationChange = () => {
    const nextIsPortrait = readIsPortrait();
    if (nextIsPortrait === isPortraitSnapshot) {
      return;
    }
    isPortraitSnapshot = nextIsPortrait;
    notify();
  };

  window.addEventListener("orientationchange", handleOrientationChange);

  return () => {
    window.removeEventListener("orientationchange", handleOrientationChange);
    isPortraitSnapshot = undefined;
  };
});

type AppStorefrontPlugin = {
  getCurrent(): Promise<{ countryCode: string | null }>;
  addListener(
    eventName: "storefrontChanged",
    listener: () => void
  ): Promise<PluginListenerHandle>;
};

type AppStorefrontSnapshot = {
  readonly countryCode: string | null;
  readonly status: "unsupported" | "loading" | "unavailable" | "available";
  readonly supportsExternalPurchases: boolean;
};

const APP_STOREFRONT_PLUGIN = "AppStorefront";
const EXTERNAL_PURCHASE_STOREFRONTS = new Set(["USA"]);
const UNSUPPORTED_STOREFRONT = {
  countryCode: null,
  status: "unsupported",
  supportsExternalPurchases: false,
} as const;
const LOADING_STOREFRONT = {
  ...UNSUPPORTED_STOREFRONT,
  status: "loading",
} as const;
const UNAVAILABLE_STOREFRONT = {
  ...UNSUPPORTED_STOREFRONT,
  status: "unavailable",
} as const;

let storefrontPlugin: AppStorefrontPlugin | undefined;
let storefrontSnapshot: AppStorefrontSnapshot = UNSUPPORTED_STOREFRONT;

export const getCapacitorStorefront = () => storefrontSnapshot;
export const getServerCapacitorStorefront = () => UNSUPPORTED_STOREFRONT;

export const subscribeCapacitorStorefront = createSharedSubscribe((notify) => {
  if (
    Capacitor.getPlatform() !== "ios" ||
    !Capacitor.isPluginAvailable(APP_STOREFRONT_PLUGIN)
  ) {
    return () => undefined;
  }

  const plugin = (storefrontPlugin ??= registerPlugin<AppStorefrontPlugin>(
    APP_STOREFRONT_PLUGIN
  ));
  let stopped = false;
  let readVersion = 0;
  let handle: PluginListenerHandle | undefined;

  const publish = (next: AppStorefrontSnapshot) => {
    if (
      next.status === storefrontSnapshot.status &&
      next.countryCode === storefrontSnapshot.countryCode
    ) {
      return;
    }
    storefrontSnapshot = next;
    notify();
  };

  const refresh = async () => {
    const version = ++readVersion;
    publish(LOADING_STOREFRONT);
    const current = await plugin.getCurrent().catch(() => null);
    if (stopped || version !== readVersion) return;

    const countryCode = current?.countryCode;
    if (typeof countryCode !== "string" || countryCode.length === 0) {
      publish(UNAVAILABLE_STOREFRONT);
      return;
    }
    publish({
      countryCode,
      status: "available",
      supportsExternalPurchases: EXTERNAL_PURCHASE_STOREFRONTS.has(countryCode),
    });
  };

  publish(LOADING_STOREFRONT);
  void plugin
    .addListener("storefrontChanged", () => {
      if (!stopped) void refresh();
    })
    .then(async (listener) => {
      if (stopped) {
        await listener.remove();
        return;
      }
      handle = listener;
      await refresh();
    })
    .catch(() => {
      if (!stopped) publish(UNAVAILABLE_STOREFRONT);
    });

  return () => {
    stopped = true;
    storefrontSnapshot = UNSUPPORTED_STOREFRONT;
    if (handle) void handle.remove().catch(() => undefined);
  };
});
