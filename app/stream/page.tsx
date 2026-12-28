import type { Metadata } from "next";

import { getAppMetadata } from "@/components/providers/metadata";
import { StreamHomeView } from "@/components/stream/StreamHomeView";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import StreamPlaceholder from "./StreamPlaceholder";

export default function StreamPage() {
  return publicEnv.STREAM_ENABLED === true ? (
    <StreamHomeView />
  ) : (
    <StreamPlaceholder />
  );
}

export function generateMetadata(): Metadata {
  const testnet = publicEnv.STREAM_ENABLED === true;
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.placeholder.title"),
      description: t(
        DEFAULT_LOCALE,
        testnet
          ? "stream.meta.description"
          : "stream.placeholder.metadataDescription"
      ),
    },
    { robots: { index: false, follow: true } }
  );
}
