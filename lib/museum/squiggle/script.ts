/*
 * Chromie Squiggle, transcribed from the project 0 script stored on the
 * original Art Blocks contract (0x059edd72cd353df5106d2b9cc5ab83a52287ac3a,
 * `projectScriptByIndex(0, 0)`, 5,519 characters, p5.js 1.0.0).
 *
 * The Museum draws the explorer's pictures with this transcription, so ten
 * thousand Squiggles can be shown without loading p5.js ten thousand times.
 * It keeps the script's statements in the script's order, and the p5.js
 * 1.0.0 functions the script calls (`map`, `curvePoint`, `dist`, colour
 * parsing in HSB mode, `circle` drawn as four Bézier curves) are copied from
 * that release, so it makes the same canvas calls with the same numbers.
 * A token's own page runs the script itself.
 */

/** The 32 numbers, 0 to 255, the script reads from a token's hash. */
export function hashBytes(hash: string): number[] {
  const hex = hash.startsWith("0x") ? hash.slice(2) : hash;
  if (!/^[0-9a-fA-F]{64}$/u.test(hex)) {
    throw new Error(`not a 32-byte hash: ${hash}`);
  }
  const bytes: number[] = [];
  for (let j = 0; j < 32; j++) {
    bytes.push(Number.parseInt(hex.slice(j * 2, j * 2 + 2), 16));
  }
  return bytes;
}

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

/** p5.js 1.0.0 `curvePoint()` (Catmull-Rom, tightness 0). */
export function curvePoint(
  a: number,
  b: number,
  c: number,
  d: number,
  t: number
): number {
  const t3 = t * t * t,
    t2 = t * t,
    f1 = -0.5 * t3 + t2 - 0.5 * t,
    f2 = 1.5 * t3 - 2.5 * t2 + 1.0,
    f3 = -1.5 * t3 + 2.0 * t2 + 0.5 * t,
    f4 = 0.5 * t3 - 0.5 * t2;
  return a * f1 + b * f2 + c * f3 + d * f4;
}

/** The six kinds of line the script draws. */
export type SquiggleType =
  | "Normal"
  | "Ribbed"
  | "Bold"
  | "Slinky"
  | "Pipe"
  | "Fuzzy";

export const SQUIGGLE_TYPES: readonly SquiggleType[] = [
  "Normal",
  "Ribbed",
  "Bold",
  "Slinky",
  "Pipe",
  "Fuzzy",
];

/** Everything the script derives from a hash before it draws. */
export interface SquiggleParams {
  readonly hash: string;
  readonly bytes: readonly number[];
  /** decPairs[29]: the hue of the first disc, 0 to 255. */
  readonly startColor: number;
  /** decPairs[30] < 128: the hue runs backwards. */
  readonly reverse: boolean;
  /** decPairs[31] < 35. */
  readonly slinky: boolean;
  /** decPairs[22] < 32. */
  readonly pipe: boolean;
  /** decPairs[23] < 15. */
  readonly bold: boolean;
  /** decPairs[24] < 30: grey ribs (shown only on a plain line). */
  readonly segmented: boolean;
  /** pipe && !slinky. */
  readonly fuzzy: boolean;
  /** map(decPairs[26], 0, 255, 12, 20): not a whole number. */
  readonly segments: number;
  /** map(decPairs[27], 0, 255, 3, 4): the curve's height is height / ht. */
  readonly ht: number;
  /** 0.5 when decPairs[28] < 3, else map(decPairs[28], 0, 255, 5, 50). */
  readonly spread: number;
  /** floor(map(decPairs[24], 0, 230, 3, 20)): every div-th disc is a rib. */
  readonly div: number;
  /** Discs per span: 50 slinky, 1000 fuzzy, 200 otherwise. */
  readonly steps: number;
  /** Spans drawn: j runs while j < segments - 2. */
  readonly spans: number;
  /** decPairs[25]: the grey of the ribs. */
  readonly ribGrey: number;
  readonly type: SquiggleType;
}

/** `let steps = slinky ? 50 : fuzzy ? 1000 : 200;` */
function stepsPerSpan(slinky: boolean, fuzzy: boolean): number {
  if (slinky) return 50;
  return fuzzy ? 1000 : 200;
}

/** The script's top-level and `setup()` assignments, from a hash. */
export function squiggleParams(hash: string): SquiggleParams {
  const decPairs = hashBytes(hash);
  const startColor = decPairs[29]!;
  const reverse = decPairs[30]! < 128;
  const slinky = decPairs[31]! < 35;
  const pipe = decPairs[22]! < 32;
  const bold = decPairs[23]! < 15;
  const segmented = decPairs[24]! < 30;
  const fuzzy = pipe && !slinky;
  const segments = p5map(decPairs[26]!, 0, 255, 12, 20);
  const ht = p5map(decPairs[27]!, 0, 255, 3, 4);
  const spread = decPairs[28]! < 3 ? 0.5 : p5map(decPairs[28]!, 0, 255, 5, 50);
  const div = Math.floor(p5map(Math.round(decPairs[24]!), 0, 230, 3, 20));
  const steps = stepsPerSpan(slinky, fuzzy);
  let spans = 0;
  for (let j = 0; j < segments - 2; j++) spans++;
  let type: SquiggleType = "Normal";
  if (fuzzy) type = "Fuzzy";
  else if (slinky && pipe) type = "Pipe";
  else if (slinky) type = "Slinky";
  else if (bold) type = "Bold";
  else if (segmented) type = "Ribbed";
  return {
    hash,
    bytes: decPairs,
    startColor,
    reverse,
    slinky,
    pipe,
    bold,
    segmented,
    fuzzy,
    segments,
    ht,
    spread,
    div,
    steps,
    spans,
    ribGrey: decPairs[25]!,
    type,
  };
}

/** The script's `backgroundArray`: the greys the space bar steps through. */
export const BACKGROUND_GREYS: readonly number[] = [
  255, 225, 200, 175, 150, 125, 100, 75, 50, 25, 0, 25, 50, 75, 100, 125, 150,
  175, 200, 225,
];

/** p5.js 1.0.0 HSB (all maxes 255) to an `rgba()` fill or stroke style. */
function hsbStyle(h: number, s: number, b: number, a = 255): string {
  const clamp = (value: number) => Math.min(Math.max(value, 0), 1);
  const hsba = [clamp(h / 255), clamp(s / 255), clamp(b / 255), clamp(a / 255)];
  const hue = hsba[0]! * 6;
  const sat = hsba[1]!;
  const val = hsba[2]!;
  let rgba: number[];
  if (sat === 0) {
    rgba = [val, val, val, hsba[3]!];
  } else {
    const sector = Math.floor(hue);
    const tint1 = val * (1 - sat);
    const tint2 = val * (1 - sat * (hue - sector));
    const tint3 = val * (1 - sat * (1 + sector - hue));
    let red: number, green: number, blue: number;
    if (sector === 1) {
      red = tint2;
      green = val;
      blue = tint1;
    } else if (sector === 2) {
      red = tint1;
      green = val;
      blue = tint3;
    } else if (sector === 3) {
      red = tint1;
      green = tint2;
      blue = val;
    } else if (sector === 4) {
      red = tint3;
      green = tint1;
      blue = val;
    } else if (sector === 5) {
      red = val;
      green = tint1;
      blue = tint2;
    } else {
      red = val;
      green = tint3;
      blue = tint1;
    }
    rgba = [red, green, blue, hsba[3]!];
  }
  const [red8 = 0, green8 = 0, blue8 = 0] = rgba.map((level) =>
    Math.round(level * 255)
  );
  return `rgba(${red8},${green8},${blue8},${String(rgba[3])})`;
}

/** p5.js 1.0.0 grey in HSB mode (one number, brightness out of 255). */
function greyStyle(level: number): string {
  const value = Math.max(Math.min(level / 255, 1), 0);
  const channel = Math.round(value * 255);
  return `rgba(${channel},${channel},${channel},1)`;
}

/** The colour of a hue as the script fills it, `rgba()`. */
export function hueStyle(hue: number): string {
  return hsbStyle(hue, 255, 255);
}

/**
 * The part of a canvas 2D context the script's drawing reaches. A real
 * `CanvasRenderingContext2D` satisfies it; tests pass a recorder.
 */
export interface SquiggleContext {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  lineCap: CanvasLineCap;
  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ): void;
  scale(x: number, y: number): void;
  translate(x: number, y: number): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  beginPath(): void;
  moveTo(x: number, y: number): void;
  bezierCurveTo(
    cp1x: number,
    cp1y: number,
    cp2x: number,
    cp2y: number,
    x: number,
    y: number
  ): void;
  closePath(): void;
  fill(): void;
  stroke(): void;
}

/** Which parts of the drawing to make, for the step-by-step room. */
export interface SquiggleStages {
  /** The coloured discs (and, for Slinky and Pipe, their rings). */
  readonly discs: boolean;
  /** The grey ribs of a Ribbed line. */
  readonly ribs: boolean;
  /** Draw every disc this hue instead of the running colour (null: running). */
  readonly fixedHue: number | null;
  /** Draw every disc this grey (0 to 255) instead of a colour (null: colour). */
  readonly fixedGrey?: number | null;
  /** Draw only the first `limitSpans` spans (null: all). */
  readonly limitSpans: number | null;
}

const ALL_STAGES: SquiggleStages = {
  discs: true,
  ribs: true,
  fixedHue: null,
  limitSpans: null,
};

interface DrawOptions {
  /** CSS pixels across; the height is two thirds of it. */
  readonly width: number;
  /** Device pixels per CSS pixel (p5 uses `ceil(devicePixelRatio)`). */
  readonly pixelDensity?: number;
  /** The script's `index`: how far a moving Squiggle's colour has run. */
  readonly index?: number;
  /** Which grey of `BACKGROUND_GREYS` to paint first. */
  readonly backgroundIndex?: number;
  readonly stages?: SquiggleStages;
}

/**
 * p5.js 1.0.0's 2D renderer, as far as the script uses it: the fill and
 * stroke switches with their styles, and `circle()` drawn as four Bézier
 * curves (p5's `ellipse` in CENTER mode).
 */
class Painter {
  private doFill = true;
  private doStroke = true;
  private readonly ctx: SquiggleContext;

  constructor(ctx: SquiggleContext) {
    this.ctx = ctx;
  }

  fill(style: string): void {
    this.doFill = true;
    this.ctx.fillStyle = style;
  }

  noFill(): void {
    this.doFill = false;
  }

  stroke(style: string): void {
    this.doStroke = true;
    this.ctx.strokeStyle = style;
  }

  noStroke(): void {
    this.doStroke = false;
  }

  circle(x: number, y: number, d: number): void {
    if (!this.doStroke && !this.doFill) return;
    const ctx = this.ctx;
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
    if (this.doFill) ctx.fill();
    if (this.doStroke) ctx.stroke();
  }
}

/** The script's `rnd()`: an xorshift seeded from the hash's first 14 hex digits. */
class SeededRandom {
  private seed = 0;
  private readonly hash: string;

  constructor(hash: string) {
    this.hash = hash;
    this.reset();
  }

  /** `seed = parseInt(tokenData.hashes[0].slice(0, 16), 16)`. */
  reset(): void {
    this.seed = Number.parseInt(this.hash.slice(0, 16), 16);
  }

  next(): number {
    this.seed ^= this.seed << 13;
    this.seed ^= this.seed >> 17;
    this.seed ^= this.seed << 5;
    const seed = this.seed;
    return ((seed < 0 ? ~seed + 1 : seed) % 1000) / 1000;
  }
}

/** One position on the curve, with what the script needs to draw there. */
interface Step {
  readonly x: number;
  readonly y: number;
  readonly hue: number;
  readonly i: number;
  /** `i == 0 || i == steps - 1`: the positions the script fills. */
  readonly filled: boolean;
}

/** The Fuzzy branch: one translucent dot, kept if it lands near the curve. */
function fuzzyStep(
  painter: Painter,
  random: SeededRandom,
  step: Step,
  height: number,
  stages: SquiggleStages
): void {
  painter.noStroke();
  const grey = stages.fixedGrey ?? null;
  painter.fill(
    grey === null ? hsbStyle(step.hue, 255, 255, 20) : greyStyle(grey)
  );
  const fuzzX = step.x + p5map(random.next(), 0, 1, 0, height / 10);
  const fuzzY = step.y + p5map(random.next(), 0, 1, 0, height / 10);
  if (Math.hypot(fuzzX - step.x, fuzzY - step.y) >= height / 11.5) return;
  const d = p5map(random.next(), 0, 1, height / 160, height / 16);
  if (stages.discs) painter.circle(fuzzX, fuzzY, d);
}

/** A Pipe's black ring, drawn before the Slinky ring over it. */
function pipeRing(
  painter: Painter,
  step: Step,
  height: number,
  stages: SquiggleStages
): void {
  if (step.filled) painter.fill(greyStyle(0));
  else painter.noFill();
  painter.stroke(greyStyle(0));
  if (stages.discs) painter.circle(step.x, step.y, height / 7);
}

/** Every type but Fuzzy: a disc or ring, then a rib where a Ribbed line has one. */
function solidStep(
  painter: Painter,
  params: SquiggleParams,
  step: Step,
  height: number,
  stages: SquiggleStages
): void {
  const { slinky, pipe, bold, segmented } = params;
  if (slinky && pipe) pipeRing(painter, step, height, stages);
  const grey = stages.fixedGrey ?? null;
  const discStyle =
    grey === null ? hsbStyle(step.hue, 255, 255) : greyStyle(grey);
  if (slinky) {
    if (step.filled) painter.fill(discStyle);
    else painter.noFill();
    painter.stroke(discStyle);
  } else {
    painter.noStroke();
    painter.fill(discStyle);
  }
  if (stages.discs) {
    painter.circle(step.x, step.y, bold && !slinky ? height / 5 : height / 13);
  }
  const ribbed = segmented && !slinky && !bold && stages.ribs;
  if (ribbed && (step.i % params.div === 0 || step.filled)) {
    painter.noStroke();
    painter.fill(greyStyle(params.bytes[25]!));
    painter.circle(step.x, step.y, height / 12);
  }
}

/** The hue of disc number `color`, as the script computes it. */
function hueOf(params: SquiggleParams, color: number, index: number): number {
  const turn = (color / params.spread + params.startColor + index) % 255;
  return params.reverse ? 255 - turn : turn;
}

/** `setup()`'s canvas defaults, then `draw()`'s reset and `background()`. */
function prepareCanvas(
  ctx: SquiggleContext,
  width: number,
  height: number,
  pixelDensity: number,
  backgroundIndex: number
): void {
  ctx.lineCap = "round";
  ctx.fillStyle = "rgba(255,255,255,1)";
  ctx.strokeStyle = "rgba(0,0,0,1)";
  ctx.lineWidth = height / 1200;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(pixelDensity, pixelDensity);
  const count = BACKGROUND_GREYS.length;
  const greyIndex = ((backgroundIndex % count) + count) % count;
  // background(): fills the whole canvas in an identity matrix, then
  // restores the fill.
  const saved = ctx.fillStyle;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.scale(pixelDensity, pixelDensity);
  ctx.fillStyle = greyStyle(BACKGROUND_GREYS[greyIndex]!);
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = saved;
}

/**
 * One frame of the script's `draw()`, on a canvas `width` by `width * 2 / 3`.
 * The canvas's own size (width and height in device pixels) is the caller's.
 */
export function drawSquiggle(
  ctx: SquiggleContext,
  params: SquiggleParams,
  options: DrawOptions
): void {
  const width = options.width;
  const height = (width * 2) / 3;
  const index = options.index ?? 0;
  const stages = options.stages ?? ALL_STAGES;
  const { segments, ht, steps } = params;
  const wt = 2;
  const amp = 1;
  const painter = new Painter(ctx);
  const random = new SeededRandom(params.hash);
  prepareCanvas(
    ctx,
    width,
    height,
    options.pixelDensity ?? 1,
    options.backgroundIndex ?? 0
  );
  ctx.translate(width / 2 - width / wt / 2, height / 2);
  const y = (j: number) =>
    p5map(params.bytes[j]!, 0, 255, -height / ht, height / ht) * amp;
  let color = 0;
  for (let j = 0; j < segments - 2; j++) {
    if (stages.limitSpans !== null && j >= stages.limitSpans) break;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const step: Step = {
        x: curvePoint(
          (width / segments / wt) * j,
          (width / segments / wt) * (j + 1),
          (width / segments / wt) * (j + 2),
          (width / segments / wt) * (j + 3),
          t
        ),
        y: curvePoint(y(j), y(j + 1), y(j + 2), y(j + 3), t),
        hue: stages.fixedHue ?? hueOf(params, color, index),
        i,
        filled: i === 0 || i === steps - 1,
      };
      if (params.fuzzy) fuzzyStep(painter, random, step, height, stages);
      else solidStep(painter, params, step, height, stages);
      color++;
    }
    random.reset();
  }
}

/**
 * The control points the script's curve passes through, in the drawing's
 * coordinates (origin at the left end of the line, y down), for the
 * step-by-step room. Point j is (width / segments / 2 * j, y(j)).
 */
export function controlPoints(
  params: SquiggleParams,
  width: number
): Array<{ readonly x: number; readonly y: number; readonly byte: number }> {
  const height = (width * 2) / 3;
  const points: Array<{ x: number; y: number; byte: number }> = [];
  const count = params.spans + 3;
  for (let j = 0; j < count; j++) {
    const byte = params.bytes[j]!;
    points.push({
      x: (width / params.segments / 2) * j,
      y: p5map(byte, 0, 255, -height / params.ht, height / params.ht),
      byte,
    });
  }
  return points;
}

/** The hue of disc number `n` (0-based) on a still Squiggle. */
export function discHue(params: SquiggleParams, n: number): number {
  const base = (n / params.spread + params.startColor) % 255;
  return params.reverse ? 255 - base : base;
}

/** How many discs the line has: spans × (steps + 1). */
export function discCount(params: SquiggleParams): number {
  return params.spans * (params.steps + 1);
}
