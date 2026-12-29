import { useId, type ReactNode } from "react";
import { buildTooltipId } from "@/helpers/tooltip.helpers";
import ProfileHeaderTooltipContent from "./ProfileHeaderTooltipContent";

export default function ProfileLevelTooltip({
  children,
  content,
  label,
  place = "top",
}: {
  readonly children: ReactNode;
  readonly content: ReactNode;
  readonly label?: string;
  readonly place?: "top" | "bottom";
}) {
  const id = buildTooltipId("profile-level", useId());
  return (
    <>
      <button
        type="button"
        aria-label={label}
        data-tooltip-id={id}
        onClick={(event) => {
          // The sheet stops outside clicks. Give WebKit taps the same
          // blur-to-dismiss behavior as keyboard and other touch input.
          const button = event.currentTarget;
          if (button.closest("[data-level-detail]")) {
            button.focus({ preventScroll: true });
          }
        }}
        className="tw-inline-flex tw-min-h-6 tw-cursor-help tw-items-center tw-justify-center tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-tabular-nums tw-text-inherit focus-visible:tw-outline focus-visible:tw-outline-primary-300 touch-only:tw-min-h-9 touch-only:tw-min-w-9"
      >
        {children}
      </button>
      <ProfileHeaderTooltipContent id={id} place={place}>
        {content}
      </ProfileHeaderTooltipContent>
    </>
  );
}
