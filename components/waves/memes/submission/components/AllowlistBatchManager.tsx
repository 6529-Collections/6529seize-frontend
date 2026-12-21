"use client";

import { formatInteger } from "@/i18n/format";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import React, { useCallback, useLayoutEffect, useRef } from "react";
import FormSection from "../ui/FormSection";
import MetadataLengthHint from "../ui/MetadataLengthHint";
import { TraitWrapper } from "../../traits/TraitWrapper";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import type { AllowlistBatchRaw } from "../types/OperationalData";
import type { MetadataValueLengthStatus } from "../utils/submissionMetadata";

export type { AllowlistBatchRaw } from "../types/OperationalData";

interface AllowlistBatchManagerProps {
  readonly batches: AllowlistBatchRaw[];
  readonly onBatchesChange: (batches: AllowlistBatchRaw[]) => void;
  readonly errors?: { contract?: string; token_ids?: string }[];
  readonly allowlistLengthStatus?: MetadataValueLengthStatus | undefined;
}

const AllowlistBatchManager: React.FC<AllowlistBatchManagerProps> = ({
  batches,
  onBatchesChange,
  errors,
  allowlistLengthStatus,
}) => {
  const locale = useBrowserLocale();
  const batchList = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const pendingIndex = useRef<number | null>(null);

  useLayoutEffect(() => {
    const index = pendingIndex.current;
    if (index === null) {
      return;
    }
    pendingIndex.current = null;
    if (index < 0) {
      addButton.current?.focus();
      return;
    }
    const input = batchList.current?.querySelector<HTMLInputElement>(
      `#batch-${index}-contract`
    );
    input?.focus();
  }, [batches]);

  const handleAddBatch = useCallback(() => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    pendingIndex.current = batches.length;
    onBatchesChange([...batches, { id, contract: "", token_ids_raw: "" }]);
  }, [batches, onBatchesChange]);

  const handleRemoveBatch = useCallback(
    (index: number) => {
      const newBatches = [...batches];
      newBatches.splice(index, 1);
      pendingIndex.current = Math.min(index, newBatches.length - 1);
      onBatchesChange(newBatches);
    },
    [batches, onBatchesChange]
  );

  const handleBatchChange = useCallback(
    (index: number, field: keyof AllowlistBatchRaw, value: string) => {
      const newBatches = [...batches];
      const currentBatch = newBatches[index];
      if (!currentBatch) {
        return;
      }
      newBatches[index] = { ...currentBatch, [field]: value };
      onBatchesChange(newBatches);
    },
    [batches, onBatchesChange]
  );

  return (
    <FormSection
      title={t(locale, "waves.artSubmission.allowlist.configurationTitle")}
    >
      <MetadataLengthHint status={allowlistLengthStatus} className="tw-mb-4" />
      <div ref={batchList} className="tw-flex tw-flex-col tw-gap-y-6">
        {batches.length === 0 ? (
          <div className="-tw-mt-1 tw-mb-1 tw-text-[13px] tw-italic tw-text-iron-500">
            {t(locale, "waves.artSubmission.allowlist.noBatchesAdded")}
          </div>
        ) : (
          batches.map((batch, index) => (
            <div key={batch.id} className="tw-flex tw-items-start tw-gap-x-4">
              {/* Contract Address */}
              <TraitWrapper
                label={t(
                  locale,
                  "waves.artSubmission.allowlist.contractAddress"
                )}
                id={`batch-${index}-contract`}
                error={errors?.[index]?.contract}
                isFieldFilled={!!batch.contract && !errors?.[index]?.contract}
                showRequiredMarker={true}
                labelTone="muted"
                className="tw-flex-1 tw-pb-0"
              >
                <input
                  type="text"
                  placeholder="0x..."
                  value={batch.contract}
                  onChange={(e) =>
                    handleBatchChange(index, "contract", e.target.value)
                  }
                  className={`tw-form-input tw-w-full tw-truncate tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pl-4 tw-pr-11 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 sm:tw-text-sm ${
                    errors?.[index]?.contract
                      ? "tw-ring-red"
                      : "tw-ring-iron-700"
                  } focus:tw-ring-primary-400`}
                />
              </TraitWrapper>

              {/* Token IDs */}
              <TraitWrapper
                label={t(
                  locale,
                  "waves.artSubmission.allowlist.tokenIdsInputLabel"
                )}
                id={`batch-${index}-token-ids`}
                error={errors?.[index]?.token_ids}
                isFieldFilled={
                  !!batch.token_ids_raw && !errors?.[index]?.token_ids
                }
                labelTone="muted"
                className="tw-flex-1 tw-pb-0"
              >
                <input
                  type="text"
                  placeholder={t(
                    locale,
                    "waves.artSubmission.allowlist.optionalInputHint"
                  )}
                  value={batch.token_ids_raw}
                  onChange={(e) =>
                    handleBatchChange(index, "token_ids_raw", e.target.value)
                  }
                  className={`tw-form-input tw-w-full tw-truncate tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pl-4 tw-pr-11 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 sm:tw-text-sm ${
                    errors?.[index]?.token_ids
                      ? "tw-ring-red"
                      : "tw-ring-iron-700"
                  } focus:tw-ring-primary-400`}
                />
              </TraitWrapper>

              {/* Remove button */}
              <button
                type="button"
                onClick={() => handleRemoveBatch(index)}
                className="-tw-ml-2 tw-flex tw-cursor-pointer tw-items-center tw-self-center tw-border-0 tw-bg-transparent tw-p-2 tw-text-iron-400 tw-transition-colors tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-rose-400"
                aria-label={t(
                  locale,
                  "waves.artSubmission.allowlist.removeBatch",
                  { number: formatInteger(locale, index + 1) }
                )}
              >
                <TrashIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0" />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Add Batch button */}
      <button
        type="button"
        ref={addButton}
        onClick={handleAddBatch}
        className="-tw-ml-2 tw-mt-3 tw-flex tw-w-max tw-cursor-pointer tw-items-center tw-gap-x-1 tw-border-0 tw-bg-transparent tw-text-[13px] tw-font-semibold tw-text-primary-400 tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-primary-400"
      >
        <PlusIcon className="tw-size-4 tw-flex-shrink-0" />
        {t(locale, "waves.artSubmission.allowlist.actionAddBatch")}
      </button>
    </FormSection>
  );
};

export default React.memo(AllowlistBatchManager);
