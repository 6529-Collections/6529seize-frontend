"use client";

import { AuthContext } from "@/components/auth/Auth";
import {
  canReplyFromSession,
  isDropReplyEligible,
} from "@/helpers/waves/drop-reply-eligibility";
import { useWaveEligibility } from "@/contexts/wave/WaveEligibilityContext";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import {
  type QuickCurationAction,
  useCanShowDropCurationsAction,
} from "@/hooks/drops/useCanShowDropCurationsAction";
import { useDropCurationMembershipMutation } from "@/hooks/drops/useDropCurationMembershipMutation";
import { useDropInteractionRules } from "@/hooks/drops/useDropInteractionRules";
import { getProfileWaveIdentity } from "@/hooks/useProfileWave";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/profile-curation";
import "@/i18n/namespaces/wave-thread";
import { t } from "@/i18n/messages";
import useCapacitor from "@/hooks/useCapacitor";
import { PlusIcon, XMarkIcon } from "@heroicons/react/24/outline";
import type { FC, Ref } from "react";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import WaveDropActionsAddReaction from "./WaveDropActionsAddReaction";
import WaveDropCurationsActionIcon from "./WaveDropCurationsActionIcon";
import WaveDropCurationsDialog from "./WaveDropCurationsDialog";
import WaveDropActionsMarkUnread from "./WaveDropActionsMarkUnread";
import WaveDropActionsRate from "./WaveDropActionsRate";
import WaveDropMobileMenuBoost from "./WaveDropMobileMenuBoost";
import WaveDropMobileMenuDelete from "./WaveDropMobileMenuDelete";
import WaveDropReplyCollapseAction from "./WaveDropReplyCollapseAction";
import WaveDropMobileMenuEdit from "./WaveDropMobileMenuEdit";
import WaveDropMobileMenuSetPinnedDrop from "./WaveDropMobileMenuSetPinnedDrop";
import WaveDropMobileMenuOpen from "./WaveDropMobileMenuOpen";
import WaveDropActionsQuickReact from "./WaveDropActionsQuickReact";
import { useWaveDropLayers } from "./WaveDropLayerContext";
import WaveDropMobileMenuCopyLink from "./WaveDropMobileMenuCopyLink";
import WaveDropBookmarkAction from "./WaveDropBookmarkAction";
import WaveDropMobileMenuCopyText from "./WaveDropMobileMenuCopyText";
import ContentModerationDropActions from "@/components/content-moderation/ContentModerationDropActions";
import ReportDropModal from "@/components/content-moderation/ReportDropModal";
import ChainEntryDisqualifyDialog from "@/components/chain-waves/ChainEntryDisqualifyDialog";
import WaveDropActionsDisqualify from "./WaveDropActionsDisqualify";
import WaveDropMobileMenuReactionPicker from "./WaveDropMobileMenuReactionPicker";
import WaveDropDocumentationAction from "./WaveDropDocumentationAction";
import DropSignatureDialog from "./signature/DropSignatureDialog";
import DropSignatureMenuItem from "./signature/DropSignatureMenuItem";
import DisplayTimeZoneMobileMenuItem from "@/components/display-time-zone/DisplayTimeZoneMobileMenuItem";
import WaveDropTime from "./time/WaveDropTime";
import WaveDropShareImageAction from "./share-image/WaveDropShareImageAction";

export interface WaveDropMobileMenuProps {
  readonly drop: ApiDrop;
  readonly isOpen: boolean;
  readonly showReplyAndQuote: boolean;
  readonly longPressTriggered: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly onReply: () => void;
  readonly onAddReaction: () => void;
  readonly onEdit?: (() => void) | undefined;
  readonly onBoostAnimation?: (() => void) | undefined;
  readonly showOpenOption?: boolean | undefined;
  readonly showCopyOption?: boolean | undefined;
  readonly showVoting?: boolean | undefined;
  readonly showOnlyQuickRemove?: boolean | undefined;
  readonly standaloneQuickRemoveCuration?:
    | QuickCurationAction
    | null
    | undefined;
}

type TimeoutRef = {
  current: ReturnType<typeof setTimeout> | null;
};

type WaveDropMobileMenuView = "actions" | "reactions";

const clearCurationsDialogTimeout = (timeoutRef: TimeoutRef) => {
  if (timeoutRef.current !== null) {
    globalThis.clearTimeout(timeoutRef.current);
    timeoutRef.current = null;
  }
};

const openCurationsDialogAfterMenuClose = ({
  timeoutRef,
  closeMenu,
  setIsCurationsDialogOpen,
}: {
  readonly timeoutRef: TimeoutRef;
  readonly closeMenu: () => void;
  readonly setIsCurationsDialogOpen: (open: boolean) => void;
}) => {
  closeMenu();
  clearCurationsDialogTimeout(timeoutRef);
  timeoutRef.current = globalThis.setTimeout(() => {
    setIsCurationsDialogOpen(true);
    timeoutRef.current = null;
  }, 250);
};

function WaveDropMobileMenuAuthenticatedActions({
  extendedDrop,
  drop,
  showReplyAndQuote,
  isTemporaryDrop,
  onReply,
  onOpenReactionPicker,
  reactionButtonRef,
  onBoostAnimation,
  showOpenOption,
  showCopyOption,
  showManageCurations,
  quickAddCuration,
  quickRemoveCuration,
  onQuickAdd,
  onQuickRemove,
  onCurationsClick,
  isAuthor,
  showOptions,
  onEdit,
  canSetPinnedDrop,
  canDelete,
  closeMenu,
  showVoting,
  onReport,
  onDisqualify,
  onShowSignature,
  showOnlyQuickRemove,
}: {
  readonly extendedDrop: ExtendedDrop;
  readonly drop: ApiDrop;
  readonly showReplyAndQuote: boolean;
  readonly isTemporaryDrop: boolean;
  readonly onReply: () => void;
  readonly onOpenReactionPicker: () => void;
  readonly reactionButtonRef: Ref<HTMLButtonElement>;
  readonly onBoostAnimation?: (() => void) | undefined;
  readonly showOpenOption: boolean;
  readonly showCopyOption: boolean;
  readonly showManageCurations: boolean;
  readonly quickAddCuration: QuickCurationAction | null;
  readonly quickRemoveCuration: QuickCurationAction | null;
  readonly onQuickAdd: () => void;
  readonly onQuickRemove: () => void;
  readonly onCurationsClick: () => void;
  readonly isAuthor: boolean;
  readonly showOptions: boolean;
  readonly onEdit?: (() => void) | undefined;
  readonly canSetPinnedDrop: boolean;
  readonly canDelete: boolean;
  readonly closeMenu: () => void;
  readonly showVoting: boolean;
  readonly onReport: () => void;
  readonly onDisqualify: () => void;
  readonly onShowSignature: () => void;
  readonly showOnlyQuickRemove: boolean;
}) {
  const locale = useBrowserLocale();
  const auth = useContext(AuthContext);
  const { setToast } = auth;
  const { getEligibility } = useWaveEligibility();
  const hasReplySession = canReplyFromSession(auth);
  const handleReplyClick = () => {
    if (!showReplyAndQuote || !hasReplySession || isTemporaryDrop) return;
    if (!isDropReplyEligible(drop, getEligibility(drop.wave.id))) {
      setToast({
        message: t(locale, "waves.drop.actions.replyUnavailable"),
        type: "error",
      });
      return;
    }
    closeMenu();
    onReply();
  };

  if (showOnlyQuickRemove) {
    return quickRemoveCuration ? (
      <button
        type="button"
        onClick={onQuickRemove}
        className="tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-left tw-transition-colors tw-duration-200 active:tw-bg-rose-500/10"
      >
        <XMarkIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-rose-400" />
        <span className="tw-min-w-0 tw-break-words tw-text-base tw-font-semibold tw-text-rose-400">
          {t(locale, "profileCuration.actions.removeConfirm")}
        </span>
      </button>
    ) : null;
  }

  return (
    <>
      <WaveDropActionsAddReaction
        drop={extendedDrop}
        isMobile={true}
        onMobilePickerOpen={onOpenReactionPicker}
        mobileButtonRef={reactionButtonRef}
      />
      {showReplyAndQuote && hasReplySession && (
        <button
          className={`tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 ${
            isTemporaryDrop
              ? "tw-cursor-default tw-opacity-50"
              : "active:tw-bg-iron-800"
          } tw-transition-colors tw-duration-200`}
          onClick={handleReplyClick}
          disabled={isTemporaryDrop}
        >
          <svg
            className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-300"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="1.5"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7.49 12L3.74 8.248m0 0l3.75-3.75m-3.75 3.75h16.5V19.5"
            />
          </svg>
          <span className="tw-text-base tw-font-semibold tw-text-iron-300">
            {t(locale, "waves.drop.actions.reply")}
          </span>
        </button>
      )}

      <WaveDropMobileMenuBoost
        drop={extendedDrop}
        onBoostChange={closeMenu}
        onBoostAnimation={onBoostAnimation}
      />

      {showOpenOption && (
        <WaveDropMobileMenuOpen
          drop={{
            type: DropSize.FULL,
            ...drop,
            stableHash: drop.id,
            stableKey: drop.id,
          }}
          onOpenChange={closeMenu}
        />
      )}

      {showCopyOption && (
        <>
          <WaveDropMobileMenuCopyText drop={drop} onCopy={closeMenu} />
          <WaveDropMobileMenuCopyLink drop={drop} onCopy={closeMenu} />
          <WaveDropShareImageAction drop={drop} onSelected={closeMenu} mobile />
        </>
      )}

      <WaveDropReplyCollapseAction drop={drop} onSelected={closeMenu} mobile />
      <DisplayTimeZoneMobileMenuItem onSelected={closeMenu} />

      <WaveDropBookmarkAction dropId={drop.id} onSelected={closeMenu} mobile />
      <WaveDropDocumentationAction drop={drop} onSelected={closeMenu} mobile />

      <DropSignatureMenuItem
        dropId={drop.id}
        onSelect={onShowSignature}
        mobile
      />

      {quickAddCuration && (
        <button
          type="button"
          onClick={onQuickAdd}
          className="tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-left tw-transition-colors tw-duration-200 active:tw-bg-iron-800"
        >
          <PlusIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-300" />
          <span className="tw-min-w-0 tw-break-words tw-text-base tw-font-semibold tw-text-iron-300">
            {t(locale, "profileCuration.actions.quickAdd", {
              curationName: quickAddCuration.name,
            })}
          </span>
        </button>
      )}

      {showManageCurations && (
        <button
          type="button"
          onClick={onCurationsClick}
          className="tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-left tw-transition-colors tw-duration-200 active:tw-bg-iron-800"
        >
          <WaveDropCurationsActionIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-iron-300" />
          <span className="tw-text-base tw-font-semibold tw-text-iron-300">
            {t(locale, "profileCuration.actions.manage")}
          </span>
        </button>
      )}

      {quickRemoveCuration && (
        <button
          type="button"
          onClick={onQuickRemove}
          className="tw-flex tw-items-center tw-gap-x-4 tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-4 tw-text-left tw-transition-colors tw-duration-200 active:tw-bg-rose-500/10"
        >
          <XMarkIcon className="tw-h-5 tw-w-5 tw-flex-shrink-0 tw-text-rose-400" />
          <span className="tw-min-w-0 tw-break-words tw-text-base tw-font-semibold tw-text-rose-400">
            {t(locale, "profileCuration.actions.quickRemove", {
              curationName: quickRemoveCuration.name,
            })}
          </span>
        </button>
      )}

      <WaveDropActionsMarkUnread
        drop={drop}
        isMobile={true}
        onMarkUnread={closeMenu}
      />
      {showVoting && !isAuthor && (
        <WaveDropActionsRate drop={drop} isMobile={true} onRated={closeMenu} />
      )}
      {showOptions &&
        onEdit &&
        drop.drop_type !== ApiDropType.Participatory && (
          <WaveDropMobileMenuEdit
            drop={drop}
            onEdit={onEdit}
            onEditTriggered={closeMenu}
          />
        )}
      {canSetPinnedDrop && (
        <WaveDropMobileMenuSetPinnedDrop
          drop={drop}
          onPinnedDropSet={closeMenu}
        />
      )}
      {canDelete && (
        <WaveDropMobileMenuDelete drop={drop} onDropDeleted={closeMenu} />
      )}
      <WaveDropActionsDisqualify drop={drop} mobile onSelect={onDisqualify} />
      <ContentModerationDropActions drop={drop} mobile onReport={onReport} />
    </>
  );
}

const WaveDropMobileMenuContent: FC<WaveDropMobileMenuProps> = ({
  drop,
  isOpen,
  showReplyAndQuote,
  longPressTriggered,
  setOpen,
  onReply,
  onAddReaction,
  onEdit,
  onBoostAnimation,
  showOpenOption = true,
  showCopyOption = true,
  showVoting = true,
  showOnlyQuickRemove = false,
  standaloneQuickRemoveCuration = null,
}) => {
  const auth = useContext(AuthContext);
  const { connectedProfile, activeProfileProxy } = auth;
  const hasProfileSession = canReplyFromSession(auth);
  const standaloneRemoval = hasProfileSession
    ? standaloneQuickRemoveCuration
    : null;
  const locale = useBrowserLocale();
  const { isCapacitor } = useCapacitor();
  const isTemporaryDrop = drop.id.startsWith("temp-");
  const { canDelete, canSetPinnedDrop } = useDropInteractionRules(drop);
  const { mobileMenuZIndexClassName } = useWaveDropLayers();

  const extendedDrop = useMemo<ExtendedDrop>(
    () => ({
      ...drop,
      type: DropSize.FULL,
      stableKey: drop.id,
      stableHash: drop.id,
    }),
    [drop]
  );
  const [isCurationsDialogOpen, setIsCurationsDialogOpen] = useState(false);
  const [activeView, setActiveView] =
    useState<WaveDropMobileMenuView>("actions");
  if (activeView === "reactions" && !hasProfileSession) {
    setActiveView("actions");
  }
  const reactionButtonRef = useRef<HTMLButtonElement>(null);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isSignatureOpen, setIsSignatureOpen] = useState(false);
  const [isDisqualifyOpen, setIsDisqualifyOpen] = useState(false);
  const [replyHandoff, setReplyHandoff] = useState(false);
  const curationsDialogTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  useEffect(() => {
    return () => {
      clearCurationsDialogTimeout(curationsDialogTimeoutRef);
    };
  }, []);

  // A new opening ends the previous reply handoff before committing its UI.
  if (isOpen && replyHandoff) setReplyHandoff(false);

  const isAuthor = useMemo(
    () =>
      !drop.author.is_anonymous &&
      connectedProfile?.handle === drop.author.handle &&
      !activeProfileProxy,
    [
      connectedProfile,
      activeProfileProxy,
      drop.author.handle,
      drop.author.is_anonymous,
    ]
  );
  const connectedProfileHandle = connectedProfile?.handle ?? null;

  const showOptions = useMemo(
    () =>
      connectedProfileHandle !== null &&
      !drop.author.is_anonymous &&
      !activeProfileProxy &&
      !drop.id.startsWith("temp-") &&
      connectedProfileHandle === drop.author.handle,
    [
      connectedProfileHandle,
      activeProfileProxy,
      drop.id,
      drop.author.handle,
      drop.author.is_anonymous,
    ]
  );

  const closeMenu = () => setOpen(false);
  const handleReply = () => {
    if (isCapacitor) {
      // A leaving modal keeps the chat inert during its exit animation. Remove
      // that boundary before transferring the completed tap to the editor.
      flushSync(() => {
        setReplyHandoff(true);
        closeMenu();
      });
    }
    onReply();
  };
  const resetMenuView = () => setActiveView("actions");
  const backToActions = () => {
    setActiveView("actions");
    globalThis.requestAnimationFrame(() => reactionButtonRef.current?.focus());
  };
  const showGuestCopyOnly = connectedProfileHandle === null;
  const {
    showManageCurations,
    quickAddCuration,
    quickRemoveCuration: availableQuickRemoveCuration,
  } = useCanShowDropCurationsAction({
    dropId: drop.id,
    waveId: drop.wave.id,
    profileIdentity: getProfileWaveIdentity(connectedProfile),
    isTemporaryDrop,
    isWaveAdmin: drop.wave.authenticated_user_admin === true,
    enabled:
      !showOnlyQuickRemove &&
      (isOpen || isCurationsDialogOpen) &&
      connectedProfileHandle !== null,
  });
  const quickRemoveCuration = showOnlyQuickRemove
    ? standaloneRemoval
    : availableQuickRemoveCuration;
  const { updateMembershipAsync } = useDropCurationMembershipMutation({
    dropId: drop.id,
    waveId: drop.wave.id,
  });

  const handleQuickAdd = async () => {
    if (!quickAddCuration) {
      return;
    }

    closeMenu();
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

    closeMenu();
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

  const handleCurationsClick = () =>
    openCurationsDialogAfterMenuClose({
      timeoutRef: curationsDialogTimeoutRef,
      closeMenu,
      setIsCurationsDialogOpen,
    });
  const dialogLabel = t(
    locale,
    activeView === "reactions"
      ? "waves.drop.actions.reactionPickerLabel"
      : "waves.drop.actions.menuLabel"
  );

  if (showOnlyQuickRemove && (!quickRemoveCuration || isTemporaryDrop)) {
    return null;
  }

  return (
    <>
      {!replyHandoff && (
        <MobileWrapperDialog
          ariaLabel={dialogLabel}
          // The fixed overlay and sheet cannot size their absolute dialog root.
          className={
            activeView === "reactions"
              ? "tw-inset-0 [--mobile-wrapper-dialog-viewport-reserve:max(4rem,env(safe-area-inset-top,0px))]"
              : "tw-inset-0"
          }
          avoidKeyboard={activeView === "reactions"}
          scrollableContent={activeView === "actions"}
          isOpen={isOpen}
          onClose={closeMenu}
          onBack={activeView === "reactions" ? backToActions : undefined}
          onAfterLeave={resetMenuView}
          zIndexClassName={mobileMenuZIndexClassName}
          showHeaderDivider={activeView === "reactions"}
          showScrollbar={activeView === "actions"}
          titleActions={
            activeView === "actions" &&
            !showGuestCopyOnly &&
            !showOnlyQuickRemove ? (
              <WaveDropActionsQuickReact
                drop={extendedDrop}
                isMobile
                onReactionStarted={closeMenu}
              />
            ) : undefined
          }
          enableDragToClose
          hideOnDesktopHover={!isCapacitor}
        >
          {activeView === "actions" ? (
            <div className="tw-px-4 sm:tw-px-6">
              {drop.drop_type === ApiDropType.Chat && !showOnlyQuickRemove && (
                <div className="tw-px-3.5 tw-py-2">
                  <WaveDropTime
                    timestamp={drop.created_at}
                    variant="compactReveal"
                    color="iron-400"
                  />
                </div>
              )}
              <div
                className={`tw-grid tw-grid-cols-1 tw-gap-y-1 [&>button>span]:tw-text-base [&>button>span]:tw-font-medium [&>button]:tw-min-h-12 [&>button]:tw-gap-x-3 [&>button]:tw-rounded-lg [&>button]:tw-px-3.5 [&>button]:tw-py-2.5 ${
                  longPressTriggered && "tw-select-none"
                }`}
              >
                {showGuestCopyOnly ? (
                  <>
                    {showCopyOption && (
                      <>
                        <WaveDropMobileMenuCopyText
                          drop={drop}
                          onCopy={closeMenu}
                        />
                        <WaveDropMobileMenuCopyLink
                          drop={drop}
                          onCopy={closeMenu}
                        />
                        <WaveDropShareImageAction
                          drop={drop}
                          onSelected={closeMenu}
                          mobile
                        />
                      </>
                    )}
                    {/* The time setting is on the device; no sign-in needed. */}
                    <DisplayTimeZoneMobileMenuItem onSelected={closeMenu} />
                    {/* Anyone can check a signature; reading needs no sign-in. */}
                    <DropSignatureMenuItem
                      dropId={drop.id}
                      onSelect={() => {
                        closeMenu();
                        setIsSignatureOpen(true);
                      }}
                      mobile
                    />
                  </>
                ) : (
                  <WaveDropMobileMenuAuthenticatedActions
                    extendedDrop={extendedDrop}
                    drop={drop}
                    showReplyAndQuote={showReplyAndQuote}
                    isTemporaryDrop={isTemporaryDrop}
                    onReply={handleReply}
                    onOpenReactionPicker={() => setActiveView("reactions")}
                    reactionButtonRef={reactionButtonRef}
                    onBoostAnimation={onBoostAnimation}
                    showOpenOption={showOpenOption}
                    showCopyOption={showCopyOption}
                    showManageCurations={showManageCurations}
                    quickAddCuration={quickAddCuration}
                    quickRemoveCuration={quickRemoveCuration}
                    onQuickAdd={() => void handleQuickAdd()}
                    onQuickRemove={() => void handleQuickRemove()}
                    onCurationsClick={handleCurationsClick}
                    isAuthor={isAuthor}
                    showOptions={showOptions}
                    onEdit={onEdit}
                    canSetPinnedDrop={canSetPinnedDrop}
                    canDelete={canDelete}
                    closeMenu={closeMenu}
                    showVoting={showVoting}
                    onReport={() => {
                      closeMenu();
                      setIsReportOpen(true);
                    }}
                    onDisqualify={() => {
                      closeMenu();
                      setIsDisqualifyOpen(true);
                    }}
                    onShowSignature={() => {
                      closeMenu();
                      setIsSignatureOpen(true);
                    }}
                    showOnlyQuickRemove={showOnlyQuickRemove}
                  />
                )}
              </div>
            </div>
          ) : (
            <WaveDropMobileMenuReactionPicker
              drop={extendedDrop}
              onDismiss={closeMenu}
              onReactionSuccess={onAddReaction}
            />
          )}
        </MobileWrapperDialog>
      )}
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
      <DropSignatureDialog
        dropId={drop.id}
        drop={drop}
        isOpen={isSignatureOpen}
        onClose={() => setIsSignatureOpen(false)}
      />
      {isDisqualifyOpen && (
        <ChainEntryDisqualifyDialog
          drop={drop}
          onClose={() => setIsDisqualifyOpen(false)}
        />
      )}
    </>
  );
};

const WaveDropMobileMenu: FC<WaveDropMobileMenuProps> = (props) => (
  <WaveDropMobileMenuContent key={props.drop.id} {...props} />
);

export default WaveDropMobileMenu;
