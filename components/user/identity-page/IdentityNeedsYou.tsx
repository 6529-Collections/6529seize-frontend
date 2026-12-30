"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatInteger } from "@/i18n/format";
import { t, tRich, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import type { SupportedLocale } from "@/i18n/locales";
import type { WaitingApproval } from "@/lib/identity-page/chainReads";
import { formatMoney } from "@/lib/identity-page/formatMoney";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { shortWallet } from "./shortWallet";
import { ChainReadState } from "./identityPageUi";
import { useWaitingApprovals, useWalletHoldings } from "./useIdentityChain";

function NeedsRow({
  text,
  action,
}: {
  readonly text: ReactNode;
  readonly action: ReactNode;
}) {
  return (
    <li
      className="tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-6 tw-gap-y-1 tw-border-0 tw-border-t tw-border-solid tw-border-primary-400/[0.14] tw-py-3 sm:tw-grid-cols-[minmax(0,1fr)_auto] sm:tw-py-2.5"
      data-needs-row=""
    >
      <span className="tw-min-w-0 tw-text-[13px] tw-leading-[18px] tw-text-iron-400 [overflow-wrap:anywhere]">
        {text}
      </span>
      <span className="tw-text-[13px] tw-font-medium tw-leading-[18px] tw-text-iron-300 [overflow-wrap:anywhere] sm:tw-max-w-56 sm:tw-text-end">
        {action}
      </span>
    </li>
  );
}

/** Where 6529.io has no screen for it: plain words, no button. */
function InApp({ text }: { readonly text: string }) {
  return <span data-needs-in-app="">{text}</span>;
}

function walletAddress(wallet: string, key: "wallet" | "recipient" = "wallet") {
  return (
    <bdi key={key} dir="ltr" className="tw-whitespace-nowrap">
      {shortWallet(wallet)}
    </bdi>
  );
}

function needsMessage(
  locale: SupportedLocale,
  key: MessageKey,
  params: {
    readonly amount: string | null;
    readonly wallet: ReactNode;
    readonly recipient?: ReactNode;
  }
) {
  const amount =
    params.amount === null ? null : (
      <bdi key="amount" className="tw-text-sm tw-font-semibold tw-text-white">
        {formatMoney(locale, params.amount)}
      </bdi>
    );
  const parts = tRich<ReactNode>(locale, key, { ...params, amount });
  if (!amount) {
    return (
      <span className="tw-text-sm tw-font-medium tw-text-iron-200">
        {parts}
      </span>
    );
  }
  // Only break after the currency when the amount precedes the wallets.
  const index = parts.indexOf(amount);
  const suffix = parts[index + 1];
  const unit = t(locale, "identityPage.wallets.amount", { amount: "" });
  if (
    index < 0 ||
    parts.indexOf(params.wallet) < index ||
    typeof suffix !== "string" ||
    !suffix.startsWith(unit)
  ) {
    return parts;
  }
  return (
    <>
      <span className="tw-mb-0.5 tw-block tw-text-sm tw-font-medium tw-text-iron-200">
        {parts.slice(0, index)}
        <bdi dir="ltr">
          {amount}
          <span className="tw-text-iron-400">{unit}</span>
        </bdi>
      </span>
      {suffix.slice(unit.length)}
      {parts.slice(index + 2)}
    </>
  );
}

function paymentKey({ amount, recipient }: WaitingApproval): MessageKey {
  if (amount !== null) {
    return recipient
      ? "identityPage.needs.approvalPayment"
      : "identityPage.needs.approvalAmount";
  }
  return recipient
    ? "identityPage.needs.approvalTo"
    : "identityPage.needs.approval";
}

function approvalText(locale: SupportedLocale, row: WaitingApproval) {
  const payment = needsMessage(locale, paymentKey(row), {
    amount: row.amount,
    wallet:
      row.sharedHandle === null ? (
        walletAddress(row.sharedWallet)
      ) : (
        <bdi key="handle" dir="auto">
          {row.sharedHandle}
        </bdi>
      ),
    recipient:
      row.recipient?.kind === "wallet"
        ? walletAddress(row.recipient.wallet, "recipient")
        : t(locale, "identityPage.needs.anIdentity"),
  });
  if (row.approvedSoFar <= 0) return payment;
  return tRich<ReactNode>(
    locale,
    row.approvedSoFar === 1
      ? "identityPage.needs.approvedSoFar.one"
      : "identityPage.needs.approvedSoFar.other",
    {
      payment: <Fragment key="payment">{payment}</Fragment>,
      count: formatInteger(locale, row.approvedSoFar),
    }
  );
}

/**
 * "Anything that needs you", above the tabs on your own identity only:
 * $fake6529 waiting for one of your wallets to claim, and a shared
 * wallet's payment waiting for your approval, each with what to do.
 * 6529.io claims only once its Transactions page ships; until then, and
 * for approvals, the row says to use the validator app. Nothing waiting,
 * nothing shows.
 */
export default function IdentityNeedsYou({
  profile,
}: {
  readonly profile: ApiIdentity;
}) {
  const locale = useBrowserLocale();
  const hydrated = useHasHydrated();
  const { connectedProfile } = useAuth();
  const isOwn = hydrated && isOwnIdentity(connectedProfile, profile);
  const summary = useIdentityChainSummary(profile);
  const wallets = isOwn ? summary.wallets : [];
  const holdings = useWalletHoldings(wallets);
  const approvals = useWaitingApprovals(wallets, isOwn);
  if (!isOwn) {
    return null;
  }
  const claims = (holdings.data ?? []).filter((row) => row.waiting !== "0");
  const waiting = approvals.data ?? [];
  // A read that failed says so, with Try again: what waits may be unread.
  const failed = holdings.isError || approvals.isError;
  const count = claims.length + waiting.length;
  if (!count && !failed) {
    return null;
  }
  const claimAction = isTransactionsPageOn() ? (
    <Link
      href="/transactions/claim"
      className="desktop-hover:hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300 tw-no-underline"
    >
      {t(locale, "identityPage.needs.claimAction")}
    </Link>
  ) : (
    <InApp text={t(locale, "identityPage.needs.claimInApp")} />
  );
  return (
    <section
      aria-labelledby="identity-needs-you-heading"
      className="tw-mb-3 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/[0.06] tw-px-4"
      data-identity-needs-you=""
    >
      <h2
        id="identity-needs-you-heading"
        className="tw-m-0 tw-pb-2.5 tw-pt-3 tw-text-sm tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "identityPage.needs.heading")}
        {count > 0 && (
          <span
            aria-hidden="true"
            className="tw-ms-1.5 tw-font-medium tw-text-iron-400"
          >
            {formatInteger(locale, count)}
          </span>
        )}
      </h2>
      {failed ? (
        <div className="tw-pb-3">
          <ChainReadState
            state="error"
            errorText={t(locale, "identityPage.needs.readError")}
            onRetry={() => {
              if (holdings.isError) void holdings.refetch();
              if (approvals.isError) void approvals.refetch();
            }}
          />
        </div>
      ) : null}
      <ul className="tw-m-0 tw-list-none tw-p-0">
        {claims.map((row) => (
          <NeedsRow
            key={`claim-${row.wallet}`}
            text={needsMessage(locale, "identityPage.needs.claim", {
              amount: row.waiting,
              wallet: walletAddress(row.wallet),
            })}
            action={claimAction}
          />
        ))}
        {waiting.map((row) => (
          <NeedsRow
            key={`approval-${row.proposalId}`}
            text={approvalText(locale, row)}
            action={
              <InApp text={t(locale, "identityPage.needs.approveInApp")} />
            }
          />
        ))}
      </ul>
    </section>
  );
}
