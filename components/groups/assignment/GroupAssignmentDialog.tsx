"use client";
import "@/i18n/namespaces/group-criteria";
import useDialogKeyboard, {
  DIALOG_KEYBOARD_VIEWPORT_STYLE,
} from "@/hooks/useDialogKeyboard";

import { MobilePageContext } from "@/components/mobile-navigation/MobilePageContext";
import IconButton from "@/components/utils/button/IconButton";

import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  Dialog,
  Description,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { useContext, useId, useRef, useState, type ReactNode } from "react";
import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import Button from "@/components/utils/button/Button";
import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import GroupMembersPreviewDialog from "@/components/groups/members/GroupMembersPreviewDialog";
import type { GroupMembersPreviewTarget } from "@/services/api/group-members-api";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import "@/i18n/namespaces/wave-create";
import { t } from "@/i18n/messages";
import GroupAssignmentPanel, {
  WAVE_ACCESS_PHONE_FOOTER_CLASS_NAME,
  type GroupAssignmentDraftOptions,
} from "./GroupAssignmentPanel";

export default function GroupAssignmentDialog({
  title,
  description,
  suggestedName,
  defaultLabel,
  selectedGroup,
  membersRoleLabel,
  selectedGroupCriteriaStatus,
  selectedGroupIncludedWallets,
  selectedGroupExcludedWallets,
  defaultIncludedIdentity,
  startMode = "existing",
  beforePanel,
  isContentLoading = false,
  contentError = false,
  paused = false,
  disabled = false,
  allowGroupClear = true,
  showChooseGroup = true,
  criteriaDraft,
  isWaveAccessEditor = false,
  embedded = false,
  onRetry,
  onClose,
  onChange,
  onCreateGroup,
  onReplaceGroup,
}: {
  readonly title: string;
  readonly description: string;
  readonly suggestedName: string;
  readonly defaultLabel: string;
  readonly selectedGroup: ApiGroupDetails | null;
  readonly membersRoleLabel?: string | undefined;
  readonly selectedGroupCriteriaStatus?: "loading" | "unavailable" | undefined;
  readonly selectedGroupIncludedWallets?: readonly string[] | undefined;
  readonly selectedGroupExcludedWallets?: readonly string[] | undefined;
  readonly defaultIncludedIdentity?: CommunityMemberMinimal | null | undefined;
  readonly startMode?: "actions" | "existing" | "criteria" | undefined;
  readonly beforePanel?: ReactNode | undefined;
  readonly isContentLoading?: boolean | undefined;
  readonly contentError?: boolean | undefined;
  readonly paused?: boolean | undefined;
  readonly disabled?: boolean;
  readonly allowGroupClear?: boolean;
  readonly showChooseGroup?: boolean;
  readonly criteriaDraft?: GroupAssignmentDraftOptions | undefined;
  readonly isWaveAccessEditor?: boolean;
  /** The containing sheet supplies the title, scrolling and focus boundary. */
  readonly embedded?: boolean;
  readonly onRetry?: (() => void) | undefined;
  readonly onClose: () => void;
  readonly onChange?:
    | ((
        group: ApiGroupDetails | null
      ) => void | boolean | Promise<void | boolean>)
    | undefined;
  readonly onCreateGroup?:
    | ((payload: ApiCreateGroup) => Promise<ApiGroupDetails | null>)
    | undefined;
  /** Changes the selected group itself; see the panel's option. */
  readonly onReplaceGroup?:
    | ((payload: ApiCreateGroup) => Promise<boolean>)
    | undefined;
}) {
  const mobilePage = useContext(MobilePageContext);
  const phoneNavigation = mobilePage !== null;
  const locale = useBrowserLocale();
  const keyboardViewportRef = useDialogKeyboard(!embedded);
  const modalRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [actionsContainer, setActionsContainer] =
    useState<HTMLDivElement | null>(null);
  const [membersPreviewTarget, setMembersPreviewTarget] =
    useState<GroupMembersPreviewTarget | null>(null);
  const membersDialog =
    membersRoleLabel && membersPreviewTarget ? (
      <GroupMembersPreviewDialog
        key={membersPreviewTarget.kind}
        target={membersPreviewTarget}
        roleLabel={membersRoleLabel}
        onClose={() => setMembersPreviewTarget(null)}
      />
    ) : null;
  const dialogPaused = paused || membersDialog !== null;
  const pinnedFooter = isWaveAccessEditor && !criteriaDraft;
  const accessIntro = (
    <>
      <p className="tw-mb-0 tw-text-sm tw-leading-5 tw-text-iron-400">
        {description}
      </p>
      {beforePanel}
    </>
  );
  const desktopFooterClassName = `tw-flex tw-shrink-0 tw-items-center tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-6 tw-py-4 empty:tw-hidden ${embedded ? "tw-flex-wrap" : ""}`;
  const footer = pinnedFooter ? (
    <div
      ref={setActionsContainer}
      data-wave-access-footer
      className={
        embedded && phoneNavigation
          ? WAVE_ACCESS_PHONE_FOOTER_CLASS_NAME
          : desktopFooterClassName
      }
    />
  ) : null;
  useAndroidBackLayer(!embedded, modalRef, () => {
    if (!dialogPaused) onClose();
  });

  const closeOnEscape = () => {
    if (dialogPaused) return;
    const activeElement = document.activeElement as HTMLElement | null;
    if (
      activeElement &&
      modalRef.current?.contains(activeElement) &&
      (activeElement.tagName === "INPUT" ||
        activeElement.tagName === "TEXTAREA" ||
        activeElement.tagName === "SELECT" ||
        activeElement.isContentEditable ||
        activeElement.getAttribute("role") === "combobox")
    ) {
      return;
    }

    onClose();
  };

  let panelContent: ReactNode = (
    <GroupAssignmentPanel
      onMembersPreview={setMembersPreviewTarget}
      variant={pinnedFooter ? "wave-access" : "default"}
      actionsContainer={pinnedFooter ? actionsContainer : undefined}
      suggestedName={suggestedName}
      defaultLabel={defaultLabel}
      disabled={disabled}
      selectedGroup={selectedGroup}
      selectedGroupIncludedWallets={selectedGroupIncludedWallets}
      selectedGroupExcludedWallets={selectedGroupExcludedWallets}
      defaultIncludedIdentity={defaultIncludedIdentity}
      membersRoleLabel={membersRoleLabel}
      selectedGroupCriteriaStatus={selectedGroupCriteriaStatus}
      allowGroupClear={allowGroupClear}
      showChooseGroup={showChooseGroup}
      criteriaDraft={criteriaDraft}
      isWaveAccessEditor={isWaveAccessEditor}
      mobileCriteriaNavigation={embedded && phoneNavigation}
      layeredAccessIntro={
        embedded && pinnedFooter && mobilePage?.springMotion
          ? accessIntro
          : undefined
      }
      collapseOnClickAway={false}
      startMode={startMode}
      onChange={onChange}
      onCreateGroup={onCreateGroup}
      onReplaceGroup={onReplaceGroup}
    />
  );
  if (contentError) {
    panelContent = (
      <div
        role="alert"
        className="tw-flex tw-min-h-52 tw-flex-col tw-items-center tw-justify-center tw-gap-4 tw-text-center"
      >
        <div>
          <p className="tw-mb-1 tw-text-sm tw-font-semibold tw-text-iron-100">
            {t(locale, "waves.create.groups.editAccess.loadErrorTitle")}
          </p>
          <p className="tw-mb-0 tw-text-sm tw-leading-5 tw-text-iron-400">
            {t(locale, "waves.create.groups.editAccess.loadErrorDescription")}
          </p>
        </div>
        {onRetry ? (
          <Button variant="secondary" size="sm" onClick={onRetry}>
            {t(locale, "waves.create.groups.editAccess.retry")}
          </Button>
        ) : null}
      </div>
    );
  } else if (isContentLoading) {
    panelContent = (
      <output
        aria-live="polite"
        className="tw-flex tw-min-h-52 tw-flex-col tw-items-center tw-justify-center tw-gap-3 tw-text-sm tw-font-medium tw-text-iron-400"
      >
        <CircleLoader />
        <span>{t(locale, "waves.create.groups.editAccess.loading")}</span>
      </output>
    );
  }

  if (embedded) {
    return (
      <div
        data-wave-access-dialog={pinnedFooter ? true : undefined}
        className={
          pinnedFooter
            ? "tw-group/access-dialog tw-flex tw-min-h-0 tw-flex-1 tw-flex-col"
            : "tw-contents"
        }
      >
        <div
          className={`tw-flex tw-flex-col tw-gap-4 tw-px-4 ${pinnedFooter ? "tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-pb-6" : ""}`}
        >
          <div
            className={
              pinnedFooter
                ? "tw-flex tw-flex-col tw-gap-4 group-has-[[data-wave-access-identities]]/access-dialog:tw-hidden"
                : "tw-contents"
            }
          >
            {accessIntro}
          </div>
          {panelContent}
        </div>
        {footer}
        {membersDialog}
      </div>
    );
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!dialogPaused) onClose();
      }}
      className={`tw-fixed tw-inset-0 tw-cursor-default ${pinnedFooter ? "tailwind-scope tw-z-[9999]" : "tw-z-50"}`}
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          event.defaultPrevented ||
          !(event.target instanceof Element) ||
          event.target.closest('[role="dialog"], [role="alertdialog"]') !==
            event.currentTarget
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        closeOnEscape();
      }}
    >
      <div
        className={`tw-fixed tw-inset-0 ${pinnedFooter ? "tw-bg-gray-600/50 tw-backdrop-blur-[1px]" : "tw-bg-gray-950/75"}`}
      />
      <div
        ref={keyboardViewportRef}
        style={DIALOG_KEYBOARD_VIEWPORT_STYLE}
        className="tw-fixed tw-inset-0 tw-z-10 tw-overflow-y-auto"
      >
        <div className="tw-flex tw-h-full tw-min-h-0 tw-items-end tw-justify-center tw-px-0 tw-pt-8 tw-text-center sm:tw-items-center sm:tw-p-4">
          <DialogPanel
            ref={modalRef}
            tabIndex={-1}
            className={`tw-relative tw-m-0 tw-flex tw-max-h-[min(90dvh,100%)] tw-w-full tw-transform tw-flex-col tw-overflow-hidden tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-0 tw-text-left tw-shadow-2xl tw-transition-all tw-duration-300 sm:tw-max-w-5xl ${pinnedFooter ? "tw-rounded-xl" : "tw-rounded-t-2xl sm:tw-rounded-2xl"}`}
          >
            <div className="tw-flex tw-flex-shrink-0 tw-items-start tw-justify-between tw-gap-4 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/5 tw-p-5 sm:tw-p-6">
              <div className="tw-min-w-0 tw-flex-1">
                <DialogTitle
                  as="p"
                  id={titleId}
                  className="tw-mb-1.5 tw-text-lg tw-font-semibold tw-text-iron-50"
                >
                  {title}
                </DialogTitle>
                <Description
                  as="p"
                  id={descriptionId}
                  className="tw-mb-0 tw-text-sm tw-leading-5 tw-text-iron-400"
                >
                  {description}
                </Description>
              </div>
              <IconButton
                onClick={onClose}
                type="button"
                aria-label={t(locale, "groupCriteria.dialog.closeName")}
                size={36}
                variant="ghost"
              >
                <span className="tw-sr-only">{t(locale, "common.close")}</span>
                <FontAwesomeIcon icon={faXmark} className="tw-size-4" />
              </IconButton>
            </div>

            <div className="tw-min-h-0 tw-flex-1 tw-overflow-y-auto tw-p-5 sm:tw-p-6">
              <div className="tw-flex tw-flex-col tw-gap-4">
                {beforePanel}
                {panelContent}
              </div>
            </div>
            {footer}
          </DialogPanel>
        </div>
      </div>
      {membersDialog}
    </Dialog>
  );
}
