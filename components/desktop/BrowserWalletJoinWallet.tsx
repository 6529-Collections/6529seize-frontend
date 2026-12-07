"use client";

import { getAddress } from "viem";
import type { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/browser-wallet-network";
import { t } from "@/i18n/messages";
import { groupAddress } from "./BrowserWalletTransferRecipient";

type Locale = ReturnType<typeof useBrowserLocale>;

/**
 * The wallet a join adds, for the browser page: the address in full
 * (checksummed, in groups of four), what it can do once it has joined, and
 * the box the user must tick before Sign.
 */
export default function BrowserWalletJoinWallet({
  locale,
  joining,
  confirmed,
  onConfirmedChange,
  checkboxId,
}: {
  readonly locale: Locale;
  /** Lower-case address from the signed message. */
  readonly joining: string;
  readonly confirmed: boolean;
  readonly onConfirmedChange: (confirmed: boolean) => void;
  readonly checkboxId: string;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-amber-400/60 tw-bg-amber-950/40 tw-p-3 tw-text-amber-100">
      <p className="tw-m-0 tw-font-semibold">
        {t(locale, "browserConnector.network.join.heading")}
      </p>
      <p className="tw-m-0 tw-font-mono tw-text-lg tw-text-white">
        {/* Read out once, whole; the groups are for the eye only. */}
        <span className="tw-sr-only">{getAddress(joining)}</span>
        <span aria-hidden="true" className="tw-flex tw-flex-wrap tw-gap-x-2">
          {groupAddress(joining).map((group, index) => (
            // Groups repeat ("0000"); their position identifies them.
            <span key={`${index}:${group}`}>{group}</span>
          ))}
        </span>
      </p>
      <p className="tw-m-0 tw-text-sm">
        {t(locale, "browserConnector.network.join.warning")}
      </p>
      <label
        htmlFor={checkboxId}
        className="tw-flex tw-min-h-11 tw-items-center tw-gap-2 tw-font-semibold"
      >
        <input
          id={checkboxId}
          type="checkbox"
          checked={confirmed}
          onChange={(event) => onConfirmedChange(event.target.checked)}
          className="tw-size-5 tw-shrink-0"
        />
        {t(locale, "browserConnector.network.join.confirm")}
      </label>
    </div>
  );
}
