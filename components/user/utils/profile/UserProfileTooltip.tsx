import { useId, useMemo } from "react";

import { useAuth } from "@/components/auth/Auth";
import UserFollowBtn, {
  UserFollowBtnSize,
} from "@/components/user/utils/UserFollowBtn";
import DropPfp from "@/components/drops/create/utils/DropPfp";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { DropAuthorBadges } from "@/components/waves/drops/DropAuthorBadges";
import type {
  ApiProfileRepRatesState,
  CicStatement,
} from "@/entities/IProfile";
import { CLASSIFICATIONS } from "@/entities/IProfile";
import type { ApiIncomingIdentitySubscriptionsPage } from "@/generated/models/ApiIncomingIdentitySubscriptionsPage";
import type { ApiProfileMin } from "@/generated/models/ApiProfileMin";
import { STATEMENT_GROUP, STATEMENT_TYPE } from "@/helpers/Types";
import { useIdentity } from "@/hooks/useIdentity";
import { useProfileDirectMessage } from "@/hooks/useProfileDirectMessage";
import type { ArtistPreviewTab } from "@/hooks/useArtistPreviewModal";
import { commonApiFetch } from "@/services/api/common-api";
import { useQuery } from "@tanstack/react-query";

import UserCICAndLevel, { UserCICAndLevelSize } from "../UserCICAndLevel";
import UserStatsRow, { UserStatsRowSize } from "../stats/UserStatsRow";
import UserProfileTooltipTopRep from "./UserProfileTooltipTopRep";

interface UserProfileTooltipProps {
  readonly user: string;
  readonly onArtistPreviewOpen?:
    | ((params: {
        readonly user: ApiProfileMin;
        readonly initialTab: ArtistPreviewTab;
      }) => void)
    | undefined;
}

export default function UserProfileTooltip({
  user,
  onArtistPreviewOpen,
}: UserProfileTooltipProps) {
  const { profile } = useIdentity({
    handleOrWallet: user,
    initialProfile: null,
  });
  const profileId = profile?.id ?? null;

  const { data: repRates } = useQuery<ApiProfileRepRatesState>({
    queryKey: [
      QueryKey.PROFILE_REP_RATINGS,
      { handleOrWallet: user.toLowerCase() },
    ],
    queryFn: async () =>
      await commonApiFetch<ApiProfileRepRatesState>({
        endpoint: `profiles/${user}/rep/ratings/received`,
      }),
    enabled: !!user && !!profile?.handle,
  });

  const { data: statements } = useQuery<CicStatement[]>({
    queryKey: [QueryKey.PROFILE_CIC_STATEMENTS, user.toLowerCase()],
    queryFn: async () =>
      await commonApiFetch<CicStatement[]>({
        endpoint: `profiles/${user}/cic/statements`,
      }),
    enabled: !!user && !!profile?.handle,
  });

  const { data: followersData } =
    useQuery<ApiIncomingIdentitySubscriptionsPage>({
      queryKey: [
        QueryKey.IDENTITY_FOLLOWERS,
        { profile_id: profileId, page_size: 1 },
      ],
      queryFn: async () => {
        if (!profileId) {
          throw new Error("Profile id is required");
        }

        return await commonApiFetch<ApiIncomingIdentitySubscriptionsPage>({
          endpoint: `identity-subscriptions/incoming/IDENTITY/${profileId}`,
          params: { page_size: "1" },
        });
      },
      enabled: !!profileId,
    });

  const followersCount = followersData?.count ?? 0;

  const aboutStatement = useMemo(
    () =>
      statements?.find(
        (statement) =>
          statement.statement_type === STATEMENT_TYPE.BIO &&
          statement.statement_group === STATEMENT_GROUP.GENERAL
      ) ?? null,
    [statements]
  );

  const description =
    profile?.classification === undefined
      ? null
      : CLASSIFICATIONS[profile.classification].title;

  const { connectedProfile, activeProfileProxy } = useAuth();
  const onDirectMessage = useProfileDirectMessage(profile);
  const profileHandle = profile?.handle ?? null;
  const normalizedProfileHandle = profileHandle?.toLowerCase() ?? null;
  const normalizedConnectedHandle =
    connectedProfile?.handle?.toLowerCase() ?? null;
  const showFollowButton = Boolean(
    normalizedConnectedHandle &&
    normalizedProfileHandle &&
    normalizedProfileHandle !== normalizedConnectedHandle
  );
  const tooltipInstanceId = useId();
  const badgesTooltipIdPrefix = `user-profile-tooltip-author-badges-${tooltipInstanceId.replaceAll(":", "")}`;

  return (
    <div className="tailwind-scope tw-w-[304px] tw-max-w-full">
      <div className="tw-flex tw-items-start tw-justify-between tw-gap-x-3">
        <div className="tw-flex-shrink-0">
          <DropPfp pfpUrl={profile?.pfp} profileSize="extra-large" />
        </div>
        {showFollowButton && profileHandle && (
          <div className="tw-flex-shrink-0">
            <UserFollowBtn
              handle={profileHandle}
              size={UserFollowBtnSize.SMALL}
              insideHoverCard
              onDirectMessage={activeProfileProxy ? undefined : onDirectMessage}
            />
          </div>
        )}
      </div>
      <div className="tw-mt-2.5 tw-flex tw-min-w-0 tw-flex-col">
        <div className="tw-flex tw-min-w-0 tw-items-center tw-gap-x-2">
          <span className="tw-min-w-0 tw-truncate tw-text-[17px]/[22px] tw-font-bold tw-tracking-[-0.01em] tw-text-iron-50">
            {profile?.handle ?? profile?.display}
          </span>
          {profile && (
            <div className="tw-flex tw-flex-shrink-0 tw-items-center">
              <UserCICAndLevel
                level={profile.level}
                size={UserCICAndLevelSize.SMALL}
              />
            </div>
          )}
          {profile && (
            <DropAuthorBadges
              profile={profile}
              tooltipIdPrefix={badgesTooltipIdPrefix}
              className="tw-inline-flex tw-flex-shrink-0 tw-items-center tw-gap-x-1.5"
              showProfileWaveBadge={false}
              onArtistPreviewOpen={onArtistPreviewOpen}
            />
          )}
        </div>
        {description && (
          <p className="tw-mb-0 tw-mt-px tw-text-[13px]/[18px] tw-text-iron-500">
            {description}
          </p>
        )}
      </div>
      {aboutStatement && (
        <p className="tw-mb-0 tw-mt-3 tw-line-clamp-2 tw-text-sm/5 tw-text-iron-100">
          {aboutStatement.statement_value}
        </p>
      )}
      <div className="tw-mt-3">
        <UserStatsRow
          handle={profile?.handle ?? user}
          tdh={profile?.tdh ?? 0}
          tdh_rate={profile?.tdh_rate ?? 0}
          xtdh={profile?.xtdh ?? 0}
          xtdh_rate={profile?.xtdh_rate ?? 0}
          rep={profile?.rep ?? 0}
          cic={profile?.cic ?? 0}
          followersCount={followersCount}
          size={UserStatsRowSize.SMALL}
        />
      </div>
      <UserProfileTooltipTopRep repRates={repRates} />
    </div>
  );
}
