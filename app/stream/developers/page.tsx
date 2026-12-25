import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getAppMetadata } from "@/components/providers/metadata";
import { publicEnv } from "@/config/env";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { groupStreamContracts } from "@/lib/stream/contractGroups";
import { getStreamInstance } from "@/lib/stream/instances";
import StreamDevelopersContent from "./StreamDevelopersContent";

/**
 * /stream/developers: the current Sepolia instance's contracts (Etherscan and
 * Sourcify), the contracts and SDK source, and the test tools. Everything is
 * read from the instance config, so a new instance needs no change here.
 */
export default function StreamDevelopersPage() {
  if (publicEnv.STREAM_ENABLED !== true) notFound();
  const instance = getStreamInstance();
  const groups = groupStreamContracts(instance.sdk.addresses);
  return (
    <StreamDevelopersContent
      groups={groups}
      instance={{
        name: instance.name,
        sourceCommit: instance.sourceCommit,
        recordCommit: instance.recordCommit ?? instance.sourceCommit,
        record: instance.record,
        startBlock: instance.startBlock.toString(),
      }}
    />
  );
}

export function generateMetadata(): Metadata {
  return getAppMetadata(
    {
      title: t(DEFAULT_LOCALE, "stream.dev.metaTitle"),
      description: t(DEFAULT_LOCALE, "stream.dev.metaDescription"),
    },
    { robots: { index: false, follow: false } }
  );
}
