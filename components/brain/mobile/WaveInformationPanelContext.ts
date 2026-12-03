"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export const WAVE_NAME_EDIT_VIEW = "wave-name-edit";
export const WAVE_PICTURE_EDIT_VIEW = "wave-picture-edit";
export const WAVE_OPTIONS_VIEW = "wave-options";

/** Editors share the information sheet's surface, focus trap and Back history. */
export const WaveInformationPanelContext = createContext<{
  readonly isPhone?: boolean;
  readonly plainReadOnlyName?: boolean;
  readonly view: string;
  readonly contentId: string;
  readonly container: HTMLDivElement | null;
  readonly open: (
    view: string,
    title: string,
    retainDraftOnResize?: boolean
  ) => void;
  readonly back: () => void;
  readonly retainLayout?: (() => () => void) | undefined;
  readonly prepareNavigation?: (destination: string) => void;
} | null>(null);

export function useWaveInformationPanel(
  title: string,
  viewId?: string,
  presentation: "page" | "modal" | "phone-page" = "page"
) {
  const context = useContext(WaveInformationPanelContext);
  const generatedId = useId();
  const id = viewId ?? generatedId;
  const [standaloneOpen, setStandaloneOpen] = useState(false);
  // Keep an open editor on its original surface so resizing preserves its draft.
  let sheet = context;
  if (
    (presentation === "modal" && context?.isPhone) ||
    (presentation === "phone-page" &&
      context?.view !== id &&
      (!context?.isPhone || standaloneOpen))
  ) {
    sheet = null;
  }
  const isOpen = sheet ? sheet.view === id : standaloneOpen;
  const retainLayout = context?.retainLayout;
  useLayoutEffect(() => {
    return presentation === "modal" && isOpen ? retainLayout?.() : undefined;
  }, [isOpen, presentation, retainLayout]);
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);

  const open = useCallback(
    (trigger?: HTMLElement | null) => {
      opener.current =
        trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      if (!sheet) {
        setStandaloneOpen(true);
      } else if (presentation === "phone-page") {
        sheet.open(id, title, true);
      } else {
        sheet.open(id, title);
      }
    },
    [sheet, id, title, presentation]
  );
  const close = useCallback(() => {
    if (sheet) sheet.back();
    else setStandaloneOpen(false);
  }, [sheet]);

  useEffect(() => {
    const restoreFocus = wasOpen.current && !isOpen;
    wasOpen.current = isOpen;
    if (!restoreFocus) return;
    const trigger = opener.current;
    opener.current = null;
    const frame = requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  return {
    isOpen,
    open,
    close,
    isInSheet: sheet !== null,
    isPhone: context?.isPhone === true,
    container: sheet?.container,
    contentId: sheet?.contentId ?? id,
  };
}
