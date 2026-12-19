"use client";

import "@/i18n/namespaces/profile-display";
import UserPageProfileWaveMasonry, {
  type ProfileIdentitySummary,
} from "@/components/user/waves/UserPageProfileWaveMasonry";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { useCurationOrder } from "@/hooks/useCurationOrder";
import CurationOrganize from "@/components/brain/my-stream/curations/CurationOrganize";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { t } from "@/i18n/messages";
import { PlusIcon } from "@heroicons/react/24/outline";
import Button from "@/components/utils/button/Button";
import { resolveProfileCurationViewState } from "./userPageProfileWave.helpers";
import {
  CurationEmptyPanel,
  InfoPanel,
  LoadingPanel,
  RetryButton,
} from "./UserPageProfileWaveShared";

export default function UserPageProfileWaveContent({
  canManageOwnOfficialWave,
  containerWidth,
  onCreateCuration,
  onAddPost,
  profileIdentity,
  areCurationsError,
  areCurationsFetching,
  areCurationsLoading,
  hasLoadedCurations,
  onRetryCurations,
  profileCuration,
  wave,
  isOrganizing,
  onDoneOrganizing,
}: {
  readonly isOrganizing: boolean;
  readonly onDoneOrganizing: () => void;
  readonly canManageOwnOfficialWave: boolean;
  readonly containerWidth: number;
  readonly onCreateCuration: () => void;
  readonly onAddPost: () => void;
  readonly profileIdentity: ProfileIdentitySummary;
  readonly areCurationsError: boolean;
  readonly areCurationsFetching: boolean;
  readonly areCurationsLoading: boolean;
  readonly hasLoadedCurations: boolean;
  readonly onRetryCurations: () => void;
  readonly profileCuration: ApiWaveCuration | null;
  readonly wave: ApiWave;
}) {
  const locale = useBrowserLocale();
  const order = useCurationOrder({
    wave,
    curationId: profileCuration?.id ?? "",
    enabled: profileCuration !== null,
  });
  const {
    dataUpdatedAt,
    drops,
    fetchNextPage,
    hasNextPage,
    isError: areDropsError,
    isFetching: areDropsFetching,
    isFetchingNextPage,
    isPlaceholderData,
    refetch: refetchDrops,
  } = order;
  const state = resolveProfileCurationViewState({
    areCurationsError,
    areCurationsLoading,
    canManageOwnOfficialWave,
    containerWidth,
    hasLoadedCurations,
    profileCuration,
    drops,
    dropsDataUpdatedAt: dataUpdatedAt,
    areDropsError,
    isDropsPlaceholderData: isPlaceholderData && !isOrganizing,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  });
  const retryDropsLoad = async () => {
    await refetchDrops();
  };
  const createCurationAction = canManageOwnOfficialWave ? (
    <ProfileCurationActionButton
      label={t(locale, "profileCuration.editor.createTitle")}
      onClick={onCreateCuration}
    />
  ) : undefined;

  switch (state.kind) {
    case "curations_error":
      return (
        <InfoPanel
          title={t(locale, "profileDisplay.curations.unableToLoadCurations")}
          message="There was a temporary problem loading the curations in this wave."
          actions={
            <RetryButton
              isLoading={areCurationsFetching}
              onClick={onRetryCurations}
            />
          }
        />
      );
    case "loading_curations":
      return (
        <LoadingPanel
          label={t(locale, "profileDisplay.curations.loadingCurations")}
        />
      );
    case "no_curation":
      return (
        <CurationEmptyPanel
          title={state.emptyState.title}
          message={state.emptyState.message}
          primaryAction={createCurationAction}
        />
      );
    case "empty_drops":
      return (
        <CurationEmptyPanel
          title={state.emptyState.title}
          message={state.emptyState.message}
          primaryAction={
            canManageOwnOfficialWave ? (
              <ProfileCurationActionButton
                label={t(locale, "profileCuration.header.addFirstPost")}
                onClick={onAddPost}
              />
            ) : undefined
          }
        />
      );
    case "drops_error":
      return (
        <InfoPanel
          title={t(locale, "profileDisplay.curations.unableToLoadCuration")}
          message="There was a temporary problem loading drops for this curation."
          actions={
            <RetryButton
              isLoading={areDropsFetching}
              onClick={retryDropsLoad}
            />
          }
        />
      );
    case "loading_drops":
      return (
        <LoadingPanel
          label={t(locale, "profileDisplay.curations.loadingCuration")}
        />
      );
    case "ready":
      return (
        <CurationOrganize
          profileTypography
          axis={containerWidth >= 624 ? "horizontal" : "vertical"}
          order={order}
          enabled={isOrganizing}
          onDone={onDoneOrganizing}
        >
          <UserPageProfileWaveMasonry
            order={order}
            curationId={state.curation.id}
            containerWidth={containerWidth}
            drops={state.drops}
            fetchNextPage={state.fetchNextPage}
            hasNextPage={state.hasNextPage}
            isFetchingNextPage={state.isFetchingNextPage}
            showIdentity={false}
            profileIdentity={profileIdentity}
          />
        </CurationOrganize>
      );
  }
}

function ProfileCurationActionButton({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  const isMobile = useIsMobileLayoutViewport();
  return (
    <Button variant="primary" size={isMobile ? "lg" : "md"} onClick={onClick}>
      <PlusIcon aria-hidden="true" className="tw-size-5 tw-flex-shrink-0" />
      <span>{label}</span>
    </Button>
  );
}
