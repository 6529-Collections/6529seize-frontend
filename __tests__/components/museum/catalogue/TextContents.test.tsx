import { renderToStaticMarkup } from "react-dom/server";
import { headingSlug } from "@/components/museum/MuseumMarkdown";
import {
  TextContents,
  plainHeading,
  textHeadings,
} from "@/components/museum/catalogue/TextContents";

const LONG = [
  "# Casey Reas",
  "",
  "Opening paragraph.",
  "",
  "## 1. Early work",
  "## Materials and *method*",
  "```",
  "## not a heading, inside a fence",
  "```",
  "## [Software](https://example.com) as medium",
  "### A third-level heading stays out",
  "## Materials and method",
  "## Exhibitions",
].join("\n");

describe("textHeadings", () => {
  it("lists the top-level headings once, outside code, with prefixed slugs", () => {
    expect(textHeadings(LONG, "study-")).toEqual([
      { id: "study-casey-reas", label: "Casey Reas" },
      { id: "study-1-early-work", label: "1. Early work" },
      { id: "study-materials-and-method", label: "Materials and method" },
      { id: "study-software-as-medium", label: "Software as medium" },
      { id: "study-exhibitions", label: "Exhibitions" },
    ]);
  });

  it("slugs and strips headings as the rendered text does", () => {
    expect(headingSlug("Vera Molnár: Œuvre")).toBe("vera-molnar-œuvre");
    expect(headingSlug("  —  ")).toBe("");
    expect(plainHeading("**Bold** `code` [link](x) ##")).toBe("Bold code link");
  });
});

describe("TextContents", () => {
  it("links each section when a text has more than three", () => {
    const html = renderToStaticMarkup(
      <TextContents headings={textHeadings(LONG, "study-")} />
    );
    expect(html).toContain("Contents");
    expect(html).toContain('href="#study-materials-and-method"');
    expect(html).toContain('aria-labelledby="study-casey-reas-contents"');
    expect(html.match(/<li>/gu)).toHaveLength(5);
  });

  it("renders nothing for three sections or fewer", () => {
    const html = renderToStaticMarkup(
      <TextContents
        headings={[
          { id: "a", label: "A" },
          { id: "b", label: "B" },
          { id: "c", label: "C" },
        ]}
      />
    );
    expect(html).toBe("");
  });
});
