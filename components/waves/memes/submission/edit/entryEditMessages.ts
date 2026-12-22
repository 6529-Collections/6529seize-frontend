import { selectCountKey } from "@/i18n/count-key";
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
    selectCountKey(locale, minutes, {
      one: "memes.entryEdit.minutesLeft.one",
      other: "memes.entryEdit.minutesLeft.other",
      few: "memes.entryEdit.minutesLeft.few",
    }),
    { count: formatInteger(locale, minutes) }
  );
}

/** The time left in a tight space, for example "12 min left". */
export function formatEntryEditShortTimeLeft(
  locale: SupportedLocale,
  minutes: number
): string {
  return t(
    locale,
    selectPluralCategory(locale, minutes) === "one"
      ? "memes.entryEdit.minutesLeftShort.one"
      : "memes.entryEdit.minutesLeftShort.other",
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

/** The code an edit reports when its signature was declined. */
export const SIGNATURE_DECLINED = "SIGNATURE_DECLINED";

// Refusals a new try can't change: the form stops offering Save.
const WINDOW_CLOSED_CODES = new Set(["COMPETITION_ENTRY_EDIT_WINDOW_CLOSED"]);
const ENTRY_CLOSED_CODES = new Set([
  "COMPETITION_ENTRY_EDIT_NOT_AUTHOR",
  "COMPETITION_ENTRY_EDIT_NOT_ACTIVE",
  "COMPETITION_ENTRY_EDIT_WAVE_MOVED",
  "COMPETITION_PARTICIPATION_CLOSED",
  "COMPETITION_NOT_ACCEPTING",
]);

/** Whether a refusal code closes the form for saving, and why. */
export const getEntryEditClosedReason = (
  code: string | null | undefined
): "window" | "entry" | null => {
  if (!code) return null;
  if (WINDOW_CLOSED_CODES.has(code)) return "window";
  return ENTRY_CLOSED_CODES.has(code) ? "entry" : null;
};

/** The message for the backend's refusal of an edit, or null for any other error. */
export const getEntryEditErrorMessageKey = (
  error: unknown
): MessageKey | null => {
  const code = getStructuredApiErrorCode(error);
  return code ? (EDIT_ERROR_MESSAGE_KEYS[code] ?? null) : null;
};
