"use client";

import {
  type FocusEvent,
  type KeyboardEvent,
  useId,
  useRef,
  useState,
} from "react";
import { useClickAway } from "react-use";

function nextResult(
  event: KeyboardEvent<HTMLDivElement>,
  input: HTMLInputElement,
  resultsId: string
) {
  const results = input.ownerDocument.getElementById(resultsId);
  const buttons =
    results?.querySelectorAll<HTMLButtonElement>("button:enabled");
  if (buttons === undefined || buttons.length === 0) return null;

  const movingDown = event.key === "ArrowDown";
  if (event.target === input) {
    return buttons[movingDown ? 0 : buttons.length - 1];
  }

  // A clear button can share the same wrapper without being a search result.
  const resultsInOrder: readonly EventTarget[] = Array.from(buttons);
  const index = resultsInOrder.indexOf(event.target);
  if (index < 0) return null;
  return buttons[index + (movingDown ? 1 : -1)] ?? input;
}

/** Results are ordinary buttons. Preserve native Tab, Enter and Space. */
export function useSearchDisclosure() {
  const inputId = useId();
  const resultsId = `${inputId}-results`;
  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  useClickAway(wrapperRef, () => setIsOpen(false));

  const openResults = () => setIsOpen(true);
  const dismissResults = () => {
    // Focusing the input fires onFocus synchronously. Close after it runs.
    inputRef.current?.focus();
    setIsOpen(false);
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Node && !event.currentTarget.contains(next)) {
      setIsOpen(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;

    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      dismissResults();
      return;
    }

    if (
      !inputRef.current ||
      (event.key !== "ArrowDown" && event.key !== "ArrowUp") ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    ) {
      return;
    }

    if (!isOpen) {
      if (event.target === inputRef.current) {
        event.preventDefault();
        openResults();
      }
      return;
    }

    const next = nextResult(event, inputRef.current, resultsId);
    if (next) {
      event.preventDefault();
      next.focus();
    }
  };

  return {
    inputId,
    resultsId,
    inputRef,
    wrapperProps: { ref: wrapperRef, onBlur, onKeyDown },
    isOpen,
    openResults,
    dismissResults,
  };
}
