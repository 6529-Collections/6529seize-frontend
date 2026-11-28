"use client";

import { useQuery } from "@tanstack/react-query";
import { parseEther, type Address } from "viem";

import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/stream-sepolia";
import { getStreamInstance } from "@/lib/stream/instances";
import { readEditionHolders, readRoyalty, readRoyaltyVault } from "@/lib/stream/money";

import { formatCount, formatEth, formatShare } from "./format";
import { CARD, LABEL } from "./OneOfOnePanel";
import { StreamIdentity } from "./StreamIdentity";

const KEY = [QueryKey.STREAM_SEPOLIA, getStreamInstance().name] as const;
/** The sale price the royalty quote is shown for. */
const QUOTE_PRICE = parseEther("1");

function Row({ term, children }: { readonly term: string; readonly children: React.ReactNode }) {
  return (
    <div className="tw-contents">
      <dt className="tw-text-iron-500">{term}</dt>
      <dd className="tw-m-0 tw-min-w-0 tw-text-iron-100">{children}</dd>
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
  const network = vault.split?.payees.find((payee) => payee !== seller) ?? null;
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
          </Row>
        </>
      ) : null}
    </>
  );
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
