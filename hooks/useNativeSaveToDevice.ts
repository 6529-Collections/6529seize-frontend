"use client";

import type { AppToastInput } from "@/components/utils/toast/AppToast";
import {
  canSaveToDeviceInNativeApp,
  isSaveToDeviceDenied,
  type MediaSaveResult,
} from "@/helpers/native-media-save.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/save-to-device";
import { useCallback, useSyncExternalStore } from "react";

/**
 * The root's AppToastContainer shows a toast for this window event. Asking
 * this way keeps the toast library, which the root already loads, out of the
 * download surfaces' bundles; importing it here moved shared code into new
 * root chunks.
 */
const APP_TOAST_EVENT = "6529:app-toast";

function requestAppToast(toast: AppToastInput): void {
  globalThis.dispatchEvent(new CustomEvent(APP_TOAST_EVENT, { detail: toast }));
}

const subscribeToHydration = () => () => undefined;
const getHydratedSnapshot = () => true;
const getServerHydratedSnapshot = () => false;

export type SaveToDeviceOutcome =
  | { readonly result: MediaSaveResult }
  | { readonly error: unknown };

/** One line saying where a saved file went, or why it was not saved. */
export function getSaveToDeviceMessage(
  locale: SupportedLocale,
  outcome: SaveToDeviceOutcome
): string {
  if ("result" in outcome) {
    return t(
      locale,
      outcome.result.collection === "downloads"
        ? "saveToDevice.savedToDownloads"
        : "saveToDevice.savedToGallery"
    );
  }
  return t(
    locale,
    isSaveToDeviceDenied(outcome.error)
      ? "saveToDevice.denied"
      : "saveToDevice.failed"
  );
}

/**
 * Whether this phone app saves files to the device (the Android app from the
 * release with the MediaSave plugin). Download controls there save the file
 * and a separate Share control opens the share panel; elsewhere in the apps
 * one "Save or share" control opens the share panel. False on the web and
 * during server and hydration renders.
 */
export default function useNativeSaveToDevice() {
  const locale = useBrowserLocale();
  const isHydrated = useSyncExternalStore(
    subscribeToHydration,
    getHydratedSnapshot,
    getServerHydratedSnapshot
  );
  const canSaveToDevice = isHydrated && canSaveToDeviceInNativeApp();

  /** Runs a save and reports where the file went, or that it failed. */
  const saveWithFeedback = useCallback(
    async (save: () => Promise<MediaSaveResult>): Promise<boolean> => {
      try {
        const result = await save();
        requestAppToast({
          type: "success",
          title: getSaveToDeviceMessage(locale, { result }),
        });
        return true;
      } catch (error) {
        requestAppToast({
          type: "error",
          title: getSaveToDeviceMessage(locale, { error }),
        });
        return false;
      }
    },
    [locale]
  );

  return { canSaveToDevice, saveWithFeedback };
}
