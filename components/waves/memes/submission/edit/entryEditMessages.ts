import "@/i18n/namespaces/entry-edit";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { getStructuredApiErrorCode } from "@/services/api/common-api";

export function formatEntryEditTimeLeft(
  locale: SupportedLocale,
  minutes: number
): string {
  return t(
    locale,
    selectPluralCategory(locale, minutes) === "one"
      ? "memes.entryEdit.minutesLeft.one"
      : "memes.entryEdit.minutesLeft.other",
    { count: formatInteger(locale, minutes) }
  );
}

const EDIT_ERROR_MESSAGE_KEYS: Readonly<Record<string, MessageKey>> = {
  COMPETITION_ENTRY_EDIT_WINDOW_CLOSED: "memes.entryEdit.error.windowClosed",
  COMPETITION_ENTRY_EDIT_NOT_AUTHOR: "memes.entryEdit.error.notAuthor",
  COMPETITION_ENTRY_EDIT_NOT_ACTIVE: "memes.entryEdit.error.notActive",
  COMPETITION_ENTRY_EDIT_WAVE_MOVED: "memes.entryEdit.error.waveMoved",
};

/** The message for the backend's refusal of an edit, or null for any other error. */
export const getEntryEditErrorMessageKey = (
  error: unknown
): MessageKey | null => {
  const code = getStructuredApiErrorCode(error);
  return code ? (EDIT_ERROR_MESSAGE_KEYS[code] ?? null) : null;
};
