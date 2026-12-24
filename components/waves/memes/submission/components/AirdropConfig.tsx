"use client";
import { textDirection } from "@/i18n/direction";
import { formatInteger } from "@/i18n/format";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/wave-art-submission";
import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import FormSection from "../ui/FormSection";
import MetadataLengthHint from "../ui/MetadataLengthHint";
import { TraitWrapper } from "../../traits/TraitWrapper";
import { PlusIcon, TrashIcon } from "@heroicons/react/24/outline";
import { type AirdropEntry, AIRDROP_TOTAL } from "../types/OperationalData";
import { validateStrictAddress } from "../utils/addressValidation";
import type { MetadataValueLengthStatus } from "../utils/submissionMetadata";
import VerifiedEnsAddressInput from "@/components/utils/input/ens-address/VerifiedEnsAddressInput";

interface AirdropConfigProps {
  readonly entries: AirdropEntry[];
  readonly onEntriesChange: (entries: AirdropEntry[]) => void;
  readonly airdropLengthStatus?: MetadataValueLengthStatus | undefined;
}

const AirdropConfig: React.FC<AirdropConfigProps> = ({
  entries,
  onEntriesChange,
  airdropLengthStatus,
}) => {
  const locale = useBrowserLocale();
  const [loadingStates, setLoadingStates] = useState<Record<string, boolean>>(
    {}
  );
  const [ensErrorStates, setEnsErrorStates] = useState<Record<string, boolean>>(
    {}
  );

  const entryList = useRef<HTMLDivElement>(null);
  const pendingIndex = useRef<number | null>(null);

  useLayoutEffect(() => {
    const index = pendingIndex.current;
    if (index === null) return;
    pendingIndex.current = null;
    entryList.current
      ?.querySelector<HTMLInputElement>(`#airdrop-${index}-address`)
      ?.focus();
  }, [entries.length]);

  const totalAllocated = useMemo(
    () => entries.reduce((sum, e) => sum + (e.count || 0), 0),
    [entries]
  );

  const remaining = AIRDROP_TOTAL - totalAllocated;
  const firstEntry = entries[0];

  const getAddressError = useCallback(
    (entryId: string, address: string): string | null => {
      if (ensErrorStates[entryId])
        return t(locale, "waves.artSubmission.payment.ensError");
      if (!address) return null;
      return validateStrictAddress(address)
        ? null
        : t(locale, "waves.artSubmission.payment.invalidAddress");
    },
    [ensErrorStates, locale]
  );

  const handleAddEntry = useCallback(() => {
    const defaultCount = Math.max(0, remaining);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    pendingIndex.current = entries.length;
    onEntriesChange([...entries, { id, address: "", count: defaultCount }]);
  }, [entries, onEntriesChange, remaining]);

  const handleRemoveEntry = useCallback(
    (index: number) => {
      if (entries.length <= 1) return;
      const entryToRemove = entries[index];
      const newEntries = [...entries];
      newEntries.splice(index, 1);
      pendingIndex.current = Math.min(index, newEntries.length - 1);
      onEntriesChange(newEntries);

      if (entryToRemove) {
        setLoadingStates((prev) => {
          const next = { ...prev };
          delete next[entryToRemove.id];
          return next;
        });
        setEnsErrorStates((prev) => {
          const next = { ...prev };
          delete next[entryToRemove.id];
          return next;
        });
      }
    },
    [entries, onEntriesChange]
  );

  const handleAddressChange = useCallback(
    (index: number, resolvedAddress: string) => {
      const newEntries = [...entries];
      const currentEntry = newEntries[index];
      if (!currentEntry) {
        return;
      }
      newEntries[index] = { ...currentEntry, address: resolvedAddress };
      onEntriesChange(newEntries);
    },
    [entries, onEntriesChange]
  );

  const handleLoadingChange = useCallback(
    (entryId: string, isLoading: boolean) => {
      setLoadingStates((prev) => ({ ...prev, [entryId]: isLoading }));
    },
    []
  );

  const handleEnsError = useCallback((entryId: string, hasError: boolean) => {
    setEnsErrorStates((prev) => ({ ...prev, [entryId]: hasError }));
  }, []);

  const handleCountChange = useCallback(
    (index: number, value: string) => {
      const newEntries = [...entries];
      const currentEntry = newEntries[index];
      if (!currentEntry) {
        return;
      }
      const numVal = Number.parseInt(value, 10);
      newEntries[index] = {
        ...currentEntry,
        count: Number.isNaN(numVal) ? 0 : Math.max(0, numVal),
      };
      onEntriesChange(newEntries);
    },
    [entries, onEntriesChange]
  );

  const isOverAllocated = totalAllocated > AIRDROP_TOTAL;
  const isUnderAllocated = totalAllocated < AIRDROP_TOTAL;
  const isExactlyAllocated = totalAllocated === AIRDROP_TOTAL;

  const getSummaryBarClasses = () => {
    if (isExactlyAllocated)
      return "tw-border tw-border-[#0d402b] tw-bg-[#062417]";
    if (isOverAllocated) return "tw-bg-red/10 tw-border tw-border-red/30";
    return "tw-border tw-border-iron-800 tw-bg-iron-900/70";
  };

  const getTotalTextColorClass = () => {
    if (isOverAllocated) return "tw-text-red";
    if (isExactlyAllocated) return "tw-text-emerald-500";
    return "tw-text-iron-100";
  };

  return (
    <FormSection
      title={t(locale, "waves.artSubmission.airdrop.distributionTitle")}
    >
      <div
        className={`tw-mb-6 tw-flex tw-items-center tw-justify-between tw-gap-x-4 tw-rounded-lg tw-border-solid tw-px-4 tw-py-3 ${getSummaryBarClasses()}`}
      >
        <span className="tw-text-[13px] tw-font-medium tw-text-iron-400">
          {tRich<React.ReactNode>(
            locale,
            "waves.artSubmission.airdrop.totalAllocated",
            {
              allocated: (
                <span
                  key="allocated"
                  className={`tw-px-0.5 tw-font-bold ${getTotalTextColorClass()}`}
                >
                  {formatInteger(locale, totalAllocated)}
                </span>
              ),
              total: formatInteger(locale, AIRDROP_TOTAL),
            }
          )}
        </span>
        {isOverAllocated && (
          <span className="tw-text-[13px] tw-font-semibold tw-text-red">
            {t(locale, "waves.artSubmission.airdrop.overLimit", {
              count: formatInteger(locale, Math.abs(remaining)),
            })}
          </span>
        )}
        {isUnderAllocated && (
          <span className="tw-text-[13px] tw-font-medium tw-text-iron-400">
            {t(locale, "waves.artSubmission.airdrop.remaining", {
              count: formatInteger(locale, remaining),
            })}
          </span>
        )}
        {isExactlyAllocated && (
          <span className="tw-text-[13px] tw-font-semibold tw-text-emerald-500">
            {t(locale, "waves.artSubmission.airdrop.distributionComplete")}
          </span>
        )}
      </div>
      <MetadataLengthHint status={airdropLengthStatus} className="tw-mb-4" />

      <div ref={entryList} className="tw-flex tw-flex-col tw-gap-y-6">
        {entries.map((entry, index) => {
          const error = getAddressError(entry.id, entry.address);
          const isLoading = loadingStates[entry.id] ?? false;
          const isValid = !!entry.address && !error && !isLoading;

          return (
            <div key={entry.id} className="tw-flex tw-items-start tw-gap-x-4">
              <div className="tw-min-w-0 tw-flex-1">
                <VerifiedEnsAddressInput
                  renderField={(input) => (
                    <TraitWrapper
                      label={t(locale, "waveArtSubmission.labelWalletAddress")}
                      id={`airdrop-${index}-address`}
                      error={error}
                      isFieldFilled={isValid}
                      labelTone="muted"
                      fieldDirection="ltr"
                    >
                      {input}
                    </TraitWrapper>
                  )}
                  variant="dark"
                  value={entry.address}
                  placeholder={t(
                    locale,
                    "waves.artSubmission.payment.addressHint"
                  )}
                  onAddressChange={(addr) => handleAddressChange(index, addr)}
                  onLoadingChange={(loading) =>
                    handleLoadingChange(entry.id, loading)
                  }
                  onError={(hasError) => handleEnsError(entry.id, hasError)}
                  className={`tw-form-input tw-w-full tw-truncate tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pe-11 tw-ps-4 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 focus:tw-bg-iron-900 focus:tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 sm:tw-text-sm ${
                    error ? "tw-ring-red" : "tw-ring-iron-700"
                  } focus:tw-ring-primary-400`}
                />
              </div>

              <TraitWrapper
                fieldDirection={textDirection(locale)}
                label={t(locale, "waves.artSubmission.airdrop.countLabel")}
                id={`airdrop-${index}-count`}
                isFieldFilled={!!entry.count}
                labelTone="muted"
                className="tw-w-[120px] tw-pb-0"
              >
                <input
                  type="number"
                  min="0"
                  max={AIRDROP_TOTAL}
                  value={entry.count || ""}
                  onChange={(e) => handleCountChange(index, e.target.value)}
                  className="tw-form-input tw-w-full tw-truncate tw-rounded-lg tw-border-0 tw-bg-iron-900 tw-py-3 tw-pe-11 tw-ps-4 tw-text-base tw-text-iron-100 tw-outline-none tw-ring-1 tw-ring-iron-700 focus:tw-ring-primary-400 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 sm:tw-text-sm"
                />
              </TraitWrapper>

              {entries.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveEntry(index)}
                  className="-tw-ms-2 tw-flex tw-cursor-pointer tw-items-center tw-self-center tw-border-0 tw-bg-transparent tw-p-2 tw-text-iron-400 tw-transition-colors tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-rose-400"
                  aria-label={t(
                    locale,
                    "waveArtSubmission.actionRemoveAddressAtPosition",
                    { position: formatInteger(locale, index + 1) }
                  )}
                >
                  <TrashIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={handleAddEntry}
        className="-tw-ms-2 tw-mt-3 tw-flex tw-min-h-8 tw-cursor-pointer tw-items-center tw-gap-x-1 tw-border-0 tw-bg-transparent tw-text-[13px] tw-font-semibold tw-text-primary-400 tw-transition tw-duration-300 tw-ease-out focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 desktop-hover:hover:tw-text-primary-400"
      >
        <PlusIcon className="tw-size-4 tw-flex-shrink-0" />
        <span>{t(locale, "waveArtSubmission.actionAddAddress")}</span>
      </button>

      {entries.length === 1 && !firstEntry?.address && (
        <p className="tw-mt-3 tw-text-xs tw-text-iron-500">
          {t(locale, "waveArtSubmission.validationWalletAddressRequired")}
        </p>
      )}
    </FormSection>
  );
};

export default React.memo(AirdropConfig);
