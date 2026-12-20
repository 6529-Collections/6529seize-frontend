"use client";

import "@/i18n/namespaces/wave-stream-controls";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { AuthContext } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import Button from "@/components/utils/button/Button";
import UserRateAdjustmentHelper from "@/components/user/utils/rate/UserRateAdjustmentHelper";
import UserPageRateInput from "@/components/user/utils/rate/UserPageRateInput";
import useKeyboardFocusScroll from "@/components/waves/create-wave/hooks/useKeyboardFocusScroll";
import type { ApiChangeWaveRepRating } from "@/generated/models/ApiChangeWaveRepRating";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  formatNumberWithCommas,
  getStringAsNumberOrZero,
} from "@/helpers/Helpers";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { chainIdentityPointer } from "@/components/chain-waves/chainIdentityPointer";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useWaveRepAllocation } from "@/hooks/useWaveRepAllocation";
import {
  useChainWavesActive,
  useWavesWritesPaused,
} from "@/hooks/useWavesMovePhase";
import { useChainWavesWriters } from "@/components/chain-waves/useChainWavesWriters";
import { isRepCategoryName } from "@/lib/chain/codec/rules";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { scheduleIndexRefresh } from "@/lib/chain-waves/optimistic";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { commonApiPost } from "@/services/api/common-api";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useContext, useEffect, useId, useRef, useState } from "react";

const WAVE_REP_CATEGORY_PATTERN = /^[\p{L}\p{N}?!,.'() ]{1,100}$/u;
const CATEGORY_SETTLE_DELAY_MS = 350;

const categoryErrorFor = (category: string): string =>
  WAVE_REP_CATEGORY_PATTERN.test(category)
    ? "Use only letters A-Z, numbers, spaces and , . ? ! ' ( ), and start with a letter or number."
    : "Use 1-100 letters, numbers, spaces, apostrophes, or basic punctuation.";
const WAVE_REP_MODAL_LOCALE = DEFAULT_LOCALE;

function getInitialCategory(wave: ApiWave): string {
  return wave.wave_rep?.categories?.[0]?.category ?? "quality";
}

export default function WaveRepRatingModal({
  wave,
  onClose,
}: {
  readonly wave: ApiWave;
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const { activeProfileProxy, requestAuth, setToast } = useContext(AuthContext);
  const contentRef = useRef<HTMLDivElement>(null);
  const categoryInputId = useId();
  const categoryErrorId = useId();
  const amountInputId = useId();
  const [category, setCategory] = useState(() => getInitialCategory(wave));
  const trimmedCategory = category.trim();
  const debouncedCategory = useDebouncedValue(
    trimmedCategory,
    CATEGORY_SETTLE_DELAY_MS
  );
  const [settledCategory, setSettledCategory] = useState(trimmedCategory);
  const [amountStr, setAmountStr] = useState("0");
  const [amountDirty, setAmountDirty] = useState(false);
  const [mutating, setMutating] = useState(false);
  const lastSettledCategoryRef = useRef(settledCategory);
  const { currentRating, availableWaveRep, minMaxValues, isLoading } =
    useWaveRepAllocation({
      waveId: wave.id,
      category: settledCategory || null,
    });
  useKeyboardFocusScroll(contentRef);

  useEffect(() => {
    if (WAVE_REP_CATEGORY_PATTERN.test(debouncedCategory)) {
      setSettledCategory(debouncedCategory);
    }
  }, [debouncedCategory]);

  // On the 6529 Network a category name is ASCII letters, digits, spaces
  // and & ' . - _ , ! ? ( ), starting with a letter or digit.
  const chainActive = useChainWavesActive();
  const categoryValid =
    WAVE_REP_CATEGORY_PATTERN.test(trimmedCategory) &&
    (!chainActive || isRepCategoryName(trimmedCategory));
  const categorySettled = trimmedCategory === settledCategory;
  const allocationReady = categoryValid && categorySettled && !isLoading;

  useEffect(() => {
    if (!allocationReady) {
      return;
    }

    if (lastSettledCategoryRef.current !== settledCategory) {
      lastSettledCategoryRef.current = settledCategory;
      if (!amountDirty) {
        setAmountStr(`${currentRating}`);
      }
      return;
    }

    if (!amountDirty) {
      setAmountStr(`${currentRating}`);
    }
  }, [allocationReady, amountDirty, currentRating, settledCategory]);

  const amount = getStringAsNumberOrZero(amountStr);
  const amountValid = amount >= minMaxValues.min && amount <= minMaxValues.max;
  const haveChanged = amount !== currentRating;
  const isProxyMode = Boolean(activeProfileProxy);
  // Wave REP moves to the 6529 Network: the allocation stays readable.
  const wavesWritesPaused = useWavesWritesPaused("waveRep");
  const isSaveDisabled =
    wavesWritesPaused ||
    isProxyMode ||
    mutating ||
    !allocationReady ||
    !amountValid ||
    !haveChanged;
  const canRemoveRating =
    !wavesWritesPaused &&
    !isProxyMode &&
    !mutating &&
    allocationReady &&
    currentRating !== 0;
  const hasNoAvailableWaveRep =
    allocationReady && availableWaveRep <= 0 && currentRating === 0;

  const chainWriters = useChainWavesWriters();
  const mutation = useMutation({
    mutationFn: async ({
      amount,
      category,
    }: {
      readonly amount: number;
      readonly category: string;
    }) =>
      chainWriters
        ? await chainWriters.waveRating({ waveId: wave.id, category, amount })
        : await commonApiPost<ApiChangeWaveRepRating, void>({
            endpoint: `waves/${wave.id}/rep/rating`,
            body: {
              amount,
              category,
            },
          }),
    onSuccess: () => {
      // On the 6529 Network a block holds it; its block is final later.
      setToast(
        chainWriters
          ? {
              title: t(locale, "waves.streamControls.rep.updated"),
              description: inBlockWords(WAVE_REP_MODAL_LOCALE).note,
              type: "success",
            }
          : {
              title: t(locale, "waves.streamControls.rep.updated"),
              type: "success",
            }
      );
      const refresh = () =>
        Promise.all(
          [
            QueryKey.WAVE_REP_RATING,
            QueryKey.WAVE_REP_CREDIT,
            QueryKey.WAVE_REP_OVERVIEW,
            QueryKey.WAVE_REP_CATEGORIES,
            QueryKey.WAVE_REP_CATEGORY_CONTRIBUTORS,
            QueryKey.WAVE_REP_LOGS,
            QueryKey.WAVE,
            QueryKey.WAVES_V2,
            QueryKey.WAVE_SUBWAVES,
          ].map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
        );
      // On the 6529 Network, 6529.io's index shows the change once it has
      // read the block; a refetch now would show the old allocation.
      if (chainWriters) {
        scheduleIndexRefresh(refresh);
      } else {
        refresh().catch(() => undefined);
      }
    },
    onError: (error) => {
      // Cancelled at the wallet prompt: nothing was sent.
      if (isUserRejectedSigningError(error)) {
        return;
      }
      setToast({
        type: "error",
        title: t(locale, "waves.streamControls.rep.updateFailed"),
        description:
          chainIdentityPointer(DEFAULT_LOCALE, error) ??
          chainWriteFailure(
            DEFAULT_LOCALE,
            error,
            "Please try again.",
            "rating"
          ),
        details: chainWriteDetails(error),
      });
    },
  });

  const saveRating = async (nextAmount: number) => {
    if (wavesWritesPaused) {
      setToast({
        message: t(WAVE_REP_MODAL_LOCALE, "wavesMove.paused"),
        type: "error",
      });
      return;
    }
    if (isProxyMode) {
      setToast({
        message: "Wave REP can't be changed while acting as proxy.",
        type: "error",
      });
      return;
    }
    const nextAmountValid =
      nextAmount >= minMaxValues.min && nextAmount <= minMaxValues.max;
    if (
      mutating ||
      !allocationReady ||
      !nextAmountValid ||
      nextAmount === currentRating
    ) {
      return;
    }
    setMutating(true);
    let mutationStarted = false;
    let shouldClose = false;
    try {
      // On the 6529 Network the rating carries its own signature.
      const { success } = chainWriters
        ? { success: true }
        : await requestAuth();
      if (!success) {
        setToast({
          message: "Log in to continue.",
          type: "error",
        });
        return;
      }
      mutationStarted = true;
      await mutation.mutateAsync({
        amount: nextAmount,
        category: trimmedCategory,
      });
      shouldClose = true;
    } catch (error) {
      if (!mutationStarted) {
        setToast({
          type: "error",
          title: "Couldn't verify your session.",
          description: chainWriteFailure(
            DEFAULT_LOCALE,
            error,
            "Please try again.",
            "rating"
          ),
          details: chainWriteDetails(error),
        });
      }
    } finally {
      setMutating(false);
      if (shouldClose) onClose();
    }
  };

  const onSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await saveRating(getStringAsNumberOrZero(amountStr));
  };

  const onRemove = async () => {
    if (!canRemoveRating) {
      return;
    }
    setAmountDirty(true);
    setAmountStr("0");
    await saveRating(0);
  };

  return (
    <MobileWrapperDialog
      title={t(WAVE_REP_MODAL_LOCALE, "waves.rep.modal.title")}
      isOpen
      onClose={onClose}
      closeLabel={t(WAVE_REP_MODAL_LOCALE, "waves.rep.modal.closeAriaLabel")}
      tabletModal
      showScrollbar
      enableDragToClose
      focusTitleOnOpen
      maxWidthClass="md:tw-max-w-md"
      headerClassName="tw-mb-4 tw-pt-2 md:tw-pt-0"
    >
      <div ref={contentRef} className="tw-px-4 sm:tw-px-6">
        <p className="tw-mb-0 tw-break-words tw-text-sm tw-text-iron-500">
          {wave.name}
        </p>
        <form onSubmit={onSubmit} className="tw-mt-5">
          <div className="tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-1.5 tw-text-xs tw-font-medium tw-text-iron-500">
            <span>
              Available Wave REP:
              <span className="tw-ml-1 tw-font-semibold tw-text-iron-300">
                {formatNumberWithCommas(availableWaveRep)}
              </span>
            </span>
            <span className="tw-h-3 tw-w-px tw-bg-white/20" />
            <span>
              Current category REP:
              <span className="tw-ml-1 tw-font-semibold tw-text-iron-300">
                {formatNumberWithCommas(currentRating)}
              </span>
            </span>
          </div>

          <div className="tw-mt-5">
            <label
              htmlFor={categoryInputId}
              className="tw-block tw-text-sm tw-font-medium tw-text-iron-400"
            >
              {t(locale, "waves.streamControls.waveHeader.categoryLabel")}
            </label>
            <input
              id={categoryInputId}
              name="wave-rep-category"
              type="text"
              required
              autoComplete="off"
              aria-describedby={categoryErrorId}
              aria-invalid={!categoryValid}
              value={category}
              onChange={(event) => setCategory(event.currentTarget.value)}
              className="tw-mt-1.5 tw-block tw-w-full tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-3 tw-text-sm tw-font-medium tw-text-white tw-caret-primary-400 tw-transition focus:tw-border-primary-400 focus:tw-outline-none"
            />
            <p
              id={categoryErrorId}
              role="alert"
              className={`tw-mb-0 tw-mt-2 tw-text-xs tw-font-medium tw-text-red ${
                categoryValid ? "tw-sr-only" : ""
              }`}
            >
              {categoryValid ? "" : categoryErrorFor(trimmedCategory)}
            </p>
          </div>

          <div className="tw-mt-5">
            <label
              htmlFor={amountInputId}
              className="tw-block tw-text-sm tw-font-medium tw-text-iron-400"
            >
              {t(locale, "waves.streamControls.rep.totalForCategory")}
            </label>
            <div className="tw-relative tw-mt-1.5 tw-flex">
              <UserPageRateInput
                value={amountStr}
                onChange={(nextValue) => {
                  setAmountDirty(true);
                  setAmountStr(nextValue);
                }}
                minMax={minMaxValues}
                isProxy={false}
                inputId={amountInputId}
                required
              />
            </div>
            <UserRateAdjustmentHelper
              inLineValues={true}
              valueLayout="inline"
              originalValue={currentRating}
              adjustedValue={amount}
              adjustmentType="Wave REP"
            />
            {hasNoAvailableWaveRep && (
              <p
                role="status"
                className="tw-mb-0 tw-mt-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-500/30 tw-bg-amber-500/10 tw-px-3 tw-py-2 tw-text-sm tw-font-medium tw-text-amber-200"
              >
                {t(WAVE_REP_MODAL_LOCALE, "waves.rep.modal.noAvailableCredit")}
              </p>
            )}
            {wavesWritesPaused && (
              <p
                role="status"
                className="tw-mb-0 tw-mt-3 tw-text-sm tw-text-iron-400"
              >
                {t(WAVE_REP_MODAL_LOCALE, "wavesMove.paused")}
              </p>
            )}
          </div>

          <div className="tw-mt-8 tw-flex tw-flex-col tw-gap-3 sm:tw-flex-row-reverse">
            <Button
              type="submit"
              disabled={isSaveDisabled}
              loading={mutating}
              aria-label={
                mutating
                  ? t(locale, "waves.streamControls.rep.savingAccessibleLabel")
                  : t(locale, "waves.streamControls.rep.saveAccessibleLabel")
              }
              variant="action"
              size="lg"
              fullWidth
              className="sm:tw-w-auto"
            >
              {t(locale, "common.save")}
            </Button>
            {canRemoveRating && (
              <Button
                onClick={onRemove}
                aria-label={t(
                  WAVE_REP_MODAL_LOCALE,
                  "waves.rep.modal.removeAriaLabel"
                )}
                variant="destructive"
                size="lg"
                fullWidth
                className="sm:tw-w-auto"
              >
                {t(WAVE_REP_MODAL_LOCALE, "waves.rep.modal.remove")}
              </Button>
            )}
            <Button
              onClick={onClose}
              variant="ghost"
              size="lg"
              fullWidth
              className="tw-hidden md:tw-inline-flex md:tw-w-auto"
            >
              {t(locale, "common.cancel")}
            </Button>
          </div>
        </form>
      </div>
    </MobileWrapperDialog>
  );
}
