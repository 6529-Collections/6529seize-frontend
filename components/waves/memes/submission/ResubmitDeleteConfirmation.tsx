"use client";

import "@/i18n/namespaces/wave-art-submission";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import SecondaryButton from "@/components/utils/button/SecondaryButton";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { ChainStageDetail } from "@/components/chain-waves/ChainStageDetail";
import { t, type MessageKey } from "@/i18n/messages";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import "@/i18n/namespaces/chain-identity";

/**
 * What happens to the original: 6529.io deletes it ("delete"); on the 6529
 * Network its author withdraws it ("withdraw"), or, while the new version
 * isn't final yet, nothing is offered: it is in a block, its block not
 * final yet ("in_block"), or no block took it yet ("pending"); nor once a
 * final block refused it ("failed").
 */
export type ResubmitOriginalAction =
  | "delete"
  | "withdraw"
  | "in_block"
  | "pending"
  | "failed";

interface ResubmitDeleteConfirmationProps {
  readonly originalDrop: ApiDrop;
  readonly replacementDrop: Pick<ApiDrop, "title" | "metadata">;
  readonly action?: ResubmitOriginalAction | undefined;
  readonly isDeleting: boolean;
  readonly error: string | null;
  readonly onDeleteOriginal: () => void;
  readonly onKeepBoth: () => void;
}

const COPY: Record<
  ResubmitOriginalAction,
  {
    readonly eyebrow: MessageKey;
    readonly heading: MessageKey;
    readonly description: MessageKey;
    readonly confirm: MessageKey | null;
    readonly keep: MessageKey;
  }
> = {
  delete: {
    eyebrow: "waves.artSubmission.resubmission.submitted",
    heading: "waves.artSubmission.resubmission.deleteHeading",
    description: "waves.artSubmission.resubmission.deleteText",
    confirm: "waves.artSubmission.resubmission.deleteOriginal",
    keep: "waves.artSubmission.resubmission.keepBoth",
  },
  withdraw: {
    eyebrow: "waves.artSubmission.resubmission.sent",
    heading: "waves.artSubmission.resubmission.withdrawHeading",
    description: "waves.artSubmission.resubmission.withdrawText",
    confirm: "waves.artSubmission.resubmission.withdrawOriginal",
    keep: "waves.artSubmission.resubmission.keepBoth",
  },
  in_block: {
    eyebrow: "waves.artSubmission.resubmission.sent",
    heading: "chainIdentity.waves.inBlock.resubmit.inBlockHeading",
    description: "chainIdentity.waves.inBlock.resubmit.inBlockText",
    confirm: null,
    keep: "common.close",
  },
  failed: {
    eyebrow: "waves.artSubmission.resubmission.sent",
    heading: "chainIdentity.waves.inBlock.resubmit.failedHeading",
    description: "chainIdentity.waves.inBlock.resubmit.failedText",
    confirm: null,
    keep: "common.close",
  },
  pending: {
    eyebrow: "waves.artSubmission.resubmission.sent",
    heading: "waves.artSubmission.resubmission.pendingHeading",
    description: "waves.artSubmission.resubmission.pendingText",
    confirm: null,
    keep: "common.close",
  },
};

const getDropTitle = (
  drop: Pick<ApiDrop, "title" | "metadata">,
  fallback: string
): string => {
  const metadataTitle = drop.metadata.find(
    (metadata) => metadata.data_key === "title"
  )?.data_value;

  return metadataTitle ?? drop.title ?? fallback;
};

export function ResubmitDeleteConfirmation({
  originalDrop,
  replacementDrop,
  action = "delete",
  isDeleting,
  error,
  onDeleteOriginal,
  onKeepBoth,
}: ResubmitDeleteConfirmationProps) {
  const locale = useBrowserLocale();
  const originalTitle = getDropTitle(
    originalDrop,
    t(locale, "waves.artSubmission.resubmission.originalFallback")
  );
  const replacementTitle = getDropTitle(
    replacementDrop,
    t(locale, "waves.artSubmission.resubmission.newFallback")
  );
  const copy = COPY[action];

  return (
    <div className="tw-flex tw-h-full tw-items-center tw-justify-center tw-px-4 tw-py-8 md:tw-px-8">
      <div className="tw-w-full tw-max-w-xl">
        <div className="tw-mb-6 tw-flex tw-flex-col tw-gap-y-2">
          <span className="tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-wide tw-text-primary-300">
            {t(locale, copy.eyebrow)}
          </span>
          <h4 className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-2xl tw-font-semibold tw-leading-8 tw-text-iron-100">
            <ChainStageDetail
              detail={
                action === "in_block"
                  ? inBlockWords(locale).detailInBlock
                  : null
              }
            >
              {t(locale, copy.heading)}
            </ChainStageDetail>
          </h4>
          <p className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-400">
            {t(locale, copy.description)}
          </p>
        </div>

        <div className="tw-mb-6 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900/60 tw-p-4">
          <div className="tw-grid tw-gap-4 sm:tw-grid-cols-2">
            <div>
              <span className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
                {t(locale, "waves.artSubmission.resubmission.original")}
              </span>
              <p
                dir="auto"
                className="tw-[overflow-wrap:anywhere] tw-mb-0 tw-mt-1 tw-text-sm tw-font-medium tw-text-iron-200"
              >
                {originalTitle}
              </p>
            </div>
            <div>
              <span className="tw-text-xs tw-font-semibold tw-uppercase tw-tracking-wide tw-text-iron-500">
                {t(locale, "waves.artSubmission.resubmission.new")}
              </span>
              <p
                dir="auto"
                className="tw-[overflow-wrap:anywhere] tw-mb-0 tw-mt-1 tw-text-sm tw-font-medium tw-text-iron-200"
              >
                {replacementTitle}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="tw-[overflow-wrap:anywhere] tw-mb-6 tw-rounded-lg tw-bg-red/10 tw-p-3 tw-text-sm tw-font-medium tw-text-error"
          >
            {error}
          </p>
        )}

        <div className="tw-flex tw-flex-col-reverse tw-gap-3 sm:tw-flex-row sm:tw-flex-wrap sm:tw-justify-end">
          <SecondaryButton
            className="tw-[overflow-wrap:anywhere] !tw-h-auto tw-min-h-10 tw-max-w-full !tw-whitespace-normal tw-py-2"
            onClicked={onKeepBoth}
            disabled={isDeleting}
          >
            {t(locale, copy.keep)}
          </SecondaryButton>
          {copy.confirm !== null && (
            <PrimaryButton
              className="tw-[overflow-wrap:anywhere] !tw-h-auto tw-min-h-10 tw-max-w-full !tw-whitespace-normal tw-py-2"
              onClicked={onDeleteOriginal}
              disabled={false}
              loading={isDeleting}
            >
              {t(locale, copy.confirm)}
            </PrimaryButton>
          )}
        </div>
      </div>
    </div>
  );
}
