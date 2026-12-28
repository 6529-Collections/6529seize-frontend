/** Inert the sibling branches outside a non-portal modal, retaining existing locks. */
export function isolateModalBackground(
  panel: HTMLElement,
  backdrop?: Element | null
) {
  const changed: HTMLElement[] = [];
  let current = panel;
  while (current !== document.body && current.parentElement) {
    const parent = current.parentElement;
    for (const sibling of Array.from(parent.children)) {
      if (
        sibling instanceof HTMLElement &&
        sibling !== current &&
        sibling !== backdrop &&
        !sibling.hasAttribute("inert")
      ) {
        sibling.setAttribute("inert", "");
        changed.push(sibling);
      }
    }
    current = parent;
  }
  return () => {
    for (const element of changed) element.removeAttribute("inert");
  };
}
