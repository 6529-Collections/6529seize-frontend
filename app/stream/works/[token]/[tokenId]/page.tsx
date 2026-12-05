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
}

/** A 6529 Stream work: /stream/works/<token contract>/<token ID>. */
export default async function StreamWorkPage({ params }: StreamWorkPageProps) {
  const { token, tokenId } = await params;
  if (publicEnv.DROP_FORGE_TESTNET !== true || !isAddress(token) || !/^\d{1,78}$/.test(tokenId)) {
    notFound();
  }
  return <StreamWorkView token={token} tokenId={tokenId} />;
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
