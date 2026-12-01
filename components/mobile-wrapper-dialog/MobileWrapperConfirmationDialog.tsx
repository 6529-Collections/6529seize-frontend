"use client";

import type { ButtonVariant } from "@/components/utils/button/buttonStyles";
import Button from "@/components/utils/button/Button";
import MobileWrapperDialog from "./MobileWrapperDialog";
import { Description } from "@headlessui/react";
import clsx from "clsx";
import type { ReactNode } from "react";

interface MobileWrapperConfirmationDialogProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly message: string;
  readonly confirmText: string;
  readonly cancelText?: string | undefined;
  readonly isConfirming?: boolean | undefined;
  readonly confirmDisabled?: boolean | undefined;
  readonly confirmVariant?: ButtonVariant | undefined;
  readonly confirmButtonClassName?: string | undefined;
  readonly zIndexClassName?: string | undefined;
  readonly children?: ReactNode;
  readonly titleClassName?: string | undefined;
  readonly surfaceClassName?: string | undefined;
  readonly messageClassName?: string | undefined;
}

export default function MobileWrapperConfirmationDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText = "Cancel",
  isConfirming = false,
  confirmDisabled = false,
  confirmVariant = "primary",
  confirmButtonClassName,
  zIndexClassName,
  children,
  titleClassName,
  surfaceClassName,
  messageClassName = "tw-text-sm tw-leading-6 tw-text-iron-400",
}: MobileWrapperConfirmationDialogProps) {
  return (
    <MobileWrapperDialog
      title={title}
      titleClassName={titleClassName}
      surfaceClassName={surfaceClassName}
      isOpen={isOpen}
      onClose={onClose}
      dismissible={!isConfirming}
      tabletModal
      maxWidthClass="md:tw-max-w-lg"
      zIndexClassName={zIndexClassName}
    >
      <div className="tw-px-4 sm:tw-px-6">
        <Description className={`tw-mb-0 tw-mt-3 ${messageClassName}`}>
          {message}
        </Description>
        {children}

        <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-justify-end sm:tw-gap-3">
          <Button
            variant="secondary"
            size="md"
            disabled={isConfirming}
            onClick={onClose}
            fullWidth
            className="sm:tw-w-auto"
          >
            {cancelText}
          </Button>
          <Button
            variant={confirmVariant}
            size="md"
            disabled={confirmDisabled || isConfirming}
            loading={isConfirming}
            onClick={onConfirm}
            fullWidth
            hideChildrenWhenLoading
            className={clsx("sm:tw-w-auto", confirmButtonClassName)}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </MobileWrapperDialog>
  );
}
