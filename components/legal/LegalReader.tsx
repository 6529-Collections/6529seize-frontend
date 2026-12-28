"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { textDirection } from "@/i18n/direction";
import { DEFAULT_LOCALE, type MessageLocale } from "@/i18n/locales";
import { getMessageLocale, t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/legal-reader";
import { useMemo, useState } from "react";

const controlKeys = [
  "legal.reader.notice",
  "legal.reader.showEnglish",
  "legal.reader.showTranslation",
] as const;

function slots(value: string) {
  return (value.match(/\{\w+\}/g) ?? []).sort().join("|");
}

function hasReadingCopy(browser: MessageLocale, keys: readonly MessageKey[]) {
  if (browser === DEFAULT_LOCALE || browser === "en-GB") return false;
  return [...controlKeys, ...keys].every((key) => {
    if (getMessageLocale(browser, key) !== browser) return false;
    const reading = t(browser, key);
    return (
      reading.trim() !== "" && slots(reading) === slots(t(DEFAULT_LOCALE, key))
    );
  });
}

export function useLegalView(keys: readonly MessageKey[]) {
  const browser = useBrowserLocale();
  const [chosen, setChosen] = useState<MessageLocale>(DEFAULT_LOCALE);
  const available = useMemo(
    () => hasReadingCopy(browser, keys),
    [browser, keys]
  );
  const translated = available && chosen === browser;
  const locale = translated ? browser : DEFAULT_LOCALE;
  const toggle = () => setChosen(translated ? DEFAULT_LOCALE : browser);
  return {
    browser,
    available,
    locale,
    translated,
    toggle,
    documentDirection: textDirection(locale),
    controlDirection: textDirection(browser),
  };
}

export function LegalReader({
  view,
}: {
  readonly view: ReturnType<typeof useLegalView>;
}) {
  if (!view.available) return null;
  return (
    <div
      data-testid="legal-reader"
      lang={view.browser}
      dir={view.controlDirection}
      className="tw-my-3 tw-flex tw-flex-wrap tw-items-center tw-gap-x-4 tw-gap-y-2"
    >
      <button
        type="button"
        onClick={view.toggle}
        className="tw-min-h-11 tw-max-w-full tw-break-words tw-rounded-lg tw-border tw-border-solid tw-border-iron-500 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-left tw-text-sm tw-font-semibold tw-text-iron-100 hover:tw-bg-iron-800 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
      >
        {view.translated
          ? t(view.browser, "legal.reader.showEnglish")
          : t(view.browser, "legal.reader.showTranslation")}
      </button>
      <output className="tw-min-w-0 tw-break-words tw-text-sm tw-leading-6 tw-text-iron-200">
        {view.translated ? t(view.browser, "legal.reader.notice") : null}
      </output>
    </div>
  );
}
