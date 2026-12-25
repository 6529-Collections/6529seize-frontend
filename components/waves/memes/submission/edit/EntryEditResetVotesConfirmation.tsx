"use client";

import "@/i18n/namespaces/entry-edit";
import { useEffect, useRef } from "react";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import SecondaryButton from "@/components/utils/button/SecondaryButton";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { formatResetVotersMessage } from "./entryEditPresentation";

interface EntryEditResetVotesConfirmationProps {
  /** Voters whose votes the edit removes; shown only when there are some. */
  readonly voterCount: number;
  /** The edit goes to the 6529 Network, where signing it pays a fee. */
  readonly onNetwork?: boolean | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Before signing an edit of an entry that has votes: the edit resets them. */
export function EntryEditResetVotesConfirmation({
  voterCount,
  onNetwork = false,
  onConfirm,
  onCancel,
}: EntryEditResetVotesConfirmationProps) {
  const locale = useBrowserLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef(onCancel);
  useEffect(() => {
    cancelRef.current = onCancel;
  }, [onCancel]);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  // Android Back answers this dialog too (Keep Editing), as the topmost
  // layer inside the edit modal; it must not close the whole form.
  useAndroidBackLayer(true, dialogRef, onCancel);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Escape answers this dialog (Keep Editing); it must not reach the edit
    // modal, which would close the whole form.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      cancelRef.current();
    };
    dialog.addEventListener("keydown", onKeyDown);
    return () => dialog.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <div className="tw-h-full tw-overflow-y-auto tw-px-4 tw-pb-8 tw-pt-6 md:tw-px-8 md:tw-pt-8">
      {/* An alert dialog: screen readers read its title and the reset
          message when focus moves in. */}
      <section
        role="alertdialog"
        ref={dialogRef}
        aria-labelledby="entry-edit-reset-votes-title"
        aria-describedby="entry-edit-reset-votes-description"
        className="tw-mx-auto tw-w-full tw-max-w-2xl"
      >
        <h4
          ref={headingRef}
          id="entry-edit-reset-votes-title"
          tabIndex={-1}
          className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-2xl tw-font-semibold tw-leading-8 tw-text-iron-100 focus:tw-outline-none"
        >
          {t(locale, "memes.entryEdit.confirm.title")}
        </h4>
        <div
          id="entry-edit-reset-votes-description"
          className="tw-mt-6 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900/60 tw-p-4"
        >
          <p className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
            {t(locale, "memes.entryEdit.confirm.resetVotes")}
          </p>
          <p className="tw-mb-0 tw-mt-2 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-300">
            {formatResetVotersMessage(locale, voterCount)}
          </p>
        </div>
        <p className="tw-mb-0 tw-mt-4 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-400">
          {t(
            locale,
            onNetwork
              ? "memes.entryEdit.confirm.nextStepNetwork"
              : "memes.entryEdit.confirm.nextStep"
          )}
        </p>
        <div className="tw-mt-6 tw-flex tw-flex-col-reverse tw-gap-3 sm:tw-flex-row sm:tw-justify-end">
          <SecondaryButton onClicked={onCancel}>
            {t(locale, "memes.entryEdit.confirm.keepEditing")}
          </SecondaryButton>
          <PrimaryButton onClicked={onConfirm} disabled={false} loading={false}>
            {t(locale, "memes.entryEdit.confirm.save")}
          </PrimaryButton>
        </div>
      </section>
    </div>
  );
}
