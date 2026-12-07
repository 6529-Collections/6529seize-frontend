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
import {
  MARKET_CONDUIT,
  MARKET_SEAPORT,
} from "@/components/collect/market-validation";
import type { MarketTrade } from "@/lib/desktop/wallet-market/check";
import BrowserWalletTransferRecipient from "./BrowserWalletTransferRecipient";
import { useScopedFlag } from "./requestScopedState";
import {
  type CallCheck,
  callCheckMessage,
  requestKey,
  type TransactionRequest,
  useCallCheck,
  useTooLate,
} from "./useTransactionCallCheck";

type Locale = ReturnType<typeof useBrowserLocale>;
type Buy = Extract<MarketTrade, { readonly action: "buy" }>;
type Cancel = Extract<MarketTrade, { readonly action: "cancel" }>;
type Order = Extract<MarketTrade, { readonly action: "list" | "offer" }>;

const MAINNET = 1;

const CHECK_BUTTON_CLASS =
  "tw-min-h-11 tw-self-start tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-4 tw-py-2 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
const LINK_CLASS =
  "tw-block tw-break-all tw-font-mono tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400";
const TERMS_CLASS =
  "tw-m-0 tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-text-sm";

const amountText = (locale: Locale, wei: bigint): string =>
  formatDecimalString(locale, formatEther(wei));

const when = (locale: Locale, seconds: bigint): string => {
  const ms = Number(seconds) * 1000;
  return `${formatDate(locale, ms)} ${formatTime(locale, ms)}`;
};

/** The collection's display name from the market's own list. */
const collectionName = (address: string): string =>
  resolveCollectContractIdentity(MAINNET, address, "nft").name ?? address;

/** "{collection} #{tokenId}" values, and copies when there is more than one. */
const itemValues = (
  locale: Locale,
  trade: MarketTrade
): Record<string, string> => ({
  collection: collectionName(trade.collection.address),
  tokenId: trade.tokenId.toString(),
  quantity: formatDecimalString(locale, trade.quantity.toString()),
});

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

function Term({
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
function ContractTerms({
  locale,
  to,
}: {
  readonly locale: Locale;
  readonly to: string;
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
      <Term label={t(locale, "browserConnector.market.networkFee")}>
        <dd className="tw-m-0">
          {t(locale, "browserConnector.market.networkFee.wallet")}
        </dd>
      </Term>
    </>
  );
}

/** A fee line: the amount, its share of the price and its recipient in full. */
function feeText(
  locale: Locale,
  trade: Buy | Order,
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

/** Every fee in the price, or "None". */
function FeeLines({
  locale,
  trade,
}: {
  readonly locale: Locale;
  readonly trade: Buy | Order;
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
function ConfirmBox({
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

type ListingWindow = "open" | "notStarted" | "ended";

/** The call check, extra alerts, and Check again / Send anyway. */
function Checks({
  locale,
  id,
  call,
  sendAnyway,
  onAgain,
  onSendAnyway,
  alerts,
}: {
  readonly locale: Locale;
  readonly id: string;
  readonly call: CallCheck;
  readonly sendAnyway: boolean;
  readonly onAgain: () => void;
  readonly onSendAnyway: () => void;
  readonly alerts: ReactNode;
}) {
  return (
    <div id={id} className="tw-flex tw-flex-col tw-gap-2 tw-text-sm">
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
          <p className="tw-m-0 tw-text-red">{callCheckMessage(locale, call)}</p>
        )}
        {alerts}
      </div>
      {(call.kind === "reverted" || call.kind === "unavailable") && (
        <button type="button" className={CHECK_BUTTON_CLASS} onClick={onAgain}>
          {t(locale, "browserConnector.tx.check.again")}
        </button>
      )}
      {call.kind === "unavailable" && !sendAnyway && (
        <button
          type="button"
          className={CHECK_BUTTON_CLASS}
          onClick={onSendAnyway}
        >
          {t(locale, "browserConnector.tx.check.sendAnyway")}
        </button>
      )}
    </div>
  );
}

/** What a purchase buys, costs and pays, with its confirmations. */
function BuyTerms({
  locale,
  request,
  trade,
  confirmed,
  onConfirmedChange,
  recipientConfirmed,
  onRecipientConfirmedChange,
}: {
  readonly locale: Locale;
  readonly request: TransactionRequest;
  readonly trade: Buy;
  readonly confirmed: boolean;
  readonly onConfirmedChange: (value: boolean) => void;
  readonly recipientConfirmed: boolean;
  readonly onRecipientConfirmedChange: (value: boolean) => void;
}) {
  const recipientId = useId();
  const toSelf = trade.recipient === request.address.toLowerCase();
  const price = {
    amount: amountText(locale, trade.totalWei),
    currency: trade.currency.symbol,
  };
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          trade.quantity === 1n
            ? "browserConnector.market.title.buy"
            : "browserConnector.market.title.buyCopies",
          itemValues(locale, trade)
        )}
      </p>
      <p className="tw-m-0 tw-break-all">
        {t(locale, "browserConnector.market.intro", {
          address: request.address,
        })}
      </p>
      <dl className={TERMS_CLASS}>
        <Term label={t(locale, "browserConnector.market.pay")}>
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
        </Term>
        <Term label={t(locale, "browserConnector.market.seller")}>
          <dd className="tw-m-0">
            <AddressLink address={trade.seller} />
          </dd>
          <dd className="tw-m-0 tw-text-iron-300">
            {t(locale, "browserConnector.market.sellerReceives", {
              amount: amountText(locale, trade.sellerWei),
              currency: trade.currency.symbol,
            })}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.fees")}>
          <FeeLines locale={locale} trade={trade} />
        </Term>
        <Term label={t(locale, "browserConnector.market.deliver")}>
          <dd className="tw-m-0 tw-break-all">
            {toSelf ? (
              t(locale, "browserConnector.market.deliver.self", {
                address: getAddress(trade.recipient),
              })
            ) : (
              <AddressLink address={trade.recipient} />
            )}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.listing")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.listing.window", {
              start: when(locale, trade.startTime),
              end: when(locale, trade.endTime),
            })}
          </dd>
        </Term>
        <ContractTerms locale={locale} to={request.transaction.to} />
      </dl>
      {!toSelf && (
        <BrowserWalletTransferRecipient
          locale={locale}
          chainId={MAINNET}
          recipient={trade.recipient}
          confirmed={recipientConfirmed}
          onConfirmedChange={onRecipientConfirmedChange}
          checkboxId={recipientId}
        />
      )}
      <ConfirmBox
        label={t(locale, "browserConnector.market.confirm", price)}
        checked={confirmed}
        onChange={onConfirmedChange}
      />
    </>
  );
}

/** Which of the sender's own orders a cancel ends. */
function CancelTerms({
  locale,
  request,
  trade,
}: {
  readonly locale: Locale;
  readonly request: TransactionRequest;
  readonly trade: Cancel;
}) {
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          trade.side === "listing"
            ? "browserConnector.market.title.cancelListing"
            : "browserConnector.market.title.cancelOffer",
          itemValues(locale, trade)
        )}
      </p>
      <p className="tw-m-0 tw-break-all">
        {t(locale, "browserConnector.market.cancelIntro", {
          address: request.address,
        })}
      </p>
      <dl className={TERMS_CLASS}>
        <Term
          label={t(
            locale,
            trade.side === "listing"
              ? "browserConnector.market.cancel.price"
              : "browserConnector.market.cancel.amount"
          )}
        >
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.amount", {
              amount: amountText(locale, trade.totalWei),
              currency: trade.currency.symbol,
            })}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.cancel.copies")}>
          <dd className="tw-m-0">{itemValues(locale, trade)["quantity"]}</dd>
        </Term>
        <ContractTerms locale={locale} to={request.transaction.to} />
      </dl>
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(locale, "browserConnector.market.cancel.effect")}
      </p>
    </>
  );
}

/**
 * The browser page's view of a trade 6529 Desktop asks the wallet to send.
 * A purchase: the item, what this wallet pays, the seller's share and every
 * fee with its recipient, where the item goes, the listing's window and an
 * explicit confirmation of the price. A cancel: which of the sender's own
 * orders ends. Both run the call check first. Everything comes from the
 * checked transaction itself. `children` renders the wallet controls with
 * whether Send may be offered.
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
  readonly trade: Buy | Cancel;
  readonly expiresAt: number;
  /** The wallet controls; `describedBy` names the checks that gate Send. */
  readonly children: (canSend: boolean, describedBy: string) => ReactNode;
}) {
  const [round, setRound] = useState(0);
  const call = useCallCheck(request, round);
  const tooLate = useTooLate(expiresAt);
  const key = requestKey(request);
  const [confirmed, setConfirmed] = useScopedFlag(key);
  const [recipientConfirmed, setRecipientConfirmed] = useScopedFlag(key);
  const [sendAnyway, setSendAnyway] = useScopedFlag(key);
  const checksId = useId();
  const buy = trade.action === "buy" ? trade : null;
  // A cancel has no listing window; it is always "open".
  const listingWindow = useListingWindowOf(buy);
  const confirmedEnough =
    buy === null ||
    (confirmed &&
      (buy.recipient === request.address.toLowerCase() || recipientConfirmed));
  const canSend =
    !tooLate &&
    listingWindow === "open" &&
    call.kind !== "checking" &&
    call.kind !== "reverted" &&
    (call.kind !== "unavailable" || sendAnyway) &&
    confirmedEnough;

  return (
    <>
      {trade.action === "cancel" ? (
        <CancelTerms locale={locale} request={request} trade={trade} />
      ) : (
        <BuyTerms
          locale={locale}
          request={request}
          trade={trade}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
          recipientConfirmed={recipientConfirmed}
          onRecipientConfirmedChange={setRecipientConfirmed}
        />
      )}
      <details className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
        <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.market.details")}
        </summary>
        <p className="tw-m-0 tw-mt-3 tw-break-all tw-font-mono tw-text-xs tw-text-iron-100">
          {request.transaction.data}
        </p>
      </details>
      <Checks
        locale={locale}
        id={checksId}
        call={call}
        sendAnyway={sendAnyway}
        onAgain={() => {
          setSendAnyway(false);
          setRound((value) => value + 1);
        }}
        onSendAnyway={() => setSendAnyway(true)}
        alerts={
          <>
            {buy !== null && listingWindow === "ended" && (
              <p className="tw-m-0 tw-text-red">
                {t(locale, "browserConnector.market.listing.ended", {
                  date: when(locale, buy.endTime),
                })}
              </p>
            )}
            {buy !== null && listingWindow === "notStarted" && (
              <p className="tw-m-0 tw-text-red">
                {t(locale, "browserConnector.market.listing.notStarted", {
                  date: when(locale, buy.startTime),
                })}
              </p>
            )}
            {tooLate && (
              <p className="tw-m-0 tw-text-amber-200">
                {t(locale, "browserConnector.tx.tooLate")}
              </p>
            )}
          </>
        }
      />
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.market.safety")}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        {children(canSend, checksId)}
      </div>
    </>
  );
}

/** A buy's listing window against this page's clock; "open" for anything else. */
function useListingWindowOf(buy: Buy | null): ListingWindow {
  const [now] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  if (buy === null) return "open";
  if (now < buy.startTime) return "notStarted";
  if (now >= buy.endTime) return "ended";
  return "open";
}

/** The order's window against this page's clock. */
function useOrderEnded(order: Order): boolean {
  const [now] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  return now >= order.endTime;
}

/**
 * The browser page's view of a listing or offer 6529 Desktop asks the
 * wallet to sign: the item, the price, what the seller receives after every
 * fee (each with its recipient), the order's window, how items move, and an
 * explicit confirmation of the price. Everything comes from the checked
 * order itself. A signature costs no gas; the page says what it allows.
 * `children` renders the wallet controls with whether Sign may be offered.
 */
export function BrowserWalletMarketOrderView({
  locale,
  address,
  requestKey: key,
  order,
  expiresAt,
  children,
}: {
  readonly locale: Locale;
  readonly address: string;
  /** Identifies the request, so a new one starts unconfirmed. */
  readonly requestKey: string;
  readonly order: Order;
  readonly expiresAt: number;
  /** The wallet controls; `describedBy` names what gates Sign. */
  readonly children: (canSign: boolean, describedBy: string) => ReactNode;
}) {
  const tooLate = useTooLate(expiresAt);
  const ended = useOrderEnded(order);
  const [confirmed, setConfirmed] = useScopedFlag(key);
  const checksId = useId();
  const listing = order.action === "list";
  const price = {
    amount: amountText(locale, order.totalWei),
    currency: order.currency.symbol,
  };
  const values = { ...itemValues(locale, order), amount: price.amount };
  const single = order.quantity === 1n;
  let titleKey:
    | "browserConnector.market.title.list"
    | "browserConnector.market.title.listCopies"
    | "browserConnector.market.title.offer"
    | "browserConnector.market.title.offerCopies";
  if (listing) {
    titleKey = single
      ? "browserConnector.market.title.list"
      : "browserConnector.market.title.listCopies";
  } else {
    titleKey = single
      ? "browserConnector.market.title.offer"
      : "browserConnector.market.title.offerCopies";
  }
  const canSign = !tooLate && !ended && confirmed;
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(locale, titleKey, values)}
      </p>
      <p className="tw-m-0 tw-break-all">
        {t(
          locale,
          listing
            ? "browserConnector.market.listIntro"
            : "browserConnector.market.offerIntro",
          { address }
        )}
      </p>
      <dl className={TERMS_CLASS}>
        <Term
          label={t(
            locale,
            listing
              ? "browserConnector.market.price"
              : "browserConnector.market.youOffer"
          )}
        >
          <dd className="tw-m-0 tw-text-base tw-font-semibold">
            {t(locale, "browserConnector.market.amount", price)}
          </dd>
          <dd className="tw-m-0 tw-text-iron-300">
            {t(
              locale,
              listing
                ? "browserConnector.market.youReceive"
                : "browserConnector.market.sellerReceives",
              {
                amount: amountText(locale, order.sellerWei),
                currency: order.currency.symbol,
              }
            )}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.fees")}>
          <FeeLines locale={locale} trade={order} />
        </Term>
        {listing && !single && order.orderType % 2 === 1 && (
          <Term label={t(locale, "browserConnector.market.cancel.copies")}>
            <dd className="tw-m-0">
              {t(locale, "browserConnector.market.partialFills")}
            </dd>
          </Term>
        )}
        <Term label={t(locale, "browserConnector.market.valid")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.listing.window", {
              start: when(locale, order.startTime),
              end: when(locale, order.endTime),
            })}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.conduit")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.conduitName")}
            <AddressLink address={MARKET_CONDUIT} />
          </dd>
        </Term>
        <ContractTerms locale={locale} to={MARKET_SEAPORT} />
      </dl>
      <ConfirmBox
        label={t(
          locale,
          listing
            ? "browserConnector.market.confirmList"
            : "browserConnector.market.confirmOffer",
          price
        )}
        checked={confirmed}
        onChange={setConfirmed}
      />
      <div
        id={checksId}
        role="alert"
        className="tw-flex tw-flex-col tw-gap-2 tw-text-sm empty:tw-hidden"
      >
        {ended && (
          <p className="tw-m-0 tw-text-red">
            {t(locale, "browserConnector.market.order.ended", {
              date: when(locale, order.endTime),
            })}
          </p>
        )}
        {tooLate && (
          <p className="tw-m-0 tw-text-amber-200">
            {t(locale, "browserConnector.tx.tooLate")}
          </p>
        )}
      </div>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {t(locale, "browserConnector.market.orderSafety")}
      </p>
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        {children(canSign, checksId)}
      </div>
    </>
  );
}
