"use client";

import { type ReactNode, useId, useState } from "react";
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
import BrowserWalletTransferRecipient from "./BrowserWalletTransferRecipient";
import { useScopedFlag } from "./requestScopedState";
import {
  callCheckMessage,
  requestKey,
  type TransactionRequest,
  useCallCheck,
  useTooLate,
} from "./useTransactionCallCheck";

type Locale = ReturnType<typeof useBrowserLocale>;

const MAINNET = 1;

const CHECK_BUTTON_CLASS =
  "tw-min-h-11 tw-self-start tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-4 tw-py-2 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
const LINK_CLASS =
  "tw-block tw-break-all tw-font-mono tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";

const amountText = (locale: Locale, wei: bigint): string =>
  formatDecimalString(locale, formatEther(wei));

const when = (locale: Locale, seconds: bigint): string => {
  const ms = Number(seconds) * 1000;
  return `${formatDate(locale, ms)} ${formatTime(locale, ms)}`;
};

/** The collection's display name from the market's own list. */
const collectionName = (address: string): string =>
  resolveCollectContractIdentity(MAINNET, address, "nft").name ?? address;

function AddressLink({ address }: { readonly address: string }) {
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

/** A fee line: the amount, its share of the price and its recipient in full. */
function feeText(
  locale: Locale,
  trade: MarketTrade,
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
      : address,
  });
}

type Window = "open" | "notStarted" | "ended";

/** The listing's window against this page's clock. */
function useListingWindow(trade: MarketTrade): Window {
  const [now] = useState(() => Math.floor(Date.now() / 1000));
  if (BigInt(now) < trade.startTime) return "notStarted";
  if (BigInt(now) >= trade.endTime) return "ended";
  return "open";
}

/**
 * The browser page's view of a purchase 6529 Desktop asks the wallet to
 * send: the item, what this wallet pays, the seller's share and every fee
 * with its recipient, where the item goes, the listing's window, the call
 * check and an explicit confirmation of the price. Everything comes from
 * the checked transaction itself. `children` renders the wallet controls
 * with whether Send may be offered.
 */
export default function BrowserWalletMarketView({
  locale,
  request,
  trade,
  expiresAt,
  children,
}: {
  readonly locale: Locale;
  readonly request: TransactionRequest;
  readonly trade: MarketTrade;
  readonly expiresAt: number;
  /** The wallet controls; `describedBy` names the checks that gate Send. */
  readonly children: (canSend: boolean, describedBy: string) => ReactNode;
}) {
  const [round, setRound] = useState(0);
  const call = useCallCheck(request, round);
  const tooLate = useTooLate(expiresAt);
  const listingWindow = useListingWindow(trade);
  const key = requestKey(request);
  const [confirmed, setConfirmed] = useScopedFlag(key);
  const [recipientConfirmed, setRecipientConfirmed] = useScopedFlag(key);
  const [sendAnyway, setSendAnyway] = useScopedFlag(key);
  const confirmId = useId();
  const recipientId = useId();
  const checksId = useId();
  const toSelf = trade.recipient === request.address.toLowerCase();
  const name = collectionName(trade.collection.address);
  const price = {
    amount: amountText(locale, trade.totalWei),
    currency: trade.currency.symbol,
  };
  const canSend =
    !tooLate &&
    listingWindow === "open" &&
    call.kind !== "checking" &&
    call.kind !== "reverted" &&
    (call.kind !== "unavailable" || sendAnyway) &&
    confirmed &&
    (toSelf || recipientConfirmed);
  const title =
    trade.quantity === 1n
      ? t(locale, "browserConnector.market.title.buy", {
          collection: name,
          tokenId: trade.tokenId.toString(),
        })
      : t(locale, "browserConnector.market.title.buyCopies", {
          collection: name,
          tokenId: trade.tokenId.toString(),
          quantity: formatDecimalString(locale, trade.quantity.toString()),
        });

  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">{title}</p>
      <p className="tw-m-0 tw-break-all">
        {t(locale, "browserConnector.market.intro", {
          address: request.address,
        })}
      </p>
      <dl className="tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm">
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.pay")}
          </dt>
          <dd className="tw-m-0 tw-text-base tw-font-semibold">
            {t(locale, "browserConnector.market.amount", price)}
          </dd>
          <dd className="tw-m-0 tw-text-iron-300">
            {t(
              locale,
              trade.currency.itemType === 0
                ? "browserConnector.market.pay.eth"
                : "browserConnector.market.pay.weth"
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.seller")}
          </dt>
          <dd className="tw-m-0">
            <AddressLink address={trade.seller} />
          </dd>
          <dd className="tw-m-0 tw-text-iron-300">
            {t(locale, "browserConnector.market.sellerReceives", {
              amount: amountText(locale, trade.sellerWei),
              currency: trade.currency.symbol,
            })}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.fees")}
          </dt>
          {trade.fees.length === 0 ? (
            <dd className="tw-m-0">
              {t(locale, "browserConnector.market.fees.none")}
            </dd>
          ) : (
            trade.fees.map((fee, index) => (
              // Fees have no ids; their signed position identifies them.
              <dd key={`fee-${index}`} className="tw-m-0 tw-break-all">
                {feeText(locale, trade, fee.recipient, fee.amountWei)}
              </dd>
            ))
          )}
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.deliver")}
          </dt>
          <dd className="tw-m-0 tw-break-all">
            {toSelf ? (
              t(locale, "browserConnector.market.deliver.self", {
                address: getAddress(trade.recipient),
              })
            ) : (
              <AddressLink address={trade.recipient} />
            )}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.listing")}
          </dt>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.listing.window", {
              start: when(locale, trade.startTime),
              end: when(locale, trade.endTime),
            })}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.exchange")}
          </dt>
          <dd className="tw-m-0">
            {resolveCollectContractIdentity(
              MAINNET,
              request.transaction.to,
              "exchange"
            ).name ?? ""}
            <AddressLink address={request.transaction.to} />
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.tx.network")}
          </dt>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.tx.network.mainnet")}
          </dd>
        </div>
        <div>
          <dt className="tw-text-iron-400">
            {t(locale, "browserConnector.market.networkFee")}
          </dt>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.networkFee.wallet")}
          </dd>
        </div>
      </dl>
      {!toSelf && (
        <BrowserWalletTransferRecipient
          locale={locale}
          chainId={MAINNET}
          recipient={trade.recipient}
          confirmed={recipientConfirmed}
          onConfirmedChange={setRecipientConfirmed}
          checkboxId={recipientId}
        />
      )}
      <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/60 tw-bg-amber-950/40 tw-p-3 tw-text-amber-100">
        <label
          htmlFor={confirmId}
          className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-font-semibold"
        >
          <input
            id={confirmId}
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="tw-size-5"
          />
          {t(locale, "browserConnector.market.confirm", price)}
        </label>
      </div>
      <details className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
        <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.market.details")}
        </summary>
        <p className="tw-m-0 tw-mt-3 tw-break-all tw-font-mono tw-text-xs tw-text-iron-100">
          {request.transaction.data}
        </p>
      </details>
      <div id={checksId} className="tw-flex tw-flex-col tw-gap-2 tw-text-sm">
        <output
          aria-live="polite"
          className="tw-flex tw-flex-col tw-gap-2 tw-text-iron-200 empty:tw-hidden"
        >
          {call.kind !== "reverted" && (
            <span className="tw-block">{callCheckMessage(locale, call)}</span>
          )}
        </output>
        <div
          role="alert"
          className="tw-flex tw-flex-col tw-gap-2 empty:tw-hidden"
        >
          {call.kind === "reverted" && (
            <p className="tw-m-0 tw-text-red">
              {callCheckMessage(locale, call)}
            </p>
          )}
          {listingWindow === "ended" && (
            <p className="tw-m-0 tw-text-red">
              {t(locale, "browserConnector.market.listing.ended", {
                date: when(locale, trade.endTime),
              })}
            </p>
          )}
          {listingWindow === "notStarted" && (
            <p className="tw-m-0 tw-text-red">
              {t(locale, "browserConnector.market.listing.notStarted", {
                date: when(locale, trade.startTime),
              })}
            </p>
          )}
          {tooLate && (
            <p className="tw-m-0 tw-text-amber-200">
              {t(locale, "browserConnector.tx.tooLate")}
            </p>
          )}
        </div>
        {(call.kind === "reverted" || call.kind === "unavailable") && (
          <button
            type="button"
            className={CHECK_BUTTON_CLASS}
            onClick={() => {
              setSendAnyway(false);
              setRound((value) => value + 1);
            }}
          >
            {t(locale, "browserConnector.tx.check.again")}
          </button>
        )}
        {call.kind === "unavailable" && !sendAnyway && (
          <button
            type="button"
            className={CHECK_BUTTON_CLASS}
            onClick={() => setSendAnyway(true)}
          >
            {t(locale, "browserConnector.tx.check.sendAnyway")}
          </button>
        )}
      </div>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.market.safety")}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        {children(canSend, checksId)}
      </div>
    </>
  );
}
