"use client";

import { useRef, useState } from "react";
import type LanguageSelector from "./LanguageSelector";
import { loadLanguageSelector } from "./loadLanguageSelector";
import {
  useLanguageControl,
  type LanguageSelectorProps,
} from "./useLanguageControl";

type LanguagePicker = typeof LanguageSelector;

// Keep the sidebar's button usable from hydration. Only the first activation
// needs to load the listbox, positioning and option rendering code.
export default function DeferredLanguageSelector(props: LanguageSelectorProps) {
  const [Picker, setPicker] = useState<LanguagePicker>();
  if (Picker) return <Picker {...props} openOnMount />;

  return (
    <InitialControl
      {...props}
      onReady={(Component) => {
        setPicker(() => Component);
      }}
    />
  );
}

function InitialControl({
  onReady,
  ...props
}: LanguageSelectorProps & {
  readonly onReady: (component: LanguagePicker) => void;
}) {
  const pending = useRef<symbol | null>(null);
  const [opening, setOpening] = useState<"pending" | "failed">();
  const { containerClass, triggerProps, content, status } = useLanguageControl(
    props,
    opening
  );

  function cancel() {
    pending.current = null;
    setOpening(undefined);
  }

  function open(button: HTMLButtonElement) {
    if (pending.current) return;
    button.focus({ preventScroll: true });
    const current = Symbol();
    pending.current = current;
    setOpening("pending");
    void loadLanguageSelector().then(
      ({ default: Component }) => {
        if (
          pending.current === current &&
          button.isConnected &&
          button.ownerDocument.activeElement === button
        ) {
          onReady(Component);
        }
      },
      () => {
        if (pending.current === current) {
          pending.current = null;
          setOpening("failed");
        }
      }
    );
  }

  return (
    <div className={containerClass}>
      <button
        {...triggerProps}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={false}
        aria-busy={opening === "pending"}
        disabled={props.disabled}
        onClick={(event) => {
          open(event.currentTarget);
        }}
        onBlur={cancel}
        onKeyDown={(event) => {
          if (event.key === "Escape" && pending.current) {
            event.preventDefault();
            event.stopPropagation();
            cancel();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            open(event.currentTarget);
          }
        }}
      >
        {content}
      </button>
      {status}
    </div>
  );
}
