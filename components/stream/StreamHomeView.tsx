"use client";

import Link from "next/link";

import NftPurchasingGate from "@/components/common/NftPurchasingGate";
import { StreamLoading } from "@/components/stream-sepolia/StreamLoading";
import { useStreamArtistName } from "@/components/stream-sepolia/StreamIdentity";
import { ServerChainClockProvider, useNow } from "@/components/stream-sepolia/useStreamData";
import { THE_MEMES_GRID_CLASS_NAME } from "@/components/the-memes/theMemesLayout";
import { getButtonClasses } from "@/components/utils/button/buttonStyles";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";
import type { StreamHomeResponse, StreamSaleCard as SaleCard } from "@/lib/stream-server/wire";

import { StreamArt } from "./StreamArt";
import { StreamApiMessage } from "./StreamApiMessage";
import { saleStatus, saleTitle, StreamSaleCard, streamWorkHref } from "./StreamSaleCard";
import { useStreamHome } from "./useStreamApi";

const LABEL = "tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-primary-300";

/** The work shown large: art first, then the bid, the time left and the way in. */
function Hero({ sale, now }: { readonly sale: SaleCard; readonly now: number }) {
  const locale = useBrowserLocale();
  const title = saleTitle(sale, locale);
  const artist = useStreamArtistName(sale.artist, sale.artistName);
  const status = saleStatus(sale, now, locale);
  const href = streamWorkHref(sale);
  const live = sale.phase === "live";
  let label = t(locale, "stream.status.wonLabel");
  if (live) label = t(locale, "streamSepolia.featured.liveLabel");
  else if (sale.phase === "sold") label = t(locale, "streamSepolia.featured.soldLabel");
  else if (sale.phase === "unsold") label = t(locale, "stream.status.unsoldLabel");
  return (
    <section
      aria-labelledby="stream-hero-title"
      className="tw-grid tw-items-center tw-gap-6 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:tw-gap-10"
    >
      <Link href={href} className="tw-block tw-rounded-lg focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400">
        <StreamArt src={sale.art} title={title} size="large" work={sale} />
      </Link>
      <div className="tw-min-w-0">
        <p className={LABEL}>{label}</p>
        <h2 id="stream-hero-title" className="tw-m-0 tw-mt-2 tw-text-2xl tw-font-semibold tw-leading-tight tw-text-iron-50 sm:tw-text-3xl">
          <Link href={href} className="tw-text-inherit tw-no-underline hover:tw-text-white">
            {title}
          </Link>
        </h2>
        {artist ? <p className="tw-m-0 tw-mt-1 tw-text-base tw-text-iron-300">{t(locale, "streamSepolia.card.by", { name: artist })}</p> : null}
        <p className="tw-m-0 tw-mt-6 tw-text-2xl tw-font-semibold tw-tabular-nums tw-text-iron-50 sm:tw-text-3xl">{status.amount}</p>
        {status.left ? <p className="tw-m-0 tw-mt-1 tw-text-base tw-tabular-nums tw-text-iron-300">{status.left}</p> : null}
        <div className="tw-mt-6">
          {live ? (
            <NftPurchasingGate>
              <Link href={href} className={getButtonClasses({ variant: "action", size: "lg", className: "tw-no-underline sm:tw-min-w-40" })}>
                {t(locale, "stream.home.bid")}
              </Link>
            </NftPurchasingGate>
          ) : (
            <Link href={href} className={getButtonClasses({ variant: "secondary", size: "lg", className: "tw-no-underline" })}>
              {t(locale, "stream.home.view")}
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

function Shelf({
  id,
  title,
  intro,
  more,
  sales,
  now,
}: {
  readonly id: string;
  readonly title: string;
  /** Links beside the title, such as "All works". */
  readonly more?: readonly { readonly href: string; readonly label: string }[] | undefined;
  /** One line under the title, saying what the row holds. */
  readonly intro?: string | undefined;
  readonly sales: readonly SaleCard[];
  readonly now: number;
}) {
  if (sales.length === 0) return null;
  // One card alone in a grid leaves a hole beside it, so it lies wide instead.
  const single = sales.length === 1;
  return (
    <section aria-labelledby={id} className="tw-mt-12">
      <div className="tw-mb-4 tw-flex tw-items-baseline tw-justify-between tw-gap-4">
        <h2 id={id} className="tw-m-0 tw-text-lg tw-font-semibold tw-leading-6 tw-text-iron-100">
          {title}
        </h2>
        {more ? (
          <span className="tw-flex tw-gap-4">
            {more.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="tw-text-sm tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400"
              >
                {link.label}
              </Link>
            ))}
          </span>
        ) : null}
      </div>
      {intro ? <p className="tw-m-0 tw-mb-4 tw-mt-[-0.5rem] tw-max-w-2xl tw-text-sm tw-text-iron-400">{intro}</p> : null}
      <ul className={`tw-m-0 tw-list-none tw-p-0 ${single ? "tw-grid tw-max-w-3xl tw-grid-cols-1" : THE_MEMES_GRID_CLASS_NAME}`}>
        {sales.map((sale) => (
          <StreamSaleCard key={`${sale.token}:${sale.tokenId}`} sale={sale} now={now} wide={single} />
        ))}
      </ul>
    </section>
  );
}

function HomeBody({ home }: { readonly home: StreamHomeResponse }) {
  const locale = useBrowserLocale();
  const now = useNow();
  // Nothing on sale: say so first, then show the most recent sale below.
  const nothingLive = home.featured?.phase !== "live" && home.upNext.length === 0;
  return (
    <>
      {nothingLive ? (
        <section aria-labelledby="stream-none-live" className="tw-mb-8 tw-rounded-xl tw-border tw-border-solid tw-border-white/[0.07] tw-bg-iron-950 tw-px-5 tw-py-4">
          <h2 id="stream-none-live" className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100">
            {t(locale, "stream.home.noneLive")}
          </h2>
          <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "stream.home.noneLiveNext")}</p>
        </section>
      ) : null}
      {home.featured ? (
        <Hero sale={home.featured} now={now} />
      ) : (
        <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "stream.home.empty")}</p>
      )}
      <Shelf id="stream-up-next" title={t(locale, "stream.home.upNext")} sales={home.upNext} now={now} />
      <Shelf
        id="stream-recent"
        title={t(locale, "stream.home.recent")}
        more={[
          { href: "/stream/works", label: t(locale, "stream.home.allWorks") },
          { href: "/stream/editions", label: t(locale, "stream.home.allEditions") },
        ]}
        sales={home.recent.filter((sale) => sale.curated)}
        now={now}
      />
      <Shelf
        id="stream-independent"
        title={t(locale, "streamSepolia.product.independent")}
        intro={t(locale, "stream.home.independentIntro")}
        sales={home.recent.filter((sale) => !sale.curated)}
        now={now}
      />
    </>
  );
}

/** /stream: the live auction large, then what is up next, then recent sales. */
export function StreamHomeView() {
  const locale = useBrowserLocale();
  const home = useStreamHome();
  let body;
  if (home.data) body = <HomeBody home={home.data} />;
  else if (home.isPending) body = <StreamLoading onRetry={() => void home.refetch()} />;
  else body = <StreamApiMessage error={home.error} onRetry={() => void home.refetch()} />;
  return (
    <ServerChainClockProvider chainNow={home.data?.chainNow}>
      <h1 className="tw-m-0 tw-mb-2 tw-text-xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-200 sm:tw-text-2xl md:tw-text-3xl">
        {t(locale, "streamSepolia.product.stream")}
      </h1>
      <p className="tw-m-0 tw-mb-6 tw-max-w-2xl tw-text-sm tw-text-iron-400">
        {t(locale, "stream.home.intro")}{" "}
        <Link
          href="/stream/about"
          className="tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400"
        >
          {t(locale, "stream.home.howItWorks")}
        </Link>
      </p>
      {body}
      <p className="tw-m-0 tw-mt-12 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4 tw-text-sm">
        <Link
          href="/stream/developers"
          className="tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400"
        >
          {t(locale, "stream.about.developers")}
        </Link>
      </p>
    </ServerChainClockProvider>
  );
}
