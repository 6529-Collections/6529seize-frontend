"use client";

import { useSyncExternalStore } from "react";
import {
  saveLanguagePreference,
  subscribeToLanguageChanges,
} from "@/i18n/languagePreference";
import {
  getLanguagePreference,
  MESSAGE_LOCALES,
  type MessageLocale,
} from "@/i18n/locales";

/** null means that the site follows the browser's language preferences. */
export function useLanguagePreference(): MessageLocale | null {
  return useSyncExternalStore(
    subscribeToLanguageChanges,
    getLanguagePreference,
    () => null
  );
}

export function setLanguagePreference(value: MessageLocale | null): void {
  if (value === null || MESSAGE_LOCALES.includes(value)) {
    saveLanguagePreference(value);
  }
}
