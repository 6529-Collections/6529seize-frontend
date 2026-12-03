"use client";

import { getAddress } from "viem";
import { useAccount, useSwitchChain } from "wagmi";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { publicEnv } from "@/config/env";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import type { ParsedWalletRequestFragment } from "@/lib/desktop/wallet-forwarding";

/**
 * The browser wallet page's controls: its button styles, "Continue on
 * {site}", and the gate before the wallet prompt (a connected wallet, the
 * requested account, the requested network).
 */

type Locale = ReturnType<typeof useBrowserLocale>;
type Request = ParsedWalletRequestFragment["request"];

/**
 * "Continue on {site}": opens the website in a new tab; `onFollow` tells
 * 6529 Desktop the request is over.
 */
export function ContinueOnSite({
  locale,
  onFollow,
  secondary = false,
}: {
  readonly locale: Locale;
  readonly onFollow: () => void;
  /** Styled as a secondary action (beside Decline, with nothing to sign). */
  readonly secondary?: boolean;
}) {
  return (
    <a
      href={publicEnv.BASE_ENDPOINT}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onFollow}
      className={`${secondary ? SECONDARY_BUTTON_CLASS : BUTTON_CLASS} tw-inline-flex tw-items-center tw-justify-center tw-no-underline`}
    >
      {t(locale, "browserConnector.wallet.continueOn", {
        site: getWebsiteHost(),
      })}
    </a>
  );
}

/** The website's host for this build, for "Continue on {site}" copy. */
export function getWebsiteHost(): string {
  try {
    return new URL(publicEnv.BASE_ENDPOINT).host;
  } catch {
    return "6529.io";
  }
}

export const BUTTON_CLASS =
  "tw-min-h-11 tw-rounded-lg tw-border-0 tw-bg-white tw-px-5 tw-py-2.5 tw-font-semibold tw-text-black focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 disabled:tw-opacity-50";
export const SECONDARY_BUTTON_CLASS =
  "tw-min-h-11 tw-rounded-lg tw-border tw-border-solid tw-border-iron-600 tw-bg-transparent tw-px-5 tw-py-2.5 tw-font-semibold tw-text-white focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400";

/**
 * What stands between the user and the wallet prompt: a connected wallet,
 * the requested account, and (for typed data bound to a chain, and for
 * every transaction) the requested network. Only then is there a Sign (or
 * Send) button; `disabled` holds it back while checks are open.
 */
export function WalletGate({
  locale,
  request,
  signing,
  onSign,
  disabled = false,
  describedBy,
}: {
  readonly locale: Locale;
  readonly request: Request;
  readonly signing: boolean;
  readonly onSign: () => void;
  readonly disabled?: boolean;
  /** The id of what explains whether the button is offered. */
  readonly describedBy?: string;
}) {
  const { seizeConnect, seizeDisconnect } = useSeizeConnectContext();
  const live = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const address = request.address;
  const connected =
    live.isConnected && live.address ? live.address.toLowerCase() : null;

  if (connected === null) {
    return (
      <>
        <p className="tw-m-0 tw-w-full tw-text-sm [overflow-wrap:anywhere]">
          {t(locale, "browserConnector.wallet.connectIntro", { address })}
        </p>
        <button type="button" className={BUTTON_CLASS} onClick={seizeConnect}>
          {t(locale, "browserConnector.connect")}
        </button>
      </>
    );
  }
  if (connected !== address.toLowerCase()) {
    // Both accounts in the same (checksummed) form, each on its own line.
    return (
      <>
        <div className="tw-flex tw-w-full tw-flex-col tw-gap-1 tw-text-sm">
          <p className="tw-m-0">
            {t(locale, "browserConnector.wallet.switchAccount.connected")}
          </p>
          <p className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
            {checksummed(connected)}
          </p>
          <p className="tw-m-0 tw-mt-2">
            {t(locale, "browserConnector.wallet.switchAccount.requested")}
          </p>
          <p className="tw-m-0 tw-break-all tw-font-mono tw-text-iron-100">
            {checksummed(address)}
          </p>
          <p className="tw-m-0 tw-mt-2">
            {t(locale, "browserConnector.wallet.switchAccount.action")}
          </p>
        </div>
        <button
          type="button"
          className={SECONDARY_BUTTON_CLASS}
          onClick={() => {
            seizeDisconnect().catch(() => undefined);
          }}
        >
          {t(locale, "browserConnector.wallet.disconnect")}
        </button>
      </>
    );
  }
  if (needsNetwork(request, live.chainId)) {
    return (
      <>
        <p className="tw-m-0 tw-w-full tw-text-sm">
          {t(locale, "browserConnector.wallet.switchNetwork")}
        </p>
        <button
          type="button"
          className={BUTTON_CLASS}
          onClick={() => {
            switchChainAsync({ chainId: request.chainId }).catch(
              () => undefined
            );
          }}
        >
          {t(locale, "browserConnector.wallet.switchNetworkAction")}
        </button>
      </>
    );
  }
  const isTransaction = request.method === "eth_sendTransaction";
  return (
    <button
      type="button"
      className={BUTTON_CLASS}
      disabled={disabled}
      aria-disabled={signing}
      aria-describedby={describedBy}
      onClick={() => {
        if (!signing && !disabled) onSign();
      }}
    >
      {t(
        locale,
        isTransaction
          ? "browserConnector.tx.send"
          : "browserConnector.wallet.sign"
      )}
    </button>
  );
}

/** An address in its checksummed form (as given when it is not one). */
function checksummed(value: string): string {
  try {
    return getAddress(value);
  } catch {
    return value;
  }
}

/**
 * A transaction is sent on its chain only; typed data bound to a chain is
 * signed on that chain only.
 */
export const needsNetwork = (request: Request, chainId: number | undefined) => {
  if (request.method === "eth_sendTransaction") {
    return chainId !== request.chainId;
  }
  return (
    request.method === "eth_signTypedData_v4" &&
    request.typedData.domain["chainId"] !== undefined &&
    chainId !== request.chainId
  );
};
