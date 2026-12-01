"use client";

import "@/i18n/namespaces/entry-edit";
import MemesArtSubmissionModal from "@/components/waves/memes/LazyMemesArtSubmissionModal";
import Button from "@/components/utils/button/Button";
import type { ApiWave } from "@/generated/models/ApiWave";
import { competitionPresentationWave } from "@/helpers/competition-presentation.helpers";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { useCallback, useState, type MouseEvent } from "react";
import { Tooltip } from "react-tooltip";
import { formatEntryEditTimeLeft } from "./entryEditMessages";

type EditActionVariant = "icon" | "menu" | "button";

export interface MemesArtEditActionProps {
  readonly drop: ExtendedDrop;
  readonly wave?: ApiWave | null | undefined;
  readonly variant?: EditActionVariant | undefined;
  /** The parent opens the edit form itself (a touch menu closing first). */
  readonly onOpenModal?: (() => void) | undefined;
  /** Whole minutes of the edit window left (from MemesArtEditActionSlot). */
  readonly minutesLeft: number;
  /** Keeps this mounted while its form is open, past the window's end. */
  readonly onFormOpenChange?: ((open: boolean) => void) | undefined;
}

/**
 * "Edit" on the artist's own Meme card entry during its first 15 minutes,
 * with the time left. Loaded on demand by MemesArtEditActionSlot, so it and
 * its copy stay out of first-load JavaScript.
 */
export default function MemesArtEditAction({
  drop,
  wave,
  variant = "icon",
  onOpenModal,
  minutesLeft,
  onFormOpenChange,
}: MemesArtEditActionProps) {
  const locale = useBrowserLocale();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const openModal = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (onOpenModal) {
        onOpenModal();
        return;
      }
      setIsModalOpen(true);
      onFormOpenChange?.(true);
    },
    [onFormOpenChange, onOpenModal]
  );
  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    onFormOpenChange?.(false);
  }, [onFormOpenChange]);

  // Keep an open form mounted when the window closes: it says so itself.
  if (!wave || (minutesLeft === 0 && !isModalOpen)) return null;

  const timeLeft = formatEntryEditTimeLeft(locale, minutesLeft);
  const label = t(locale, "memes.entryEdit.actionLabel", { timeLeft });
  const modal = isModalOpen ? (
    <MemesArtSubmissionModal
      isOpen={isModalOpen}
      wave={
        drop.competition_context?.data.competition
          ? competitionPresentationWave(
              wave,
              drop.competition_context.data.competition
            )
          : wave
      }
      sourceDrop={drop}
      editing
      onClose={closeModal}
    />
  ) : null;

  if (minutesLeft === 0) return modal;

  if (variant === "menu") {
    return (
      <>
        <button
          type="button"
          onClick={openModal}
          aria-label={label}
          className="tw-flex tw-w-full tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-px-4 tw-py-3 tw-text-iron-200 tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 active:tw-bg-iron-800"
        >
          <PencilSquareIcon
            className="tw-size-5 tw-flex-shrink-0"
            aria-hidden="true"
          />
          <span className="tw-flex tw-flex-col tw-items-start tw-text-left">
            <span className="tw-text-base tw-font-semibold">
              {t(locale, "memes.entryEdit.action")}
            </span>
            <span className="tw-text-xs tw-leading-5 tw-text-iron-400">
              {timeLeft}
            </span>
          </span>
        </button>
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
            aria-label={label}
            variant="action"
            size="md"
          >
            <PencilSquareIcon
              className="tw-size-4 tw-flex-shrink-0"
              aria-hidden="true"
            />
            <span>{t(locale, "memes.entryEdit.action")}</span>
          </Button>
          <p className="tw-mb-0 tw-text-xs tw-leading-5 tw-text-iron-400">
            {timeLeft}
          </p>
        </div>
        {modal}
      </>
    );
  }

  const tooltipId = `edit-entry-${drop.id}`;
  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label={label}
        data-tooltip-id={tooltipId}
        className="tw-flex tw-cursor-pointer tw-items-center tw-gap-x-1 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-iron-400 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-primary-300"
      >
        <PencilSquareIcon
          className="tw-h-4 tw-w-4 tw-flex-shrink-0"
          aria-hidden="true"
        />
        <span className="tw-text-xs tw-font-semibold">
          {t(locale, "memes.entryEdit.action")}
        </span>
        <span className="tw-whitespace-nowrap tw-text-xs tw-font-medium">
          {timeLeft}
        </span>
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
        <span className="tw-text-xs">{label}</span>
      </Tooltip>
      {modal}
    </>
  );
}
