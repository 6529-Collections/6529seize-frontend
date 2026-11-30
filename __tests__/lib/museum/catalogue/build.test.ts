/**
 * @jest-environment node
 */
import { extendedSnapshot } from "@/__tests__/lib/museum/onchain/extendedFixture";
import { buildCatalogue } from "@/lib/museum/catalogue/build";
import type { Catalogue } from "@/lib/museum/catalogue/types";
import {
  buildOnchainMuseumView,
  type OnchainLabeler,
} from "@/lib/museum/onchain/presentation";

const labeler: OnchainLabeler = {
  entityGroup: (key) => `group:${key}`,
  entitySingular: (key) => `entity:${key}`,
  family: (recordType) => `family:${recordType}`,
  recordKind: (family, kind) => `${family}/${kind}`,
  recordKindPlural: (family, kind) => `${family}/${kind}s`,
  documentKind: (kind) => `document:${kind}`,
  relation: (kind, source, target) => `${source} [${kind}] ${target}`,
  dated: (kind, isoDate) => `${kind} ${isoDate.slice(0, 10)}`,
  textGroup: (kind) => `texts:${kind}`,
  unverifiedGroup: () => "unverified",
};

let catalogue: Catalogue;

beforeAll(async () => {
  const snapshot = await extendedSnapshot();
  catalogue = buildCatalogue(
    buildOnchainMuseumView(snapshot, {
      labeler,
      compare: (left, right) => left.localeCompare(right, "en-US"),
    })
  );
});

describe("buildCatalogue", () => {
  it("gives every work an address under /museum/network/works", () => {
    expect(catalogue.works.length).toBeGreaterThan(0);
    for (const work of catalogue.works) {
      expect(work.href).toBe(
        `/museum/network/works/${encodeURIComponent(work.id)}`
      );
      expect(catalogue.workById(work.id)).toBe(work);
      expect(catalogue.hrefForSubject(work.proof.subjectId)).toBe(work.href);
    }
  });

  it("states a status only when the records establish one", () => {
    for (const work of catalogue.works) {
      expect([null, "inCollection", "coming", "proposed"]).toContain(
        work.status
      );
    }
    const counted = catalogue.works.filter(
      (work) => work.status === "inCollection"
    ).length;
    expect(catalogue.counts.worksInCollection).toBe(counted);
  });

  it("links works, artists and acquisitions to each other", () => {
    for (const artist of catalogue.artists) {
      for (const work of artist.works) {
        expect(work.artists.map((item) => item.href)).toContain(artist.href);
      }
    }
    for (const acquisition of catalogue.acquisitions) {
      expect(catalogue.acquisitionBySlug(acquisition.slug)).toBe(acquisition);
      for (const work of acquisition.works) {
        expect(work.acquisition?.href).toBe(acquisition.href);
      }
    }
  });

  it("keeps internal values off the work's display fields", () => {
    for (const work of catalogue.works) {
      expect(work.title).not.toMatch(/^6529NM[-.]/u);
      expect(work.date ?? "").not.toMatch(/not established/iu);
      expect(work.medium ?? "").not.toMatch(/not yet|submission|pending/iu);
      if (work.copyright !== null)
        expect(work.copyright.startsWith("©")).toBe(true);
    }
  });

  it("redirects the old addresses the records carry to their new homes", () => {
    for (const [from, to] of catalogue.redirects) {
      expect(from.startsWith("/museum/network/")).toBe(true);
      expect(to.startsWith("/museum/network")).toBe(true);
      expect(from).not.toBe(to);
    }
  });

  it("states the statuses the release-2 records establish", () => {
    const byTitle = (title: string) =>
      catalogue.works.find((work) => work.title === title);
    expect(byTitle("CENTURY #31")?.status).toBe("inCollection");
    // This fixture places Take the Key! in the Collection (member_of 6529NM-C-0001);
    // the live release 2 has no such relation, and the work has no status there.
    expect(byTitle("Take the Key!")?.status).toBe("inCollection");
  });

  it("types each decision and says who decided it", () => {
    const accession = catalogue.decisions.find(
      (item) => item.type === "accession"
    );
    expect(accession).toMatchObject({
      decidedBy: "museum",
      outcome: null,
      voters: null,
    });
    for (const decision of catalogue.decisions) {
      expect(["network", "museum"]).toContain(decision.decidedBy);
      if (decision.decidedBy === "museum") expect(decision.outcome).toBeNull();
    }
    const hrefs = catalogue.decisions.map((item) => item.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("gives every page a unique address and every link a page", () => {
    const kinds = [
      catalogue.works,
      catalogue.artists,
      catalogue.acquisitions,
      catalogue.series,
      catalogue.decisions,
      catalogue.policies,
      catalogue.essays,
    ];
    const pages = new Set<string>([
      "/museum/network/collection",
      "/museum/network/acquisitions",
      "/museum/network/essays",
    ]);
    for (const items of kinds) {
      const hrefs = items.map((item) => item.href);
      expect(new Set(hrefs).size).toBe(hrefs.length);
      for (const href of hrefs) {
        expect(href).toMatch(/^\/museum\/network\/[a-z-]+\/[^/]+$/u);
        pages.add(href);
      }
    }
    const internal: string[] = [];
    const collect = (value: unknown, key = ""): void => {
      if (typeof value === "string") {
        if (key === "href" && value.startsWith("/museum/network"))
          internal.push(value);
      } else if (Array.isArray(value))
        value.forEach((item) => collect(item, key));
      else if (value !== null && typeof value === "object") {
        for (const [name, item] of Object.entries(value))
          if (name !== "subject" && name !== "proof") collect(item, name);
      }
    };
    collect([
      catalogue.works,
      catalogue.artists,
      catalogue.acquisitions,
      catalogue.decisions,
      catalogue.policies,
      catalogue.essays,
      catalogue.series,
    ]);
    expect(internal.filter((href) => !pages.has(href))).toEqual([]);
  });

  it("reports where the catalogue was computed from", () => {
    expect(catalogue.source.source).toBe("fixture");
    expect(catalogue.source.records).toBe(
      catalogue.view.snapshot.records.length
    );
    expect(catalogue.counts.records).toBeLessThanOrEqual(
      catalogue.source.records
    );
  });
});
