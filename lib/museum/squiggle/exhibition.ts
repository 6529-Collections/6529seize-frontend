import { museumRoutes } from "@/lib/museum/catalogue/routes";

/** The series whose page is the Chromie Squiggle exhibition's hub. */
export const SQUIGGLE_SERIES_SLUG = "chromie-squiggle";

/** The exhibition's rooms, in walking order, by their address segment. */
export const SQUIGGLE_ROOMS = [
  "squiggles",
  "types",
  "script",
  "day-0",
  "snowfro",
  "lore",
  "numbers",
  "kept",
  "acquisition",
] as const;

export type SquiggleRoom = (typeof SQUIGGLE_ROOMS)[number];

export function isSquiggleRoom(value: string): value is SquiggleRoom {
  return (SQUIGGLE_ROOMS as readonly string[]).includes(value);
}

export const squiggleRoutes = {
  hub: museumRoutes.series(SQUIGGLE_SERIES_SLUG),
  room: (room: SquiggleRoom) =>
    `${museumRoutes.series(SQUIGGLE_SERIES_SLUG)}/${room}`,
  token: (tokenId: number) =>
    `${museumRoutes.series(SQUIGGLE_SERIES_SLUG)}/squiggles/${tokenId}`,
  /** The compact index the explorer reads in the browser. */
  index: `${museumRoutes.series(SQUIGGLE_SERIES_SLUG)}/tokens.json`,
} as const;

/** The room before and after `room`; null at either end of the walk. */
export function neighbouringRooms(room: SquiggleRoom): {
  readonly previous: SquiggleRoom | null;
  readonly next: SquiggleRoom | null;
} {
  const at = SQUIGGLE_ROOMS.indexOf(room);
  return {
    previous: at > 0 ? SQUIGGLE_ROOMS[at - 1]! : null,
    next: at < SQUIGGLE_ROOMS.length - 1 ? SQUIGGLE_ROOMS[at + 1]! : null,
  };
}

/** The token number in a path segment, 0 to 9,999, or null. */
export function tokenFromSegment(segment: string): number | null {
  if (!/^(?:0|[1-9]\d{0,3})$/u.test(segment)) return null;
  const value = Number(segment);
  return value < 10_000 ? value : null;
}
