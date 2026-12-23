"use client";
import {
  ArrowsPointingInIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { formatInteger } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-catalogue";
import type { CatalogueImage } from "@/lib/museum/catalogue/types";
import { FOCUS_RING, QUIET_BUTTON, SCROLL_AREA } from "./styles";
import { useVerifiedImage } from "./verifiedImage";

const MIN_SCALE = 1;
const MAX_SCALE = 8;
const STEP = 1.5;
const PAN_STEP = 48;

// Keep four touch targets and the enlarged percentage in one row at 320px.
const ICON_BUTTON = `${QUIET_BUTTON} !tw-min-h-[44px] tw-w-[44px] tw-shrink-0 !tw-px-0`;
const ICON = "tw-size-5 tw-max-h-[28px] tw-max-w-[28px] tw-shrink-0";

interface View {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
}

const FIT: View = { scale: 1, x: 0, y: 0 };

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** Keeps the zoomed image over the stage: no panning past its edges. */
function clampView(view: View, width: number, height: number): View {
  if (view.scale <= MIN_SCALE) return FIT;
  const maxX = (width * (view.scale - 1)) / 2;
  const maxY = (height * (view.scale - 1)) / 2;
  return {
    scale: view.scale,
    x: Math.min(maxX, Math.max(-maxX, view.x)),
    y: Math.min(maxY, Math.max(-maxY, view.y)),
  };
}

/**
 * Zooms to `scale` keeping the point (`px`, `py`), measured from the
 * stage's centre, where it is on screen.
 */
function zoomAt(view: View, scale: number, px: number, py: number): View {
  const next = clampScale(scale);
  const ratio = next / view.scale;
  return {
    scale: next,
    x: px - (px - view.x) * ratio,
    y: py - (py - view.y) * ratio,
  };
}

function stageCursor(scale: number, dragging: boolean): string {
  if (scale <= MIN_SCALE) return "tw-cursor-zoom-in";
  return dragging ? "tw-cursor-grabbing" : "tw-cursor-grab";
}

function distance(
  a: { x: number; y: number },
  b: { x: number; y: number }
): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * The work full screen, in a modal dialog: zoom with the buttons, the wheel,
 * a pinch or the keyboard (+, −, 0), pan by dragging or with the arrow keys
 * when zoomed. Escape closes it; the caller puts focus back on its trigger.
 * It shows the largest verified derivative once checked, the page's own
 * verified image until then.
 */
export function ArtworkZoomDialog({
  image,
  caption,
  copyright = null,
  previewUrl,
  previewWidth,
  onClose,
}: Readonly<{
  image: CatalogueImage;
  caption: string;
  /** The work's copyright line, in smaller type under the caption. */
  copyright?: string | null;
  previewUrl: string;
  previewWidth: number;
  onClose: () => void;
}>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const captionId = useId();
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [view, setView] = useState<View>(FIT);
  const [dragging, setDragging] = useState(false);
  const largest = image.derivatives.at(-1);
  const { state: full } = useVerifiedImage(image.derivatives, stage, {
    eager: true,
    minWidth: Number.POSITIVE_INFINITY,
  });
  const src =
    full.kind === "verified" && (largest?.width ?? 0) > previewWidth
      ? full.url
      : previewUrl;

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return undefined;
    if (typeof element.showModal === "function") {
      if (!element.open) element.showModal();
    } else {
      element.setAttribute("open", "");
    }
    // The caption can also receive focus. Open on the dismissal action.
    closeButton.current?.focus();
    return () => {
      if (typeof element.close === "function" && element.open) element.close();
    };
  }, []);

  const apply = useCallback((update: (current: View) => View) => {
    setView((current) => {
      const rect = stage.current?.getBoundingClientRect();
      const next = update(current);
      return rect === undefined
        ? next
        : clampView(next, rect.width, rect.height);
    });
  }, []);

  /** A point on screen, measured from the stage's centre. */
  const fromCentre = useCallback((clientX: number, clientY: number) => {
    const rect = stage.current?.getBoundingClientRect();
    if (rect === undefined) return { x: 0, y: 0 };
    return {
      x: clientX - rect.left - rect.width / 2,
      y: clientY - rect.top - rect.height / 2,
    };
  }, []);

  // The wheel needs a non-passive listener to keep the page from scrolling.
  useEffect(() => {
    const element = stage.current;
    if (element === null) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = fromCentre(event.clientX, event.clientY);
      const factor = Math.exp(-event.deltaY * 0.0025);
      apply((current) =>
        zoomAt(current, current.scale * factor, point.x, point.y)
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [apply, fromCentre]);

  const zoomBy = (factor: number) =>
    apply((current) => zoomAt(current, current.scale * factor, 0, 0));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
    setDragging(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const known = pointers.current;
    const previous = known.get(event.pointerId);
    if (previous === undefined) return;
    const current = { x: event.clientX, y: event.clientY };
    if (known.size === 1) {
      apply((value) =>
        value.scale <= MIN_SCALE
          ? value
          : {
              ...value,
              x: value.x + current.x - previous.x,
              y: value.y + current.y - previous.y,
            }
      );
    } else if (known.size === 2) {
      const other = [...known.entries()].find(
        ([id]) => id !== event.pointerId
      )?.[1];
      if (other !== undefined) {
        const before = distance(previous, other);
        const after = distance(current, other);
        if (before > 0) {
          const middle = fromCentre(
            (current.x + other.x) / 2,
            (current.y + other.y) / 2
          );
          apply((value) =>
            zoomAt(value, value.scale * (after / before), middle.x, middle.y)
          );
        }
      }
    }
    known.set(event.pointerId, current);
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) setDragging(false);
  };

  const onDoubleClick = (event: { clientX: number; clientY: number }) => {
    const point = fromCentre(event.clientX, event.clientY);
    apply((current) =>
      current.scale > MIN_SCALE ? FIT : zoomAt(current, 2.5, point.x, point.y)
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const pan = (dx: number, dy: number) =>
      apply((current) => ({
        ...current,
        x: current.x + dx,
        y: current.y + dy,
      }));
    const actions: Record<string, () => void> = {
      "+": () => zoomBy(STEP),
      "=": () => zoomBy(STEP),
      "-": () => zoomBy(1 / STEP),
      _: () => zoomBy(1 / STEP),
      "0": () => setView(FIT),
      ArrowLeft: () => pan(PAN_STEP, 0),
      ArrowRight: () => pan(-PAN_STEP, 0),
      ArrowUp: () => pan(0, PAN_STEP),
      ArrowDown: () => pan(0, -PAN_STEP),
    };
    const action = actions[event.key];
    if (action === undefined) return;
    event.preventDefault();
    action();
  };

  return (
    <dialog
      ref={dialog}
      aria-label={t(DEFAULT_LOCALE, "museum.catalogue.shell.viewer.dialog", {
        caption,
      })}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="tailwind-scope tw-fixed tw-inset-0 tw-m-0 tw-flex tw-h-dvh tw-max-h-none tw-w-full tw-max-w-none tw-flex-col tw-border-0 tw-bg-black tw-p-0 tw-text-iron-100 backdrop:tw-bg-black"
    >
      <div className="tw-flex tw-shrink-0 tw-flex-wrap tw-items-center tw-justify-between tw-gap-[8px] tw-border-x-0 tw-border-b tw-border-t-0 tw-border-solid tw-border-iron-800 tw-p-[8px] sm:tw-px-[12px]">
        {/* A text-relative basis moves controls below a crowded caption.
            Scroll only the credits, keeping the artwork and controls in view. */}
        <div
          role="region"
          aria-labelledby={captionId}
          tabIndex={0}
          className={`tw-max-h-[28dvh] tw-min-w-0 tw-flex-[1_1_24rem] tw-overflow-y-auto tw-overscroll-contain [overflow-wrap:anywhere] ${SCROLL_AREA} ${FOCUS_RING}`}
        >
          <p
            id={captionId}
            className="tw-m-0 tw-text-sm tw-leading-5 tw-text-iron-300"
          >
            {caption}
          </p>
          {copyright === null || copyright === "" ? null : (
            <p className="tw-m-0 tw-mt-0.5 tw-text-xs tw-leading-5 tw-text-iron-400">
              {copyright}
            </p>
          )}
        </div>
        <div className="tw-ml-auto tw-flex tw-w-full tw-min-w-0 tw-max-w-full tw-items-center tw-gap-[4px] sm:tw-w-auto sm:tw-gap-[8px]">
          <button
            type="button"
            onClick={() => zoomBy(1 / STEP)}
            disabled={view.scale <= MIN_SCALE}
            aria-label={t(
              DEFAULT_LOCALE,
              "museum.catalogue.shell.viewer.zoomOut"
            )}
            className={ICON_BUTTON}
          >
            <MagnifyingGlassMinusIcon aria-hidden="true" className={ICON} />
          </button>
          <output
            aria-live="polite"
            className="tw-min-w-0 tw-flex-1 tw-text-center tw-text-sm tw-tabular-nums tw-text-iron-300 [overflow-wrap:anywhere] sm:tw-min-w-[3.5rem] sm:tw-flex-none"
          >
            {t(DEFAULT_LOCALE, "museum.catalogue.shell.viewer.zoomLevel", {
              percent: formatInteger(
                DEFAULT_LOCALE,
                Math.round(view.scale * 100)
              ),
            })}
          </output>
          <button
            type="button"
            onClick={() => zoomBy(STEP)}
            disabled={view.scale >= MAX_SCALE}
            aria-label={t(
              DEFAULT_LOCALE,
              "museum.catalogue.shell.viewer.zoomIn"
            )}
            className={ICON_BUTTON}
          >
            <MagnifyingGlassPlusIcon aria-hidden="true" className={ICON} />
          </button>
          <button
            type="button"
            onClick={() => setView(FIT)}
            disabled={view.scale <= MIN_SCALE}
            aria-label={t(
              DEFAULT_LOCALE,
              "museum.catalogue.shell.viewer.reset"
            )}
            className={ICON_BUTTON}
          >
            <ArrowsPointingInIcon aria-hidden="true" className={ICON} />
          </button>
          <button
            type="button"
            ref={closeButton}
            onClick={onClose}
            className={`${QUIET_BUTTON} !tw-min-h-[44px] tw-w-[44px] tw-min-w-0 tw-shrink-0 !tw-px-0 sm:tw-w-auto sm:tw-shrink sm:!tw-px-[12px]`}
          >
            <XMarkIcon aria-hidden="true" className={ICON} />
            <span className="tw-sr-only sm:tw-not-sr-only sm:tw-min-w-0 sm:[overflow-wrap:anywhere]">
              {t(DEFAULT_LOCALE, "museum.catalogue.shell.viewer.close")}
            </span>
          </button>
        </div>
      </div>
      <div
        ref={stage}
        role="group"
        tabIndex={0}
        aria-label={t(DEFAULT_LOCALE, "museum.catalogue.shell.viewer.stage")}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onDoubleClick={onDoubleClick}
        className={`tw-relative tw-min-h-0 tw-flex-1 tw-touch-none tw-select-none tw-overflow-hidden focus-visible:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-inset focus-visible:tw-ring-primary-400 ${stageCursor(view.scale, dragging)}`}
      >
        <div
          className={`tw-absolute tw-inset-0 tw-origin-center ${dragging ? "" : "motion-safe:tw-transition-transform motion-safe:tw-duration-150 motion-safe:tw-ease-out"}`}
          style={{
            transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`,
          }}
        >
          {/* A verified blob URL: next/image cannot load object URLs. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={image.altText}
            draggable={false}
            className="tw-h-full tw-w-full tw-object-contain"
          />
        </div>
      </div>
    </dialog>
  );
}
