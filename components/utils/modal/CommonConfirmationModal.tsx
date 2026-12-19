"use client";

import { useRef } from "react";
import {
  Dialog,
  DialogPanel,
  DialogTitle,
  Description,
} from "@headlessui/react";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { getMessageLocale, t } from "@/i18n/messages";

import Button from "@/components/utils/button/Button";
import type { ButtonVariant } from "@/components/utils/button/buttonStyles";
import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";

interface CommonConfirmationModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly message: string;
  readonly confirmText?: string | undefined;
  readonly cancelText?: string | undefined;
  readonly isConfirming?: boolean | undefined;
  readonly icon?: React.ReactNode | undefined;
  readonly confirmVariant?: ButtonVariant | undefined;
}

export default function CommonConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText,
  isConfirming = false,
  icon,
  confirmVariant = "destructive",
}: CommonConfirmationModalProps) {
  const locale = useBrowserLocale();
  const modalRef = useRef<HTMLDivElement>(null);
  useAndroidBackLayer(isOpen, modalRef, onClose);

  const resolvedConfirmText = confirmText ?? t(locale, "common.confirm");
  const resolvedCancelText = cancelText ?? t(locale, "common.cancel");

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      className="tw-relative tw-z-[80] tw-cursor-default"
    >
      <div
        className="tw-fixed tw-inset-0 tw-bg-gray-600 tw-bg-opacity-50"
        aria-hidden="true"
      />
      <div className="tw-fixed tw-inset-0 tw-z-10 tw-overflow-y-auto">
        <div className="tw-flex tw-min-h-full tw-items-end tw-justify-center tw-p-4 tw-text-center sm:tw-items-center sm:tw-p-0">
          <DialogPanel
            ref={modalRef}
            className="tw-relative tw-w-full tw-transform tw-rounded-xl tw-bg-iron-950 tw-p-6 tw-text-left tw-shadow-xl tw-transition-all tw-duration-500 sm:tw-w-full sm:tw-max-w-xl"
          >
            <div className="tw-flex tw-justify-between">
              <div className="tw-min-w-0 tw-max-w-xl tw-break-words tw-pr-12 sm:tw-flex sm:tw-space-x-4">
                {icon && <div>{icon}</div>}
                <div className="tw-mt-3 tw-flex tw-min-w-0 tw-flex-col sm:tw-mt-0 sm:tw-max-w-sm">
                  <DialogTitle className="tw-mb-0 tw-text-lg tw-font-medium tw-text-iron-50">
                    {title}
                  </DialogTitle>
                  <Description className="tw-mb-0 tw-mt-1 tw-break-words tw-text-sm tw-text-iron-400">
                    {message}
                  </Description>
                </div>
              </div>
              <div className="tw-absolute tw-right-4 tw-top-4 tw-flex tw-items-center tw-justify-between">
                <button
                  onClick={onClose}
                  type="button"
                  data-autofocus
                  lang={getMessageLocale(locale, "common.close")}
                  aria-label={t(locale, "common.close")}
                  className="tw-flex tw-h-11 tw-w-11 tw-items-center tw-justify-center tw-rounded-lg tw-border-0 tw-bg-iron-950 tw-p-2.5 tw-text-iron-400 tw-transition tw-duration-300 tw-ease-out hover:tw-text-iron-50 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-300"
                >
                  <svg
                    className="tw-h-6 tw-w-6"
                    aria-hidden="true"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth="1.5"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>
            <div className="tw-mt-8">
              <div className="tw-flex-wrap tw-gap-3 sm:tw-flex sm:tw-flex-row-reverse">
                <Button
                  lang={
                    confirmText === undefined
                      ? getMessageLocale(locale, "common.confirm")
                      : undefined
                  }
                  variant={confirmVariant}
                  size="lg"
                  loading={isConfirming}
                  onClick={onConfirm}
                  fullWidth
                  hideChildrenWhenLoading
                  className="tw-max-w-full !tw-whitespace-normal tw-break-words sm:tw-w-auto"
                >
                  {resolvedConfirmText}
                </Button>
                <Button
                  lang={
                    cancelText === undefined
                      ? getMessageLocale(locale, "common.cancel")
                      : undefined
                  }
                  variant="secondary"
                  size="lg"
                  disabled={isConfirming}
                  onClick={onClose}
                  fullWidth
                  className="tw-mt-3 tw-max-w-full !tw-whitespace-normal tw-break-words sm:tw-mt-0 sm:tw-w-auto"
                >
                  {resolvedCancelText}
                </Button>
              </div>
            </div>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
}
