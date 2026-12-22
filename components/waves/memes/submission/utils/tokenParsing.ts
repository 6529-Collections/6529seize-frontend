import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/artwork-feedback";

function validateRange(range: string, locale: MessageLocale): string | null {
  const parts = range.split("-");
  const [startRaw, endRaw] = parts;
  if (parts.length !== 2 || !startRaw || !endRaw) {
    return t(locale, "artworkFeedback.tokens.format");
  }
  const start = Number.parseInt(startRaw.trim(), 10);
  const end = Number.parseInt(endRaw.trim(), 10);
  if (Number.isNaN(start) || Number.isNaN(end)) {
    return t(locale, "artworkFeedback.tokens.numbers");
  }
  if (start < 0 || end < 0) {
    return t(locale, "artworkFeedback.tokens.nonNegativeRange");
  }
  if (start > end) {
    return t(locale, "artworkFeedback.tokens.order");
  }
  if (start === end) {
    return t(locale, "artworkFeedback.tokens.single");
  }
  return null;
}

function validateToken(token: string, locale: MessageLocale): string | null {
  const id = Number.parseInt(token, 10);
  if (Number.isNaN(id)) {
    return t(locale, "artworkFeedback.tokens.ids");
  }
  if (id < 0) {
    return t(locale, "artworkFeedback.tokens.nonNegativeId");
  }
  return null;
}

/**
 * Validates token ID format.
 * Valid formats: "1", "1,2,3", "1-5", "1,2,5-10"
 * Returns null if valid, error message if invalid.
 */
export function validateTokenIdFormat(
  input: string,
  locale: MessageLocale = DEFAULT_LOCALE
): string | null {
  for (const segment of input.split(",")) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const error = trimmed.includes("-")
      ? validateRange(trimmed, locale)
      : validateToken(trimmed, locale);
    if (error !== null) return error;
  }
  return null;
}
