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
