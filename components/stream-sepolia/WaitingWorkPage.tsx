"use client";

import { ITEM_KIND } from "@6529-collections/stream-sdk";
import Link from "next/link";
import { Fragment } from "react";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-ipfs";

import { formatSpan } from "./format";
import { StartSale, useStartRuns, type SaleProps } from "./ReadyToStart";
import { StreamIdentity } from "./StreamIdentity";
import { StreamLoading } from "./StreamLoading";
import { STREAM_BASE } from "./StreamNav";
import { usePendingStarts, useSaleTerms, useStartPreview } from "./useStreamData";
import { useStreamWallet, WalletGate } from "./WalletGate";

const LABEL = "tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500";

/**
 * A work its artist approved whose sale nobody has started yet. It has no
 * token, so the page is built from what the chain holds of it: the stored
 * start request (the item and its files), and the record and art those name.
 */
export function WaitingWorkPage({ itemHash }: { readonly itemHash: string }) {
  const locale = useBrowserLocale();
  const pending = usePendingStarts();
  const { runs, retain } = useStartRuns();
  const key = itemHash.toLowerCase();
  const active = runs.get(key);
  if (active) return <WaitingWork key={key} {...active} retain={retain} />;
  if (!/^0x[0-9a-fA-F]{64}$/.test(itemHash)) return <NotWaiting />;
  if (pending.isLoading) return <StreamLoading onRetry={() => void pending.refetch()} />;
  if (!pending.data) {
    return (
      <p role="alert" className="tw-text-sm tw-text-red">
        {t(locale, "streamSepolia.loadError")}
      </p>
    );
  }
  const start = pending.data.find((entry) => entry.itemHash.toLowerCase() === itemHash.toLowerCase());
  return start ? <WaitingWork key={key} start={start} retain={retain} /> : <NotWaiting />;
}

function NotWaiting() {
  const locale = useBrowserLocale();
  return (
    <p className="tw-text-sm tw-text-iron-300">
      {t(locale, "streamSepolia.waiting.gone")}{" "}
      <Link href={STREAM_BASE} className="tw-font-semibold tw-text-iron-50 tw-underline">
        {t(locale, "streamSepolia.waiting.back")}
      </Link>
    </p>
  );
}

function WaitingWork({ start, retain, run }: SaleProps) {
  const locale = useBrowserLocale();
  const preview = useStartPreview(start);
  const terms = useSaleTerms();
  const wallet = useStreamWallet();
  const canSend = !!wallet.address && wallet.onSepolia;
  const title = preview.data?.title ?? t(locale, "streamSepolia.start.untitled");
  const product = t(locale, start.kind === "curated" ? "streamSepolia.product.stream" : "streamSepolia.product.independent");
  const artist = start.item.parties[0]?.account;
  const editions = start.item.kind === ITEM_KIND.EDITION_MASTER;
  return (
    <div className="tw-grid tw-gap-8 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:tw-gap-10">
      <div className="tw-flex tw-aspect-square tw-w-full tw-items-center tw-justify-center tw-overflow-hidden tw-rounded-lg tw-bg-iron-950">
        {preview.data?.image ? (
          // Art is a data URL read from the chain; next/image cannot optimize it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview.data.image} alt={title} className="tw-h-full tw-w-full tw-object-contain" />
        ) : null}
      </div>
      <div className="tw-flex tw-flex-col tw-gap-5">
        <div>
          <p className={LABEL}>{t(locale, "streamSepolia.waiting.eyebrow", { product })}</p>
          <h1 className="tw-m-0 tw-mt-1 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
            {title}
          </h1>
          {artist ? (
            <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
              {tRich(locale, "streamSepolia.work.by", {
                artist: (
                  <Fragment key="artist">
                    <StreamIdentity address={artist} />
                  </Fragment>
                ),
              })}
            </p>
          ) : null}
          {preview.data?.description ? (
            <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-300">{preview.data.description}</p>
          ) : null}
        </div>
        <div className="tw-text-sm tw-text-iron-300">
          <p className="tw-m-0">{t(locale, run?.tokenId === undefined ? "streamSepolia.start.status" : "streamSepolia.start.publish")}</p>
          <p className="tw-m-0 tw-mt-1">
            {t(locale, editions ? "streamSepolia.waiting.withEditions" : "streamSepolia.waiting.oneOfOne")}
          </p>
          {terms.data !== undefined && terms.data.duration > 0 ? (
            <p className="tw-m-0 tw-mt-1 tw-text-iron-400">
              {t(locale, "streamSepolia.saleLength", { duration: formatSpan(terms.data.duration, locale) })}
            </p>
          ) : null}
          {preview.data?.artStored === false && !preview.data.artFromIpfs ? (
            <p className={`tw-m-0 tw-mt-1 ${preview.data.artOffChain ? "tw-text-iron-400" : "tw-text-amber-300"}`}>
              {t(locale, preview.data.artOffChain ? "streamSepolia.waiting.artOffChain" : "streamSepolia.waiting.artMissing")}
            </p>
          ) : null}
        </div>
        {canSend ? <StartSale start={start} retain={retain} run={run} /> : <WalletGate reason={t(locale, "streamSepolia.start.connect")}>{null}</WalletGate>}
      </div>
    </div>
  );
}
