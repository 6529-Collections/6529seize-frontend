"use client";

import CircleLoader from "@/components/distribution-plan-tool/common/CircleLoader";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/emma";
import type { ReactNode } from "react";

interface ReviewDistributionPlanTableSubscriptionFooterModalProps {
  readonly show?: boolean;
  readonly title: string;
  readonly description?: string | undefined;
  readonly onClose: () => void;
  readonly onAfterLeave?: (() => void) | undefined;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
  readonly size?: "sm" | "lg" | "xl";
  readonly compactHeader?: boolean;
  readonly closeButton?: boolean;
  readonly isDismissable?: boolean;
  readonly bodyTestId?: string;
}

export type ReviewDialogSelection<T> = Readonly<{
  value: T;
  isOpen: boolean;
}>;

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

const MODAL_SIZE_CLASSNAMES = {
  sm: "tw-max-w-[300px]",
  lg: "tw-max-w-xl",
  xl: "tw-max-w-5xl",
};

export function ReviewDistributionPlanTableSubscriptionFooterModal({
  show = true,
  title,
  description,
  onClose,
  onAfterLeave,
  children,
  footer,
  size,
  compactHeader = false,
  closeButton = true,
  isDismissable = true,
  bodyTestId,
}: Readonly<ReviewDistributionPlanTableSubscriptionFooterModalProps>) {
  const locale = useBrowserLocale();

  return (
    <MobileWrapperDialog
      centered
      isOpen={show}
      onClose={onClose}
      onAfterLeave={onAfterLeave}
      title={title}
      subtitle={description}
      dismissible={isDismissable}
      preserveFocusOnEscape={!isDismissable}
      closeOnBackdropClick={isDismissable}
      showCloseButton={closeButton}
      closeLabel={t(locale, "emma.review.closeModal")}
      maxWidthClass={size ? MODAL_SIZE_CLASSNAMES[size] : "tw-max-w-[500px]"}
      zIndexClassName="tw-z-[1055]"
      surfaceClassName="tw-bg-iron-950 tw-text-iron-100 [color-scheme:dark]"
      noPadding
      showHeaderDivider
      headerClassName={compactHeader ? "tw-pt-2" : "tw-pt-4"}
      titleClassName="tw-break-words tw-text-lg"
      footer={
        footer === undefined || footer === null ? undefined : (
          <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-justify-end tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-px-4 tw-py-3 sm:tw-px-5">
            {footer}
          </div>
        )
      }
    >
      <div className="tw-p-4 sm:tw-px-5" data-testid={bodyTestId}>
        {children}
      </div>
    </MobileWrapperDialog>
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
