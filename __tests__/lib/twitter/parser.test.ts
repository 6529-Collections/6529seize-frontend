jest.mock("next/dist/compiled/server-only", () => ({}), { virtual: true });

import { parseTwitterOEmbed } from "@/lib/twitter/parser";
import {
  buildCanonicalTweetUrl,
  extractTweetId,
  parseTweetUrl,
} from "@/lib/twitter/url";

describe("Twitter preview parsing", () => {
  it("extracts status IDs from X and Twitter URLs", () => {
    expect(
      extractTweetId("https://x.com/Mayudropsphotos/status/2057513333985554492")
    ).toBe("2057513333985554492");
    expect(extractTweetId("https://twitter.com/i/web/status/9876543210")).toBe(
      "9876543210"
    );
    expect(parseTweetUrl("https://example.com/status/123")).toBeUndefined();
  });

  it.each([
    "javascript://x.com/user/status/123",
    "ftp://twitter.com/user/status/123",
    "https://x.com:444/user/status/123",
    "http://x.com:8080/user/status/123",
    "https://user:secret@x.com/user/status/123",
  ])("accepts only plain web tweet links, rejecting %s", (url) => {
    expect(parseTweetUrl(url)).toBeUndefined();
  });

  it("still recognises http tweet links so they keep their tweet card", () => {
    expect(parseTweetUrl("http://x.com/u/status/123")).toEqual({
      tweetId: "123",
      href: "http://x.com/u/status/123",
      authorHandle: "u",
    });
  });

  it("keeps the caller's https link and builds a canonical URL from the tweet", () => {
    const href = "https://mobile.twitter.com/Someone/status/123?s=20";
    expect(parseTweetUrl(href)).toEqual({
      tweetId: "123",
      href,
      authorHandle: "Someone",
    });
    expect(buildCanonicalTweetUrl("123", "Someone")).toBe(
      "https://x.com/Someone/status/123"
    );
    expect(buildCanonicalTweetUrl("123")).toBe("https://x.com/i/status/123");
    expect(buildCanonicalTweetUrl("123", "not a handle/../x")).toBe(
      "https://x.com/i/status/123"
    );
  });

  it("parses normalized metadata from Twitter oEmbed HTML", () => {
    const preview = parseTwitterOEmbed(
      {
        url: "https://twitter.com/Mayudropsphotos/status/2057513333985554492",
        author_name: "Mayudrops",
        author_url: "https://twitter.com/Mayudropsphotos",
        html: `<blockquote class="twitter-tweet">
          <p lang="en" dir="ltr">
            Among tiny gears and fading ticks, he holds time in his hands.
            <br><br>
            "Watch Repairer"
            <a href="https://t.co/media">pic.twitter.com/abc123</a>
          </p>
          &mdash; Mayudrops (@Mayudropsphotos)
          <a href="https://twitter.com/Mayudropsphotos/status/2057513333985554492?ref_src=twsrc%5Etfw">May 21, 2026</a>
        </blockquote>`,
      },
      "https://x.com/Mayudropsphotos/status/2057513333985554492",
      "2057513333985554492"
    );

    expect(preview).toEqual({
      tweetId: "2057513333985554492",
      url: "https://twitter.com/Mayudropsphotos/status/2057513333985554492?ref_src=twsrc%5Etfw",
      authorName: "Mayudrops",
      authorUrl: "https://twitter.com/Mayudropsphotos",
      authorHandle: "Mayudropsphotos",
      text: `Among tiny gears and fading ticks, he holds time in his hands.

"Watch Repairer"`,
      mediaLink: "https://t.co/media",
      createdAtText: "May 21, 2026",
    });
  });

  it("keeps direct paragraph text, the first quoted media and the last quoted link", () => {
    const preview = parseTwitterOEmbed(
      {
        html: `<p>Introduction <a href="https://pic.twitter.com/intro">Photo</a></p>
          <blockquote>
            <p>One &amp; two <span>by Artist</span><br>Three</p>
            <p><a href="https://t.co/first"><span>pic.twitter.com/photo</span></a></p>
            <a href="https://x.com/artist/status/42">Earlier</a>
          </blockquote>
          <blockquote>
            <p><a href="https://pic.twitter.com/second">Photo</a></p>
            <a href="https://x.com/artist/status/43"><time>June <b>2</b></time></a>
          </blockquote>
          <a href="https://x.com/artist">Profile</a>`,
      },
      "https://x.com/i/status/43",
      "43"
    );

    expect(preview).toEqual({
      tweetId: "43",
      url: "https://x.com/artist/status/43",
      authorHandle: "artist",
      text: "One & two\nThree",
      mediaLink: "https://t.co/first",
      createdAtText: "June 2",
    });
  });

  it("ignores an attachment inside a nested quoted post", () => {
    const url = "https://x.com/artist/status/43";
    const result = parseTwitterOEmbed(
      {
        html: `<blockquote><p>Comment</p>
        <blockquote><p><a href="https://t.co/gif">pic.twitter.com/gif</a></p>
          <a href="https://x.com/quoted/status/42">Earlier</a></blockquote>
        <a href="${url}">Today</a></blockquote>`,
      },
      url,
      "43"
    );
    expect(result.url).toBe(url);
    expect(result.mediaLink).toBeUndefined();
  });

  it("keeps template content separate from its surrounding quote and paragraph", () => {
    const source = "https://x.com/artist/status/43";
    const preview = parseTwitterOEmbed(
      {
        html: `<blockquote>
          <template><p>Sample</p></template>
          <p>Title <template><a href="https://pic.twitter.com/sample">Sample</a></template> text</p>
        </blockquote>`,
      },
      source,
      "43"
    );
    expect(preview).toEqual({
      tweetId: "43",
      url: source,
      authorHandle: "artist",
      text: "Title  text",
    });
  });

  it("keeps the source link and an empty first paragraph when there is no quoted link", () => {
    const source = "https://x.com/artist/status/43";
    const preview = parseTwitterOEmbed(
      { html: "<blockquote><p></p><p>Later</p></blockquote>" },
      source,
      "43"
    );
    expect(preview).toEqual({
      tweetId: "43",
      url: source,
      authorHandle: "artist",
    });
  });

  it("ignores media-looking text when it is not a pic.twitter.com URL", () => {
    const preview = parseTwitterOEmbed(
      {
        author_name: "Mayudrops",
        author_url: "https://twitter.com/Mayudropsphotos",
        html: `<blockquote class="twitter-tweet">
          <p>
            Text with a suspicious link.
            <a href="https://example.com/?next=pic.twitter.com">pic.twitter.com/not-media</a>
          </p>
          <a href="https://twitter.com/Mayudropsphotos/status/2057513333985554492">May 21, 2026</a>
        </blockquote>`,
      },
      "https://x.com/Mayudropsphotos/status/2057513333985554492",
      "2057513333985554492"
    );

    expect(preview.mediaLink).toBeUndefined();
  });

  it("ignores pic.twitter.com text when the href is not a Twitter media redirect", () => {
    const preview = parseTwitterOEmbed(
      {
        author_name: "Mayudrops",
        author_url: "https://twitter.com/Mayudropsphotos",
        html: `<blockquote class="twitter-tweet">
          <p>
            Text with a relative non-media link.
            <a href="/not-twitter-media">pic.twitter.com/not-media</a>
          </p>
          <a href="https://twitter.com/Mayudropsphotos/status/2057513333985554492">May 21, 2026</a>
        </blockquote>`,
      },
      "https://x.com/Mayudropsphotos/status/2057513333985554492",
      "2057513333985554492"
    );

    expect(preview.mediaLink).toBeUndefined();
  });

  it("detects scheme-less pic.twitter.com media text", () => {
    const preview = parseTwitterOEmbed(
      {
        author_name: "Mayudrops",
        author_url: "https://twitter.com/Mayudropsphotos",
        html: `<blockquote class="twitter-tweet">
          <p>
            Text with media.
            <a href="https://t.co/media">pic.twitter.com/not-media</a>
          </p>
          <a href="https://twitter.com/Mayudropsphotos/status/2057513333985554492">May 21, 2026</a>
        </blockquote>`,
      },
      "https://x.com/Mayudropsphotos/status/2057513333985554492",
      "2057513333985554492"
    );

    expect(preview.mediaLink).toBe("https://t.co/media");
  });

  it("detects direct pic.twitter.com media hrefs", () => {
    const preview = parseTwitterOEmbed(
      {
        author_name: "Mayudrops",
        author_url: "https://twitter.com/Mayudropsphotos",
        html: `<blockquote class="twitter-tweet">
          <p>
            Text with direct media.
            <a href="https://pic.twitter.com/direct-media">pic.twitter.com/direct-media</a>
          </p>
          <a href="https://twitter.com/Mayudropsphotos/status/2057513333985554492">May 21, 2026</a>
        </blockquote>`,
      },
      "https://x.com/Mayudropsphotos/status/2057513333985554492",
      "2057513333985554492"
    );

    expect(preview.mediaLink).toBe("https://pic.twitter.com/direct-media");
  });
});
