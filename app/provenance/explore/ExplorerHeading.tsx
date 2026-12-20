"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/provenance-explorer";
import { H1 } from "../_components/ui";

export default function ExplorerHeading() {
  const locale = useBrowserLocale();
  return (
    <header className="tw-flex tw-flex-col tw-gap-1">
      <h1 className={H1}>{t(locale, "provenance.explorer.heading")}</h1>
      <p className="tw-m-0 tw-text-sm tw-leading-6 tw-text-iron-300">
        {t(locale, "provenance.explorer.intro")}
      </p>
    </header>
  );
}
