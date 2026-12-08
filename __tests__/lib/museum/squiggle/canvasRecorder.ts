/**
 * A stand-in for CanvasRenderingContext2D that records what is painted:
 * every fillRect, fill and stroke, with the transform, style and path in
 * force. The same recorder recorded the on-chain script running with p5.js
 * 1.0.0 for the fixtures, so equal records mean equal drawings.
 */
type Matrix = [number, number, number, number, number, number];

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

export class CanvasRecorder {
  ops: unknown[] = [];
  private m: Matrix = [1, 0, 0, 1, 0, 0];
  private path: unknown[] = [];
  fillStyle: string = "#000000";
  strokeStyle: string = "#000000";
  lineWidth = 1;
  lineCap: CanvasLineCap = "butt";
  setTransform(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ) {
    this.m = [a, b, c, d, e, f];
  }
  scale(x: number, y: number) {
    this.m = multiply(this.m, [x, 0, 0, y, 0, 0]);
  }
  translate(x: number, y: number) {
    this.m = multiply(this.m, [1, 0, 0, 1, x, y]);
  }
  beginPath() {
    this.path = [];
  }
  moveTo(x: number, y: number) {
    this.path.push(["M", x, y]);
  }
  bezierCurveTo(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number
  ) {
    this.path.push(["C", a, b, c, d, e, f]);
  }
  closePath() {
    this.path.push(["Z"]);
  }
  fill() {
    this.ops.push([
      "fill",
      this.m.slice(),
      String(this.fillStyle),
      this.path.slice(),
    ]);
  }
  stroke() {
    this.ops.push([
      "stroke",
      this.m.slice(),
      String(this.strokeStyle),
      this.lineWidth,
      this.lineCap,
      this.path.slice(),
    ]);
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.ops.push([
      "fillRect",
      this.m.slice(),
      String(this.fillStyle),
      x,
      y,
      w,
      h,
    ]);
  }
}
