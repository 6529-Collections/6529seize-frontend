"use client";

import type { ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";

export default function ArtworkDocumentationRegion({
  children,
}: {
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  return (
    <section
      lang={locale}
      aria-label={t(locale, "artworkDocumentation.title")}
      className="tw-mx-auto tw-w-full tw-max-w-7xl tw-px-5 tw-pb-20 tw-pt-8 tw-text-iron-100 sm:tw-px-10 sm:tw-pt-12"
      style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif" }}
    >
      {children}
    </section>
  );
}
