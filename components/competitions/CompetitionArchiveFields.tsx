"use client";

import type { Ref } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/competitions";
import { t } from "@/i18n/messages";
import { COMPETITION_INPUT } from "./CompetitionState";

/** A decision's name as the archive dialog shows it and compares it. */
export function confirmationTitle(title: string): string {
  return title.replace(/\r\n?/g, "\n");
}

/**
 * The archive dialog's confirmation: the warning, the decision's exact
 * name, and the field the name is typed into before Confirm turns on.
 */
export default function CompetitionArchiveFields({
  title,
  value,
  disabled,
  fieldRef,
  onChange,
}: {
  readonly title: string;
  readonly value: string;
  readonly disabled: boolean;
  readonly fieldRef?: Ref<HTMLTextAreaElement> | undefined;
  readonly onChange: (value: string) => void;
}) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-mt-5">
      <p className="tw-mb-3 tw-font-semibold tw-text-red">
        {t(locale, "competitions.archiveIrreversible")}
      </p>
      <label
        className="tw-mb-2 tw-block tw-text-sm tw-font-medium tw-text-iron-200"
        htmlFor="competition-archive-name"
      >
        {t(locale, "competitions.archiveConfirmationName")}
      </label>
      <p
        id="competition-archive-name-help"
        className="tw-mb-3 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-300"
      >
        {t(locale, "competitions.archiveNameHelp")}
      </p>
      <p
        id="competition-archive-exact-name"
        className="tw-mb-3 tw-whitespace-pre-wrap tw-break-words tw-text-sm tw-font-semibold tw-text-iron-100"
      >
        {title}
      </p>
      <textarea
        id="competition-archive-name"
        ref={fieldRef}
        className={`${COMPETITION_INPUT} tw-min-h-11 tw-resize-y`}
        rows={1}
        value={value}
        required
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        disabled={disabled}
        aria-describedby="competition-archive-name-help competition-archive-exact-name"
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
