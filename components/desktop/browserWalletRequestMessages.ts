/**
 * What the browser wallet page (`BrowserWalletRequestPanel`) says at each
 * step: its alert and status lines, and how a refusal is worded.
 */

import type { Hex } from "viem";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-market";
import "@/i18n/namespaces/browser-wallet-network";
import { formatDecimalString } from "@/i18n/format";
import { t } from "@/i18n/messages";
import type { ParsedWalletRequestFragment } from "@/lib/desktop/wallet-forwarding";
import type { WalletRequestRefusal } from "@/lib/desktop/walletRequestDescribe";
import { getWebsiteHost } from "./BrowserWalletGate";
import { networkTitle } from "./BrowserWalletNetworkView";
import type { Verified } from "./useVerifiedWalletRequest";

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
export const CONTINUE_ON_SITE: ReadonlySet<DisplayedRefusal> = new Set([
  "unknown-message",
  "unknown-typed-data",
  "network-rule",
  "unknown-transaction",
  "transaction-rule",
  "market-rule",
  "safe-tx-rule",
]);

export type Step =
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

export function getMessages(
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
export const isSettle = (request: Request): boolean =>
  request.method === "eth_signTypedData_v4" &&
  request.typedData.domain["name"] === "6529 Network" &&
  request.typedData.primaryType === "SettlementRequest";

/**
 * The refusal as worded on the page: a settle refused by the 6529 Network
 * rules (its lane, signer, decision, entries or fee) gets the settle wording.
 */
export function displayedRefusal(
  verified: Extract<Verified, { readonly kind: "refused" }>
): DisplayedRefusal {
  return verified.refusal === "network-rule" &&
    isSettle(verified.fragment.request)
    ? "settle-rule"
    : verified.refusal;
}
