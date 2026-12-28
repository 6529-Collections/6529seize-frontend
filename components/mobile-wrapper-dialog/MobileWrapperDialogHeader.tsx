import { Description, DialogTitle } from "@headlessui/react";
import clsx from "clsx";
import type { ReactNode, Ref } from "react";
import MobileWrapperDialogBackButton from "./MobileWrapperDialogBackButton";
import MobileWrapperDialogCloseButton from "./MobileWrapperDialogCloseButton";

export default function MobileWrapperDialogHeader({
  title,
  eyebrow,
  subtitle,
  variant = "default",
  showDesktopCloseButton,
  onClose,
  onBack,
  className,
  titleActions,
  headerActions,
  showHeaderCloseButton,
  showHeaderDivider,
  headerCloseButtonClassName,
  titleClassName,
  titleRef,
  backLabel,
  closeLabel,
  disabled = false,
}: {
  readonly title: string | undefined;
  readonly eyebrow?: string | undefined;
  readonly subtitle?: string | undefined;
  readonly variant?: "default" | "minimal" | undefined;
  readonly showDesktopCloseButton: boolean;
  readonly onClose: () => void;
  readonly onBack?: (() => void) | undefined;
  readonly className?: string | undefined;
  readonly titleActions?: ReactNode;
  readonly headerActions?: ReactNode;
  readonly showHeaderCloseButton?: boolean | undefined;
  readonly showHeaderDivider?: boolean | undefined;
  readonly headerCloseButtonClassName?: string | undefined;
  readonly titleClassName?: string | undefined;
  readonly titleRef: Ref<HTMLElement>;
  readonly backLabel: string;
  readonly closeLabel: string;
  readonly disabled?: boolean;
}) {
  const hasHeaderDivider = showHeaderDivider ?? !!onBack;

  return (
    <div
      className={clsx(
        subtitle ? "tw-px-4" : "tw-px-4 sm:tw-px-6",
        hasHeaderDivider && "tw-pb-4",
        className
      )}
    >
      <div
        className={clsx(
          "tw-flex tw-items-center tw-justify-between tw-gap-3",
          hasHeaderDivider &&
            "-tw-mx-4 tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-white/[0.06] tw-px-4 tw-pb-4 sm:-tw-mx-6 sm:tw-px-6"
        )}
      >
        <div className="tw-flex tw-min-w-0 tw-flex-1 tw-items-center tw-gap-3">
          {onBack && (
            <MobileWrapperDialogBackButton
              onClick={onBack}
              label={backLabel}
              disabled={disabled}
            />
          )}
          <div
            className={clsx(
              "tw-flex tw-min-w-0 tw-flex-1",
              subtitle || eyebrow ? "tw-flex-col" : "tw-items-center tw-gap-3"
            )}
          >
            {eyebrow && (
              <p className="tw-m-0 tw-text-[11px]/4 tw-font-medium tw-uppercase tw-tracking-wider tw-text-iron-500">
                {eyebrow}
              </p>
            )}
            {title && (
              <DialogTitle
                ref={titleRef}
                tabIndex={-1}
                className={clsx(
                  "tw-m-0 tw-min-w-0 tw-text-iron-50 [overflow-wrap:anywhere] focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400",
                  variant === "minimal"
                    ? "tw-text-xl tw-font-medium tw-tracking-tight"
                    : "tw-text-base tw-font-semibold",
                  titleClassName
                )}
              >
                {title}
              </DialogTitle>
            )}
            {subtitle && (
              <Description className="tw-mb-0 tw-mt-0.5 tw-truncate tw-text-meta tw-leading-5 tw-text-iron-400">
                {subtitle}
              </Description>
            )}
            {titleActions !== undefined && titleActions !== null && (
              <div className="tw-flex tw-shrink-0 tw-items-center">
                {titleActions}
              </div>
            )}
          </div>
        </div>
        {showDesktopCloseButton && (
          <MobileWrapperDialogCloseButton
            onClick={onClose}
            label={closeLabel}
            disabled={disabled}
            variant={variant}
            className={clsx(
              "tw-hidden md:tw-inline-flex",
              headerCloseButtonClassName
            )}
          />
        )}
        {showHeaderCloseButton && (
          <MobileWrapperDialogCloseButton
            onClick={onClose}
            label={closeLabel}
            disabled={disabled}
            variant={variant}
            className={clsx("tw-inline-flex", headerCloseButtonClassName)}
          />
        )}
      </div>
      {headerActions !== undefined && headerActions !== null && (
        <div
          className={clsx(
            "tw-flex tw-items-center",
            hasHeaderDivider ? "tw-pt-4" : "tw-mt-2"
          )}
        >
          {headerActions}
        </div>
      )}
    </div>
  );
}
