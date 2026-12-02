"use client";

import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import IconButton from "@/components/utils/button/IconButton";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { FocusTrap } from "focus-trap-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { useKeyPressEvent } from "react-use";

interface ReviewDistributionPlanTableSubscriptionFooterModalProps {
  readonly show?: boolean;
  readonly title: string;
  readonly description?: string | undefined;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly size?: "sm" | "lg" | "xl";
  readonly compactHeader?: boolean;
  readonly closeButton?: boolean;
  readonly isDismissable?: boolean;
  readonly bodyTestId?: string;
}

interface ReviewDistributionPlanTableSubscriptionFooterTokenIdRowProps {
  readonly confirmedTokenId?: string | null | undefined;
  readonly displayTokenId: string;
  readonly tokenId: string;
  readonly onTokenIdChange: (tokenId: string) => void;
}

interface ReviewDistributionPlanTableSubscriptionFooterMessageRowProps {
  readonly children: ReactNode;
}

interface ReviewDistributionPlanTableSubscriptionFooterAlertRowProps extends ReviewDistributionPlanTableSubscriptionFooterMessageRowProps {
  readonly variant: "danger" | "secondary";
}

const ALERT_ROW_CLASSNAMES: Record<
  ReviewDistributionPlanTableSubscriptionFooterAlertRowProps["variant"],
  string
> = {
  danger:
    "tw-mb-0 tw-break-words tw-rounded-lg tw-border tw-border-solid tw-border-error/30 tw-bg-error/10 tw-px-3 tw-py-2 tw-text-sm tw-text-error",
  secondary:
    "tw-mb-0 tw-rounded-lg tw-border tw-border-solid tw-border-white/10 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-sm tw-text-iron-300",
};

const MODAL_SIZE_CLASSNAMES: Record<
  NonNullable<ReviewDistributionPlanTableSubscriptionFooterModalProps["size"]>,
  string
> = {
  sm: "sm:tw-max-w-[300px]",
  lg: "sm:tw-max-w-xl",
  xl: "sm:tw-max-w-5xl",
};

const ARIA_HIDDEN = "aria-hidden";
const MODAL_ROOT_SELECTOR = "[data-distribution-modal-root='true']";

type ModalSiblingState = {
  element: HTMLElement;
  ariaHidden: string | null;
  inert: boolean;
};

let openModalCount = 0;
let previousBodyOverflow = "";
let modalSiblingStates: ModalSiblingState[] = [];

function lockPageForModal(modalRoot: HTMLElement | null) {
  if (openModalCount === 0) {
    previousBodyOverflow = document.body.style.overflow;
    modalSiblingStates = Array.from(document.body.children).flatMap((child) => {
      if (
        !(child instanceof HTMLElement) ||
        child === modalRoot ||
        (modalRoot !== null && child.contains(modalRoot))
      ) {
        return [];
      }

      const state = {
        element: child,
        ariaHidden: child.getAttribute(ARIA_HIDDEN),
        inert: Boolean(child.inert),
      };

      child.setAttribute(ARIA_HIDDEN, "true");
      child.inert = true;
      return [state];
    });
    document.body.style.overflow = "hidden";
  }

  openModalCount += 1;

  return () => {
    openModalCount = Math.max(0, openModalCount - 1);

    if (openModalCount > 0) {
      return;
    }

    document.body.style.overflow = previousBodyOverflow;
    modalSiblingStates.forEach((state) => {
      if (state.ariaHidden === null) {
        state.element.removeAttribute(ARIA_HIDDEN);
      } else {
        state.element.setAttribute(ARIA_HIDDEN, state.ariaHidden);
      }
      state.element.inert = state.inert;
    });
    modalSiblingStates = [];
  };
}

export function ReviewDistributionPlanTableSubscriptionFooterModal({
  show = true,
  title,
  description,
  onClose,
  children,
  footer,
  size,
  compactHeader = false,
  closeButton = true,
  isDismissable = true,
  bodyTestId,
}: Readonly<ReviewDistributionPlanTableSubscriptionFooterModalProps>) {
  const modalSizeClassName = size
    ? MODAL_SIZE_CLASSNAMES[size]
    : "sm:tw-max-w-[500px]";
  const modalRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const previousActiveElement = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const locale = useBrowserLocale();
  const showCloseButton = closeButton && isDismissable;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useKeyPressEvent("Escape", () => {
    if (show && isDismissable) {
      onCloseRef.current();
    }
  });

  useEffect(() => {
    if (!show) {
      return;
    }

    previousActiveElement.current =
      document.activeElement as HTMLElement | null;
    const modalRoot = modalRef.current?.closest(
      MODAL_ROOT_SELECTOR
    ) as HTMLElement | null;
    const unlockPage = lockPageForModal(modalRoot);

    return () => {
      unlockPage();
      if (
        previousActiveElement.current &&
        document.contains(previousActiveElement.current)
      ) {
        previousActiveElement.current.focus();
      }
    };
  }, [show]);

  if (!show || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <FocusTrap
      active
      focusTrapOptions={{
        allowOutsideClick: true,
        initialFocus: () => modalRef.current ?? document.body,
        fallbackFocus: () => modalRef.current ?? document.body,
      }}
    >
      <div
        data-distribution-modal-root="true"
        className="tailwind-scope tw-relative tw-z-[1055]"
      >
        {isDismissable ? (
          <button
            type="button"
            aria-label={t(locale, "emma.review.closeBackdrop")}
            onClick={onClose}
            className="tw-fixed tw-inset-0 tw-border-0 tw-bg-gray-600/50 tw-p-0 tw-backdrop-blur-[1px]"
          />
        ) : (
          <div
            aria-hidden="true"
            className="tw-fixed tw-inset-0 tw-bg-gray-600/50 tw-backdrop-blur-[1px]"
          />
        )}
        <div className="tw-pointer-events-none tw-fixed tw-inset-0 tw-z-10 tw-overflow-y-auto">
          <div className="tw-flex tw-min-h-full tw-items-center tw-justify-center tw-px-3 tw-py-7 sm:tw-p-6">
            <dialog
              ref={modalRef}
              open
              tabIndex={-1}
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={description ? descriptionId : undefined}
              className={`tw-pointer-events-auto tw-relative tw-m-0 tw-flex tw-w-full tw-flex-col tw-overflow-hidden tw-rounded-xl tw-border tw-border-solid tw-border-white/10 tw-bg-iron-950 tw-p-0 tw-text-left tw-text-iron-100 tw-shadow-2xl tw-outline-none [color-scheme:dark] ${modalSizeClassName}`}
            >
              <div
                className={`tw-flex tw-justify-between tw-gap-3 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/5 tw-px-4 sm:tw-px-5 ${compactHeader ? "tw-items-center tw-py-2" : "tw-items-start tw-py-4"}`}
              >
                <div className="tw-min-w-0">
                  <h2
                    id={titleId}
                    className="tw-m-0 tw-break-words tw-text-lg tw-font-semibold tw-text-iron-50"
                  >
                    {title}
                  </h2>
                  {description && (
                    <p
                      id={descriptionId}
                      className="tw-mb-0 tw-mt-1 tw-break-words tw-text-sm tw-text-iron-400"
                    >
                      {description}
                    </p>
                  )}
                </div>
                {showCloseButton && (
                  <IconButton
                    variant="ghost"
                    size={36}
                    className="tw-shrink-0"
                    aria-label={t(locale, "emma.review.closeModal")}
                    onClick={onClose}
                  >
                    <XMarkIcon className="tw-size-5" aria-hidden="true" />
                  </IconButton>
                )}
              </div>
              <div className="tw-p-4 sm:tw-px-5" data-testid={bodyTestId}>
                {children}
              </div>
              {footer !== undefined && footer !== null && (
                <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-3 sm:tw-px-5">
                  {footer}
                </div>
              )}
            </dialog>
          </div>
        </div>
      </div>
    </FocusTrap>,
    document.body
  );
}

export function ReviewDistributionPlanTableSubscriptionFooterTokenIdRow({
  confirmedTokenId,
  displayTokenId,
  tokenId,
  onTokenIdChange,
}: Readonly<ReviewDistributionPlanTableSubscriptionFooterTokenIdRowProps>) {
  const locale = useBrowserLocale();
  return (
    <div className="tw-py-2">
      <div>
        {t(locale, "emma.review.tokenLabel")}{" "}
        {confirmedTokenId !== undefined && confirmedTokenId !== null ? (
          <span>{displayTokenId}</span>
        ) : (
          <input
            className="tw-w-28 tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-900 tw-px-3 tw-py-2 tw-text-iron-50 focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400"
            min={1}
            step={1}
            type="number"
            aria-label={t(locale, "emma.review.tokenLabel")}
            value={tokenId}
            onChange={(e) => {
              onTokenIdChange(e.target.value);
            }}
          />
        )}
      </div>
    </div>
  );
}

export function ReviewDistributionPlanTableSubscriptionFooterLoadingRow({
  children,
}: Readonly<ReviewDistributionPlanTableSubscriptionFooterMessageRowProps>) {
  return (
    <div className="tw-py-4">
      <div className="tw-flex tw-items-center tw-justify-center tw-gap-2">
        <CircleLoader />
        <span>{children}</span>
      </div>
    </div>
  );
}

export function ReviewDistributionPlanTableSubscriptionFooterAlertRow({
  variant,
  children,
}: Readonly<ReviewDistributionPlanTableSubscriptionFooterAlertRowProps>) {
  return (
    <div className="tw-py-2">
      <div>
        <div
          role={variant === "danger" ? "alert" : undefined}
          className={ALERT_ROW_CLASSNAMES[variant]}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
