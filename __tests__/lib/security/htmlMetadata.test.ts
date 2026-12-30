/**
 * @jest-environment node
 */
jest.mock("next/dist/compiled/server-only", () => ({}), { virtual: true });

import { loadHtmlMetadata } from "@/lib/security/htmlMetadata";

const MIB = 1024 * 1024;

// Generous bound: these inputs finish in milliseconds when the scan is linear.
const BOUNDED_WORK_MS = 5000;

function loadTimed(html: string, maxChars?: number) {
  const startedAt = performance.now();
  const tags = loadHtmlMetadata(html, { maxChars });
  return { tags, elapsedMs: performance.now() - startedAt };
}

describe("loadHtmlMetadata", () => {
  it("keeps metadata elements from the head and body in source order", () => {
    const tags = loadHtmlMetadata(`<!doctype html>
      <html>
        <head>
          <TITLE>Fish &amp; Chips</TITLE>
          <meta property="og:title" content="First">
          <link rel="icon" href="/favicon.ico">
        </head>
        <body>
          <div><p><span>
            <script type="application/ld+json">{"headline":"Body JSON-LD"}</script>
            <meta name="twitter:title" content="Second">
          </span></p></div>
        </body>
      </html>`);

    expect(tags.map(({ tagName }) => tagName)).toEqual([
      "title",
      "meta",
      "link",
      "script",
      "meta",
    ]);
    const [title, first, icon, jsonLd, second] = tags;
    expect(title?.text).toBe("Fish & Chips");
    expect(first?.attributes.get("content")).toBe("First");
    expect(second?.attributes.get("content")).toBe("Second");
    expect(icon?.attributes.get("rel")).toBe("icon");
    expect(icon?.attributes.get("href")).toBe("/favicon.ico");
    expect(jsonLd?.attributes.get("type")).toBe("application/ld+json");
    expect(JSON.parse(jsonLd?.text ?? "")).toEqual({
      headline: "Body JSON-LD",
    });
  });

  it("follows the HTML tokenizer for comments, raw text, and quoted attributes", () => {
    const tags = loadHtmlMetadata(`
      <!-- <meta name="commented" content="no"> -->
      <noscript><meta name="noscript" content="no"></noscript>
      <style>.a::after { content: '<meta name="style" content="no">'; }</style>
      <textarea><meta name="textarea" content="no"></textarea>
      <script>document.write('<meta name="script" content="no">');</script>
      <meta name="description" content="1 < 2 > 0" data-note='"quoted"'>
      <meta name=unquoted content=value>
    `);

    expect(
      tags
        .filter(({ tagName }) => tagName === "meta")
        .map(({ attributes }) => attributes.get("name"))
    ).toEqual(["description", "unquoted"]);
    const [, description, unquoted] = tags;
    expect(description?.attributes.get("content")).toBe("1 < 2 > 0");
    expect(description?.attributes.get("data-note")).toBe('"quoted"');
    expect(unquoted?.attributes.get("content")).toBe("value");
  });

  it("never turns copied attribute or script text into elements", () => {
    const tags = loadHtmlMetadata(`
      <meta name="a" content="<div><div><title>x</title>">
      <meta b==">"<div><div>">
      <script type="application/ld+json">{"text":"<!--<script>"}</script>
      <meta name="after" content="kept">
    `);

    expect(tags.map(({ tagName }) => tagName)).toEqual([
      "meta",
      "meta",
      "script",
      "meta",
    ]);
    const [first, , script, after] = tags;
    expect(first?.attributes.get("name")).toBe("a");
    expect(first?.attributes.get("content")).toBe("<div><div><title>x</title>");
    expect(JSON.parse(script?.text ?? "")).toEqual({ text: "<!--<script>" });
    expect(after?.attributes.get("name")).toBe("after");
    expect(after?.attributes.get("content")).toBe("kept");
  });

  it("ends each copied script at its own end tag", () => {
    const backslash = String.fromCodePoint(92);
    const escapedCommentOpen = `${backslash}u003C!--`;
    const preEscapedJson = `{"note":"${escapedCommentOpen} kept"}`;
    const tags = loadHtmlMetadata(`
      <script>var a = 1;</script\t><meta name="after-tab" content="1">
      <script>var b = 2;</script/><link rel="icon" href="/after-slash.ico">
      <script>var s = "</scriptx>";</script><title>After string</title>
      <script>document.write("<!--<script>");</script><meta name="after-comment" content="2">
      <script type="application/ld+json">${preEscapedJson}</script><meta name="last" content="3">
    `);

    const scripts = tags.filter(({ tagName }) => tagName === "script");
    expect(scripts.map(({ text }) => text)).toEqual([
      "var a = 1;",
      "var b = 2;",
      'var s = "</scriptx>";',
      `document.write("${escapedCommentOpen}<script>");`,
      preEscapedJson,
    ]);
    const jsonLd = scripts.find(
      ({ attributes }) => attributes.get("type") === "application/ld+json"
    );
    expect(JSON.parse(jsonLd?.text ?? "")).toEqual({
      note: "<!-- kept",
    });
    expect(
      tags
        .filter(({ tagName }) => tagName === "meta")
        .map(({ attributes }) => attributes.get("name"))
    ).toEqual(["after-tab", "after-comment", "last"]);
    expect(
      tags.find(({ tagName }) => tagName === "link")?.attributes.get("href")
    ).toBe("/after-slash.ico");
    expect(tags.find(({ tagName }) => tagName === "title")?.text).toBe(
      "After string"
    );
    expect(tags.map(({ tagName }) => tagName)).toEqual([
      "script",
      "meta",
      "script",
      "link",
      "script",
      "title",
      "script",
      "meta",
      "script",
      "meta",
    ]);
  });

  it("handles empty comments, end tag attributes, and plaintext", () => {
    const tags = loadHtmlMetadata(`
      <!--><meta name="after-empty-comment" content="1">
      <!---><meta name="after-short-comment" content="2">
      <title>Kept</title data-x=">"><meta name="after-title" content="3">
      <plaintext><meta name="plain" content="no">
    `);

    expect(tags.find(({ tagName }) => tagName === "title")?.text).toBe("Kept");
    expect(
      tags
        .filter(({ tagName }) => tagName === "meta")
        .map(({ attributes }) => attributes.get("name"))
    ).toEqual(["after-empty-comment", "after-short-comment", "after-title"]);
  });

  it("stops at input that ends inside a tag", () => {
    const tags = loadHtmlMetadata(
      '<meta name="first" content="kept"><meta name="second" content="cut'
    );

    expect(tags).toHaveLength(1);
    expect(tags[0]?.tagName).toBe("meta");
    expect(tags[0]?.attributes.get("name")).toBe("first");
    expect(loadHtmlMetadata('<title>Unfinished</title data-x="')).toHaveLength(
      0
    );
  });

  it("scans only the first 1 MiB unless asked for more", () => {
    const html = `${" ".repeat(MIB)}<meta name="late" content="found">`;

    expect(loadHtmlMetadata(html)).toHaveLength(0);
    expect(
      loadHtmlMetadata(html, { maxChars: html.length })[0]?.attributes.get(
        "content"
      )
    ).toBe("found");
  });

  it("caps the number of copied elements", () => {
    const tags = loadHtmlMetadata('<meta name="x" content="y">'.repeat(3000));

    expect(tags).toHaveLength(2048);
    expect(tags.every(({ tagName }) => tagName === "meta")).toBe(true);
  });

  it.each([
    ["deeply nested elements", "<div>".repeat(400_000)],
    ["unterminated meta tags", "<meta ".repeat(300_000)],
    ["unterminated attributes", `<meta ${'a="b" '.repeat(300_000)}`],
    ["unclosed comments", "<!--".repeat(500_000)],
    ["unclosed raw text elements", "<title><script>".repeat(150_000)],
    ["bare angle brackets", "<".repeat(2 * MIB)],
  ])("handles very large documents of %s within bounds", (_label, body) => {
    const html = `<meta property="og:title" content="Title">${body}`;

    const { tags, elapsedMs } = loadTimed(html, html.length);

    expect(tags).toHaveLength(1);
    expect(tags[0]?.tagName).toBe("meta");
    expect(tags[0]?.attributes.get("content")).toBe("Title");
    expect(elapsedMs).toBeLessThan(BOUNDED_WORK_MS);
  });
});
