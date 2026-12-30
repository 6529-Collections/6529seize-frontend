import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-results-panel";
import React from "react";
import Button from "@/components/utils/button/Button";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";

interface WaveLeaderboardCurationEmptyStateProps {
  readonly onCreateDrop?: (() => void) | undefined;
  readonly canCreateDrop: boolean;
  readonly dropRestrictionMessage: string | null;
  readonly createDropLabel?: string | undefined;
  readonly dropRestrictionLink: {
    readonly href: string;
    readonly label: string;
  } | null;
}

export const WaveLeaderboardCurationEmptyState: React.FC<
  WaveLeaderboardCurationEmptyStateProps
> = ({
  onCreateDrop,
  canCreateDrop,
  dropRestrictionMessage,
  createDropLabel,
  dropRestrictionLink,
}) => {
  const locale = useBrowserLocale();
  const showEligibilityHelper =
    !canCreateDrop && Boolean(dropRestrictionMessage);
  return (
    <div
      lang={locale}
      className="tw-[overflow-wrap:anywhere] tw-flex tw-min-h-full tw-min-w-0 tw-flex-col tw-items-center tw-justify-center tw-rounded-xl tw-bg-iron-950 tw-p-5 tw-text-center sm:tw-p-8"
    >
      <h3 className="tw-mb-2 tw-text-xl tw-font-medium tw-text-iron-400">
        {t(locale, "waves.resultsPanel.empty.dropsHeading")}
      </h3>
      {showEligibilityHelper ? (
        <div className="tw-mt-4 tw-max-w-xl tw-rounded-lg tw-border tw-border-iron-700/70 tw-bg-iron-900/50 tw-p-4">
          <p
            className={
              dropRestrictionLink
                ? "tw-text-sm tw-font-semibold tw-leading-relaxed tw-text-white"
                : "tw-text-sm tw-leading-relaxed tw-text-iron-300"
            }
          >
            {dropRestrictionMessage}
          </p>
          {dropRestrictionLink && (
            <a
              href={dropRestrictionLink.href}
              target="_blank"
              rel="noreferrer"
              className="tw-mt-2 tw-inline-block tw-min-h-6 tw-rounded tw-text-sm tw-font-semibold tw-text-white tw-underline tw-decoration-white/60 tw-underline-offset-2 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-decoration-white"
            >
              {dropRestrictionLink.label}
            </a>
          )}
        </div>
      ) : (
        <>
          <p className="tw-mb-4 tw-text-iron-400">
            {t(locale, "waves.resultsPanel.empty.dropsPrompt")}
          </p>
          {onCreateDrop && (
            <Button
              onClick={onCreateDrop}
              disabled={!canCreateDrop}
              variant="primary"
              size="sm"
              className="tw-max-w-full !tw-whitespace-normal tw-px-4"
            >
              <svg
                className="tw-h-4 tw-w-4 tw-flex-shrink-0"
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path
                  fillRule="evenodd"
                  d="M12 3.75a.75.75 0 01.75.75v6.75h6.75a.75.75 0 010 1.5h-6.75v6.75a.75.75 0 01-1.5 0v-6.75H4.5a.75.75 0 010-1.5h6.75V4.5a.75.75 0 01.75-.75z"
                  clipRule="evenodd"
                />
              </svg>
              <span className="tw-min-w-0">
                {createDropLabel ??
                  t(locale, "waves.submissionButtonLabel.defaultDrop")}
              </span>
            </Button>
          )}
        </>
      )}
    </div>
  );
};
