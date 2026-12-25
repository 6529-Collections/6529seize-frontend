import type { Address, Hex } from "viem";

import { buildItem, mediaListOf, mediaMatchesItem } from "@/lib/stream/item";

const ARTIST = "0x1e6078F7d688591823f77B0c1104D66aE1A442B5" as Address;
const draft = {
  artist: ARTIST,
  collectionId: 1n,
  contentHash: `0x${"11".repeat(32)}` as Hex,
  primaryFileId: `0x${"22".repeat(32)}` as Hex,
  recordFileId: `0x${"33".repeat(32)}` as Hex,
  cc0TextFileId: `0x${"44".repeat(32)}` as Hex,
  preview: { fileId: `0x${"55".repeat(32)}` as Hex, sha256: `0x${"66".repeat(32)}` as Hex },
};

describe("mediaMatchesItem", () => {
  const item = buildItem(draft);
  const media = mediaListOf(draft);

  it("accepts the media list the item commits to", () => {
    expect(mediaMatchesItem(item, media)).toBe(true);
  });

  it("refuses another picture paired with the item (a package or start file shows what is signed)", () => {
    const other = [{ ...media[0]!, fileId: `0x${"77".repeat(32)}` as Hex }, media[1]!];
    expect(mediaMatchesItem(item, other)).toBe(false);
    const swapped = [{ ...media[0]!, sha256Hash: `0x${"88".repeat(32)}` as Hex }];
    expect(mediaMatchesItem(item, swapped)).toBe(false);
    expect(mediaMatchesItem(item, [])).toBe(false);
  });
});
