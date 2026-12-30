"use client";

import { useContext, useRef, useState } from "react";
import {
  WaveInformationPanelContext,
  useWaveInformationPanel,
} from "@/components/brain/mobile/WaveInformationPanelContext";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowsUpDownIcon,
  ChatBubbleOvalLeftIcon,
  Cog6ToothIcon,
  EllipsisVerticalIcon,
  EyeIcon,
  EyeSlashIcon,
  PencilSquareIcon,
  Squares2X2Icon,
  TrashIcon,
} from "@heroicons/react/24/outline";
import { CompactMenu, type CompactMenuItem } from "@/components/compact-menu";
import CompactMenuMobileBottomSheet from "@/components/compact-menu/CompactMenuMobileBottomSheet";
import { DEFAULT_TRIGGER_CLASSES } from "@/components/compact-menu/constants";
import { PHONE_WAVES_LAYOUT_QUERY } from "@/constants/waves-layout";
import { useAuth } from "@/components/auth/Auth";
import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import Button from "@/components/utils/button/Button";
import IconButton from "@/components/utils/button/IconButton";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";
import type { DropCurationMembership } from "@/hooks/drops/useDropCurations";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import { invalidateProfileWaveQueries } from "@/hooks/useProfileWave";
import { getWaveCurationsQueryKey } from "@/hooks/waves/useWaveCurations";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { isChainId } from "@/lib/chain-waves/ids";
import { useWaveCreationOnChain } from "@/hooks/useWavesMovePhase";
import { useProfileWaveMutation } from "@/hooks/useProfileWaveMutation";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/profile-curation";
import { t } from "@/i18n/messages";
import { commonApiDelete } from "@/services/api/common-api";
import clsx from "clsx";
import MyStreamWaveCurationCreateDialog from "./MyStreamWaveCurationCreateDialog";

interface MyStreamWaveCurationTabMenuProps {
  readonly mobileSheet?: boolean | undefined;
  readonly wave: ApiWave;
  readonly curation: ApiWaveCuration;
  readonly onDeleted?: (() => Promise<void> | void) | undefined;
  readonly canSetAsProfileCuration?: boolean | undefined;
  readonly isSetAsProfileCurationPending?: boolean | undefined;
  readonly leadingItems?: readonly CompactMenuItem[] | undefined;
  readonly triggerAriaLabel?: string | undefined;
  readonly triggerVariant?: "configuration" | "tabs" | undefined;
  readonly triggerLabel?: string | undefined;
  readonly permissionMode?: "standard" | "profile" | undefined;
  readonly canChooseAnotherCuration?: boolean | undefined;
  readonly onChooseAnotherCuration?: (() => void) | undefined;
  readonly onChooseAnotherSourceWave?: (() => void) | undefined;
  readonly onHideFromProfile?: (() => void) | undefined;
  readonly onReorderPosts?: (() => void) | undefined;
  readonly isProfileActionPending?: boolean | undefined;
}

const EMPTY_MENU_ITEMS: readonly CompactMenuItem[] = [];
const PROFILE_MENU_ICONS = new Map<string, typeof PencilSquareIcon>([
  ["edit", PencilSquareIcon],
  ["reorder-posts", ArrowsUpDownIcon],
  ["set-profile-curation", EyeIcon],
  ["choose-curation", Squares2X2Icon],
  ["choose-source-wave", ChatBubbleOvalLeftIcon],
  ["hide-from-profile", EyeSlashIcon],
  ["delete", TrashIcon],
]);
const CONFIGURATION_TRIGGER_CLASS_NAME =
  "tw-flex tw-size-11 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-500 tw-transition-all tw-duration-300 tw-ease-out hover:tw-bg-iron-800 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 desktop-hover:hover:tw-text-iron-300 disabled:tw-cursor-not-allowed disabled:tw-opacity-40 sm:tw-size-7";
const DEFAULT_TRIGGER_CLASS_NAME =
  "tw-inline-flex tw-size-8 tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-text-iron-400 tw-transition hover:tw-bg-iron-800 hover:tw-text-iron-300 disabled:tw-cursor-not-allowed disabled:tw-opacity-40";

const getTriggerClassName = ({
  isConfiguration,
  hasTriggerLabel,
}: {
  readonly isConfiguration: boolean;
  readonly hasTriggerLabel: boolean;
}): string | undefined => {
  if (isConfiguration) {
    return CONFIGURATION_TRIGGER_CLASS_NAME;
  }

  return hasTriggerLabel ? undefined : DEFAULT_TRIGGER_CLASS_NAME;
};

const getErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error ? error.message : fallback;

const getCurationMenuItems = ({
  isProfileMenu,
  leadingItems,
  locale,
  hasProfileActions,
  canChooseAnotherCuration,
  canSetAsProfileCuration,
  isProfileActionPending,
  isSettingProfileCuration,
  onChooseAnotherCuration,
  onChooseAnotherSourceWave,
  onHideFromProfile,
  onReorderPosts,
  onEdit,
  onSetAsProfileCuration,
  onDelete,
}: {
  readonly isProfileMenu: boolean;
  readonly leadingItems: readonly CompactMenuItem[];
  readonly locale: SupportedLocale;
  readonly hasProfileActions: boolean;
  readonly canChooseAnotherCuration: boolean;
  readonly canSetAsProfileCuration: boolean;
  readonly isProfileActionPending: boolean;
  readonly isSettingProfileCuration: boolean;
  readonly onChooseAnotherCuration?: (() => void) | undefined;
  readonly onChooseAnotherSourceWave?: (() => void) | undefined;
  readonly onHideFromProfile?: (() => void) | undefined;
  readonly onReorderPosts?: (() => void) | undefined;
  readonly onEdit: () => void;
  readonly onSetAsProfileCuration: () => void;
  readonly onDelete: () => void;
}): CompactMenuItem[] => {
  const items: CompactMenuItem[] = [...leadingItems];
  const profileItems: CompactMenuItem[] = [];

  if (hasProfileActions) {
    profileItems.push({
      id: "profile-actions",
      kind: "section",
      label: t(locale, "profileCuration.manage.profileSection"),
    });

    if (canChooseAnotherCuration && onChooseAnotherCuration) {
      profileItems.push({
        id: "choose-curation",
        label: t(locale, "profileCuration.manage.chooseCuration"),
        onSelect: onChooseAnotherCuration,
        disabled: isProfileActionPending,
      });
    }

    if (onChooseAnotherSourceWave) {
      profileItems.push({
        id: "choose-source-wave",
        label: t(locale, "profileCuration.manage.chooseSourceWave"),
        onSelect: onChooseAnotherSourceWave,
        disabled: isProfileActionPending,
      });
    }

    if (onHideFromProfile) {
      profileItems.push({
        id: "hide-from-profile",
        label: t(locale, "profileCuration.manage.hideFromProfile"),
        onSelect: onHideFromProfile,
        disabled: isProfileActionPending,
      });
    }

    if (!isProfileMenu) items.push(...profileItems);
    items.push({
      id: "curation-actions",
      kind: "section",
      label: t(locale, "profileCuration.manage.curationSection"),
    });
  }

  items.push({
    id: "edit",
    label: t(locale, "profileCuration.manage.edit"),
    onSelect: onEdit,
  });

  if (onReorderPosts) {
    items.push({
      id: "reorder-posts",
      label: t(locale, "profileCuration.manage.reorderPosts"),
      onSelect: onReorderPosts,
    });
  }

  if (canSetAsProfileCuration) {
    items.push({
      id: "set-profile-curation",
      label: t(locale, "profileCuration.manage.showOnProfile"),
      onSelect: onSetAsProfileCuration,
      disabled: isSettingProfileCuration,
    });
  }

  if (isProfileMenu) items.push(...profileItems);
  items.push({
    id: "delete",
    separatorBefore: isProfileMenu,
    label: t(locale, "profileCuration.manage.delete"),
    onSelect: onDelete,
    className: "tw-text-red desktop-hover:hover:tw-text-red",
  });

  return items;
};

export default function MyStreamWaveCurationTabMenu({
  wave,
  curation,
  onDeleted,
  canSetAsProfileCuration = false,
  isSetAsProfileCurationPending = false,
  leadingItems = EMPTY_MENU_ITEMS,
  triggerAriaLabel,
  triggerVariant = "tabs",
  triggerLabel,
  permissionMode = "standard",
  mobileSheet = false,
  canChooseAnotherCuration = false,
  onChooseAnotherCuration,
  onChooseAnotherSourceWave,
  onHideFromProfile,
  onReorderPosts,
  isProfileActionPending = false,
}: MyStreamWaveCurationTabMenuProps) {
  const dialogTypography =
    permissionMode === "profile"
      ? {
          title:
            "!tw-text-lg tw-font-semibold !tw-text-iron-100 md:!tw-text-xl",
          message: "tw-text-md tw-font-normal tw-leading-6 tw-text-iron-300",
        }
      : undefined;
  const queryClient = useQueryClient();
  const { connectedProfile, requestAuth, setToast } = useAuth();
  const locale = useBrowserLocale();
  const onChain = useWaveCreationOnChain();
  const {
    updateProfileWave,
    replacementDialog,
    isPending: isProfileWavePending,
  } = useProfileWaveMutation(connectedProfile);
  const editPanel = useWaveInformationPanel(
    t(locale, "profileCuration.editor.editTitle"),
    undefined,
    "modal"
  );
  const editTriggerRef = useRef<HTMLButtonElement>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const isPhone = useMediaQuery(PHONE_WAVES_LAYOUT_QUERY);
  const isSettingProfileCuration =
    isSetAsProfileCurationPending || isProfileWavePending;

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const auth = await requestAuth();
      if (!auth.success) {
        throw new Error(
          t(locale, "profileCuration.manage.deleteAuthCancelled")
        );
      }

      await commonApiDelete({
        endpoint: `waves/${wave.id}/curations/${curation.id}`,
      });
    },
    onSuccess: async () => {
      let didProfileCleanupFail = false;
      let profileCleanupError: unknown;
      try {
        await onDeleted?.();
      } catch (error) {
        didProfileCleanupFail = true;
        profileCleanupError = error;
      }

      queryClient.setQueryData<ApiWaveCuration[]>(
        getWaveCurationsQueryKey(wave.id),
        (current) => current?.filter((item) => item.id !== curation.id)
      );
      queryClient.setQueriesData<DropCurationMembership[]>(
        { queryKey: ["drop-curations"] },
        (current) => current?.filter((item) => item.id !== curation.id)
      );
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: getWaveCurationsQueryKey(wave.id),
        }),
        queryClient.invalidateQueries({
          queryKey: ["drop-curations"],
        }),
        invalidateProfileWaveQueries(queryClient, [
          connectedProfile,
          wave.author,
        ]),
      ]);
      setIsDeleteOpen(false);

      if (didProfileCleanupFail) {
        setToast({
          type: "error",
          title: t(locale, "profileCuration.manage.profileCleanupErrorTitle"),
          description: t(
            locale,
            "profileCuration.manage.profileCleanupErrorDescription"
          ),
          details: getToastErrorDetails(
            profileCleanupError,
            getErrorMessage(
              profileCleanupError,
              t(locale, "profileCuration.toast.updateFailed")
            )
          ),
        });
        return;
      }

      setToast({
        type: "success",
        message: t(locale, "profileCuration.manage.deleteSuccess"),
      });
    },
    onError: (error) => {
      setToast({
        type: "error",
        title: t(locale, "profileCuration.manage.deleteErrorTitle"),
        description: t(locale, "profileCuration.manage.deleteErrorDescription"),
        details: getToastErrorDetails(
          error,
          getErrorMessage(
            error,
            t(locale, "profileCuration.manage.deleteErrorFallback")
          )
        ),
      });
    },
  });

  const hasProfileActions =
    onChooseAnotherCuration !== undefined ||
    onChooseAnotherSourceWave !== undefined ||
    onHideFromProfile !== undefined;
  const menuItems = getCurationMenuItems({
    isProfileMenu: permissionMode === "profile",
    leadingItems,
    locale,
    hasProfileActions,
    canChooseAnotherCuration,
    canSetAsProfileCuration:
      canSetAsProfileCuration && (!onChain || isChainId(wave.id)),
    isProfileActionPending,
    isSettingProfileCuration,
    onChooseAnotherCuration,
    onChooseAnotherSourceWave,
    onHideFromProfile,
    onReorderPosts,
    onEdit: () => editPanel.open(editTriggerRef.current),
    onSetAsProfileCuration: () => {
      void updateProfileWave(wave.id, curation.id);
    },
    onDelete: () => setIsDeleteOpen(true),
  });
  const styledMenuItems =
    permissionMode === "profile"
      ? menuItems.map((item) => ({
          ...item,
          label: (
            <span
              className={
                item.kind === "section"
                  ? "tw-text-label tw-font-medium"
                  : "tw-text-sm tw-font-medium"
              }
            >
              {item.label}
            </span>
          ),
        }))
      : menuItems;
  const shouldUseMobileBottomSheet =
    isPhone || (hasProfileActions && isMobileLayoutViewport);
  const mobileMenuItems =
    permissionMode === "profile"
      ? menuItems.map((item) => {
          if (item.kind === "section") return item;
          const Icon = PROFILE_MENU_ICONS.get(item.id);
          if (!Icon) return item;
          return {
            ...item,
            icon: <Icon aria-hidden="true" className="tw-size-5" />,
            iconClassName:
              item.id === "delete"
                ? "tw-size-5 tw-flex-none tw-text-red"
                : item.iconClassName,
          };
        })
      : styledMenuItems;
  const isMenuDisabled =
    deleteMutation.isPending ||
    isSettingProfileCuration ||
    isProfileActionPending;
  const phoneDetails =
    useContext(WaveInformationPanelContext)?.isPhone === true;
  const isConfiguration = triggerVariant === "configuration";
  const menuAriaLabel =
    (isConfiguration ? triggerAriaLabel : undefined) ??
    t(locale, "profileCuration.manage.menuAria");
  const baseTriggerClassName = getTriggerClassName({
    isConfiguration,
    hasTriggerLabel: Boolean(triggerLabel),
  });
  const triggerClassName =
    phoneDetails && isConfiguration
      ? baseTriggerClassName +
        " after:tw-absolute after:tw-inset-0 after:tw-content-['']"
      : baseTriggerClassName;
  const triggerContent = isConfiguration ? (
    <Cog6ToothIcon aria-hidden="true" className="tw-size-5" />
  ) : (
    <>
      <EllipsisVerticalIcon className="-tw-ml-1 tw-block tw-size-4 tw-flex-shrink-0" />
      {triggerLabel && <span>{triggerLabel}</span>}
    </>
  );
  let menuTrigger = triggerContent;
  if (isConfiguration) {
    menuTrigger = (
      <button type="button" ref={editTriggerRef} className={triggerClassName}>
        {triggerContent}
      </button>
    );
  } else if (triggerLabel) {
    menuTrigger = (
      <Button variant="tertiary" size="sm">
        {triggerContent}
      </Button>
    );
  }

  return (
    <>
      {shouldUseMobileBottomSheet ? (
        <CompactMenuMobileBottomSheet
          title={
            hasProfileActions
              ? (triggerLabel ?? t(locale, "profileCuration.header.manage"))
              : t(locale, "profileCuration.manage.menuAria")
          }
          titleClassName={dialogTypography?.title}
          ariaLabel={
            hasProfileActions
              ? (triggerLabel ?? t(locale, "profileCuration.header.manage"))
              : menuAriaLabel
          }
          items={mobileMenuItems}
          trigger={triggerContent}
          renderTriggerButton={({
            ariaLabel,
            ariaExpanded,
            disabled,
            onClick,
          }) => {
            if (hasProfileActions) {
              return (
                <IconButton
                  ref={editTriggerRef}
                  layout="profile-menu"
                  aria-label={ariaLabel}
                  aria-haspopup="dialog"
                  aria-expanded={ariaExpanded}
                  disabled={disabled}
                  onClick={onClick}
                >
                  <EllipsisVerticalIcon
                    aria-hidden="true"
                    className="tw-size-5"
                  />
                </IconButton>
              );
            }
            if (!triggerLabel) {
              return (
                <button
                  type="button"
                  ref={editTriggerRef}
                  className={clsx(
                    !isConfiguration && DEFAULT_TRIGGER_CLASSES,
                    triggerClassName
                  )}
                  aria-label={ariaLabel}
                  aria-haspopup="dialog"
                  aria-expanded={ariaExpanded}
                  disabled={disabled}
                  onClick={onClick}
                >
                  {triggerContent}
                </button>
              );
            }
            return (
              <Button
                ref={editTriggerRef}
                variant="tertiary"
                size="sm"
                aria-label={ariaLabel}
                aria-haspopup="dialog"
                aria-expanded={ariaExpanded}
                disabled={disabled}
                onClick={onClick}
              >
                {triggerContent}
              </Button>
            );
          }}
          disabled={isMenuDisabled}
        />
      ) : (
        <CompactMenu
          triggerClassName={triggerClassName}
          trigger={menuTrigger}
          triggerAsChild={isConfiguration || !!triggerLabel}
          aria-label={menuAriaLabel}
          items={styledMenuItems}
          menuClassName={editPanel.isInSheet ? "tw-z-[1020]" : undefined}
          itemsWrapperClassName={hasProfileActions ? "tw-pt-2" : undefined}
          menuWidthClassName={isConfiguration ? "tw-w-52" : "tw-w-64"}
          disabled={isMenuDisabled}
        />
      )}

      {editPanel.isOpen && (
        <MyStreamWaveCurationCreateDialog
          mobileSheet={mobileSheet}
          wave={wave}
          isOpen
          onClose={editPanel.close}
          panelContainer={editPanel.isInSheet ? editPanel.container : undefined}
          onSaved={() => undefined}
          curation={curation}
          permissionMode={permissionMode}
        />
      )}

      {replacementDialog && (
        <MobileWrapperConfirmationDialog {...replacementDialog} />
      )}
      <MobileWrapperConfirmationDialog
        titleClassName={dialogTypography?.title}
        messageClassName={dialogTypography?.message}
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title={t(locale, "profileCuration.manage.deleteTitle")}
        message={t(locale, "profileCuration.manage.deleteMessage", {
          curationName: curation.name,
        })}
        confirmText={t(locale, "profileCuration.manage.delete")}
        confirmVariant="destructive"
        isConfirming={deleteMutation.isPending}
      />
    </>
  );
}
