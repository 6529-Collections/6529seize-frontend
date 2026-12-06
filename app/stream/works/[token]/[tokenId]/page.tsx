import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isAddress } from "viem";

import { getAppMetadata } from "@/components/providers/metadata";
import { StreamWorkView } from "@/components/stream/StreamWorkView";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";

interface StreamWorkPageProps {
  readonly params: Promise<{ readonly token: string; readonly tokenId: string }>;
  readonly searchParams: Promise<{ readonly from?: string | string[] }>;
}

/** A 6529 Stream work: /stream/works/<token contract>/<token ID>. */
export default async function StreamWorkPage({ params, searchParams }: StreamWorkPageProps) {
  const { token, tokenId } = await params;
  // The list the visitor came from, for the back link; anything else returns to /stream.
  const { from } = await searchParams;
  const list = from === "works" || from === "editions" ? from : undefined;
  if (publicEnv.STREAM_ENABLED !== true || !isAddress(token) || !/^\d{1,78}$/.test(tokenId)) {
    notFound();
  }
  return <StreamWorkView token={token} tokenId={tokenId} from={list} />;
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.meta.work"),
      description: t(DEFAULT_LOCALE, "stream.meta.description"),
    },
    { robots: { index: false, follow: false } }
  );
}
