"use client";

import type { MouseEvent } from "react";
import { useId } from "react";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useControlledTooltip } from "@/hooks/useControlledTooltip";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/identity-page";

export type ValidatorMarkSize = "xs" | "sm" | "md" | "lg";

interface ValidatorMarkProps {
  /** xs 10 px, sm 12 px, md 14 px, lg 16 px. */
  readonly size?: ValidatorMarkSize | undefined;
  /**
   * False when the picture sits inside a link or button: the mark is then
   * a labelled image with a hover tooltip, never a control of its own.
   */
  readonly interactive?: boolean | undefined;
  readonly className?: string | undefined;
}

const SIZE_CLASSES: Record<ValidatorMarkSize, string> = {
  xs: "tw-size-2.5",
  sm: "tw-size-3",
  md: "tw-size-3.5",
  lg: "tw-size-4",
};

const MARK_CLASSES =
  "tw-pointer-events-auto tw-inline-flex tw-flex-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-iron-950 tw-p-0 tw-text-iron-200 tw-shadow-[0_0_0_1px_rgba(0,0,0,0.55)] tw-ring-1 tw-ring-inset tw-ring-primary-400/80";

/** Three linked nodes. */
function ValidatorGlyph() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 12 12"
      className="tw-size-[68%]"
      fill="none"
    >
      <path
        d="M6 3 3 8.6h6L6 3Z"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <circle cx="6" cy="3" r="1.7" fill="currentColor" />
      <circle cx="3" cy="8.6" r="1.7" fill="currentColor" />
      <circle cx="9" cy="8.6" r="1.7" fill="currentColor" />
    </svg>
  );
}

/**
 * The quiet mark at the lower right of an identity's picture for an
 * identity that runs a validator. Its name and tooltip are "Runs a
 * validator", on hover, on focus and on tap.
 */
export default function ValidatorMark({
  size = "md",
  interactive = true,
  className = "",
}: ValidatorMarkProps) {
  const locale = useBrowserLocale();
  const label = t(locale, "validatorMark.label");
  const tooltipId = `validator-mark-${useId()}`;
  const { isOpen, setIsOpen, triggerProps } = useControlledTooltip();
  const classes = `${MARK_CLASSES} ${SIZE_CLASSES[size]} ${className}`.trim();

  const handleTap = (event: MouseEvent<HTMLButtonElement>) => {
    // A tap shows the name; it never opens the picture's link.
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.focus();
    setIsOpen(true);
  };

  return (
    <>
      {interactive ? (
        <button
          type="button"
          data-validator-mark=""
          data-tooltip-id={tooltipId}
          data-tooltip-content={label}
          aria-label={label}
          {...triggerProps}
          onClick={handleTap}
          className={`${classes} tw-cursor-default focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-1 focus-visible:tw-outline-primary-400`}
        >
          <ValidatorGlyph />
        </button>
      ) : (
        <span
          data-validator-mark=""
          data-tooltip-id={tooltipId}
          data-tooltip-content={label}
          role="img"
          aria-label={label}
          onMouseEnter={triggerProps.onMouseEnter}
          onMouseLeave={triggerProps.onMouseLeave}
          className={classes}
        >
          <ValidatorGlyph />
        </span>
      )}
      <BodyPortalTooltip
        id={tooltipId}
        place="top"
        opacity={1}
        delayShow={200}
        isOpen={isOpen}
        setIsOpen={setIsOpen}
        style={{
          padding: "4px 8px",
          background: "#37373E",
          color: "white",
          fontSize: "12px",
          borderRadius: "6px",
          zIndex: 9999,
        }}
      />
    </>
  );
}
