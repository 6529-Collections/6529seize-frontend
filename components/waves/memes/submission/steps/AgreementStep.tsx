import "@/i18n/namespaces/wave-art-submission";
import "@/i18n/namespaces/wave-feedback";
import React, { useEffect, useRef } from "react";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/memes-submission";
import { t } from "@/i18n/messages";
import AgreementStepAgreement from "./AgreementStepAgreement";

interface AgreementStepProps {
  readonly wave: ApiWave;
  readonly agreements: boolean;
  readonly reviewRequired?: boolean;
  readonly setAgreements: (agreed: boolean) => void;
  readonly onContinue: () => void;
}

const AgreementStep: React.FC<AgreementStepProps> = ({
  wave,
  agreements,
  reviewRequired = false,
  setAgreements,
  onContinue,
}) => {
  const locale = useBrowserLocale();
  const reviewNoticeRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (reviewRequired) {
      reviewNoticeRef.current?.focus();
    }
  }, [reviewRequired]);

  return (
    <div className="tw-relative tw-flex tw-h-full tw-flex-col">
      <section
        tabIndex={0}
        aria-label={t(locale, "waveFeedback.submission.terms")}
        className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-overflow-x-hidden tw-px-4 tw-pb-6 tw-pt-2 tw-scrollbar-thin tw-scrollbar-track-iron-800 tw-scrollbar-thumb-iron-500 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:-tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-scrollbar-thumb-iron-300 md:tw-px-8"
      >
        <div className="tw-mx-auto tw-max-w-5xl">
          {reviewRequired && (
            <p
              ref={reviewNoticeRef}
              role="status"
              tabIndex={-1}
              className="tw-mb-0 tw-mt-6 tw-rounded-xl tw-bg-iron-900 tw-p-4 tw-text-sm tw-leading-6 tw-text-iron-100 tw-ring-1 tw-ring-iron-700"
            >
              {t(locale, "memes.submission.agreement.changed")}
            </p>
          )}
          <div className="tw-mt-6 tw-max-w-4xl tw-space-y-2 tw-text-base tw-text-iron-300">
            <p className="tw-mb-0">
              {t(locale, "waveArtSubmission.theMemesSubmissionIntro")}
            </p>
            <p className="tw-mb-0">
              {t(
                locale,
                "waveArtSubmission.theMemesSubmissionConfirmInstructions"
              )}
            </p>
          </div>
          <div className="tw-mt-6 tw-flex tw-flex-col tw-rounded-xl tw-bg-iron-900 tw-p-4 tw-ring-1 tw-ring-iron-800 lg:tw-p-6">
            <AgreementStepAgreement
              scrollable={false}
              text={wave.participation.terms ?? ""}
            />
          </div>
        </div>
      </section>
      <div className="tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-bg-iron-950">
        <div className="tw-px-4 tw-py-4 md:tw-px-8">
          <div className="tw-mx-auto tw-flex tw-max-w-5xl tw-flex-col tw-items-center tw-justify-between tw-gap-4 md:tw-flex-row">
            <button
              type="button"
              onClick={() => setAgreements(!agreements)}
              aria-pressed={agreements}
              className="tw-flex tw-flex-1 tw-items-start tw-gap-3 tw-rounded-lg tw-border-none tw-bg-iron-900/50 tw-px-4 tw-py-3 tw-text-left tw-ring-1 tw-ring-iron-800 tw-transition-all focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-ring-iron-700"
            >
              <div
                className={`tw-h-5 tw-w-5 tw-flex-shrink-0 tw-rounded tw-border tw-border-solid tw-transition-all tw-duration-300 ${
                  agreements
                    ? "tw-border-primary-500 tw-bg-primary-500 tw-shadow-[0_0_0_4px_rgba(139,92,246,0.1)]"
                    : "tw-border-iron-700 tw-bg-iron-800"
                } tw-flex tw-items-center tw-justify-center`}
              >
                {agreements && (
                  <svg
                    aria-hidden="true"
                    xmlns="http://www.w3.org/2000/svg"
                    className="tw-h-3 tw-w-3 tw-flex-shrink-0 tw-text-white"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </div>
              <span
                className={`tw-text-sm tw-font-medium tw-transition-colors ${
                  agreements ? "tw-text-iron-100" : "tw-text-iron-300"
                }`}
              >
                {t(locale, "waves.artSubmission.agreement.confirmation")}
              </span>
            </button>
            <PrimaryButton
              onClicked={onContinue}
              loading={false}
              disabled={!agreements}
            >
              {t(locale, "waveArtSubmission.actionAgreeAndContinue")}
            </PrimaryButton>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AgreementStep;
