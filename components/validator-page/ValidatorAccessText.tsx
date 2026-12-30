"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/validator-files";
const labels = {
  wrong: "validator.access.wrong",
  wait: "validator.access.wait",
  eyebrow: "validator.access.eyebrow",
  intro: "validator.access.intro",
  password: "validator.access.password",
  open: "validator.access.open",
  duration: "validator.access.duration",
} as const;
export default function ValidatorAccessText({
  label,
}: {
  readonly label: keyof typeof labels;
}) {
  const locale = useBrowserLocale();
  const key = labels[label];
  return <span lang={getMessageLocale(locale, key)}>{t(locale, key)}</span>;
}
