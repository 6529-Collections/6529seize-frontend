"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { useEffect, useState } from "react";

export default function ComponentConfigNextBtn({
  showSkipBtn,
  showNextBtn,
  onNext,
  onSkip,
  isDisabled,
  isLoading = false,
  children,
}: {
  showSkipBtn: boolean;
  showNextBtn: boolean;
  onNext: () => void;
  onSkip: () => void;
  isDisabled: boolean;
  isLoading?: boolean | undefined;
  children: React.ReactNode;
}) {
  const locale = useBrowserLocale();
  const [disabled, setDisabled] = useState<boolean>(false);

  useEffect(() => {
    setDisabled(isDisabled || isLoading);
  }, [isDisabled, isLoading]);

  const [buttonClasses, setButtonClasses] = useState(
    "tw-relative tw-bg-primary-500 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-border tw-border-solid tw-border-primary-500 tw-rounded-lg hover:tw-bg-primary-600 hover:tw-border-primary-600 tw-transition tw-duration-300 tw-ease-out"
  );

  useEffect(() => {
    if (disabled) {
      setButtonClasses(
        "tw-flex tw-items-center tw-justify-center tw-relative tw-bg-iron-500 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-border tw-border-solid tw-border-iron-500 tw-rounded-lg tw-transition tw-duration-300 tw-ease-out"
      );
    } else {
      setButtonClasses(
        " tw-relative tw-bg-primary-500 tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-border tw-border-solid tw-border-primary-500 tw-rounded-lg hover:tw-bg-primary-600 hover:tw-border-primary-600 tw-transition tw-duration-300 tw-ease-out"
      );
    }
  }, [disabled]);

  return (
    <div className="tw-mt-8 tw-flex tw-items-center tw-justify-between">
      {children}
      <div className="tw-ml-auto tw-flex tw-space-x-4">
        {showSkipBtn && (
          <button
            onClick={onSkip}
            type="button"
            className="tw-cursor-pointer tw-rounded-lg tw-border-2 tw-border-solid tw-border-iron-700 tw-bg-transparent tw-px-4 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-transition tw-duration-300 tw-ease-out hover:tw-bg-iron-800/80"
          >
            {t(locale, "emma.plan.skip")}
          </button>
        )}
        {showNextBtn && (
          <button
            aria-busy={isLoading}
            aria-label={isLoading ? t(locale, "common.nextStep") : undefined}
            disabled={disabled}
            onClick={onNext}
            type="button"
            className={buttonClasses}
          >
            <div style={{ visibility: isLoading ? "hidden" : "visible" }}>
              {t(locale, "common.nextStep")}
            </div>
            {isLoading && (
              <svg
                aria-hidden="true"
                role="status"
                className="tw-absolute tw-inline tw-h-5 tw-w-5 tw-animate-spin tw-text-primary-400"
                viewBox="0 0 100 101"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  className="tw-text-iron-600"
                  d="M100 50.5908C100 78.2051 77.6142 100.591 50 100.591C22.3858 100.591 0 78.2051 0 50.5908C0 22.9766 22.3858 0.59082 50 0.59082C77.6142 0.59082 100 22.9766 100 50.5908ZM9.08144 50.5908C9.08144 73.1895 27.4013 91.5094 50 91.5094C72.5987 91.5094 90.9186 73.1895 90.9186 50.5908C90.9186 27.9921 72.5987 9.67226 50 9.67226C27.4013 9.67226 9.08144 27.9921 9.08144 50.5908Z"
                  fill="currentColor"
                ></path>
                <path
                  d="M93.9676 39.0409C96.393 38.4038 97.8624 35.9116 97.0079 33.5539C95.2932 28.8227 92.871 24.3692 89.8167 20.348C85.8452 15.1192 80.8826 10.7238 75.2124 7.41289C69.5422 4.10194 63.2754 1.94025 56.7698 1.05124C51.7666 0.367541 46.6976 0.446843 41.7345 1.27873C39.2613 1.69328 37.813 4.19778 38.4501 6.62326C39.0873 9.04874 41.5694 10.4717 44.0505 10.1071C47.8511 9.54855 51.7191 9.52689 55.5402 10.0491C60.8642 10.7766 65.9928 12.5457 70.6331 15.2552C75.2735 17.9648 79.3347 21.5619 82.5849 25.841C84.9175 28.9121 86.7997 32.2913 88.1811 35.8758C89.083 38.2158 91.5421 39.6781 93.9676 39.0409Z"
                  fill="currentColor"
                ></path>
              </svg>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
