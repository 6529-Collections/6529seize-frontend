import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DEFAULT_TERM_BASE } from "@/lib/provenance-core/linkedArt";
import { headingSlugger, resolveTermLink } from "@/lib/provenance-terms/links";
import {
  PROVENANCE_TERM_PAGES,
  termPagePath,
} from "@/lib/provenance-terms/source";

describe("provenance term pages", () => {
  it("serve every page the Linked Art export's term IDs name, under the base it writes", () => {
    expect(DEFAULT_TERM_BASE).toBe("https://6529.io/provenance/terms/");
    const source = readFileSync(
      join(process.cwd(), "lib", "provenance-core", "linkedArt", "index.ts"),
      "utf8"
    );
    const pages = new Set<string>();
    for (const match of source.matchAll(
      /term\(\s*[`"]([^`"#$]+?\.md)(?:#|`|")/gu
    ))
      pages.add(match[1]!);
    for (const match of source.matchAll(/families\/\$\{[^}]+\}\.md/gu))
      pages.add(match[0]);
    // A family page named by a variable: every PRV_ family the profile defines must be served.
    for (const family of [
      "PRV_ATTESTATION",
      "PRV_DECISION",
      "PRV_DOCUMENT",
      "PRV_ENTITY",
      "PRV_EVENT",
      "PRV_OBSERVATION",
      "PRV_REGISTRY",
      "PRV_RELATION",
      "PRV_RIGHTS",
    ])
      expect(PROVENANCE_TERM_PAGES).toHaveProperty([`families/${family}.md`]);
    for (const page of pages)
      if (!page.includes("${"))
        expect(PROVENANCE_TERM_PAGES).toHaveProperty([page]);
    // The scan still finds the pages written out in full and the family template, so a change in
    // how the exporter writes term IDs cannot empty it unnoticed.
    expect(pages).toContain("core.md");
    expect([...pages].some((page) => page.includes("${"))).toBe(true);
  });

  it("maps a path to a page in the folder, and nothing else", () => {
    expect(termPagePath(undefined)).toBe("README.md");
    expect(termPagePath([])).toBe("README.md");
    expect(termPagePath(["families", "PRV_ENTITY.md"])).toBe(
      "families/PRV_ENTITY.md"
    );
    expect(termPagePath(["core.md"])).toBe("core.md");
    expect(termPagePath(["families", "..", "core.md"])).toBeNull();
    expect(termPagePath(["profile.json"])).toBeNull();
    expect(termPagePath(["%E0%A4%A"])).toBeNull();
  });

  it("keeps links inside the folder on 6529.io and never links to GitHub", () => {
    const from = "families/PRV_ENTITY.md";
    expect(resolveTermLink("../core.md#vocabulary-terms", from)).toEqual({
      kind: "page",
      href: "/provenance/terms/core.md#vocabulary-terms",
    });
    expect(resolveTermLink("PRV_RELATION.md", from)).toEqual({
      kind: "page",
      href: "/provenance/terms/families/PRV_RELATION.md",
    });
    expect(resolveTermLink("#body", from)).toEqual({
      kind: "page",
      href: "#body",
    });
    // Outside the folder: no address on 6529.io.
    expect(
      resolveTermLink("../../examples/valid/entity.century-31.json", from)
    ).toEqual({ kind: "text" });
    expect(resolveTermLink("../../../../etc/passwd", from)).toEqual({
      kind: "text",
    });
    // GitHub is never followed from here; other sites are.
    expect(
      resolveTermLink(
        "https://github.com/6529-Collections/6529-provenance/blob/main/docs/gas.md",
        from
      )
    ).toEqual({
      kind: "text",
    });
    expect(
      resolveTermLink("https://raw.githubusercontent.com/a/b/c.md", from)
    ).toEqual({ kind: "text" });
    expect(
      resolveTermLink("https://vocab.getty.edu/aat/300033618", from)
    ).toEqual({
      kind: "external",
      href: "https://vocab.getty.edu/aat/300033618",
    });
    expect(resolveTermLink("javascript:alert(1)", from)).toEqual({
      kind: "text",
    });
    expect(resolveTermLink("/anywhere", from)).toEqual({ kind: "text" });
  });

  it("gives headings GitHub's anchors", () => {
    const slug = headingSlugger();
    expect(slug("V1.2")).toBe("v12");
    expect(slug("Vocabulary terms")).toBe("vocabulary-terms");
    expect(slug("Body")).toBe("body");
    expect(slug("Body")).toBe("body-1");
    // As GitHub does: punctuation goes, and each space becomes a hyphen, runs included.
    expect(slug("What `when` means: (EDTF)")).toBe("what-when-means-edtf");
    expect(slug("V1.2  spec")).toBe("v12--spec");
    expect(slug("kind_work and role-artist")).toBe("kind_work-and-role-artist");
  });
});
