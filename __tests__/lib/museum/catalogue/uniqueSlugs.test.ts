/**
 * @jest-environment node
 */
import { uniqueSlugs } from "@/lib/museum/catalogue/recordFields";

describe("uniqueSlugs", () => {
  it("keeps distinct slugs as they are", () => {
    expect(
      uniqueSlugs([
        { slug: "century", fixed: false, localId: "6529NM-SER-0001" },
        { slug: "keys", fixed: false, localId: "6529NM-SER-0002" },
      ])
    ).toEqual(["century", "keys"]);
  });

  it("suffixes a collision with the local id, then a number", () => {
    expect(
      uniqueSlugs([
        { slug: "untitled", fixed: false, localId: "6529NM-CA-2026-004" },
        { slug: "untitled", fixed: false, localId: "6529NM-CA-2026-005" },
        { slug: "untitled", fixed: false, localId: null },
        { slug: "untitled", fixed: false, localId: "6529NM-CA-2026-005" },
      ])
    ).toEqual([
      "untitled",
      "untitled-6529nm-ca-2026-005",
      "untitled-2",
      "untitled-3",
    ]);
  });

  it("lets a slug an old address fixes keep it, whatever the order", () => {
    expect(
      uniqueSlugs([
        { slug: "casey-reas", fixed: false, localId: "6529NM-ART-0070" },
        { slug: "casey-reas", fixed: true, localId: "6529NM-ART-0001" },
      ])
    ).toEqual(["casey-reas-6529nm-art-0070", "casey-reas"]);
  });
});
