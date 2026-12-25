"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";

export default function EmmaPlansDescription() {
  const locale = useBrowserLocale();
  return t(locale, "emma.plansDescription");
}
