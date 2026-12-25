"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
} from "react";
import { FOCUS_RING } from "@/components/museum/catalogue/styles";
import type { SquiggleParams } from "@/lib/museum/squiggle/script";
import { drawExplorer, paintBand, paintGuides } from "./explorerDraw";
import type { Layers } from "./stepModel";

/** Device pixels per CSS pixel, whole as p5 takes them, at most 3. */
function pixelDensity(): number {
  return Math.min(3, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
}

export interface LiveState {
  readonly moving: boolean;
  readonly speed: number;
  readonly backgroundIndex: number;
}

/**
 * The explorer's drawing at 3:2 and the width of its column, crisp at the
 * screen's pixel density. It redraws at once when anything it shows
 * changes. With `live`, it behaves as the script does: a click starts or
 * stops the colour (unless the visitor prefers reduced motion; the buttons
 * beside it still do), the up and down arrow keys change the speed, and the
 * space bar changes the ground. It moves only while `moving` is true.
 */
export function ExplorerCanvas({
  params,
  layers,
  limit,
  labels,
  live,
  state,
  resetKey,
  label,
  describedBy,
  reducedMotion,
  onToggle,
  onSpeedKey,
  onGround,
}: Readonly<{
  params: SquiggleParams;
  layers: Layers;
  limit: number | null;
  /** Each control point's byte beside it, when they all fit. */
  labels: boolean;
  live: boolean;
  state: LiveState;
  /** A new value puts the running colour back to its start. */
  resetKey: string;
  label: string;
  describedBy?: string;
  reducedMotion: boolean;
  onToggle: () => void;
  onSpeedKey: (up: boolean, wholeStep: boolean) => void;
  onGround: () => void;
}>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const index = useRef(0);
  const speed = useRef(state.speed);

  // The running colour reads the latest speed on its next frame.
  useLayoutEffect(() => {
    speed.current = state.speed;
  }, [state.speed]);

  // Before the paint below, which runs after it in the same commit.
  useLayoutEffect(() => {
    index.current = 0;
  }, [resetKey]);

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const width = canvas.clientWidth;
    if (width <= 0) return;
    const density = pixelDensity();
    const pixelWidth = Math.round(width * density);
    const pixelHeight = Math.round(((width * 2) / 3) * density);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    const context = canvas.getContext("2d");
    if (context === null) return;
    const fontFamily = getComputedStyle(canvas).fontFamily || "sans-serif";
    drawExplorer(context, params, {
      width,
      pixelDensity: density,
      index: live ? index.current : 0,
      backgroundIndex: live ? state.backgroundIndex : 0,
      layers,
      limit,
      underlay: layers.points
        ? () => paintBand(context, params, width, fontFamily)
        : undefined,
    });
    if (layers.points || layers.curve) {
      paintGuides(context, params, {
        width,
        points: layers.points,
        curve: layers.curve,
        labels: labels && layers.points,
        fontFamily,
      });
    }
  }, [params, layers, limit, labels, live, state.backgroundIndex]);

  useLayoutEffect(() => {
    paint();
  }, [paint, resetKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    let width = canvas.clientWidth;
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth === width) return;
      width = canvas.clientWidth;
      paint();
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [paint]);

  useEffect(() => {
    if (!live || !state.moving) return;
    let frame = 0;
    const tick = () => {
      paint();
      // Line 105: after each frame, index moves on by speed.
      index.current += speed.current;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [live, state.moving, paint]);

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    if (!live) return;
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      onSpeedKey(event.key === "ArrowUp", event.shiftKey);
    } else if (event.key === " ") {
      event.preventDefault();
      onGround();
    }
  };

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      aria-describedby={live ? describedBy : undefined}
      tabIndex={live ? 0 : undefined}
      onKeyDown={onKeyDown}
      onClick={() => {
        if (!live) return;
        if (state.moving || !reducedMotion) onToggle();
      }}
      className={`tw-block tw-aspect-[3/2] tw-w-full tw-bg-white ${
        live ? `tw-cursor-pointer ${FOCUS_RING}` : ""
      }`}
    />
  );
}
