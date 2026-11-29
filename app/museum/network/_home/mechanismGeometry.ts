/**
 * Geometry for the routes drawn through the five stages. The routes start
 * apart, run together through the proposal and the decision (every path
 * passes through the Network's decision), and part again to reach the
 * Collection. Coordinates are in a 0-100 box per stage; the SVG stretches
 * with `preserveAspectRatio="none"` and keeps strokes and dots crisp with
 * `vector-effect="non-scaling-stroke"`.
 */

type RouteOrientation = "horizontal" | "vertical";

export interface RouteGeometry {
  /** The SVG's viewBox. */
  readonly viewBox: string;
  /** One path per lane. */
  readonly lanes: readonly string[];
  /** Stage dots per lane, as [along, across] in viewBox units. */
  readonly dots: readonly (readonly (readonly [number, number])[])[];
}

/** Whether each drawn stage holds the lanes apart or together. */
const HORIZONTAL_PROFILE = ["apart", "together", "together", "apart"] as const;
const VERTICAL_PROFILE = [
  "apart",
  "together",
  "together",
  "apart",
  "apart",
] as const;

const STAGE = 100;
/**
 * Distance between lanes where they run together, in hundredths of the
 * box's width across the lanes: the narrow vertical strip needs more.
 */
const TOGETHER_GAP: Readonly<Record<RouteOrientation, number>> = {
  horizontal: 5,
  vertical: 11,
};

function across(
  lane: number,
  lanes: number,
  mode: "apart" | "together",
  gap: number
): number {
  if (mode === "apart") return ((lane + 0.5) / lanes) * STAGE;
  return STAGE / 2 + (lane - (lanes - 1) / 2) * gap;
}

/**
 * Lane paths for `lanes` routes. Horizontal: the box spans the first four
 * stages (the Collection column holds the thumbnails), lanes run left to
 * right and leave at the right edge. Vertical: the box spans all five
 * stages, top to bottom.
 */
export function routeGeometry(
  orientation: RouteOrientation,
  lanes: number
): RouteGeometry {
  const profile =
    orientation === "horizontal" ? HORIZONTAL_PROFILE : VERTICAL_PROFILE;
  const length = profile.length * STAGE;
  const point = (alongValue: number, acrossValue: number) =>
    orientation === "horizontal"
      ? `${alongValue} ${acrossValue}`
      : `${acrossValue} ${alongValue}`;
  const paths: string[] = [];
  const dots: (readonly [number, number])[][] = [];
  for (let lane = 0; lane < lanes; lane += 1) {
    const stops = profile.map((mode, stage) => ({
      along: (stage + 0.5) * STAGE,
      across: across(lane, lanes, mode, TOGETHER_GAP[orientation]),
    }));
    const first = stops[0];
    const last = stops.at(-1);
    if (first === undefined || last === undefined) continue;
    let d = `M ${point(0, first.across)} L ${point(first.along, first.across)}`;
    for (let index = 1; index < stops.length; index += 1) {
      const from = stops[index - 1];
      const to = stops[index];
      if (from === undefined || to === undefined) continue;
      if (from.across === to.across) {
        d += ` L ${point(to.along, to.across)}`;
      } else {
        const middle = (from.along + to.along) / 2;
        d += ` C ${point(middle, from.across)} ${point(middle, to.across)} ${point(to.along, to.across)}`;
      }
    }
    d += ` L ${point(length, last.across)}`;
    paths.push(d);
    dots.push(stops.map((stop) => [stop.along, stop.across] as const));
  }
  return {
    viewBox:
      orientation === "horizontal"
        ? `0 0 ${length} ${STAGE}`
        : `0 0 ${STAGE} ${length}`,
    lanes: paths,
    dots,
  };
}
