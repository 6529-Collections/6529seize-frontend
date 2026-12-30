"use client";

import { useQuery } from "@tanstack/react-query";
import { Fragment, useEffect } from "react";
import { isAddress, type Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { isListedIndependent } from "@/lib/stream/independent";
import { getStreamInstance } from "@/lib/stream/instances";
import { ITEM_KIND } from "@6529-collections/stream-sdk";
import { AUCTION_STATE, sameAddress } from "@/lib/stream/state";

import { EditionPanel, OpenEdition } from "./EditionPanel";
import { LinkArt } from "./LinkArt";
import { PublishRecord } from "./PublishRecord";
import { RecordEditor } from "./RecordEditor";
import { WorkFacts } from "./WorkFacts";
import { StreamIdentity } from "./StreamIdentity";
import { OneOfOnePanel } from "./OneOfOnePanel";
import { useEdition, useOneOfOne, useWorkMeta } from "./useStreamData";
import { WorkArt } from "./WorkArt";
import { StreamLoading } from "./StreamLoading";

const LABEL =
  "tw-m-0 tw-text-[11px] tw-font-semibold tw-uppercase tw-tracking-wider tw-text-iron-500";

export function WorkPage({ token, tokenId }: { readonly token: string; readonly tokenId: string }) {
  const locale = useBrowserLocale();
  if (!isAddress(token) || !/^\d{1,78}$/.test(tokenId)) {
    return <p className="tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.work.notFound")}</p>;
  }
  if (sameAddress(token, getStreamInstance().addresses.stream)) return <WorkBody token={token} tokenId={BigInt(tokenId)} />;
  return <ListedOnly token={token} tokenId={BigInt(tokenId)} />;
}

/**
 * Any other contract is shown only while its Independent Stream listing is
 * active: an unlisted contract could answer with its own title and art "by"
 * a real artist, presented as checked facts.
 */
function ListedOnly({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const listed = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "listed", token.toLowerCase()],
    queryFn: () => isListedIndependent(token),
    staleTime: 60_000,
  });
  if (listed.isLoading) return <StreamLoading onRetry={() => void listed.refetch()} />;
  if (listed.data !== true) {
    return (
      <p role="alert" className="tw-text-sm tw-text-iron-300">
        {listed.error ? t(locale, "streamSepolia.loadError") : t(locale, "streamSepolia.work.notListed")}
      </p>
    );
  }
  return <WorkBody token={token} tokenId={tokenId} />;
}

function WorkBody({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const curated = sameAddress(token, getStreamInstance().addresses.stream);
  const meta = useWorkMeta(token, tokenId);
  const oneOfOne = useOneOfOne(token, tokenId);
  const isMaster = meta.data?.kind === ITEM_KIND.EDITION_MASTER;
  const edition = useEdition(token, tokenId);

  if (meta.isLoading || oneOfOne.isLoading) {
    return (
      <StreamLoading
        onRetry={() => {
          void meta.refetch();
          void oneOfOne.refetch();
        }}
      />
    );
  }
  // A failed refresh keeps showing the last good data.
  if (!meta.data || !oneOfOne.data) {
    return (
      <p role="alert" className="tw-text-sm tw-text-red">
        {t(locale, "streamSepolia.work.notFound")}
      </p>
    );
  }
  const title =
    meta.data.name ?? t(locale, "streamSepolia.work.untitled", { id: tokenId.toString() });
  const artist = meta.data.artistWallet;
  const productLabel = curated
    ? t(locale, "streamSepolia.product.stream")
    : t(locale, "streamSepolia.product.independent");
  const editionLabel = curated
    ? t(locale, "streamSepolia.product.streamEditions")
    : t(locale, "streamSepolia.product.independentEditions");
  const masterOpen = oneOfOne.data.auction.state === AUCTION_STATE.ACTIVE;
  // The edition sale is not open yet and can be: make it the next action.
  const openable = !!edition.data && edition.data.sale.status === 0 && isMaster && masterOpen;
  const showEditions =
    edition.data && (edition.data.sale.status !== 0 || (isMaster && masterOpen));

  return (
    <div>
      <DocumentTitle text={t(locale, "streamSepolia.meta.workNamed", { title })} />
      <div className="tw-grid tw-gap-8 lg:tw-grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:tw-gap-10">
        <WorkArt
          token={token}
          tokenId={tokenId}
          firstStartTx={oneOfOne.data.firstStartTx}
          curated={curated}
          title={title}
          size="large"
        />
        <div className="tw-flex tw-flex-col tw-gap-5">
          <div>
            <p className={LABEL}>
              {t(locale, "streamSepolia.work.eyebrow", { product: productLabel, id: tokenId.toString() })}
            </p>
            <h1 className="tw-m-0 tw-mt-1 tw-text-2xl tw-font-semibold tw-leading-tight tw-tracking-tight tw-text-iron-50 sm:tw-text-3xl">
              {title}
            </h1>
            <p className="tw-m-0 tw-mt-2 tw-text-sm tw-text-iron-400">
              {tRich(locale, "streamSepolia.work.by", {
                artist: (
                  <Fragment key="artist">
                    {meta.data.artistName ? (
                      <>
                        <span className="tw-font-semibold tw-text-iron-100">{meta.data.artistName}</span>
                        <span className="tw-text-xs tw-text-iron-500"> {t(locale, "streamSepolia.work.nameInRecord")} · </span>
                      </>
                    ) : null}
                    <StreamIdentity address={artist} />
                  </Fragment>
                ),
              })}
            </p>
            {meta.data.description ? (
              <p className="tw-m-0 tw-mt-3 tw-text-sm tw-leading-6 tw-text-iron-300">{meta.data.description}</p>
            ) : null}
          </div>
          {openable && edition.data ? (
            <OpenEdition
              detail={edition.data}
              token={token}
              tokenId={tokenId}
              firstStartTx={oneOfOne.data.firstStartTx}
              curated={curated}
            />
          ) : null}
          <OneOfOnePanel detail={oneOfOne.data} independent={!curated} owner={meta.data.owner} />
          <PublishRecord token={token} tokenId={tokenId} firstStartTx={oneOfOne.data.firstStartTx} curated={curated} />
          <LinkArt token={token} tokenId={tokenId} />
          <RecordEditor token={token} tokenId={tokenId} />
        </div>
      </div>
      <WorkFacts token={token} tokenId={tokenId} firstStartTx={oneOfOne.data.firstStartTx} curated={curated} editionsToken={edition.data?.editionsToken ?? null} />
      {showEditions && edition.data ? (
        <EditionPanel
          detail={edition.data}
          masterOpen={masterOpen}
          productLabel={editionLabel}
        />
      ) : null}
    </div>
  );
}

/**
 * The browser title once the work is read: its title and the site's. The server's
 * metadata cannot name the work without reading the chain, so it gives a generic
 * title until this runs.
 */
function DocumentTitle({ text }: { readonly text: string }) {
  useEffect(() => {
    document.title = text;
  }, [text]);
  return null;
}
