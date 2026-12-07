import {
  parseWalletRequest,
  type WalletRequest,
} from "@/lib/desktop/wallet-forwarding";
import { shortWalletPayloadHash } from "@/lib/desktop/walletRequestContext";
import { describeWalletRequest } from "@/lib/desktop/walletRequestDescribe";
import { loadDesktopTrades } from "@/lib/desktop/wallet-market/capability";
import { desktopWalletTrades } from "@/lib/desktop/wallet-market/trades";
import {
  desktopWalletAcceptsContext,
  desktopWalletSignsNetwork,
  desktopWalletSignsSafeTx,
  showDesktopWalletRefusal,
  showDesktopWalletSafeTxRefusal,
  showDesktopWalletTransactionRefusal,
} from "@/services/desktop/desktopBrowserWallet";
import { takeWalletRequestContext } from "@/services/desktop/walletRequestContexts";
import type { PreparedWalletRequest } from "@/wagmiConfig/desktopBrowserWalletConnector";
import { appRefusedTransactionError } from "./forwardedTransactionFailures";

// The connector's transaction failure handling, loaded with this module.
export {
  forwardWalletRequest,
  refuseForwardedTransaction,
} from "./forwardedTransactionFailures";

// This module loads when the 6529 Desktop connector installs (never on the
// web): read which trades this 6529 Desktop forwards, and keep its late
// transaction reports from now on, so the first load carries neither.
void loadDesktopTrades();

/**
 * The content remembered for this message, only when the shell accepts it
 * and the browser page would accept it, show it (its hash matches) and fit
 * it in the request; otherwise none, and the page shows the fingerprint.
 */
function contextFor(
  request: Extract<WalletRequest, { method: "personal_sign" }>,
  text: string,
  origin: string
): string | undefined {
  const context = takeWalletRequestContext(text);
  if (context === undefined || !desktopWalletAcceptsContext()) return undefined;
  // Validated again on purpose, with the context: the same rules the shell
  // and the browser page apply (size, then hash match) decide whether it goes.
  const { method, message, address, chainId } = request;
  const withContext = parseWalletRequest(
    { method, params: [message, address], address, chainId, context },
    [chainId]
  );
  if (!withContext.ok) return undefined;
  const described = describeWalletRequest(withContext.value, origin);
  return described.ok &&
    described.value.kind === "message" &&
    described.value.content !== null
    ? context
    : undefined;
}

/**
 * Says why in the app and refuses. A listing or offer is a signature: the
 * signature refusal words it. A transaction throws its refusal, marked as
 * never reaching the shell, so the market knows the wallet was not asked.
 */
function refuse(request: WalletRequest): null {
  if (request.method !== "eth_sendTransaction") {
    showDesktopWalletRefusal();
    return null;
  }
  showDesktopWalletTransactionRefusal();
  throw appRefusedTransactionError("refused");
}

/**
 * The browser page's allow-list, applied before the shell is asked: a
 * request the page would refuse (a message or typed data it cannot
 * describe, a transaction outside the transaction rules) shows "Continue
 * in your browser" instead of opening the page.
 * A 6529 Network signature goes only to a 6529 Desktop that reports this
 * website's network table.
 * For a drop or decision signature it adds the content behind the payload
 * hash when it can, and the short fingerprint the waiting dialog shows.
 * The connector has already validated the request itself.
 */
export function walletForwardingPrecheck(
  request: WalletRequest
): PreparedWalletRequest | null {
  const origin = globalThis.location.origin;
  const described = describeWalletRequest(request, origin);
  // A trade goes only to a 6529 Desktop with the same market table.
  if (
    !described.ok ||
    (described.value.kind === "market" &&
      !desktopWalletTrades(described.value.trade.action))
  ) {
    return refuse(request);
  }
  // A Safe transaction goes only to a 6529 Desktop with the same SafeTx table.
  if (described.value.kind === "safeTx" && !desktopWalletSignsSafeTx()) {
    showDesktopWalletSafeTxRefusal();
    return null;
  }
  // A 6529 Network change (and the fee drip) goes only to a 6529 Desktop
  // with the same network table.
  const isNetwork =
    described.value.kind === "network" ||
    (described.value.kind === "message" &&
      described.value.format === "networkDrip");
  if (isNetwork && !desktopWalletSignsNetwork()) {
    showDesktopWalletRefusal();
    return null;
  }
  if (
    described.value.kind !== "message" ||
    request.method !== "personal_sign"
  ) {
    return { fingerprint: null };
  }
  const { payloadHash } = described.value;
  if (payloadHash === null) return { fingerprint: null };
  const context = contextFor(request, described.value.text, origin);
  return {
    fingerprint: shortWalletPayloadHash(payloadHash),
    ...(context === undefined ? {} : { context }),
  };
}
