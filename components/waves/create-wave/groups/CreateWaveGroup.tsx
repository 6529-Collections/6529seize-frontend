"use client";

import { DEFAULT_LOCALE } from "@/i18n/locales";
import {
  holderIssue,
  isNetworkWaveGroup,
  useNetworkWavePicker,
} from "./networkWaveGroups";
import { useQuery } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { WaveGroupsConfig } from "@/types/waves.types";
import { CreateWaveGroupConfigType } from "@/types/waves.types";
import {
  getCreateWaveDefaultGroupLabel,
  getCreateWaveGroupLabel,
} from "@/helpers/waves/waves.constants";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import { fetchGroupById } from "@/services/api/groups-api";
import { useAuth } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import CreateWaveToggle from "../utils/CreateWaveToggle";
import { getOnlyMeGroupDescription } from "../services/waveGroupService";
import {
  buildInlineGroupName,
  getInlineGroupIdentityFromProfile,
} from "./createWaveInlineGroupBuilder";
import CreateWaveGroupInlinePanel from "./CreateWaveGroupInlinePanel";
import { CREATE_WAVE_FORM_STYLES } from "../utils/createWaveFormStyles";

function getSelectedGroupWallets({
  selectedGroup,
  identityGroupId,
  restoredWallets,
}: {
  readonly selectedGroup: ApiGroupDetails | null;
  readonly identityGroupId: string | null;
  readonly restoredWallets: readonly string[] | undefined;
}): readonly string[] | undefined {
  if (selectedGroup === null) {
    return undefined;
  }
  if (identityGroupId === null) {
    return [];
  }
  return restoredWallets;
}

export default function CreateWaveGroup({
  waveName,
  waveType,
  groupType,
  chatEnabled,
  adminCanDeleteDrops,
  setChatEnabled,
  onGroupSelect,
  onCriteriaReplacementChange,
  onGroupResolutionChange,
  onInlineGroupCreate,
  onMakeWavePublic,
  showMatchWaveAccess = false,
  inheritAdmin = false,
  onMatchWaveAccess,
  groupsCache,
  groups,
  setDropsAdminCanDelete,
  errorMessage,
}: {
  readonly waveName: string;
  readonly waveType: ApiWaveType;
  readonly groupType: CreateWaveGroupConfigType;
  readonly chatEnabled: boolean;
  readonly adminCanDeleteDrops: boolean;
  readonly setChatEnabled: (enabled: boolean) => void;
  readonly onGroupSelect: (group: ApiGroupDetails | null) => void;
  readonly onCriteriaReplacementChange: (active: boolean) => void;
  readonly onGroupResolutionChange: (active: boolean) => void;
  readonly onInlineGroupCreate: (
    payload: ApiCreateGroup
  ) => Promise<ApiGroupDetails | null>;
  readonly onMakeWavePublic?: (() => void) | undefined;
  readonly showMatchWaveAccess?: boolean | undefined;
  readonly inheritAdmin?: boolean;
  readonly onMatchWaveAccess?: (() => void) | undefined;
  readonly groupsCache: Record<string, ApiGroupDetails>;
  readonly groups: WaveGroupsConfig;
  readonly setDropsAdminCanDelete: (adminCanDeleteDrops: boolean) => void;
  readonly errorMessage: string | null;
}) {
  const locale = useBrowserLocale();
  const networkPicker = useNetworkWavePicker();
  const { connectedProfile } = useAuth();
  const defaultIncludedIdentity =
    getInlineGroupIdentityFromProfile(connectedProfile);
  const getSelectedGroupId = () => {
    switch (groupType) {
      case CreateWaveGroupConfigType.ADMIN:
        return groups.admin;
      case CreateWaveGroupConfigType.CAN_VIEW:
        return groups.canView;
      case CreateWaveGroupConfigType.CAN_DROP:
        return groups.canDrop;
      case CreateWaveGroupConfigType.CAN_VOTE:
        return groups.canVote;
      case CreateWaveGroupConfigType.CAN_CHAT:
        return groups.canChat;
      default:
        return null;
    }
  };

  const selectedGroupId = getSelectedGroupId();
  const cachedSelectedGroup: ApiGroupDetails | null =
    selectedGroupId && groupsCache[selectedGroupId]
      ? groupsCache[selectedGroupId]
      : null;
  const savedGroupId = selectedGroupId ?? "";
  const shouldRestoreSelectedGroup =
    selectedGroupId !== null && cachedSelectedGroup === null;
  const {
    data: restoredSelectedGroup,
    isError: isRestoreError,
    isFetching: isRestoring,
    refetch: retryRestore,
  } = useQuery<ApiGroupDetails>({
    queryKey: [QueryKey.GROUPS, "create-wave-selected-group", savedGroupId],
    queryFn: async ({ signal }) => {
      await Promise.resolve();
      const reportResolution = (active: boolean) => {
        // Saving can cancel the inherited group's refresh. That old request
        // must not change whether the wizard can continue with the new group.
        if (!signal.aborted) {
          onGroupResolutionChange(active);
        }
      };
      reportResolution(true);
      try {
        const restoredGroup = await fetchGroupById(savedGroupId, { signal });
        reportResolution(networkPicker && holderIssue(restoredGroup) !== null);
        return restoredGroup;
      } catch (error) {
        reportResolution(true);
        throw error;
      }
    },
    enabled: shouldRestoreSelectedGroup,
    staleTime: 60_000,
  });
  const selectedGroup = cachedSelectedGroup ?? restoredSelectedGroup ?? null;
  const blocked =
    networkPicker && selectedGroup ? holderIssue(selectedGroup) : null;
  const selectedGroupIdentityGroupId =
    selectedGroup?.group.identity_group_id ?? null;
  const selectedGroupExcludedIdentityGroupId =
    selectedGroup?.group.excluded_identity_group_id ?? null;
  const selectedGroupIdForWallets = selectedGroup?.id ?? "";
  const {
    data: restoredIncludedWallets,
    isError: isIncludedWalletRestoreError,
    isFetching: isRestoringIncludedWallets,
    refetch: retryIncludedWalletRestore,
  } = useQuery<string[]>({
    queryKey: [
      QueryKey.GROUP_WALLET_GROUP_WALLETS,
      {
        group_id: selectedGroupIdForWallets,
        wallet_group_id: selectedGroupIdentityGroupId,
      },
    ],
    queryFn: async ({ signal }) =>
      await commonApiFetch<string[]>({
        endpoint: `groups/${encodeURIComponent(
          selectedGroupIdForWallets
        )}/identity_groups/${encodeURIComponent(
          selectedGroupIdentityGroupId ?? ""
        )}`,
        signal,
      }),
    enabled: selectedGroup !== null && selectedGroupIdentityGroupId !== null,
    staleTime: 60_000,
  });
  const {
    data: restoredExcludedWallets,
    isError: isExcludedWalletRestoreError,
    isFetching: isRestoringExcludedWallets,
    refetch: retryExcludedWalletRestore,
  } = useQuery<string[]>({
    queryKey: [
      QueryKey.GROUP_WALLET_GROUP_WALLETS,
      {
        group_id: selectedGroupIdForWallets,
        wallet_group_id: selectedGroupExcludedIdentityGroupId,
      },
    ],
    queryFn: async ({ signal }) =>
      await commonApiFetch<string[]>({
        endpoint: `groups/${encodeURIComponent(
          selectedGroupIdForWallets
        )}/identity_groups/${encodeURIComponent(
          selectedGroupExcludedIdentityGroupId ?? ""
        )}`,
        signal,
      }),
    enabled:
      selectedGroup !== null && selectedGroupExcludedIdentityGroupId !== null,
    staleTime: 60_000,
  });
  const selectedGroupIncludedWallets = getSelectedGroupWallets({
    selectedGroup,
    identityGroupId: selectedGroupIdentityGroupId,
    restoredWallets: restoredIncludedWallets,
  });
  const selectedGroupExcludedWallets = getSelectedGroupWallets({
    selectedGroup,
    identityGroupId: selectedGroupExcludedIdentityGroupId,
    restoredWallets: restoredExcludedWallets,
  });
  const isRestoringCriteria =
    isRestoring || isRestoringIncludedWallets || isRestoringExcludedWallets;
  const hasRestoreError =
    isRestoreError ||
    isIncludedWalletRestoreError ||
    isExcludedWalletRestoreError;
  const isNotChatWave = waveType !== ApiWaveType.Chat;
  const inputDisabled =
    isNotChatWave &&
    groupType === CreateWaveGroupConfigType.CAN_CHAT &&
    !chatEnabled;
  const onChatEnabledChange = (enabled: boolean) => {
    if (!enabled) {
      onCriteriaReplacementChange(false);
      onGroupResolutionChange(false);
    }
    setChatEnabled(enabled);
  };
  const networkView =
    networkPicker && groupType === CreateWaveGroupConfigType.CAN_VIEW;
  // Clearing a subwave admin selection would restore the parent's admins.
  // Require an explicit replacement instead of silently granting that access.
  const allowGroupClear =
    groupType === CreateWaveGroupConfigType.ADMIN
      ? !inheritAdmin
      : !networkView && !blocked;
  const allowPublic =
    !networkView ||
    (selectedGroup !== null &&
      selectedGroup.id === selectedGroupId &&
      isNetworkWaveGroup(selectedGroup) &&
      !hasRestoreError &&
      !isRestoringCriteria);
  const onSelectedGroupChange = (group: ApiGroupDetails | null) => {
    if (!group && !allowGroupClear) return;
    onGroupResolutionChange(false);
    onGroupSelect(group);
  };
  const defaultLabel = selectedGroupId
    ? t(locale, "waves.create.groups.selectedGroup")
    : getCreateWaveDefaultGroupLabel(locale, groupType);
  const groupLabel = getCreateWaveGroupLabel(locale, waveType, groupType);
  const defaultMembersPreviewTarget =
    groupType === CreateWaveGroupConfigType.ADMIN &&
    selectedGroupId === null &&
    connectedProfile?.primary_wallet
      ? {
          kind: "draft" as const,
          group: getOnlyMeGroupDescription(connectedProfile.primary_wallet),
          summary: defaultLabel,
        }
      : undefined;
  const suggestedName = buildInlineGroupName({
    waveName,
    // Saved names include this suffix as data. Do not change it with the viewer's language.
    groupLabel: getCreateWaveGroupLabel(DEFAULT_LOCALE, waveType, groupType),
    fallbackName: t(locale, "waves.create.groups.defaultGroupName"),
  });
  const labelId = `wave-group-${groupType.toLowerCase()}-label`;
  const errorId = `wave-group-${groupType.toLowerCase()}-error`;
  const restoreErrorId = `wave-group-${groupType.toLowerCase()}-restore-error`;
  const message = blocked ? t(locale, blocked) : errorMessage;
  const hasError = Boolean(message) || hasRestoreError;
  const describedBy = [
    message ? errorId : null,
    hasRestoreError ? restoreErrorId : null,
  ]
    .filter((value): value is string => value !== null)
    .join(" ");

  return (
    <fieldset
      className={`tw-m-0 tw-flex tw-min-w-0 tw-flex-col tw-gap-y-3 tw-rounded-xl tw-border tw-border-solid tw-bg-iron-900 tw-p-4 sm:tw-p-5 [&:has([data-mobile-group-editor])]:tw-rounded-none [&:has([data-mobile-group-editor])]:tw-border-x-0 [&:has([data-mobile-group-editor])]:tw-bg-transparent [&:has([data-mobile-group-editor])]:tw-px-0 ${
        hasError ? "tw-scroll-mb-32 tw-border-error/70" : "tw-border-white/5"
      }`}
      aria-labelledby={labelId}
      aria-describedby={describedBy || undefined}
      data-wave-group-invalid={hasError ? true : undefined}
      tabIndex={hasError ? -1 : undefined}
    >
      <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-3">
        <h3 id={labelId} className={CREATE_WAVE_FORM_STYLES.sectionTitle}>
          {groupLabel}
        </h3>
        {isNotChatWave && groupType === CreateWaveGroupConfigType.CAN_CHAT && (
          <CreateWaveToggle
            enabled={chatEnabled}
            onChange={onChatEnabledChange}
            label={t(locale, "waves.create.groups.enableChat")}
            displayLabel={true}
          />
        )}
        {groupType === CreateWaveGroupConfigType.ADMIN && (
          <CreateWaveToggle
            enabled={adminCanDeleteDrops}
            onChange={setDropsAdminCanDelete}
            label={t(locale, "waves.create.groups.allowAdminsToDeletePosts")}
            displayLabel={true}
          />
        )}
      </div>

      <CreateWaveGroupInlinePanel
        key={`${inputDisabled ? "disabled" : "enabled"}-${selectedGroupId ?? "everyone"}`}
        suggestedName={suggestedName}
        defaultLabel={defaultLabel}
        disabled={inputDisabled}
        selectedGroup={selectedGroup}
        allowGroupClear={allowGroupClear}
        selectedGroupIncludedWallets={selectedGroupIncludedWallets}
        selectedGroupExcludedWallets={selectedGroupExcludedWallets}
        membersRoleLabel={groupLabel}
        defaultMembersPreviewTarget={defaultMembersPreviewTarget}
        defaultIncludedIdentity={defaultIncludedIdentity}
        showMakeWavePublic={
          groupType === CreateWaveGroupConfigType.CAN_VIEW &&
          selectedGroupId !== null &&
          allowPublic &&
          !blocked
        }
        onMakeWavePublic={() => {
          if (!allowPublic || blocked) return;
          onCriteriaReplacementChange(false);
          onGroupResolutionChange(false);
          onMakeWavePublic?.();
        }}
        showMatchWaveAccess={showMatchWaveAccess && !blocked}
        onMatchWaveAccess={() => {
          onCriteriaReplacementChange(false);
          onGroupResolutionChange(false);
          onMatchWaveAccess?.();
        }}
        onCriteriaReplacementChange={onCriteriaReplacementChange}
        onChange={onSelectedGroupChange}
        onCreateGroup={onInlineGroupCreate}
      />
      {isRestoringCriteria ? (
        <output className="tw-m-0 tw-block tw-text-sm tw-text-iron-400">
          {t(locale, "waves.create.groups.restore.loading")}
        </output>
      ) : null}
      {hasRestoreError ? (
        <div
          id={restoreErrorId}
          className="tw-flex tw-flex-wrap tw-items-center tw-gap-3"
          role="alert"
        >
          <p className="tw-m-0 tw-min-w-0 tw-flex-1 tw-text-sm tw-text-error">
            {t(locale, "waves.create.groups.restore.error")}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (isRestoreError) {
                void retryRestore();
              }
              if (isIncludedWalletRestoreError) {
                void retryIncludedWalletRestore();
              }
              if (isExcludedWalletRestoreError) {
                void retryExcludedWalletRestore();
              }
            }}
          >
            {t(locale, "waves.create.groups.restore.retry")}
          </Button>
        </div>
      ) : null}
      {message && (
        <p
          id={errorId}
          className="tw-m-0 tw-text-sm tw-text-error"
          role="alert"
        >
          {message}
        </p>
      )}
    </fieldset>
  );
}
