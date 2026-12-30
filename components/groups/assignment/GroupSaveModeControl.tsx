"use client";

import { useId } from "react";
import clsx from "clsx";
import type { GroupSaveMode } from "@/components/waves/create-wave/groups/useCreateWaveGroupInlinePanel";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t, type MessageKey } from "@/i18n/messages";

const OPTIONS: readonly {
  readonly mode: GroupSaveMode;
  readonly label: MessageKey;
  readonly description: MessageKey;
}[] = [
  {
    mode: "new",
    label: "waves.create.groups.draft.saveAsNew",
    description: "waves.create.groups.draft.saveAsNewDescription",
  },
  {
    mode: "replace",
    label: "waves.create.groups.draft.replaceEverywhere",
    description: "waves.create.groups.draft.replaceEverywhereDescription",
  },
];

/**
 * Picks how a changed group is saved: as a new group for this wave, or as
 * a change to the group itself, which every wave that uses it follows.
 */
export default function GroupSaveModeControl({
  disabled,
  saveMode,
  onChange,
}: {
  readonly disabled: boolean;
  readonly saveMode: GroupSaveMode;
  readonly onChange: (saveMode: GroupSaveMode) => void;
}) {
  const locale = useBrowserLocale();
  const name = useId();
  return (
    <fieldset
      data-group-save-mode
      disabled={disabled}
      className="tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-2 tw-border-0 tw-p-0 sm:tw-col-span-full"
    >
      <legend className="tw-mb-2 tw-p-0 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500">
        {t(locale, "waves.create.groups.draft.saveModeLabel")}
      </legend>
      {OPTIONS.map((option) => {
        const id = `${name}-${option.mode}`;
        const checked = saveMode === option.mode;
        return (
          <label
            key={option.mode}
            htmlFor={id}
            className={clsx(
              "tw-flex tw-items-start tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-px-3 tw-py-2.5",
              checked
                ? "tw-border-primary-400/60 tw-bg-primary-400/[0.06]"
                : "tw-border-white/5 tw-bg-iron-950/60",
              disabled
                ? "tw-cursor-not-allowed tw-opacity-60"
                : "tw-cursor-pointer"
            )}
          >
            <input
              id={id}
              type="radio"
              name={name}
              value={option.mode}
              checked={checked}
              onChange={() => onChange(option.mode)}
              className="tw-mt-0.5 tw-size-4 tw-flex-shrink-0 tw-accent-primary-400"
            />
            <span className="tw-flex tw-min-w-0 tw-flex-col tw-gap-0.5">
              <span className="tw-text-sm tw-font-semibold tw-text-iron-100">
                {t(locale, option.label)}
              </span>
              <span className="tw-text-xs tw-leading-4 tw-text-iron-400">
                {t(locale, option.description)}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
