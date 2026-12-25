/**
 * @jest-environment node
 */
import {
  artistNameKey,
  dayZeroEvents,
  editionNumber,
  eventSquiggle,
  timelineSquiggles,
} from "@/app/museum/network/series/_squiggle/day0/dayZeroModel";
import { clockTime } from "@/lib/museum/squiggle/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/museum-squiggle";
import type {
  LaunchMint,
  LaunchProject,
  SquiggleLaunch,
} from "@/lib/museum/squiggle/tokenSet";

function mint(
  projectId: number,
  edition: number,
  block: number,
  logIndex: number
): LaunchMint {
  return {
    projectId,
    tokenId: projectId * 1_000_000 + edition,
    block,
    transactionIndex: 0,
    logIndex,
    unix: 1_606_400_000 + block,
    transaction: `0x${block.toString(16)}`,
    recipient: "0x0000000000000000000000000000000000000001",
    valueWei: "35000000000000000",
  };
}

function project(
  projectId: number,
  artist: string,
  added: number,
  first: LaunchMint,
  last: LaunchMint,
  minted: number,
  max: number
): LaunchProject {
  return {
    projectId,
    name: `Project ${projectId}`,
    artist,
    added: { block: added, unix: 1_606_400_000 + added, transaction: "0x1" },
    maxInvocations: max,
    mintedOnDay: minted,
    firstMint: first,
    lastMintOnDay: last,
  };
}

const launch: SquiggleLaunch = {
  dayStartUnix: 1_606_435_200,
  dayEndUnix: 1_606_521_600,
  projects: [
    project(
      0,
      "Snowfro",
      10,
      mint(0, 0, 50, 1),
      mint(0, 541, 90, 3),
      542,
      10_000
    ),
    project(1, "DCA", 20, mint(1, 0, 40, 2), mint(1, 511, 80, 1), 512, 512),
  ],
  firstMints: [],
};

describe("Day 0 model", () => {
  it("names the artist the contract calls DCA in full", () => {
    const key = artistNameKey("DCA");
    expect(key === null ? null : t(DEFAULT_LOCALE, key)).toBe(
      "Daniel Calderon Arenas (DCA)"
    );
    expect(artistNameKey("Snowfro")).toBeNull();
    expect(artistNameKey("Jeff Davis")).toBeNull();
  });

  it("gives a time of day without the zone, for a column headed UTC", () => {
    expect(clockTime(1_606_493_522)).toBe("16:12:02");
  });

  it("reads edition numbers from Art Blocks token ids", () => {
    expect(editionNumber(1_000_511)).toBe(511);
    expect(editionNumber(541)).toBe(541);
  });

  it("orders the day by block, then by position in the block", () => {
    expect(
      dayZeroEvents(launch).map((event) => `${event.kind}-${event.projectId}`)
    ).toEqual([
      "added-0",
      "added-1",
      "first-1",
      "first-0",
      "soldOut-1",
      "last-0",
    ]);
  });

  it("draws the Squiggles of its first and last mints of the day, and no other", () => {
    const events = dayZeroEvents(launch);
    expect(events.map(eventSquiggle)).toEqual([null, null, null, 0, null, 541]);
    expect(timelineSquiggles(launch)).toEqual([0, 541]);
  });
});
