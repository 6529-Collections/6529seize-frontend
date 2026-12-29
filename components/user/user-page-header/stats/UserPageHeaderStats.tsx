"use client";

import ProfileLevelScale from "../ProfileLevelScale";
import { useMemo, useRef, useState } from "react";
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
  TdhDayChange,
  UserStatsRowSize,
} from "../../utils/stats/UserStatsRow";
import UserPageFollowersModal from "../../followers/UserPageFollowersModal";
import UserPageFollowing from "../../following/UserPageFollowing";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import type { MessageLocale } from "@/i18n/locales";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  readsChain,
  useChainIdentityOf,
  walletsOf,
} from "@/components/user/identity-page/useIdentityChain";
import {
  weekdayDate,
  weekdayDateNames,
  type WeekdayDateNames,
} from "@/lib/identity-page/weekdayDate";

const DAY_MS = 86_400_000;

/**
 * The chain's last counted TDH day, as "Thu 10 Dec", from the identity's
 * level. Only while 6529.io's TDH is the chain's figure for that day, so
 * the day named is the day of the figure shown; null otherwise, before
 * the page has hydrated, or without a chain identity.
 */
function tdhDayOf(
  profile: ApiIdentity,
  locale: MessageLocale,
  level: { readonly tdh?: string; readonly tdhDay?: number } | null | undefined
): string | null {
  const day = level?.tdhDay;
  if (typeof day !== "number") return null;
  if (level?.tdh !== String(profile.tdh)) return null;
  return weekdayDate(locale, day * DAY_MS, false);
}

/**
 * The words a TDH day can have, where the page asks the chain for the
 * identity: the stats row then puts TDH's change under the figure from
 * the start, with room for the day the chain may name. The room stays
 * when the chain names none, so the row never moves.
 */
function useTdhDayNames(
  asks: boolean,
  locale: MessageLocale
): WeekdayDateNames | undefined {
  return useMemo(
    () => (asks ? weekdayDateNames(locale) : undefined),
    [asks, locale]
  );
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
  compact = false,
}: {
  readonly compact?: boolean;
  readonly profile: ApiIdentity;
  readonly handleOrWallet: string;
  readonly followersCount: number | null;
}) {
  const locale = useBrowserLocale();
  const [isFollowersModalOpen, setIsFollowersModalOpen] = useState(false);
  const routeHandle = sanitizeRouteSegment(handleOrWallet);
  const raters = useRaters(routeHandle);
  const outlet = useRef<HTMLDivElement>(null);
  const ready = useHasHydrated();
  const identity = useChainIdentityOf(profile);
  const tdhDay = tdhDayOf(profile, locale, ready ? identity.data?.level : null);
  const readsIdentity = readsChain() && walletsOf(profile).length > 0;
  const tdhDayNames = useTdhDayNames(readsIdentity, locale);

  const level = (
    <ProfileLevelScale
      key={profile.id ?? handleOrWallet}
      profile={profile}
      observed={ready && readsIdentity ? (identity.data ?? null) : null}
      outlet={outlet}
      summary={
        compact
          ? {
              handle: routeHandle,
              gain: profile.tdh_rate > 0 && (
                <TdhDayChange
                  rate={profile.tdh_rate}
                  day={tdhDay}
                  names={tdhDayNames}
                  locale={locale}
                />
              ),
              raters: raters.rep,
            }
          : undefined
      }
    />
  );
  if (!routeHandle) return level;

  const stats = (
    <div
      data-profile-stats={compact ? "" : "split"}
      className={
        compact
          ? "tw-mt-4 tw-min-w-0 tw-@container"
          : "tw-col-start-1 tw-mt-[34px] tw-min-w-0 tw-self-start"
      }
    >
      <div className="tw-w-full">
        <UserStatsRow
          profileHeader
          summary={compact}
          locale={locale}
          handle={routeHandle}
          tdh={profile.tdh}
          tdh_rate={profile.tdh_rate}
          rep={profile.rep}
          cic={profile.cic}
          followersCount={followersCount}
          followingStat={<UserPageFollowing profileId={profile.id} />}
          onFollowersClick={() => setIsFollowersModalOpen(true)}
          size={UserStatsRowSize.MEDIUM}
          rateClassName={
            compact
              ? "tw-text-meta tw-leading-4"
              : "tw-text-[13px] tw-font-medium tw-leading-6"
          }
          raters={raters}
          tdhDay={tdhDay}
          tdhDayNames={tdhDayNames}
        />
        <UserPageFollowersModal
          profileId={profile.id}
          isOpen={isFollowersModalOpen}
          onClose={() => setIsFollowersModalOpen(false)}
        />
      </div>
    </div>
  );
  return (
    <>
      {stats}
      {level}
      {!compact && (
        <div
          className="tw-col-span-full tw-min-w-0 empty:tw-hidden"
          ref={outlet}
        />
      )}
    </>
  );
}
