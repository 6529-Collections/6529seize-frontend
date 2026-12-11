"use client";

import { type ReactNode, useId, useState } from "react";
import {
  MARKET_CONDUIT,
  MARKET_SEAPORT,
} from "@/components/collect/market-validation";
import "@/i18n/namespaces/browser-wallet-market";
import { t } from "@/i18n/messages";
import {
  AddressLink,
  amountText,
  ConfirmBox,
  ContractTerms,
  FeeLines,
  itemValues,
  type Locale,
  type Order,
  Term,
  TERMS_CLASS,
  when,
} from "./browserWalletMarketParts";
import { useScopedFlag } from "./requestScopedState";
import { useTooLate } from "./useTransactionCallCheck";

/** Signing is not offered this long before an order starts (clock skew). */
const START_SKEW_SECONDS = 600n;

/** The order's window against this page's clock. */
function useOrderWindow(order: Order): "open" | "notStarted" | "ended" {
  const [now] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  if (now >= order.endTime) return "ended";
  if (now < order.startTime - START_SKEW_SECONDS) return "notStarted";
  return "open";
}

/**
 * The browser page's view of a listing or offer 6529 Desktop asks the
 * wallet to sign: the item, the price, what the seller receives after every
 * fee (each with its recipient), the order's window, how items move, and an
 * explicit confirmation of the price. Everything comes from the checked
 * order itself. A signature costs no gas; the page says what it allows.
 * `children` renders the wallet controls with whether Sign may be offered.
 */
export default function BrowserWalletMarketOrderView({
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
  const orderWindow = useOrderWindow(order);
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
  const canSign = !tooLate && orderWindow === "open" && confirmed;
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
        <ContractTerms locale={locale} to={MARKET_SEAPORT} networkFee={false} />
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
        {orderWindow === "ended" && (
          <p className="tw-m-0 tw-text-red">
            {t(locale, "browserConnector.market.order.ended", {
              date: when(locale, order.endTime),
            })}
          </p>
        )}
        {orderWindow === "notStarted" && (
          <p className="tw-m-0 tw-text-red">
            {t(locale, "browserConnector.market.order.notStarted", {
              date: when(locale, order.startTime),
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
