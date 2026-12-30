"use client";

import { getSafeCollectingSectionPath } from "@/components/delegation/safe-collecting-routes";

import { useContext, useMemo, useState, type ReactNode } from "react";

import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import ButtonLink from "@/components/utils/button/ButtonLink";
import type { ApiConsolidationRegistrationsPage } from "@/generated/models/ApiConsolidationRegistrationsPage";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiWallet } from "@/generated/models/ApiWallet";
import { amIUser } from "@/helpers/Helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { useQueries } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import UserPageIdentityStatementsConsolidatedAddressesItem from "./UserPageIdentityStatementsConsolidatedAddressesItem";
import { useConsolidationPolicy } from "@/hooks/useConsolidationPolicy";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useIdentityEditingPaused } from "@/hooks/useIdentityMovePhase";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/profile-identity-statements";
import IdentityStatementHeading from "../header/IdentityStatementHeading";
import { DelegationCenterSection } from "@/types/enums";

const WALLET_ACTION_CLASSES =
  "!tw-h-auto tw-min-h-8 tw-min-w-0 tw-max-w-full !tw-shrink !tw-whitespace-normal tw-py-1 tw-text-center [overflow-wrap:anywhere]";

/** Returns the primary wallet, falling back to the highest-TDH wallet. */
function getPrimaryAddress(profile: ApiIdentity): string | null {
  if (profile.primary_wallet) {
    return profile.primary_wallet.toLowerCase();
  }

  const wallets = profile.wallets ?? [];
  if (wallets.length === 0) {
    return null;
  }

  const [firstWallet, ...remainingWallets] = wallets;
  if (!firstWallet) {
    return null;
  }

  const highestTdhWallet = remainingWallets.reduce(
    (highest, wallet) => (wallet.tdh > highest.tdh ? wallet : highest),
    firstWallet
  );

  return highestTdhWallet.wallet.toLowerCase();
}

/** Orders wallets with the primary first, followed by descending TDH. */
function sortByPrimary(
  wallets: ApiWallet[],
  primaryAddress: string | null
): ApiWallet[] {
  return [...wallets].sort((a, b) => {
    if (a.wallet.toLowerCase() === primaryAddress) {
      return -1;
    }

    if (b.wallet.toLowerCase() === primaryAddress) {
      return 1;
    }

    return b.tdh - a.tdh;
  });
}

/**
 * Lists profile wallets and exposes consolidation registration to the connected
 * owner outside proxy mode, provided the profile has a wallet to consolidate.
 */
export default function UserPageIdentityStatementsConsolidatedAddresses({
  profile,
  header,
  walletDetails,
  walletBadge,
  walletOpenDetails,
  heading,
  countLabel,
}: {
  readonly profile: ApiIdentity;
  readonly header?: {
    readonly title: ReactNode;
    readonly total: ReactNode;
  };
  /** Replaces "{name}'s Wallet" as the card's heading. */
  readonly heading?: ReactNode;
  /**
   * Replaces "{count} of {limit} addresses" beside the heading, where the
   * consolidation's limit doesn't apply. Null is as none given.
   */
  readonly countLabel?: ReactNode;
  /** Each wallet’s balance and holdings on the 6529 Network. */
  readonly walletDetails?: ((wallet: string) => ReactNode) | undefined;
  /** Beside each wallet's address: what it does, such as running validators. */
  readonly walletBadge?: ((wallet: string) => ReactNode) | undefined;
  /** At the top of a wallet's card when it opens. */
  readonly walletOpenDetails?: ((wallet: string) => ReactNode) | undefined;
}) {
  const locale = useBrowserLocale();
  const { limits } = useConsolidationPolicy();
  const { address } = useSeizeConnectContext();
  const { activeProfileProxy } = useContext(AuthContext);
  // Setting the primary wallet and adding a wallet register on NFTDelegation,
  // which stops counting for 6529 at the move to the 6529 Network.
  const identityEditingPaused = useIdentityEditingPaused();
  const canEdit =
    amIUser({ profile, address }) &&
    !activeProfileProxy &&
    !identityEditingPaused;
  const primaryAddress = getPrimaryAddress(profile);
  const walletCount = profile.wallets?.length ?? 0;
  const atWalletLimit = !!limits && walletCount >= limits.maxWallets;
  const canAddWallet = canEdit && primaryAddress !== null;
  const showAddWallet = canAddWallet && !!limits && !atWalletLimit;
  const walletLimit = limits ? formatInteger(locale, limits.maxWallets) : "";
  const sortedByPrimary = useMemo(
    () => sortByPrimary(profile.wallets ?? [], primaryAddress),
    [primaryAddress, profile.wallets]
  );

  const [expandedWallet, setExpandedWallet] = useState<string | null>(null);

  const walletConsolidations = useQueries({
    queries: (profile.wallets ?? []).map((wallet) => ({
      queryKey: [
        QueryKey.WALLET_CONSOLIDATIONS_CHECK,
        wallet.wallet.toLowerCase(),
      ],
      queryFn: () =>
        commonApiFetch<ApiConsolidationRegistrationsPage>({
          endpoint: `consolidations/${wallet.wallet.toLowerCase()}`,
          params: {
            show_incomplete: "true",
          },
        }),
      enabled: !!address,
    })),
  });

  const showDelegationCenter =
    !!address &&
    walletConsolidations.some((walletConsolidation) =>
      walletConsolidation.data?.data.some(
        (c) =>
          c.wallet1.toLowerCase() === address.toLowerCase() ||
          c.wallet2.toLowerCase() === address.toLowerCase()
      )
    );

  const safeCollecting = (
    <AnimatePresence mode="wait" initial={false}>
      {showDelegationCenter && (
        <ButtonLink
          href="/safe-collecting"
          variant="secondary"
          size="xs"
          className={WALLET_ACTION_CLASSES}
        >
          {t(locale, "user.profile.identity.statements.delegationCenter")}
        </ButtonLink>
      )}
    </AnimatePresence>
  );

  const walletChecker = primaryAddress && (
    <ButtonLink
      href={`/safe-collecting/wallet-checker?address=${primaryAddress}`}
      variant="secondary"
      size="xs"
      className={WALLET_ACTION_CLASSES}
    >
      {t(locale, "user.profile.identity.statements.walletChecker")}
    </ButtonLink>
  );

  return (
    <div>
      {header && (
        <div className="tw-mb-7 sm:tw-mb-8">
          <div className="tw-mb-3 tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-2">
            {header.title}
            <div className="tw-flex tw-min-w-0 tw-max-w-full tw-gap-2">
              {safeCollecting}
              {walletChecker}
            </div>
          </div>
          {header.total}
        </div>
      )}
      <div className="tw-flex tw-items-center tw-justify-between tw-gap-3">
        <IdentityStatementHeading
          as="h3"
          className="tw-m-0 tw-min-w-0 tw-break-words tw-text-lg tw-font-semibold tw-leading-7 tw-tracking-tight tw-text-iron-100"
          kind="wallet"
          locale={locale}
          handle={profile.handle}
        >
          {heading}
        </IdentityStatementHeading>
        {walletCount > 0 &&
          ((countLabel !== undefined && countLabel !== null) || !!limits) && (
            <span
              className="tw-ml-auto tw-shrink-0 tw-whitespace-nowrap tw-text-right tw-text-[13px] tw-text-iron-400"
              data-wallet-count=""
            >
              {countLabel ??
                t(locale, "user.profile.identity.statements.walletCount", {
                  count: formatInteger(locale, walletCount),
                  limit: walletLimit,
                })}
            </span>
          )}
      </div>
      <ul className="tw-mb-0 tw-mt-3 tw-list-none tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 tw-@container/wallet empty:tw-py-0 sm:tw-px-5">
        {sortedByPrimary.map((wallet) => (
          <UserPageIdentityStatementsConsolidatedAddressesItem
            key={wallet.wallet}
            address={wallet}
            primaryAddress={primaryAddress}
            canEdit={canEdit}
            isOpen={expandedWallet === wallet.wallet.toLowerCase()}
            details={walletDetails?.(wallet.wallet.toLowerCase())}
            badge={walletBadge?.(wallet.wallet.toLowerCase())}
            openDetails={walletOpenDetails?.(wallet.wallet.toLowerCase())}
            onToggleOpen={() => {
              const normalizedWallet = wallet.wallet.toLowerCase();
              setExpandedWallet((current) =>
                current === normalizedWallet ? null : normalizedWallet
              );
            }}
          />
        ))}
      </ul>
      {((!header && (primaryAddress !== null || showDelegationCenter)) ||
        showAddWallet) && (
        <div className="tw-flex tw-flex-wrap tw-gap-2 tw-pt-4">
          {!header && (
            <div className="tw-flex tw-max-w-full tw-flex-wrap tw-gap-2">
              {walletChecker}
              {safeCollecting}
            </div>
          )}
          {showAddWallet && (
            <ButtonLink
              href={getSafeCollectingSectionPath(
                DelegationCenterSection.BUILD_CONSOLIDATION
              )}
              variant="primary"
              size="xs"
              className={WALLET_ACTION_CLASSES}
            >
              {t(locale, "user.profile.identity.statements.addWallet")}
            </ButtonLink>
          )}
        </div>
      )}
      {showAddWallet && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-300">
          {t(locale, "user.profile.identity.statements.addWalletDescription")}
        </p>
      )}
      {canAddWallet && atWalletLimit && (
        <p className="tw-mb-0 tw-mt-3 tw-text-xs tw-leading-5 tw-text-iron-300">
          {t(locale, "user.profile.identity.statements.walletLimitReached", {
            limit: walletLimit,
          })}
        </p>
      )}
    </div>
  );
}
