import type { MessageKey } from "@/i18n/messages";
import type {
  LaunchMint,
  SquiggleLaunch,
  SquiggleToken,
  SquiggleTokenSet,
} from "@/lib/museum/squiggle/tokenSet";

/** Art Blocks numbers tokens project × 1,000,000 + edition number. */
export function editionNumber(tokenId: number): number {
  return tokenId % 1_000_000;
}

/**
 * Artists the contract names by a short form, with the full name the
 * Snowfro room gives them: the contract's artist for Genesis is "DCA",
 * Daniel Calderon Arenas.
 */
const ARTIST_NAMES: ReadonlyMap<string, MessageKey> = new Map([
  ["DCA", "museum.squiggle.day0.artist.dca"],
]);

/** The message that names a project's artist in full; null when the contract's name is already full. */
export function artistNameKey(artist: string): MessageKey | null {
  return ARTIST_NAMES.get(artist) ?? null;
}

/** "16:12:02": a UTC time of day, for a column whose heading says UTC. */
export function clockTime(unix: number): string {
  return new Date(unix * 1000).toISOString().slice(11, 19);
}

export type DayZeroEvent =
  | {
      readonly kind: "added";
      readonly unix: number;
      readonly block: number;
      readonly order: number;
      readonly transaction: string;
      readonly projectId: number;
      readonly name: string;
      readonly artist: string;
    }
  | {
      readonly kind: "first" | "last" | "soldOut";
      readonly unix: number;
      readonly block: number;
      readonly order: number;
      readonly transaction: string;
      readonly projectId: number;
      readonly name: string;
      readonly artist: string;
      readonly mint: LaunchMint;
      /** Tokens of the project minted that day. */
      readonly count: number;
    };

/**
 * The day in order: each project added, each project's first mint, the
 * last of each project that sold out, and the last Squiggle of the day.
 */
export function dayZeroEvents(launch: SquiggleLaunch): DayZeroEvent[] {
  const events: DayZeroEvent[] = [];
  for (const project of launch.projects) {
    const base = {
      projectId: project.projectId,
      name: project.name,
      artist: project.artist,
    };
    events.push({
      kind: "added",
      unix: project.added.unix,
      block: project.added.block,
      order: -1,
      transaction: project.added.transaction,
      ...base,
    });
    events.push({
      kind: "first",
      unix: project.firstMint.unix,
      block: project.firstMint.block,
      order: project.firstMint.logIndex,
      transaction: project.firstMint.transaction,
      mint: project.firstMint,
      count: project.mintedOnDay,
      ...base,
    });
    events.push({
      kind: project.mintedOnDay === project.maxInvocations ? "soldOut" : "last",
      unix: project.lastMintOnDay.unix,
      block: project.lastMintOnDay.block,
      order: project.lastMintOnDay.logIndex,
      transaction: project.lastMintOnDay.transaction,
      mint: project.lastMintOnDay,
      count: project.mintedOnDay,
      ...base,
    });
  }
  return events.sort((a, b) => a.block - b.block || a.order - b.order);
}

/**
 * The Squiggle a timeline entry shows beside it: the token of Chromie
 * Squiggle's first mint and of its last mint of the day (#0 and #541);
 * null for every other entry.
 */
export function eventSquiggle(event: DayZeroEvent): number | null {
  return event.kind !== "added" && event.projectId === 0
    ? event.mint.tokenId
    : null;
}

/** The Squiggles the timeline draws, in its order. */
export function timelineSquiggles(launch: SquiggleLaunch): number[] {
  return dayZeroEvents(launch)
    .map(eventSquiggle)
    .filter((id): id is number => id !== null);
}

/** The Squiggles minted on the launch day, in chain order. */
export function dayZeroSquiggles(set: SquiggleTokenSet): SquiggleToken[] {
  const launch = set.launch;
  if (launch === null) return [];
  return set.tokens
    .filter(
      (token) =>
        token.mint.unix >= launch.dayStartUnix &&
        token.mint.unix < launch.dayEndUnix
    )
    .sort(
      (a, b) => a.mint.block - b.mint.block || a.mint.logIndex - b.mint.logIndex
    );
}
