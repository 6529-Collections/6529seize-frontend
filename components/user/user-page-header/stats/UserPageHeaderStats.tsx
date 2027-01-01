"use client";

import { t } from "@/i18n/messages";
import ProfileLevelScale from "../ProfileLevelScale";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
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

/** The day and the amount are a single observation. A real zero is valid. */
function chainObservation(
  level: { readonly tdh?: string; readonly tdhDay?: number } | null | undefined
) {
  const day = level?.tdhDay;
  if (
    day === undefined ||
    !Number.isSafeInteger(day) ||
    day < 1 ||
    day > 100_000_000 ||
    !level?.tdh ||
    !/^\d+$/.test(level.tdh)
  )
    return null;
  const amount = Number(level.tdh);
  return Number.isSafeInteger(amount) ? { day, amount } : null;
}

function useDelayedTdh(
  day: number | undefined,
  refetch: (options: { cancelRefetch: false }) => unknown
) {
  // Reuse an in-flight query. New function identities must not restart the timer.
  const refresh = useEffectEvent(() => {
    void refetch({ cancelRefetch: false });
  });
  const [today, setToday] = useState(() => Math.floor(Date.now() / DAY_MS));
  useEffect(() => {
    if (day === undefined) return;
    let retryMinutes = 1;
    let timer: number | undefined;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const current = Math.floor(Date.now() / DAY_MS);
      setToday(current);
      const late = day < current;
      if (late) refresh();
      timer = window.setTimeout(tick, retryMinutes * 60_000);
      if (late) retryMinutes = Math.min(5, retryMinutes * 2);
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      document.removeEventListener("visibilitychange", tick);
      window.clearTimeout(timer);
    };
  }, [day]);
  return day !== undefined && day < today;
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
  const identity = useChainIdentityOf(profile, "finalized");
  // A wallet can move to another identity while this profile stays open.
  const sameIdentity =
    !profile.chain_id ||
    profile.chain_id.toLowerCase() ===
      identity.data?.principalId?.toLowerCase();
  const observation = chainObservation(
    ready && sameIdentity ? identity.data?.level : null
  );
  const delayed = useDelayedTdh(observation?.day, identity.refetch);
  const tdhDay = observation
    ? weekdayDate(locale, observation.day * DAY_MS, false)
    : null;
  const readsIdentity = readsChain() && walletsOf(profile).length > 0;
  const tdhDayNames = useTdhDayNames(readsIdentity, locale);

  const level = (
    <ProfileLevelScale
      key={profile.id ?? handleOrWallet}
      profile={profile}
      observed={ready && readsIdentity ? (identity.data ?? null) : null}
      outlet={outlet}
      summary={compact ? { handle: routeHandle } : undefined}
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
          tdh={observation?.amount ?? profile.tdh}
          tdh_rate={
            observation && observation.amount !== profile.tdh
              ? 0
              : profile.tdh_rate
          }
          rep={profile.rep}
          cic={profile.cic}
          followersCount={followersCount}
          followingStat={<UserPageFollowing profileId={profile.id} />}
          onFollowersClick={() => setIsFollowersModalOpen(true)}
          size={UserStatsRowSize.MEDIUM}
          raters={raters}
          tdhDay={tdhDay}
          tdhDayNames={tdhDayNames}
        />
        <div role="status" aria-atomic="true">
          {delayed && observation && (
            <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-400">
              {t(locale, "user.collected.filters.sort.tdh")} ·{" "}
              {t(locale, "subscriptions.coverage.summary.lastUpdated", {
                time: weekdayDate(locale, observation.day * DAY_MS),
              })}
            </p>
          )}
        </div>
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
