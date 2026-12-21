import { useId, type ReactNode } from "react";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { buildTooltipId, TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";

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
        className="tw-hidden tw-cursor-help tw-border-0 tw-bg-transparent tw-p-0 tw-text-xs tw-tabular-nums tw-text-inherit focus-visible:tw-outline focus-visible:tw-outline-primary-300 lg:tw-inline"
      >
        {children}
      </button>
      <BodyPortalTooltip
        id={id}
        place={place}
        opacity={1}
        clickable
        openEvents={{ mouseenter: true, focus: true, click: true }}
        closeEvents={{ mouseleave: true, blur: true }}
        globalCloseEvents={{
          escape: true,
          clickOutsideAnchor: true,
          resize: true,
        }}
        style={{ ...TOOLTIP_STYLES, pointerEvents: "auto", maxWidth: "20rem" }}
      >
        {content}
      </BodyPortalTooltip>
    </>
  );
}
