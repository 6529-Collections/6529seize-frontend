"use client";

import { useEffect, useRef } from "react";
import {
  drawSquiggle,
  squiggleParams,
  type SquiggleStages,
} from "@/lib/museum/squiggle/script";

/** Device pixels per CSS pixel, as p5 takes them, kept to 2 for speed. */
function pixelDensity(): number {
  if (typeof window === "undefined") return 1;
  return Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
}

type Job = () => void;
const queue: Job[] = [];
let scheduled = false;

/**
 * Draws queued pictures a few at a time, about 10 ms per frame, so a grid
 * of hundreds fills in without freezing the page.
 */
function runQueue(): void {
  scheduled = false;
  const start = performance.now();
  while (queue.length > 0 && performance.now() - start < 10) {
    queue.shift()?.();
  }
  if (queue.length > 0) schedule();
}

function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(runQueue);
}

function enqueue(job: Job): () => void {
  queue.push(job);
  schedule();
  return () => {
    const at = queue.indexOf(job);
    if (at !== -1) queue.splice(at, 1);
  };
}

export interface SquiggleImageProps {
  readonly hash: string;
  /** What the picture shows, for screen readers. */
  readonly label: string;
  /** The script's background grey, by its index in the space-bar cycle. */
  readonly backgroundIndex?: number;
  /** How far the colour has run (the script's `index`). */
  readonly colourOffset?: number;
  readonly stages?: SquiggleStages;
  /** Draw only once the picture nears the screen (grids). */
  readonly lazy?: boolean;
  readonly className?: string;
}

/**
 * One Chromie Squiggle drawn in the browser from its hash, at 3:2 and the
 * width of its container, by the Museum's transcription of the on-chain
 * script. It never moves on its own.
 */
export function SquiggleImage({
  hash,
  label,
  backgroundIndex = 0,
  colourOffset = 0,
  stages,
  lazy = false,
  className = "",
}: SquiggleImageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const params = squiggleParams(hash);
    let cancelQueued: (() => void) | null = null;
    let drawnWidth = 0;
    let visible = !lazy;

    const draw = () => {
      const width = canvas.clientWidth;
      if (width <= 0) return;
      const density = pixelDensity();
      const pixelWidth = Math.round(width * density);
      const pixelHeight = Math.round(((width * 2) / 3) * density);
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      const context = canvas.getContext("2d");
      if (context === null) return;
      drawSquiggle(context, params, {
        width,
        pixelDensity: density,
        backgroundIndex,
        index: colourOffset,
        ...(stages === undefined ? {} : { stages }),
      });
      drawnWidth = width;
    };

    const request = () => {
      if (!visible) return;
      if (canvas.clientWidth === drawnWidth && drawnWidth > 0) return;
      cancelQueued?.();
      cancelQueued = enqueue(draw);
    };

    const resize = new ResizeObserver(() => request());
    resize.observe(canvas);
    let intersect: IntersectionObserver | null = null;
    if (lazy) {
      intersect = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          if (visible) request();
          else {
            cancelQueued?.();
            cancelQueued = null;
          }
        },
        { rootMargin: "400px 0px" }
      );
      intersect.observe(canvas);
    }
    drawnWidth = 0;
    request();
    return () => {
      resize.disconnect();
      intersect?.disconnect();
      cancelQueued?.();
    };
  }, [hash, backgroundIndex, colourOffset, stages, lazy]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={label}
      className={`tw-block tw-aspect-[3/2] tw-w-full tw-bg-white ${className}`}
    />
  );
}
