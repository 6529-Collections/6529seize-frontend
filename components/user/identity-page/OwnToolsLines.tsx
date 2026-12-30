"use client";

import type { Hex } from "viem";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatList } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { shortWallet } from "@/lib/chain-identity/signers";
import { ChainReadState } from "./identityPageUi";

/**
 * How the chain's reads for your identity's changes stand while the
 * changes don't show: still coming ("reading"), failed once and tried
 * again ("slow"), failed after the last try ("error"); null once they show
 * or where they don't apply.
 */
export type OwnToolsState = "reading" | "slow" | "error" | null;

/**
 * Whether a read stands in the way of the changes: its first try is still
 * out ("reading"), a try failed and the next is coming ("slow"), or the
 * last failed ("error").
 */
export function ownReadState(read: {
  readonly isError: boolean;
  readonly isLoading: boolean;
  readonly failureCount: number;
}): OwnToolsState {
  if (read.isError) {
    return "error";
  }
  if (read.isLoading) {
    return read.failureCount > 0 ? "slow" : "reading";
  }
  return null;
}

/**
 * Where your identity's changes sit on a tab, while they don't show yet:
 * "Reading the 6529 chain…"; once a try has failed, that the chain is slow
 * to answer, with Try again at once; after the last try, that it couldn't
 * be reached, with Try again.
 */
export function OwnToolsReadState({
  state,
  onRetry,
}: {
  readonly state: OwnToolsState;
  readonly onRetry: () => void;
}) {
  const locale = useBrowserLocale();
  if (state === null) {
    return null;
  }
  if (state === "slow") {
    return (
      <div className="tw-mb-4" data-own-tools-state={state}>
        <div
          role="status"
          className="tw-flex tw-flex-wrap tw-items-center tw-gap-3"
        >
          <p className="tw-m-0 tw-text-sm tw-text-iron-300">
            {t(locale, "identityPage.own.slow")}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="tw-min-h-9 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-text-sm tw-font-medium tw-text-iron-100 desktop-hover:hover:tw-bg-iron-800"
          >
            {t(locale, "identityPage.common.retry")}
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="tw-mb-4" data-own-tools-state={state}>
      <ChainReadState
        state={state}
        onRetry={onRetry}
        errorText={t(locale, "identityPage.own.readError")}
      />
    </div>
  );
}

/**
 * The identity's wallets to connect for its changes, less the ones to
 * leave out: the wallet signed in, and any the chain has in its other
 * identity. Reads made at two heights can both name a wallet that moved
 * between them.
 */
export function walletsToConnect(
  wallets: readonly string[],
  leaveOut: readonly string[]
): readonly string[] {
  const out = new Set(leaveOut.map((wallet) => wallet.toLowerCase()));
  return wallets.filter((wallet) => !out.has(wallet.toLowerCase()));
}

/** The wallets to connect, as a line names them: "0x5eed…a1b2, 0xa1c4…9f02". */
export const walletList = (
  locale: SupportedLocale,
  wallets: readonly string[]
): string =>
  formatList(locale, wallets.map(shortWallet), {
    type: "unit",
    style: "short",
  });

/**
 * Where a tab's changes sit when the wallet signed in can't make them: one
 * line that names the identity's wallets to connect instead.
 */
export function OwnToolsConnectLine({ text }: { readonly text: string }) {
  return (
    <p
      className="tw-mb-4 tw-mt-0 tw-text-sm tw-text-iron-300"
      data-own-tools-connect=""
    >
      {text}
    </p>
  );
}

/**
 * "Signs with 0x5eed…a1b2": the wallet the tab's changes are signed with,
 * in lower case as the tab's other lines show wallets, whatever case the
 * connected wallet reports it in.
 */
export function SigningWallet({
  wallet,
  profileControl = false,
}: {
  readonly wallet: Hex;
  readonly profileControl?: boolean;
}) {
  const locale = useBrowserLocale();
  const lower = wallet.toLowerCase();
  return (
    <p
      className={
        profileControl
          ? "tw-m-0 tw-text-meta tw-tabular-nums tw-leading-5 tw-text-iron-400"
          : "tw-m-0 tw-text-[13px] tw-proportional-nums tw-leading-5 tw-text-iron-400"
      }
      data-signing-wallet={lower}
    >
      {t(locale, "identityPage.own.signsWith", {
        wallet: shortWallet(lower),
      })}
    </p>
  );
}
