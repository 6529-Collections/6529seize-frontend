/**
 * @jest-environment node
 */
import {
  LORE_SOURCES,
  type SourceText,
} from "@/app/museum/network/series/_squiggle/lore/loreModel";
import { SNOWFRO_SOURCES } from "@/app/museum/network/series/_squiggle/snowfro/snowfroModel";

const ALL: readonly SourceText[] = [
  ...Object.values(LORE_SOURCES),
  ...Object.values(SNOWFRO_SOURCES),
];

describe("the Lore and Snowfro rooms' sources", () => {
  it("give one page one kind in both rooms", () => {
    const kinds = new Map<string, Set<string>>();
    for (const source of ALL) {
      kinds.set(
        source.href,
        (kinds.get(source.href) ?? new Set<string>()).add(source.kind)
      );
    }
    const mixed = [...kinds].filter(([, set]) => set.size > 1);
    expect(mixed).toEqual([]);
  });

  it("badge each source by its publisher, not by whose words it carries", () => {
    expect(SNOWFRO_SOURCES.coindesk.kind).toBe("press");
    expect(SNOWFRO_SOURCES.nftEvening.kind).toBe("press");
    expect(SNOWFRO_SOURCES.metaversalist.kind).toBe("press");
    expect(SNOWFRO_SOURCES.brightMoments.kind).toBe("press");
    expect(SNOWFRO_SOURCES.podcast.kind).toBe("community");
    expect(SNOWFRO_SOURCES.lacmaUnframed.kind).toBe("museum");
    expect(SNOWFRO_SOURCES.threeYear.kind).toBe("artBlocks");
    expect(LORE_SOURCES.podcast.kind).toBe("community");
  });
});
