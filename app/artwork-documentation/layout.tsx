import type { ReactNode } from "react";
import type { Metadata } from "next";
import ArtworkDocumentationRegion from "./ArtworkDocumentationRegion";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";

export function generateMetadata(): Metadata {
  return {
    ...getAppMetadata({
      title: t(DEFAULT_LOCALE, "artworkDocumentation.title"),
      description: t(DEFAULT_LOCALE, "artworkDocumentation.intro"),
    }),
    robots: { index: false, follow: false, nocache: true },
    referrer: "no-referrer",
  };
}

export default function ArtworkDocumentationLayout({
  children,
}: {
  readonly children: ReactNode;
}) {
  return <ArtworkDocumentationRegion>{children}</ArtworkDocumentationRegion>;
}
