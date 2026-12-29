"use client";

import { DEFAULT_LOCALE } from "@/i18n/locales";
import { useContext, useMemo, useState, type ReactNode } from "react";
import {
  ArrowPathIcon,
  GlobeAltIcon,
  UserGroupIcon,
} from "@heroicons/react/24/outline";
import GroupAssignmentDialog from "@/components/groups/assignment/GroupAssignmentDialog";
import { MobilePageContext } from "@/components/mobile-navigation/MobilePageContext";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import Button from "@/components/utils/button/Button";
import { buildInlineGroupName } from "@/components/waves/create-wave/groups/createWaveInlineGroupBuilder";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import {
  getCreateWaveDefaultGroupLabel,
  getCreateWaveGroupLabel,
} from "@/helpers/waves/waves.constants";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroup } from "@/generated/models/ApiGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/wave-create";
import { t, type MessageKey } from "@/i18n/messages";
import { CreateWaveGroupConfigType } from "@/types/waves.types";
import { WaveGroupType } from "../WaveGroup.types";
import { areWaveGroupCriteriaEqual } from "./buttons/utils/waveGroupCriteriaMatch";
import { useWaveGroupCriteria } from "./hooks/useWaveGroupCriteria";

const WAVE_GROUP_TO_CREATE_GROUP_TYPE = {
  [WaveGroupType.VIEW]: CreateWaveGroupConfigType.CAN_VIEW,
  [WaveGroupType.DROP]: CreateWaveGroupConfigType.CAN_DROP,
  [WaveGroupType.VOTE]: CreateWaveGroupConfigType.CAN_VOTE,
  [WaveGroupType.CHAT]: CreateWaveGroupConfigType.CAN_CHAT,
  [WaveGroupType.ADMIN]: CreateWaveGroupConfigType.ADMIN,
} satisfies Record<WaveGroupType, CreateWaveGroupConfigType>;

const VISIBILITY_MATCH_TYPES = new Set<WaveGroupType>([
  WaveGroupType.DROP,
  WaveGroupType.VOTE,
  WaveGroupType.CHAT,
]);

const MAKE_PUBLIC_ACTION = "make-public";

const EDIT_ACCESS_MESSAGES = {
  title: "waves.create.groups.editAccess.title",
  description: "waves.create.groups.editAccess.description",
  makePublic: "waves.create.groups.editAccess.makePublic",
  makePublicDescription: "waves.create.groups.editAccess.makePublicDescription",
  useVisibility: "waves.create.groups.editAccess.useVisibility",
  useVisibilityDescription:
    "waves.create.groups.editAccess.useVisibilityDescription",
  useVisibilityPublicDescription:
    "waves.create.groups.editAccess.useVisibilityPublicDescription",
  makePublicConfirmTitle:
    "waves.create.groups.editAccess.makePublicConfirmTitle",
  useVisibilityConfirmTitle:
    "waves.create.groups.editAccess.useVisibilityConfirmTitle",
  makePublicConfirmMessage:
    "waves.create.groups.editAccess.makePublicConfirmMessage",
  useVisibilityConfirmMessage:
    "waves.create.groups.editAccess.useVisibilityConfirmMessage",
  useVisibilityPublicConfirmMessage:
    "waves.create.groups.editAccess.useVisibilityPublicConfirmMessage",
  confirmMakePublic: "waves.create.groups.editAccess.confirmMakePublic",
  confirmUseVisibility: "waves.create.groups.editAccess.confirmUseVisibility",
} as const;

type ConfirmationAction =
  | typeof MAKE_PUBLIC_ACTION
  | "use-visibility"
  | { readonly adminId: string; readonly snapshot: string };

function adminChatTarget(wave: ApiWave, type: WaveGroupType) {
  const admin = wave.wave.admin_group.group;
  const chat = wave.chat.scope.group;
  if (
    type !== WaveGroupType.CHAT ||
    !wave.chat.enabled ||
    !admin?.id?.trim() ||
    !admin.name?.trim() ||
    admin.is_hidden !== false ||
    admin.is_direct_message ||
    chat?.id === admin.id ||
    (chat !== null && !chat.id)
  )
    return null;
  return {
    adminId: admin.id,
    name: admin.name,
    snapshot: JSON.stringify([
      wave.id,
      admin.id,
      admin.name,
      chat?.id,
      wave.chat.replies?.open,
    ]),
  };
}

function AccessShortcut({
  description,
  disabled,
  icon,
  label,
  onClick,
}: {
  readonly description: string;
  readonly disabled: boolean;
  readonly icon: ReactNode;
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <div className="tw-flex tw-flex-col tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900/70 tw-p-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
      <p className="tw-mb-0 tw-min-w-0 tw-break-words tw-text-sm tw-leading-5 tw-text-iron-300">
        {description}
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={disabled}
        className="tw-w-full sm:tw-w-auto sm:tw-shrink-0"
        onClick={onClick}
      >
        {icon}
        {label}
      </Button>
    </div>
  );
}

function focusChangedReview(message: HTMLSpanElement | null) {
  message?.focus();
}

export default function WaveGroupChangeDialog({
  wave,
  type,
  currentGroup,
  defaultIncludedIdentity,
  accessLabel,
  disabled = false,
  embedded = false,
  onClose,
  onGroupChange,
  onUseAdminGroup,
  onCreateGroup,
  canReplaceGroup,
  onReplaceGroup,
}: {
  readonly wave: ApiWave;
  readonly type: WaveGroupType;
  readonly currentGroup: ApiGroup | null;
  readonly defaultIncludedIdentity: CommunityMemberMinimal | null;
  readonly accessLabel: string;
  readonly disabled?: boolean;
  readonly embedded?: boolean;
  readonly onClose: () => void;
  readonly onGroupChange: (
    group: ApiGroupDetails | null
  ) => void | boolean | Promise<void | boolean>;
  readonly onUseAdminGroup?: ((id: string) => Promise<boolean>) | undefined;
  readonly onCreateGroup: (
    payload: ApiCreateGroup
  ) => Promise<ApiGroupDetails | null>;
  /** Whether the connected identity can change `group` in place. */
  readonly canReplaceGroup?: ((group: ApiGroupDetails) => boolean) | undefined;
  /**
   * Changes `group` itself, so every wave that uses it follows. True once
   * it went through.
   */
  readonly onReplaceGroup?:
    | ((group: ApiGroupDetails, payload: ApiCreateGroup) => Promise<boolean>)
    | undefined;
}) {
  const locale = useBrowserLocale();
  const mobilePage = useContext(MobilePageContext);
  const [confirmationAction, setConfirmationAction] =
    useState<ConfirmationAction | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const currentCriteria = useWaveGroupCriteria(currentGroup?.id ?? null);
  const canMatchVisibility = VISIBILITY_MATCH_TYPES.has(type);
  const visibilityGroupId = wave.visibility.scope.group?.id ?? null;
  const visibilityCriteria = useWaveGroupCriteria(
    canMatchVisibility ? visibilityGroupId : null
  );
  const groupConfigType = WAVE_GROUP_TO_CREATE_GROUP_TYPE[type];
  const groupLabel = getCreateWaveGroupLabel(
    locale,
    wave.wave.type,
    groupConfigType
  );
  const defaultLabel = getCreateWaveDefaultGroupLabel(locale, groupConfigType);
  const suggestedName = buildInlineGroupName({
    waveName: wave.name,
    // Saved names include this suffix as data. Do not change it with the viewer's language.
    groupLabel: getCreateWaveGroupLabel(
      DEFAULT_LOCALE,
      wave.wave.type,
      groupConfigType
    ),
    fallbackName: t(locale, "waves.create.groups.defaultGroupName"),
  });
  const criteriaMatch = useMemo(() => {
    if (
      !canMatchVisibility ||
      currentCriteria.criteria === null ||
      visibilityCriteria.criteria === null
    ) {
      return null;
    }
    return areWaveGroupCriteriaEqual(
      currentCriteria.criteria,
      visibilityCriteria.criteria
    );
  }, [
    canMatchVisibility,
    currentCriteria.criteria,
    visibilityCriteria.criteria,
  ]);
  const showMakePublic = type === WaveGroupType.VIEW && currentGroup !== null;
  const showUseVisibility = canMatchVisibility && criteriaMatch === false;
  const visibilityIsPublic = visibilityGroupId === null;
  let shortcut: ReactNode = null;
  if (showMakePublic) {
    shortcut = (
      <AccessShortcut
        description={t(locale, EDIT_ACCESS_MESSAGES.makePublicDescription)}
        disabled={disabled}
        icon={<GlobeAltIcon aria-hidden="true" className="tw-size-4" />}
        label={t(locale, EDIT_ACCESS_MESSAGES.makePublic)}
        onClick={() => setConfirmationAction(MAKE_PUBLIC_ACTION)}
      />
    );
  } else if (showUseVisibility) {
    const descriptionKey = visibilityIsPublic
      ? EDIT_ACCESS_MESSAGES.useVisibilityPublicDescription
      : EDIT_ACCESS_MESSAGES.useVisibilityDescription;
    shortcut = (
      <AccessShortcut
        description={t(locale, descriptionKey, { groupLabel: accessLabel })}
        disabled={disabled}
        icon={<ArrowPathIcon aria-hidden="true" className="tw-size-4" />}
        label={t(locale, EDIT_ACCESS_MESSAGES.useVisibility)}
        onClick={() => setConfirmationAction("use-visibility")}
      />
    );
  }

  const admin = onUseAdminGroup && adminChatTarget(wave, type);
  const reviewingAdmin =
    confirmationAction !== null && typeof confirmationAction === "object";
  const adminChanged =
    reviewingAdmin && admin?.snapshot !== confirmationAction.snapshot;
  if (admin) {
    shortcut = (
      <div className="tw-flex tw-flex-col tw-gap-3">
        <AccessShortcut
          description={t(
            locale,
            "waves.create.groups.editAccess.useAdminsDescription",
            {
              name: admin.name,
            }
          )}
          disabled={disabled}
          icon={<UserGroupIcon aria-hidden="true" className="tw-size-4" />}
          label={t(locale, "waves.create.groups.editAccess.useAdmins")}
          onClick={() => setConfirmationAction(admin)}
        />
        {shortcut}
      </div>
    );
  }

  const confirmShortcut = async () => {
    if (confirmationAction === null || disabled || isConfirming) {
      return;
    }
    setIsConfirming(true);
    try {
      if (reviewingAdmin) {
        if (!adminChanged && onUseAdminGroup) {
          await onUseAdminGroup(confirmationAction.adminId);
        }
        return;
      }
      if (confirmationAction === "use-visibility" && !showUseVisibility) return;
      const nextGroup =
        confirmationAction === MAKE_PUBLIC_ACTION
          ? null
          : (visibilityCriteria.criteria?.group ?? null);
      if (
        confirmationAction === "use-visibility" &&
        !visibilityIsPublic &&
        nextGroup?.id !== visibilityGroupId
      )
        return;
      await onGroupChange(nextGroup);
    } finally {
      setIsConfirming(false);
      setConfirmationAction(null);
    }
  };
  // The group keeps its name when it changes in place: only its criteria
  // and members change.
  const replaceableGroup = currentCriteria.criteria?.group ?? null;
  const replaceGroup =
    replaceableGroup !== null &&
    onReplaceGroup !== undefined &&
    canReplaceGroup?.(replaceableGroup) === true
      ? (payload: ApiCreateGroup) =>
          onReplaceGroup(replaceableGroup, {
            ...payload,
            name: replaceableGroup.name,
          })
      : undefined;
  const confirmationIsPublic =
    confirmationAction === MAKE_PUBLIC_ACTION || visibilityIsPublic;
  let confirmationTitleKey: MessageKey =
    confirmationAction === MAKE_PUBLIC_ACTION
      ? EDIT_ACCESS_MESSAGES.makePublicConfirmTitle
      : EDIT_ACCESS_MESSAGES.useVisibilityConfirmTitle;
  let confirmationMessageKey: MessageKey =
    EDIT_ACCESS_MESSAGES.useVisibilityConfirmMessage;
  if (confirmationAction === MAKE_PUBLIC_ACTION) {
    confirmationMessageKey = EDIT_ACCESS_MESSAGES.makePublicConfirmMessage;
  } else if (confirmationIsPublic) {
    confirmationMessageKey =
      EDIT_ACCESS_MESSAGES.useVisibilityPublicConfirmMessage;
  }
  let confirmationConfirmTextKey: MessageKey = confirmationIsPublic
    ? EDIT_ACCESS_MESSAGES.confirmMakePublic
    : EDIT_ACCESS_MESSAGES.confirmUseVisibility;
  if (reviewingAdmin) {
    confirmationTitleKey =
      "waves.create.groups.editAccess.useAdminsConfirmTitle";
    confirmationMessageKey = "waves.create.groups.editAccess.useAdminsConfirm";
    if (adminChanged) {
      confirmationMessageKey =
        "waves.create.groups.editAccess.useAdminsChanged";
    } else if (wave.chat.replies?.open) {
      confirmationMessageKey =
        "waves.create.groups.editAccess.useAdminsOpenConfirm";
    }
    confirmationConfirmTextKey = "waves.create.groups.editAccess.useAdmins";
  }

  const confirmationMessage = t(locale, confirmationMessageKey, {
    name: admin?.name ?? "",
    groupLabel: accessLabel,
  });

  return (
    <>
      <GroupAssignmentDialog
        embedded={embedded}
        title={t(locale, EDIT_ACCESS_MESSAGES.title, {
          groupLabel: accessLabel,
        })}
        description={t(locale, EDIT_ACCESS_MESSAGES.description, {
          groupLabel: accessLabel,
        })}
        suggestedName={suggestedName}
        defaultLabel={defaultLabel}
        selectedGroup={currentCriteria.criteria?.group ?? null}
        selectedGroupIncludedWallets={currentCriteria.criteria?.includedWallets}
        selectedGroupExcludedWallets={currentCriteria.criteria?.excludedWallets}
        defaultIncludedIdentity={defaultIncludedIdentity}
        membersRoleLabel={groupLabel}
        allowGroupClear={false}
        showChooseGroup={false}
        isWaveAccessEditor={true}
        disabled={disabled}
        startMode="criteria"
        beforePanel={shortcut}
        isContentLoading={currentCriteria.isLoading}
        contentError={currentCriteria.isError}
        paused={confirmationAction !== null}
        onRetry={currentCriteria.retry}
        onClose={onClose}
        onChange={onGroupChange}
        onCreateGroup={onCreateGroup}
        onReplaceGroup={replaceGroup}
      />
      <MobileWrapperConfirmationDialog
        zIndexClassName={
          embedded && mobilePage?.springMotion ? "tw-z-[11000]" : undefined
        }
        isOpen={confirmationAction !== null}
        title={t(locale, confirmationTitleKey)}
        message={
          adminChanged ? (
            <span
              ref={focusChangedReview}
              tabIndex={-1}
              className="tw-block tw-rounded focus:tw-outline focus:tw-outline-2 focus:tw-outline-offset-2 focus:tw-outline-primary-400"
            >
              {confirmationMessage}
            </span>
          ) : (
            confirmationMessage
          )
        }
        confirmText={t(locale, confirmationConfirmTextKey)}
        cancelText={t(locale, "waves.create.actions.cancel")}
        confirmVariant="destructive"
        isConfirming={isConfirming}
        confirmDisabled={disabled || adminChanged}
        onClose={() => setConfirmationAction(null)}
        onConfirm={() => {
          void confirmShortcut();
        }}
      />
    </>
  );
}
