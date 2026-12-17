"use client";

import { readEscrow, readMyVaultShares } from "@/lib/stream/money";
import { editionAuctionAbi, packageRegistryAbi, splitLedgerAbi } from "@/lib/stream/abis";
import { artistIdFor } from "@/lib/stream/accounts";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import type { Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { MessageKey } from "@/i18n/messages/en-US.complete";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { getStreamClient } from "@/lib/stream/client";
import { refundRoute } from "@/lib/stream/refundRoute";
import { getStreamInstance } from "@/lib/stream/instances";
import { CURRENCY_ETH, ZERO_HASH } from "@6529-collections/stream-sdk";
import { decodeStreamMint } from "@/lib/stream/item";
import { readMyActivity, type MyEditionBid, type MyOneOfOneBid } from "@/lib/stream/activity";
import type { SaleSummary } from "@/lib/stream/reads";
import { AUCTION_STATE, isZeroAddress, sameAddress } from "@/lib/stream/state";
import { findMyReleases, revokeReleaseRequest } from "@/lib/stream/release";
import { readStartPreview } from "@/lib/stream/startFile";
import { streamTx } from "@/lib/stream/streamTx";

import { formatClock, formatCount, formatEth, formatShare, shortAddress } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { STREAM_BASE, workHref } from "./StreamNav";
import { SignRelease } from "./WorkMoney";
import { AccountPanel } from "./AccountPanel";
import { TxAction } from "./TxAction";
import { useNow, usePendingStarts } from "./useStreamData";
import { WorkTitle } from "./WorkTitle";
import { useStreamWallet, WalletGate } from "./WalletGate";
import { ConsentRequests, PendingPackages } from "./PendingPackages";
import { StreamLoading } from "./StreamLoading";

const LINK = "tw-text-iron-100 tw-underline tw-decoration-white/20 tw-underline-offset-4 hover:tw-text-white";
const ROW =
  "tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-py-3 tw-text-sm";
const DETAIL = "tw-basis-full tw-text-xs tw-text-iron-400";

type CurrentBid = Extract<MyOneOfOneBid, { readonly previousRound: null }>;

function isRunning(bid: CurrentBid, now: number): boolean {
  return bid.state === AUCTION_STATE.ACTIVE && Number(bid.endTime) > now;
}

function bidState(bid: CurrentBid, now: number, locale: SupportedLocale): { text: string; tone: string } {
  if (isRunning(bid, now)) {
    return bid.leading
      ? { text: t(locale, "streamSepolia.me.leading"), tone: "tw-text-emerald-400" }
      : { text: t(locale, "streamSepolia.me.outbid"), tone: "tw-text-amber-300" };
  }
  if (bid.leading) {
    return bid.state === AUCTION_STATE.SETTLED
      ? { text: t(locale, "streamSepolia.me.won"), tone: "tw-text-emerald-400" }
      : { text: t(locale, "streamSepolia.me.wonUnsettled"), tone: "tw-text-emerald-400" };
  }
  return { text: t(locale, "streamSepolia.me.lost"), tone: "tw-text-iron-500" };
}

function workStatus(sale: SaleSummary, locale: SupportedLocale, now: number): string {
  // Sold means a buyer: an unsold sale can keep a withdrawn bid as its reserve.
  let base: string;
  if (sale.state !== AUCTION_STATE.SETTLED) {
    // An ended sale waits for anyone to finish it; it is no longer on sale.
    base = t(locale, BigInt(now) >= sale.endTime ? "streamSepolia.card.ended" : "streamSepolia.me.onSale");
  }
  else if (isZeroAddress(sale.bidder)) base = t(locale, "streamSepolia.card.unsold");
  else base = t(locale, "streamSepolia.card.sold", { amount: formatEth(sale.bid, locale) });
  if (!sale.edition) return base;
  const price = formatEth(sale.edition.price, locale);
  const editions =
    sale.edition.count === 1n
      ? t(locale, "streamSepolia.card.editionsOne", { price })
      : t(locale, "streamSepolia.card.editions", { count: formatCount(sale.edition.count, locale), price });
  return `${base} · ${editions}`;
}

function Section({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section className={CARD} aria-label={title}>
      <h2 className={LABEL}>{title}</h2>
      <ul className="tw-m-0 tw-mt-2 tw-list-none tw-p-0">{children}</ul>
    </section>
  );
}

function OneOfOneRow({ bid, now }: { readonly bid: MyOneOfOneBid; readonly now: number }) {
  const locale = useBrowserLocale();
  const state = bid.previousRound === null
    ? bidState(bid, now, locale)
    : { text: t(locale, "streamSepolia.me.earlierRound", { round: formatCount(bid.previousRound, locale) }), tone: "tw-text-iron-400" };
  // A prior credit may already have been withdrawn or expired. Only the balance below is available.
  const cameBack = bid.previousRound !== null || !bid.leading;
  return (
    <li className={ROW}>
      <Link href={workHref(bid)} className={LINK}>
        <WorkTitle token={bid.token} tokenId={bid.tokenId} />
      </Link>
      <span className="tw-tabular-nums tw-text-iron-300">
        {t(locale, "streamSepolia.me.yourHighest", { amount: formatEth(bid.highest, locale) })}
        {" · "}
        <span className={`tw-font-semibold ${state.tone}`}>{state.text}</span>
      </span>
      {cameBack ? <span className={DETAIL}>{t(locale, "streamSepolia.me.bidCameBack")}</span> : null}
    </li>
  );
}

function EditionDetail({ bid, viewer }: { readonly bid: MyEditionBid; readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const { claimHash } = bid;
  const receipt = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "edition-claim", claimHash],
    enabled: claimHash !== null && (bid.refund ?? 0n) > 0n,
    queryFn: () => claimHash ? getStreamClient().getTransactionReceipt({ hash: claimHash }) : null,
    staleTime: Infinity,
    retry: false,
  });
  const won = formatCount(bid.unitsWon ?? 0n, locale);
  const refund = formatEth(bid.refund ?? 0n, locale);
  if (bid.claimed) {
    if (bid.refund === 0n) return t(locale, "streamSepolia.me.edNoRefund", { won });
    const route = receipt.data && refundRoute(receipt.data, bid, viewer);
    if (route?.kind === "credit") return t(locale, "streamSepolia.me.edCredit", { won, refund });
    if (route?.kind === "direct") {
      return t(locale, "streamSepolia.me.edPaid", { won, refund, recipient: shortAddress(route.recipient) });
    }
    return t(locale, "streamSepolia.me.edClaimed", { won, refund });
  }
  if (bid.final) return t(locale, "streamSepolia.me.edToClaim", { won, refund });
  return t(locale, "streamSepolia.me.edLive", { won, count: formatCount(bid.quantity, locale) });
}

function EditionRow({ bid, viewer }: { readonly bid: MyEditionBid; readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const won = formatCount(bid.unitsWon ?? 0n, locale);
  const refund = formatEth(bid.refund ?? 0n, locale);
  return (
    <li className={ROW}>
      <Link href={workHref({ token: bid.master, tokenId: bid.tokenId })} className={LINK}>
        <WorkTitle token={bid.master} tokenId={bid.tokenId} />
      </Link>
      <span className="tw-tabular-nums tw-text-iron-300">
        {t(locale, "streamSepolia.ed.bidRow", {
          count: formatCount(bid.quantity, locale),
          price: formatEth(bid.priceEach, locale),
        })}
      </span>
      <span className={DETAIL}><EditionDetail bid={bid} viewer={viewer} /></span>
      {bid.final && !bid.claimed ? (
        <div className="tw-basis-full">
          <TxAction
            label={t(locale, "streamSepolia.ed.claim")}
            doneText={t(locale, "streamSepolia.ed.claimDone", { won, refund })}
            request={() =>
              streamTx({
                address: bid.auction,
                abi: editionAuctionAbi,
                functionName: "claimBid",
                args: [bid.saleId, bid.bidId, viewer],
              })
            }
          />
        </div>
      ) : null}
    </li>
  );
}

/**
 * What the revenue escrow holds for this wallet: payments a sale could not
 * deliver (a wallet that refused ETH), credited so the sale still settled.
 * Shown only when something is held.
 */
function EscrowLine({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const escrow = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "escrow", viewer.toLowerCase()],
    queryFn: () => readEscrow(viewer),
    refetchInterval: 60_000,
  });
  if (!escrow.data || escrow.data.owed === 0n) return null;
  return (
    <section className={CARD} aria-label={t(locale, "streamSepolia.me.escrow")}>
      <h2 className={LABEL}>{t(locale, "streamSepolia.me.escrow")}</h2>
      <p className="tw-m-0 tw-mt-2 tw-text-3xl tw-font-semibold tw-tabular-nums tw-text-iron-50">
        {formatEth(escrow.data.owed, locale)} ETH
      </p>
      <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.me.escrowHelp")}</p>
    </section>
  );
}

/**
 * Every share of sale proceeds this wallet can take out itself: one row per
 * vault (a work by one artist, or a work with collaborators), each released at
 * its own payee index. Shown only to the wallet the share is paid to.
 */
function VaultShares({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const shares = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "vaultShares", viewer.toLowerCase()],
    queryFn: () => readMyVaultShares(viewer),
    refetchInterval: 60_000,
  });
  if (!shares.data || shares.data.length === 0) return null;
  return (
    <Section title={t(locale, "streamSepolia.me.payouts")}>
      {shares.data.map((share) => (
        <li key={`${share.vault}-${share.index}`} className="tw-flex tw-flex-col tw-gap-2 tw-py-3">
          <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-2">
            <span className="tw-text-sm tw-text-iron-200">
              {share.works.map((work, index) => (
                <span key={`${work.token}-${work.tokenId}`}>
                  {index > 0 ? ", " : null}
                  <Link href={workHref(work)} className={LINK}>
                    <WorkTitle token={work.token} tokenId={work.tokenId} />
                  </Link>
                </span>
              ))}
              <span className="tw-text-iron-500"> · {t(locale, "streamSepolia.me.yourShare", { percent: formatShare(share.percent, locale) })}</span>
            </span>
            <span className="tw-text-lg tw-font-semibold tw-tabular-nums tw-text-iron-50">{formatEth(share.releasable, locale)} ETH</span>
          </div>
          <p className="tw-m-0 tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.me.takenOut", { amount: formatEth(share.released, locale) })}</p>
          {share.paused ? (
            <p className="tw-m-0 tw-text-xs tw-font-semibold tw-text-amber-300">
              {t(locale, share.paused === "changing" ? "streamSepolia.money.pausedChanging" : "streamSepolia.money.pausedFrozen")}
            </p>
          ) : null}
          <TxAction
            label={t(locale, "streamSepolia.me.release")}
            doneText={t(locale, "streamSepolia.refund.done", { amount: formatEth(share.releasable, locale) })}
            disabled={share.releasable === 0n || share.paused !== null}
            request={() =>
              streamTx({
                address: getStreamInstance().addresses.splitLedger,
                abi: splitLedgerAbi,
                functionName: "release",
                args: [[...share.payees], ZERO_HASH, CURRENCY_ETH, BigInt(share.index)],
              })
            }
          />
          {share.releasable > 0n && !share.paused && getStreamInstance().signedReleases ? (
            <details className="tw-text-sm">
              <summary className="tw-cursor-pointer tw-text-iron-300">{t(locale, "streamSepolia.money.letAnotherSend")}</summary>
              <div className="tw-mt-2">
                <SignRelease payees={share.payees} index={share.index} recipient={viewer} />
              </div>
            </details>
          ) : null}
        </li>
      ))}
    </Section>
  );
}

/** A waiting work's title, read from its stored record (checked against its hash). */
function StartTitle({ start }: { readonly start: Parameters<typeof readStartPreview>[0] & { readonly itemHash: string } }) {
  const locale = useBrowserLocale();
  const preview = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "packagePreview", start.itemHash],
    queryFn: () => readStartPreview(start),
    staleTime: Infinity,
  });
  return <>{preview.data?.title ?? t(locale, "streamSepolia.start.untitled")}</>;
}

/**
 * Releases this wallet signed that anyone can still send: what each pays, to
 * whom, until when, and a way to withdraw one (spends its nonce).
 */
function MyReleases({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const releases = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, getStreamInstance().name, "myReleases", viewer.toLowerCase()],
    queryFn: () => findMyReleases(viewer),
    refetchInterval: 60_000,
  });
  if (!releases.data || (releases.data.releases.length === 0 && !releases.data.cut)) return null;
  return (
    <Section title={t(locale, "streamSepolia.money.myReleases")}>
      {releases.data.cut ? (
        <li className="tw-py-3 tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.money.releasesCut")}</li>
      ) : null}
      {releases.data.releases.map((release) => (
        <li key={release.authorization.nonce.toString()} className="tw-flex tw-flex-col tw-gap-2 tw-py-3">
          <span className="tw-text-sm tw-text-iron-200">
            {t(locale, "streamSepolia.money.myReleaseRow", {
              amount: formatEth(release.releasable, locale),
              recipient: shortAddress(release.authorization.recipient),
              time: formatClock(release.authorization.deadline, locale),
            })}
          </span>
          <TxAction
            variant="secondary"
            label={t(locale, "streamSepolia.money.withdrawRelease")}
            doneText={t(locale, "streamSepolia.money.withdrawReleaseDone")}
            request={() => streamTx(revokeReleaseRequest(release.authorization.nonce))}
          />
        </li>
      ))}
    </Section>
  );
}

/**
 * The artist's own curated works waiting for anyone to start them: each can be
 * withdrawn (PackageRegistry.revokeMove spends the signed start's nonce), after
 * which nobody can start it with that signature.
 */
function MyWaitingStarts({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const pending = usePendingStarts();
  const mine = (pending.data ?? []).filter(
    (start) => start.kind === "curated" && start.item.parties[0] !== undefined && sameAddress(start.item.parties[0].account, viewer)
  );
  if (mine.length === 0) return null;
  return (
    <Section title={t(locale, "streamSepolia.me.waitingStarts")}>
      {mine.map((start) => (
        <li key={start.itemHash} className="tw-flex tw-flex-col tw-gap-2 tw-py-3">
          <Link href={STREAM_BASE} className={LINK}>
            <StartTitle start={start} />
          </Link>
          <span className="tw-text-xs tw-text-iron-400">{t(locale, "streamSepolia.me.waitingStart")}</span>
          <TxAction
            variant="secondary"
            label={t(locale, "streamSepolia.me.withdrawStart")}
            description={t(locale, "streamSepolia.me.withdrawStartHelp")}
            doneText={t(locale, "streamSepolia.me.withdrawStartDone")}
            request={async () => {
              const mint = decodeStreamMint(start.request);
              if (!mint) return null;
              return streamTx({
                address: getStreamInstance().addresses.packageRegistry,
                abi: packageRegistryAbi,
                functionName: "revokeMove",
                args: [await artistIdFor(viewer), mint.nonce],
              });
            }}
          />
        </li>
      ))}
    </Section>
  );
}

function ActivityBody({ viewer }: { readonly viewer: Address }) {
  const locale = useBrowserLocale();
  const now = useNow();
  const activity = useQuery({
    queryKey: [QueryKey.STREAM_SEPOLIA, "activity", viewer.toLowerCase()],
    queryFn: () => readMyActivity(viewer),
    refetchInterval: 30_000,
  });
  if (activity.isLoading) {
    return <StreamLoading onRetry={() => void activity.refetch()} />;
  }
  if (!activity.data) {
    return <p role="alert" className="tw-text-sm tw-text-red">{t(locale, "streamSepolia.loadError")}</p>;
  }
  const { oneOfOneBids, historyPending, oneOfOneCredit, editionBids, works } = activity.data;
  const hasBids = oneOfOneBids.length > 0 || historyPending || oneOfOneCredit > 0n;
  const empty = !hasBids && editionBids.length + works.length === 0;
  return (
    <div className="tw-flex tw-flex-col tw-gap-5">
      {empty ? <p className="tw-m-0 tw-text-sm tw-text-iron-400">{t(locale, "streamSepolia.me.empty")}</p> : null}
      <PendingPackages viewer={viewer} />
      <ConsentRequests viewer={viewer} />
      <AccountPanel viewer={viewer} />
      <MyReleases viewer={viewer} />
      <MyWaitingStarts viewer={viewer} />
      <EscrowLine viewer={viewer} />
      {hasBids ? (
        <Section title={t(locale, "streamSepolia.me.oneBids")}>
          {historyPending ? <li className={ROW}>{t(locale, "streamSepolia.me.bidHistoryPending")}</li> : null}
          {oneOfOneBids.map((bid) => (
            <OneOfOneRow key={`${bid.saleId}-${bid.previousRound ?? "current"}`} bid={bid} now={now} />
          ))}
          <li className={ROW}>
            <span className="tw-text-xs tw-text-iron-400">
              {oneOfOneCredit > 0n
                ? t(locale, "streamSepolia.me.creditWaiting", { amount: formatEth(oneOfOneCredit, locale) })
                : t(locale, "streamSepolia.me.refundsWithdrawn")}
            </span>
          </li>
        </Section>
      ) : null}
      {editionBids.length > 0 ? (
        <Section title={t(locale, "streamSepolia.me.editionBids")}>
          {editionBids.map((bid) => (
            <EditionRow key={`${bid.auction}-${bid.saleId}-${bid.bidId}`} bid={bid} viewer={viewer} />
          ))}
        </Section>
      ) : null}
      {works.length > 0 ? (
        <Section title={t(locale, "streamSepolia.me.works")}>
          {works.map((sale) => (
            <li key={sale.saleId.toString()} className={ROW}>
              <Link href={workHref(sale)} className={LINK}>
                <WorkTitle token={sale.token} tokenId={sale.tokenId} />
              </Link>
              <span className="tw-tabular-nums tw-text-iron-300">{workStatus(sale, locale, now)}</span>
            </li>
          ))}
        </Section>
      ) : null}
      <VaultShares viewer={viewer} />
    </div>
  );
}

/** What the page holds, shown before a wallet is connected. */
function ActivityIntro() {
  const locale = useBrowserLocale();
  const items: [MessageKey, MessageKey][] = [
    ["streamSepolia.me.introBidsTitle", "streamSepolia.me.introBids"],
    ["streamSepolia.me.introWorksTitle", "streamSepolia.me.introWorks"],
    ["streamSepolia.me.introProceedsTitle", "streamSepolia.me.introProceeds"],
  ];
  return (
    <div className="tw-grid tw-gap-4 md:tw-grid-cols-3">
      {items.map(([title, text]) => (
        <section key={title} className={CARD}>
          <h2 className="tw-m-0 tw-text-base tw-font-semibold tw-text-iron-50">{t(locale, title)}</h2>
          <p className="tw-m-0 tw-mt-1 tw-text-sm tw-text-iron-400">{t(locale, text)}</p>
        </section>
      ))}
    </div>
  );
}

export function MyActivity() {
  const locale = useBrowserLocale();
  const wallet = useStreamWallet();
  return (
    <div className="tw-flex tw-flex-col tw-gap-6">
      <h1 className="tw-m-0 tw-text-3xl tw-font-semibold tw-text-iron-50">{t(locale, "streamSepolia.me.title")}</h1>
      {wallet.address ? (
        <div className="tw-max-w-4xl">
          <ActivityBody viewer={wallet.address} />
        </div>
      ) : (
        <>
          <ActivityIntro />
          <WalletGate reason={t(locale, "streamSepolia.me.connect")}>{null}</WalletGate>
        </>
      )}
    </div>
  );
}
