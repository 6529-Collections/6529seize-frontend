"use client";

import MobileWrapperConfirmationDialog from "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import Button from "@/components/utils/button/Button";
import UserPageHeaderProfileEditor from "./UserPageHeaderProfileEditor";
import { useProfileEditor, type ProfileEditorProps } from "./useProfileEditor";
import { useId, useState } from "react";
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
  const formId = useId();
  const [nameAvailable, setNameAvailable] = useState(false);
  const [checkingName, setCheckingName] = useState(false);
  const nameChanged =
    editor.name.toLowerCase() !== editor.savedProfile.handle?.toLowerCase();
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
        footer={
          <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-justify-end tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/[0.06] tw-bg-iron-950 tw-px-4 tw-pb-[max(0.75rem,env(safe-area-inset-bottom))] tw-pt-3 sm:tw-px-6">
            <Button
              variant="ghost"
              size="md"
              disabled={editor.saving}
              onClick={close}
            >
              {t(locale, "user.profileHeader.aboutEdit.cancel")}
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="primary"
              size="md"
              className="tw-min-w-20 !tw-border-0 !tw-shadow-none"
              loading={editor.saving}
              disabled={
                !editor.dirty ||
                !editor.name.trim() ||
                checkingName ||
                (nameChanged && !nameAvailable)
              }
            >
              {t(locale, "user.profileHeader.aboutEdit.save")}
            </Button>
          </div>
        }
      >
        <UserPageHeaderProfileEditor
          editor={editor}
          formId={formId}
          setNameAvailable={setNameAvailable}
          setCheckingName={setCheckingName}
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
