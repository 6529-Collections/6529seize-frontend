"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  PENDING_PROFILE_QUERY_VIEWER,
  useProfileQueryViewer,
} from "@/hooks/useProfileQueryViewer";
import {
  nicOverviewQueryOptions,
  repOverviewQueryOptions,
} from "@/services/api/profile-page-queries";
import UserStatsRow, {
  type StatRaters,
  UserStatsRowSize,
} from "../../utils/stats/UserStatsRow";
import UserPageFollowersModal from "../../followers/UserPageFollowersModal";
import UserPageFollowing from "../../following/UserPageFollowing";
import { isIdentityPageXtdhHidden } from "@/lib/identity-page/switches";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useChainIdentityOf } from "@/components/user/identity-page/useIdentityChain";
import { weekdayDate } from "@/lib/identity-page/dayMonthYear";

const DAY_MS = 86_400_000;

/**
 * The chain's last counted TDH day, as "Thu 10 Dec", from the identity's
 * level. Only while 6529.io's TDH is the chain's figure for that day, so
 * the day named is the day of the figure shown; null otherwise, before
 * the page has hydrated, or without a chain identity.
 */
function useTdhDay(profile: ApiIdentity): string | null {
  const ready = useHasHydrated();
  const locale = useBrowserLocale();
  const identity = useChainIdentityOf(profile);
  const level = identity.data?.level;
  const day = level?.tdhDay;
  if (!ready || typeof day !== "number") return null;
  if (level?.tdh !== String(profile.tdh)) return null;
  return weekdayDate(locale, day * DAY_MS, false);
}

const SAFE_ROUTE_SEGMENT_PATTERN = /^[a-zA-Z0-9._-]+$/;

function sanitizeRouteSegment(value: string): string | null {
  if (!value) {
    return null;
  }
  const trimmedValue = value.trim();
  if (!trimmedValue) {
    return null;
  }
  const normalizedValue = trimmedValue.toLowerCase();
  if (!SAFE_ROUTE_SEGMENT_PATTERN.test(normalizedValue)) {
    return null;
  }
  return encodeURIComponent(normalizedValue);
}

/**
 * How many identities rate this one, for NIC and for Rep: the same reads
 * as the Identity tab's, so they share one answer.
 */
function useRaters(handle: string | null): StatRaters {
  const viewer = useProfileQueryViewer();
  const enabled = !!handle && viewer !== PENDING_PROFILE_QUERY_VIEWER;
  const rep = useQuery({
    ...repOverviewQueryOptions(handle ?? "", "incoming", viewer),
    enabled,
  });
  const nic = useQuery({
    ...nicOverviewQueryOptions(handle ?? "", "incoming", viewer),
    enabled,
  });
  return {
    rep: rep.data?.contributor_count ?? null,
    nic: nic.data?.contributor_count ?? null,
  };
}

export default function UserPageHeaderStats({
  profile,
  handleOrWallet,
  followersCount,
}: {
  readonly profile: ApiIdentity;
  readonly handleOrWallet: string;
  readonly followersCount: number | null;
}) {
  const [isFollowersModalOpen, setIsFollowersModalOpen] = useState(false);
  const routeHandle = sanitizeRouteSegment(handleOrWallet);
  const raters = useRaters(routeHandle);
  const tdhDay = useTdhDay(profile);

  if (!routeHandle) {
    return null;
  }

  return (
    <div className="tw-w-full">
      <UserStatsRow
        handle={routeHandle}
        tdh={profile.tdh}
        tdh_rate={profile.tdh_rate}
        xtdh={profile.xtdh}
        xtdh_rate={profile.xtdh_rate}
        rep={profile.rep}
        cic={profile.cic}
        followersCount={followersCount}
        followingStat={<UserPageFollowing profileId={profile.id} />}
        onFollowersClick={() => setIsFollowersModalOpen(true)}
        size={UserStatsRowSize.MEDIUM}
        rateClassName="tw-text-meta tw-leading-4"
        showXtdh={!isIdentityPageXtdhHidden()}
        raters={raters}
        tdhDay={tdhDay}
      />
      <UserPageFollowersModal
        profileId={profile.id}
        isOpen={isFollowersModalOpen}
        onClose={() => setIsFollowersModalOpen(false)}
      />
    </div>
  );
}
