"use client";

import Link from "next/link";

import { formatCount, formatDuration, formatEth } from "@/components/stream-sepolia/format";
import { useStreamArtistName } from "@/components/stream-sepolia/StreamIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";
import type { StreamSaleCard as SaleCard } from "@/lib/stream-server/wire";

import { StreamArt } from "./StreamArt";

/** The list a work page was opened from, so its back link returns there. */
export type StreamListFrom = "works" | "editions";

export function streamWorkHref(work: { readonly token: string; readonly tokenId: string }, from?: StreamListFrom): string {
  const href = `/stream/works/${work.token}/${work.tokenId}`;
  return from ? `${href}?from=${from}` : href;
}

export function saleTitle(sale: SaleCard, locale: SupportedLocale): string {
  return sale.title ?? t(locale, "streamSepolia.work.untitled", { id: sale.tokenId });
}

/** The sale in a few words: the bid or price, and the time left while it is live. */
export function saleStatus(sale: SaleCard, now: number, locale: SupportedLocale): { amount: string; left: string | null } {
  const amount = formatEth(BigInt(sale.bid ?? "0"), locale);
  if (sale.phase === "live") {
    const seconds = Number(sale.endTime) - now;
    return {
      amount: sale.bid ? t(locale, "stream.status.liveBid", { amount }) : t(locale, "stream.status.liveNoBid"),
      left: seconds > 0 ? t(locale, "stream.status.left", { left: formatDuration(seconds, locale) }) : null,
    };
  }
  // No bid: a 6529 Stream work goes to the museum vault; an Independent work stays with its sale contract.
  if (sale.phase === "unsold") {
    return { amount: t(locale, sale.curated ? "stream.status.museum" : "stream.status.unsoldAgain"), left: null };
  }
  return {
    amount: t(locale, sale.phase === "sold" ? "stream.status.sold" : "stream.status.won", { amount }),
    left: null,
  };
}

function editionLine(edition: NonNullable<SaleCard["edition"]>, locale: SupportedLocale): string {
  const price = formatEth(BigInt(edition.price), locale);
  return edition.count === "1"
    ? t(locale, "streamSepolia.card.editionsOne", { price })
    : t(locale, "streamSepolia.card.editions", { count: formatCount(BigInt(edition.count), locale), price });
}

/** One work in a grid, in the look of The Memes cards. */
export function StreamSaleCard({
  sale,
  now,
  wide = false,
  status: statusOverride,
  from,
}: {
  readonly sale: SaleCard;
  readonly now: number;
  /** A status line in place of the 1/1's (the editions list shows the edition sale's). */
  readonly status?: { readonly amount: string; readonly left: string | null } | undefined;
  /** The list this card sits in, passed to the work page for its back link. */
  readonly from?: StreamListFrom | undefined;
  /** The art beside the text from the small breakpoint up, for a shelf with one card. */
  readonly wide?: boolean;
}) {
  const locale = useBrowserLocale();
  const title = saleTitle(sale, locale);
  const artist = useStreamArtistName(sale.artist, sale.artistName);
  const status = statusOverride ?? saleStatus(sale, now, locale);
  return (
    <li className="tw-flex tw-min-w-0">
      <Link
        href={streamWorkHref(sale, from)}
        className={`tw-group tw-flex tw-w-full tw-min-w-0 tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-950 tw-text-iron-100 tw-no-underline tw-transition tw-duration-200 hover:tw-border-white/20 hover:tw-bg-iron-900/50 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 focus-visible:tw-ring-offset-2 focus-visible:tw-ring-offset-[#0D0D0F] motion-reduce:tw-transition-none${
          wide ? " sm:tw-grid sm:tw-grid-cols-2 sm:tw-items-center" : ""
        }`}
      >
        <StreamArt src={sale.art} title={title} work={sale} />
        <div className={`tw-flex tw-min-w-0 tw-flex-1 tw-flex-col tw-gap-0.5 tw-px-3 tw-pb-4 tw-pt-3 md:tw-px-4${wide ? " sm:tw-px-6 sm:tw-py-6" : ""}`}>
          <p className="tw-m-0 tw-truncate tw-text-sm tw-font-semibold tw-text-iron-50 group-hover:tw-text-white md:tw-text-base">
            {title}
          </p>
          {artist ? (
            <p className="tw-m-0 tw-truncate tw-text-sm tw-text-iron-300">{t(locale, "streamSepolia.card.by", { name: artist })}</p>
          ) : null}
          {sale.curated ? null : (
            <p className="tw-m-0 tw-text-xs tw-text-iron-500">{t(locale, "streamSepolia.product.independent")}</p>
          )}
          <p className="tw-m-0 tw-mt-1 tw-text-sm tw-tabular-nums tw-text-iron-200">
            {status.left ? `${status.amount} · ${status.left}` : status.amount}
          </p>
          {sale.edition && !statusOverride ? (
            <p className="tw-m-0 tw-text-xs tw-tabular-nums tw-text-iron-500">{editionLine(sale.edition, locale)}</p>
          ) : null}
        </div>
      </Link>
    </li>
  );
}
