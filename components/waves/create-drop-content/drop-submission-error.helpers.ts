import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { getCompetitionSignatureFailureKey } from "@/hooks/competitions/useCompetitionSignature";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { getStructuredApiErrorCode } from "@/services/api/common-api";

export function getDropSubmissionErrorContent({
  error,
  isContentModerationRejection,
  isProfileSuspendedRejection,
  locale,
}: {
  readonly error: unknown;
  readonly isContentModerationRejection: boolean;
  readonly isProfileSuspendedRejection: boolean;
  readonly locale: SupportedLocale;
}): { readonly description: string; readonly details?: string | undefined } {
  if (getStructuredApiErrorCode(error) === "MODERATION_PERMIT_CONSUMED") {
    return { description: t(locale, "contentModeration.approvalConsumed") };
  }
  if (isContentModerationRejection) {
    return { description: t(locale, "contentModeration.postRejected") };
  }
  if (isProfileSuspendedRejection) {
    return {
      description: t(locale, "contentModeration.posting.suspended"),
    };
  }
  // A failed decision signature has its own translated message; the error's
  // text is not for people, so no details line.
  const signatureKey = getCompetitionSignatureFailureKey(error);
  if (signatureKey !== null) {
    return { description: t(locale, signatureKey) };
  }
  return {
    description: t(locale, "contentModeration.error.retry"),
    details: getToastErrorDetails(error),
  };
}
