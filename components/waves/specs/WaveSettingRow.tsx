"use client";

import PencilIcon, {
  PencilIconSize,
} from "@/components/utils/icons/PencilIcon";
import { Cog6ToothIcon } from "@heroicons/react/24/outline";
import { AnimatePresence } from "framer-motion";
import { isTouchFirstEnvironment } from "@/helpers/touch-first.helpers";
import { FocusTrap } from "focus-trap-react";
import type { ReactNode } from "react";
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import MobileWrapperDialog from "@/components/mobile-wrapper-dialog/MobileWrapperDialog";
import {
  useWaveInformationPanel,
  WaveInformationPanelContext,
} from "@/components/brain/mobile/WaveInformationPanelContext";
import { WaveSettingEditorContext } from "./WaveSettingEditorContext";
import {
  MobilePageContext,
  MobilePageDraft,
} from "@/components/mobile-navigation/MobilePageContext";
import MobileNavigationView from "@/components/mobile-navigation/MobileNavigationView";
import IconButton from "@/components/utils/button/IconButton";

interface WaveSettingRowProps {
  readonly canEdit: boolean;
  readonly dirty?: boolean;
  readonly busy?: boolean;
  readonly editIcon?: "gear" | "pencil" | undefined;
  readonly editLabel: string;
  readonly label: string;
  readonly fullHeightSheetOnPhone?: boolean;
  readonly phoneLabelClassName?: string | undefined;
  readonly onOpen: () => void;
  readonly renderEditor: (controls: {
    readonly closeEditor: () => void;
  }) => ReactNode;
  readonly showContentDivider?: boolean | undefined;
  readonly valueLabel: ReactNode;
  readonly variant?: "content" | "row" | undefined;
}

const VIEWPORT_PADDING_PX = 16;
const POPOVER_GAP_PX = 8;
const POPOVER_WIDTH_PX = 256;

const shouldUseBottomSheet = () => {
  if (typeof globalThis.matchMedia !== "function") {
    return false;
  }

  // Small viewports or touch-first devices get the sheet; hybrid touch
  // laptops (fine pointer/hover available) keep the desktop popover.
  return (
    globalThis.matchMedia("(max-width: 767px)").matches ||
    isTouchFirstEnvironment()
  );
};

const isInsideElement = (
  element: HTMLElement | null,
  target: EventTarget | null
) => {
  if (!element || typeof globalThis.Node === "undefined") {
    return false;
  }

  return target instanceof globalThis.Node && element.contains(target);
};

export default function WaveSettingRow({
  canEdit,
  dirty = false,
  busy = false,
  editIcon = "pencil",
  editLabel,
  label,
  fullHeightSheetOnPhone = false,
  phoneLabelClassName,
  onOpen,
  renderEditor,
  showContentDivider = true,
  valueLabel,
  variant = "row",
}: WaveSettingRowProps) {
  const editorId = useId();
  const informationPanel = useContext(WaveInformationPanelContext);
  const mobilePage = useContext(MobilePageContext);
  const isInPhoneDetails =
    informationPanel?.isPhone === true && mobilePage?.springMotion === true;
  const panel = useWaveInformationPanel(
    editLabel,
    undefined,
    isInPhoneDetails ? "modal" : "page"
  );
  const { isOpen: isEditorOpen, close: closeEditor, open: openPanel } = panel;
  const opensOverInformation = isInPhoneDetails && !panel.isInSheet;
  const isPhoneEditor = panel.isPhone;
  const [retainCompactEditor, setRetainCompactEditor] = useState(false);
  const isEditorMounted = isEditorOpen || retainCompactEditor;
  const [useBottomSheet, setUseBottomSheet] = useState(() =>
    shouldUseBottomSheet()
  );
  const useSheetSurface = useBottomSheet || opensOverInformation;
  const [popoverPosition, setPopoverPosition] = useState<{
    readonly left: number;
    readonly top: number;
  } | null>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isEditorOpen || useSheetSurface || panel.isInSheet) {
      return;
    }

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (
        isInsideElement(editorRef.current, event.target) ||
        isInsideElement(editButtonRef.current, event.target)
      ) {
        return;
      }

      closeEditor();
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeEditor();
      }
    };

    globalThis.document.addEventListener("mousedown", handlePointerDown);
    globalThis.document.addEventListener("touchstart", handlePointerDown, {
      passive: true,
    });
    globalThis.document.addEventListener("keydown", handleKeyDown);

    return () => {
      globalThis.document.removeEventListener("mousedown", handlePointerDown);
      globalThis.document.removeEventListener("touchstart", handlePointerDown);
      globalThis.document.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeEditor, isEditorOpen, useSheetSurface, panel.isInSheet]);

  const openEditor = useCallback(() => {
    onOpen();
    setPopoverPosition(null);
    if (opensOverInformation && !fullHeightSheetOnPhone) {
      setRetainCompactEditor(true);
    }
    openPanel(editButtonRef.current);
  }, [fullHeightSheetOnPhone, onOpen, openPanel, opensOverInformation]);

  const toggleEditor = () => {
    if (isEditorOpen) {
      closeEditor();
      return;
    }

    openEditor();
  };

  const updatePopoverPosition = useCallback(() => {
    if (!isEditorOpen || useSheetSurface || panel.isInSheet) {
      return;
    }

    const button = editButtonRef.current;
    const editor = editorRef.current;
    if (!button || !editor) {
      return;
    }

    const buttonRect = button.getBoundingClientRect();
    const editorWidth = editor.offsetWidth || POPOVER_WIDTH_PX;
    const editorHeight = editor.offsetHeight;
    const viewportWidth =
      globalThis.innerWidth ||
      globalThis.document.documentElement.clientWidth ||
      POPOVER_WIDTH_PX + VIEWPORT_PADDING_PX * 2;
    const viewportHeight =
      globalThis.innerHeight ||
      globalThis.document.documentElement.clientHeight ||
      editorHeight + VIEWPORT_PADDING_PX * 2;

    const maxLeft = Math.max(
      VIEWPORT_PADDING_PX,
      viewportWidth - VIEWPORT_PADDING_PX - editorWidth
    );
    const left = Math.min(
      Math.max(buttonRect.right - editorWidth, VIEWPORT_PADDING_PX),
      maxLeft
    );

    const availableAbove = buttonRect.top - VIEWPORT_PADDING_PX;
    const availableBelow =
      viewportHeight - buttonRect.bottom - VIEWPORT_PADDING_PX;
    const shouldOpenAbove =
      editorHeight > 0 &&
      availableBelow < editorHeight + POPOVER_GAP_PX &&
      availableAbove > availableBelow;
    const unclampedTop = shouldOpenAbove
      ? buttonRect.top - editorHeight - POPOVER_GAP_PX
      : buttonRect.bottom + POPOVER_GAP_PX;
    const maxTop = Math.max(
      VIEWPORT_PADDING_PX,
      viewportHeight - VIEWPORT_PADDING_PX - editorHeight
    );
    const top = Math.min(Math.max(unclampedTop, VIEWPORT_PADDING_PX), maxTop);

    setPopoverPosition({ left, top });
  }, [isEditorOpen, useSheetSurface, panel.isInSheet]);

  useEffect(() => {
    const updateSurfaceMode = () => {
      setUseBottomSheet(shouldUseBottomSheet());
    };

    globalThis.addEventListener("resize", updateSurfaceMode);

    return () => {
      globalThis.removeEventListener("resize", updateSurfaceMode);
    };
  }, []);

  useLayoutEffect(() => {
    updatePopoverPosition();
  }, [updatePopoverPosition]);

  useEffect(() => {
    if (!isEditorOpen || useSheetSurface || panel.isInSheet) {
      return;
    }

    globalThis.addEventListener("resize", updatePopoverPosition);
    globalThis.addEventListener("scroll", updatePopoverPosition, true);
    const observer = new ResizeObserver(updatePopoverPosition);
    if (editorRef.current) {
      observer.observe(editorRef.current);
    }

    return () => {
      globalThis.removeEventListener("resize", updatePopoverPosition);
      globalThis.removeEventListener("scroll", updatePopoverPosition, true);
      observer.disconnect();
    };
  }, [isEditorOpen, updatePopoverPosition, useSheetSurface, panel.isInSheet]);

  const editorForm = isEditorMounted ? (
    <WaveSettingEditorContext.Provider
      value={panel.isInSheet || useSheetSurface ? "sheet" : "popover"}
    >
      <MobilePageDraft
        dirty={isEditorOpen && dirty}
        busy={isEditorOpen && busy}
      >
        {renderEditor({ closeEditor })}
      </MobilePageDraft>
    </WaveSettingEditorContext.Provider>
  ) : null;
  const bottomSheetSurface = (
    <MobileWrapperDialog
      isOpen={isEditorOpen}
      title={editLabel}
      onClose={closeEditor}
      fitVisualViewport
    >
      <div id={editorId} className="tw-px-4">
        {editorForm}
      </div>
    </MobileWrapperDialog>
  );
  const popoverSurface = (
    <div
      className="tailwind-scope tw-fixed tw-z-[1200]"
      style={{
        left: popoverPosition?.left ?? 0,
        top: popoverPosition?.top ?? 0,
        visibility: popoverPosition ? "visible" : "hidden",
        width: POPOVER_WIDTH_PX,
      }}
    >
      <div
        id={editorId}
        ref={editorRef}
        role="dialog"
        aria-label={editLabel}
        tabIndex={-1}
        className="tw-max-h-[calc(100dvh-2rem)] tw-w-64 tw-overflow-y-auto tw-rounded-lg tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-3 tw-shadow-xl"
      >
        {editorForm}
      </div>
    </div>
  );
  let editorSurface: ReactNode = null;
  if (isEditorOpen && panel.isInSheet) {
    editorSurface =
      panel.container &&
      createPortal(
        <div className="tw-px-4">{editorForm}</div>,
        panel.container
      );
  } else if (opensOverInformation && fullHeightSheetOnPhone) {
    editorSurface = (
      <AnimatePresence>
        {isEditorOpen && (
          <MobileNavigationView
            onBack={closeEditor}
            title={editLabel}
            slideFromBottom
          >
            <div id={editorId} className="tw-px-4 tw-py-4">
              {editorForm}
            </div>
          </MobileNavigationView>
        )}
      </AnimatePresence>
    );
  } else if (opensOverInformation) {
    editorSurface = isEditorMounted ? (
      <MobileNavigationView
        isOpen={isEditorOpen}
        onBack={closeEditor}
        title={editLabel}
        presentation="form"
        formDragToClose
        onAfterLeave={() => {
          if (!isEditorOpen) setRetainCompactEditor(false);
        }}
      >
        <div id={editorId} className="tw-px-4 tw-pb-4">
          {editorForm}
        </div>
      </MobileNavigationView>
    ) : null;
  } else if (useBottomSheet) {
    editorSurface = bottomSheetSurface;
  } else if (isEditorOpen) {
    editorSurface = createPortal(
      <FocusTrap
        active={popoverPosition !== null}
        focusTrapOptions={{
          escapeDeactivates: false,
          clickOutsideDeactivates: true,
          fallbackFocus: () => editorRef.current!,
          setReturnFocus: () => editButtonRef.current ?? false,
        }}
      >
        {popoverSurface}
      </FocusTrap>,
      globalThis.document.body
    );
  }
  const rowGridClasses = canEdit
    ? "tw-grid-cols-[minmax(5.5rem,0.7fr)_minmax(0,1.3fr)_2.75rem] sm:tw-grid-cols-[minmax(5.5rem,0.7fr)_minmax(0,1.3fr)_1.75rem]"
    : "tw-grid-cols-[minmax(5.5rem,0.7fr)_minmax(0,1.3fr)]";
  const editIconContent =
    editIcon === "gear" ? (
      <Cog6ToothIcon aria-hidden="true" className="tw-size-5" />
    ) : (
      <PencilIcon size={PencilIconSize.SMALL} />
    );
  const editButton = canEdit ? (
    <IconButton
      ref={editButtonRef}
      type="button"
      layout="edit-setting"
      className={
        isPhoneEditor && variant === "content"
          ? "after:tw-absolute after:tw-inset-0 after:tw-content-['']"
          : undefined
      }
      aria-label={editLabel}
      aria-controls={panel.isInSheet ? panel.contentId : editorId}
      aria-expanded={isEditorOpen}
      aria-haspopup={panel.isInSheet ? undefined : "dialog"}
      title={editLabel}
      onClick={toggleEditor}
    >
      {editIconContent}
    </IconButton>
  ) : null;

  if (isPhoneEditor && canEdit && variant === "row")
    return (
      <>
        <button
          ref={editButtonRef}
          type="button"
          onClick={openEditor}
          aria-label={editLabel}
          aria-controls={panel.isInSheet ? panel.contentId : editorId}
          aria-expanded={isEditorOpen}
          aria-haspopup={panel.isInSheet ? undefined : "dialog"}
          className="tw-flex tw-min-h-12 tw-w-full tw-items-center tw-gap-3 tw-rounded-lg tw-border-0 tw-bg-transparent tw-px-2 tw-py-2 tw-text-left tw-text-sm focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400"
        >
          <span
            className={`tw-min-w-0 tw-flex-1 ${phoneLabelClassName ?? "tw-text-iron-300"}`}
          >
            {label}
          </span>
          <span className="tw-min-w-0 tw-break-words tw-text-right tw-font-medium tw-text-iron-50">
            {valueLabel}
          </span>
          <span className="tw-flex tw-shrink-0 tw-text-iron-500">
            {editIconContent}
          </span>
        </button>
        {editorSurface}
      </>
    );

  if (variant === "content") {
    return (
      <section className="tw-relative tw-px-4 tw-py-4 [&_a]:tw-relative [&_a]:tw-z-10">
        <div className="tailwind-scope tw-flex tw-min-h-7 tw-items-center tw-justify-between tw-gap-x-4">
          <h2 className="tw-mb-0 tw-text-[0.6875rem] tw-font-semibold tw-uppercase tw-leading-4 tw-tracking-[0.06em] tw-text-iron-400 sm:tw-tracking-[0.1em]">
            {label}
          </h2>
          {editButton}
        </div>
        <div
          className={`tw-mt-3 tw-min-w-0 tw-break-words tw-text-sm tw-font-medium tw-leading-5 tw-text-iron-100 ${
            showContentDivider
              ? "tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-white/5 tw-pt-3"
              : "tw-border-0"
          }`}
        >
          {valueLabel}
        </div>
        {editorSurface}
      </section>
    );
  }

  return (
    <div
      className={`tw-group tw-grid tw-min-h-9 tw-w-full ${rowGridClasses} tw-items-center tw-gap-x-2 tw-gap-y-1 tw-px-2 tw-py-1.5 tw-text-sm`}
    >
      <span className="tw-min-w-0 tw-py-0.5 tw-font-normal tw-leading-5 tw-text-iron-500">
        {label}
      </span>
      <span className="tw-min-w-0 tw-break-words tw-py-0.5 tw-text-right tw-font-medium tw-leading-5 tw-text-iron-50">
        {valueLabel}
      </span>
      {editButton}

      {editorSurface}
    </div>
  );
}
