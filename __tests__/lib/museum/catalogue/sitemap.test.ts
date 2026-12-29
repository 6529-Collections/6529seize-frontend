import { museumSitemapEntries } from "@/lib/museum/catalogue/sitemap";

const M = "/museum/network";
const item = (href: string) => ({ href }) as never;

describe("museumSitemapEntries", () => {
  it("lists the fixed pages when the registry cannot be read", () => {
    expect(
      museumSitemapEntries("https://6529.io/", null).map((entry) => entry.url)
    ).toEqual([
      "https://6529.io/museum/network",
      "https://6529.io/museum/network/alexandria",
      "https://6529.io/museum/network/collection",
      "https://6529.io/museum/network/artists",
      "https://6529.io/museum/network/acquisitions",
      "https://6529.io/museum/network/decisions",
      "https://6529.io/museum/network/essays",
      "https://6529.io/museum/network/about",
      "https://6529.io/museum/network/faq",
    ]);
  });

  it("adds every item the catalogue computes, once, and only Museum pages", () => {
    const entries = museumSitemapEntries("https://6529.io", {
      works: [
        item(`${M}/works/6529NM-W-0001`),
        item(`${M}/works/6529NM-W-0001`),
      ],
      artists: [
        item(`${M}/artists/casey-reas`),
        item(`${M}/organizations/magnum-photos`),
      ],
      acquisitions: [item(`${M}/acquisitions/the-system-in-seven-states`)],
      series: [item(`${M}/series/century`)],
      decisions: [item(`${M}/decisions/1296797`)],
      policies: [item(`${M}/policies/donation-acceptance`)],
      essays: [item(`${M}/essays/a-field-of-practice`), item("/elsewhere")],
      aboutTexts: [item(`${M}/about/open-museum`)],
    });
    const urls = entries.map((entry) => entry.url);

    expect(urls).toHaveLength(9 + 9);
    expect(urls).toEqual(
      expect.arrayContaining([
        "https://6529.io/museum/network/works/6529NM-W-0001",
        "https://6529.io/museum/network/artists/casey-reas",
        "https://6529.io/museum/network/organizations/magnum-photos",
        "https://6529.io/museum/network/acquisitions/the-system-in-seven-states",
        "https://6529.io/museum/network/series/century",
        "https://6529.io/museum/network/decisions/1296797",
        "https://6529.io/museum/network/policies/donation-acceptance",
        "https://6529.io/museum/network/essays/a-field-of-practice",
        "https://6529.io/museum/network/about/open-museum",
      ])
    );
    expect(urls).not.toContain("https://6529.io/elsewhere");
    expect(entries[0]).toMatchObject({ priority: 0.75 });
  });

  it("adds the Chromie Squiggle exhibition's rooms and token pages", () => {
    const empty = {
      works: [],
      artists: [],
      acquisitions: [],
      decisions: [],
      policies: [],
      essays: [],
      aboutTexts: [],
    };
    const urls = museumSitemapEntries("https://6529.io", {
      ...empty,
      series: [
        {
          href: `${M}/series/chromie-squiggle`,
          slug: "chromie-squiggle",
        } as never,
      ],
    }).map((entry) => entry.url);
    expect(urls).toHaveLength(9 + 1 + 9 + 10_000);
    expect(urls).toEqual(
      expect.arrayContaining([
        "https://6529.io/museum/network/series/chromie-squiggle/squiggles",
        "https://6529.io/museum/network/series/chromie-squiggle/acquisition",
        "https://6529.io/museum/network/series/chromie-squiggle/squiggles/0",
        "https://6529.io/museum/network/series/chromie-squiggle/squiggles/9999",
      ])
    );
    const century = museumSitemapEntries("https://6529.io", {
      ...empty,
      series: [{ href: `${M}/series/century`, slug: "century" } as never],
    });
    expect(century).toHaveLength(9 + 1);
  });
});
