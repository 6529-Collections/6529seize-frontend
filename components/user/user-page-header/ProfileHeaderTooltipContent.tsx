import type { ReactNode } from "react";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import BodyPortalTooltip from "@/components/utils/tooltip/BodyPortalTooltip";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";

export default function ProfileHeaderTooltipContent({
  id,
  place = "top",
  openOnClick = true,
  children,
}: {
  readonly id: string;
  readonly place?: "top" | "bottom" | "bottom-start" | "bottom-end";
  readonly openOnClick?: boolean;
  readonly children: ReactNode;
}) {
  const touch = useIsTouchDevice();
  return (
    <BodyPortalTooltip
      id={id}
      place={place}
      opacity={1}
      clickable
      openEvents={{ mouseenter: !touch, focus: true, click: openOnClick }}
      closeEvents={{ mouseleave: !touch, blur: true, click: !openOnClick }}
      globalCloseEvents={{
        escape: true,
        clickOutsideAnchor: true,
        resize: true,
        scroll: true,
      }}
      style={{
        ...TOOLTIP_STYLES,
        pointerEvents: "auto",
        maxWidth: "min(20rem, calc(100vw - 1.5rem))",
      }}
    >
      {children}
    </BodyPortalTooltip>
  );
}
