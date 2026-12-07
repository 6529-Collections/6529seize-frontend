"use client";

import { type ReactNode, useId } from "react";
import { formatEther, getAddress } from "viem";
import { resolveCollectContractIdentity } from "@/components/collect/collect-contract-identity";
import { getAddressEtherscanLink } from "@/helpers/Helpers";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-market";
import {
  formatDate,
  formatDecimalString,
  formatPercent,
  formatTime,
} from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { MarketTrade } from "@/lib/desktop/wallet-market/check";

/*
 * Shared pieces of the browser page's trade views (purchases, cancels,
 * approvals, listings and offers): amounts, addresses, terms and boxes.
 */

export type Locale = ReturnType<typeof useBrowserLocale>;
export type Buy = Extract<MarketTrade, { readonly action: "buy" }>;
export type Cancel = Extract<MarketTrade, { readonly action: "cancel" }>;
export type Order = Extract<MarketTrade, { readonly action: "list" | "offer" }>;
export type Approval = Extract<MarketTrade, { readonly action: "approve" }>;
export type Accept = Extract<MarketTrade, { readonly action: "accept" }>;

export const MAINNET = 1;

export const CHECK_BUTTON_CLASS =
  "tw-min-h-11 tw-self-start tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-4 tw-py-2 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
const LINK_CLASS =
  "tw-block tw-break-all tw-font-mono tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
export const TERMS_CLASS =
  "tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm";

export const amountText = (locale: Locale, wei: bigint): string =>
  formatDecimalString(locale, formatEther(wei));

export const when = (locale: Locale, seconds: bigint): string => {
  const ms = Number(seconds) * 1000;
  return `${formatDate(locale, ms)} ${formatTime(locale, ms)}`;
};

/** The collection's display name from the market's own list. */
export const collectionName = (address: string): string =>
  resolveCollectContractIdentity(MAINNET, address, "nft").name ?? address;

/** "{collection} #{tokenId}" values, and copies when there is more than one. */
export const itemValues = (
  locale: Locale,
  trade: Exclude<MarketTrade, Approval>
): Record<string, string> => ({
  collection: collectionName(trade.collection.address),
  tokenId: trade.tokenId.toString(),
  quantity: formatDecimalString(locale, trade.quantity.toString()),
});

export function AddressLink({ address }: { readonly address: string }) {
  const checksummed = getAddress(address);
  return (
    <a
      href={getAddressEtherscanLink(MAINNET, checksummed)}
      target="_blank"
      rel="noopener noreferrer"
      className={LINK_CLASS}
    >
      {checksummed}
    </a>
  );
}

export function Term({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div>
      <dt className="tw-text-iron-400">{label}</dt>
      {children}
    </div>
  );
}

/** The marketplace contract and the network, for every trade. */
export function ContractTerms({
  locale,
  to,
  networkFee = true,
}: {
  readonly locale: Locale;
  readonly to: string;
  /** False for a signature, which costs no gas. */
  readonly networkFee?: boolean;
}) {
  return (
    <>
      <Term label={t(locale, "browserConnector.market.exchange")}>
        <dd className="tw-m-0">
          {resolveCollectContractIdentity(MAINNET, to, "exchange").name ?? ""}
          <AddressLink address={to} />
        </dd>
      </Term>
      <Term label={t(locale, "browserConnector.tx.network")}>
        <dd className="tw-m-0">
          {t(locale, "browserConnector.tx.network.mainnet")}
        </dd>
      </Term>
      {networkFee && (
        <Term label={t(locale, "browserConnector.market.networkFee")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.networkFee.wallet")}
          </dd>
        </Term>
      )}
    </>
  );
}

/** A fee line: the amount, its share of the price and its recipient in full. */
function feeText(
  locale: Locale,
  trade: Buy | Order | Accept,
  recipient: string,
  amountWei: bigint
): string {
  const named = resolveCollectContractIdentity(MAINNET, recipient, "fee").name;
  const address = getAddress(recipient);
  return t(locale, "browserConnector.market.fee", {
    amount: amountText(locale, amountWei),
    currency: trade.currency.symbol,
    percent: formatPercent(
      locale,
      Number((amountWei * 1_000_000n) / trade.totalWei) / 1_000_000,
      2
    ),
    recipient: named
      ? t(locale, "browserConnector.market.fee.named", { name: named, address })
      : t(locale, "browserConnector.market.fee.unknown", { address }),
  });
}

/** Every fee in the price, or "None". */
export function FeeLines({
  locale,
  trade,
}: {
  readonly locale: Locale;
  readonly trade: Buy | Order | Accept;
}) {
  if (trade.fees.length === 0) {
    return (
      <dd className="tw-m-0">
        {t(locale, "browserConnector.market.fees.none")}
      </dd>
    );
  }
  return (
    <>
      {trade.fees.map((fee, index) => (
        // Fees have no ids; their signed position identifies them.
        <dd key={`fee-${index}`} className="tw-m-0 tw-break-all">
          {feeText(locale, trade, fee.recipient, fee.amountWei)}
        </dd>
      ))}
    </>
  );
}

/** A confirmation box in the warning style. */
export function ConfirmBox({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/60 tw-bg-amber-950/40 tw-p-3 tw-text-amber-100">
      <label
        htmlFor={id}
        className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-font-semibold"
      >
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          className="tw-size-5"
        />
        {label}
      </label>
    </div>
  );
}
