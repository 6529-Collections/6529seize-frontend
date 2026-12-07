import {
  BACKGROUND_GREYS,
  controlPoints,
  curvePoint,
  hueStyle,
  type SquiggleContext,
  type SquiggleParams,
} from "@/lib/museum/squiggle/script";
import { curveSamples, placeLabels, type Layers } from "./stepModel";

/*
 * The explorer's drawing: one frame of the script's draw(), as the Museum's
 * transcription (`drawSquiggle` in lib/museum/squiggle/script.ts) makes it,
 * with three things added for the room. Discs, their colour and the ribs
 * can each be left out; the frame can stop after a number of positions, so
 * a visitor can watch the order the script draws in; and the control
 * points and the curve can be drawn over it. With every part on and no
 * limit it makes the same canvas calls as `drawSquiggle` (a test checks).
 */

/** p5.js 1.0.0 `map()`, unbounded. */
function p5map(
  n: number,
  start1: number,
  stop1: number,
  start2: number,
  stop2: number
): number {
  return ((n - start1) / (stop1 - start1)) * (stop2 - start2) + start2;
}

/** p5.js 1.0.0 grey in HSB mode (one number, brightness out of 255). */
function greyStyle(level: number): string {
  const value = Math.max(Math.min(level / 255, 1), 0);
  const channel = Math.round(value * 255);
  return `rgba(${channel},${channel},${channel},1)`;
}

/** `fill(hue, 255, 255, 20)`: the Fuzzy discs' colour, alpha 20 of 255. */
function translucentHueStyle(hue: number): string {
  return hueStyle(hue).replace(/,1\)$/u, `,${20 / 255})`);
}

/** The grey the discs take while the colour is switched off. */
const PLAIN_GREY = 128;

interface ExplorerDrawOptions {
  /** CSS pixels across; the height is two thirds of it. */
  readonly width: number;
  /** Device pixels per CSS pixel. */
  readonly pixelDensity?: number;
  /** The script's `index`: how far a moving Squiggle's colour has run. */
  readonly index?: number;
  /** Which grey of `BACKGROUND_GREYS` to paint first. */
  readonly backgroundIndex?: number;
  readonly layers: Pick<Layers, "discs" | "colour" | "ribs">;
  /** Positions to draw, in the script's order; null for all. */
  readonly limit?: number | null;
  /** Called after the script's translate(), before the first disc. */
  readonly underlay?: (() => void) | undefined;
}

/** p5's renderer state: the fill and stroke switches, and circle(). */
interface Pen {
  readonly fill: (style: string) => void;
  readonly stroke: (style: string) => void;
  readonly noFill: () => void;
  readonly noStroke: () => void;
  readonly circle: (x: number, y: number, d: number) => void;
}

function createPen(ctx: SquiggleContext): Pen {
  let doFill = true;
  let doStroke = true;
  return {
    fill: (style) => {
      doFill = true;
      ctx.fillStyle = style;
    },
    stroke: (style) => {
      doStroke = true;
      ctx.strokeStyle = style;
    },
    noFill: () => {
      doFill = false;
    },
    noStroke: () => {
      doStroke = false;
    },
    circle: (x, y, d) => {
      if (!doStroke && !doFill) return;
      const w = d < 0 ? Math.abs(d) : d;
      const h = w;
      const ex = x - w / 2;
      const ey = y - h / 2;
      const kappa = 0.5522847498,
        ox = (w / 2) * kappa,
        oy = (h / 2) * kappa,
        xe = ex + w,
        ye = ey + h,
        xm = ex + w / 2,
        ym = ey + h / 2;
      ctx.beginPath();
      ctx.moveTo(ex, ym);
      ctx.bezierCurveTo(ex, ym - oy, xm - ox, ey, xm, ey);
      ctx.bezierCurveTo(xm + ox, ey, xe, ym - oy, xe, ym);
      ctx.bezierCurveTo(xe, ym + oy, xm + ox, ye, xm, ye);
      ctx.bezierCurveTo(xm - ox, ye, ex, ym + oy, ex, ym);
      ctx.closePath();
      if (doFill) ctx.fill();
      if (doStroke) ctx.stroke();
    },
  };
}

/** The script's xorshift rnd(), seeded from the hash, and its reseeding. */
interface Random {
  readonly next: () => number;
  readonly reseed: () => void;
}

function createRandom(hash: string): Random {
  let seed = Number.parseInt(hash.slice(0, 16), 16);
  return {
    next: () => {
      seed ^= seed << 13;
      seed ^= seed >> 17;
      seed ^= seed << 5;
      return ((seed < 0 ? ~seed + 1 : seed) % 1000) / 1000;
    },
    reseed: () => {
      seed = Number.parseInt(hash.slice(0, 16), 16);
    },
  };
}

/** The script's `steps`: positions per segment. */
function stepCount(params: SquiggleParams): number {
  if (params.slinky) return 50;
  if (params.fuzzy) return 1000;
  return 200;
}

/** background(): the chosen grey over the whole canvas, fill kept. */
function paintBackground(
  ctx: SquiggleContext,
  width: number,
  height: number,
  pixelDensity: number,
  backgroundIndex: number
): void {
  const greyIndex =
    ((backgroundIndex % BACKGROUND_GREYS.length) + BACKGROUND_GREYS.length) %
    BACKGROUND_GREYS.length;
  const saved = ctx.fillStyle;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(pixelDensity, pixelDensity);
  ctx.fillStyle = greyStyle(BACKGROUND_GREYS[greyIndex]!);
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = saved;
}

/** What every position of one frame shares. */
interface Frame {
  readonly params: SquiggleParams;
  readonly layers: ExplorerDrawOptions["layers"];
  readonly pen: Pen;
  readonly random: Random;
  readonly height: number;
  readonly steps: number;
  readonly div: number;
  readonly index: number;
}

/** True at the first and the last-but-one position of a segment. */
function isEnd(i: number, steps: number): boolean {
  return i === 0 || i === steps - 1;
}

/** The hue at the frame's `color`th position. */
function hueAt(frame: Frame, color: number): number {
  const { startColor, reverse, spread } = frame.params;
  return reverse
    ? 255 - ((color / spread + startColor + frame.index) % 255)
    : (color / spread + startColor + frame.index) % 255;
}

/** A Fuzzy position: a translucent disc somewhere near the curve. */
function drawFuzzy(frame: Frame, px: number, py: number, hue: number): void {
  const { pen, height, layers, random } = frame;
  pen.noStroke();
  pen.fill(layers.colour ? translucentHueStyle(hue) : greyStyle(PLAIN_GREY));
  const fuzzX = px + p5map(random.next(), 0, 1, 0, height / 10);
  const fuzzY = py + p5map(random.next(), 0, 1, 0, height / 10);
  if (Math.hypot(fuzzX - px, fuzzY - py) < height / 11.5) {
    const d = p5map(random.next(), 0, 1, height / 160, height / 16);
    if (layers.discs) pen.circle(fuzzX, fuzzY, d);
  }
}

/** A Pipe's black ring, drawn under the Slinky disc. */
function drawPipeRing(frame: Frame, px: number, py: number, i: number): void {
  const { pen } = frame;
  if (isEnd(i, frame.steps)) {
    pen.fill(greyStyle(0));
  } else {
    pen.noFill();
  }
  pen.stroke(greyStyle(0));
  if (frame.layers.discs) pen.circle(px, py, frame.height / 7);
}

/** The disc's fill and stroke: Slinky rings, or plain filled discs. */
function setDiscStyle(frame: Frame, i: number, discStyle: string): void {
  const { pen } = frame;
  if (!frame.params.slinky) {
    pen.noStroke();
    pen.fill(discStyle);
    return;
  }
  if (isEnd(i, frame.steps)) {
    pen.fill(discStyle);
  } else {
    pen.noFill();
  }
  pen.stroke(discStyle);
}

/** The disc's diameter: Bold discs are larger. */
function discDiameter(frame: Frame): number {
  const { bold, slinky } = frame.params;
  return bold && !slinky ? frame.height / 5 : frame.height / 13;
}

/** True where a Segmented Squiggle draws a rib. */
function hasRib(frame: Frame, i: number): boolean {
  const { segmented, slinky, bold } = frame.params;
  if (!segmented || slinky || bold || !frame.layers.ribs) return false;
  return i % frame.div === 0 || isEnd(i, frame.steps);
}

/** Any other position: a Pipe's ring, the disc, then a rib. */
function drawSolid(
  frame: Frame,
  px: number,
  py: number,
  i: number,
  hue: number
): void {
  const { pen, params, layers, height } = frame;
  if (params.slinky && params.pipe) drawPipeRing(frame, px, py, i);
  const discStyle = layers.colour ? hueStyle(hue) : greyStyle(PLAIN_GREY);
  setDiscStyle(frame, i, discStyle);
  if (layers.discs) pen.circle(px, py, discDiameter(frame));
  if (hasRib(frame, i)) {
    pen.noStroke();
    pen.fill(greyStyle(params.bytes[25]!));
    pen.circle(px, py, height / 12);
  }
}

/** The script's draw(), one frame, with the room's switches. */
export function drawExplorer(
  ctx: SquiggleContext,
  params: SquiggleParams,
  options: ExplorerDrawOptions
): void {
  const width = options.width;
  const height = (width * 2) / 3;
  const pixelDensity = options.pixelDensity ?? 1;
  const limit = options.limit ?? null;
  const decPairs = params.bytes;
  const { segments, ht } = params;
  const wt = 2;
  const amp = 1;
  const random = createRandom(params.hash);
  const pen = createPen(ctx);

  // setup(): p5 defaults, then strokeWeight(height / 1200).
  ctx.lineCap = "round";
  ctx.fillStyle = "rgba(255,255,255,1)";
  ctx.strokeStyle = "rgba(0,0,0,1)";
  ctx.lineWidth = height / 1200;

  // draw(), one frame: p5 resets the matrix first.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(pixelDensity, pixelDensity);
  let color = 0;
  paintBackground(
    ctx,
    width,
    height,
    pixelDensity,
    options.backgroundIndex ?? 0
  );
  const div = Math.floor(p5map(Math.round(decPairs[24]!), 0, 230, 3, 20));
  const steps = stepCount(params);
  ctx.translate(width / 2 - width / wt / 2, height / 2);
  options.underlay?.();
  const frame: Frame = {
    params,
    layers: options.layers,
    pen,
    random,
    height,
    steps,
    div,
    index: options.index ?? 0,
  };
  const y = (j: number) =>
    p5map(decPairs[j]!, 0, 255, -height / ht, height / ht) * amp;
  let drawn = 0;
  for (let j = 0; j < segments - 2; j++) {
    for (let i = 0; i <= steps; i++) {
      if (limit !== null && drawn >= limit) return;
      drawn++;
      const t = i / steps;
      const px = curvePoint(
        (width / segments / wt) * j,
        (width / segments / wt) * (j + 1),
        (width / segments / wt) * (j + 2),
        (width / segments / wt) * (j + 3),
        t
      );
      const py = curvePoint(y(j), y(j + 1), y(j + 2), y(j + 3), t);
      const hue = hueAt(frame, color);
      if (params.fuzzy) drawFuzzy(frame, px, py, hue);
      else drawSolid(frame, px, py, i, hue);
      color++;
    }
    random.reseed();
  }
}

/** Iron greys, for the control points and the curve on the white ground. */
const BAND = "#CECFD4";
const LABEL = "#60606C";
const CURVE = "#37373E";
const DOT = "#26272B";
const GUIDE = "#848490";

/**
 * The dashed lines where bytes 0 and 255 put a point, labelled at the
 * left; drawn under the discs, in the script's translated coordinates.
 */
export function paintBand(
  ctx: CanvasRenderingContext2D,
  params: SquiggleParams,
  width: number,
  fontFamily: string
): void {
  const height = (width * 2) / 3;
  const points = controlPoints(params, width);
  const band = height / params.ht;
  const right = points[points.length - 1]!.x;
  ctx.save();
  ctx.strokeStyle = BAND;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  for (const y of [-band, band]) {
    ctx.beginPath();
    ctx.moveTo(-10, y);
    ctx.lineTo(right + 10, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.fillStyle = LABEL;
  ctx.font = `${width >= 560 ? 11 : 10}px ${fontFamily}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText("0", -16, -band);
  ctx.fillText("255", -16, band);
  ctx.restore();
}

/** The curve through the control points, sampled 24 times a segment. */
function paintCurve(
  ctx: CanvasRenderingContext2D,
  params: SquiggleParams,
  width: number
): void {
  const samples = curveSamples(params, width, 24);
  ctx.strokeStyle = CURVE;
  ctx.lineWidth = 1.5;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.setLineDash([]);
  ctx.beginPath();
  for (const [index, sample] of samples.entries()) {
    if (index === 0) ctx.moveTo(sample.x, sample.y);
    else ctx.lineTo(sample.x, sample.y);
  }
  ctx.stroke();
}

/** Each control point's byte beside it, when every label fits. */
function paintLabels(
  ctx: CanvasRenderingContext2D,
  points: ReturnType<typeof controlPoints>,
  radius: number,
  width: number,
  fontFamily: string
): void {
  const height = (width * 2) / 3;
  const fontSize = width >= 560 ? 11 : 10;
  ctx.font = `${fontSize}px ${fontFamily}`;
  const widths = points.map(
    (point) => ctx.measureText(String(point.byte)).width
  );
  const placements = placeLabels(points, widths, {
    height: fontSize,
    radius,
    gap: 3,
    padding: 1.5,
    bounds: {
      left: -width / 4 + 2,
      top: -height / 2 + 2,
      right: (width * 3) / 4 - 2,
      bottom: height / 2 - 2,
    },
  });
  if (placements === null) return;
  ctx.fillStyle = LABEL;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const [index, placement] of placements.entries()) {
    ctx.fillText(String(points[index]!.byte), placement.x, placement.top);
  }
}

/**
 * The curve and the control points over the drawing, in the script's
 * translated coordinates. Points 0 and the last are hollow: they only
 * steer the ends. With `labels`, each point gets its byte, when all fit.
 */
export function paintGuides(
  ctx: CanvasRenderingContext2D,
  params: SquiggleParams,
  options: {
    readonly width: number;
    readonly points: boolean;
    readonly curve: boolean;
    readonly labels: boolean;
    readonly fontFamily: string;
  }
): void {
  const { width } = options;
  ctx.save();
  if (options.curve) paintCurve(ctx, params, width);
  if (!options.points) {
    ctx.restore();
    return;
  }
  const points = controlPoints(params, width);
  const lastPoint = points.length - 1;
  const radius = Math.min(4, Math.max(2.5, width / 240));
  for (const [index, point] of points.entries()) {
    ctx.beginPath();
    ctx.arc(point.x, point.y, radius, 0, Math.PI * 2);
    if (index === 0 || index === lastPoint) {
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.strokeStyle = GUIDE;
      ctx.lineWidth = 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = DOT;
      ctx.fill();
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  if (options.labels) {
    paintLabels(ctx, points, radius, width, options.fontFamily);
  }
  ctx.restore();
}
