"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import CopyChecksumButton from "./CopyChecksumButton";

export default function ValidatorCopyButton({
  value,
  label,
}: {
  readonly value: string;
  readonly label: string;
}) {
  const locale = useBrowserLocale();
  const text =
    locale === DEFAULT_LOCALE
      ? undefined
      : {
          copy: t(locale, "common.copy"),
          copied: t(locale, "common.copied"),
          subject: label,
        };
  return <CopyChecksumButton value={value} label={label} text={text} />;
}
