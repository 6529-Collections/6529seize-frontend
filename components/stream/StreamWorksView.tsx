"use client";

import Link from "next/link";

import { StreamLoading } from "@/components/stream-sepolia/StreamLoading";
import { ServerChainClockProvider, useNow } from "@/components/stream-sepolia/useStreamData";
import { THE_MEMES_GRID_CLASS_NAME } from "@/components/the-memes/theMemesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";
import type { StreamWorksResponse } from "@/lib/stream-server/wire";

import { StreamApiMessage } from "./StreamApiMessage";
import { StreamSaleCard } from "./StreamSaleCard";
import { useStreamWorks } from "./useStreamApi";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";

function WorksGrid({ data }: { readonly data: StreamWorksResponse }) {
  const locale = useBrowserLocale();
  const now = useNow();
  if (data.works.length === 0) {
    return <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "stream.works.empty")}</p>;
  }
  return (
    <ul className={`tw-m-0 tw-list-none tw-p-0 ${THE_MEMES_GRID_CLASS_NAME}`}>
      {data.works.map((sale) => (
        <StreamSaleCard key={`${sale.token}:${sale.tokenId}`} sale={sale} now={now} from="works" />
      ))}
    </ul>
  );
}

/** /stream/works: every work once, newest first, with its state on the card. */
export function StreamWorksView() {
  const locale = useBrowserLocale();
  const works = useStreamWorks();
  let body;
  if (works.data) body = <WorksGrid data={works.data} />;
  else if (works.isPending) body = <StreamLoading onRetry={() => void works.refetch()} />;
  else body = <StreamApiMessage error={works.error} onRetry={() => void works.refetch()} />;
  return (
    <ServerChainClockProvider chainNow={works.data?.chainNow}>
      <nav aria-label={t(locale, "stream.nav.label")} className="tw-mb-4 tw-text-sm">
        <Link href="/stream" className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, "streamSepolia.product.stream")}
        </Link>
      </nav>
      <h1 className="tw-m-0 tw-mb-2 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-2xl md:tw-text-3xl">
        {t(locale, "stream.works.title")}
      </h1>
      <p className="tw-m-0 tw-mb-6 tw-max-w-2xl tw-text-sm tw-text-iron-400">{t(locale, "stream.works.intro")}</p>
      {body}
    </ServerChainClockProvider>
  );
}
