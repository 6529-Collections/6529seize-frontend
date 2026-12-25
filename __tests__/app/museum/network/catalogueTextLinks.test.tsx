import { render, screen } from "@testing-library/react";
import { splitLeadingFields } from "@/app/museum/network/_reading/editorialFields";
import { textLinkResolver } from "@/app/museum/network/_reading/textLinks";
import {
  organizationHoldings,
  sortHoldings,
} from "@/app/museum/network/artists/_components/artistData";
import { decisionWorks } from "@/app/museum/network/decisions/decisionList";
import { MuseumMarkdown } from "@/components/museum/MuseumMarkdown";
import { recordTypeText } from "@/components/museum/catalogue/RecordProof";
import { sourceFileResolver } from "@/lib/museum/catalogue/sourceFiles";
import type {
  Catalogue,
  CatalogueArtist,
  CatalogueWork,
} from "@/lib/museum/catalogue/types";

function lookup<T>(value: T | null) {
  return () => value;
}

const catalogue = {
  hrefForPath: (path: string) =>
    ({
      "records/artists/casey-reas/study.md":
        "/museum/network/artists/casey-reas",
      "/museum/network/onchain/works/w-1": "/museum/network/works/w-1",
      "records/works/w-1/source-work.md": "/museum/network/works/w-1",
    })[path] ?? null,
  hrefForSourceFile: sourceFileResolver({
    "records/accessions/2026-001/report.json":
      "bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me",
    "records/works/w-1/source-work.md":
      "bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me",
  }),
  workById: (id: string) => (id === "w-2" ? {} : null),
  artistBySlug: lookup(null),
  organizationBySlug: lookup(null),
  acquisitionBySlug: lookup(null),
  seriesBySlug: lookup(null),
  decisionById: lookup(null),
  policyBySlug: lookup(null),
  essayBySlug: lookup(null),
  aboutTextBySlug: (slug: string) => (slug === "open-museum" ? {} : null),
} as unknown as Catalogue;

describe("editorial fields", () => {
  it("moves a leading field list and a run-on field paragraph", () => {
    const body = [
      "- **Version:** 1.5.0",
      "- Publication status: Published manuscript",
      "",
      "6529 Network Museum — project essay Version: 2.4.0 Publication status: Revised",
      "",
      "The label begins here.",
    ].join("\n");
    const { fields, body: rest } = splitLeadingFields(body);
    expect(rest).toBe("The label begins here.");
    expect(fields).toContain("Version:** 1.5.0");
    expect(fields).toContain("Version: 2.4.0");
  });

  it("leaves a text that opens with prose alone", () => {
    expect(splitLeadingFields("Prose first.\n\n- Version: 1")).toEqual({
      fields: null,
      body: "Prose first.\n\n- Version: 1",
    });
  });
});

describe("text links", () => {
  const resolve = textLinkResolver(catalogue);

  it("resolves repository paths and old addresses through the catalogue", () => {
    expect(resolve("records/artists/casey-reas/study.md")).toBe(
      "/museum/network/artists/casey-reas"
    );
    expect(resolve("/museum/network/onchain/works/w-1#label")).toBe(
      "/museum/network/works/w-1"
    );
  });

  it("keeps current Museum addresses the catalogue has, and drops the rest", () => {
    expect(resolve("/museum/network/works/w-2")).toBe(
      "/museum/network/works/w-2"
    );
    expect(resolve("/museum/network/collection")).toBe(
      "/museum/network/collection"
    );
    expect(resolve("/museum/network/about/open-museum")).toBe(
      "/museum/network/about/open-museum"
    );
    expect(resolve("/museum/network/about/gone")).toBeNull();
    expect(resolve("/museum/network/works/gone")).toBeNull();
    expect(resolve("/museum/network/old-page")).toBeNull();
  });

  it("renders resolved links, and unresolved ones as words", () => {
    render(
      <MuseumMarkdown
        sourcePath="records/accessions/2026-001/essay.md"
        resolveLink={resolve}
      >
        {[
          "See [the study](../../artists/casey-reas/study.md), [an old page](/museum/network/old-page) and [the site](https://example.org).",
          "",
          "Browse: [Curated Acquisition](../x/index.md) · [Research Publication](../y/index.md)",
          "",
          "Sources: [the report](report.json), [its GitHub copy](https://github.com/6529-Collections/6529networkmuseum/blob/main/records/accessions/2026-001/report.json), [a missing file](missing.json) and [the issues](https://github.com/6529-Collections/6529networkmuseum/issues).",
        ].join("\n")}
      </MuseumMarkdown>
    );
    expect(screen.getByRole("link", { name: "the study" })).toHaveAttribute(
      "href",
      "/museum/network/artists/casey-reas"
    );
    expect(screen.queryByRole("link", { name: "an old page" })).toBeNull();
    expect(screen.getByText("an old page")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "the site" })).toHaveAttribute(
      "href",
      "https://example.org"
    );
    expect(screen.queryByText(/Browse/u)).toBeNull();
    const ipfs =
      "https://media.6529.io/ipfs/bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me";
    expect(screen.getByRole("link", { name: "the report" })).toHaveAttribute(
      "href",
      ipfs
    );
    expect(
      screen.getByRole("link", { name: "its GitHub copy" })
    ).toHaveAttribute("href", ipfs);
    expect(screen.queryByRole("link", { name: "a missing file" })).toBeNull();
    expect(screen.queryByRole("link", { name: "the issues" })).toBeNull();
    expect(screen.getByText("the issues")).toBeInTheDocument();
  });

  it("sends a repository file with no page to its IPFS copy, or nowhere", () => {
    expect(resolve("records/accessions/2026-001/report.json")).toBe(
      "https://media.6529.io/ipfs/bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me"
    );
    expect(resolve("records/accessions/2026-001/missing.json")).toBeNull();
  });

  it("never links a text to the page it sits on: the cited file's IPFS copy instead", () => {
    // On another page, the cited record still opens the work page.
    expect(resolve("records/works/w-1/source-work.md")).toBe(
      "/museum/network/works/w-1"
    );
    const onWork = textLinkResolver(catalogue, "/museum/network/works/w-1");
    expect(onWork("records/works/w-1/source-work.md")).toBe(
      "https://media.6529.io/ipfs/bafkreiglihffhmcnoxgdbttcoguyqu5czkq4qw3gwjwc4cxqtpuwldd5me"
    );
    // A self link with no IPFS copy, or a current address of this page, is words.
    expect(onWork("/museum/network/onchain/works/w-1")).toBeNull();
    expect(onWork("/museum/network/works/w-1#notes")).toBeNull();
  });
});

function work(
  id: string,
  overrides: Partial<CatalogueWork> = {}
): CatalogueWork {
  return {
    id,
    href: `/museum/network/works/${id}`,
    title: id,
    artists: [],
    copyright: null,
    creditLine: null,
    acquisition: null,
    ...overrides,
  } as unknown as CatalogueWork;
}

describe("organization holdings", () => {
  const magnum = {
    name: "Magnum Photos",
    href: "/museum/network/organizations/magnum-photos",
    works: [],
  } as unknown as CatalogueArtist;
  const conflict = {
    label: "Conflict at Its Edges",
    href: "/museum/network/acquisitions/conflict-at-its-edges",
  };

  const photographs = [
    work("p-1", {
      copyright: "© Susan Meiselas / Magnum Photos",
      artists: [
        {
          label: "Susan Meiselas",
          href: "/museum/network/artists/susan-meiselas",
        },
      ],
      acquisition: conflict,
    }),
    work("p-2", {
      copyright: "© Bruce Davidson / Magnum Photos",
      artists: [
        {
          label: "Bruce Davidson",
          href: "/museum/network/artists/bruce-davidson",
        },
      ],
      acquisition: conflict,
    }),
  ];

  it("lists the works the organization's records link, with their artists and acquisitions", () => {
    const linked = { ...magnum, works: photographs } as CatalogueArtist;
    const holdings = organizationHoldings(
      "en-US",
      { works: [...photographs, work("other", { copyright: "© Casey Reas" })] },
      linked
    );
    expect(holdings.basis).toBe("linked");
    expect(holdings.works.map((item) => item.id)).toEqual(["p-1", "p-2"]);
    expect(holdings.artists.map((link) => link.label)).toEqual([
      "Bruce Davidson",
      "Susan Meiselas",
    ]);
    expect(holdings.acquisitions).toEqual([conflict]);
  });

  it("falls back to the works whose credit lines name the organization, and says so", () => {
    const works = [
      ...photographs,
      work("other", { copyright: "© Casey Reas" }),
      // A longer name that contains the organization's is not a credit to it.
      work("lookalike", { creditLine: "Gift of Magnum Photosynthesis Ltd" }),
    ];
    const holdings = organizationHoldings("en-US", { works }, magnum);
    expect(holdings.basis).toBe("credited");
    expect(holdings.works.map((item) => item.id)).toEqual(["p-1", "p-2"]);
    expect(holdings.acquisitions).toEqual([conflict]);
  });

  it("sorts public holdings A to Z by institution", () => {
    expect(
      sortHoldings("en-US", [
        {
          institution: "Whitney Museum, New York",
          work: null,
          href: "https://a",
        },
        {
          institution: "Centre Pompidou, Paris",
          work: "Untitled",
          href: "https://b",
        },
      ]).map((holding) => holding.institution)
    ).toEqual(["Centre Pompidou, Paris", "Whitney Museum, New York"]);
  });
});

describe("decision works", () => {
  it("takes the works of the decision's acquisitions, each once", () => {
    const shared = work("w-1");
    const works = decisionWorks(
      {
        acquisitions: [
          { href: "/a/1", works: [shared, work("w-2")] },
          { href: "/a/2", works: [shared] },
          { href: "/a/3", works: [work("w-3")] },
        ],
      } as unknown as Pick<Catalogue, "acquisitions">,
      {
        acquisitions: [
          { label: "1", href: "/a/1" },
          { label: "2", href: "/a/2" },
        ],
      }
    );
    expect(works.map((item) => item.id)).toEqual(["w-1", "w-2"]);
  });
});

describe("record words", () => {
  it("names records in a visitor's words, never schema literals", () => {
    expect(recordTypeText("PRV_ENTITY", "work")).toBe("Work record");
    expect(recordTypeText("PRV_ENTITY", "agent")).toBe("Artist record");
    expect(recordTypeText("PRV_OBSERVATION", "api_status")).toBe("Vote result");
    expect(recordTypeText("PRV_DOCUMENT", "policy_text")).toBe("Text");
    expect(recordTypeText("PRV_EVENT", "sale")).toBe("Payment");
    expect(recordTypeText("PRV_OBSERVATION", "render_capture")).toBe(
      "Observation"
    );
    expect(recordTypeText("PRV_UNKNOWN", "thing")).toBeNull();
  });
});

describe("links into the Chromie Squiggle exhibition", () => {
  const withSeries = {
    ...catalogue,
    seriesBySlug: (slug: string) => (slug === "chromie-squiggle" ? {} : null),
  } as unknown as Catalogue;
  const S = "/museum/network/series/chromie-squiggle";

  it("keeps a room address, with its fragment, and a token page", () => {
    const resolve = textLinkResolver(withSeries);
    expect(resolve(`${S}/types#type-ribbed`)).toBe(`${S}/types#type-ribbed`);
    expect(resolve(`${S}/day-0`)).toBe(`${S}/day-0`);
    expect(resolve(`${S}/squiggles/6529`)).toBe(`${S}/squiggles/6529`);
  });

  it("refuses rooms and tokens that do not exist", () => {
    const resolve = textLinkResolver(withSeries);
    expect(resolve(`${S}/gift-shop`)).toBeNull();
    expect(resolve(`${S}/squiggles/10000`)).toBeNull();
    expect(resolve(`${S}/types/6529`)).toBeNull();
    expect(textLinkResolver(catalogue)(`${S}/types`)).toBeNull();
  });
});
