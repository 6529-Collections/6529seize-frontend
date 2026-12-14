import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { StreamWorksView } from "@/components/stream/StreamWorksView";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";

/** /stream/works: every 6529 Stream work, newest first. */
export default function StreamWorksPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  return <StreamWorksView />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.works.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.works.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
