"use client";

import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import Image from "next/image";
import Link from "next/link";
import { ReviewDistributionPlanTableSubscriptionFooterModal } from "./ReviewDistributionPlanTableSubscriptionFooterModal";

const GITHUB_BASE =
  "https://github.com/6529-Collections/thememecards/tree/main";

export function getDistributionGithubUrl(folder: string) {
  return `${GITHUB_BASE}/${folder.split("/").map(encodeURIComponent).join("/")}`;
}

export type GithubUploadResult = {
  success: boolean;
  message?: string;
  error?: string;
  github_folder?: string;
  deleted_files?: string[];
  uploaded_files?: string[];
};

export function GithubUploadModal(
  props: Readonly<{
    show: boolean;
    onClose: () => void;
    onRetry?: () => void;
    isLoading: boolean;
    result: GithubUploadResult | null;
    apiError: string | null;
  }>
) {
  const locale = useBrowserLocale();
  const { show, onClose, onRetry, isLoading, result, apiError } = props;
  const isError = !!apiError || (!!result && !result.success);
  const errorMessage =
    apiError ?? result?.error ?? t(locale, "emma.review.githubPublishError");
  const canClose = !isLoading;

  let modalTitle: string;
  if (isLoading) {
    modalTitle = t(locale, "emma.review.publishToGithub");
  } else if (result?.success) {
    modalTitle = t(locale, "emma.review.githubPublishSuccess");
  } else {
    modalTitle = t(locale, "emma.review.githubPublishError");
  }

  return (
    <ReviewDistributionPlanTableSubscriptionFooterModal
      show={show}
      title={modalTitle}
      onClose={onClose}
      closeButton={canClose}
      isDismissable={canClose}
      footer={
        !isLoading && isError && onRetry ? (
          <Button size="sm" onClick={onRetry}>
            {t(locale, "emma.review.retryDialog")}
          </Button>
        ) : null
      }
    >
      <div aria-live="polite" aria-busy={isLoading}>
        {isLoading && (
          <div className="tw-flex tw-items-center tw-gap-3 tw-py-4">
            <CircleLoader />
            <span className="tw-text-sm tw-text-iron-300">
              {t(locale, "emma.review.githubUploading")}
            </span>
          </div>
        )}
        {!isLoading && isError && (
          <div
            role="alert"
            className="tw-mb-0 tw-break-words tw-rounded-lg tw-border tw-border-solid tw-border-error/30 tw-bg-error/10 tw-px-3 tw-py-2 tw-text-sm tw-text-error"
          >
            {errorMessage}
          </div>
        )}
        {!isLoading && result?.success && (
          <div className="tw-flex tw-flex-col tw-gap-4 tw-pb-2 tw-pt-2">
            {result.message && (
              <p className="tw-mb-0 tw-break-words tw-text-sm tw-text-iron-200">
                {result.message}
              </p>
            )}
            {result.github_folder && (
              <div className="tw-flex tw-items-center tw-gap-2">
                <Link
                  href={getDistributionGithubUrl(result.github_folder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tw-inline-flex tw-items-center tw-gap-2 tw-rounded-lg tw-bg-iron-800 tw-px-3 tw-py-2 tw-text-sm tw-font-medium tw-text-iron-100 tw-no-underline tw-ring-1 tw-ring-iron-600 tw-transition hover:tw-bg-iron-700 hover:tw-text-white hover:tw-no-underline"
                >
                  <Image
                    src="/github_w.png"
                    alt=""
                    width={18}
                    height={18}
                    unoptimized
                    className="tw-shrink-0"
                  />
                  {t(locale, "emma.review.githubViewFolder", {
                    folder: result.github_folder,
                  })}
                </Link>
              </div>
            )}
            {result.deleted_files && result.deleted_files.length > 0 && (
              <div>
                <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-200">
                  {t(locale, "emma.review.githubDeletedFiles", {
                    count: formatInteger(locale, result.deleted_files.length),
                  })}
                </p>
                <ul className="tw-mb-0 tw-list-disc tw-space-y-0.5 tw-break-words tw-pl-4 tw-text-sm tw-text-iron-400">
                  {result.deleted_files.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
            {result.uploaded_files && result.uploaded_files.length > 0 && (
              <div>
                <p className="tw-mb-1 tw-text-sm tw-font-medium tw-text-iron-200">
                  {t(locale, "emma.review.githubUploadedFiles", {
                    count: formatInteger(locale, result.uploaded_files.length),
                  })}
                </p>
                <ul className="tw-mb-0 tw-list-disc tw-space-y-0.5 tw-break-words tw-pl-4 tw-text-sm tw-text-iron-400">
                  {result.uploaded_files.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </ReviewDistributionPlanTableSubscriptionFooterModal>
  );
}
