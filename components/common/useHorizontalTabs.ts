import { useState, type KeyboardEvent } from "react";

function moveFocus(event: KeyboardEvent<HTMLButtonElement>) {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  const { key, currentTarget } = event;
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;

  // The selected overflow tab on a phone sits outside the tablist with aria-owns.
  const row =
    currentTarget.closest("[data-wave-phone-tabs]") ??
    currentTarget.closest('[role="tablist"]');
  if (!row) return;
  const tabs = Array.from(
    row.querySelectorAll<HTMLButtonElement>(
      'button[role="tab"]:enabled:not([aria-disabled="true"])'
    )
  );
  const current = tabs.indexOf(currentTarget);
  if (current < 0) return;
  event.preventDefault();
  const step = key === "ArrowRight" ? 1 : -1;
  let next = (current + step + tabs.length) % tabs.length;
  if (key === "Home") next = 0;
  if (key === "End") next = tabs.length - 1;
  tabs[next]?.focus();
}

/** Arrows move without activating another section. Enter and Space use the button. */
export function useHorizontalTabs(
  options: readonly { readonly key: string }[],
  activeKey: string
) {
  const [focused, setFocused] = useState<string | null>(null);
  const selected = options.find((option) => option.key === activeKey);
  const tabStop =
    options.find((option) => option.key === focused) ?? selected ?? options[0];

  return (key: string, onIntent?: () => void) => ({
    tabIndex: tabStop?.key === key ? 0 : -1,
    onKeyDown: moveFocus,
    onFocus: () => {
      setFocused(key);
      onIntent?.();
    },
    onBlur: () => setFocused(null),
  });
}
