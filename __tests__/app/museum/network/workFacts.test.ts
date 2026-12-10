import {
  acquisitionStoryLink,
  artistRecordFor,
  DESCRIPTION_MAX,
  editionText,
  fitDescription,
  formatCatalogueDate,
  largestImageUrl,
  mediaCheckText,
  platformProjectParts,
  platformProjectText,
  recordLineLabel,
  rightsHolderUnnamed,
  rightsText,
  safeHttpsUrl,
  tokenText,
  uncheckedMediaOf,
  workDescription,
  workJsonLd,
  workMetaTitle,
  type ArtistLookup,
} from "@/app/museum/network/works/_lib/workFacts";
import { captionDate } from "@/components/museum/catalogue/captionDate";
import {
  seriesDescription,
  seriesJsonLd,
} from "@/app/museum/network/series/_lib/seriesFacts";
import { platformProjectOf } from "@/lib/museum/catalogue/platformProject";
import type {
  CatalogueAcquisition,
  CataloguePlatformProject,
  CatalogueArtist,
  CatalogueRecordLine,
  CatalogueSeries,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";

const reasLink = {
  label: "Casey Reas",
  href: "/museum/network/artists/casey-reas",
};
const studioLink = {
  label: "Studio",
  href: "/museum/network/organizations/studio",
};

const reas = {
  slug: "casey-reas",
  href: reasLink.href,
  name: "Casey Reas",
  isOrganization: false,
  nationalityAndDates: "American, born 1972",
} as unknown as CatalogueArtist;
const studio = {
  slug: "studio",
  href: studioLink.href,
  name: "Studio",
  isOrganization: true,
  nationalityAndDates: null,
} as unknown as CatalogueArtist;

const lookup: ArtistLookup = {
  artists: [reas, studio],
  artistBySlug: (slug) => (slug === "casey-reas" ? reas : null),
  organizationBySlug: (slug) => (slug === "studio" ? studio : null),
};

function work(partial: Partial<CatalogueWork>): CatalogueWork {
  return {
    id: "6529NM-W-0001",
    href: "/museum/network/works/6529NM-W-0001",
    title: "CENTURY #31",
    artists: [reasLink],
    date: "2021",
    medium: "On-chain generative software; Art Blocks records a token",
    edition: null,
    objectNumber: "6529NM.2026.001.01",
    creditLine: "Gift of Casey Reas, 2026",
    copyright: null,
    status: "inCollection",
    acquisition: {
      label: "The Casey Reas gift",
      href: "/museum/network/acquisitions/casey-reas-gift",
    },
    series: [],
    image: null,
    ...partial,
  } as unknown as CatalogueWork;
}

describe("artistRecordFor", () => {
  it("finds the record by the slug in the link, then by name", () => {
    expect(artistRecordFor(lookup, reasLink)).toBe(reas);
    expect(artistRecordFor(lookup, studioLink)).toBe(studio);
    expect(
      artistRecordFor(lookup, { label: "Casey Reas", href: "/elsewhere" })
    ).toBe(reas);
    expect(
      artistRecordFor(lookup, {
        label: "Nobody",
        href: "/museum/network/artists/nobody",
      })
    ).toBeNull();
  });
});

describe("acquisitionStoryLink", () => {
  const told = {
    href: "/museum/network/acquisitions/told",
    stories: [{ title: "A made-up story" }],
  } as unknown as CatalogueAcquisition;
  const untold = {
    href: "/museum/network/acquisitions/untold",
    stories: [],
  } as unknown as CatalogueAcquisition;
  const acquisitions = [told, untold];

  it("links the section of the acquisition page that tells the story", () => {
    expect(
      acquisitionStoryLink(acquisitions, {
        acquisition: { label: "Told", href: told.href },
      })
    ).toEqual({
      label: "How it came to the Museum",
      href: "/museum/network/acquisitions/told#how-it-came",
    });
  });

  it("gives no link when the acquisition keeps no story, or there is none", () => {
    expect(
      acquisitionStoryLink(acquisitions, {
        acquisition: { label: "Untold", href: untold.href },
      })
    ).toBeNull();
    expect(
      acquisitionStoryLink(acquisitions, {
        acquisition: {
          label: "Unknown",
          href: "/museum/network/acquisitions/unknown",
        },
      })
    ).toBeNull();
    expect(
      acquisitionStoryLink(acquisitions, { acquisition: null })
    ).toBeNull();
  });
});

describe("work tombstone text", () => {
  it("states the edition from what is recorded", () => {
    expect(editionText({ size: 500, number: 210 })).toBe(
      "Edition of 500; this work is number 210"
    );
    expect(editionText({ size: 1000, number: null })).toBe("Edition of 1,000");
    expect(editionText({ size: null, number: 7 })).toBe(
      "Number 7 of its edition"
    );
    expect(editionText({ size: 1, number: 1 })).toBe("Unique");
    expect(editionText({ size: null, number: null })).toBeNull();
    expect(editionText(null)).toBeNull();
  });

  it("puts rights in plain words and leaves unknown codes out", () => {
    expect(rightsText({ status: "licensed", licence: "CC0 1.0" })).toBe(
      "Licensed under CC0 1.0"
    );
    expect(rightsText({ status: "restricted", licence: "CC BY-NC 4.0" })).toBe(
      "CC BY-NC 4.0; some uses restricted"
    );
    expect(rightsText({ status: "restricted", licence: null })).toBe(
      "Some uses restricted"
    );
    expect(
      rightsText({ status: "selected_unminted", licence: null })
    ).toBeNull();
    expect(rightsText({ status: null, licence: "CC0 1.0" })).toBe("CC0 1.0");
    expect(rightsText(null)).toBeNull();
  });

  it("formats ISO dates and keeps other dates as written", () => {
    expect(formatCatalogueDate("2026-08-02")).toBe("2 August 2026");
    expect(formatCatalogueDate("2026-08-02T06:30:00Z")).toBe("2 August 2026");
    expect(formatCatalogueDate("Summer 2021")).toBe("Summer 2021");
  });

  it("accepts only https links", () => {
    expect(safeHttpsUrl("https://generator.artblocks.io/x")).toBe(
      "https://generator.artblocks.io/x"
    );
    expect(safeHttpsUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpsUrl("http://example.com")).toBeNull();
    expect(safeHttpsUrl("not a url")).toBeNull();
    expect(safeHttpsUrl(null)).toBeNull();
  });
});

describe("work metadata", () => {
  it("titles the page Title, Artist", () => {
    expect(workMetaTitle(work({}))).toBe("CENTURY #31, Casey Reas");
    expect(workMetaTitle(work({ artists: [] }))).toBe("CENTURY #31");
  });

  it("writes a description of 110 to 160 characters from the parts present", () => {
    const text = workDescription(work({}));
    expect(text).toBe(
      "CENTURY #31 by Casey Reas, 2021. On-chain generative software. In the Collection of the 6529 Network Museum. Gift of Casey Reas, 2026."
    );
    expect(text.length).toBeGreaterThanOrEqual(110);
    expect(text.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
  });

  it("uses separate wording for missing parts", () => {
    const text = workDescription(
      work({
        artists: [],
        date: null,
        medium: null,
        creditLine: null,
        status: "coming",
      })
    );
    expect(text).toBe(
      "CENTURY #31. Coming to the Collection of the 6529 Network Museum. Part of The Casey Reas gift."
    );
    expect(
      workDescription(
        work({
          title: "Take the Key!",
          date: null,
          status: null,
          creditLine: null,
          medium: "photographic submission; final state pending",
          acquisition: {
            label: "Keys and Gates",
            href: "/museum/network/acquisitions/keys-and-gates",
          },
        })
      )
    ).toBe(
      "Take the Key! by Casey Reas. Photographic submission. Catalogued by the 6529 Network Museum. Part of Keys and Gates."
    );
    expect(workDescription(work({ date: null, status: null }))).toContain(
      "CENTURY #31 by Casey Reas. On-chain generative software. Catalogued by the 6529 Network Museum."
    );
  });

  it("drops the lowest-priority parts that do not fit, keeping their order", () => {
    const longMedium = "x".repeat(90);
    const text = workDescription(work({ medium: longMedium }));
    expect(text).toBe(
      "CENTURY #31 by Casey Reas, 2021. In the Collection of the 6529 Network Museum. Gift of Casey Reas, 2026. Part of The Casey Reas gift."
    );
    const real = workDescription(
      work({
        medium:
          "On-chain generative software associated with an ERC-721 token on Ethereum; Art Blocks records a token",
        creditLine: "Gift of punk6529, 2026",
      })
    );
    expect(real).toBe(
      "CENTURY #31 by Casey Reas, 2021. On-chain generative software associated with an ERC-721 token on Ethereum. In the Collection of the 6529 Network Museum."
    );
    expect(real.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(
      fitDescription({ text: "y".repeat(200), position: 0 }, [], 160).length
    ).toBeLessThanOrEqual(160);
  });

  it("describes the work as a schema.org VisualArtwork", () => {
    const data = workJsonLd(
      work({
        artists: [reasLink, studioLink],
        image: {
          key: "k",
          altText: "Lines",
          aspectRatio: 1,
          derivatives: [
            { width: 100, height: 100, cid: "small", sha256: "a", byteSize: 1 },
            {
              width: 2000,
              height: 2000,
              cid: "large",
              sha256: "b",
              byteSize: 2,
            },
          ],
        },
      }),
      lookup
    );
    expect(data).toMatchObject({
      "@type": "VisualArtwork",
      name: "CENTURY #31",
      dateCreated: "2021",
      identifier: "6529NM.2026.001.01",
      creator: [
        { "@type": "Person", name: "Casey Reas" },
        { "@type": "Organization", name: "Studio" },
      ],
      isPartOf: { "@type": "Collection", name: "The Casey Reas gift" },
    });
    expect(String(data["url"])).toMatch(
      /\/museum\/network\/works\/6529NM-W-0001$/u
    );
    expect(String(data["image"])).toMatch(/\/ipfs\/large$/u);
    expect(data).not.toHaveProperty("copyrightNotice");
    expect(largestImageUrl(null)).toBeNull();
  });

  it("says a work with no acquisition is part of the Collection only when it is in it", () => {
    const held = workJsonLd(work({ acquisition: null }), lookup)["isPartOf"];
    expect(held).toMatchObject({ "@type": "Collection" });
    expect(String((held as Record<string, unknown>)["url"])).toMatch(
      /\/museum\/network\/collection$/u
    );
    for (const status of ["coming", "proposed", null] as const) {
      const data = workJsonLd(work({ acquisition: null, status }), lookup);
      expect(data).not.toHaveProperty("isPartOf");
    }
  });
});

describe("the media line", () => {
  const playable = (kind: "video" | "html", src: string) => ({
    kind,
    src,
    mediaType: kind === "video" ? "video/mp4" : "text/html",
  });

  it("names what the work page plays without the still-image check", () => {
    expect(
      uncheckedMediaOf({
        playable: playable("video", "https://media.6529.io/v.mp4"),
        liveView: null,
      })
    ).toBe("video");
    expect(
      uncheckedMediaOf({
        playable: playable("html", "https://ipfs.io/ipfs/bafy/index.html"),
        liveView: null,
      })
    ).toBe("html");
    expect(
      uncheckedMediaOf({
        playable: null,
        liveView:
          "https://generator.artblocks.io/1/0xa7d8d9ef8d8ce8992df33d8b8cf4aebabd5bd270/100000031",
      })
    ).toBe("html");
    // A still alone, or a live view the page only links, is checked or not played.
    expect(uncheckedMediaOf({ playable: null, liveView: null })).toBeNull();
    expect(
      uncheckedMediaOf({
        playable: null,
        liveView: "http://generator.example/1",
      })
    ).toBeNull();
  });

  it("gives the Record block one plain line for a video and for an HTML work", () => {
    expect(
      mediaCheckText({
        playable: playable("video", "https://media.6529.io/v.mp4"),
        liveView: null,
      })
    ).toBe(
      "The browser checks each still image against its record before showing it. The video plays without that check."
    );
    expect(
      mediaCheckText({
        playable: playable("html", "https://ipfs.io/ipfs/bafy/index.html"),
        liveView: null,
      })
    ).toBe(
      "The browser checks each still image against its record before showing it. This work runs without that check."
    );
    expect(mediaCheckText({ playable: null, liveView: null })).toBeNull();
  });
});

describe("series metadata", () => {
  const series = {
    slug: "century",
    href: "/museum/network/series/century",
    title: "CENTURY",
    artists: [reasLink],
    essay: null,
    works: [work({ id: "a", date: "2021" }), work({ id: "b", date: "2023" })],
  } as unknown as CatalogueSeries;

  it("describes the series, its works and their dates", () => {
    expect(seriesDescription(series)).toBe(
      "CENTURY is a series by Casey Reas. The 6529 Network Museum holds 2 works from it. The works are dated 2021 to 2023."
    );
    const pending = {
      ...series,
      artists: [],
      works: [work({ id: "c", status: "coming", date: "2024" })],
    } as unknown as CatalogueSeries;
    expect(seriesDescription(pending)).toBe(
      "CENTURY is a series of works. The 6529 Network Museum catalogue includes one work from it. The work is dated 2024."
    );
  });

  it("describes the series as a schema.org Collection", () => {
    const data = seriesJsonLd(series, lookup);
    expect(data).toMatchObject({
      "@type": "Collection",
      name: "CENTURY",
      creator: [{ "@type": "Person", name: "Casey Reas" }],
    });
    expect(data["hasPart"]).toHaveLength(2);
  });
});

describe("the Record block's words", () => {
  it("writes a token in words, never as a bare CAIP-19 string", () => {
    expect(
      tokenText("eip155:1/erc721:0xd0b67acc0e5918192b158c1647dad5782e6f4fb5/46")
    ).toBe("ERC-721 token 46, contract 0xd0b6…4fb5");
    expect(
      tokenText("eip155:1/erc1155:0xd0b67acc0e5918192b158c1647dad5782e6f4fb5/7")
    ).toBe("ERC-1155 token 7, contract 0xd0b6…4fb5");
    expect(tokenText("not a token")).toBeNull();
  });

  it("names each registry record by what it is", () => {
    const line = (kind: CatalogueRecordLine["kind"], label: string) =>
      ({
        label,
        kind,
        date: null,
        text: null,
      }) as unknown as CatalogueRecordLine;
    expect(recordLineLabel(line("rights", "Rights statement"))).toBe(
      "Rights record"
    );
    expect(recordLineLabel(line("payment", "Event"))).toBe("Payment record");
    expect(recordLineLabel(line("transfer", "Event"))).toBe("Transfer record");
    expect(recordLineLabel(line("other", "Condition report"))).toBe(
      "Condition report"
    );
  });

  it("says when an In Copyright work's record names no holder", () => {
    const rights = (terms: string | null) => ({
      rights: { status: "in_copyright", licence: "In Copyright", terms },
      copyright: null,
    });
    expect(rightsHolderUnnamed(rights(null))).toBe(true);
    expect(rightsHolderUnnamed(rights("Copyright stays with Reuben Wu."))).toBe(
      false
    );
    expect(
      rightsHolderUnnamed({ ...rights(null), copyright: "© David Seymour" })
    ).toBe(false);
    expect(
      rightsHolderUnnamed({
        rights: { status: "public_domain", licence: "CC0 1.0", terms: null },
        copyright: null,
      })
    ).toBe(false);
  });
});

describe("the platform project line", () => {
  // Each project's `platform_project`, as the release builder writes it.
  const project = (
    field: Record<string, unknown>
  ): CataloguePlatformProject => {
    const parsed = platformProjectOf({
      platform: "Art Blocks",
      status: "verified",
      as_of: "2026-12-06T23:12:23Z",
      ...field,
    });
    if (parsed === null) throw new Error("fixture does not parse");
    return parsed;
  };
  const squiggle = project({
    contract: "eip155:1:0x059edd72cd353df5106d2b9cc5ab83a52287ac3a",
    contract_name: "Art Blocks",
    project_id: 0,
    art_blocks: {
      vertical_name: "curated",
      vertical_display_name: "curated",
      heritage_curation_status: "curated series 1",
      ab500: true,
    },
  });
  const emptyRooms = project({
    contract: "eip155:1:0x145789247973c5d612bf121e9e4eef84b63eb707",
    contract_name: "Art Blocks x Bright Moments",
    project_id: 1,
    art_blocks: {
      vertical_name: "artblocksxbrightmoments",
      vertical_display_name: "Art Blocks × Bright Moments",
      heritage_curation_status: "ab500",
      ab500: true,
    },
  });
  const themesAndVariations = project({
    contract: "eip155:1:0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d",
    contract_name: "Sothebys Gen Art",
    project_id: 0,
    art_blocks: {
      vertical_name: "flex",
      vertical_display_name: "flex",
      heritage_curation_status: null,
      ab500: false,
    },
  });
  const exNihilo = project({
    contract: "eip155:1:0x0000000c687daed0fba60d1dba4e5f6149e8b894",
    contract_name: "Art Blocks Studio | 92",
    project_id: 0,
    art_blocks: {
      vertical_name: "studio",
      vertical_display_name: "studio",
      heritage_curation_status: null,
      ab500: false,
    },
  });

  it("writes the Chromie Squiggle's project, its Curated Series in place of the category", () => {
    expect(platformProjectText(squiggle)).toBe(
      "Art Blocks project 0 on the contract “Art Blocks” (0x059e…ac3a) · Curated Series 1 · Art Blocks 500"
    );
  });

  it("writes 923 EMPTY ROOMS' project with Art Blocks' name for the collaboration", () => {
    expect(platformProjectText(emptyRooms)).toBe(
      "Art Blocks project 1 on the contract “Art Blocks x Bright Moments” (0x1457…b707) · Art Blocks × Bright Moments · Art Blocks 500"
    );
  });

  it("writes Themes and Variations' Engine project, without the Art Blocks 500 mark", () => {
    expect(platformProjectText(themesAndVariations)).toBe(
      "Art Blocks project 0 on the contract “Sothebys Gen Art” (0xe034…aa5d) · Engine"
    );
  });

  it("writes Ex Nihilo (Cosmos)'s Studio project", () => {
    expect(platformProjectText(exNihilo)).toBe(
      "Art Blocks project 0 on the contract “Art Blocks Studio | 92” (0x0000…b894) · Studio"
    );
  });

  it("leaves out what the record does not give", () => {
    expect(
      platformProjectText(
        project({
          contract: "eip155:1:0x99a9b7c1116f9ceeb1652de04d5969cce509b069",
          project_id: 383,
        })
      )
    ).toBe("Art Blocks project 383 on the contract 0x99a9…b069");
    expect(
      platformProjectText({ ...squiggle, contractName: null, category: null })
    ).toBe(
      "Art Blocks project 0 on the contract 0x059e…ac3a · Curated Series 1 · Art Blocks 500"
    );
    expect(platformProjectText({ ...squiggle, heritageSeries: null })).toBe(
      "Art Blocks project 0 on the contract “Art Blocks” (0x059e…ac3a) · Curated · Art Blocks 500"
    );
    expect(
      platformProjectText({
        ...squiggle,
        category: null,
        heritageSeries: null,
      })
    ).toBe(
      "Art Blocks project 0 on the contract “Art Blocks” (0x059e…ac3a) · Art Blocks 500"
    );
  });

  it("hands the page the short and the full address", () => {
    const parts = platformProjectParts(themesAndVariations, (short, full) => ({
      short,
      full,
    }));
    expect(parts).toContainEqual({
      short: "0xe034…aa5d",
      full: "0xe034bb2b1b9471e11cf1a0a9199a156fb227aa5d",
    });
  });

  it("on screen, breaks a wrapped line only between words of the project and before each “·”", () => {
    const onScreen = (value: typeof squiggle) =>
      platformProjectParts(value, (short) => short, {
        wholeUnits: true,
      }).join("");
    const nb = "\u00a0";
    expect(onScreen(squiggle)).toBe(
      `Art Blocks project 0 on the contract “Art${nb}Blocks” (0x059e…ac3a) ·${nb}Curated${nb}Series${nb}1 ·${nb}Art${nb}Blocks${nb}500`
    );
    expect(onScreen(themesAndVariations)).toBe(
      `Art Blocks project 0 on the contract “Sothebys${nb}Gen${nb}Art” (0xe034…aa5d) ·${nb}Engine`
    );
    expect(onScreen({ ...squiggle, category: null, heritageSeries: null })).toBe(
      `Art Blocks project 0 on the contract “Art${nb}Blocks” (0x059e…ac3a) ·${nb}Art${nb}Blocks${nb}500`
    );
    const longName = "A Contract Name Longer Than Thirty-Two Letters";
    expect(onScreen({ ...themesAndVariations, contractName: longName })).toBe(
      `Art Blocks project 0 on the contract “${longName}” (0xe034…aa5d) ·${nb}Engine`
    );
  });
});

describe("caption dates", () => {
  it("adds the date unless the title already ends with it", () => {
    expect(captionDate({ title: "CENTURY #31", date: "2021" })).toBe("2021");
    expect(
      captionDate({ title: "Ad Campaign, 1975", date: "1975" })
    ).toBeNull();
    expect(captionDate({ title: "Untitled (1975)", date: "1975" })).toBeNull();
    expect(captionDate({ title: "Work 21975", date: "1975" })).toBe("1975");
    expect(captionDate({ title: "Work", date: null })).toBeNull();
  });

  it("adds no date when the title already ends with its year", () => {
    expect(
      captionDate({ title: "Truro, Massachusetts, 1976", date: "12 July 1976" })
    ).toBeNull();
    expect(
      captionDate({ title: "Truro, Massachusetts", date: "12 July 1976" })
    ).toBe("12 July 1976");
    expect(captionDate({ title: "Work 21976", date: "12 July 1976" })).toBe(
      "12 July 1976"
    );
  });
});
