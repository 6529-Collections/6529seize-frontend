"use client";

import { useId, type ReactNode } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";

export default function ArtworkDocumentationRegion({
  children,
}: {
  readonly children: ReactNode;
}) {
  const locale = useBrowserLocale();
  const labelId = useId();
  const titleKey = "artworkDocumentation.title";
  return (
    <section
      aria-labelledby={labelId}
      className="tw-mx-auto tw-w-full tw-max-w-7xl tw-px-5 tw-pb-20 tw-pt-8 tw-text-iron-100 sm:tw-px-10 sm:tw-pt-12"
      style={{ fontFamily: "Helvetica Neue, Helvetica, Arial, sans-serif" }}
    >
      <span id={labelId} hidden lang={getMessageLocale(locale, titleKey)}>
        {t(locale, titleKey)}
      </span>
      {children}
    </section>
  );
}
