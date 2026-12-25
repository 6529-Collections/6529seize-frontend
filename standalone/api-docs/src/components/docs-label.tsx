"use client";

import { useSyncExternalStore } from "react";
import labels from "@/i18n/docs.json";
import { subscribeToLanguageChanges } from "@/i18n/languagePreference";
import { DEFAULT_LOCALE, getBrowserLocale } from "@/i18n/locales";

type DocsKey = keyof (typeof labels)[typeof DEFAULT_LOCALE];

export function DocsLabel({ name }: Readonly<{ name: DocsKey }>) {
  const locale = useSyncExternalStore(
    subscribeToLanguageChanges,
    getBrowserLocale,
    () => DEFAULT_LOCALE
  );
  const translation = labels[locale][name];
  return (
    <span lang={translation ? locale : DEFAULT_LOCALE}>
      {translation ?? labels[DEFAULT_LOCALE][name]}
    </span>
  );
}
