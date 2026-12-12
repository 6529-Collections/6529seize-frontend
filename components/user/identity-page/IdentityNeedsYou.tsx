"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import type { SupportedLocale } from "@/i18n/locales";
import type { WaitingApproval } from "@/lib/identity-page/chainReads";
import { formatMoney } from "@/lib/identity-page/formatMoney";
import { isTransactionsPageOn } from "@/lib/identity-page/switches";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { shortWallet } from "./IdentityRing";
import { ChainReadState } from "./identityPageUi";
import { useWaitingApprovals, useWalletHoldings } from "./useIdentityChain";

const ROW_CLASS =
  "tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-4 tw-gap-y-1 tw-text-sm tw-text-iron-200 sm:tw-grid-cols-[minmax(0,1fr)_auto]";

/** One row: what waits, and on the same line what to do about it. */
function NeedsRow({
  text,
  action,
}: {
  readonly text: string;
  readonly action: ReactNode;
}) {
  return (
    <li className={ROW_CLASS} data-needs-row="">
      <span>{text}</span>
      <span className="sm:tw-text-right">{action}</span>
    </li>
  );
}

/** Where 6529.io has no screen for it: plain words, no button. */
function InApp({ text }: { readonly text: string }) {
  return (
    <span className="tw-text-[13px] tw-text-iron-400" data-needs-in-app="">
      {text}
    </span>
  );
}

/** Who a payment goes to, in words; null when it wasn't read. */
function recipientWords(
  locale: SupportedLocale,
  recipient: WaitingApproval["recipient"]
): string | null {
  if (recipient === null) return null;
  if (recipient.kind === "wallet") return shortWallet(recipient.wallet);
  return t(locale, "identityPage.needs.anIdentity");
}

/** A shared wallet's payment row: its amount and recipient when read. */
function approvalText(locale: SupportedLocale, row: WaitingApproval): string {
  const recipient = recipientWords(locale, row.recipient);
  const params = {
    amount: row.amount === null ? "" : formatMoney(locale, row.amount),
    // The shared wallet by its handle when it has one, else its address.
    wallet: row.sharedHandle ?? shortWallet(row.sharedWallet),
    recipient: recipient ?? "",
  };
  const payment = paymentWords(
    locale,
    row.amount !== null,
    recipient !== null,
    params
  );
  // Who has approved so far, left out until someone has.
  if (row.approvedSoFar <= 0) return payment;
  return t(
    locale,
    row.approvedSoFar === 1
      ? "identityPage.needs.approvedSoFar.one"
      : "identityPage.needs.approvedSoFar.other",
    { payment, count: formatInteger(locale, row.approvedSoFar) }
  );
}

/** "A payment … waits for your approval", with what of it was read. */
function paymentWords(
  locale: SupportedLocale,
  hasAmount: boolean,
  hasRecipient: boolean,
  params: Record<string, string>
): string {
  if (hasAmount && hasRecipient) {
    return t(locale, "identityPage.needs.approvalPayment", params);
  }
  if (hasAmount) return t(locale, "identityPage.needs.approvalAmount", params);
  if (hasRecipient) return t(locale, "identityPage.needs.approvalTo", params);
  return t(locale, "identityPage.needs.approval", params);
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
  if (!claims.length && !waiting.length && !failed) {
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
      className="tw-mb-4 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/[0.06] tw-p-4"
      data-identity-needs-you=""
    >
      <h2
        id="identity-needs-you-heading"
        className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-50"
      >
        {t(locale, "identityPage.needs.heading")}
      </h2>
      {failed ? (
        <div className="tw-mt-2">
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
      <ul className="tw-m-0 tw-mt-2 tw-list-none tw-space-y-2 tw-p-0">
        {claims.map((row) => (
          <NeedsRow
            key={`claim-${row.wallet}`}
            text={t(locale, "identityPage.needs.claim", {
              amount: formatMoney(locale, row.waiting),
              wallet: shortWallet(row.wallet),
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
