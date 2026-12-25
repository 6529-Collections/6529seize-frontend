import {
  artBlocksCategory,
  platformProjectOf,
} from "@/lib/museum/catalogue/platformProject";

// The Chromie Squiggle project's `platform_project`, as the release builder
// writes it into the series and work records.
const SQUIGGLE = {
  platform: "Art Blocks",
  contract: "eip155:1:0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
  contract_name: "Art Blocks",
  project_id: 0,
  art_blocks: {
    vertical_name: "curated",
    vertical_display_name: "curated",
    vertical_category_name: "collections",
    curation_status: "curated",
    heritage_curation_status: "curated series 1",
    ab500: true,
  },
  status: "verified",
  as_of: "2026-12-06T23:12:23Z",
  evidence_refs: [{ evidence_class: "A", label: "Art Blocks project data" }],
  notes: "Read from Art Blocks' project data.",
};

describe("platformProjectOf", () => {
  it("reads a project the record states", () => {
    expect(platformProjectOf(SQUIGGLE)).toEqual({
      platform: "Art Blocks",
      contract: "eip155:1:0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
      address: "0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
      chainId: 1,
      contractName: "Art Blocks",
      projectId: 0,
      category: "Curated",
      ab500: true,
      heritageSeries: "Curated Series 1",
    });
  });

  it("keeps the CAIP-10 string and gives the address in lower case", () => {
    const project = platformProjectOf({
      ...SQUIGGLE,
      contract: "eip155:8453:0x059EDD72CD353DF5106D2B9CC5AB83A52287AC3A",
    });
    expect(project?.contract).toBe(
      "eip155:8453:0x059EDD72CD353DF5106D2B9CC5AB83A52287AC3A"
    );
    expect(project?.address).toBe("0x059edd72cd353df5106d2b9cc5ab83a52287ac3a");
    expect(project?.chainId).toBe(8453);
  });

  it("reads a project number written as digits", () => {
    expect(
      platformProjectOf({ ...SQUIGGLE, project_id: "383" })?.projectId
    ).toBe(383);
  });

  it("ignores keys it does not know", () => {
    const project = platformProjectOf({
      ...SQUIGGLE,
      minter: "0x0000000000000000000000000000000000000001",
      art_blocks: { ...SQUIGGLE.art_blocks, aspect_ratio: 1.5 },
    });
    expect(project).toEqual(platformProjectOf(SQUIGGLE));
  });

  it("gives null when the field is absent", () => {
    expect(platformProjectOf(undefined)).toBeNull();
    expect(platformProjectOf(null)).toBeNull();
  });

  it("gives null when the field is malformed", () => {
    const without = (key: keyof typeof SQUIGGLE) => {
      const copy: Record<string, unknown> = { ...SQUIGGLE };
      delete copy[key];
      return copy;
    };
    for (const field of [
      "Art Blocks",
      42,
      true,
      [SQUIGGLE],
      {},
      without("platform"),
      without("contract"),
      without("project_id"),
      { ...SQUIGGLE, platform: "  " },
      { ...SQUIGGLE, platform: 7 },
      { ...SQUIGGLE, contract: "0x059edd72cd353df5106d2b9cc5ab83a52287ac3a" },
      { ...SQUIGGLE, contract: "eip155:1:0x059edd72" },
      {
        ...SQUIGGLE,
        contract: "eip155:0:0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
      },
      {
        ...SQUIGGLE,
        contract: "solana:1:0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
      },
      { ...SQUIGGLE, contract: { chain: 1 } },
      { ...SQUIGGLE, project_id: -1 },
      { ...SQUIGGLE, project_id: 1.5 },
      { ...SQUIGGLE, project_id: Number.NaN },
      { ...SQUIGGLE, project_id: "one" },
      { ...SQUIGGLE, project_id: null },
      { ...SQUIGGLE, status: "not_established" },
    ]) {
      expect(() => platformProjectOf(field)).not.toThrow();
      expect(platformProjectOf(field)).toBeNull();
    }
  });

  it("leaves out an optional part that is absent or malformed", () => {
    const bare = platformProjectOf({
      platform: "Art Blocks",
      contract: "eip155:1:0x99a9b7c1116f9ceeb1652de04d5969cce509b069",
      project_id: 383,
    });
    expect(bare).toMatchObject({
      contractName: null,
      category: null,
      ab500: false,
      heritageSeries: null,
    });
    const malformed = platformProjectOf({
      ...SQUIGGLE,
      contract_name: 12,
      art_blocks: {
        vertical_name: 5,
        vertical_display_name: ["curated"],
        heritage_curation_status: "curated series one",
        ab500: "true",
      },
    });
    expect(malformed).toMatchObject({
      contractName: null,
      category: null,
      ab500: false,
      heritageSeries: null,
    });
    expect(
      platformProjectOf({ ...SQUIGGLE, art_blocks: "curated" })
    ).toMatchObject({ category: null, ab500: false, heritageSeries: null });
  });

  it("names a Curated Series only from a curated series status", () => {
    const heritage = (status: unknown) =>
      platformProjectOf({
        ...SQUIGGLE,
        art_blocks: {
          ...SQUIGGLE.art_blocks,
          heritage_curation_status: status,
        },
      })?.heritageSeries;
    expect(heritage("curated series 3")).toBe("Curated Series 3");
    expect(heritage("Curated Series 2")).toBe("Curated Series 2");
    expect(heritage("ab500")).toBeNull();
    expect(heritage("curated")).toBeNull();
    expect(heritage("curated series")).toBeNull();
    expect(heritage("curated series 1 and 2")).toBeNull();
    expect(heritage(null)).toBeNull();
  });
});

describe("artBlocksCategory", () => {
  it.each([
    ["curated", "curated", "Curated"],
    ["playground", "playground", "Playground"],
    ["studio", "studio", "Studio"],
    ["flex", "flex", "Engine"],
    [
      "artblocksxbrightmoments",
      "Art Blocks × Bright Moments",
      "Art Blocks × Bright Moments",
    ],
    ["presents", "presents", "Presents"],
    ["explorations", "art blocks explorations", "Art Blocks Explorations"],
    [null, "heritage", "Heritage"],
  ])("labels the vertical %p (%p) as %p", (vertical, display, label) => {
    expect(artBlocksCategory(vertical, display)).toBe(label);
  });

  it("uses the site's word for a vertical it knows, whatever the display name", () => {
    expect(artBlocksCategory("flex", null)).toBe("Engine");
    expect(artBlocksCategory("Curated", "Something else")).toBe("Curated");
  });

  it("gives null when nothing names the category", () => {
    expect(artBlocksCategory(null, null)).toBeNull();
    expect(artBlocksCategory("presents", null)).toBeNull();
  });
});
