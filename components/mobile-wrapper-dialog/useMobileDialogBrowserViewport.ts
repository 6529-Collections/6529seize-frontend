import { useCallback } from "react";
import { MOBILE_DIALOG_VIEWPORT_RESERVE } from "./mobileDialogSizing";

// Browser chrome can resize the viewport slightly without opening a keyboard.
const BROWSER_KEYBOARD_MIN_INSET = 100;

export function useMobileDialogBrowserViewport(enabled: boolean) {
  return useCallback(
    (container: HTMLDivElement | null) => {
      const viewport = globalThis.visualViewport;
      if (!enabled || !container || !viewport) return;

      // Native shells already own this inset. Browsers expose it through the
      // visual viewport when the software keyboard opens.
      const updateInset = () => {
        const isZoomed = viewport.scale > 1;
        const inset = isZoomed
          ? 0
          : Math.max(
              0,
              globalThis.innerHeight - viewport.height - viewport.offsetTop
            );
        if (isZoomed) {
          container.style.removeProperty(
            "--mobile-wrapper-dialog-available-height"
          );
        } else {
          container.style.setProperty(
            "--mobile-wrapper-dialog-available-height",
            `max(0px, calc(${viewport.height}px - ${MOBILE_DIALOG_VIEWPORT_RESERVE}))`
          );
        }
        container.style.setProperty(
          "--mobile-wrapper-dialog-keyboard-inset",
          `${inset}px`
        );
        container.dataset["mobileDialogKeyboardVisible"] = String(
          inset > BROWSER_KEYBOARD_MIN_INSET
        );
      };
      updateInset();
      viewport.addEventListener("resize", updateInset);
      viewport.addEventListener("scroll", updateInset, { passive: true });
      return () => {
        viewport.removeEventListener("resize", updateInset);
        viewport.removeEventListener("scroll", updateInset);
        container.style.removeProperty(
          "--mobile-wrapper-dialog-keyboard-inset"
        );
        container.style.removeProperty(
          "--mobile-wrapper-dialog-available-height"
        );
        delete container.dataset["mobileDialogKeyboardVisible"];
      };
    },
    [enabled]
  );
}
