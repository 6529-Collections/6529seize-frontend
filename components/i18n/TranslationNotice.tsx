"use client";

import { setLanguagePreference } from "@/hooks/useLanguagePreference";
import type { MessageLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { LanguageIcon, XMarkIcon } from "@heroicons/react/24/outline";
import { useId, useRef } from "react";

interface Props {
  readonly locale: MessageLocale;
  readonly compact?: boolean;
}

export default function TranslationNotice({ locale, compact = false }: Props) {
  const title = useId();
  const warning = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  if (locale === "en-US" || locale === "en-GB") return null;
  const heading = t(locale, "languageNotice.title");
  const badge = t(locale, "languageSelector.betaBadge");
  return (
    <Popover className="tw-flex tw-shrink-0 tw-justify-center">
      {({ close }) => (
        <>
          <PopoverButton
            type="button"
            ref={trigger}
            data-translation-notice=""
            aria-label={
              compact || heading.toLowerCase().includes(badge.toLowerCase())
                ? heading
                : `${badge} · ${heading}`
            }
            className="tw-inline-flex tw-min-h-11 tw-min-w-11 tw-items-center tw-justify-center tw-gap-1.5 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-text-iron-400 hover:tw-bg-iron-900 hover:tw-text-iron-100 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          >
            <LanguageIcon
              aria-hidden="true"
              className="tw-size-[18px] tw-shrink-0"
            />
            {!compact && (
              <span className="tw-text-xs tw-font-medium">{badge}</span>
            )}
          </PopoverButton>
          <PopoverPanel
            anchor={{ to: "bottom end", gap: 4, padding: 12 }}
            focus
            role="dialog"
            aria-labelledby={title}
            aria-describedby={warning}
            lang={locale}
            className="tailwind-scope tw-z-[1200] tw-w-80 tw-max-w-[calc(100vw-24px)] tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-4 tw-text-iron-50 tw-shadow-xl [overflow-wrap:anywhere]"
          >
            <div className="tw-flex tw-items-center tw-gap-2">
              <LanguageIcon
                aria-hidden="true"
                className="tw-size-5 tw-shrink-0 tw-text-iron-300"
              />
              <h2
                id={title}
                className="tw-m-0 tw-min-w-0 tw-flex-1 tw-text-base tw-font-semibold"
              >
                {heading}
              </h2>
              <button
                type="button"
                aria-label={t(locale, "singleDrop.close")}
                onClick={() => close()}
                className="tw-flex tw-size-11 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-text-iron-300 hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
              >
                <XMarkIcon aria-hidden="true" className="tw-size-5" />
              </button>
            </div>
            <p
              id={warning}
              className="tw-m-0 tw-mb-3 tw-mt-1 tw-text-sm tw-leading-6 tw-text-iron-200"
            >
              {t(locale, "languageNotice.warning")}
            </p>
            <button
              type="button"
              className="tw-min-h-11 tw-w-full tw-rounded-lg tw-border-0 tw-bg-iron-800 tw-px-3 tw-py-2 tw-text-sm tw-font-semibold tw-text-iron-50 hover:tw-bg-iron-700 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
              onClick={() => {
                // The trigger disappears in English. Return to the persistent header control.
                const target = trigger.current
                  ?.closest("header, [data-primary-sidebar]")
                  ?.querySelector<HTMLElement>(
                    'a[href="/"], button:not([disabled]):not([data-translation-notice])'
                  );
                close(target ?? undefined);
                setLanguagePreference("en-US");
              }}
            >
              {t(locale, "languageNotice.english")}
            </button>
          </PopoverPanel>
        </>
      )}
    </Popover>
  );
}
