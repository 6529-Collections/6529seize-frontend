"use client";

import Link from "next/link";
import { useAuth } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { isOwnIdentity } from "@/helpers/ProfileHelpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatDecimalString, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";
import { useIdentityChainSummary } from "./IdentityHeaderChain";
import { shortWallet } from "./IdentityRing";
import { useWaitingApprovals, useWalletHoldings } from "./useIdentityChain";

/**
 * "Anything that needs you", above the tabs on your own identity only:
 * $fake6529 waiting for one of your wallets to claim, and a shared
 * wallet's payment waiting for your approval. Nothing waiting, nothing
 * shows.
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
  if (!claims.length && !waiting.length) {
    return null;
  }
  const walletsHref = `/${encodeURIComponent(
    (profile.handle ?? summary.wallets[0] ?? "").toLowerCase()
  )}/wallets`;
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
      <ul className="tw-m-0 tw-mt-2 tw-list-none tw-space-y-2 tw-p-0">
        {claims.map((row) => (
          <li
            key={`claim-${row.wallet}`}
            className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2 tw-text-sm tw-text-iron-200"
          >
            <span>
              {t(locale, "identityPage.needs.claim", {
                amount: formatDecimalString(locale, row.waiting),
                wallet: shortWallet(row.wallet),
              })}
            </span>
            <Link
              href={walletsHref}
              className="desktop-hover:hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300 tw-no-underline"
            >
              {t(locale, "identityPage.needs.open")}
            </Link>
          </li>
        ))}
        {waiting.map((row, index) => (
          <li
            key={`approval-${row.sharedWallet}-${index}`}
            className="tw-text-sm tw-text-iron-200"
          >
            {t(locale, "identityPage.needs.approval", {
              wallet: shortWallet(row.sharedWallet),
              approvals: formatInteger(locale, row.approvals),
              needed: formatInteger(locale, row.needed),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}
