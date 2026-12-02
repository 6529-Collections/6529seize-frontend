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
import { useCallback, useState, type MouseEvent, type ReactNode } from "react";
import { Tooltip } from "react-tooltip";
import { useEntryEditFormOwner } from "./entryEditFormOwnerContext";
import {
  formatEntryEditShortTimeLeft,
  formatEntryEditTimeLeft,
} from "./entryEditMessages";

type EditActionVariant = "icon" | "menu" | "button" | "compact";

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
  /** After the window: say editing closed and how to change the work. */
  readonly showClosedNote?: boolean | undefined;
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
  showClosedNote = false,
}: MemesArtEditActionProps) {
  const locale = useBrowserLocale();
  const owner = useEntryEditFormOwner();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const openModal = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (onOpenModal) {
        onOpenModal();
        return;
      }
      // A leaderboard owns the form, above its rows.
      if (owner && wave) {
        owner({ drop, wave });
        return;
      }
      setIsModalOpen(true);
      onFormOpenChange?.(true);
    },
    [drop, onFormOpenChange, onOpenModal, owner, wave]
  );
  const closeModal = useCallback(() => {
    setIsModalOpen(false);
    onFormOpenChange?.(false);
  }, [onFormOpenChange]);

  if (!wave) return null;
  const open = minutesLeft > 0;
  // One tree whatever the time: an open form stays mounted, in place, when
  // the window closes, so nothing typed is lost; only the trigger goes.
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
  let trigger: ReactNode = null;
  if (open) {
    trigger = (
      <EditTrigger
        drop={drop}
        variant={variant}
        minutesLeft={minutesLeft}
        onOpen={openModal}
      />
    );
  } else if (showClosedNote) {
    trigger = (
      <p className="tw-mb-0 tw-max-w-xs tw-self-center tw-text-xs tw-leading-5 tw-text-iron-400">
        {t(locale, "memes.entryEdit.closedNote")}
      </p>
    );
  }
  if (!trigger && !modal) return null;
  return (
    <>
      {trigger}
      {modal}
    </>
  );
}

function EditTrigger({
  drop,
  variant,
  minutesLeft,
  onOpen,
}: {
  readonly drop: ExtendedDrop;
  readonly variant: EditActionVariant;
  readonly minutesLeft: number;
  readonly onOpen: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const locale = useBrowserLocale();
  const timeLeft = formatEntryEditTimeLeft(locale, minutesLeft);
  const label = t(locale, "memes.entryEdit.actionLabel", { timeLeft });

  if (variant === "menu") {
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        data-entry-edit-trigger={drop.id}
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
    );
  }

  if (variant === "button") {
    // The time left belongs to Edit: one label, "Edit · 12 minutes left".
    return (
      <Button
        type="button"
        onClick={onOpen}
        aria-label={label}
        data-entry-edit-trigger={drop.id}
        variant="action"
        size="md"
      >
        <PencilSquareIcon
          className="tw-size-4 tw-flex-shrink-0"
          aria-hidden="true"
        />
        <span>{t(locale, "memes.entryEdit.actionWithTime", { timeLeft })}</span>
      </Button>
    );
  }

  if (variant === "compact") {
    const shortTimeLeft = formatEntryEditShortTimeLeft(locale, minutesLeft);
    // A full row of the card's footer; on a narrow card the time left is
    // only in the name, so the label never runs past the card's edge.
    return (
      <div className="tw-w-full tw-min-w-0 tw-basis-full tw-@container">
        <button
          type="button"
          onClick={onOpen}
          data-entry-edit-trigger={drop.id}
          // The name holds the visible text (WCAG 2.5.3).
          aria-label={t(locale, "memes.entryEdit.actionLabel", {
            timeLeft: shortTimeLeft,
          })}
          className="tw-flex tw-min-h-11 tw-w-full tw-min-w-0 tw-items-center tw-justify-center tw-gap-x-1.5 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-xs tw-font-semibold tw-text-iron-200 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-border-iron-600 desktop-hover:hover:tw-text-iron-50 md:tw-min-h-8"
        >
          <PencilSquareIcon
            className="tw-size-4 tw-flex-shrink-0"
            aria-hidden="true"
          />
          <span>{t(locale, "memes.entryEdit.action")}</span>
          <span
            aria-hidden="true"
            className="tw-hidden tw-text-iron-500 @[11rem]:tw-inline"
          >
            ·
          </span>
          <span className="tw-hidden tw-whitespace-nowrap tw-font-medium tw-text-iron-400 @[11rem]:tw-inline">
            {shortTimeLeft}
          </span>
        </button>
      </div>
    );
  }

  const tooltipId = `edit-entry-${drop.id}`;
  return (
    <>
      <button
        type="button"
        onClick={onOpen}
        aria-label={label}
        data-tooltip-id={tooltipId}
        data-entry-edit-trigger={drop.id}
        className="tw-flex tw-cursor-pointer tw-items-center tw-gap-x-1 tw-rounded-md tw-border-0 tw-bg-transparent tw-px-2 tw-text-iron-400 tw-transition-colors focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-primary-300"
      >
        <PencilSquareIcon
          className="tw-h-4 tw-w-4 tw-flex-shrink-0"
          aria-hidden="true"
        />
        <span className="tw-text-xs tw-font-semibold">
          {t(locale, "memes.entryEdit.action")}
        </span>
        <span aria-hidden="true" className="tw-text-xs tw-text-iron-600">
          ·
        </span>
        <span className="tw-whitespace-nowrap tw-text-xs tw-font-medium tw-text-iron-500">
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
    </>
  );
}
