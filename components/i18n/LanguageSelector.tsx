"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  DROPDOWN_OPTION_SURFACE_CLASSES,
  DROPDOWN_PANEL_SURFACE_CLASSES,
  getDropdownTriggerClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  setLanguagePreference,
  useLanguagePreference,
} from "@/hooks/useLanguagePreference";
import { MESSAGE_LOCALES, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";
import {
  Listbox,
  ListboxButton,
  ListboxOption,
  ListboxOptions,
} from "@headlessui/react";
import {
  CheckIcon,
  ChevronDownIcon,
  GlobeAltIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useId } from "react";
import LanguageFlag from "./LanguageFlag";

const choices = ["auto", ...MESSAGE_LOCALES] as const;
type LanguageChoice = (typeof choices)[number];

// Keep every language recognizable even if the current UI is unfamiliar.
const autonyms = {
  "en-US": "English (US)",
  "en-GB": "English (UK)",
  "pt-BR": "Português (Brasil)",
  "es-ES": "Español",
  "de-DE": "Deutsch",
  "fr-FR": "Français",
  "ja-JP": "日本語",
  "ko-KR": "한국어",
  "zh-Hans": "简体中文",
  "zh-Hant": "繁體中文",
  "tr-TR": "Türkçe",
  "ru-RU": "Русский",
} satisfies Record<MessageLocale, string>;

function chooseLanguage(choice: LanguageChoice) {
  setLanguagePreference(choice === "auto" ? null : choice);
}

interface LanguageSelectorProps {
  readonly compact?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

export default function LanguageSelector({
  compact = false,
  disabled = false,
  className,
}: LanguageSelectorProps) {
  const locale = useBrowserLocale();
  const preference = useLanguagePreference();
  const current = preference ?? locale;
  const label = t(locale, "languageSelector.label");
  const automatic = t(locale, "languageSelector.automatic");
  const labelLanguage = getMessageLocale(locale, "languageSelector.label");
  const automaticLanguage = getMessageLocale(
    locale,
    "languageSelector.automatic"
  );
  const id = useId();

  return (
    <div
      className={clsx(
        "tw-min-w-0",
        compact ? "tw-h-full tw-max-h-11 tw-w-11 tw-max-w-full" : "tw-w-full",
        className
      )}
    >
      <Listbox
        value={preference ?? "auto"}
        onChange={chooseLanguage}
        disabled={disabled}
      >
        <ListboxButton
          type="button"
          data-language-selector=""
          lang={labelLanguage}
          aria-labelledby={`${id}-label ${id}-language`}
          aria-describedby={preference === null ? `${id}-automatic` : undefined}
          title={compact ? label : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.click();
            }
          }}
          className={clsx(
            getDropdownTriggerClasses({ metrics: {} }),
            "tw-flex tw-w-full tw-min-w-0 tw-items-center tw-text-left",
            compact
              ? "tw-h-full tw-min-h-6 tw-justify-center tw-p-0"
              : "tw-min-h-11 tw-gap-2 tw-px-2 tw-py-1"
          )}
        >
          <LanguageFlag locale={current} />
          <span className={compact ? "tw-sr-only" : "tw-min-w-0 tw-flex-1"}>
            <span
              id={`${id}-label`}
              className="tw-block tw-truncate tw-text-xs tw-text-iron-300"
            >
              {label}
            </span>{" "}
            <span
              id={`${id}-language`}
              lang={current}
              className="tw-block tw-truncate tw-text-sm tw-font-semibold tw-text-iron-50"
            >
              {autonyms[current]}
            </span>
          </span>
          {!compact && (
            <ChevronDownIcon
              aria-hidden="true"
              className={DROPDOWN_CHEVRON_CLASSES}
            />
          )}
        </ListboxButton>
        <ListboxOptions
          anchor="bottom start"
          modal={false}
          onKeyDown={(event) => {
            // Escape dismisses this list before the surrounding mobile drawer.
            if (event.key === "Escape") event.stopPropagation();
          }}
          className={clsx(
            DROPDOWN_PANEL_SURFACE_CLASSES,
            DROPDOWN_LISTBOX_FOCUS_CLASSES,
            "tailwind-scope tw-z-[100] tw-max-h-[min(24rem,60dvh)] tw-w-[min(17rem,calc(100vw-1.5rem))] tw-overflow-y-auto tw-overscroll-contain tw-p-1 tw-text-sm tw-text-iron-100 [--anchor-gap:0.375rem] [--anchor-padding:0.75rem]"
          )}
        >
          {choices.map((choice) => (
            <ListboxOption
              key={choice}
              value={choice}
              data-language-option={choice}
              lang={choice === "auto" ? automaticLanguage : choice}
              className={clsx(
                DROPDOWN_OPTION_SURFACE_CLASSES,
                "tw-flex tw-min-h-11 tw-cursor-pointer tw-items-center tw-gap-3 tw-px-3 tw-py-2 data-[focus]:tw-outline data-[focus]:tw-outline-2 data-[focus]:-tw-outline-offset-2 data-[focus]:tw-outline-primary-300"
              )}
            >
              {choice === "auto" ? (
                <GlobeAltIcon
                  aria-hidden="true"
                  className="tw-size-6 tw-shrink-0"
                />
              ) : (
                <LanguageFlag locale={choice} />
              )}
              <span className="tw-min-w-0 tw-flex-1 tw-break-words">
                {choice === "auto" ? automatic : autonyms[choice]}
              </span>
              {choice === (preference ?? "auto") && (
                <CheckIcon
                  aria-hidden="true"
                  className={clsx(
                    "tw-size-4 tw-shrink-0",
                    DROPDOWN_CHECKMARK_CLASSES
                  )}
                />
              )}
            </ListboxOption>
          ))}
        </ListboxOptions>
      </Listbox>
      {preference === null && (
        <span id={`${id}-automatic`} lang={automaticLanguage} hidden>
          {automatic}
        </span>
      )}
    </div>
  );
}
