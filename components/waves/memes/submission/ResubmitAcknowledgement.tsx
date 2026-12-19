"use client";

import "@/i18n/namespaces/wave-art-submission";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import SecondaryButton from "@/components/utils/button/SecondaryButton";

interface ResubmitAcknowledgementProps {
  readonly onAccept: () => void;
  readonly onCancel: () => void;
}

export function ResubmitAcknowledgement({
  onAccept,
  onCancel,
}: ResubmitAcknowledgementProps) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-h-full tw-overflow-y-auto tw-px-4 tw-pb-8 tw-pt-6 md:tw-px-8 md:tw-pt-8">
      <div className="tw-mx-auto tw-w-full tw-max-w-2xl">
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <span className="tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-wide tw-text-primary-300">
            {t(locale, "waves.artSubmission.resubmission.resubmission")}
          </span>
          <h4 className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-2xl tw-font-semibold tw-leading-8 tw-text-iron-100">
            {t(locale, "waves.artSubmission.resubmission.createsNewSubmission")}
          </h4>
          <p className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-400">
            {t(locale, "waves.artSubmission.resubmission.notEditingCurrent")}
          </p>
        </div>

        <div className="tw-mt-6 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900/60 tw-p-4">
          <ul className="tw-mb-0 tw-mt-0 tw-flex tw-list-disc tw-flex-col tw-gap-y-3 tw-pl-5 tw-text-sm tw-leading-6 tw-text-iron-300">
            <li>{t(locale, "waves.artSubmission.resubmission.zeroVotes")}</li>
            <li>
              {t(locale, "waves.artSubmission.resubmission.previousStaysLive")}
            </li>
            <li>
              {t(
                locale,
                "waves.artSubmission.resubmission.deleteOriginalPrompt"
              )}
            </li>
          </ul>
        </div>

        <div className="tw-mt-6 tw-flex tw-flex-col-reverse tw-gap-3 sm:tw-flex-row sm:tw-justify-end">
          <SecondaryButton onClicked={onCancel}>
            {t(locale, "common.cancel")}
          </SecondaryButton>
          <PrimaryButton onClicked={onAccept} disabled={false} loading={false}>
            {t(locale, "waves.artSubmission.resubmission.confirmStart")}
          </PrimaryButton>
        </div>
      </div>
    </div>
  );
}
