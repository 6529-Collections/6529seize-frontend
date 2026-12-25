import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import StreamAboutContent from "./StreamAboutContent";

export default function StreamAboutPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  return <StreamAboutContent />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.about.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.about.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
