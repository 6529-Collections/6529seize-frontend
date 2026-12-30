"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type { Address } from "viem";

import { EditionPanel } from "@/components/stream-sepolia/EditionPanel";
import { formatClock, formatCount, formatEth } from "@/components/stream-sepolia/format";
import { CARD, LABEL, OneOfOnePanel } from "@/components/stream-sepolia/OneOfOnePanel";
import { StreamArtist, StreamIdentity } from "@/components/stream-sepolia/StreamIdentity";
import { StreamLoading } from "@/components/stream-sepolia/StreamLoading";
import { WorkFacts } from "@/components/stream-sepolia/WorkFacts";
import { ServerChainClockProvider, useNow } from "@/components/stream-sepolia/useStreamData";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t, tRich } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream";
import "@/i18n/namespaces/stream-sepolia";
import {
  getStreamInstance,
  isInstanceName,
  olderInstanceOfToken,
  switchStreamInstance,
} from "@/lib/stream/instances";
import { STREAM_TOOLS_BASE } from "@/lib/stream/paths";
import { AUCTION_STATE, EDITION_STATUS } from "@/lib/stream/state";

import { StreamApiMessage } from "./StreamApiMessage";
import { StreamArt } from "./StreamArt";
import type { StreamListFrom } from "./StreamSaleCard";
import { StreamApiError, useStreamWork, type StreamWork } from "./useStreamApi";

const LINK =
  "tw-font-medium tw-text-primary-300 tw-underline tw-decoration-primary-400/50 tw-underline-offset-4 hover:tw-text-primary-400";

/**
 * The bid and settle buttons send to the instance this browser chose on the
 * developer pages. When that is not the one this page shows, say so and offer
 * the switch instead of the buttons.
 */
function InstanceNotice({ instance }: { readonly instance: string }) {
  const locale = useBrowserLocale();
  const chosen = getStreamInstance().name;
  return (
    <div className={CARD}>
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(locale, "stream.instance.other", { chosen, current: instance })}
      </p>
      {isInstanceName(instance) ? (
        <div className="tw-mt-3">
          <Button variant="secondary" size="md" onClick={() => switchStreamInstance(instance)}>
            {t(locale, "stream.instance.switch", { current: instance })}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * A link to a work of a replaced test instance. These pages read the current instance
 * only, so say where the work is and offer the way there: the developer pages, switched
 * to that instance.
 */
function OlderInstanceWork({
  instance,
  token,
  tokenId,
}: {
  readonly instance: Parameters<typeof switchStreamInstance>[0];
  readonly token: string;
  readonly tokenId: string;
}) {
  const locale = useBrowserLocale();
  const path = `${STREAM_TOOLS_BASE}/work/${encodeURIComponent(token)}/${encodeURIComponent(tokenId)}`;
  return (
    <div className={CARD}>
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(locale, "stream.instance.olderWork", { name: instance })}
      </p>
      <div className="tw-mt-3">
        <Button variant="secondary" size="md" onClick={() => switchStreamInstance(instance, path)}>
          {t(locale, "stream.instance.olderWorkOpen", { name: instance })}
        </Button>
      </div>
    </div>
  );
}

function Fact({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <div className="tw-flex tw-items-baseline tw-justify-between tw-gap-4 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-py-2.5 first:tw-border-t-0 first:tw-pt-0">
      <dt className="tw-shrink-0 tw-text-sm tw-text-iron-400">{label}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-right tw-text-sm tw-text-iron-100">{children}</dd>
    </div>
  );
}

function editionFact(work: StreamWork, locale: SupportedLocale): string | null {
  const edition = work.edition;
  if (!edition) return null;
  // While bids are still coming in, the clearing price is only a projection.
  if (edition.sale.status === EDITION_STATUS.OPEN) return t(locale, "stream.facts.editionsOpen");
  if (edition.clearing && edition.clearing.count > 0n) {
    const price = formatEth(edition.clearing.price, locale);
    return edition.clearing.count === 1n
      ? t(locale, "streamSepolia.card.editionsOne", { price })
      : t(locale, "streamSepolia.card.editions", { count: formatCount(edition.clearing.count, locale), price });
  }
  return null;
}

/** The short facts: who made it, its editions, when the sale ends, and the way to every on-chain fact. */
function Facts({ work }: { readonly work: StreamWork }) {
  const locale = useBrowserLocale();
  const now = useNow();
  const endTime = work.oneOfOne.auction.endTime;
  const editions = editionFact(work, locale);
  // The edition sale closes after the 1/1; late bids can move its close, never past the backstop.
  const editionClose = work.edition?.endTimes.endTime ?? 0n;
  const editionLatest = work.edition?.endTimes.backstop ?? 0n;
  return (
    <section aria-labelledby="stream-facts" className={CARD}>
      <h2 id="stream-facts" className={LABEL}>
        {t(locale, "stream.facts.title")}
      </h2>
      <dl className="tw-m-0 tw-mt-3">
        <Fact label={t(locale, "stream.facts.artist")}>
          {work.work.artistName ? <span className="tw-mr-2 tw-font-semibold">{work.work.artistName}</span> : null}
          <StreamIdentity address={work.work.artist} />
        </Fact>
        {editions ? <Fact label={t(locale, "stream.facts.editions")}>{editions}</Fact> : null}
        {endTime > 0n ? (
          <Fact label={t(locale, Number(endTime) > now ? "stream.facts.saleEnds" : "stream.facts.saleEnded")}>
            <span className="tw-tabular-nums">{formatClock(endTime, locale)}</span>
          </Fact>
        ) : null}
        {editionClose > 0n ? (
          <Fact label={t(locale, Number(editionClose) > now ? "stream.facts.editionsClose" : "stream.facts.editionsClosed")}>
            <span className="tw-tabular-nums">{formatClock(editionClose, locale)}</span>
            {Number(editionClose) > now && editionLatest > editionClose ? (
              <span className="tw-mt-0.5 tw-block tw-text-xs tw-text-iron-500">
                {t(locale, "stream.facts.latestClose", { latest: formatClock(editionLatest, locale) })}
              </span>
            ) : null}
          </Fact>
        ) : null}
      </dl>
    </section>
  );
}

const ALL_FACTS_ID = "stream-all-facts";

/**
 * Every on-chain fact about the work, in a disclosure at the foot of the page.
 * It reads the chain only once opened (directly, or by the facts card's link
 * to its anchor), so the page itself stays on the server's cached reads.
 */
function AllFacts({ work }: { readonly work: StreamWork }) {
  const locale = useBrowserLocale();
  // The work renders only after its client-side read, so the hash is known here.
  const [open, setOpen] = useState(() => globalThis.location.hash === `#${ALL_FACTS_ID}`);
  useEffect(() => {
    const follow = () => {
      if (globalThis.location.hash === `#${ALL_FACTS_ID}`) setOpen(true);
    };
    globalThis.addEventListener("hashchange", follow);
    return () => globalThis.removeEventListener("hashchange", follow);
  }, []);
  return (
    <details
      id={ALL_FACTS_ID}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className={`${CARD} tw-mt-8`}
    >
      <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold tw-text-iron-100">{t(locale, "stream.facts.allFacts")}</summary>
      {open ? (
        <div className="tw-mt-4">
          <WorkFacts
            token={work.work.token as Address}
            tokenId={BigInt(work.work.tokenId)}
            firstStartTx={work.oneOfOne.firstStartTx}
            curated={work.work.curated}
            editionsToken={work.edition?.editionsToken ?? null}
            embedded
          />
        </div>
      ) : null}
    </details>
  );
}

/** The browser title once the work is read; the server's metadata names no work. */
function DocumentTitle({ text }: { readonly text: string }) {
  useEffect(() => {
    document.title = text;
  }, [text]);
  return null;
}

/** Where the back link goes, and what it says. */
const BACK: Record<StreamListFrom | "home", { readonly href: string; readonly label: MessageKey }> = {
  home: { href: "/stream", label: "streamSepolia.product.stream" },
  works: { href: "/stream/works", label: "stream.works.title" },
  editions: { href: "/stream/editions", label: "stream.editions.title" },
};

function WorkBody({ work, from }: { readonly work: StreamWork; readonly from?: StreamListFrom | undefined }) {
  const back = BACK[from ?? "home"];
  const locale = useBrowserLocale();
  const { curated } = work.work;
  const title = work.work.title ?? t(locale, "streamSepolia.work.untitled", { id: work.work.tokenId });
  const product = t(locale, curated ? "streamSepolia.product.stream" : "streamSepolia.product.independent");
  const sameInstance = getStreamInstance().name === work.instance;
  return (
    <div>
      <DocumentTitle text={t(locale, "stream.meta.workNamed", { title })} />
      <nav aria-label={t(locale, "stream.nav.label")} className="tw-mb-4 tw-text-sm">
        <Link href={back.href} className={LINK}>
          <span aria-hidden="true">← </span>
          {t(locale, back.label)}
        </Link>
      </nav>
      <div className="tw-grid tw-gap-8 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:tw-gap-10">
        <StreamArt src={work.work.art} title={title} size="large" work={sameInstance ? work.work : undefined} />
        <div className="tw-flex tw-min-w-0 tw-flex-col tw-gap-5">
          <header>
            <p className={LABEL}>{t(locale, "streamSepolia.work.eyebrow", { product, id: work.work.tokenId })}</p>
            <h1 className="tw-m-0 tw-mt-1 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
              {title}
            </h1>
            <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
              {tRich(locale, "streamSepolia.work.by", {
                artist: <StreamArtist key="artist" address={work.work.artist} recordName={work.work.artistName} />,
              })}
            </p>
            {work.work.description ? (
              <p className="tw-m-0 tw-mt-3 tw-whitespace-pre-line tw-text-sm tw-leading-6 tw-text-iron-300">{work.work.description}</p>
            ) : null}
          </header>
          {sameInstance ? (
            <OneOfOnePanel
              detail={work.oneOfOne}
              independent={!curated}
              owner={work.work.owner as Address | null}
              bidTimes={work.bidTimes}
            />
          ) : (
            <InstanceNotice instance={work.instance} />
          )}
          <Facts work={work} />
        </div>
      </div>
      {work.edition && sameInstance ? (
        <p className="tw-m-0 tw-mb-[-1rem] tw-mt-8 tw-text-sm tw-text-iron-400">
          {t(locale, "stream.work.singlePrice")}{" "}
          <Link href="/stream/about" className={LINK}>
            {t(locale, "stream.home.howItWorks")}
          </Link>
        </p>
      ) : null}
      {work.edition && sameInstance ? (
        <EditionPanel
          detail={work.edition}
          masterOpen={work.oneOfOne.auction.state === AUCTION_STATE.ACTIVE}
          productLabel={t(locale, curated ? "streamSepolia.product.streamEditions" : "streamSepolia.product.independentEditions")}
          showWhy={false}
        />
      ) : null}
      <AllFacts work={work} />
    </div>
  );
}

/** /stream/works/[token]/[tokenId]: the art large, one bid box, the bids, and the short facts. */
export function StreamWorkView({
  token,
  tokenId,
  from,
}: {
  readonly token: string;
  readonly tokenId: string;
  /** The list the work was opened from; its back link returns there. */
  readonly from?: StreamListFrom | undefined;
}) {
  const work = useStreamWork(token, tokenId);
  // Arriving from a card, start at the top of the work (unless a link names a part of the page).
  useEffect(() => {
    if (!globalThis.location.hash) globalThis.scrollTo({ top: 0 });
  }, [token, tokenId]);
  const missing = work.error instanceof StreamApiError && work.error.status === 404;
  const madeOn = missing ? olderInstanceOfToken(token) : null;
  let body;
  if (work.data) body = <WorkBody work={work.data} from={from} />;
  else if (work.isPending) body = <StreamLoading onRetry={() => void work.refetch()} />;
  else if (madeOn) body = <OlderInstanceWork instance={madeOn} token={token} tokenId={tokenId} />;
  else body = <StreamApiMessage error={work.error} onRetry={() => void work.refetch()} />;
  return <ServerChainClockProvider chainNow={work.data?.chainNow}>{body}</ServerChainClockProvider>;
}
