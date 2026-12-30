import type { MouseEvent } from "react";

const INTERACTIVE_DESCENDANTS =
  "a, button, input, label, select, textarea, summary, audio[controls], video[controls], [contenteditable=true], [role=button], [role=link], [role=slider], [role=menuitem], [tabindex='0']";

// Cards delegate clicks on their background, not on inline actions or portals.
export function isDropCardSurfaceClick({
  currentTarget,
  target,
  defaultPrevented,
}: MouseEvent<HTMLDivElement>): boolean {
  if (
    defaultPrevented ||
    !(target instanceof Element) ||
    !currentTarget.contains(target)
  ) {
    return false;
  }

  const control = target.closest(INTERACTIVE_DESCENDANTS);
  if (control && control !== currentTarget && currentTarget.contains(control)) {
    return false;
  }

  const selection = globalThis.getSelection();
  return (
    !selection ||
    selection.isCollapsed ||
    !(
      currentTarget.contains(selection.anchorNode) ||
      currentTarget.contains(selection.focusNode)
    )
  );
}
