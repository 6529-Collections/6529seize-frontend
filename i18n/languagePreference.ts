import type { MessageLocale } from "@/i18n/locales";

const KEY = "6529-language-preference";
const subscribers = new Set<() => void>();
// A rejected write still applies to this tab, including a reset to automatic.
let unsaved: MessageLocale | null | undefined;

export function readLanguagePreference(): string | null {
  if (typeof window === "undefined") return null;
  if (unsaved !== undefined) return unsaved;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function notify() {
  for (const listener of subscribers) listener();
}

export function saveLanguagePreference(value: MessageLocale | null) {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, value);
    unsaved = undefined;
  } catch {
    unsaved = value;
  }
  // The storage event only fires in other documents.
  notify();
}

function onStorage(event: StorageEvent) {
  if (event.key !== KEY && event.key !== null) return;
  try {
    if (event.storageArea && event.storageArea !== window.localStorage) return;
  } catch {
    return;
  }
  unsaved = undefined;
  notify();
}

export function subscribeToLanguageChanges(listener: () => void) {
  if (subscribers.size === 0) {
    window.addEventListener("languagechange", notify);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", notify);
  }
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
    if (subscribers.size === 0) {
      window.removeEventListener("languagechange", notify);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", notify);
    }
  };
}
