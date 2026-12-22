"use client";

import { selectCountKey } from "@/i18n/count-key";
import { useAuth } from "@/components/auth/Auth";
import {
  getCanonicalNextMintNumber,
  isMintingToday,
} from "@/components/meme-calendar/meme-calendar.helpers";
import { MEMES_CONTRACT } from "@/constants/constants";
import { useProfileSubscriptionsNavigation } from "@/components/user/subscriptions/useProfileSubscriptionsNavigation";
import {
  getSubscriptionCoverageActionLabel,
  getSubscriptionCoverageAnchor,
  getSubscriptionCoverageCompactLine,
  getSubscriptionCoveragePresentation,
} from "@/components/user/subscriptions/coverage/subscriptionCoverage.helpers";
import { useSubscriptionCoverage } from "@/components/user/subscriptions/coverage/useSubscriptionCoverage";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiUpcomingMemeSubscriptionStatus } from "@/generated/models/ApiUpcomingMemeSubscriptionStatus";
import type { NFTFinalSubscription } from "@/generated/models/NFTFinalSubscription";
import type { SubscriptionCounts } from "@/generated/models/SubscriptionCounts";
import { formatNumber } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useNftPurchasingVisibility } from "@/hooks/useNftPurchasingVisibility";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import MemeSubscriptionAwarenessRow, {
  MemeSubscriptionAwarenessRowSpace,
} from "./MemeSubscriptionAwarenessRow";

type SubscriptionTooltipKey =
  | Extract<
      MessageKey,
      | "home.mintSubscriptions.tooltip.connect"
      | "home.mintSubscriptions.tooltip.dropped"
      | "home.mintSubscriptions.tooltip.mintDay"
      | "home.mintSubscriptions.tooltip.profileSubscribe"
      | "home.mintSubscriptions.tooltip.proxy"
    >
  | "manage";
type SubscriptionStatusSource = "none" | "upcoming";

function getProfileKey(
  connectedProfile: ApiIdentity | null
): string | undefined {
  return (
    connectedProfile?.consolidation_key ??
    connectedProfile?.wallets?.map((wallet) => wallet.wallet).join("-")
  );
}

function getToggleTooltipKey({
  activeProfileProxy,
  isMintingDay,
  isUpcoming,
  profileKey,
  subscribed,
}: Readonly<{
  activeProfileProxy: boolean;
  isMintingDay: boolean;
  isUpcoming: boolean;
  profileKey: string | undefined;
  subscribed: boolean;
}>): SubscriptionTooltipKey {
  if (activeProfileProxy) {
    return "home.mintSubscriptions.tooltip.proxy";
  }

  if (!profileKey) {
    return "home.mintSubscriptions.tooltip.connect";
  }

  if (subscribed) {
    return "manage";
  }

  if (isUpcoming && isMintingDay) {
    return "home.mintSubscriptions.tooltip.mintDay";
  }

  if (isUpcoming) {
    return "home.mintSubscriptions.tooltip.profileSubscribe";
  }

  return "home.mintSubscriptions.tooltip.dropped";
}

function getToggleTooltipLabel({
  activeProfileProxy,
  isMintingDay,
  isUpcoming,
  locale,
  profileKey,
  subscribed,
  subscribedCount,
}: Readonly<{
  activeProfileProxy: boolean;
  isMintingDay: boolean;
  isUpcoming: boolean;
  locale: SupportedLocale;
  profileKey: string | undefined;
  subscribed: boolean;
  subscribedCount: number | undefined;
}>) {
  const key = getToggleTooltipKey({
    activeProfileProxy,
    isMintingDay,
    isUpcoming,
    profileKey,
    subscribed,
  });

  if (
    key === "manage" &&
    typeof subscribedCount === "number" &&
    Number.isFinite(subscribedCount) &&
    subscribedCount > 0
  ) {
    const manageTooltipKey: MessageKey = selectCountKey(
      locale,
      subscribedCount,
      {
        one: "home.mintSubscriptions.tooltip.manage.one",
        other: "home.mintSubscriptions.tooltip.manage.many",
        few: "home.mintSubscriptions.tooltip.manage.few",
      }
    );

    return t(locale, manageTooltipKey, {
      count: formatNumber(locale, subscribedCount, {
        maximumFractionDigits: 0,
      }),
    });
  }

  if (key === "manage") {
    return t(locale, "home.mintSubscriptions.tooltip.manageFallback");
  }

  return t(locale, key);
}

export default function LatestDropNextMintSubscribe(
  props: Readonly<{
    tokenId?: number;
    statusSource?: SubscriptionStatusSource;
  }> = {}
) {
  const { connectedProfile, activeProfileProxy } = useAuth();
  const locale = useBrowserLocale();
  const {
    canNavigateToProfileSubscriptionsDirectly,
    isConnecting,
    openProfileSubscriptions,
    profileSubscriptionsHref,
  } = useProfileSubscriptionsNavigation();

  const statusSource = props.statusSource ?? "upcoming";
  const shouldQueryUpcomingStatus = statusSource === "upcoming";
  const isMintingDay = shouldQueryUpcomingStatus && isMintingToday();
  const tokenId = props.tokenId ?? getCanonicalNextMintNumber();
  const hasTokenId = Number.isInteger(tokenId) && tokenId > 0;
  // The server and the first hydration render cannot tell it is the native
  // shell, and on iOS the country is unknown until the first lookup settles.
  // Until purchasing is allowed the row and its requests are omitted.
  const { hideNftPurchasing, reservesNftPurchasingSpace } =
    useNftPurchasingVisibility();
  const canQuerySubscriptions = !hideNftPurchasing;

  const profileKey = useMemo(
    () => (activeProfileProxy ? undefined : getProfileKey(connectedProfile)),
    [activeProfileProxy, connectedProfile]
  );

  const { data: upcomingStatus } = useQuery<ApiUpcomingMemeSubscriptionStatus>({
    queryKey: ["mint-subscription-status", "upcoming", profileKey, tokenId],
    queryFn: async () =>
      await commonApiFetch<ApiUpcomingMemeSubscriptionStatus>({
        endpoint: `subscriptions/consolidation/upcoming-memes/${tokenId}/${profileKey}`,
      }),
    enabled:
      canQuerySubscriptions &&
      !!profileKey &&
      hasTokenId &&
      shouldQueryUpcomingStatus,
    retry: false,
  });
  const coverageQuery = useSubscriptionCoverage({
    enabled: canQuerySubscriptions && !activeProfileProxy,
    profileKey,
  });

  const { data: finalStatus } = useQuery<NFTFinalSubscription>({
    queryKey: ["mint-subscription-status", "final", profileKey, tokenId],
    queryFn: async () =>
      await commonApiFetch<NFTFinalSubscription>({
        endpoint: `subscriptions/consolidation/final/${profileKey}/${MEMES_CONTRACT}/${tokenId}`,
      }),
    enabled:
      canQuerySubscriptions &&
      !!profileKey &&
      hasTokenId &&
      !shouldQueryUpcomingStatus,
    retry: false,
  });

  const { data: tokenCount, isLoading: tokenCountLoading } =
    useQuery<SubscriptionCounts>({
      // Public aggregate count for the Meme token. This endpoint is intentionally
      // profile-independent so logged-out and connected users share one cache key.
      queryKey: ["mint-subscription-counts", "by-token", tokenId],
      queryFn: async () =>
        await commonApiFetch<SubscriptionCounts>({
          endpoint: `subscriptions/memes/${tokenId}/count`,
        }),
      enabled: canQuerySubscriptions && hasTokenId,
      retry: false,
    });

  let subscribed = false;
  let subscribedCount: number | undefined;
  if (profileKey) {
    if (shouldQueryUpcomingStatus) {
      subscribed = !!upcomingStatus?.subscribed;
      subscribedCount = upcomingStatus?.count;
    } else {
      subscribed = !!finalStatus?.subscribed_count;
      subscribedCount = finalStatus?.subscribed_count;
    }
  }
  const eligibility = shouldQueryUpcomingStatus
    ? upcomingStatus?.eligibility
    : undefined;
  const requestLabel =
    subscribed &&
    subscribedCount !== undefined &&
    eligibility !== undefined &&
    eligibility > 0 &&
    subscribedCount > eligibility
      ? t(locale, "home.mintSubscriptions.aboveEligibility", {
          requested: formatNumber(locale, subscribedCount, {
            maximumFractionDigits: 0,
          }),
          eligible: formatNumber(locale, eligibility, {
            maximumFractionDigits: 0,
          }),
        })
      : undefined;
  const subscriptionsCount = useMemo(() => {
    return tokenCount?.token_id === tokenId ? tokenCount.count : undefined;
  }, [tokenId, tokenCount]);
  const subscriptionsCountLoading = !!tokenCountLoading;
  const tooltipLabel = getToggleTooltipLabel({
    activeProfileProxy: !!activeProfileProxy,
    isMintingDay,
    isUpcoming: shouldQueryUpcomingStatus,
    locale,
    profileKey,
    subscribed,
    subscribedCount,
  });
  const coveragePresentation = coverageQuery.data
    ? getSubscriptionCoveragePresentation(locale, coverageQuery.data.status)
    : null;
  const coverageActionLabel = coveragePresentation
    ? getSubscriptionCoverageActionLabel(
        locale,
        coveragePresentation.action,
        true
      )
    : undefined;
  const coverageHref =
    profileSubscriptionsHref && coveragePresentation
      ? `${profileSubscriptionsHref}${getSubscriptionCoverageAnchor(
          coveragePresentation.action
        )}`
      : profileSubscriptionsHref;
  const coverageSummary = coverageQuery.data
    ? getSubscriptionCoverageCompactLine(locale, coverageQuery.data)
    : undefined;

  if (!hasTokenId) {
    return null;
  }

  if (hideNftPurchasing) {
    // Blank space only, never purchasing UI: the server HTML and hydration
    // render keep the row's height so web and Android do not jump when it
    // mounts. The iOS app removes the space as soon as the platform is known.
    return reservesNftPurchasingSpace ? (
      <MemeSubscriptionAwarenessRowSpace />
    ) : null;
  }

  return (
    <MemeSubscriptionAwarenessRow
      onProfileSubscriptionsAction={openProfileSubscriptions}
      profileSubscriptionsActionPending={isConnecting}
      profileSubscriptionsHref={
        canNavigateToProfileSubscriptionsDirectly ? coverageHref : undefined
      }
      profileCoverageSummary={coverageSummary}
      profileSubscriptionsActionLabel={coverageActionLabel}
      subscribed={subscribed}
      subscribedCount={subscribedCount}
      requestLabel={requestLabel}
      subscriptionsCount={subscriptionsCount}
      subscriptionsCountLoading={subscriptionsCountLoading}
      tooltipLabel={requestLabel ?? tooltipLabel}
    />
  );
}
