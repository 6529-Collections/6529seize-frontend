"use client";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/legal-submission";

import type { FC } from "react";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { FocusTrap } from "focus-trap-react";
import ModalLayout from "../waves/memes/submission/layout/ModalLayout";

import PrimaryButton from "../utils/button/PrimaryButton";

interface TermsOfServiceModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onAccept: () => void;
  readonly termsContent: string | null;
  readonly isLoading?: boolean | undefined;
}

type OpenTermsOfServiceModalProps = Omit<TermsOfServiceModalProps, "isOpen">;

const OpenTermsOfServiceModal: FC<OpenTermsOfServiceModalProps> = ({
  onClose,
  onAccept,
  termsContent,
  isLoading = false,
}) => {
  const locale = useBrowserLocale();
  const titleId = useId();
  const [hasAcknowledged, setHasAcknowledged] = useState(false);
  const toggleAcknowledgement = () => {
    setHasAcknowledged((current) => !current);
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <FocusTrap active>
      <div
        className="tailwind-scope tw-fixed tw-inset-0 tw-z-[1100] tw-flex tw-items-center tw-justify-center tw-overflow-y-auto tw-bg-black/60 tw-px-2 tw-py-4 tw-backdrop-blur sm:tw-px-4"
        lang={locale}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="tw-max-h-[calc(100dvh-2rem)] tw-w-full tw-max-w-4xl tw-overflow-y-auto tw-px-0 sm:tw-px-2">
          <ModalLayout
            title={t(locale, "about.contents.pages.termsOfService")}
            onCancel={onClose}
            titleId={titleId}
          >
            <div className="tw-p-4">
              <div
                role="region"
                aria-labelledby={titleId}
                tabIndex={0}
                className="tw-mb-4 tw-max-h-[45dvh] tw-overflow-y-auto tw-overflow-x-hidden tw-break-words tw-rounded-lg tw-border tw-border-iron-800/50 tw-bg-iron-900 tw-p-3 focus:tw-outline-none focus:tw-ring-2 focus:tw-ring-blue-500 lg:tw-p-5"
              >
                {termsContent ? (
                  <div
                    lang=""
                    dir="auto"
                    className="tw-whitespace-pre-wrap"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {termsContent}
                  </div>
                ) : (
                  <div className="tw-py-8 tw-text-center tw-text-iron-300">
                    {t(locale, "legal.submission.missing")}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleAcknowledgement}
                className="tw-mb-4 tw-flex tw-items-start tw-gap-3 tw-border-0 tw-bg-transparent tw-p-0 tw-pt-4 tw-text-left tw-transition-opacity hover:tw-opacity-80 focus-visible:tw-rounded-sm focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
                aria-checked={hasAcknowledged}
                role="checkbox"
                disabled={isLoading}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleAcknowledgement();
                  }
                }}
              >
                <div
                  className={`tw-h-5 tw-w-5 tw-flex-shrink-0 tw-rounded tw-border tw-border-solid ${
                    hasAcknowledged
                      ? "tw-border-primary-600 tw-bg-primary-500"
                      : "tw-border-iron-400 tw-bg-iron-700"
                  } tw-flex tw-items-center tw-justify-center tw-transition-colors`}
                >
                  {hasAcknowledged && (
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
                <span className="tw-text-sm tw-font-bold tw-text-iron-300">
                  {t(locale, "legal.submission.acknowledge")}
                </span>
              </button>
            </div>

            <div className="tw-flex tw-justify-end tw-gap-3 tw-border-t tw-border-iron-700 tw-p-4">
              <PrimaryButton
                onClicked={onAccept}
                disabled={!hasAcknowledged}
                loading={isLoading}
              >
                {t(locale, "legal.submission.continue")}
              </PrimaryButton>
            </div>
          </ModalLayout>
        </div>
      </div>
    </FocusTrap>
  );
};

const TermsOfServiceModal: FC<TermsOfServiceModalProps> = ({
  isOpen,
  onClose,
  onAccept,
  termsContent,
  isLoading = false,
}) => {
  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <OpenTermsOfServiceModal
      onClose={onClose}
      onAccept={onAccept}
      termsContent={termsContent}
      isLoading={isLoading}
    />,
    document.body
  );
};

export default TermsOfServiceModal;
