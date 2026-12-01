"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { parseEther, type Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import "@/i18n/namespaces/stream-sepolia-money";
import { getStreamInstance } from "@/lib/stream/instances";
import { splitLedgerAbi } from "@/lib/stream/abis";
import { CURRENCY_ETH, ZERO_HASH, type PackageItem } from "@/lib/stream/item";
import { readEditionHolders, readRoyalty, readRoyaltyVault } from "@/lib/stream/money";
import { findSignedReleases, releaseSignedRequest, signReleaseAuthorization, type ReleaseHolder } from "@/lib/stream/release";
import { streamTx } from "@/lib/stream/streamTx";

import { formatCount, formatEth, formatShare } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StepRunner, type Step } from "./StepRunner";
import { StreamIdentity } from "./StreamIdentity";
import { TxAction } from "./TxAction";
import { WalletGate } from "./WalletGate";

type Payee = PackageItem["payees"][number];

const KEY = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name] as const;
/** The sale price the royalty quote is shown for. */
const QUOTE_PRICE = parseEther("1");

function Row({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-mb-2 tw-min-w-0 tw-break-words tw-text-iron-100 sm:tw-mb-0">{children}</dd>
    </div>
  );
}

function pct(value: number, locale: ReturnType<typeof useBrowserLocale>): string {
  return formatShare(value, locale);
}

/**
 * Where royalties go, as rows for the Money card: the ERC-2981 quote on a
 * 1 ETH resale and the royalty vault's split between the network and the
 * seller vault, with what waits to move on to the seller vault.
 */
export function RoyaltyRows({ token, tokenId }: { readonly token: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const royalty = useQuery({
    queryKey: [...KEY, "royalty", token.toLowerCase(), tokenId.toString()],
    queryFn: async () => {
      const [quote, vault] = await Promise.all([readRoyalty(token, tokenId, QUOTE_PRICE), readRoyaltyVault(token, tokenId)]);
      return { quote, vault };
    },
    staleTime: 60_000,
  });
  if (!royalty.data) return null;
  const { quote, vault } = royalty.data;
  const seller = vault.sellerShare;
  // By index: react-query's structural sharing can give the same payee two different objects.
  const network = seller ? (vault.split?.payees.find((payee) => payee.index !== seller.index) ?? null) : null;
  return (
    <>
      <Row term={t(locale, "streamSepolia.money.quote")}>
        {t(locale, "streamSepolia.money.quoteValue", { amount: formatEth(quote.amount, locale) })}
      </Row>
      {seller && network ? (
        <>
          <Row term={t(locale, "streamSepolia.money.royaltySplit")}>
            {t(locale, "streamSepolia.money.royaltySplitValue", {
              network: pct(network.percent, locale),
              seller: pct(seller.percent, locale),
            })}
          </Row>
          <Row term={t(locale, "streamSepolia.money.royaltyWaiting")}>
            {t(locale, "streamSepolia.money.eth", { amount: formatEth(seller.releasable, locale) })}
            {seller.releasable > 0n && vault.split ? (
              <span className="tw-mt-2 tw-block">
                <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
                  <TxAction
                    label={t(locale, "streamSepolia.money.collectRoyalties")}
                    description={t(locale, "streamSepolia.money.collectRoyaltiesHelp")}
                    doneText={t(locale, "streamSepolia.money.collectRoyaltiesDone", { amount: formatEth(seller.releasable, locale) })}
                    request={() =>
                      // The royalty vault's release of the seller vault's part; anyone may send it.
                      streamTx({
                        address: getStreamInstance().addresses.splitLedger,
                        abi: splitLedgerAbi,
                        functionName: "release",
                        args: [vault.split!.payees.map((payee) => payee.listed), ZERO_HASH, CURRENCY_ETH, BigInt(seller.index)],
                      })
                    }
                  />
                </WalletGate>
              </span>
            ) : null}
          </Row>
        </>
      ) : null}
    </>
  );
}

/**
 * Releases a payee signed for anyone to send (SplitLedger.releaseWithAuthorization),
 * as rows for the Money card: who is paid, where the money goes, and how much.
 * Each was checked: vault, signature, signer, nonce and deadline.
 */
export function SignedReleaseRows({ payees }: { readonly payees: readonly Payee[] }) {
  const locale = useBrowserLocale();
  const releases = useQuery({
    queryKey: [...KEY, "signedReleases", payees.map((payee) => `${payee.artistId}:${payee.account}:${payee.share}`).join("|")],
    queryFn: () => findSignedReleases(payees),
    refetchInterval: 60_000,
  });
  if (!releases.data || releases.data.length === 0) return null;
  return (
    <>
      {releases.data.map((release) => (
        <Row key={`${release.authorization.account}-${release.authorization.nonce}`} term={t(locale, "streamSepolia.money.signedRelease")}>
          <span className="tw-block">
            {t(locale, "streamSepolia.money.signedReleaseValue", { amount: formatEth(release.releasable, locale) })}{" "}
            <StreamIdentity address={release.authorization.recipient} />
          </span>
          <span className="tw-block tw-text-xs tw-text-iron-400">
            {t(locale, "streamSepolia.money.signedBy")} <StreamIdentity address={release.authorization.account} />
          </span>
          <span className="tw-mt-2 tw-block">
            <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
              <TxAction
                label={t(locale, "streamSepolia.money.sendRelease")}
                description={t(locale, "streamSepolia.money.sendReleaseHelp")}
                doneText={t(locale, "streamSepolia.money.sendReleaseDone", { amount: formatEth(release.releasable, locale) })}
                request={() => streamTx(releaseSignedRequest(release))}
              />
            </WalletGate>
          </span>
        </Row>
      ))}
    </>
  );
}

/**
 * A payee paid at a fixed address (a collaborator) can be paid out by anyone:
 * the money goes to that address, the caller pays only the fee.
 */
export function ReleaseToPayee({ payees, index, amount }: { readonly payees: readonly Payee[]; readonly index: number; readonly amount: bigint }) {
  const locale = useBrowserLocale();
  return (
    <span className="tw-mt-2 tw-block">
      <WalletGate reason={t(locale, "streamSepolia.one.connectToAct")}>
        <TxAction
          label={t(locale, "streamSepolia.money.releaseToPayee")}
          description={t(locale, "streamSepolia.money.releaseToPayeeHelp")}
          doneText={t(locale, "streamSepolia.money.releaseToPayeeDone", { amount: formatEth(amount, locale) })}
          request={() =>
            streamTx({
              address: getStreamInstance().addresses.splitLedger,
              abi: splitLedgerAbi,
              functionName: "release",
              args: [[...payees], ZERO_HASH, CURRENCY_ETH, BigInt(index)],
            })
          }
        />
      </WalletGate>
    </span>
  );
}

/**
 * The wallet a share is paid to signs that anyone may send the whole share to
 * it, and the signature is stored as a public release file. Another wallet (a
 * helper, a relayer) then sends it from the work page and pays the fee.
 */
export function SignRelease({ payees, index, recipient }: { readonly payees: readonly Payee[]; readonly index: number; readonly recipient: Address }) {
  const locale = useBrowserLocale();
  const [context] = useState<ReleaseHolder>(() => ({}));
  const steps: Step<ReleaseHolder>[] = [
    {
      id: "signRelease",
      label: t(locale, "streamSepolia.money.signRelease"),
      help: t(locale, "streamSepolia.money.signReleaseHelp"),
      run: (ctx, io) => signReleaseAuthorization({ payees, index, recipient, io, keep: ctx }),
    },
  ];
  return <StepRunner steps={steps} context={context} startLabel={t(locale, "streamSepolia.money.signReleaseButton")} />;
}

/** For a work with editions: how many are in circulation and who holds them. */
export function EditionHolders({ editionsToken, tokenId }: { readonly editionsToken: Address; readonly tokenId: bigint }) {
  const locale = useBrowserLocale();
  const holders = useQuery({
    queryKey: [...KEY, "editionHolders", editionsToken.toLowerCase(), tokenId.toString()],
    queryFn: () => readEditionHolders(editionsToken, tokenId),
    staleTime: 60_000,
  });
  if (!holders.data || holders.data.supply === 0n) return null;
  const { supply, holders: list } = holders.data;
  return (
    <section className={CARD} aria-labelledby="stream-edition-holders">
      <h3 id="stream-edition-holders" className={`${LABEL} tw-mb-3`}>
        {t(locale, "streamSepolia.money.holdersTitle")}
      </h3>
      <p className="tw-m-0 tw-text-sm tw-text-iron-100">
        {t(locale, "streamSepolia.money.holdersSummary", {
          supply: formatCount(supply, locale),
          holders: formatCount(list.length, locale),
        })}
      </p>
      <ul className="tw-m-0 tw-mt-3 tw-flex tw-list-none tw-flex-col tw-gap-2 tw-p-0 tw-text-sm">
        {list.map((entry) => (
          <li key={entry.holder} className="tw-flex tw-items-center tw-justify-between tw-gap-3">
            <StreamIdentity address={entry.holder} />
            <span className="tw-tabular-nums tw-text-iron-300">{formatCount(entry.count, locale)}</span>
          </li>
        ))}
      </ul>
      <p className="tw-m-0 tw-mt-3 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-3 tw-text-xs tw-text-iron-500">
        {t(locale, "streamSepolia.money.holdersSource")}
      </p>
    </section>
  );
}
