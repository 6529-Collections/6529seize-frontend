import { act, render } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { museumDay } from "@/components/museum/catalogue/museumText";
import { collectionToday } from "@/app/museum/network/about/aboutFigures";
import {
  essayDescription,
  essayExcerpt,
  essayPublicationDay,
  essayPublishedOn,
  sortEssays,
} from "@/app/museum/network/essays/essayList";
import {
  policyAdoption,
  policyDescription,
} from "@/app/museum/network/policies/policyFacts";
import type {
  CatalogueCounts,
  CatalogueDecision,
  CatalogueEssay,
  CataloguePolicy,
} from "@/lib/museum/catalogue/types";
import { acquisition, artist, work } from "./home/fixture";

function policy(overrides: Partial<CataloguePolicy> = {}): CataloguePolicy {
  return {
    slug: "collecting",
    href: "/museum/network/policies/collecting",
    title: "Collecting policy",
    text: { title: "Collecting policy", markdown: "", published: null },
    adoptedBy: {
      label: "Adopt a collecting policy",
      href: "/museum/network/decisions/12",
    },
    ...overrides,
  } as unknown as CataloguePolicy;
}

function essay(
  slug: string,
  published: string | null,
  markdown = `# ${slug}\n\nThe first sentence of ${slug}. The second.`
): CatalogueEssay {
  return {
    slug,
    href: `/museum/network/essays/${slug}`,
    title: slug,
    text: {
      title: slug,
      markdown,
      published,
      path: null,
      proof: { versionCount: 1 },
    },
    about: [],
  } as unknown as CatalogueEssay;
}

const decisions = [
  {
    id: "12",
    href: "/museum/network/decisions/12",
    date: "2026-10-02",
    type: "policyAdoption",
    title: "Collecting policy",
    decidedBy: "museum",
  },
] as unknown as CatalogueDecision[];

describe("policy facts", () => {
  it("names and dates the adoption from the adopting decision", () => {
    const adoption = policyAdoption(policy(), decisions);
    expect(adoption?.date).toBe("2026-10-02");
    expect(adoption?.decision.href).toBe("/museum/network/decisions/12");
    expect(render(adoption?.decision.label).container.textContent).toBe(
      "Policy adoption: Collecting policy"
    );
  });

  it("keeps the localized kind before a decision's own title", async () => {
    await loadLocaleMessages("fr-FR");
    const own = decisions.map((item) => ({
      ...item,
      title: "Collecting policy",
      ownTitle: true,
    }));
    const { container } = render(policyAdoption(policy(), own)?.decision.label);
    expect(container.textContent).toBe("Policy adoption: Collecting policy");
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(container.textContent).toBe(
        "Adoption de politique : Collecting policy"
      );
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("keeps the link's label and no date when the catalogue lacks the decision", () => {
    expect(policyAdoption(policy(), [])).toEqual({
      decision: {
        label: "Adopt a collecting policy",
        href: "/museum/network/decisions/12",
      },
      date: null,
    });
  });

  it("returns null for a policy with no adopting decision", () => {
    expect(policyAdoption(policy({ adoptedBy: null }), decisions)).toBeNull();
  });

  it("writes a description of at most 160 characters, with no stock tail", () => {
    for (const [item, adoption] of [
      [policy(), policyAdoption(policy(), decisions)],
      [policy(), policyAdoption(policy(), [])],
      [policy({ adoptedBy: null, title: "Rights" }), null],
    ] as const) {
      const description = policyDescription(item, adoption);
      expect(description.length).toBeLessThanOrEqual(160);
      expect(description).not.toMatch(/Provenance registry/u);
    }
    expect(
      policyDescription(policy(), policyAdoption(policy(), decisions))
    ).toContain("on 2 October 2026");
  });
});

describe("essays", () => {
  it("puts dated essays newest first, then undated ones A to Z", () => {
    const sorted = sortEssays([
      essay("Zebra", null),
      essay("Older", "2026-01-10"),
      essay("Apple", null),
      essay("Newer", "2026-11-01"),
    ]);
    expect(sorted.map((item) => item.slug)).toEqual([
      "Newer",
      "Older",
      "Apple",
      "Zebra",
    ]);
  });

  it("excerpts the first sentence", () => {
    expect(essayExcerpt(essay("Grid", null))).toBe(
      "The first sentence of Grid."
    );
  });

  it("prints the essay's own publication date over its record's date", async () => {
    await loadLocaleMessages("de-DE");
    const own = essay(
      "Dated",
      "2026-08-15",
      [
        "# Dated",
        "",
        "- Version: 1.1.4",
        "- Publication date: 2026-08-04",
        "",
        "The argument begins here.",
      ].join("\n")
    );
    expect(essayPublishedOn(own)).toBe("4 August 2026");
    const { container } = render(museumDay(essayPublicationDay(own)));
    const description = essayDescription(own);
    expect(container.textContent).toBe("4 August 2026");
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(container.textContent).toBe("4. August 2026");
      expect(essayDescription(own)).toBe(description);
    } finally {
      act(() => saveLanguagePreference(null));
    }
    expect(essayPublishedOn(essay("Plain", "2026-08-15"))).toBe(
      "15 August 2026"
    );
  });

  it("excerpts past opening fields and a contents line", () => {
    const fielded = essay(
      "Fielded",
      null,
      [
        "# Fielded",
        "",
        "6529 Network Museum — project essay Version: 2.4.0 Publication status: Revised publication copy",
        "",
        "[Overview](#overview) · [Method](#method) · [Sources](#sources)",
        "",
        "The essay opens here. Then more.",
      ].join("\n")
    );
    expect(essayExcerpt(fielded)).toBe("The essay opens here.");
  });

  it("skips a publication line whose edition number has full stops", () => {
    const published = essay(
      "conflict",
      null,
      [
        "# Conflict at Its Edges",
        "",
        "*6529 Network Museum, Curatorial Research · Edition 1.0.0 · Published 9 August 2026 · Research through 9 August 2026 · Publication record and suggested citation*",
        "",
        "These five photographs show conflict at a remove from battle. More follows.",
      ].join("\n")
    );
    expect(essayExcerpt(published)).toBe(
      "These five photographs show conflict at a remove from battle."
    );
  });

  it("writes a description of 110 to 160 characters", () => {
    const description = essayDescription(essay("On the grid", "2026-11-01"));
    expect(description).toBe(
      "On the grid, an essay published by the 6529 Network Museum on 1 November 2026. The first sentence of On the grid."
    );
    expect(description.length).toBeGreaterThanOrEqual(110);
    expect(description.length).toBeLessThanOrEqual(160);
  });
});

describe("about figures", () => {
  it("counts what the home page counts", () => {
    const counts = {
      works: 29,
      worksInCollection: 13,
      worksComing: 0,
      artists: 23,
      acquisitions: 4,
      decisions: 6,
      texts: 186,
      records: 589,
    } satisfies CatalogueCounts;
    const held = work("held");
    const picked = work("picked", { status: null });
    expect(
      collectionToday({
        counts,
        artists: [
          artist("Casey Reas", [], { works: [held] }),
          artist("Open Call Artist", [], { works: [picked] }),
          artist("Coming Artist", [], {
            works: [work("coming", { status: "coming" })],
          }),
          artist("Magnum Photos", [], { isOrganization: true, works: [held] }),
        ],
        acquisitions: [
          acquisition("reas", "gift", [held]),
          acquisition("keys-and-gates", "openCall", [picked], {
            status: null,
          }),
        ],
      })
    ).toEqual({
      works: 13,
      coming: 0,
      // People with a work in the Collection or coming: Casey Reas and the
      // coming artist. The open call's pick has no status, and an
      // organization is no artist of the count.
      artists: 2,
      acquisitions: 1,
      decisions: 6,
    });
  });
});
