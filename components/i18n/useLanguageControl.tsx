"use client";

import { DROPDOWN_CHEVRON_CLASSES } from "@/components/utils/select/dropdown/dropdownTriggerStyles";
import {
  useBrowserLocale,
  useBrowserLocaleLoad,
} from "@/hooks/useBrowserLocale";
import { useLanguagePreference } from "@/hooks/useLanguagePreference";
import type { MessageLocale } from "@/i18n/locales";
import { textDirection } from "@/i18n/direction";
import { getMessageLocale, t } from "@/i18n/messages";
import {
  ArrowPathIcon,
  ChevronUpIcon,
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
  "af-ZA": "Afrikaans",
  "az-Latn-AZ": "Azərbaycanca",
  "bn-BD": "বাংলা",
  "bs-Latn-BA": "Bosanski",
  "ca-ES": "Català",
  "cs-CZ": "Čeština",
  "da-DK": "Dansk",
  "el-GR": "Ελληνικά",
  "gl-ES": "Galego",
  "eu-ES": "Euskara",
  "lt-LT": "Lietuvių",
  "hi-IN": "हिन्दी",
  "ka-GE": "ქართული",
  "kk-Cyrl-KZ": "Қазақша",
  "lv-LV": "Latviešu",
  "mk-MK": "Македонски",
  "ml-IN": "മലയാളം",
  "mr-IN": "मराठी",
  "ms-MY": "Bahasa Melayu",
  "or-IN": "ଓଡ଼ିଆ",
  "pa-Guru-IN": "ਪੰਜਾਬੀ",
  "ro-RO": "Română",
  "si-LK": "සිංහල",
  "sk-SK": "Slovenčina",
  "te-IN": "తెలుగు",
  "uz-Latn-UZ": "Oʻzbekcha",
  "bg-BG": "Български",
  "fi-FI": "Suomi",
  "hu-HU": "Magyar",
  "hy-AM": "Հայերեն",
  "id-ID": "Bahasa Indonesia",
  "it-IT": "Italiano",
  "nl-NL": "Nederlands",
  "pl-PL": "Polski",
  "sr-Cyrl-RS": "Српски",
  "sv-SE": "Svenska",
  "sw-KE": "Kiswahili",
  "th-TH": "ไทย",
  "uk-UA": "Українська",
  "vi-VN": "Tiếng Việt",
  "as-IN": "অসমীয়া",
  "cy-GB": "Cymraeg",
  "et-EE": "Eesti",
  "fil-PH": "Filipino",
  "gu-IN": "ગુજરાતી",
  "hr-HR": "Hrvatski",
  "is-IS": "Íslenska",
  "jv-ID": "Basa Jawa",
  "kn-IN": "ಕನ್ನಡ",
  "ky-KG": "Кыргызча",
  "lo-LA": "ລາວ",
  "mn-Cyrl-MN": "Монгол",
  "mt-MT": "Malti",
  "my-MM": "မြန်မာ",
  "nb-NO": "Norsk bokmål",
  "ne-NP": "नेपाली",
  "sl-SI": "Slovenščina",
  "sq-AL": "Shqip",
  "ta-IN": "தமிழ்",
  "zu-ZA": "isiZulu",
  "fa-IR": "فارسی",
  ar: "العربية",
  "he-IL": "עברית",
  "ur-PK": "اردو",
} satisfies Record<MessageLocale, string>;

export interface LanguageSelectorProps {
  readonly compact?: boolean;
  readonly disabled?: boolean;
  readonly className?: string;
}

type Opening = "pending" | "failed";

function getTriggerStatus(
  locale: MessageLocale,
  compact: boolean,
  load: ReturnType<typeof useBrowserLocaleLoad>,
  opening?: Opening
) {
  const state = opening ?? load?.status;
  const failed = state === "failed";
  const statusKey = failed ? "common.unavailable" : "common.loading";
  const message = opening === "failed" ? "common.retry" : "common.loading";
  let title: string | undefined;
  if (opening) {
    title = t(locale, message);
  } else if (load) {
    title = `${autonyms[load.target]} · ${t(locale, statusKey)}`;
  } else if (compact) {
    title = t(locale, "languageSelector.label");
  }
  return {
    failed,
    statusKey,
    message,
    title,
    hasStatus: state !== undefined,
  } as const;
}

export function useLanguageControl(
  { compact = false, className }: LanguageSelectorProps,
  opening?: Opening
) {
  const locale = useBrowserLocale();
  const preference = useLanguagePreference();
  const load = useBrowserLocaleLoad();
  const { failed, statusKey, message, title, hasStatus } = getTriggerStatus(
    locale,
    compact,
    load,
    opening
  );
  const label = t(locale, "languageSelector.label");
  const automatic = t(locale, "languageSelector.automatic");
  const labelLanguage = getMessageLocale(locale, "languageSelector.label");
  const automaticLanguage = getMessageLocale(
    locale,
    "languageSelector.automatic"
  );
  const id = useId();
  const description = hasStatus ? `${id}-status` : `${id}-automatic`;

  const triggerProps = {
    "data-language-selector": "",
    lang: labelLanguage,
    dir: textDirection(labelLanguage),
    "aria-labelledby": `${id}-label ${id}-language ${id}-beta`,
    "aria-describedby":
      hasStatus || preference === null ? description : undefined,
    title,
    className: clsx(
      "tw-group/language tw-rounded-lg tw-border-0 tw-bg-transparent hover:tw-bg-iron-900 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-[-2px] focus-visible:tw-outline-primary-400",
      "tw-relative tw-flex tw-w-full tw-min-w-0 tw-items-center tw-text-start",
      compact
        ? "tw-h-full tw-min-h-6 tw-justify-center tw-p-0"
        : "tw-min-h-11 tw-gap-2 tw-px-2 tw-py-1"
    ),
  };
  const content = (
    <>
      <span className="tw-flex tw-shrink-0 tw-flex-col tw-items-center tw-gap-0.5">
        <span className="tw-flex tw-opacity-90 tw-saturate-[.75] group-hover/language:tw-opacity-100 group-hover/language:tw-saturate-100 group-focus/language:tw-opacity-100 group-focus/language:tw-saturate-100">
          <LanguageFlag locale={locale} trigger />
        </span>
        <span
          id={`${id}-beta`}
          lang={getMessageLocale(locale, "languageSelector.betaBadge")}
          className="tw-text-[10px] tw-font-medium tw-leading-3 tw-text-iron-400"
        >
          {t(locale, "languageSelector.betaBadge")}
        </span>
      </span>
      {compact && hasStatus && (
        <span
          className="tw-absolute tw-end-0 tw-top-0 tw-rounded-full tw-bg-iron-900"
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
          dir={textDirection(locale)}
          className="tw-block tw-break-words tw-text-sm tw-font-semibold tw-text-iron-50"
        >
          {autonyms[locale]}
        </span>
      </span>
      {!compact && (
        <ChevronUpIcon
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
          compact || !hasStatus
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
            <bdi lang={load.target} dir={textDirection(load.target)}>
              {autonyms[load.target]}
            </bdi>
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
