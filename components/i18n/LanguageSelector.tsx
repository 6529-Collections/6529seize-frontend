"use client";

import {
  DROPDOWN_CHECKMARK_CLASSES,
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_LISTBOX_FOCUS_CLASSES,
  DROPDOWN_OPTION_SURFACE_CLASSES,
  DROPDOWN_PANEL_SURFACE_CLASSES,
  getDropdownTriggerClasses,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  useBrowserLocale,
  useBrowserLocaleLoad,
} from "@/hooks/useBrowserLocale";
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
  ArrowPathIcon,
  CheckIcon,
  ChevronDownIcon,
  ExclamationCircleIcon,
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
  // Selecting a failed choice again notifies the loader even for the same
  // saved value. Retrying Automatic must not pin today's browser language.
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
  const load = useBrowserLocaleLoad();
  const requested = preference ?? "auto";
  // Automatic stays selected even when its browser language fails to load.
  // Only show a fixed language as active once its translations are ready.
  const selected = requested === "auto" ? "auto" : locale;
  const failed = load?.status === "failed";
  const statusKey = failed ? "common.unavailable" : "common.loading";
  const optionKey = failed ? "common.retry" : "common.loading";
  const label = t(locale, "languageSelector.label");
  const automatic = t(locale, "languageSelector.automatic");
  const labelLanguage = getMessageLocale(locale, "languageSelector.label");
  const automaticLanguage = getMessageLocale(
    locale,
    "languageSelector.automatic"
  );
  const id = useId();
  const description = load ? `${id}-status` : `${id}-automatic`;
  const title = load
    ? `${autonyms[load.target]} · ${t(locale, statusKey)}`
    : label;

  return (
    <div
      className={clsx(
        "tw-min-w-0",
        compact ? "tw-h-full tw-max-h-11 tw-w-11 tw-max-w-full" : "tw-w-full",
        className
      )}
    >
      <Listbox value={selected} onChange={chooseLanguage} disabled={disabled}>
        <ListboxButton
          type="button"
          data-language-selector=""
          lang={labelLanguage}
          aria-labelledby={`${id}-label ${id}-language`}
          aria-describedby={
            load || preference === null ? description : undefined
          }
          title={compact || load ? title : undefined}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.currentTarget.click();
            }
          }}
          className={clsx(
            getDropdownTriggerClasses({ metrics: {} }),
            "tw-relative tw-flex tw-w-full tw-min-w-0 tw-items-center tw-text-left",
            compact
              ? "tw-h-full tw-min-h-6 tw-justify-center tw-p-0"
              : "tw-min-h-11 tw-gap-2 tw-px-2 tw-py-1"
          )}
        >
          <LanguageFlag locale={locale} />
          {compact && load && (
            <span
              className="tw-absolute tw-right-0 tw-top-0 tw-rounded-full tw-bg-iron-900"
              aria-hidden="true"
            >
              {failed ? (
                <ExclamationCircleIcon className="tw-size-4 tw-text-error" />
              ) : (
                <ArrowPathIcon className="tw-size-4 tw-text-primary-300 motion-safe:tw-animate-spin" />
              )}
            </span>
          )}
          <span className={compact ? "tw-sr-only" : "tw-min-w-0 tw-flex-1"}>
            <span
              id={`${id}-label`}
              className="tw-block tw-truncate tw-text-xs tw-text-iron-300"
            >
              {label}
            </span>{" "}
            <span
              id={`${id}-language`}
              lang={locale}
              className="tw-block tw-truncate tw-text-sm tw-font-semibold tw-text-iron-50"
            >
              {autonyms[locale]}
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
              {load && choice === requested && (
                <span
                  lang={getMessageLocale(locale, optionKey)}
                  className="tw-min-w-0 tw-break-words tw-font-semibold tw-text-primary-300"
                >
                  {t(locale, optionKey)}
                </span>
              )}
              {choice === selected && (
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
      <div
        id={`${id}-status`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={clsx(
          compact || !load
            ? "tw-sr-only"
            : "tw-mt-1 tw-break-words tw-px-2 tw-text-xs",
          failed ? "tw-text-error" : "tw-text-iron-300"
        )}
      >
        {load && (
          <>
            <span lang={load.target}>{autonyms[load.target]}</span>
            {" · "}
            <span lang={getMessageLocale(locale, statusKey)}>
              {t(locale, statusKey)}
            </span>
          </>
        )}
      </div>
      {preference === null && (
        <span id={`${id}-automatic`} lang={automaticLanguage} hidden>
          {automatic}
        </span>
      )}
    </div>
  );
}
