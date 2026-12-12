"use client";

import type { Hex } from "viem";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { shortWallet } from "@/lib/chain-identity/signers";
import { ChainReadState } from "./identityPageUi";

/**
 * Where your identity's changes sit on a tab, while they don't show yet:
 * "Reading the 6529 chain…", or that the read failed, with Try again.
 */
export function OwnToolsReadState({
  state,
  onRetry,
}: {
  readonly state: "reading" | "error" | null;
  readonly onRetry: () => void;
}) {
  const locale = useBrowserLocale();
  if (state === null) {
    return null;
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
 * "Signs with 0x5eed…a1b2": the wallet the tab's changes are signed with,
 * in lower case as the tab's other lines show wallets, whatever case the
 * connected wallet reports it in.
 */
export function SigningWallet({ wallet }: { readonly wallet: Hex }) {
  const locale = useBrowserLocale();
  const lower = wallet.toLowerCase();
  return (
    <p
      className="tw-m-0 tw-text-[13px] tw-text-iron-400"
      data-signing-wallet={lower}
    >
      {t(locale, "identityPage.own.signsWith", {
        wallet: shortWallet(lower),
      })}
    </p>
  );
}
