"use client";

import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { type ReactNode, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/Auth";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import MyStreamWaveCurationTabMenu from "@/components/brain/my-stream/tabs/MyStreamWaveCurationTabMenu";
import Button from "@/components/utils/button/Button";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiWave } from "@/generated/models/ApiWave";
import { isChainId } from "@/lib/chain-waves/ids";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import { isOwnProfileRoute } from "@/helpers/ProfileHelpers";
import { useIdentity } from "@/hooks/useIdentity";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import {
  useWaveCreationOnChain,
  useWaveCreationPaused,
} from "@/hooks/useWavesMovePhase";
import { useProfileWave } from "@/hooks/useProfileWave";
import { useProfileWaveMutation } from "@/hooks/useProfileWaveMutation";
import { useWaveById } from "@/hooks/useWaveById";
import { useWaveCurationDrops } from "@/hooks/useWaveCurationDrops";
import { useCurationManagementPermission } from "@/hooks/useCurationManagementPermission";
import { useCurationPermissionProbe } from "@/hooks/useCurationPermissionProbe";
import { useWaveCurations } from "@/hooks/waves/useWaveCurations";
import { t } from "@/i18n/messages";
import UserPageProfileWaveContent from "./UserPageProfileWaveContent";
import UserPageProfileWavePicker from "./UserPageProfileWavePicker";
import {
  type ProfileIdentitySummary,
  useProfileMasonryContainerWidth,
} from "./UserPageProfileWaveMasonry";
import {
  getOfficialWaveMetadataLabel,
  getProfileCurationTitle,
  getProfileIdentityKey,
  getWaveHref,
  isUnavailableWaveError,
  resolveProfileCuration,
} from "./userPageProfileWave.helpers";
import {
  InfoPanel,
  LoadingPanel,
  OfficialWaveSummary,
  RetryButton,
} from "./UserPageProfileWaveShared";
import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import type { ApiProfileWaveResponse } from "@/services/api/profile-wave-api";
import { CheckCircleIcon, XMarkIcon } from "@heroicons/react/24/outline";

type CurationPickerVariant = "dropdown" | "mobile-sheet";

const MyStreamWaveCurationCreateDialog = dynamic(
  () =>
    import("@/components/brain/my-stream/tabs/MyStreamWaveCurationCreateDialog"),
  { loading: () => null }
);

const UserPageProfileWaveQuickPostDialog = dynamic(
  () => import("./UserPageProfileWaveQuickPostDialog"),
  { loading: () => null }
);

const UserPageProfileCurationSetupDialog = dynamic(
  () => import("./UserPageProfileCurationSetupDialog"),
  { loading: () => null }
);

type ProfileCurationPickerProps = {
  readonly curations: readonly ApiWaveCuration[];
  readonly selectedCurationId: string | null;
  readonly submittingCurationId: string | null;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly onRetry: () => void;
  readonly onSelectCuration: (curationId: string) => void;
  readonly onCreateCuration: () => void;
  readonly variant: CurationPickerVariant;
};

function ProfileCurationPicker({
  curations,
  selectedCurationId,
  submittingCurationId,
  isLoading,
  isError,
  isFetching,
  onRetry,
  onSelectCuration,
  onCreateCuration,
  variant,
}: ProfileCurationPickerProps) {
  const locale = useBrowserLocale();
  const isMobileSheet = variant === "mobile-sheet";
  const wrapperClassName = isMobileSheet
    ? "tw-px-4 sm:tw-px-6"
    : "tw-w-full tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-py-2 tw-shadow-2xl";
  const contentInset = isMobileSheet ? "tw-px-0" : "tw-px-1.5";
  const rowPadding = isMobileSheet ? "tw-px-3 tw-py-3" : "tw-px-3 tw-py-2.5";
  const messagePadding = isMobileSheet ? "tw-px-0" : "tw-px-3";
  const footerPadding = isMobileSheet ? "tw-px-0" : "tw-px-3";
  const isAnySubmitting = submittingCurationId !== null;

  const renderRow = ({
    id,
    label,
    isSelected,
    isSubmitting,
    onClick,
  }: {
    readonly id: string;
    readonly label: string;
    readonly isSelected: boolean;
    readonly isSubmitting: boolean;
    readonly onClick: () => void;
  }) => {
    let trailingContent: ReactNode = null;
    if (isSubmitting) {
      trailingContent = <CircleLoader />;
    } else if (isSelected) {
      trailingContent = (
        <CheckCircleIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-emerald-400" />
      );
    }

    return (
      <button
        key={id}
        type="button"
        onClick={onClick}
        disabled={isAnySubmitting || isSelected}
        className={`tw-flex tw-w-full tw-items-center tw-justify-between tw-gap-x-3 tw-rounded-xl tw-border-0 tw-text-left tw-font-medium tw-text-iron-100 tw-transition tw-duration-200 tw-ease-out focus:tw-outline-none focus-visible:tw-ring-1 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 disabled:tw-cursor-default ${rowPadding} ${
          isSelected
            ? "tw-bg-transparent"
            : "tw-bg-transparent desktop-hover:hover:tw-bg-white/5"
        }`}
      >
        <span className="tw-min-w-0 tw-flex-1 tw-truncate tw-text-sm">
          {label}
        </span>
        {trailingContent}
      </button>
    );
  };

  let content: ReactNode;
  if (isLoading) {
    content = (
      <div
        className={`tw-flex tw-items-center tw-gap-2 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        <CircleLoader />
        <span>{t(locale, "profileCuration.picker.loading")}</span>
      </div>
    );
  } else if (isError) {
    content = (
      <div
        className={`tw-flex tw-flex-col tw-items-start tw-gap-3 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        <span>{t(locale, "profileCuration.picker.error")}</span>
        <RetryButton isLoading={isFetching} onClick={onRetry} />
      </div>
    );
  } else if (curations.length === 0) {
    content = (
      <p
        className={`tw-mb-0 tw-py-3 tw-text-meta tw-font-normal tw-text-iron-500 ${messagePadding}`}
      >
        {t(locale, "profileCuration.picker.empty")}
      </p>
    );
  } else {
    content = (
      <>
        {curations.map((curation) =>
          renderRow({
            id: curation.id,
            label: curation.name,
            isSelected: selectedCurationId === curation.id,
            isSubmitting: submittingCurationId === curation.id,
            onClick: () => onSelectCuration(curation.id),
          })
        )}
      </>
    );
  }

  return (
    <section className={wrapperClassName}>
      <div className={`tw-flex tw-flex-col tw-gap-1 ${contentInset}`}>
        {!isMobileSheet && (
          <p className="tw-mb-0 tw-px-3 tw-pb-1 tw-pt-2 tw-text-label tw-font-medium tw-uppercase tw-text-iron-500">
            {t(locale, "profileCuration.picker.heading")}
          </p>
        )}
        {content}
        <div
          className={`tw-mt-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-pt-3 ${footerPadding}`}
        >
          <Button variant="secondary" size="xs" onClick={onCreateCuration}>
            {t(locale, "profileCuration.header.createAnother")}
          </Button>
        </div>
      </div>
    </section>
  );
}

function ProfileCurationPickerDialog({
  title,
  isOpen,
  onClose,
  ...pickerProps
}: Omit<ProfileCurationPickerProps, "variant"> & {
  readonly title: string;
  readonly isOpen: boolean;
  readonly onClose: () => void;
}) {
  return (
    <MobileWrapperDialog
      title={title}
      titleClassName="!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
      isOpen={isOpen}
      onClose={onClose}
      tabletModal
      maxWidthClass="md:tw-max-w-lg"
      headerClassName="tw-pb-4"
    >
      <ProfileCurationPicker {...pickerProps} variant="mobile-sheet" />
    </MobileWrapperDialog>
  );
}

const getProfileCurationAddPostHandler = ({
  profileCuration,
  onAddPost,
}: {
  readonly profileCuration: ApiWaveCuration | null;
  readonly onAddPost: () => void;
}): (() => void) | undefined =>
  profileCuration === null ? undefined : onAddPost;

export default function UserPageProfileWave({
  profile: initialProfile,
}: {
  readonly profile: ApiIdentity;
}) {
  const params = useParams();
  const router = useRouter();
  const locale = useBrowserLocale();
  const handleOrWallet = params["user"]?.toString() ?? "";
  const { containerRef, containerWidth } = useProfileMasonryContainerWidth();
  const { connectedProfile, activeProfileProxy, setToast } = useAuth();
  // Setting up a profile curation creates a wave, which moves to the 6529
  // Network with the other waves.
  const creationOnChain = useWaveCreationOnChain();
  const wavesWritesPaused = useWaveCreationPaused() && !creationOnChain;
  const { profile } = useIdentity({
    handleOrWallet,
    initialProfile,
  });
  const [candidate, setCandidate] = useState<{
    wave: ApiWave;
    expected: ApiProfileWaveResponse;
    owner: string | null;
  } | null>(null);
  const [isChangeWaveOpen, setIsChangeWaveOpen] = useState(false);
  const [isChangeCurationOpen, setIsChangeCurationOpen] = useState(false);
  const [isCreateCurationOpen, setIsCreateCurationOpen] = useState(false);
  const [isQuickPostOpen, setIsQuickPostOpen] = useState(false);
  const [isSetupOpen, setIsSetupOpen] = useState(false);
  const openProfileCurationSetup = () => {
    if (wavesWritesPaused) {
      setToast({
        message: t(locale, "wavesMove.newWavesClosed"),
        type: "error",
      });
      return;
    }
    setIsChangeWaveOpen(false);
    setIsSetupOpen(true);
  };
  const [isDisconnectOpen, setIsDisconnectOpen] = useState(false);
  const curationHeaderRef = useRef<HTMLDivElement | null>(null);
  const [organizingCurationId, setOrganizingCurationId] = useState<
    string | null
  >(null);
  const [submittingWaveId, setSubmittingWaveId] = useState<string | null>(null);
  const [submittingCurationId, setSubmittingCurationId] = useState<
    string | null
  >(null);

  const resolvedProfile = profile ?? initialProfile;
  const profileIdentityKey =
    getProfileIdentityKey(resolvedProfile) ?? handleOrWallet;
  const hasCreatedProfile = Boolean(resolvedProfile.handle?.trim());
  const initialProfileWave = useMemo<ApiProfileWaveResponse>(
    () => ({
      profile_wave_id: resolvedProfile.profile_wave_id,
      profile_curation_id: null,
    }),
    [resolvedProfile.profile_wave_id]
  );
  const { data: profileWave } = useProfileWave({
    identity: profileIdentityKey,
    initialProfileWave,
  });
  const isOwnProfile = isOwnProfileRoute({
    connectedProfile,
    handleOrWallet,
  });
  const canManageOwnOfficialWave = isOwnProfile && !activeProfileProxy;
  const profileWaveId = profileWave?.profile_wave_id ?? null;
  const profileCurationId = profileWave?.profile_curation_id ?? null;
  const profileIdentityForMasonry: ProfileIdentitySummary = {
    id: resolvedProfile.id,
    handle: resolvedProfile.handle,
    primary_address: resolvedProfile.primary_wallet,
  };
  const profileHref = `/${encodeURIComponent(handleOrWallet)}`;

  const {
    prepareProfileWave,
    updateProfileWave,
    replacementDialog,
    clearSelectedProfileWave,
    isPending,
    pendingAction,
  } = useProfileWaveMutation(resolvedProfile);
  const {
    data: curations,
    isLoading: areCurationsLoading,
    isError: areCurationsError,
    isFetching: areCurationsFetching,
    refetch: refetchCurations,
  } = useWaveCurations({
    waveId: profileWaveId ?? "",
    enabled: Boolean(profileWaveId),
  });
  const { wave, isLoading, isError, error, refetch, isFetching } =
    useWaveById(profileWaveId);

  const profileCuration = resolveProfileCuration(
    curations ?? [],
    profileCurationId
  );
  const {
    drops: arrangementProbeDrops,
    isPlaceholderData: isArrangementProbePlaceholder,
  } = useWaveCurationDrops({
    wave: wave ?? null,
    curationId: profileCuration?.id,
    enabled: canManageOwnOfficialWave && profileCuration !== null,
  });
  const permissionProbeDropId = useCurationPermissionProbe(
    profileCuration?.id,
    arrangementProbeDrops,
    isArrangementProbePlaceholder
  );
  const canArrangeProfileCuration = useCurationManagementPermission({
    curationId: profileCuration?.id ?? "",
    probeDropId: isArrangementProbePlaceholder ? "" : permissionProbeDropId,
  });
  const waveHref = wave ? getWaveHref(wave, profileCuration?.id ?? null) : null;
  const hasLoadedCurations = curations !== undefined;
  const canChangeSelection = !creationOnChain || isChainId(profileWaveId ?? "");
  const canSwitchOfficialCuration =
    canChangeSelection &&
    canManageOwnOfficialWave &&
    (curations?.length ?? 0) > 0;
  const openQuickPost = () => setIsQuickPostOpen(true);
  const addPostHandler = getProfileCurationAddPostHandler({
    profileCuration,
    onAddPost: openQuickPost,
  });

  const openWave = () => {
    if (!waveHref) {
      return;
    }

    router.push(waveHref, { scroll: false });
  };

  const retryOfficialWaveLoad = async () => {
    await refetch();
  };

  const retryCurationsLoad = async () => {
    await refetchCurations();
  };

  const selectOfficialCuration = async (curationId: string) => {
    const target = candidate?.wave.id ?? profileWaveId;
    if (!target || (candidate && candidate.owner !== resolvedProfile.id)) {
      return;
    }

    setSubmittingCurationId(curationId);

    try {
      const updatedProfile = await updateProfileWave(target, curationId, {
        expected: candidate?.expected,
      });
      if (updatedProfile) setIsChangeCurationOpen(false);
      return Boolean(updatedProfile);
    } finally {
      // A candidate confirmation is good for one attempt. A conflict must
      // return to the source picker and read the new selection before retry.
      if (candidate) {
        setIsCreateCurationOpen(false);
        setCandidate(null);
      }
      setSubmittingCurationId(null);
    }
  };

  const handleRemoveOfficialWave = async () => {
    setIsDisconnectOpen(true);
  };

  const removeOfficialWave = async () => {
    const updatedProfile = await clearSelectedProfileWave();
    if (updatedProfile) {
      setIsDisconnectOpen(false);
    }
  };

  const selectOfficialWave = async (waveId: string) => {
    setSubmittingWaveId(waveId);

    try {
      const updatedProfile = await updateProfileWave(waveId);
      if (updatedProfile) {
        setIsChangeWaveOpen(false);
        setIsChangeCurationOpen(false);
      }
    } finally {
      setSubmittingWaveId(null);
    }
  };

  const setupDialog = isSetupOpen &&
    canManageOwnOfficialWave &&
    !wavesWritesPaused && (
      <UserPageProfileCurationSetupDialog
        key={JSON.stringify([
          resolvedProfile.id,
          resolvedProfile.primary_wallet,
          creationOnChain,
        ])}
        onChain={creationOnChain}
        selection={profileWave}
        waveName={wave?.id === profileWaveId ? wave.name : undefined}
        curationName={
          profileCuration?.id === profileCurationId
            ? profileCuration.name
            : undefined
        }
        profile={resolvedProfile}
        isOpen={isSetupOpen}
        onClose={() => setIsSetupOpen(false)}
        onReady={() => {
          setIsSetupOpen(false);
          setIsQuickPostOpen(true);
        }}
      />
    );
  const chooseCandidate = async (item: ApiWave) => {
    const expected = await prepareProfileWave(item.id);
    if (!expected) return;
    setIsChangeWaveOpen(false);
    setCandidate({ wave: item, expected, owner: resolvedProfile.id });
  };
  const candidateCurations = useWaveCurations({
    waveId: candidate?.wave.id ?? "",
    enabled: !!candidate,
  });
  const replacement = replacementDialog && (
    <MobileWrapperConfirmationDialog {...replacementDialog} />
  );
  const candidateDialog =
    candidate?.owner === resolvedProfile.id &&
    creationOnChain &&
    canManageOwnOfficialWave &&
    (isCreateCurationOpen ? (
      <MyStreamWaveCurationCreateDialog
        wave={candidate.wave}
        isOpen
        onClose={() => setIsCreateCurationOpen(false)}
        onSaved={async (curation) => {
          if (await selectOfficialCuration(curation.id))
            setIsQuickPostOpen(true);
        }}
        permissionMode="profile"
      />
    ) : (
      <ProfileCurationPickerDialog
        title={t(locale, "profileCuration.picker.choose")}
        isOpen
        onClose={() => {
          setCandidate(null);
          setIsChangeCurationOpen(false);
        }}
        curations={candidateCurations.data ?? []}
        selectedCurationId={null}
        submittingCurationId={submittingCurationId}
        isLoading={candidateCurations.isLoading}
        isError={candidateCurations.isError}
        isFetching={candidateCurations.isFetching}
        onRetry={() => void candidateCurations.refetch()}
        onSelectCuration={(id) => void selectOfficialCuration(id)}
        onCreateCuration={() => setIsCreateCurationOpen(true)}
      />
    ));

  if (!profileWaveId) {
    return (
      <>
        <UserPageProfileWavePicker
          title={t(locale, "profileCuration.entry.startTitle")}
          identity={profileIdentityKey}
          isOwnProfile={isOwnProfile}
          hasCreatedProfile={hasCreatedProfile}
          hasActiveProfileProxy={Boolean(activeProfileProxy)}
          selectedWaveId={null}
          submittingWaveId={submittingWaveId}
          profileHref={profileHref}
          onCreateProfileCuration={openProfileCurationSetup}
          onSelectWave={selectOfficialWave}
          onNetworkWave={
            creationOnChain ? (item) => void chooseCandidate(item) : undefined
          }
        />
        {setupDialog}
        {candidateDialog}
        {replacement}
      </>
    );
  }

  if (isUnavailableWaveError(error)) {
    return (
      <>
        {setupDialog}
        <InfoPanel
          title={t(locale, "profileCuration.unavailable.title")}
          message={t(locale, "profileCuration.unavailable.message")}
          actions={
            canManageOwnOfficialWave ? (
              <Button
                type="button"
                onClick={
                  canChangeSelection
                    ? handleRemoveOfficialWave
                    : openProfileCurationSetup
                }
                disabled={isPending}
                variant="secondary"
                size="sm"
              >
                {isPending ? (
                  <CircleLoader />
                ) : (
                  canChangeSelection && (
                    <XMarkIcon
                      aria-hidden="true"
                      className="tw-h-4 tw-w-4 tw-flex-shrink-0"
                    />
                  )
                )}
                {t(
                  locale,
                  canChangeSelection
                    ? "profileCuration.header.disconnect"
                    : "profileCuration.entry.create"
                )}
              </Button>
            ) : undefined
          }
        />
        <MobileWrapperConfirmationDialog
          titleClassName="!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
          messageClassName="tw-text-md tw-font-normal tw-leading-6 tw-text-iron-300"
          isOpen={isDisconnectOpen}
          onClose={() => setIsDisconnectOpen(false)}
          onConfirm={() => void removeOfficialWave()}
          title={t(locale, "profileCuration.unavailable.disconnectTitle")}
          message={t(locale, "profileCuration.unavailable.disconnectMessage")}
          confirmText={t(locale, "profileCuration.header.disconnect")}
          isConfirming={isPending && pendingAction === "clear"}
        />
      </>
    );
  }

  if (isLoading) {
    return <LoadingPanel label={t(locale, "profileCuration.wave.loading")} />;
  }

  if (isError || !wave) {
    return (
      <InfoPanel
        title={t(locale, "profileCuration.wave.error")}
        message={t(locale, "profileCuration.wave.retry")}
        actions={
          <RetryButton isLoading={isFetching} onClick={retryOfficialWaveLoad} />
        }
      />
    );
  }

  return (
    <div className="tw-space-y-5">
      <div ref={curationHeaderRef} className="tw-relative">
        <OfficialWaveSummary
          waveName={wave.name}
          metadataLabel={getOfficialWaveMetadataLabel(wave, locale, "desktop")}
          mobileMetadataLabel={getOfficialWaveMetadataLabel(
            wave,
            locale,
            "mobile"
          )}
          profileCurationLabel={
            profileCuration
              ? getProfileCurationTitle(profileCuration, locale)
              : null
          }
          canManageOwnOfficialWave={canManageOwnOfficialWave}
          manageCurationControl={
            canManageOwnOfficialWave && profileCuration ? (
              <MyStreamWaveCurationTabMenu
                wave={wave}
                curation={profileCuration}
                triggerLabel={t(locale, "profileCuration.header.manage")}
                permissionMode="profile"
                canChooseAnotherCuration={canSwitchOfficialCuration}
                onChooseAnotherCuration={() => setIsChangeCurationOpen(true)}
                onChooseAnotherSourceWave={() => setIsChangeWaveOpen(true)}
                onHideFromProfile={
                  canChangeSelection ? handleRemoveOfficialWave : undefined
                }
                onReorderPosts={
                  canArrangeProfileCuration && arrangementProbeDrops.length > 1
                    ? () => setOrganizingCurationId(profileCuration.id)
                    : undefined
                }
                isProfileActionPending={
                  isPending || submittingCurationId !== null
                }
                onDeleted={async () => {
                  if (!canChangeSelection) return;
                  await clearSelectedProfileWave({
                    suppressSuccessToast: true,
                  });
                }}
              />
            ) : undefined
          }
          onOpenWave={openWave}
          onAddPost={addPostHandler}
        />
      </div>
      {canManageOwnOfficialWave && !profileCuration && creationOnChain && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIsChangeWaveOpen(true)}
        >
          {t(locale, "profileCuration.manage.chooseSourceWave")}
        </Button>
      )}
      {canManageOwnOfficialWave && (
        <MobileWrapperDialog
          title={t(locale, "profileCuration.manage.chooseSourceWave")}
          titleClassName="!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
          isOpen={isChangeWaveOpen}
          onClose={() => setIsChangeWaveOpen(false)}
          tabletModal
          maxWidthClass="md:tw-max-w-lg"
          headerClassName="tw-pb-4"
        >
          <UserPageProfileWavePicker
            identity={profileIdentityKey}
            isOwnProfile={true}
            hasCreatedProfile={hasCreatedProfile}
            hasActiveProfileProxy={false}
            selectedWaveId={profileWaveId}
            submittingWaveId={submittingWaveId}
            profileHref={profileHref}
            onCreateProfileCuration={openProfileCurationSetup}
            onSelectWave={selectOfficialWave}
            onNetworkWave={
              creationOnChain ? (item) => void chooseCandidate(item) : undefined
            }
            variant="mobile-sheet"
          />
        </MobileWrapperDialog>
      )}

      {!candidate && canSwitchOfficialCuration && (
        <ProfileCurationPickerDialog
          title={t(locale, "profileCuration.manage.chooseCuration")}
          isOpen={isChangeCurationOpen}
          onClose={() => setIsChangeCurationOpen(false)}
          curations={curations ?? []}
          selectedCurationId={profileCuration?.id ?? null}
          submittingCurationId={submittingCurationId}
          isLoading={areCurationsLoading}
          isError={areCurationsError}
          isFetching={areCurationsFetching}
          onRetry={retryCurationsLoad}
          onSelectCuration={(curationId) => selectOfficialCuration(curationId)}
          onCreateCuration={() => {
            setIsChangeCurationOpen(false);
            setIsCreateCurationOpen(true);
          }}
        />
      )}

      {!candidate && isCreateCurationOpen && canManageOwnOfficialWave && (
        <MyStreamWaveCurationCreateDialog
          wave={wave}
          isOpen={isCreateCurationOpen}
          onClose={() => setIsCreateCurationOpen(false)}
          onSaved={async (curation) => {
            if (await selectOfficialCuration(curation.id))
              setIsQuickPostOpen(true);
          }}
          permissionMode="profile"
        />
      )}

      {isQuickPostOpen && canManageOwnOfficialWave && profileCuration && (
        <UserPageProfileWaveQuickPostDialog
          key={JSON.stringify([
            profileIdentityKey,
            wave.id,
            profileCuration.id,
          ])}
          wave={wave}
          curation={profileCuration}
          isOpen={isQuickPostOpen}
          onClose={() => setIsQuickPostOpen(false)}
        />
      )}

      {setupDialog}
      {candidateDialog}
      {replacement}
      <MobileWrapperConfirmationDialog
        titleClassName="!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl"
        messageClassName="tw-text-md tw-font-normal tw-leading-6 tw-text-iron-300"
        isOpen={isDisconnectOpen}
        onClose={() => setIsDisconnectOpen(false)}
        onConfirm={() => void removeOfficialWave()}
        title={t(locale, "profileCuration.disconnect.title")}
        message={t(locale, "profileCuration.disconnect.message")}
        confirmText={t(locale, "profileCuration.header.disconnect")}
        isConfirming={isPending && pendingAction === "clear"}
      />

      <div ref={containerRef} className="tw-min-w-0 tw-flex-1">
        <UserPageProfileWaveContent
          key={profileCuration?.id ?? "no-curation"}
          isOrganizing={
            canManageOwnOfficialWave &&
            canArrangeProfileCuration &&
            organizingCurationId === profileCuration?.id
          }
          onDoneOrganizing={() => {
            setOrganizingCurationId(null);
            requestAnimationFrame(() =>
              curationHeaderRef.current
                ?.querySelector<HTMLButtonElement>(
                  `button[aria-label="${t(locale, "profileCuration.manage.menuAria")}"]`
                )
                ?.focus()
            );
          }}
          canManageOwnOfficialWave={canManageOwnOfficialWave}
          containerWidth={containerWidth}
          onCreateCuration={() => setIsCreateCurationOpen(true)}
          onAddPost={openQuickPost}
          profileIdentity={profileIdentityForMasonry}
          areCurationsError={areCurationsError}
          areCurationsFetching={areCurationsFetching}
          areCurationsLoading={areCurationsLoading}
          hasLoadedCurations={hasLoadedCurations}
          onRetryCurations={retryCurationsLoad}
          profileCuration={profileCuration}
          wave={wave}
        />
      </div>
    </div>
  );
}
