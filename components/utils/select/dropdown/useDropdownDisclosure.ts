"use client";

import { useAndroidBackLayer } from "@/hooks/useAndroidBackLayer";
import {
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from "react";
import { useClickAway } from "react-use";

export function useDropdownDisclosure() {
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const optionsId = `${id}-options`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionsRef = useRef<HTMLUListElement>(null);

  const closeAndFocus = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };
  useClickAway(rootRef, () => setIsOpen(false));
  useAndroidBackLayer(isOpen, optionsRef, closeAndFocus);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!isOpen || event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    closeAndFocus();
  };

  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (
      event.relatedTarget &&
      !event.currentTarget.contains(event.relatedTarget)
    ) {
      setIsOpen(false);
    }
  };

  return {
    isOpen,
    setIsOpen,
    closeAndFocus,
    labelId,
    valueId,
    rootProps: { ref: rootRef, onKeyDown, onBlur },
    triggerProps: {
      ref: triggerRef,
      "aria-labelledby": `${labelId} ${valueId}`,
      "aria-expanded": isOpen,
      "aria-controls": isOpen ? optionsId : undefined,
    },
    optionsProps: {
      id: optionsId,
      ref: optionsRef,
      "aria-labelledby": labelId,
    },
  };
}
