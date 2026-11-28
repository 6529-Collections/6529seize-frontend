import type { ContextType, CSSProperties } from "react";
import type { LayoutContext } from "./LayoutContext";

type Layout = ContextType<typeof LayoutContext>;

const less = (
  value: CSSProperties["height"],
  px: number
): CSSProperties["height"] => {
  if (typeof value === "number") return value - px;
  // A length, not a keyword such as "auto" or "none".
  return typeof value === "string" && /\d/.test(value)
    ? `calc(${value} - ${px}px)`
    : value;
};

/**
 * The layout for the views below a notice `px` tall: each view's height and
 * max height, computed from the viewport, is that much shorter, so the view
 * still ends at the bottom of the screen.
 */
export function layoutBelowNotice(layout: Layout, px: number): Layout {
  if (Number.isNaN(px) || px <= 0) {
    return layout;
  }
  const next: Record<string, unknown> = { ...layout };
  for (const [key, value] of Object.entries(layout)) {
    if (key.endsWith("Style") && typeof value === "object" && value !== null) {
      const style = value as CSSProperties;
      next[key] = {
        ...style,
        height: less(style.height, px),
        maxHeight: less(style.maxHeight, px),
      };
    }
  }
  return next as unknown as Layout;
}
