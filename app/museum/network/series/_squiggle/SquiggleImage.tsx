"use client";
import {
  useMuseumLabel,
  type LabelText,
} from "@/components/museum/catalogue/MuseumLanguage";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useEffect, useRef } from "react";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import {
  drawSquiggle,
  squiggleParams,
  type SquiggleParams,
  type SquiggleStages,
} from "@/lib/museum/squiggle/script";

/** Device pixels per CSS pixel, as p5 takes them, kept to 2 for speed. */
function pixelDensity(): number {
  if (typeof window === "undefined") return 1;
  return Math.min(2, Math.max(1, Math.ceil(window.devicePixelRatio || 1)));
}

/*
 * The script draws at the size of its window, and what shows depends on that
 * size: the coloured discs drawn after each grey rib of a Ribbed line cover
 * all of it but a thin rim, and in a small window those rims are narrower
 * than a pixel and blend into the colour, so the line looks coloured where a
 * wide window shows grey ribs. So every picture is drawn first on one
 * reference canvas, 1,200 device pixels wide at 3:2, and then scaled down
 * into its own canvas. A Squiggle then looks the same in a grid, on a room
 * card and on its token's page. A picture wider than the reference is drawn
 * at its own size.
 */
const REFERENCE_WIDTH = 1200;
const REFERENCE_HEIGHT = 800;

/**
 * The reference canvas, then canvases of half its size, a quarter, and so on
 * down to 75 by 50. Scaling down by halves averages every pixel on the way,
 * where one large step would skip pixels and break up the fine lines.
 */
const ladder: HTMLCanvasElement[] = [];
const LAST_RUNG = 4;

function rung(level: number): CanvasRenderingContext2D | null {
  let canvas = ladder[level];
  if (canvas === undefined) {
    canvas = document.createElement("canvas");
    canvas.width = REFERENCE_WIDTH / 2 ** level;
    canvas.height = REFERENCE_HEIGHT / 2 ** level;
    ladder[level] = canvas;
  }
  const context = canvas.getContext("2d");
  if (context === null) return null;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  return context;
}

type PictureOptions = Readonly<{
  backgroundIndex: number;
  index: number;
  stages: SquiggleStages | undefined;
}>;

/**
 * Draws `params` into `target`, `pixelWidth` device pixels across, by way of
 * the reference canvas; false when a canvas has no 2D context.
 */
function drawScaled(
  target: CanvasRenderingContext2D,
  params: SquiggleParams,
  pixelWidth: number,
  pixelHeight: number,
  { backgroundIndex, index, stages }: PictureOptions
): boolean {
  const reference = rung(0);
  if (reference === null) return false;
  drawSquiggle(reference, params, {
    width: REFERENCE_WIDTH,
    pixelDensity: 1,
    backgroundIndex,
    index,
    ...(stages === undefined ? {} : { stages }),
  });
  let level = 0;
  while (
    level < LAST_RUNG &&
    REFERENCE_WIDTH / 2 ** (level + 1) >= pixelWidth
  ) {
    const half = rung(level + 1);
    const from = ladder[level];
    if (half === null || from === undefined) break;
    half.drawImage(from, 0, 0, half.canvas.width, half.canvas.height);
    level += 1;
  }
  const source = ladder[level];
  if (source === undefined) return false;
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = "high";
  target.drawImage(source, 0, 0, pixelWidth, pixelHeight);
  return true;
}

type Job = Readonly<{ run: () => void; element: Element }>;
const queue: Job[] = [];
let scheduled = false;

/** How far an element's box lies from the screen, in CSS pixels; 0 on it. */
function distanceFromScreen(element: Element): number {
  const box = element.getBoundingClientRect();
  if (box.bottom < 0) return -box.bottom;
  if (box.top > window.innerHeight) return box.top - window.innerHeight;
  return 0;
}

/**
 * Draws queued pictures a few at a time, about 10 ms per frame, so a grid
 * of hundreds fills in without freezing the page. Each frame takes the
 * pictures on the screen first, then the nearest, so the screen the visitor
 * is looking at fills in before the margin around it.
 */
function runQueue(): void {
  scheduled = false;
  const distance = new Map(
    queue.map((job) => [job, distanceFromScreen(job.element)])
  );
  queue.sort((a, b) => (distance.get(a) ?? 0) - (distance.get(b) ?? 0));
  const start = performance.now();
  while (queue.length > 0 && performance.now() - start < 10) {
    queue.shift()?.run();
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

interface SquiggleImageProps {
  readonly hash: string;
  /** What the picture shows, for screen readers. */
  readonly label: string | LabelText;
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
 * script, drawn at the reference size and scaled down. It never moves on its
 * own. Until it is drawn, a still "Drawing…" line sits on the white ground,
 * so a picture waiting its turn never looks like an empty work.
 */
export function SquiggleImage({
  hash,
  label: labelText,
  backgroundIndex = 0,
  colourOffset = 0,
  stages,
  lazy = false,
  className = "",
}: SquiggleImageProps) {
  const label = useMuseumLabel(labelText);
  const locale = useBrowserLocale();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markerRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return;
    const params = squiggleParams(hash);
    let cancelQueued: (() => void) | null = null;
    let drawnWidth = 0;
    let visible = !lazy;
    // Shown while the canvas holds no picture: before the first draw, and
    // again once a far-off picture has given back its memory.
    const mark = (waiting: boolean) => {
      if (markerRef.current !== null) {
        markerRef.current.style.display = waiting ? "" : "none";
      }
    };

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
      if (pixelWidth > REFERENCE_WIDTH) {
        drawSquiggle(context, params, {
          width,
          pixelDensity: density,
          backgroundIndex,
          index: colourOffset,
          ...(stages === undefined ? {} : { stages }),
        });
      } else if (
        !drawScaled(context, params, pixelWidth, pixelHeight, {
          backgroundIndex,
          index: colourOffset,
          stages,
        })
      ) {
        return;
      }
      drawnWidth = width;
      mark(false);
    };

    const request = () => {
      if (!visible) return;
      if (canvas.clientWidth === drawnWidth && drawnWidth > 0) return;
      cancelQueued?.();
      cancelQueued = enqueue({ run: draw, element: canvas });
    };

    const resize = new ResizeObserver(() => request());
    resize.observe(canvas);
    let intersect: IntersectionObserver | null = null;
    let release: IntersectionObserver | null = null;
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
      // Far from the screen, a picture gives back its canvas's memory, so a
      // long grid holds only the pictures near the screen; it draws again on
      // the way back.
      release = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) return;
          if (drawnWidth === 0) return;
          canvas.width = 0;
          canvas.height = 0;
          drawnWidth = 0;
          mark(true);
        },
        { rootMargin: "2000px 0px" }
      );
      release.observe(canvas);
    }
    drawnWidth = 0;
    request();
    return () => {
      resize.disconnect();
      intersect?.disconnect();
      release?.disconnect();
      cancelQueued?.();
    };
  }, [hash, backgroundIndex, colourOffset, stages, lazy]);

  return (
    <span className="tw-relative tw-block tw-w-full">
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={label}
        className={`tw-block tw-aspect-[3/2] tw-w-full tw-bg-white ${className}`}
      />
      <span
        ref={markerRef}
        aria-hidden="true"
        className="tw-pointer-events-none tw-absolute tw-inset-0 tw-flex tw-items-center tw-justify-center tw-text-xs tw-text-iron-400"
      >
        {t(locale, "museum.squiggle.image.drawing")}
      </span>
    </span>
  );
}
