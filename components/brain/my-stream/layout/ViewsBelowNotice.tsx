"use client";

import { useMemo, type ReactNode } from "react";
import { LayoutContext, useLayout } from "./LayoutContext";
import { layoutBelowNotice } from "./layoutBelowNotice";

/**
 * Gives the views inside it a layout whose viewport-based heights leave
 * room for a notice `height` tall above them. Only this component reads the
 * layout, so the page around it doesn't re-render when the layout changes.
 */
export default function ViewsBelowNotice({
  height,
  children,
}: {
  readonly height: number;
  readonly children: ReactNode;
}) {
  const layout = useLayout();
  const value = useMemo(
    () => layoutBelowNotice(layout, height),
    [layout, height]
  );
  return (
    <LayoutContext.Provider value={value}>{children}</LayoutContext.Provider>
  );
}
