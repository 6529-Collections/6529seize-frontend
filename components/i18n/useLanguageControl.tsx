"use client";

import {
  DROPDOWN_CHEVRON_CLASSES,
  DROPDOWN_TRIGGER_SURFACE_CLASSES,
} from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  useBrowserLocale,
  useBrowserLocaleLoad,
} from "@/hooks/useBrowserLocale";
import { useLanguagePreference } from "@/hooks/useLanguagePreference";
import type { MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t } from "@/i18n/messages";
import {
  ArrowPathIcon,
  ChevronDownIcon,
  ExclamationCircleIcon,
} from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useId } from "react";
import LanguageFlag from "./LanguageFlag";

// Keep every language recognizable even if the current UI is unfamiliar.
export const autonyms = {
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

export interface LanguageSelectorProps {
  readonly compact?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

export function useLanguageControl(
  { compact = false, className }: LanguageSelectorProps,
  opening?: "pending" | "failed"
) {
  const locale = useBrowserLocale();
  const preference = useLanguagePreference();
  const load = useBrowserLocaleLoad();
  const failed = opening ? opening === "failed" : load?.status === "failed";
  const statusKey = failed ? "common.unavailable" : "common.loading";
  const label = t(locale, "languageSelector.label");
  const automatic = t(locale, "languageSelector.automatic");
  const labelLanguage = getMessageLocale(locale, "languageSelector.label");
  const automaticLanguage = getMessageLocale(
    locale,
    "languageSelector.automatic"
  );
  const id = useId();
  const message = opening === "failed" ? "common.retry" : "common.loading";
  const description = load || opening ? `${id}-status` : `${id}-automatic`;
  const title = load
    ? `${autonyms[load.target]} · ${t(locale, statusKey)}`
    : label;

  const triggerProps = {
    "data-language-selector": "",
    lang: labelLanguage,
    "aria-labelledby": `${id}-label ${id}-language`,
    "aria-describedby":
      opening || load || preference === null ? description : undefined,
    title: opening ? t(locale, message) : compact || load ? title : undefined,
    className: clsx(
      DROPDOWN_TRIGGER_SURFACE_CLASSES,
      "tw-rounded-lg tw-border-0 tw-ring-1 tw-ring-inset tw-ring-white/[0.08] focus:tw-outline-none focus:tw-ring-white/[0.08] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400",
      "tw-relative tw-flex tw-w-full tw-min-w-0 tw-items-center tw-text-left",
      compact
        ? "tw-h-full tw-min-h-6 tw-justify-center tw-p-0"
        : "tw-min-h-11 tw-gap-2 tw-px-2 tw-py-1"
    ),
  };
  const content = (
    <>
      <LanguageFlag locale={locale} />
      {compact && (load || opening) && (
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
          className="tw-block tw-break-words tw-text-xs tw-text-iron-300"
        >
          {label}
        </span>{" "}
        <span
          id={`${id}-language`}
          lang={locale}
          className="tw-block tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50"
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
    </>
  );
  const status = (
    <>
      <div
        id={`${id}-status`}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={clsx(
          compact || (!load && !opening)
            ? "tw-sr-only"
            : "tw-mt-1 tw-break-words tw-px-2 tw-text-xs",
          failed ? "tw-text-error" : "tw-text-iron-300"
        )}
      >
        {opening && (
          <span lang={getMessageLocale(locale, message)}>
            {t(locale, message)}
          </span>
        )}
        {!opening && load && (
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
    </>
  );

  return {
    locale,
    preference,
    load,
    automatic,
    automaticLanguage,
    triggerProps,
    content,
    status,
    containerClass: clsx(
      "tw-min-w-0",
      compact ? "tw-h-full tw-max-h-11 tw-w-11 tw-max-w-full" : "tw-w-full",
      className
    ),
  };
}
