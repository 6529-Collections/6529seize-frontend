"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import {
  SIGNING_OUTCOME_ERROR_KEYS,
  type SubmissionSigningOutcome as Outcome,
} from "../utils/submissionSigningOutcome";

/**
 * Says in the form, not in a toast, that a submission stopped at the wallet
 * signature and nothing was sent. A declined signature is a calm status; no
 * connected wallet or a wallet failure is an alert. The wallet's own error
 * text is never shown.
 */
export function SubmissionSigningOutcome({
  outcome,
}: {
  readonly outcome: Outcome;
}) {
  const locale = useBrowserLocale();

  return (
    <>
      <output className="tw-block tw-text-sm tw-text-iron-300">
        {outcome === "cancelled" && (
          <span className="tw-block tw-pb-2">
            {t(locale, "memes.submission.signing.cancelled")}
          </span>
        )}
      </output>
      {(outcome === "failed" || outcome === "walletRequired") && (
        <p role="alert" className="tw-m-0 tw-pb-2 tw-text-sm tw-text-red">
          {t(locale, SIGNING_OUTCOME_ERROR_KEYS[outcome])}
        </p>
      )}
    </>
  );
}
