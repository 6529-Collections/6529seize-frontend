/** @jest-environment node */
import {
  VALIDATOR_GUIDE_PAGES,
  VALIDATOR_GUIDE_PATHS,
} from "@/lib/validator-page/content/guidePages";

// The same rule as ValidatorMarkdown's heading ids.
const slugify = (text: string) =>
  text
    .toLowerCase()
    .replaceAll(/['’]/g, "")
    .replaceAll(/[^a-z0-9]+/g, "-")
    .replaceAll(/^-+|-+$/g, "");

const headingIds = (markdown: string) =>
  new Set(
    markdown
      .split("\n")
      .filter((line) => /^#{2,3} /.test(line))
      .map((line) => slugify(line.replace(/^#+ /, "")))
  );

const pageBySlug = new Map(
  VALIDATOR_GUIDE_PAGES.map((page) => [page.slug, page])
);

const links = (markdown: string) =>
  [...markdown.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1]!);

describe("validator setup guide pages", () => {
  it("starts with the start page and has one entry per slug", () => {
    expect(VALIDATOR_GUIDE_PAGES[0]?.slug).toBe("");
    expect(pageBySlug.size).toBe(VALIDATOR_GUIDE_PAGES.length);
  });

  it.each(VALIDATOR_GUIDE_PAGES.map((page) => [page.navTitle, page]))(
    "%s: every link inside the guide reaches a page and a heading",
    (_title, page) => {
      for (const href of links(page.markdown)) {
        if (href.startsWith("#")) {
          expect(headingIds(page.markdown)).toContain(href.slice(1));
          continue;
        }
        if (!href.startsWith("/validator/guide")) {
          continue;
        }
        const [path = "", anchor] = href.split("#");
        const slug = path.replace(/^\/validator\/guide\/?/, "");
        const target = pageBySlug.get(slug);
        expect(target).toBeDefined();
        if (anchor && target) {
          expect(headingIds(target.markdown)).toContain(anchor);
        }
      }
    }
  );

  it.each(VALIDATOR_GUIDE_PAGES.map((page) => [page.navTitle, page.markdown]))(
    "%s: no draft marker, em dash or reference link is left",
    (_title, markdown) => {
      for (const marker of [
        "[check",
        "[measure",
        "[link",
        "[needs test",
        "{{",
        "](WAVE)",
        "][",
        "—",
      ]) {
        expect(markdown).not.toContain(marker);
      }
    }
  );

  // Rule version 11: with no signing rules, adding a wallet or removing
  // another one counts the identity's long-standing wallets, and with too
  // few signatures it waits and can be cancelled.
  it("states the rule for wallet changes without signing rules", () => {
    const identity = pageBySlug.get("identity")?.markdown ?? "";
    const keys = pageBySlug.get("keys-and-privacy")?.markdown ?? "";
    for (const markdown of [identity, keys]) {
      expect(markdown).not.toContain("any one wallet signs each change");
      expect(markdown).not.toContain("can remove only itself");
      expect(markdown).not.toContain("can take only itself out");
    }
    expect(identity).toContain(
      "applies at once when more than half of your identity's long-standing wallets sign it"
    );
    expect(identity).toContain(
      "With fewer, the change waits 7 days, and any long-standing wallet of the identity can cancel it until then."
    );
    expect(identity).toContain("A wallet can still remove itself at once.");
    expect(identity).toContain(
      "when your identity has two or more long-standing wallets, the join waits 7 days"
    );
    expect(identity).toContain(
      "A wallet is long-standing if it created your identity or came with it from 6529.io."
    );
    expect(identity).toContain("2 days after it joined");
    expect(identity).toContain(
      "otherwise 7 days after it joined, and not before 12 December 2026"
    );
    expect(keys).toContain(
      "a stolen wallet that is long-standing can cancel any change of the identity that waits"
    );
  });

  it("links each path card to a page", () => {
    for (const path of VALIDATOR_GUIDE_PATHS) {
      expect(
        pageBySlug.get(path.href.replace("/validator/guide/", ""))
      ).toBeDefined();
    }
  });
});
