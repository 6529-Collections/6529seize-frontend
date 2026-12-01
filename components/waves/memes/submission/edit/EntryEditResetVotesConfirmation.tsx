"use client";

import { useEffect, useRef } from "react";
import PrimaryButton from "@/components/utils/button/PrimaryButton";
import SecondaryButton from "@/components/utils/button/SecondaryButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatInteger, selectPluralCategory } from "@/i18n/format";
import { t } from "@/i18n/messages";

interface EntryEditResetVotesConfirmationProps {
  /** Voters whose votes the edit removes; shown only when there are some. */
  readonly voterCount: number;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** Before signing an edit of an entry that has votes: the edit resets them. */
export function EntryEditResetVotesConfirmation({
  voterCount,
  onConfirm,
  onCancel,
}: EntryEditResetVotesConfirmationProps) {
  const locale = useBrowserLocale();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const countKey =
    selectPluralCategory(locale, voterCount) === "one"
      ? "memes.entryEdit.confirm.voters.one"
      : "memes.entryEdit.confirm.voters.other";
  return (
    <div className="tw-h-full tw-overflow-y-auto tw-px-4 tw-pb-8 tw-pt-6 md:tw-px-8 md:tw-pt-8">
      <section
        aria-labelledby="entry-edit-reset-votes-title"
        aria-describedby="entry-edit-reset-votes-description"
        className="tw-mx-auto tw-w-full tw-max-w-2xl"
      >
        <div className="tw-flex tw-flex-col tw-gap-y-2">
          <span className="tw-text-xs tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-wide tw-text-primary-300">
            {t(locale, "memes.entryEdit.confirm.eyebrow")}
          </span>
          <h4
            ref={headingRef}
            id="entry-edit-reset-votes-title"
            tabIndex={-1}
            className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-2xl tw-font-semibold tw-leading-8 tw-text-iron-100 focus:tw-outline-none"
          >
            {t(locale, "memes.entryEdit.confirm.title")}
          </h4>
        </div>
        <div
          id="entry-edit-reset-votes-description"
          className="tw-mt-6 tw-rounded-lg tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-900/60 tw-p-4"
        >
          <p className="tw-mb-0 tw-mt-0 tw-text-pretty tw-text-sm tw-font-semibold tw-leading-6 tw-text-iron-100">
            {t(locale, "memes.entryEdit.confirm.resetVotes")}
          </p>
          <p className="tw-mb-0 tw-mt-2 tw-text-pretty tw-text-sm tw-leading-6 tw-text-iron-300">
            {t(locale, countKey, { count: formatInteger(locale, voterCount) })}
          </p>
        </div>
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
