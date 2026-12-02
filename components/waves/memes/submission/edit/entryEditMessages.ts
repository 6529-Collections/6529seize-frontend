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
  // Refusals an edit can meet inside its window, shared with new entries.
  COMPETITION_PARTICIPATION_CLOSED: "memes.entryEdit.error.participationClosed",
  COMPETITION_NOT_ACCEPTING: "memes.entryEdit.error.notAccepting",
  COMPETITION_DECISION_PENDING: "memes.entryEdit.error.decisionPending",
  COMPETITION_CONFIG_CHANGED: "memes.entryEdit.error.rulesChanged",
  MEME_COLLABORATION_ARTWORK_LOCKED: "memes.entryEdit.error.artworkLocked",
  // Signature refusals: every edit is signed.
  COMPETITION_SIGNATURE_REQUIRED: "memes.entryEdit.error.signatureRequired",
  COMPETITION_SIGNATURE_WALLET_REQUIRED:
    "memes.entryEdit.error.signatureWalletRequired",
  COMPETITION_SIGNATURE_INVALID: "memes.entryEdit.error.signatureInvalid",
  COMPETITION_SIGNATURE_EXPIRED: "memes.entryEdit.error.signatureExpired",
  COMPETITION_SIGNATURE_NONCE_USED: "memes.entryEdit.error.signatureReused",
};

/** The message for the backend's refusal of an edit, or null for any other error. */
export const getEntryEditErrorMessageKey = (
  error: unknown
): MessageKey | null => {
  const code = getStructuredApiErrorCode(error);
  return code ? (EDIT_ERROR_MESSAGE_KEYS[code] ?? null) : null;
};
