"use client";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";

import IconButton from "@/components/utils/button/IconButton";

import { WalletIcon, XMarkIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import Image from "next/image";
import type { ReactNode } from "react";
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import type { Chain } from "viem";
import ButtonLink from "@/components/utils/button/ButtonLink";
import CircleLoader, {
  CircleLoaderSize,
} from "@/components/distribution-plan-tool/common/CircleLoader";
import { getTransactionLink } from "@/helpers/Helpers";
import { trapTabFocus } from "@/components/utils/modal/focusTrap";

export type OnchainTransactionModalStatus =
  | "confirm_wallet"
  | "submitted"
  | "success"
  | "error";

interface OnchainTransactionModalProps {
  readonly status: OnchainTransactionModalStatus;
  readonly title: string;
  readonly subtitle?: ReactNode | undefined;
  readonly message?: string | undefined;
  readonly transactionHash?: string | undefined;
  readonly transactionLink?: string | undefined;
  readonly chain?: Pick<Chain, "id"> | undefined;
  readonly successContent?: ReactNode | undefined;
  readonly pendingContent?: ReactNode | undefined;
  readonly closeLabel?: string | undefined;
  readonly allowCloseWhilePending?: boolean | undefined;
  readonly onClose: () => void;
}

const STATUS_EMOJI: Record<OnchainTransactionModalStatus, string> = {
  confirm_wallet: "/emojis/sgt_flushed.webp",
  submitted: "/emojis/sgt_flushed.webp",
  success: "/emojis/sgt_saluting_face.webp",
  error: "/emojis/sgt_sob.webp",
};

const DEFAULT_STATUS_MESSAGE: Record<OnchainTransactionModalStatus, string> = {
  confirm_wallet: "Confirm in your wallet",
  submitted: "Transaction Submitted",
  success: "Transaction Successful!",
  error: "Transaction failed",
};

const ERROR_TEXTAREA_CHARS_PER_ROW = 48;
const ERROR_TEXTAREA_MAX_ROWS = 6;

function getStatusMessage(
  status: OnchainTransactionModalStatus,
  message: string | undefined
): string {
  const normalizedMessage = message?.trim();
  if (normalizedMessage) {
    return normalizedMessage;
  }
  return DEFAULT_STATUS_MESSAGE[status];
}

function getErrorMessageRows(message: string): number {
  const estimatedRows = message.split("\n").reduce((total, line) => {
    return (
      total + Math.max(1, Math.ceil(line.length / ERROR_TEXTAREA_CHARS_PER_ROW))
    );
  }, 0);

  return Math.min(ERROR_TEXTAREA_MAX_ROWS, estimatedRows);
}

function isEventFromNestedModal(
  event: KeyboardEvent,
  parentDialog: HTMLDialogElement | null
): boolean {
  if (!parentDialog) {
    return false;
  }

  return event.composedPath().some((target) => {
    if (!(target instanceof Element)) {
      return false;
    }

    const nearestModal = target.closest('[aria-modal="true"], dialog[open]');
    return nearestModal !== null && nearestModal !== parentDialog;
  });
}

function StatusEmoji({
  status,
}: Readonly<{ status: OnchainTransactionModalStatus }>) {
  return (
    <Image
      unoptimized
      src={STATUS_EMOJI[status]}
      alt=""
      aria-hidden="true"
      width={24}
      height={24}
      className="tw-block tw-size-6 tw-flex-none tw-object-contain"
    />
  );
}

function TransactionLink({ href }: Readonly<{ href: string | null }>) {
  const locale = useBrowserLocale();

  if (!href) {
    return null;
  }

  return (
    <ButtonLink
      href={href}
      variant="primary"
      size="xs"
      target="_blank"
      rel="noopener noreferrer"
    >
      {t(locale, "interface.actionViewTx")}
    </ButtonLink>
  );
}

function ModalStatusContent({
  status,
  message,
  transactionUrl,
}: Readonly<{
  status: OnchainTransactionModalStatus;
  message?: string | undefined;
  transactionUrl: string | null;
}>) {
  const uiLocale = useBrowserLocale();

  if (status === "error") {
    const errorMessage = getStatusMessage(status, message);

    return (
      <div className="tw-w-full tw-min-w-0 tw-max-w-full tw-text-center">
        <p className="tw-m-0 tw-flex tw-items-center tw-justify-center tw-gap-2 tw-text-lg tw-font-medium tw-text-red">
          <span>{t(uiLocale, "interface.statusError")}</span>
          <StatusEmoji status={status} />
        </p>
        <textarea
          aria-label="Transaction error details"
          readOnly
          rows={getErrorMessageRows(errorMessage)}
          value={errorMessage}
          className="tw-mx-auto tw-mt-4 tw-block tw-max-h-40 tw-w-full tw-max-w-full tw-resize-none tw-overflow-y-auto tw-whitespace-pre-wrap tw-break-words tw-border-0 tw-bg-transparent tw-p-0 tw-pr-1 tw-text-center tw-text-iron-100 [overflow-wrap:anywhere] focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
        />
        {transactionUrl ? (
          <div className="tw-mt-3">
            <TransactionLink href={transactionUrl} />
          </div>
        ) : null}
      </div>
    );
  }

  const statusMessage = getStatusMessage(status, message);

  if (status === "submitted") {
    return (
      <span className="tw-block tw-text-center">
        <span className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2">
          <StatusEmoji status={status} />
          <span className="tw-m-0 tw-text-lg tw-font-medium tw-text-iron-100">
            {statusMessage}
          </span>
          <TransactionLink href={transactionUrl} />
        </span>
        <span className="tw-mt-4 tw-flex tw-items-center tw-justify-center tw-gap-2">
          <span className="tw-m-0 tw-text-md tw-font-medium tw-text-iron-100">
            {t(uiLocale, "interface.statusWaitingForConfirmation")}
          </span>
          <CircleLoader size={CircleLoaderSize.MEDIUM} />
        </span>
      </span>
    );
  }

  const statusTextColor =
    status === "success" ? "tw-text-green" : "tw-text-iron-100";

  return (
    <span className="tw-flex tw-flex-wrap tw-items-center tw-justify-center tw-gap-2 tw-text-center">
      <StatusEmoji status={status} />
      <span className={`tw-m-0 tw-text-lg tw-font-medium ${statusTextColor}`}>
        {statusMessage}
      </span>
      {status === "confirm_wallet" ? (
        <CircleLoader size={CircleLoaderSize.LARGE} />
      ) : (
        <TransactionLink href={transactionUrl} />
      )}
    </span>
  );
}

function getCustomStatusContent(
  status: OnchainTransactionModalStatus,
  successContent: ReactNode,
  pendingContent: ReactNode
): ReactNode {
  if (status === "error") {
    return null;
  }
  const content = status === "success" ? successContent : pendingContent;
  return content === undefined ||
    content === null ||
    typeof content === "boolean"
    ? null
    : content;
}

function CustomStatusIcon({
  status,
}: Readonly<{ status: OnchainTransactionModalStatus }>) {
  if (status === "confirm_wallet") {
    return (
      <WalletIcon
        className="tw-size-6 tw-flex-none tw-text-iron-200"
        aria-hidden="true"
      />
    );
  }
  if (status === "submitted") {
    return (
      <span
        aria-hidden="true"
        className="tw-size-6 tw-flex-none tw-rounded-full tw-border-2 tw-border-solid tw-border-iron-600 tw-border-t-primary-400 motion-safe:tw-animate-spin"
      />
    );
  }
  return <StatusEmoji status={status} />;
}

function getTitleClasses(
  hasCustomContent: boolean,
  status: OnchainTransactionModalStatus
) {
  if (!hasCustomContent) {
    return "tw-text-xl tw-text-white";
  }
  return clsx(
    "tw-flex tw-items-center tw-gap-3 tw-text-2xl",
    status === "success" ? "tw-text-green" : "tw-text-white"
  );
}

export default function OnchainTransactionModal({
  status,
  title,
  subtitle,
  message,
  transactionHash,
  transactionLink,
  chain,
  successContent,
  pendingContent,
  closeLabel,
  allowCloseWhilePending = false,
  onClose,
}: OnchainTransactionModalProps) {
  const uiLocale2 = useBrowserLocale();

  const titleId = useId();
  const subtitleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closable =
    allowCloseWhilePending || status === "success" || status === "error";
  const hasSubtitle = subtitle !== undefined && subtitle !== null;
  const customContent = getCustomStatusContent(
    status,
    successContent,
    pendingContent
  );
  const hasCustomContent = customContent !== null;

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const previouslyFocusedElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousBodyOverflow;
      if (previouslyFocusedElement?.isConnected) {
        previouslyFocusedElement.focus();
      }
    };
  }, []);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  useEffect(() => {
    // A stage change can remove the focused help control or transaction link.
    if (document.activeElement === document.body) {
      dialogRef.current?.focus();
    }
  }, [status]);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog) {
        return;
      }

      if (event.key !== "Escape" && event.key !== "Tab") {
        return;
      }

      if (
        event.defaultPrevented ||
        isEventFromNestedModal(event, dialogRef.current)
      ) {
        return;
      }

      if (event.key === "Escape" && closable) {
        event.preventDefault();
        onClose();
        return;
      }

      trapTabFocus(event, dialog);
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closable, onClose]);

  if (typeof document === "undefined") {
    return null;
  }

  const transactionUrl =
    transactionLink ??
    (transactionHash !== undefined && chain !== undefined
      ? getTransactionLink(chain.id, transactionHash)
      : null);

  return createPortal(
    <div className="tailwind-scope tw-fixed tw-inset-0 tw-z-[9999] tw-flex tw-items-center tw-justify-center tw-bg-gray-600 tw-bg-opacity-50 tw-p-4 tw-backdrop-blur-[1px]">
      {closable ? (
        <button
          type="button"
          aria-label={closeLabel ?? "Close modal backdrop"}
          tabIndex={-1}
          onClick={onClose}
          className="tw-absolute tw-inset-0 tw-border-0 tw-bg-transparent tw-p-0"
        />
      ) : (
        <div className="tw-absolute tw-inset-0" aria-hidden="true" />
      )}
      <dialog
        ref={dialogRef}
        open
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={hasSubtitle ? subtitleId : undefined}
        tabIndex={-1}
        onCancel={(event) => {
          event.preventDefault();
          if (closable) {
            onClose();
          }
        }}
        className="tw-relative tw-z-[1] tw-max-h-[calc(100dvh-2rem)] tw-w-full tw-max-w-md tw-overflow-y-auto tw-rounded-xl tw-border-0 tw-bg-iron-950 tw-p-6 tw-shadow-2xl focus:tw-outline-none"
      >
        <div
          className={clsx(
            !hasCustomContent && "tw-border-b tw-border-iron-800 tw-pb-3"
          )}
        >
          <div className="tw-flex tw-items-start tw-justify-between tw-gap-4">
            <div className="tw-min-w-0 tw-flex-1">
              <h2
                id={titleId}
                className={clsx(
                  "tw-m-0 tw-whitespace-pre-line tw-break-words tw-font-semibold",
                  getTitleClasses(hasCustomContent, status)
                )}
              >
                {hasCustomContent && <CustomStatusIcon status={status} />}
                {title}
              </h2>
            </div>
            {closable ? (
              <IconButton
                type="button"
                aria-label={
                  closeLabel ?? t(uiLocale2, "interface.actionCloseModal")
                }
                onClick={onClose}
                size={44}
                variant="ghost"
                shape="circle"
                className="tw--mr-2 tw--mt-2"
              >
                <XMarkIcon className="tw-size-5" aria-hidden="true" />
              </IconButton>
            ) : null}
          </div>
          {hasSubtitle ? (
            <p
              id={subtitleId}
              className="tw-mb-0 tw-mt-1 tw-text-sm tw-text-iron-400 [overflow-wrap:anywhere]"
            >
              {subtitle}
            </p>
          ) : null}
        </div>

        {hasCustomContent && <div className="tw-mt-6">{customContent}</div>}
        {status === "error" ? (
          <div
            className="tw-mt-4 tw-flex tw-min-h-[120px] tw-items-center tw-justify-center tw-rounded-xl tw-bg-iron-800 tw-p-3"
            role="alert"
            aria-live="assertive"
          >
            <ModalStatusContent
              status={status}
              message={message}
              transactionUrl={transactionUrl}
            />
          </div>
        ) : (
          <output
            className={clsx(
              hasCustomContent
                ? "tw-sr-only"
                : "tw-mt-4 tw-flex tw-min-h-[120px] tw-items-center tw-justify-center tw-rounded-xl tw-bg-iron-800 tw-p-3"
            )}
            aria-live="polite"
          >
            {hasCustomContent ? (
              <>
                {title} {subtitle}
              </>
            ) : (
              <ModalStatusContent
                status={status}
                message={message}
                transactionUrl={transactionUrl}
              />
            )}
          </output>
        )}
      </dialog>
    </div>,
    document.body
  );
}
