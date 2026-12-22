"use client";

import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useContext, useState } from "react";
import { AuthContext } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import CommonIntersectionElement from "@/components/utils/CommonIntersectionElement";
import Follower from "@/components/utils/followers/Follower";
import { getFollowersMessage } from "@/components/utils/followers/followers.messages";
import Button from "@/components/utils/button/Button";
import useFollowingList, { useFollowingCount } from "@/hooks/useFollowingList";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { formatUserStatsRowInteger } from "../utils/stats/user-stats-row.messages";
import styles from "../utils/stats/UserStatsRow.module.css";

export default function UserPageFollowing({
  profileId,
}: {
  readonly profileId: string | null | undefined;
}) {
  const hasHydrated = useHasHydrated();
  const {
    connectedProfile,
    isAuthenticated,
    activeProfileProxy,
    isDirectProfileSession,
  } = useContext(AuthContext);
  if (
    !hasHydrated ||
    !profileId ||
    !isAuthenticated ||
    !isDirectProfileSession ||
    activeProfileProxy ||
    connectedProfile?.id !== profileId
  ) {
    return null;
  }

  // Unmount the private query and dialog immediately on an account/role change.
  return <OwnProfileFollowing key={profileId} identityId={profileId} />;
}

function OwnProfileFollowing({ identityId }: { readonly identityId: string }) {
  const locale = useBrowserLocale();
  const [isOpen, setIsOpen] = useState(false);
  const countQuery = useFollowingCount(identityId);
  const query = useFollowingList(identityId, isOpen);
  const title = getFollowersMessage(locale, "followers.following.title");
  let countLabel = getFollowersMessage(
    locale,
    "followers.following.loadingCount"
  );
  if (countQuery.isError) {
    countLabel = getFollowersMessage(
      locale,
      "followers.following.unavailableCount"
    );
  } else if (countQuery.data !== undefined) {
    countLabel = formatUserStatsRowInteger(countQuery.data, locale);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setIsOpen(true);
          if (countQuery.isError) void countQuery.refetch();
        }}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={getFollowersMessage(locale, "followers.following.open", {
          count: countLabel,
        })}
        className="tw-min-h-6 tw-cursor-pointer tw-rounded tw-border-none tw-bg-transparent tw-p-0 tw-transition focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-underline"
      >
        <span className={styles["value"]}>{countLabel}</span>{" "}
        <span className={styles["label"]}>{title}</span>
      </button>
      <MobileWrapperDialog
        title={title}
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        tabletModal
        maxWidthClass="md:tw-max-w-md"
        surfaceClassName="[--mobile-wrapper-dialog-resting-height:32rem] tw-bg-iron-950"
        showScrollbar
      >
        <div className="tw-min-h-48" aria-busy={query.isFetching}>
          <ul
            aria-label={title}
            className="tw-mb-0 tw-mt-4 tw-flex tw-list-none tw-flex-col tw-p-0"
          >
            {query.following.map((follower, index) => (
              <Follower
                key={follower.identity.id}
                follower={follower}
                showFollowButton
                mutedBackground={index % 2 === 1}
              />
            ))}
          </ul>
          {query.isFetching && (
            <output className="tw-block tw-p-4 tw-text-center tw-text-iron-400">
              {getFollowersMessage(locale, "followers.following.loading")}
            </output>
          )}
          {query.isError && (
            <div className="tw-p-4 tw-text-center">
              <p role="alert" className="tw-text-iron-300">
                {getFollowersMessage(locale, "followers.following.error")}
              </p>
              <Button
                variant="secondary"
                size="sm"
                disabled={query.isFetching}
                onClick={() => {
                  if (countQuery.isError) void countQuery.refetch();
                  if (query.isFetchNextPageError) {
                    void query.fetchNextPage({ cancelRefetch: false });
                  } else {
                    void query.refetch();
                  }
                }}
              >
                {getFollowersMessage(locale, "followers.following.retry")}
              </Button>
            </div>
          )}
          {!query.isFetching && !query.isError && query.count === 0 && (
            <p className="tw-p-4 tw-text-center tw-text-iron-400">
              {getFollowersMessage(locale, "followers.following.empty")}
            </p>
          )}
          {query.hasNextPage && !query.isError && (
            <div className="tw-p-4 tw-text-center">
              <Button
                variant="secondary"
                size="sm"
                disabled={query.isFetching}
                onClick={() => {
                  void query.fetchNextPage({ cancelRefetch: false });
                }}
              >
                {getFollowersMessage(locale, "followers.following.loadMore")}
              </Button>
              <CommonIntersectionElement
                onIntersection={query.onBottomIntersection}
              />
            </div>
          )}
        </div>
      </MobileWrapperDialog>
    </>
  );
}
