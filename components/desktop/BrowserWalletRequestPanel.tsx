"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Hex } from "viem";
import {
  useAccount,
  useSendTransaction,
  useSignMessage,
  useSignTypedData,
} from "wagmi";
import { getTransactionLink } from "@/helpers/Helpers";
import { loadDesktopUrlInPlace } from "@/helpers/desktop-navigation";
import { isUserRejectedSigningError } from "@/helpers/wallet-error.helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-market";
import "@/i18n/namespaces/browser-wallet-network";
import { formatDecimalString } from "@/i18n/format";
import { t } from "@/i18n/messages";
import {
  buildWalletResultDeepLink,
  type ParsedWalletRequestFragment,
  walletRequestCode,
  type WalletResult,
} from "@/lib/desktop/wallet-forwarding";
import { shortWalletPayloadHash } from "@/lib/desktop/walletRequestContext";
import {
  type WalletRequestDescription,
  type WalletRequestRefusal,
} from "@/lib/desktop/walletRequestDescribe";
import {
  BUTTON_CLASS,
  ContinueOnSite,
  getWebsiteHost,
  needsNetwork,
  SECONDARY_BUTTON_CLASS,
  WalletGate,
} from "./BrowserWalletGate";
import BrowserWalletNetworkView, {
  ALERT_BOX_CLASS,
  networkTitle,
} from "./BrowserWalletNetworkView";
import BrowserWalletRequestContent from "./BrowserWalletRequestContent";
import { useNetworkFeeCurrency, useTransferRecipient } from "./useNetworkNames";
import {
  useExpired,
  useVerifiedRequest,
  type Verified,
} from "./useVerifiedWalletRequest";
import BrowserWalletMarketOrderView from "./BrowserWalletMarketOrderView";
import BrowserWalletMarketView from "./BrowserWalletMarketView";
import BrowserWalletSafeTxView from "./BrowserWalletSafeTxView";
import {
  markWalletAsked,
  markWalletErrored,
  markWalletRefused,
  markWalletSent,
  readWalletAskedMarker,
  useWalletAskedMarker,
  walletMayHaveSent,
} from "./walletAskedMarker";
import BrowserWalletTransactionView from "./BrowserWalletTransactionView";

/**
 * The refusal the page words: a settle that the 6529 Network rules refuse
 * is worded as a settle (`settle-rule`), not as some other change.
 */
type DisplayedRefusal = WalletRequestRefusal | "settle-rule";

/**
 * Refusals whose copy says to continue on the website: they get a link
 * there. Others (a sign-in message, a request naming another wallet or app,
 * content that does not match, a settle to start again in 6529 Desktop)
 * give different advice and get none.
 */
const CONTINUE_ON_SITE: ReadonlySet<DisplayedRefusal> = new Set([
  "unknown-message",
  "unknown-typed-data",
  "network-rule",
  "unknown-transaction",
  "transaction-rule",
  "market-rule",
  "safe-tx-rule",
]);

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "signing" }
  | { readonly kind: "failed" }
  /** The user closed or refused the wallet prompt; they can sign again. */
  | { readonly kind: "rejected" }
  | {
      readonly kind: "returned";
      readonly deepLink: string;
      readonly declined: boolean;
      /** The sent transaction, with its chain, for a transaction request. */
      readonly transaction?: { readonly hash: Hex; readonly chainId: number };
    };

type Locale = ReturnType<typeof useBrowserLocale>;
type Request = ParsedWalletRequestFragment["request"];

function Details({
  description,
  locale,
}: {
  readonly description: Exclude<
    WalletRequestDescription,
    { readonly kind: "transaction" | "safeTx" | "network" | "market" }
  >;
  readonly locale: Locale;
}) {
  if (description.kind === "message") {
    const { payloadHash } = description;
    return (
      <>
        <p className="tw-m-0 tw-text-lg tw-font-semibold">
          {t(locale, `browserConnector.wallet.format.${description.format}`)}
        </p>
        {payloadHash === null ? (
          // A message with nothing behind it (the fee drip): its text is all.
          <pre className="tw-m-0 tw-whitespace-pre-wrap tw-break-words tw-rounded-lg tw-bg-iron-900 tw-p-3 tw-font-mono tw-text-sm tw-text-iron-100">
            {description.text}
          </pre>
        ) : (
          <BrowserWalletRequestContent
            text={description.text}
            fingerprint={shortWalletPayloadHash(payloadHash)}
            content={description.content}
            locale={locale}
          />
        )}
      </>
    );
  }
  return (
    <>
      <p className="tw-m-0 tw-text-lg tw-font-semibold">
        {t(
          locale,
          `browserConnector.wallet.schema.${description.schema}`,
          description.summary
        )}
      </p>
      {description.statement && (
        <p className="tw-m-0 tw-text-sm tw-text-iron-200">
          {description.statement}
        </p>
      )}
      <details className="tw-rounded-lg tw-bg-iron-900 tw-p-3">
        <summary className="tw-cursor-pointer tw-text-sm tw-font-semibold focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400">
          {t(locale, "browserConnector.wallet.details")}
        </summary>
        <dl className="tw-m-0 tw-mt-3 tw-flex tw-flex-col tw-gap-2 tw-text-sm">
          {description.details.map((detail) => (
            <div key={detail.label}>
              <dt className="tw-font-mono tw-text-iron-400">{detail.label}</dt>
              <dd className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
                {detail.value}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}

/** The sentence that introduces what a signature request asks for. */
const signatureIntroKey = (kind: "message" | "typedData" | "network") => {
  if (kind === "message") return "browserConnector.wallet.messageIntro";
  return kind === "network"
    ? "browserConnector.network.intro"
    : "browserConnector.wallet.typedIntro";
};

interface WalletActions {
  readonly signMessage: ReturnType<typeof useSignMessage>["signMessageAsync"];
  readonly signTypedData: ReturnType<
    typeof useSignTypedData
  >["signTypedDataAsync"];
  readonly sendTransaction: ReturnType<
    typeof useSendTransaction
  >["sendTransactionAsync"];
}

/**
 * Ask the wallet for exactly what the request describes: a signature, or
 * the transaction itself (fees and nonce are the wallet's to choose).
 */
function signRequest(request: Request, wallet: WalletActions): Promise<Hex> {
  if (request.method === "personal_sign") {
    return wallet.signMessage({
      account: request.address,
      message: { raw: request.message },
    });
  }
  if (request.method === "eth_sendTransaction") {
    const { to, data, value } = request.transaction;
    return wallet.sendTransaction({
      account: request.address,
      chainId: request.chainId,
      to: to as Hex,
      data,
      value: BigInt(value),
    });
  }
  // viem derives the domain type from the domain itself.
  const { EIP712Domain: _domainType, ...types } = request.typedData.types;
  return wallet.signTypedData({
    account: request.address,
    domain: request.typedData.domain,
    types,
    primaryType: request.typedData.primaryType,
    message: request.typedData.message,
  } as Parameters<WalletActions["signTypedData"]>[0]);
}

interface PanelMessages {
  readonly alert: string | null;
  readonly status: string | null;
}

/**
 * After a 6529 Network signature or the fee drip was signed: what was
 * signed and what happens next; null for any other answer.
 */
function returnedSignature(
  locale: Locale,
  verified: Verified,
  step: Extract<Step, { readonly kind: "returned" }>
): string | null {
  if (step.declined || verified.kind !== "ready") return null;
  const { description } = verified;
  if (description.kind === "network") {
    if (description.network.operation === "ProfileDocument") {
      return t(locale, "browserConnector.network.returnedDocument", {
        version: formatDecimalString(
          locale,
          description.network.summary["version"] ?? ""
        ),
      });
    }
    return t(locale, "browserConnector.network.returned", {
      title: networkTitle(locale, description.network),
    });
  }
  if (description.kind === "message" && description.format === "networkDrip") {
    return t(locale, "browserConnector.network.returnedDrip");
  }
  return null;
}

/** Once the request was answered: what was signed or sent, or the decline. */
function returnedMessages(
  locale: Locale,
  verified: Verified,
  step: Extract<Step, { readonly kind: "returned" }>
): PanelMessages {
  const signed = returnedSignature(locale, verified, step);
  if (signed !== null) return { alert: null, status: signed };
  let key:
    | "browserConnector.wallet.declined"
    | "browserConnector.wallet.returned"
    | "browserConnector.tx.sent" = "browserConnector.wallet.returned";
  if (step.declined) key = "browserConnector.wallet.declined";
  else if (step.transaction) key = "browserConnector.tx.sent";
  return {
    alert: null,
    status: t(locale, key, { hash: step.transaction?.hash ?? "" }),
  };
}

/**
 * While the request is open: waiting for the wallet, a closed wallet prompt
 * or a wallet failure, worded for a transaction or a signature.
 */
function activeStepMessages(
  locale: Locale,
  request: Request,
  step: Step
): PanelMessages {
  const isTransaction = request.method === "eth_sendTransaction";
  let status: string | null = null;
  if (step.kind === "signing") {
    status = t(locale, "browserConnector.wallet.signing");
  } else if (step.kind === "rejected") {
    status = t(
      locale,
      isTransaction
        ? "browserConnector.tx.walletRejected"
        : "browserConnector.wallet.walletRejected"
    );
  }
  const failedKey = isTransaction
    ? "browserConnector.tx.failed"
    : "browserConnector.wallet.failed";
  return {
    alert: step.kind === "failed" ? t(locale, failedKey) : null,
    status,
  };
}

function getMessages(
  locale: Locale,
  verified: Verified,
  step: Step,
  expired: boolean
): PanelMessages {
  if (verified.kind === "checking") {
    return {
      alert: null,
      status: t(locale, "browserConnector.wallet.checking"),
    };
  }
  if (step.kind === "returned") {
    return returnedMessages(locale, verified, step);
  }
  if (verified.kind === "invalid" || expired) {
    const invalid = verified.kind === "invalid" && !verified.expired;
    return {
      alert: t(
        locale,
        invalid
          ? "browserConnector.wallet.problem.invalid"
          : "browserConnector.wallet.problem.expired"
      ),
      status: null,
    };
  }
  if (verified.kind === "refused") {
    return {
      alert: t(
        locale,
        `browserConnector.wallet.refusal.${displayedRefusal(verified)}`,
        { site: getWebsiteHost() }
      ),
      status: null,
    };
  }
  return activeStepMessages(locale, verified.fragment.request, step);
}

/** Whether a request is a 6529 Network settle (SETTLEMENT_REQUEST). */
const isSettle = (request: Request): boolean =>
  request.method === "eth_signTypedData_v4" &&
  request.typedData.domain["name"] === "6529 Network" &&
  request.typedData.primaryType === "SettlementRequest";

/**
 * The refusal as worded on the page: a settle refused by the 6529 Network
 * rules (its lane, signer, decision, entries or fee) gets the settle wording.
 */
function displayedRefusal(
  verified: Extract<Verified, { readonly kind: "refused" }>
): DisplayedRefusal {
  return verified.refusal === "network-rule" &&
    isSettle(verified.fragment.request)
    ? "settle-rule"
    : verified.refusal;
}

/**
 * Runs in the system browser, opened by 6529 Desktop with a wallet request
 * in the fragment. Shows what the request signs, asks the browser wallet to
 * sign it only when the user approves with the right account, and returns
 * the answer through the app's link scheme. Requests that 6529 Desktop did
 * not sign, that have expired or that cannot be described are never sent
 * to the wallet.
 */
export default function BrowserWalletRequestPanel({
  hash,
}: {
  readonly hash: string;
}) {
  const locale = useBrowserLocale();
  const verified = useVerifiedRequest(hash);
  const live = useAccount();
  const { signMessageAsync } = useSignMessage();
  const { signTypedDataAsync } = useSignTypedData();
  const { sendTransactionAsync } = useSendTransaction();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  // The join (request id and joining wallet) the user ticked "I control
  // this wallet" for; a new or changed join starts unticked.
  const [joinConfirmedFor, setJoinConfirmedFor] = useState<string | null>(null);
  const feeCurrency = useNetworkFeeCurrency(
    verified.kind === "ready" && verified.description.kind === "network"
  );
  // A transfer is offered only once its recipient is confirmed as the
  // identity this wallet belongs to.
  const transferRecipient = useTransferRecipient(
    verified.kind === "ready" ? verified.fragment.request.address : null,
    verified.kind === "ready" && verified.description.kind === "network"
      ? verified.description.network.recipient
      : null
  );

  // A 6529 Network change is offered only once the fee token is confirmed,
  // a transfer only once its recipient is too, and a join only once the user
  // ticks that they control the wallet. The Sign button is disabled while
  // any of these holds, and sign() refuses as well.
  const networkChange =
    verified.kind === "ready" && verified.description.kind === "network"
      ? verified.description.network
      : null;
  const feeBlocked =
    (networkChange?.maxFee ?? null) !== null && feeCurrency.state !== "same";
  const recipientBlocked = transferRecipient.state !== "same";
  const joinKey =
    verified.kind === "ready" && networkChange?.joining
      ? `${verified.fragment.envelope.id}:${networkChange.joining}`
      : null;
  const joinConfirmed = joinKey !== null && joinConfirmedFor === joinKey;
  const setJoinConfirmed = (confirmed: boolean) =>
    setJoinConfirmedFor(confirmed ? joinKey : null);
  const joinBlocked = joinKey !== null && !joinConfirmed;
  const networkBlocked = feeBlocked || recipientBlocked || joinBlocked;

  const fragment =
    verified.kind === "refused" || verified.kind === "ready"
      ? verified.fragment
      : null;
  // A 6529 Network change can stop being valid before its envelope does:
  // the request ends at the earlier of the two.
  const operationExpiresAt =
    verified.kind === "ready" &&
    verified.description.kind === "network" &&
    verified.description.network.expiresAtMs !== null
      ? Number(verified.description.network.expiresAtMs)
      : null;
  const requestExpiresAt =
    fragment === null
      ? null
      : Math.min(
          fragment.envelope.expiresAt,
          operationExpiresAt ?? fragment.envelope.expiresAt
        );
  const expired = useExpired(requestExpiresAt);

  // The page answers at most once. Each sign attempt has an id; declining
  // (or any answer) ends the request, so a wallet that resolves afterwards
  // is ignored.
  const answered = useRef(false);
  const attempt = useRef(0);

  const returnToApp = (result: WalletResult, declined: boolean) => {
    if (!fragment || answered.current) return;
    answered.current = true;
    attempt.current += 1;
    const deepLink = buildWalletResultDeepLink(
      fragment.envelope.scheme,
      result
    );
    const sent =
      result.ok && fragment.request.method === "eth_sendTransaction"
        ? { hash: result.value, chainId: fragment.request.chainId }
        : undefined;
    setStep({
      kind: "returned",
      deepLink,
      declined,
      ...(sent ? { transaction: sent } : {}),
    });
    loadDesktopUrlInPlace(deepLink);
  };

  /**
   * A transaction's wallet prompt that is open (in this tab, an earlier
   * load of it or another tab of the same request), that ended in a wallet
   * error, or that sent it, may still send it or has: then no tab offers
   * Send or Decline again (a `rejected` or `refused` must mean nothing went
   * to the wallet, and a second Send could buy twice). This tab's own
   * signing and failed steps count too, whatever storage says. The app's
   * Cancel stays, and the request then counts as possibly sent.
   */
  const transactionId =
    fragment?.request.method === "eth_sendTransaction"
      ? fragment.envelope.id
      : null;
  const marker = useWalletAskedMarker(transactionId);
  const tabMaySend = step.kind === "signing" || step.kind === "failed";
  const walletMaySend =
    transactionId !== null && (tabMaySend || walletMayHaveSent(marker));

  const decline = (code: "rejected" | "refused") => {
    if (!fragment || expired) return;
    // Read the marker again: another tab may have asked the wallet since.
    if (
      transactionId !== null &&
      (tabMaySend || walletMayHaveSent(readWalletAskedMarker(transactionId)))
    ) {
      return;
    }
    returnToApp({ v: 1, id: fragment.envelope.id, ok: false, code }, true);
  };

  // A failed attempt's alert sits above the request: show it, then bring it
  // into view (on a phone the Sign button is far below it).
  const alertRef = useRef<HTMLDivElement>(null);
  const showFailure = () => {
    flushSync(() => setStep({ kind: "failed" }));
    alertRef.current?.scrollIntoView({ block: "center" });
  };

  const sign = async () => {
    if (verified.kind !== "ready" || expired || answered.current) return;
    // A check that holds the change back holds the wallet prompt back too.
    if (networkBlocked) return;
    const { request, envelope } = verified.fragment;
    // The gate shows the button only for this account; check again here.
    if (
      live.address?.toLowerCase() !== request.address.toLowerCase() ||
      needsNetwork(request, live.chainId)
    ) {
      return;
    }
    // Never open a wallet prompt for a request (or 6529 Network change)
    // that has already run out.
    const endsAt = requestExpiresAt ?? envelope.expiresAt;
    if (endsAt <= Date.now()) {
      setStep({ kind: "idle" });
      return;
    }
    const isTransaction = request.method === "eth_sendTransaction";
    // One wallet prompt per transaction request, across tabs and reloads.
    if (isTransaction && walletMayHaveSent(readWalletAskedMarker(envelope.id)))
      return;
    attempt.current += 1;
    const current = attempt.current;
    const stillCurrent = () => current === attempt.current && !answered.current;
    const token = isTransaction ? markWalletAsked(envelope.id) : "";
    setStep({ kind: "signing" });
    try {
      const value = await signRequest(request, {
        signMessage: signMessageAsync,
        signTypedData: signTypedDataAsync,
        sendTransaction: sendTransactionAsync,
      });
      if (isTransaction) markWalletSent(envelope.id, token);
      // A sent transaction is on its way whatever happens here: its hash
      // always goes back (6529 Desktop checks late ones on chain). This page
      // serves one request; the link carries its id, and the shell takes
      // one answer per id and checks a later one as a late transaction.
      if (!isTransaction && !stillCurrent()) return;
      // A signature that ran out while the wallet waited is refused by the app.
      if (!isTransaction && endsAt <= Date.now()) {
        setStep({ kind: "idle" });
        return;
      }
      if (isTransaction) answered.current = false;
      returnToApp({ v: 1, id: envelope.id, ok: true, value }, false);
    } catch (error) {
      const refused = isUserRejectedSigningError(error);
      if (isTransaction) {
        // A refusal proves this prompt sent nothing; any other wallet error
        // may have sent it, and stays so for every tab of this request.
        if (refused) markWalletRefused(envelope.id, token);
        else markWalletErrored(envelope.id);
      }
      if (!stillCurrent()) return;
      // Closing or refusing the wallet prompt is not a decline: nothing was
      // signed, and the user can sign again or decline here.
      if (refused) {
        setStep({ kind: "rejected" });
        return;
      }
      showFailure();
    }
  };

  const messages = getMessages(locale, verified, step, expired);
  /** Sign or send (when the view's checks allow it) and Decline. */
  const walletControls = (
    request: Request,
    allowed: boolean,
    describedBy: string
  ) => (
    <>
      {walletMaySend && step.kind !== "signing" && (
        <p className="tw-m-0 tw-w-full tw-text-sm tw-text-iron-200">
          {t(locale, "browserConnector.wallet.withWallet")}
        </p>
      )}
      <WalletGate
        locale={locale}
        request={request}
        signing={step.kind === "signing"}
        disabled={!allowed || walletMaySend}
        describedBy={describedBy}
        onSign={() => {
          sign().catch(showFailure);
        }}
      />
      {!walletMaySend && (
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          onClick={() => decline("rejected")}
        >
          {t(locale, "browserConnector.wallet.decline")}
        </button>
      )}
    </>
  );
  let content: React.ReactNode = null;
  if (step.kind === "returned") {
    content = (
      <>
        {step.transaction && (
          <a
            href={getTransactionLink(
              step.transaction.chainId,
              step.transaction.hash
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-break-all tw-font-mono tw-text-sm tw-text-primary-300 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
          >
            {t(locale, "browserConnector.tx.explorer")}
          </a>
        )}
        <a
          href={step.deepLink}
          className={`${BUTTON_CLASS} tw-inline-flex tw-items-center tw-justify-center tw-no-underline`}
        >
          {t(locale, "browserConnector.openApp")}
        </a>
      </>
    );
  } else if (!expired && verified.kind === "refused") {
    content = (
      <div className="tw-flex tw-flex-wrap tw-gap-3">
        {CONTINUE_ON_SITE.has(displayedRefusal(verified)) && (
          <ContinueOnSite locale={locale} onFollow={() => decline("refused")} />
        )}
        {walletMaySend ? (
          <p className="tw-m-0 tw-w-full tw-text-sm tw-text-iron-200">
            {t(locale, "browserConnector.wallet.withWallet")}
          </p>
        ) : (
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() => decline("refused")}
          >
            {t(locale, "browserConnector.wallet.tellApp")}
          </button>
        )}
      </div>
    );
  } else if (
    !expired &&
    verified.kind === "ready" &&
    verified.description.kind === "transaction" &&
    verified.fragment.request.method === "eth_sendTransaction"
  ) {
    const { request, envelope } = verified.fragment;
    content = (
      <BrowserWalletTransactionView
        locale={locale}
        request={request}
        description={verified.description.transaction}
        expiresAt={envelope.expiresAt}
      >
        {(allowed, describedBy) =>
          walletControls(request, allowed, describedBy)
        }
      </BrowserWalletTransactionView>
    );
  } else if (
    !expired &&
    verified.kind === "ready" &&
    verified.description.kind === "market" &&
    (verified.description.trade.action === "list" ||
      verified.description.trade.action === "offer")
  ) {
    const { request, envelope } = verified.fragment;
    content = (
      <BrowserWalletMarketOrderView
        locale={locale}
        address={request.address}
        requestKey={JSON.stringify(request)}
        order={verified.description.trade}
        expiresAt={envelope.expiresAt}
      >
        {(allowed, describedBy) =>
          walletControls(request, allowed, describedBy)
        }
      </BrowserWalletMarketOrderView>
    );
  } else if (
    !expired &&
    verified.kind === "ready" &&
    verified.description.kind === "market" &&
    (verified.description.trade.action === "buy" ||
      verified.description.trade.action === "cancel" ||
      verified.description.trade.action === "approve" ||
      verified.description.trade.action === "accept") &&
    verified.fragment.request.method === "eth_sendTransaction"
  ) {
    const { request, envelope } = verified.fragment;
    content = (
      <BrowserWalletMarketView
        locale={locale}
        request={request}
        trade={verified.description.trade}
        expiresAt={envelope.expiresAt}
      >
        {(allowed, describedBy) =>
          walletControls(request, allowed, describedBy)
        }
      </BrowserWalletMarketView>
    );
  } else if (
    !expired &&
    verified.kind === "ready" &&
    verified.description.kind === "safeTx"
  ) {
    const { request } = verified.fragment;
    content = (
      <BrowserWalletSafeTxView
        locale={locale}
        signer={request.address}
        requestKey={JSON.stringify(request)}
        description={verified.description.safeTx}
      >
        {(allowed, describedBy) =>
          walletControls(request, allowed, describedBy)
        }
      </BrowserWalletSafeTxView>
    );
  } else if (
    !expired &&
    verified.kind === "ready" &&
    verified.description.kind !== "transaction" &&
    verified.description.kind !== "safeTx" &&
    verified.description.kind !== "market"
  ) {
    const { request } = verified.fragment;
    const { description } = verified;
    // Known to be wrong or not checkable: nothing to sign, so no Sign button.
    const feeRefused =
      (feeBlocked && feeCurrency.state !== "checking") ||
      (recipientBlocked && transferRecipient.state !== "checking");
    content = (
      <>
        <p className="tw-m-0 tw-text-sm [overflow-wrap:anywhere]">
          {t(locale, signatureIntroKey(description.kind), {
            address: request.address,
          })}
        </p>
        {description.kind === "network" ? (
          <BrowserWalletNetworkView
            locale={locale}
            network={description.network}
            details={description.details}
            feeCurrency={feeCurrency.state}
            onRetryFeeCurrency={feeCurrency.retry}
            recipient={transferRecipient.state}
            onRetryRecipient={transferRecipient.retry}
            joinConfirmed={joinConfirmed}
            onJoinConfirmedChange={setJoinConfirmed}
          />
        ) : (
          <>
            <Details description={description} locale={locale} />
            <p className="tw-m-0 tw-text-sm tw-text-iron-300">
              {t(locale, "browserConnector.wallet.safety")}
            </p>
          </>
        )}
        <div className="tw-flex tw-flex-wrap tw-gap-3">
          {feeRefused ? (
            // 6529.io in a browser has no settle flow yet to continue in: a
            // settle says to start again in 6529 Desktop instead.
            !isSettle(request) && (
              <ContinueOnSite
                locale={locale}
                secondary
                onFollow={() => decline("refused")}
              />
            )
          ) : (
            <WalletGate
              locale={locale}
              request={request}
              signing={step.kind === "signing"}
              disabled={networkBlocked}
              onSign={() => {
                sign().catch(showFailure);
              }}
            />
          )}
          <button
            type="button"
            className={SECONDARY_BUTTON_CLASS}
            onClick={() =>
              decline(
                // Refused once the fee token is known to be wrong or cannot
                // be checked; a plain decline while it is still checking.
                feeRefused ? "refused" : "rejected"
              )
            }
          >
            {t(locale, "browserConnector.wallet.decline")}
          </button>
        </div>
      </>
    );
  }

  return (
    <main className="tw-flex tw-min-h-screen tw-items-start tw-justify-center tw-bg-black tw-px-4 tw-py-8 tw-text-white">
      <section className="tw-flex tw-w-full tw-max-w-xl tw-flex-col tw-gap-4 tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-6">
        <h1 className="tw-m-0 tw-text-xl tw-font-semibold">
          {t(locale, "browserConnector.wallet.title")}
        </h1>
        {fragment && (
          <p className="tw-m-0 tw-rounded-lg tw-border tw-border-solid tw-border-primary-400 tw-p-3 tw-text-sm tw-font-semibold">
            {t(locale, "browserConnector.wallet.code", {
              code: walletRequestCode(fragment.envelope.id),
            })}
          </p>
        )}
        <div
          ref={alertRef}
          role="alert"
          className={`${ALERT_BOX_CLASS} empty:tw-hidden`}
        >
          {messages.alert}
        </div>
        <output
          aria-live="polite"
          aria-atomic="true"
          className="tw-block tw-text-sm empty:tw-hidden"
        >
          {messages.status}
        </output>
        {content}
      </section>
    </main>
  );
}
