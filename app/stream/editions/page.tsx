import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { StreamEditionsView } from "@/components/stream/StreamEditionsView";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";

/** /stream/editions: every 6529 Stream work sold with editions, newest first. */
export default function StreamEditionsPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  return <StreamEditionsView />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.editions.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.editions.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
