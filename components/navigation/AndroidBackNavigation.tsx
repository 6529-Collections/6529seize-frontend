"use client";

import {
  E2EE_CHAT_FROM_PARAM,
  getE2eeChatReturnRoute,
} from "@/components/e2ee/conversation/e2eeChatOrigin";
import { useMyStreamOptional } from "@/contexts/wave/MyStreamContext";
import { useNavigationHistoryContext } from "@/contexts/NavigationHistoryContext";
import { useWaveInformation } from "@/contexts/WaveInformationContext";
import {
  getActiveWaveIdFromUrl,
  getEncryptedConversationIdFromPathname,
  getEncryptedMessagesRoute,
  isEncryptedDevicesPhoneEntry,
  getHomeRoute,
  getMessagesBaseRoute,
  isMessageComposePathname,
  getWaveHomeRoute,
  isEncryptedMessagesPathname,
} from "@/helpers/navigation.helpers";
import { closeDropInCurrentUrl } from "@/helpers/waves/close-drop.helpers";
import { isProfileWavesFeed } from "@/helpers/waves/profile-feed-navigation";
import { useNativeKeyboard } from "@/hooks/useNativeKeyboard";
import { dismissAndroidBackLayer } from "@/services/capacitor/android-back-layers";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { Keyboard } from "@capacitor/keyboard";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useExitActiveWave } from "./useExitActiveWave";
import { runPhoneChevronBackTransition } from "@/helpers/waves/wave-navigation-transition";

const ROOT_ROUTES = new Set([
  "/",
  "/discover",
  "/waves",
  "/messages",
  "/notifications",
  "/network",
  "/the-memes",
]);
const BACK_REPEAT_INTERVAL_MS = 250;
// A hiding keyboard normally finishes within the native animation. Past this,
// treat the phase as stale so a lost hide event cannot swallow every Back.
// Keep it longer than NATIVE_KEYBOARD_HIDE_FALLBACK_MS (500 ms) in
// hooks/useNativeKeyboard.ts, which normally ends the phase first.
const KEYBOARD_HIDING_BACK_WINDOW_MS = 600;

function dismissKeyboard(
  keyboard: ReturnType<typeof useNativeKeyboard>,
  hidingSince: number | null
): boolean {
  if (keyboard.phase === "hiding") {
    // A stale hiding phase must not consume Back, even if it reports visible.
    if (
      hidingSince === null ||
      Date.now() - hidingSince >= KEYBOARD_HIDING_BACK_WINDOW_MS
    ) {
      return false;
    }
  } else if (!keyboard.isVisible) {
    return false;
  }
  // Android normally dismisses the IME before dispatching Back. Also cover
  // shells that deliver the callback while their keyboard is hiding.
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }
  if (keyboard.isVisible && Capacitor.isPluginAvailable("Keyboard")) {
    void Keyboard.hide().catch(() => undefined);
  }
  return true;
}

function dismissQueryOverlay(url: URL): boolean {
  if (url.searchParams.has("drop")) {
    closeDropInCurrentUrl();
    return true;
  }
  if (url.searchParams.has("create")) {
    url.searchParams.delete("create");
    globalThis.history.replaceState(null, "", url);
    return true;
  }
  return false;
}

function getParentRoute(url: URL): string | null {
  if (getEncryptedConversationIdFromPathname(url.pathname)) {
    return getE2eeChatReturnRoute(url.searchParams.get(E2EE_CHAT_FROM_PARAM));
  }
  if (
    url.pathname === "/preferences" &&
    isEncryptedDevicesPhoneEntry(
      url.searchParams.get("tab"),
      url.searchParams.get("from")
    )
  ) {
    return getEncryptedMessagesRoute();
  }
  if (isEncryptedMessagesPathname(url.pathname)) {
    return url.pathname === getEncryptedMessagesRoute()
      ? getMessagesBaseRoute(true)
      : getEncryptedMessagesRoute();
  }
  if (
    url.pathname === "/waves/create" ||
    isMessageComposePathname(url.pathname)
  ) {
    return getWaveHomeRoute({
      isDirectMessage: url.pathname.startsWith("/messages"),
      isApp: true,
    });
  }
  return null;
}

/** One native subscription; UI and route changes only update its callback. */
export default function AndroidBackNavigation() {
  const router = useRouter();
  const history = useNavigationHistoryContext();
  const information = useWaveInformation();
  const myStream = useMyStreamOptional();
  const exitActiveWave = useExitActiveWave();
  const keyboard = useNativeKeyboard();
  const keyboardHidingSince = useRef<number | null>(null);
  useLayoutEffect(() => {
    keyboardHidingSince.current =
      keyboard.phase === "hiding" ? Date.now() : null;
  }, [keyboard.phase]);

  const handleBack = useCallback(() => {
    if (dismissKeyboard(keyboard, keyboardHidingSince.current)) return;
    if (dismissAndroidBackLayer()) return;

    const url = new URL(globalThis.location.href);
    if (dismissQueryOverlay(url)) return;
    if (information?.returnFromNavigation || information?.request?.overlay) {
      history.goBack();
      return;
    }

    const isDirectMessage = url.pathname.startsWith("/messages");
    const waveId = getActiveWaveIdFromUrl({
      pathname: url.pathname,
      searchParams: url.searchParams,
    });
    if (waveId || isProfileWavesFeed(url.pathname, url.searchParams)) {
      if (myStream) exitActiveWave(isDirectMessage);
      else router.replace(getWaveHomeRoute({ isDirectMessage, isApp: true }));
      return;
    }
    const parentRoute = getParentRoute(url);
    if (parentRoute) {
      runPhoneChevronBackTransition(parentRoute, () =>
        router.replace(parentRoute)
      );
      return;
    }
    if (history.canGoBack) {
      history.goBack();
    } else if (!ROOT_ROUTES.has(url.pathname)) {
      // A direct/deep link without app history still has an in-app way back.
      router.replace(getHomeRoute());
    } else {
      void App.minimizeApp().catch(() => undefined);
    }
  }, [keyboard, information, history, myStream, exitActiveWave, router]);

  const callback = useRef(handleBack);
  useLayoutEffect(() => {
    callback.current = handleBack;
  }, [handleBack]);

  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      Capacitor.getPlatform() !== "android"
    ) {
      return;
    }
    let disposed = false;
    let lastBackAt = Number.NEGATIVE_INFINITY;
    const listener = App.addListener("backButton", () => {
      const now = Date.now();
      // Do not let key repeats race a closing layer or an asynchronous route.
      if (disposed || now - lastBackAt < BACK_REPEAT_INTERVAL_MS) return;
      lastBackAt = now;
      callback.current();
    });
    void listener.catch(() => undefined);
    return () => {
      disposed = true;
      void listener.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, []);

  return null;
}
