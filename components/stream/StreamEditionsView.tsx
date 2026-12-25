"use client";

import Link from "next/link";

import { formatCount, formatDuration, formatEth } from "@/components/stream-sepolia/format";
import { StreamLoading } from "@/components/stream-sepolia/StreamLoading";
import { ServerChainClockProvider, useNow } from "@/components/stream-sepolia/useStreamData";
import { THE_MEMES_GRID_CLASS_NAME } from "@/components/the-memes/theMemesLayout";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";
import type { StreamEditionCard, StreamEditionsResponse } from "@/lib/stream-server/wire";

import { StreamApiMessage } from "./StreamApiMessage";
import { StreamSaleCard } from "./StreamSaleCard";
import { useStreamEditions } from "./useStreamApi";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";

/** "N editions at P ETH each", or null without a count. */
function resultLine(entry: StreamEditionCard, locale: SupportedLocale): string | null {
  if (!entry.count || !entry.price) return null;
  const price = formatEth(BigInt(entry.price), locale);
  return entry.count === "1"
    ? t(locale, "streamSepolia.ed.resultOne", { price })
    : t(locale, "streamSepolia.ed.result", { count: formatCount(BigInt(entry.count), locale), price });
}

/** The edition sale's state, in the card's status line. */
function editionStatus(entry: StreamEditionCard, now: number, locale: SupportedLocale): { amount: string; left: string | null } {
  const result = resultLine(entry, locale);
  switch (entry.state) {
    case "open": {
      const seconds = Number(entry.closesAt ?? "0") - now;
      return {
        amount: result ? t(locale, "stream.editions.openWith", { result }) : t(locale, "stream.editions.openNoBids"),
        left: seconds > 0 ? t(locale, "stream.status.left", { left: formatDuration(seconds, locale) }) : null,
      };
    }
    case "closed":
      return { amount: t(locale, result ? "stream.editions.closed" : "stream.editions.closedNoBids"), left: null };
    case "finished":
      return { amount: result ?? t(locale, "stream.editions.noneSold"), left: null };
    case "void":
      return { amount: t(locale, "stream.editions.noneSold"), left: null };
    case "notOpened":
      return { amount: t(locale, "stream.editions.notOpened"), left: null };
  }
}

function EditionsGrid({ data }: { readonly data: StreamEditionsResponse }) {
  const locale = useBrowserLocale();
  const now = useNow();
  // An edition sale opens beside a live 1/1; a work whose 1/1 is over without one had none, so it is not listed.
  const shown = data.editions.filter((entry) => entry.state !== "notOpened" || entry.work.phase === "live");
  if (shown.length === 0) {
    return <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "stream.editions.empty")}</p>;
  }
  return (
    <ul className={`tw-m-0 tw-list-none tw-p-0 ${THE_MEMES_GRID_CLASS_NAME}`}>
      {shown.map((entry) => (
        <StreamSaleCard
          key={`${entry.work.token}:${entry.work.tokenId}`}
          sale={entry.work}
          now={now}
          status={editionStatus(entry, now, locale)}
          from="editions"
        />
      ))}
    </ul>
  );
}

/** /stream/editions: every work sold with editions, newest first, with where its edition sale stands. */
export function StreamEditionsView() {
  const locale = useBrowserLocale();
  const editions = useStreamEditions();
  let body;
  if (editions.data) body = <EditionsGrid data={editions.data} />;
  else if (editions.isPending) body = <StreamLoading onRetry={() => void editions.refetch()} />;
  else body = <StreamApiMessage error={editions.error} onRetry={() => void editions.refetch()} />;
  return (
    <ServerChainClockProvider chainNow={editions.data?.chainNow}>
      <nav aria-label={t(locale, "stream.nav.label")} className="tw-mb-4 tw-text-sm">
        <Link href="/stream" className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, "streamSepolia.product.stream")}
        </Link>
      </nav>
      <h1 className="tw-m-0 tw-mb-2 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-2xl md:tw-text-3xl">
        {t(locale, "stream.editions.title")}
      </h1>
      <p className="tw-m-0 tw-mb-6 tw-max-w-2xl tw-text-sm tw-text-iron-400">
        {t(locale, "stream.editions.intro")}{" "}
        <Link href="/stream/about" className={LINK}>
          {t(locale, "stream.home.howItWorks")}
        </Link>
      </p>
      {body}
    </ServerChainClockProvider>
  );
}
