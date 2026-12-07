import {
  InternalRpcError,
  UnauthorizedProviderError,
  UnsupportedProviderMethodError,
  UserRejectedRequestError,
} from "viem";
import type {
  WalletBridgeResponse,
  WalletRequestInput,
} from "@/lib/desktop/wallet-forwarding";
import {
  runDesktopWalletRequest,
  showDesktopWalletTransactionRefusal,
} from "@/services/desktop/desktopBrowserWallet";

/**
 * What a forwarded transaction's failure says beyond its EIP-1193 code: the
 * shell's code and reason (for example `not-signed-in` with `no-session`,
 * refused before the browser page had it, or with `signed-out`, ended while
 * the page could still send) and any hash the wallet returned. Refusals
 * before the shell was asked carry the reason `app-refused`.
 */
interface ForwardedFailure {
  readonly code: string;
  readonly reason?: string | undefined;
  readonly transactionHash?: string | undefined;
}

const PROVIDER_ERRORS: Readonly<Record<string, (cause: Error) => Error>> = {
  rejected: (cause) => new UserRejectedRequestError(cause),
  "not-signed-in": (cause) => new UnauthorizedProviderError(cause),
  "wrong-account": (cause) => new UnauthorizedProviderError(cause),
  unsupported: (cause) => new UnsupportedProviderMethodError(cause),
  refused: (cause) => new UnsupportedProviderMethodError(cause),
  invalid: (cause) => new UnsupportedProviderMethodError(cause),
};

/**
 * The provider error for a forwarded transaction's failure, with the
 * failure on it as `desktopForwarding`. It uses the connector's EIP-1193
 * classes, except that a transaction cancelled or timed out in the app is
 * not a user rejection (4001), which callers read as "not sent": the browser
 * may still send it.
 */
export function forwardedTransactionError(failure: ForwardedFailure): Error {
  const cause = new Error(`Forwarded transaction: ${failure.code}.`);
  const build =
    PROVIDER_ERRORS[failure.code] ??
    ((reason: Error) => new InternalRpcError(reason));
  return Object.assign(build(cause), { desktopForwarding: failure });
}

/** A transaction refused before the shell was asked (the wallet never was). */
export const appRefusedTransactionError = (code: string): Error =>
  forwardedTransactionError({ code, reason: "app-refused" });

/**
 * The connector's `runRequest` inside 6529 Desktop. A transaction that fails
 * throws its forwarded error instead of returning the failure, so the
 * shell's code, reason and hash reach the market; a host market-rule refusal
 * of a transaction gets the transaction wording in the app's dialog.
 * Signatures are answered as before.
 */
export async function forwardWalletRequest(
  request: WalletRequestInput,
  fingerprint: string | null
): Promise<WalletBridgeResponse> {
  const response = await runDesktopWalletRequest(request, fingerprint);
  if (response.ok || request.method !== "eth_sendTransaction") return response;
  if (response.reason === "market-rule") showDesktopWalletTransactionRefusal();
  throw forwardedTransactionError(response);
}

/**
 * The connector's `onTransactionRefused`: the app's notice, then a refusal
 * marked as never reaching the shell.
 */
export function refuseForwardedTransaction(): never {
  showDesktopWalletTransactionRefusal();
  throw appRefusedTransactionError("unsupported");
}
