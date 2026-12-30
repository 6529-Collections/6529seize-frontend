import "@/i18n/namespaces/wave-feedback";
import { DEFAULT_LOCALE, type SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export const IDENTITY_SUBMISSION_METADATA_KEY = "identity";

export const getReservedIdentityMetadataError = (
  locale: SupportedLocale
): string => t(locale, "waveFeedback.validation.reservedIdentityName");

export const IDENTITY_SUBMISSION_RESERVED_METADATA_ERROR =
  getReservedIdentityMetadataError(DEFAULT_LOCALE);

export const normalizeMetadataKey = (key: string) => key.trim().toLowerCase();

export const isReservedIdentitySubmissionMetadataKey = (key: string) =>
  normalizeMetadataKey(key) === IDENTITY_SUBMISSION_METADATA_KEY;
