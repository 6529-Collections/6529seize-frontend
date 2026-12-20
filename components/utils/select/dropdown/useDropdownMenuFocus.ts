import {
  useId,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
} from "react";

type Edge = "first" | "last";

function getItems(menuId: string) {
  const menu = document.getElementById(menuId);
  return Array.from(
    menu?.querySelectorAll<HTMLButtonElement>(
      'button[role="menuitem"]:not(:disabled)'
    ) ?? []
  );
}

function focusEdge(menuId: string, edge: Edge) {
  const items = getItems(menuId);
  const item = edge === "first" ? items[0] : items.at(-1);
  item?.focus();
}

function nextItem(key: string, current: number, length: number) {
  switch (key) {
    case "ArrowDown":
      return (current + 1) % length;
    case "ArrowUp":
      return (current + length - 1) % length;
    case "Home":
      return 0;
    case "End":
      return length - 1;
    default:
      return undefined;
  }
}

export function useDropdownMenuFocus({
  isOpen,
  isMobile,
  setOpen,
  hasItemChildren,
}: {
  readonly isOpen: boolean;
  readonly isMobile: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly hasItemChildren: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const triggerId = useId();
  const menuId = useId();
  const pendingFocus = useRef<Edge | null>(null);

  useLayoutEffect(() => {
    const edge = pendingFocus.current;
    pendingFocus.current = null;
    if (isOpen && !isMobile && edge) focusEdge(menuId, edge);
  }, [isOpen, isMobile, menuId]);

  function close() {
    setOpen(false);
    if (document.getElementById(menuId)?.contains(document.activeElement)) {
      buttonRef.current?.focus();
    }
  }

  function onTriggerClick(event: MouseEvent<HTMLButtonElement>) {
    if (!isOpen && !isMobile && event.detail === 0) {
      pendingFocus.current = "first";
    }
    setOpen(!isOpen);
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (isMobile || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const edge = event.key === "ArrowDown" ? "first" : "last";
    if (isOpen) {
      focusEdge(menuId, edge);
    } else {
      pendingFocus.current = edge;
      setOpen(true);
    }
  }

  function onItemKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.target !== event.currentTarget) return;
    if (event.key === "Tab") {
      // Leave nested controls reachable. Otherwise resume native tab order
      // from the trigger, since the menu is portaled to the end of body.
      if (!hasItemChildren) close();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const items = getItems(menuId);
    const index = items.indexOf(event.currentTarget);
    if (index < 0) return;
    const next = nextItem(event.key, index, items.length);
    if (next === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    items[next]?.focus();
  }

  return {
    buttonRef,
    triggerId,
    menuId,
    close,
    onTriggerClick,
    onTriggerKeyDown,
    onItemKeyDown,
  };
}
