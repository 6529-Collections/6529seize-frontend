"use client";

import { type ReactNode, useId, useState } from "react";
import { getAddress } from "viem";
import { MARKET_CONDUIT } from "@/components/collect/market-validation";
import "@/i18n/namespaces/browser-wallet-market";
import { t } from "@/i18n/messages";
import BrowserWalletTransferRecipient from "./BrowserWalletTransferRecipient";
import {
  type Accept,
  AddressLink,
  amountText,
  type Approval,
  type Buy,
  type Cancel,
  CHECK_BUTTON_CLASS,
  collectionName,
  ConfirmBox,
  ContractTerms,
  FeeLines,
  itemValues,
  type Locale,
  MAINNET,
  Term,
  TERMS_CLASS,
  when,
} from "./browserWalletMarketParts";
import { useScopedFlag } from "./requestScopedState";
import {
  type CallCheck,
  callCheckMessage,
  requestKey,
  type TransactionRequest,
  useCallCheck,
  useTooLate,
} from "./useTransactionCallCheck";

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
        <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/60 tw-bg-amber-950/40 tw-p-3 tw-text-amber-100">
          {t(locale, "browserConnector.market.deliver.otherWarning")}
        </p>
      )}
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

/** What an approval lets the conduit move, with its warning and confirmation. */
function ApprovalTerms({
  locale,
  request,
  trade,
  confirmed,
  onConfirmedChange,
}: {
  readonly locale: Locale;
  readonly request: TransactionRequest;
  readonly trade: Approval;
  readonly confirmed: boolean;
  readonly onConfirmedChange: (value: boolean) => void;
}) {
  const collection = collectionName(trade.contract);
  let title: string;
  if (trade.kind === "currency") {
    title = t(locale, "browserConnector.market.title.approveCurrency", {
      amount: amountText(locale, trade.amountWei),
    });
  } else if (trade.kind === "token") {
    title = t(locale, "browserConnector.market.title.approveToken", {
      collection,
      tokenId: trade.tokenId.toString(),
    });
  } else {
    title = t(locale, "browserConnector.market.title.approveCollection", {
      collection,
    });
  }
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">{title}</p>
      <p className="tw-m-0 tw-break-all">
        {t(locale, "browserConnector.market.approveIntro", {
          address: request.address,
        })}
      </p>
      <dl className={TERMS_CLASS}>
        <Term label={t(locale, "browserConnector.market.approve.contract")}>
          <dd className="tw-m-0">
            <AddressLink address={trade.contract} />
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.conduit")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.conduitName")}
            <AddressLink address={MARKET_CONDUIT} />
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
      </dl>
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(
          locale,
          trade.kind === "currency"
            ? "browserConnector.market.approve.currencyEffect"
            : "browserConnector.market.approve.nftEffect"
        )}
      </p>
      {trade.kind === "collection" && (
        <>
          <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/60 tw-bg-amber-950/40 tw-p-3 tw-text-amber-100">
            {t(locale, "browserConnector.market.approve.collectionWarning", {
              collection,
            })}
          </p>
          <ConfirmBox
            label={t(locale, "browserConnector.market.approve.confirm", {
              collection,
            })}
            checked={confirmed}
            onChange={onConfirmedChange}
          />
        </>
      )}
    </>
  );
}

/** What a sale into an offer gives and receives, with its confirmation. */
function AcceptTerms({
  locale,
  request,
  trade,
  confirmed,
  onConfirmedChange,
}: {
  readonly locale: Locale;
  readonly request: TransactionRequest;
  readonly trade: Accept;
  readonly confirmed: boolean;
  readonly onConfirmedChange: (value: boolean) => void;
}) {
  const received = {
    amount: amountText(locale, trade.sellerWei),
    currency: trade.currency.symbol,
  };
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          trade.quantity === 1n
            ? "browserConnector.market.title.accept"
            : "browserConnector.market.title.acceptCopies",
          itemValues(locale, trade)
        )}
      </p>
      <p className="tw-m-0 tw-break-all">
        {t(locale, "browserConnector.market.acceptIntro", {
          address: request.address,
        })}
      </p>
      <dl className={TERMS_CLASS}>
        <Term label={t(locale, "browserConnector.market.youReceiveLabel")}>
          <dd className="tw-m-0 tw-text-base tw-font-semibold">
            {t(locale, "browserConnector.market.amount", received)}
          </dd>
          <dd className="tw-m-0 tw-text-iron-300">
            {t(locale, "browserConnector.market.accept.offerAmount", {
              amount: amountText(locale, trade.totalWei),
              currency: trade.currency.symbol,
            })}
          </dd>
        </Term>
        <Term label={t(locale, "browserConnector.market.fees")}>
          <FeeLines locale={locale} trade={trade} />
        </Term>
        <Term label={t(locale, "browserConnector.market.accept.buyer")}>
          <dd className="tw-m-0">
            <AddressLink address={trade.buyer} />
          </dd>
        </Term>
        {trade.criteria && (
          <Term label={t(locale, "browserConnector.market.accept.kind")}>
            <dd className="tw-m-0">
              {t(locale, "browserConnector.market.accept.collectionOffer")}
            </dd>
          </Term>
        )}
        <Term label={t(locale, "browserConnector.market.valid")}>
          <dd className="tw-m-0">
            {t(locale, "browserConnector.market.listing.window", {
              start: when(locale, trade.startTime),
              end: when(locale, trade.endTime),
            })}
          </dd>
        </Term>
        <ContractTerms locale={locale} to={request.transaction.to} />
      </dl>
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(locale, "browserConnector.market.accept.effect")}
      </p>
      <ConfirmBox
        label={t(locale, "browserConnector.market.accept.confirm", {
          ...itemValues(locale, trade),
          ...received,
        })}
        checked={confirmed}
        onChange={onConfirmedChange}
      />
    </>
  );
}

/**
 * The browser page's view of a trade 6529 Desktop asks the wallet to send.
 * A purchase: the item, what this wallet pays, the seller's share and every
 * fee with its recipient, where the item goes, the listing's window and an
 * explicit confirmation of the price. A cancel: which of the sender's own
 * orders ends. An approval: what the conduit may move, with a warning and a
 * confirmation for a whole collection. All run the call check first. Everything comes from the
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
  readonly trade: Buy | Cancel | Approval | Accept;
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
  // A cancel or an approval has no order window; it is always "open".
  const filled =
    trade.action === "buy" || trade.action === "accept" ? trade : null;
  const listingWindow = useListingWindowOf(filled);
  let confirmedEnough = true;
  if (buy !== null) {
    confirmedEnough =
      confirmed &&
      (buy.recipient === request.address.toLowerCase() || recipientConfirmed);
  } else if (
    trade.action === "accept" ||
    (trade.action === "approve" && trade.kind === "collection")
  ) {
    confirmedEnough = confirmed;
  }
  const canSend =
    !tooLate &&
    listingWindow === "open" &&
    call.kind !== "checking" &&
    call.kind !== "reverted" &&
    (call.kind !== "unavailable" || sendAnyway) &&
    confirmedEnough;

  return (
    <>
      {trade.action === "approve" && (
        <ApprovalTerms
          locale={locale}
          request={request}
          trade={trade}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
        />
      )}
      {trade.action === "accept" && (
        <AcceptTerms
          locale={locale}
          request={request}
          trade={trade}
          confirmed={confirmed}
          onConfirmedChange={setConfirmed}
        />
      )}
      {trade.action === "cancel" && (
        <CancelTerms locale={locale} request={request} trade={trade} />
      )}
      {trade.action === "buy" && (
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
            {filled !== null && listingWindow === "ended" && (
              <p className="tw-m-0 tw-text-red">
                {t(locale, "browserConnector.market.listing.ended", {
                  date: when(locale, filled.endTime),
                })}
              </p>
            )}
            {filled !== null && listingWindow === "notStarted" && (
              <p className="tw-m-0 tw-text-red">
                {t(locale, "browserConnector.market.listing.notStarted", {
                  date: when(locale, filled.startTime),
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

/** A filled order's window (buy or sale) against this page's clock; "open" for anything else. */
function useListingWindowOf(filled: Buy | Accept | null): ListingWindow {
  const [now] = useState(() => BigInt(Math.floor(Date.now() / 1000)));
  if (filled === null) return "open";
  if (now < filled.startTime) return "notStarted";
  if (now >= filled.endTime) return "ended";
  return "open";
}
