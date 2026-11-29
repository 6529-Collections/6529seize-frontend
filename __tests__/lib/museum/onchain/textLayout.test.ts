/**
 * @jest-environment node
 */
import { layoutOnchainText } from "@/lib/museum/onchain/textLayout";

const href = (number: number) => `#note-${number}`;

const ESSAY = [
  "# The System in Seven States",
  "",
  "## Casey Reas in the 6529 Network Museum",
  "",
  "Three fractured fields.[^b] A second claim.[^a]",
  "",
  "## I. A collection begins",
  "",
  "Code like `[^a]` stays as written.[^b]",
  "",
  "```",
  "[^a] inside a fence",
  "```",
  "",
  "## Notes",
  "",
  "[^a]: First defined, second cited.",
  "[^b]: Cited first, with a [link](https://reas.com/century).",
  "[^c]: Never cited.",
  "",
  "## Selected bibliography",
  "",
  "- Reas, Casey. “CENTURY.”",
  "",
  "## Publication metadata and revision history",
  "",
  "- **Publication date:** 2 August 2026.",
  "- **Version 1.0.0 — 2 August 2026:** completed.",
  "",
  "---",
  "",
  "*Research cutoff: 2 August 2026. This essay interprets the accession.*",
].join("\n");

describe("layoutOnchainText", () => {
  const layout = layoutOnchainText(ESSAY, href);

  it("drops the title and returns the line under it as a subtitle", () => {
    expect(layout.subtitle).toBe("Casey Reas in the 6529 Network Museum");
    expect(layout.body.startsWith("Three fractured fields.")).toBe(true);
    expect(layout.body).not.toContain("The System in Seven States");
  });

  it("numbers notes by first reference and links each reference", () => {
    expect(layout.body).toContain("Three fractured fields.[1](#note-1)");
    expect(layout.body).toContain("A second claim.[2](#note-2)");
    expect(layout.notes.map((note) => note.markdown)).toEqual([
      "Cited first, with a [link](https://reas.com/century).",
      "First defined, second cited.",
      "Never cited.",
    ]);
    expect(layout.notes.map((note) => note.number)).toEqual([1, 2, 3]);
  });

  it("leaves code untouched", () => {
    expect(layout.body).toContain(
      "Code like `[^a]` stays as written.[1](#note-1)"
    );
    expect(layout.body).toContain("[^a] inside a fence");
  });

  it("places the notes under the text's own heading, before what follows", () => {
    expect(layout.notesHeaded).toBe(true);
    expect(layout.body.trimEnd().endsWith("## Notes")).toBe(true);
    expect(layout.after.startsWith("## Selected bibliography")).toBe(true);
    expect(layout.after).not.toContain("Publication metadata");
  });

  it("moves the revision history and research cutoff into the history", () => {
    expect(layout.history).toContain("**Version 1.0.0 — 2 August 2026:**");
    expect(layout.history).toContain("Research cutoff: 2 August 2026");
    expect(layout.history).not.toContain("## Publication metadata");
    expect(layout.after.trimEnd().endsWith("“CENTURY.”")).toBe(true);
  });

  it("adds no history or notes to a plain text", () => {
    const plain = layoutOnchainText(
      "# Alt text\n\nA square generative composition.",
      href
    );
    expect(plain).toEqual({
      subtitle: null,
      body: "A square generative composition.",
      notesHeaded: false,
      notes: [],
      after: "",
      history: null,
    });
  });

  it("keeps a numbered or data heading under the title as a heading", () => {
    expect(
      layoutOnchainText("# Standard\n\n## 1. Purpose\n\nThis sets out.", href)
        .subtitle
    ).toBeNull();
    const data = layoutOnchainText(
      "# *Take the Key!*\n\n## Object data\n\n**Artist:** GulYildiz",
      href
    );
    expect(data.subtitle).toBeNull();
    expect(data.body.startsWith("## Object data")).toBe(true);
  });

  it("gives notes without a heading of their own no heading", () => {
    const bare = layoutOnchainText(
      "# Essay\n\nA claim.[^1]\n\nThe last paragraph.\n\n[^1]: Its source.",
      href
    );
    expect(bare.notesHeaded).toBe(false);
    expect(bare.notes).toEqual([{ number: 1, markdown: "Its source." }]);
    expect(bare.body).toBe("A claim.[1](#note-1)\n\nThe last paragraph.");
  });

  it("folds front matter into the history", () => {
    const withFrontMatter = layoutOnchainText(
      "---\nrecord_id: X-01\nstatus: active\n---\n\n# Web presentation\n\nThe Museum displays it.",
      href
    );
    expect(withFrontMatter.body).toBe("The Museum displays it.");
    expect(withFrontMatter.history).toBe(
      "```yaml\nrecord_id: X-01\nstatus: active\n```"
    );
  });

  it("keeps a research-cutoff item inside a metadata list in place", () => {
    const entry = layoutOnchainText(
      "# Entry\n\n- **Credit:** Gift of punk6529\n- **Research cutoff:** 2 August 2026\n\n## Label",
      href
    );
    expect(entry.body).toContain("- **Research cutoff:** 2 August 2026");
    expect(entry.history).toBeNull();
  });
});

describe("footnotes as GFM reads them", () => {
  it("keeps a blank-separated, indented paragraph inside its note", () => {
    const layout = layoutOnchainText(
      [
        "Text.[^n]",
        "",
        "[^n]: First paragraph.",
        "",
        "    Second paragraph.",
        "",
        "After the notes.",
      ].join("\n"),
      href
    );
    expect(layout.notes.map((note) => note.markdown)).toEqual([
      "First paragraph.\n\nSecond paragraph.",
    ]);
    expect(layout.body).not.toMatch(/Second paragraph/u);
  });

  it("orders notes by references outside code", () => {
    const layout = layoutOnchainText(
      [
        "`[^a]` is code. First real citation.[^b] Then.[^a]",
        "",
        "[^a]: Note a.",
        "[^b]: Note b.",
      ].join("\n"),
      href
    );
    expect(layout.notes.map((note) => note.markdown)).toEqual([
      "Note b.",
      "Note a.",
    ]);
    expect(layout.body).toContain("First real citation.[1](#note-1)");
  });

  it("matches references to definitions without regard to case", () => {
    const layout = layoutOnchainText(
      ["Text[^A].", "", "[^a]: Note."].join("\n"),
      href
    );
    expect(layout.body).toBe("Text[1](#note-1).");
    expect(layout.notes.map((note) => note.markdown)).toEqual(["Note."]);
  });
});

describe("front matter", () => {
  it("keeps a leading thematic break and the prose after it in the text", () => {
    const layout = layoutOnchainText(
      [
        "---",
        "",
        "Date: 2021, as the artist recalls it.",
        "",
        "---",
        "",
        "Body.",
      ].join("\n"),
      href
    );
    expect(layout.history).toBeNull();
    expect(layout.body).toContain("Date: 2021, as the artist recalls it.");
    expect(layout.body).toContain("Body.");
  });

  it("still reads front matter that opens with a key", () => {
    const layout = layoutOnchainText(
      ["---", "title: A text", "edition: 1", "---", "", "Body."].join("\n"),
      href
    );
    expect(layout.body).toBe("Body.");
    expect(layout.history).toContain("title: A text");
  });
});
