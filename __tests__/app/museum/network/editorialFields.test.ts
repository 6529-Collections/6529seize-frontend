import {
  separateFieldLines,
  withEditorialFieldsAtFoot,
  withoutOwnContents,
} from "@/app/museum/network/_reading/editorialFields";
import { layoutOnchainText } from "@/lib/museum/onchain/textLayout";

const layout = (markdown: string) =>
  withEditorialFieldsAtFoot(
    layoutOnchainText(markdown, (number) => `#note-${number}`)
  );

// The opening of CENTURY #31's catalogue entry, as the registry holds it.
const CENTURY_ENTRY = `# Casey Reas, *CENTURY #31*, 2021

- **Accession:** 6529NM.2026.001.01
- **Version:** 1.5.0
- **Publication date:** 2026-08-02
- **Institutional author:** 6529 Network Museum
- **Publication status:** Published manuscript
- **Credit:** Gift of punk6529
- **Research cutoff:** 2 August 2026

## Label

*CENTURY #31* first appears as an image under pressure.

## Extended entry

The first encounter with *CENTURY #31* is frontal and congested.
`;

// The opening of the CENTURY series essay: field lines with no list markers.
const CENTURY_ESSAY = `# CENTURY: The Cut That Keeps Happening

**6529 Network Museum — project essay**
**Version:** 2.4.0
**Publication status:** Revised publication copy
**Publication date:** 2026-08-02
**Institutional authorship:** 6529 Network Museum
**Research cutoff:** 2026-08-02
**Museum works discussed:** *CENTURY* #31, #724, and #401 (Casey REAS, 2021)

In *CENTURY*, Casey Reas takes one decisive operation of twentieth-century abstraction.

## The cut is not finished

Reas has said that the 2021 Art Blocks project grew from an encounter.
`;

describe("withEditorialFieldsAtFoot", () => {
  it("moves a bulleted block of record fields from above the label into the history", () => {
    const result = layout(CENTURY_ENTRY);
    expect(result.body.startsWith("## Label")).toBe(true);
    expect(result.body).not.toContain("Version");
    expect(result.history).toContain("**Version:** 1.5.0");
    expect(result.history).toContain("**Credit:** Gift of punk6529");
  });

  it("moves field lines that would run together into the history, one per line", () => {
    const result = layout(CENTURY_ESSAY);
    expect(result.body.startsWith("In *CENTURY*, Casey Reas")).toBe(true);
    expect(result.history).toContain("**Version:** 2.4.0  \n");
    expect(result.history).toContain("Museum works discussed");
  });
});

describe("separateFieldLines", () => {
  it("puts consecutive bold field lines on their own lines", () => {
    const markdown = [
      "**Selection:** place 1  ",
      "**Source alias:** OUT-001",
      "**Submitted location/date:** Cologne, Germany  ",
      "**Medium:** digital photograph",
      "",
      "A paragraph that **mentions:** a field.",
    ].join("\n");
    expect(separateFieldLines(markdown)).toBe(
      [
        "**Selection:** place 1  ",
        "**Source alias:** OUT-001  ",
        "**Submitted location/date:** Cologne, Germany  ",
        "**Medium:** digital photograph",
        "",
        "A paragraph that **mentions:** a field.",
      ].join("\n")
    );
  });

  it("leaves fenced code alone", () => {
    const markdown = "```\n**A:** 1\n**B:** 2\n```";
    expect(separateFieldLines(markdown)).toBe(markdown);
  });
});

describe("withoutOwnContents", () => {
  const sections = ["Overview", "Selection method", "Working lessons", "Related research"]
    .map((heading) => `## ${heading}\n\nText.`)
    .join("\n\n");

  it("drops a text's own contents section when the page lists the contents", () => {
    const body = `## Contents\n\n[Overview](#overview) · [Revision history](#revision-history)\n\n${sections}`;
    const result = withoutOwnContents(body);
    expect(result).not.toContain("Contents");
    expect(result.startsWith("## Overview")).toBe(true);
  });

  it("keeps it when the text is too short for a page contents list", () => {
    const body = "## Contents\n\n[Overview](#overview)\n\n## Overview\n\nText.";
    expect(withoutOwnContents(body)).toBe(body);
  });
});
