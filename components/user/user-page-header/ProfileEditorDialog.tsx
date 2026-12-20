"use client";

import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import UserPageHeaderProfileEditor from "./UserPageHeaderProfileEditor";
import { useProfileEditor, type ProfileEditorProps } from "./useProfileEditor";
import { useState } from "react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import { PROFILE_EDITOR_TOUCH_TARGETS_CLASS } from "./user-page-header-surface";

export default function ProfileEditorDialog({
  onClose,
  ...props
}: ProfileEditorProps & {
  readonly onClose: () => void;
}) {
  const locale = useBrowserLocale();
  const editor = useProfileEditor(props);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const close = () => {
    if (editor.saving) return;
    if (editor.dirty) setConfirmDiscard(true);
    else onClose();
  };
  return (
    <>
      <MobileWrapperDialog
        title={t(locale, "user.profileHeader.edit.title")}
        isOpen
        onClose={close}
        tabletModal
        tall
        fitVisualViewport
        noPadding
        headerClassName="tw-pb-1 tw-pt-5"
        headerVariant="minimal"
        titleClassName="!tw-text-base !tw-font-medium"
        headerCloseButtonClassName="!tw-mr-0"
        showHeaderCloseButton
        showScrollbar
        showDragHandle={false}
        focusTitleOnOpen
        maxWidthClass="md:tw-max-w-xl"
        surfaceClassName={`tw-bg-iron-950 ${PROFILE_EDITOR_TOUCH_TARGETS_CLASS}`}
        dismissible={!editor.saving}
        preserveFocusOnEscape
      >
        <UserPageHeaderProfileEditor
          editor={editor}
          onCancel={close}
          onSaved={onClose}
        />
      </MobileWrapperDialog>
      <MobileWrapperConfirmationDialog
        isOpen={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
        title={t(locale, "user.profileHeader.edit.discardTitle")}
        message={t(locale, "user.profileHeader.edit.discardMessage")}
        confirmText={t(locale, "user.profileHeader.edit.discard")}
        cancelText={t(locale, "user.profileHeader.edit.keepEditing")}
        confirmVariant="destructive"
        zIndexClassName="tw-z-[1020]"
        surfaceClassName={`tw-bg-iron-950 ${PROFILE_EDITOR_TOUCH_TARGETS_CLASS}`}
      />
    </>
  );
}
