"use client";

import IconButton from "@/components/utils/button/IconButton";

import DropsListItemDeleteDropModal from "@/components/drops/view/item/options/delete/DropsListItemDeleteDropModal";
import CommonAnimationOpacity from "@/components/utils/animation/CommonAnimationOpacity";
import CommonAnimationWrapper from "@/components/utils/animation/CommonAnimationWrapper";
import CommonDropdownItemsDefaultWrapper from "@/components/utils/select/dropdown/CommonDropdownItemsDefaultWrapper";
import { useAuth } from "@/components/auth/Auth";
import { canReplyFromSession } from "@/helpers/waves/drop-reply-eligibility";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import {
  type QuickCurationAction,
  useCanShowDropCurationsAction,
} from "@/hooks/drops/useCanShowDropCurationsAction";
import { useDropCurationMembershipMutation } from "@/hooks/drops/useDropCurationMembershipMutation";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { getProfileWaveIdentity } from "@/hooks/useProfileWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import "@/i18n/namespaces/profile-curation";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import {
  EllipsisVerticalIcon,
  PlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { useRef, useState } from "react";
import DropActionTooltip from "./DropActionTooltip";
import WaveDropActionsCopyLink from "./WaveDropActionsCopyLink";
import WaveDropActionsDisqualify from "./WaveDropActionsDisqualify";
import WaveDropBookmarkAction from "./WaveDropBookmarkAction";
import WaveDropActionsCopyText from "./WaveDropActionsCopyText";
import WaveDropCurationsActionIcon from "./WaveDropCurationsActionIcon";
import WaveDropCurationsDialog from "./WaveDropCurationsDialog";
import WaveDropActionsMarkUnread from "./WaveDropActionsMarkUnread";
import WaveDropActionsOpen from "./WaveDropActionsOpen";
import WaveDropActionsOptions from "./WaveDropActionsOptions";
import WaveDropReplyCollapseAction from "./WaveDropReplyCollapseAction";
import WaveDropActionsRestoreLinkPreviews from "./WaveDropActionsRestoreLinkPreviews";
import WaveDropActionsSetPinnedDrop from "./WaveDropActionsSetPinnedDrop";
import ContentModerationDropActions from "@/components/content-moderation/ContentModerationDropActions";
import ReportDropModal from "@/components/content-moderation/ReportDropModal";
import ChainEntryDisqualifyDialog from "@/components/chain-waves/ChainEntryDisqualifyDialog";
import WaveDropDocumentationAction from "./WaveDropDocumentationAction";
import DropSignatureDialog from "./signature/DropSignatureDialog";
import DropSignatureMenuItem from "./signature/DropSignatureMenuItem";
import WaveDropShareImageAction from "./share-image/WaveDropShareImageAction";

interface WaveDropActionsMoreProps {
  readonly drop: ExtendedDrop;
  readonly onOpenChange?: (isOpen: boolean) => void;
  readonly showOnlyQuickRemove?: boolean | undefined;
  readonly standaloneQuickRemoveCuration?:
    | QuickCurationAction
    | null
    | undefined;
}

export default function WaveDropActionsMore({
  drop,
  onOpenChange,
  showOnlyQuickRemove = false,
  standaloneQuickRemoveCuration = null,
}: WaveDropActionsMoreProps) {
  const auth = useAuth();
  const { connectedProfile } = auth;
  const standaloneRemoval = canReplyFromSession(auth)
    ? standaloneQuickRemoveCuration
    : null;
  const locale = useBrowserLocale();
  const isMobileLayoutViewport = useIsMobileLayoutViewport();
  const [isOpen, setIsOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isCurationsDialogOpen, setIsCurationsDialogOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [isDisqualifyOpen, setIsDisqualifyOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { canDelete, canSetPinnedDrop } = useDropInteractionRules(drop);
  const {
    showManageCurations,
    quickAddCuration,
    quickRemoveCuration: availableQuickRemoveCuration,
  } = useCanShowDropCurationsAction({
    dropId: drop.id,
    waveId: drop.wave.id,
    profileIdentity: getProfileWaveIdentity(connectedProfile),
    isTemporaryDrop: drop.id.startsWith("temp-"),
    isWaveAdmin: drop.wave.authenticated_user_admin === true,
    enabled:
      !showOnlyQuickRemove &&
      (isOpen || isCurationsDialogOpen) &&
      Boolean(connectedProfile?.handle),
  });
  const quickRemoveCuration = showOnlyQuickRemove
    ? standaloneRemoval
    : availableQuickRemoveCuration;
  const { updateMembershipAsync } = useDropCurationMembershipMutation({
    dropId: drop.id,
    waveId: drop.wave.id,
  });

  const handleOpenChange = (newIsOpen: boolean) => {
    setIsOpen(newIsOpen);
    onOpenChange?.(newIsOpen);
  };

  const closeDropdown = () => {
    handleOpenChange(false);
    buttonRef.current?.focus({ preventScroll: true });
  };

  const handleDeleteClick = () => {
    handleOpenChange(false);
    setIsDeleteModalOpen(true);
  };

  const handleQuickAdd = async () => {
    if (!quickAddCuration) {
      return;
    }

    closeDropdown();
    try {
      await updateMembershipAsync(quickAddCuration.id, "add", {
        successMessage: t(locale, "profileCuration.membership.addedTo", {
          curationName: quickAddCuration.name,
        }),
      });
    } catch {
      // The mutation owns the user-facing error toast.
    }
  };

  const handleQuickRemove = async () => {
    if (!quickRemoveCuration) {
      return;
    }

    closeDropdown();
    try {
      await updateMembershipAsync(quickRemoveCuration.id, "remove", {
        successMessage: t(locale, "profileCuration.membership.removedFrom", {
          curationName: quickRemoveCuration.name,
        }),
      });
    } catch {
      // The mutation owns the user-facing error toast.
    }
  };

  if (
    showOnlyQuickRemove &&
    (!quickRemoveCuration || drop.id.startsWith("temp-"))
  ) {
    return null;
  }

  return (
    <>
      <DropActionTooltip
        content={<span className="tw-text-xs">{t(locale, "common.more")}</span>}
        disabled={isOpen}
      >
        <IconButton
          type="button"
          size={32}
          variant="ghost"
          shape="circle"
          ref={buttonRef}
          data-curation-card-actions
          onClick={(event) => {
            event.stopPropagation();
            handleOpenChange(!isOpen);
          }}
          aria-label={t(locale, "common.moreActions")}
          aria-haspopup="true"
          aria-expanded={isOpen}
        >
          <EllipsisVerticalIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-transition tw-duration-300 tw-ease-out" />
        </IconButton>
      </DropActionTooltip>
      <CommonDropdownItemsDefaultWrapper
        isOpen={isOpen}
        setOpen={handleOpenChange}
        buttonRef={buttonRef}
        scrollCue={
          !showOnlyQuickRemove && !isMobileLayoutViewport
            ? {
                downLabel: t(locale, "waves.drop.actions.scrollForMore"),
                upLabel: t(locale, "waves.drop.actions.scrollUp"),
              }
            : undefined
        }
      >
        <li className="tw-list-none">
          <div className="tw-flex tw-flex-col tw-gap-y-1 tw-py-1">
            {!showOnlyQuickRemove && (
              <>
                <WaveDropActionsMarkUnread
                  drop={drop}
                  isDropdownItem={true}
                  onMarkUnread={closeDropdown}
                />
                <WaveDropActionsCopyLink
                  drop={drop}
                  isDropdownItem={true}
                  onCopy={closeDropdown}
                />
                <WaveDropActionsCopyText drop={drop} onCopy={closeDropdown} />
                <WaveDropShareImageAction
                  drop={drop}
                  onSelected={closeDropdown}
                />
                <WaveDropBookmarkAction
                  dropId={drop.id}
                  onSelected={closeDropdown}
                />
                {quickAddCuration && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      void handleQuickAdd();
                    }}
                    className="tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-iron-300 tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-iron-800"
                  >
                    <PlusIcon className="tw-size-4 tw-flex-shrink-0" />
                    <span className="tw-min-w-0 tw-truncate tw-text-sm tw-font-medium">
                      {t(locale, "profileCuration.actions.quickAdd", {
                        curationName: quickAddCuration.name,
                      })}
                    </span>
                  </button>
                )}
                {showManageCurations && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      closeDropdown();
                      setIsCurationsDialogOpen(true);
                    }}
                    className="tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-gap-x-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-3 tw-py-2 tw-text-iron-300 tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-iron-800"
                  >
                    <WaveDropCurationsActionIcon className="tw-size-4 tw-flex-shrink-0" />
                    <span className="tw-text-sm tw-font-medium">
                      {t(locale, "profileCuration.actions.manage")}
                    </span>
                  </button>
                )}
              </>
            )}
            {quickRemoveCuration && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void handleQuickRemove();
                }}
                className={`tw-flex tw-w-full tw-cursor-pointer tw-items-center tw-rounded-lg tw-border-0 tw-bg-transparent tw-py-2 tw-text-rose-400 tw-transition-colors tw-duration-200 desktop-hover:hover:tw-bg-rose-500/10 ${
                  showOnlyQuickRemove
                    ? "tw-gap-x-2 tw-px-2"
                    : "tw-gap-x-3 tw-px-3"
                }`}
              >
                <XMarkIcon className="tw-size-4 tw-flex-shrink-0" />
                <span className="tw-min-w-0 tw-truncate tw-text-sm tw-font-medium">
                  {showOnlyQuickRemove
                    ? t(locale, "profileCuration.actions.removeConfirm")
                    : t(locale, "profileCuration.actions.quickRemove", {
                        curationName: quickRemoveCuration.name,
                      })}
                </span>
              </button>
            )}
            {!showOnlyQuickRemove && (
              <>
                <WaveDropReplyCollapseAction
                  drop={drop}
                  onSelected={closeDropdown}
                />
                <WaveDropActionsRestoreLinkPreviews
                  drop={drop}
                  onRestored={closeDropdown}
                />
                <WaveDropActionsOpen
                  drop={drop}
                  isDropdownItem={true}
                  onOpen={closeDropdown}
                />
                <DropSignatureMenuItem
                  dropId={drop.id}
                  onSelect={() => {
                    closeDropdown();
                    setIsSignatureOpen(true);
                  }}
                />
                {isOpen && (
                  <WaveDropDocumentationAction
                    drop={drop}
                    onSelected={closeDropdown}
                  />
                )}
                {canSetPinnedDrop && (
                  <WaveDropActionsSetPinnedDrop
                    drop={drop}
                    onPinnedDropSet={closeDropdown}
                  />
                )}
                {canDelete && (
                  <WaveDropActionsOptions
                    drop={drop}
                    isDropdownItem={true}
                    onDelete={handleDeleteClick}
                  />
                )}
                {isOpen && (
                  <WaveDropActionsDisqualify
                    drop={drop}
                    onSelect={() => {
                      handleOpenChange(false);
                      setIsDisqualifyOpen(true);
                    }}
                  />
                )}
              </>
            )}
            {!showOnlyQuickRemove && (
              <ContentModerationDropActions
                drop={drop}
                onReport={() => {
                  closeDropdown();
                  setIsReportOpen(true);
                }}
              />
            )}
          </div>
        </li>
      </CommonDropdownItemsDefaultWrapper>
      <CommonAnimationWrapper mode="sync" initial={true}>
        {isDeleteModalOpen && (
          <CommonAnimationOpacity
            key="modal"
            elementClasses="tw-absolute tw-z-50"
            elementRole="dialog"
            onClicked={(e) => e.stopPropagation()}
          >
            <DropsListItemDeleteDropModal
              drop={drop}
              closeModal={() => setIsDeleteModalOpen(false)}
            />
          </CommonAnimationOpacity>
        )}
      </CommonAnimationWrapper>
      {showManageCurations && (
        <WaveDropCurationsDialog
          dropId={drop.id}
          wave={drop.wave}
          isOpen={isCurationsDialogOpen}
          onClose={() => setIsCurationsDialogOpen(false)}
        />
      )}
      <ReportDropModal
        drop={drop}
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
      />
      {isDisqualifyOpen && (
        <ChainEntryDisqualifyDialog
          drop={drop}
          onClose={() => setIsDisqualifyOpen(false)}
        />
      )}
      <DropSignatureDialog
        dropId={drop.id}
        drop={drop}
        isOpen={isSignatureOpen}
        onClose={() => setIsSignatureOpen(false)}
      />
    </>
  );
}
