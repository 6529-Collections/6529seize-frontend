import "@/i18n/namespaces/interface-feedback";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";

// Only match the sanitizer's fixed sentences. Never interpolate diagnostics into
// a translation or classify a message again after it has been sanitized.
const ERROR_KEYS = [
  "interface.feedback.error.storageLost",
  "interface.feedback.error.walletRefresh",
  "interface.feedback.error.walletDisconnect",
  "interface.feedback.error.walletInit",
  "interface.feedback.error.walletCache",
  "interface.feedback.error.walletCleanup",
  "interface.feedback.error.walletService",
  "interface.feedback.error.network",
  "interface.feedback.error.timeout",
  "interface.feedback.error.unauthorized",
  "interface.feedback.error.invalid",
  "interface.feedback.error.missing",
  "interface.feedback.error.rateLimited",
  "interface.feedback.error.wallet",
  "interface.feedback.error.signature",
  "interface.feedback.error.rejected",
  "interface.feedback.error.balance",
  "interface.feedback.error.unexpected",
  "interface.feedback.error.authentication",
  "interface.feedback.error.generic",
] as const satisfies readonly MessageKey[];

export function localizeSanitizedError(
  locale: MessageLocale,
  sanitized: string
): string {
  if (locale === DEFAULT_LOCALE) return sanitized;
  const key = ERROR_KEYS.find(
    (candidate) => t(DEFAULT_LOCALE, candidate) === sanitized
  );
  return key ? t(locale, key) : sanitized;
}
