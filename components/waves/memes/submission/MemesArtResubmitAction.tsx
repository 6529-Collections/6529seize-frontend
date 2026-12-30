"use client";

import "@/i18n/namespaces/wave-art-submission";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import Button from "@/components/utils/button/Button";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { useWave } from "@/hooks/useWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useCallback, useId, useMemo, useState, type MouseEvent } from "react";
import { Tooltip } from "react-tooltip";

type ResubmitActionVariant = "icon" | "menu" | "button";

interface MemesArtResubmitActionProps {
  readonly drop: ExtendedDrop;
  readonly wave?: ApiWave | null | undefined;
  readonly variant?: ResubmitActionVariant | undefined;
  readonly onOpenModal?: (() => void) | undefined;
  readonly onModalClose?: (() => void) | undefined;
  readonly onSourceDropDeleted?: (() => void) | undefined;
  /** The button's weight; secondary while Edit is the main action. */
  readonly emphasis?: "primary" | "secondary" | undefined;
}

interface MemesArtResubmitActionWithWaveProps {
  readonly drop: ExtendedDrop;
  readonly wave: ApiWave;
  readonly variant: ResubmitActionVariant;
  readonly emphasis?: "primary" | "secondary" | undefined;
  readonly onOpenModal?: (() => void) | undefined;
  readonly onModalClose?: (() => void) | undefined;
  readonly onSourceDropDeleted?: (() => void) | undefined;
}

const getDisabledReason = ({
  locale,
  canSubmitNow,
  hasReachedLimit,
  isEligible,
  isWithinPeriod,
}: {
  readonly locale: SupportedLocale;
  readonly canSubmitNow: boolean;
  readonly hasReachedLimit: boolean;
  readonly isEligible: boolean;
  readonly isWithinPeriod: boolean;
}): string | null => {
  if (canSubmitNow) {
    return null;
  }

  if (hasReachedLimit) {
    return t(locale, "waves.dropEligibility.resubmitAtLimit");
  }

  if (!isWithinPeriod) {
    return t(locale, "waves.artSubmission.resubmission.outsidePeriod");
  }

  if (!isEligible) {
    return t(locale, "waves.artSubmission.resubmission.ineligible");
  }

  return t(locale, "waves.artSubmission.resubmission.unavailable");
};

export function MemesArtResubmitAction({
  drop,
  wave,
  variant = "icon",
  onOpenModal,
  onModalClose,
  onSourceDropDeleted,
  emphasis,
}: MemesArtResubmitActionProps) {
  if (!wave) {
    return null;
  }

  return (
    <MemesArtResubmitActionWithWave
      drop={drop}
      wave={
        drop.competition_context?.data.competition
          ? competitionPresentationWave(
              wave,
              drop.competition_context.data.competition
            )
          : wave
      }
      variant={variant}
      onOpenModal={onOpenModal}
      onModalClose={onModalClose}
      onSourceDropDeleted={onSourceDropDeleted}
      emphasis={emphasis}
    />
  );
}

function MemesArtResubmitActionWithWave({
  drop,
  wave,
  variant,
  onOpenModal,
  onModalClose,
  onSourceDropDeleted,
  emphasis,
}: MemesArtResubmitActionWithWaveProps) {
  const reasonId = useId();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { canDelete, isAuthor, isWinner } = useDropInteractionRules(drop);
  const { participation } = useWave(wave);
  const locale = useBrowserLocale();

  const isPotentialResubmission = isAuthor && canDelete && !isWinner;
  const disabledReason = useMemo(
    () =>
      getDisabledReason({
        locale,
        canSubmitNow: participation.canSubmitNow,
        hasReachedLimit: participation.hasReachedLimit,
        isEligible: participation.isEligible,
        isWithinPeriod: participation.isWithinPeriod,
      }),
    [
      locale,
      participation.canSubmitNow,
      participation.hasReachedLimit,
      participation.isEligible,
      participation.isWithinPeriod,
    ]
  );
  const disabled =
    drop.drop_type !== ApiDropType.Participatory || disabledReason !== null;

  const openModal = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (disabled) {
        return;
      }
      if (onOpenModal) {
        onOpenModal();
        return;
      }
      setIsModalOpen(true);
    },
    [disabled, onOpenModal]
  );

  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    onModalClose?.();
  }, [onModalClose]);

  if (!isPotentialResubmission) {
    return null;
  }

  const title =
    disabledReason ?? t(locale, "waves.artSubmission.resubmission.resubmit");
  const tooltipId = `resubmit-${drop.id}-${variant}`;

  const modal = isModalOpen ? (
    <MemesArtSubmissionModal
      isOpen={isModalOpen}
      wave={wave}
      sourceDrop={drop}
      onClose={closeModal}
      onSourceDropDeleted={onSourceDropDeleted}
    />
  ) : null;

  if (variant === "menu") {
    return (
      <>
        <div>
          <button
            type="button"
            onClick={openModal}
            aria-disabled={disabled}
            title={title}
            aria-describedby={disabledReason ? reasonId : undefined}
            className={`tw-flex tw-w-full tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-px-4 tw-py-3 tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none ${
              disabled
                ? "tw-cursor-not-allowed tw-text-iron-400"
                : "tw-text-iron-200 active:tw-bg-iron-800"
            }`}
          >
            <ArrowPathIcon
              aria-hidden="true"
              className="tw-size-5 tw-flex-shrink-0"
            />
            <span className="tw-min-w-0 tw-break-words tw-text-left tw-text-base tw-font-semibold">
              {t(locale, "waves.artSubmission.resubmission.resubmit")}
            </span>
          </button>
          {disabledReason && (
            <p
              id={reasonId}
              className="tw-mb-0 tw-mt-2 tw-break-words tw-px-4 tw-text-xs tw-leading-5 tw-text-iron-400"
            >
              {disabledReason}
            </p>
          )}
        </div>
        {modal}
      </>
    );
  }

  if (variant === "button") {
    return (
      <>
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <Button
            type="button"
            onClick={openModal}
            disabled={disabled}
            title={title}
            aria-describedby={disabledReason ? reasonId : undefined}
            variant={emphasis === "secondary" ? "secondary" : "action"}
            size="md"
            className="tw-min-w-0 tw-max-w-full !tw-whitespace-normal tw-break-words"
          >
            <ArrowPathIcon
              aria-hidden="true"
              className="tw-size-4 tw-flex-shrink-0"
            />
            <span>
              {t(locale, "waves.artSubmission.resubmission.resubmitDrop")}
            </span>
          </Button>
          {disabledReason && (
            <p
              id={reasonId}
              className="tw-mb-0 tw-max-w-xs tw-break-words tw-text-xs tw-leading-5 tw-text-iron-400"
            >
              {disabledReason}
            </p>
          )}
        </div>
        {modal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-disabled={disabled}
        title={title}
        aria-description={disabledReason ?? undefined}
        className={`tw-inline-flex tw-min-h-6 tw-min-w-6 tw-items-center tw-justify-center tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300 motion-reduce:tw-transition-none ${
          disabled
            ? "tw-cursor-not-allowed tw-text-iron-400"
            : "tw-cursor-pointer tw-text-iron-400 desktop-hover:hover:tw-text-primary-300"
        }`}
        aria-label={t(
          locale,
          "waves.artSubmission.resubmission.resubmitDropLabel"
        )}
        data-tooltip-id={tooltipId}
      >
        <ArrowPathIcon
          aria-hidden="true"
          className="tw-h-4 tw-w-4 tw-flex-shrink-0"
        />
      </button>
      <Tooltip
        id={tooltipId}
        place="top-end"
        offset={8}
        opacity={1}
        positionStrategy="fixed"
        style={{
          borderRadius: "6px",
          boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
          backgroundColor: "#1F2937",
          color: "white",
          padding: "4px 8px",
          zIndex: 10000,
          pointerEvents: "none",
          maxWidth: "280px",
        }}
      >
        <span className="tw-text-xs">{title}</span>
      </Tooltip>
      {modal}
    </>
  );
}
