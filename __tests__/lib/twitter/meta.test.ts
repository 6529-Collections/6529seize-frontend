jest.mock("next/dist/compiled/server-only", () => ({}), { virtual: true });

import { extractTweetMedia } from "@/lib/twitter/meta";
import { getSmallGifPosterUrl, isImageUrl } from "@/lib/twitter/media-url";

const post = {
  tweetId: "42",
  url: "https://x.com/artist/status/42",
  mediaLink: "https://t.co/media",
};
const extractMetaImage = (html: string) =>
  extractTweetMedia(html, post)?.imageUrl;

describe("extractMetaImage", () => {
  it("returns the first image metadata in document order", () => {
    expect(
      extractMetaImage(`
        <meta property="og:title" content="Post">
        <meta name="twitter:image:src" content=" https://pbs.twimg.com/media/first.jpg ">
        <meta property="og:image" content="https://pbs.twimg.com/media/second.jpg">
      `)
    ).toBe("https://pbs.twimg.com/media/first.jpg");
  });

  it("skips image metadata without content", () => {
    expect(
      extractMetaImage(`
        <meta property="og:image" content="">
        <meta name="twitter:image" content="https://example.com/card.png">
      `)
    ).toBe("https://example.com/card.png");
  });

  it("ignores image metadata that does not point at an image", () => {
    expect(
      extractMetaImage(
        '<meta property="og:image" content="https://example.com/page">'
      )
    ).toBeUndefined();
    expect(extractMetaImage("<p>No metadata</p>")).toBeUndefined();
    expect(
      extractMetaImage(
        '<meta property="og:image" content="https://pbs.twimg.com/profile_images/avatar.jpg">'
      )
    ).toBeUndefined();
  });
});

describe("X GIF metadata", () => {
  const image = "https://jf.x.com/images/media-preview/42";
  const meta = `<meta content="${image}" property="og:image">`;
  const thumb = "https://pbs.twimg.com/tweet_video_thumb/HaY5mUnbQAAkzjY";
  const preload = (url: string) =>
    `<link rel="preload" href="${url}" as="image" fetchPriority="high">`;

  it("requests a small WebP only for recognized GIF posters that need resizing", () => {
    const small = `${thumb}?format=webp&name=small`;
    expect(getSmallGifPosterUrl(`${thumb}.jpg`)).toBe(small);
    expect(getSmallGifPosterUrl(`${thumb}?format=png&name=orig`)).toBe(small);
    expect(getSmallGifPosterUrl(small)).toBeUndefined();
    expect(getSmallGifPosterUrl()).toBeUndefined();
  });

  it("uses a single GIF thumbnail, decoding HTML entities without forwarding the query to the video", () => {
    const html =
      preload("https://pbs.twimg.com/profile_images/avatar.jpg") +
      preload(`${thumb}?format=webp&amp;name=large`) +
      meta;
    expect(extractTweetMedia(html, post)).toEqual({
      type: "video",
      isAnimatedGif: true,
      posterUrl: `${thumb}?format=webp&name=large`,
      videoUrl: "https://video.twimg.com/tweet_video/HaY5mUnbQAAkzjY.mp4",
    });
  });

  it("limits the extensionless preview exception to the attached post", () => {
    expect(isImageUrl(image)).toBe(false);
    expect(extractMetaImage(meta)).toBe(image);
    const html = meta + preload(thumb);
    expect(
      extractTweetMedia(
        '<meta property="og:url" content="https://x.com/other/status/24">' +
          html,
        post
      )
    ).toBeUndefined();
    expect(
      extractTweetMedia(html, { tweetId: post.tweetId, url: post.url })
    ).toBeUndefined();
    expect(
      extractTweetMedia(html, { ...post, url: "https://x.com/quote/status/24" })
    ).toBeUndefined();
    for (const other of [
      image + "0",
      image + "/",
      image.replace("jf.x.com", "jf.x.com.example"),
      image.replace("https:", "http:"),
    ]) {
      expect(
        extractTweetMedia(html.replace(image, other), post)
      ).toBeUndefined();
    }
  });

  it.each([
    thumb.replace("https:", "http:"),
    thumb.replace(".com/", ".com.example/"),
    thumb.replace("pbs.", "evil.pbs."),
    thumb.replace(".com/", ".com:8080/"),
    thumb.replace(".com/", ".com@evil.example/"),
    thumb.replace("tweet_video_thumb", "profile_images"),
    thumb.replace("tweet_video_thumb", "ext_tw_video_thumb"),
    thumb.replace("HaY5mUnbQAAkzjY", "short"),
    thumb + "%2fother",
    thumb + "/other",
    thumb + "?redirect=evil",
    thumb + "#frag",
  ])("ignores misleading preload %s", (url) => {
    expect(extractMetaImage(meta + preload(url))).toBe(image);
    expect(getSmallGifPosterUrl(url)).toBeUndefined();
  });

  it("rejects orphaned, ambiguous and unrelated preloads", () => {
    expect(extractTweetMedia(preload(thumb), post)).toBeUndefined();
    for (const links of [
      preload(thumb).replace('as="image"', 'as="script"'),
      preload(thumb).replace('rel="preload"', 'rel="icon"'),
      preload(thumb) + preload("https://pbs.twimg.com/media/photo.jpg"),
      preload(thumb) +
        preload(thumb.replace("HaY5mUnbQAAkzjY", "HaO5TWlaIAA2ad4")),
      `<script>${preload(thumb)}</script>`,
    ]) {
      expect(extractMetaImage(links + meta)).toBe(image);
    }
    const photo = "https://pbs.twimg.com/media/photo.jpg";
    expect(extractMetaImage(preload(thumb) + meta.replace(image, photo))).toBe(
      photo
    );
  });
});
