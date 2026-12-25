import {
  compareDatesNewestFirst,
  firstSentence,
  fitDescription,
  isoDay,
  listSegments,
  markdownExcerpt,
  museumDate,
  plainHeading,
  truncateAtWord,
} from "@/app/museum/network/_reading/museumText";
import {
  findBySegment,
  segmentCandidates,
} from "@/app/museum/network/_reading/params";

describe("museumDate", () => {
  it("writes a calendar day first, in words", () => {
    expect(museumDate("2026-11-18")).toBe("18 November 2026");
  });

  it("takes the UTC day of an ISO time", () => {
    expect(museumDate("2026-01-05T23:10:00Z")).toBe("5 January 2026");
  });

  it("returns null for a missing, impossible or non-ISO date", () => {
    expect(museumDate(null)).toBeNull();
    expect(museumDate("2026-02-30")).toBeNull();
    expect(museumDate("November 2026")).toBeNull();
  });

  it("keeps the calendar day for isoDay", () => {
    expect(isoDay("2026-11-18T00:00:00Z")).toBe("2026-11-18");
    expect(isoDay("")).toBeNull();
  });
});

describe("compareDatesNewestFirst", () => {
  it("sorts newer first and missing dates last", () => {
    const dates = [
      "2025-01-01",
      null,
      "2026-11-18",
      "not a date",
      "2026-03-02",
    ];
    expect([...dates].sort(compareDatesNewestFirst)).toEqual([
      "2026-11-18",
      "2026-03-02",
      "2025-01-01",
      null,
      "not a date",
    ]);
  });
});

describe("fitDescription", () => {
  const fits = "a".repeat(60) + " " + "b".repeat(60);

  it("takes the first candidate between 110 and 160 characters", () => {
    expect(fitDescription(["too short", fits, `${fits} more`])).toBe(fits);
  });

  it("falls back to the longest short candidate", () => {
    expect(fitDescription(["short", "a little longer", null])).toBe(
      "a little longer"
    );
  });

  it("cuts an overlong candidate at a word, with an ellipsis", () => {
    const long = Array.from({ length: 40 }, (_, index) => `word${index}`).join(
      " "
    );
    const result = fitDescription([long]);
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result.endsWith("…")).toBe(true);
    expect(result).not.toMatch(/\s…$/u);
  });

  it("collapses whitespace", () => {
    expect(fitDescription(["  two\n words  "])).toBe("two words");
  });
});

describe("truncateAtWord", () => {
  it("leaves short text alone", () => {
    expect(truncateAtWord("Short text.", 50)).toBe("Short text.");
  });

  it("drops trailing punctuation before the ellipsis", () => {
    expect(truncateAtWord("One, two, three, four, five", 12)).toBe("One, two…");
  });
});

describe("listSegments", () => {
  it("places each item between the locale's separators", () => {
    const segments = listSegments(["A", "B", "C"]);
    expect(
      segments.map((segment) =>
        segment.kind === "item" ? `[${segment.item}]` : segment.text
      )
    ).toEqual(["[A]", ", ", "[B]", ", and ", "[C]"]);
  });

  it("chooses the conjunction from the actual following title", () => {
    expect(listSegments(["Vista", "Iris"], "es-ES")).toEqual([
      { kind: "item", item: "Vista", index: 0 },
      { kind: "text", text: " e " },
      { kind: "item", item: "Iris", index: 1 },
    ]);
  });

  it("returns the item alone for one item and nothing for none", () => {
    expect(listSegments(["Only"])).toEqual([
      { kind: "item", item: "Only", index: 0 },
    ]);
    expect(listSegments([])).toEqual([]);
  });
});

describe("firstSentence", () => {
  it("stops at the first sentence end", () => {
    expect(firstSentence("First one. Second one.")).toBe("First one.");
  });

  it("does not stop at initials or abbreviations", () => {
    expect(
      firstSentence(
        "Photographed by W. Eugene Smith c. 1952 in Pittsburgh. Then."
      )
    ).toBe("Photographed by W. Eugene Smith c. 1952 in Pittsburgh.");
  });

  it("keeps closing quotes with the sentence", () => {
    expect(firstSentence("He called it “a grid.” It was.")).toBe(
      "He called it “a grid.”"
    );
  });

  it("returns the whole text when there is one sentence", () => {
    expect(firstSentence("No ending")).toBe("No ending");
  });
});

describe("markdownExcerpt", () => {
  it("skips the title, headings and field lines, and strips Markdown", () => {
    const markdown = [
      "# The Grid",
      "",
      "**Author:** Museum staff",
      "**Status:** Published",
      "",
      "## Opening",
      "",
      "Casey Reas wrote [*Century*](https://example.com) in **2021**.[^1] It ran in a browser.",
      "",
      "[^1]: A note.",
    ].join("\n");
    expect(markdownExcerpt(markdown)).toBe("Casey Reas wrote Century in 2021.");
  });

  it("skips front matter, research cutoff lines and revision history", () => {
    const markdown = [
      "---",
      "version: 3",
      "---",
      "",
      "# Title",
      "",
      "Research cutoff: 1 September 2026.",
      "",
      "The photographs were made in 1952.",
      "",
      "## Revision history",
      "",
      "- v1 draft.",
    ].join("\n");
    expect(markdownExcerpt(markdown)).toBe(
      "The photographs were made in 1952."
    );
  });

  it("cuts a long first sentence at a word", () => {
    const sentence = `${"word ".repeat(80).trim()}.`;
    const excerpt = markdownExcerpt(sentence, 60) ?? "";
    expect(excerpt.length).toBeLessThanOrEqual(60);
    expect(excerpt.endsWith("…")).toBe(true);
  });

  it("returns null when there is no prose", () => {
    expect(markdownExcerpt("# Title\n\n- a list\n- only")).toBeNull();
    expect(markdownExcerpt("")).toBeNull();
  });
});

describe("plainHeading", () => {
  it("unwraps emphasis and links", () => {
    expect(plainHeading("On *Century* and [the grid](#grid)")).toBe(
      "On Century and the grid"
    );
  });
});

describe("route segments", () => {
  it("tries the segment as given, then decoded", () => {
    expect(segmentCandidates("a%20b")).toEqual(["a%20b", "a b"]);
    expect(segmentCandidates("%E0%A4%A")).toEqual(["%E0%A4%A"]);
    expect(segmentCandidates("plain")).toEqual(["plain"]);
  });

  it("finds an item under either reading", () => {
    const items = new Map([["keys and gates", 1]]);
    expect(
      findBySegment("keys%20and%20gates", (value) => items.get(value) ?? null)
    ).toBe(1);
    expect(findBySegment("missing", (value) => items.get(value) ?? null)).toBe(
      null
    );
  });
});
