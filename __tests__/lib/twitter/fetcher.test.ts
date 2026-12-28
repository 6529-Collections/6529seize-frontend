jest.mock("next/dist/compiled/server-only", () => ({}), { virtual: true });

const mockFetchPublicUrl = jest.fn();

jest.mock("@/lib/security/urlGuard", () => ({
  fetchPublicUrl: (...args: unknown[]) => mockFetchPublicUrl(...args),
}));

import { fetchTweetPreview } from "@/lib/twitter/fetcher";

const createSyndicationResponse = () =>
  ({
    ok: true,
    status: 200,
    json: async () => ({
      __typename: "Tweet",
      id_str: "2057513333985554492",
      text: "Post text https://t.co/media",
      created_at: "2026-05-21T17:26:20.000Z",
      favorite_count: 7,
      conversation_count: 1,
      retweet_count: 2,
      bookmark_count: "3",
      view_count: "137",
      user: {
        name: "Mayudrops",
        screen_name: "Mayudropsphotos",
        profile_image_url_https:
          "https://pbs.twimg.com/profile_images/avatar_normal.jpg",
      },
      entities: {
        media: [{ url: "https://t.co/media" }],
      },
      photos: [{ url: "https://pbs.twimg.com/media/example.jpg" }],
      video: {
        poster: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
        variants: [
          {
            src: "https://video.twimg.com/tweet_video/example.mp4",
          },
        ],
      },
    }),
  }) as Response;

const createOEmbedFallbackResponses = () => [
  { ok: false, status: 404 },
  {
    ok: true,
    status: 200,
    json: async () => ({
      author_name: "Mayudrops",
      author_url: "https://twitter.com/Mayudropsphotos",
      html: '<blockquote><p>Post text</p><a href="https://twitter.com/Mayudropsphotos/status/1">May 21, 2026</a></blockquote>',
    }),
  },
];

const createPageResponse = (
  html: string,
  headers: Record<string, string> = {}
) => ({
  ok: true,
  status: 200,
  headers: new Headers({ "content-type": "text/html", ...headers }),
  body: new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(html));
      controller.close();
    },
  }),
});

const mockFetchSequence = (responses: readonly unknown[]): jest.Mock => {
  const fetchImpl = jest.fn();
  for (const response of responses) {
    fetchImpl.mockResolvedValueOnce(response);
  }
  return fetchImpl;
};

describe("fetchTweetPreview", () => {
  beforeEach(() => {
    mockFetchPublicUrl.mockReset();
  });

  it("fetches Twitter syndication metadata and caches by tweet ID", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(createSyndicationResponse());
    const url = "https://x.com/Mayudropsphotos/status/2057513333985554492";

    const first = await fetchTweetPreview(url, { fetchImpl });
    const second = await fetchTweetPreview(url, { fetchImpl });

    expect(first).toMatchObject({
      tweetId: "2057513333985554492",
      authorName: "Mayudrops",
      text: "Post text",
      mediaImageUrl: "https://pbs.twimg.com/media/example.jpg",
      mediaVideoUrl: "https://video.twimg.com/tweet_video/example.mp4",
      mediaPosterUrl: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
      media: [
        {
          type: "image",
          imageUrl: "https://pbs.twimg.com/media/example.jpg",
        },
        {
          type: "video",
          videoUrl: "https://video.twimg.com/tweet_video/example.mp4",
          posterUrl: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
        },
      ],
      authorProfileImageUrl:
        "https://pbs.twimg.com/profile_images/avatar_bigger.jpg",
      createdAtIso: "2026-05-21T17:26:20.000Z",
      favoriteCount: 7,
      conversationCount: 1,
      retweetCount: 2,
      bookmarkCount: 3,
      viewCount: 137,
    });
    expect(second).toEqual(first);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const endpoint = fetchImpl.mock.calls[0]?.[0] as URL | undefined;
    expect(endpoint?.toString()).toContain(
      "https://cdn.syndication.twimg.com/tweet-result"
    );
    expect(endpoint?.searchParams.get("id")).toBe("2057513333985554492");
    expect(endpoint?.searchParams.get("token")).toBeTruthy();
  });

  it("parses canonical X Article metadata and removes its redirect URL", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2081708447628959923",
        text: "https://t.co/DQJw6K0lUm",
        created_at: "2026-07-27T11:49:04.000Z",
        user: {
          name: "Intrepid",
          screen_name: "intrepid_p",
        },
        entities: {
          urls: [
            {
              url: "https://t.co/DQJw6K0lUm",
              expanded_url: "http://x.com/i/article/2081571498809298944",
            },
          ],
        },
        article: {
          rest_id: "2081571498809298944",
          title: "Intrepid Ocean - Season Two",
          preview_text:
            "The Intrepid Ocean has taken me through twenty-four countries and territories over four years.",
          cover_media: {
            media_info: {
              original_img_url:
                "https://pbs.twimg.com/media/HOM6eO9asAAiZJi.jpg",
            },
          },
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/intrepid_p/status/2081708447628959923",
      { fetchImpl }
    );

    expect(preview.text).toBeUndefined();
    expect(preview).toMatchObject({
      article: {
        url: "https://x.com/i/article/2081571498809298944",
        title: "Intrepid Ocean - Season Two",
        previewText:
          "The Intrepid Ocean has taken me through twenty-four countries and territories over four years.",
        coverImageUrl: "https://pbs.twimg.com/media/HOM6eO9asAAiZJi.jpg",
      },
    });
  });

  it("preserves ordinary post text containing a t.co link", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2081708447628959924",
        text: "Read this link https://t.co/ordinary",
        user: {
          name: "Intrepid",
          screen_name: "intrepid_p",
        },
        entities: {
          urls: [
            {
              url: "https://t.co/ordinary",
              expanded_url: "https://example.com/story",
            },
          ],
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/intrepid_p/status/2081708447628959924",
      { fetchImpl }
    );

    expect(preview.text).toBe("Read this link https://t.co/ordinary");
    expect(preview.article).toBeUndefined();
  });

  it("does not treat arbitrary hosts containing twimg.com as Twitter media", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2057513333985554493",
        text: "Post text",
        user: {
          name: "Mayudrops",
          screen_name: "Mayudropsphotos",
        },
        photos: [{ url: "https://twimg.com.evil.example/media/post.jpg" }],
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554493",
      { fetchImpl }
    );

    expect(preview.mediaImageUrl).toBeUndefined();
    expect(preview.media).toBeUndefined();
  });

  it("does not use arbitrary hosts as video poster media", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2057513333985554494",
        text: "Post text",
        user: {
          name: "Mayudrops",
          screen_name: "Mayudropsphotos",
        },
        mediaDetails: [
          {
            media_url_https: "https://twimg.com.evil.example/poster.jpg",
            video_info: {
              variants: [
                {
                  url: "https://video.twimg.com/tweet_video/example.mp4",
                  content_type: "video/mp4",
                },
              ],
            },
          },
        ],
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554494",
      { fetchImpl }
    );

    expect(preview.media).toEqual([
      {
        type: "video",
        videoUrl: "https://video.twimg.com/tweet_video/example.mp4",
      },
    ]);
  });

  it("does not use arbitrary hosts as video variants", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2057513333985554496",
        text: "Post text",
        user: {
          name: "Mayudrops",
          screen_name: "Mayudropsphotos",
        },
        video: {
          variants: [
            {
              src: "https://twimg.com.evil.example/tweet_video/example.m3u8",
              content_type: "application/x-mpegURL",
            },
            {
              src: "https://twimg.com.evil.example/tweet_video/example.mp4",
              content_type: "video/mp4",
            },
          ],
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554496",
      { fetchImpl }
    );

    expect(preview.mediaVideoUrl).toBeUndefined();
    expect(preview.mediaVideoHlsUrl).toBeUndefined();
    expect(preview.media).toBeUndefined();
  });

  it("prefers MP4 video variants when multiple formats are available", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2057513333985554495",
        text: "Post text",
        user: {
          name: "Mayudrops",
          screen_name: "Mayudropsphotos",
        },
        video: {
          variants: [
            {
              src: "https://video.twimg.com/tweet_video/example.m3u8",
              content_type: "application/x-mpegURL",
            },
            {
              src: "https://video.twimg.com/tweet_video/example.mp4",
              content_type: "video/mp4",
            },
          ],
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554495",
      { fetchImpl }
    );

    expect(preview.mediaVideoUrl).toBe(
      "https://video.twimg.com/tweet_video/example.mp4"
    );
  });

  it("preserves metadata for a single MP4 variant when HLS is also available", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2057513333985554497",
        text: "Post text",
        user: {
          name: "Mayudrops",
          screen_name: "Mayudropsphotos",
        },
        video: {
          variants: [
            {
              src: "https://video.twimg.com/tweet_video/playlist.m3u8",
              content_type: "application/x-mpegURL",
            },
            {
              src: "https://video.twimg.com/tweet_video/720x900/clip.mp4",
              content_type: "video/mp4",
              bitrate: 2176000,
            },
          ],
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554497",
      { fetchImpl }
    );

    expect(preview.mediaVideoVariants).toEqual([
      {
        url: "https://video.twimg.com/tweet_video/720x900/clip.mp4",
        bitrate: 2176000,
        width: 720,
        height: 900,
        quality: 720,
      },
    ]);
    expect(preview.media?.[0]).toMatchObject({
      type: "video",
      videoVariants: preview.mediaVideoVariants,
    });
  });

  it("defaults video previews to the best MP4 up to 1080 while preserving higher variants", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2061452420199358850",
        text: "Northern Exposure Three. Coming soon ...",
        user: {
          name: "Intrepid",
          screen_name: "intrepid_p",
        },
        mediaDetails: [
          {
            media_url_https:
              "https://pbs.twimg.com/amplify_video_thumb/2061451977297633280/img/poster.jpg",
            video_info: {
              variants: [
                {
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/pl/playlist.m3u8",
                  content_type: "application/x-mpegURL",
                },
                {
                  bitrate: 632000,
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/320x400/low.mp4",
                },
                {
                  bitrate: 950000,
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/480x600/medium.mp4",
                },
                {
                  bitrate: 2176000,
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/720x900/high.mp4",
                },
                {
                  bitrate: 10368000,
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/1080x1350/full-hd.mp4",
                },
                {
                  bitrate: 25000000,
                  content_type: "video/mp4",
                  url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/2160x2700/uhd.mp4",
                },
              ],
            },
          },
        ],
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/intrepid_p/status/2061452420199358850",
      { fetchImpl }
    );

    expect(preview.mediaVideoUrl).toBe(
      "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/1080x1350/full-hd.mp4"
    );
    expect(preview.mediaVideoHlsUrl).toBe(
      "https://video.twimg.com/amplify_video/2061451977297633280/pl/playlist.m3u8"
    );
    expect(
      preview.mediaVideoVariants?.map((variant) => variant.quality)
    ).toEqual([2160, 1080, 720, 480, 320]);
    expect(preview.mediaVideoVariants?.[0]).toMatchObject({
      url: "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/2160x2700/uhd.mp4",
      bitrate: 25000000,
      width: 2160,
      height: 2700,
      quality: 2160,
    });
    expect(preview.media).toEqual([
      {
        type: "video",
        videoUrl:
          "https://video.twimg.com/amplify_video/2061451977297633280/vid/avc1/1080x1350/full-hd.mp4",
        videoHlsUrl:
          "https://video.twimg.com/amplify_video/2061451977297633280/pl/playlist.m3u8",
        posterUrl:
          "https://pbs.twimg.com/amplify_video_thumb/2061451977297633280/img/poster.jpg",
        videoVariants: preview.mediaVideoVariants,
      },
    ]);
  });

  it("collects multiple syndication media items for gallery tweets", async () => {
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2058813617554723315",
        text: "Gallery tweet",
        user: {
          name: "CasaNUA.6529",
          screen_name: "Casa_NUA",
        },
        mediaDetails: [
          {
            media_url_https: "https://pbs.twimg.com/media/photo-one.jpg",
          },
          {
            media_url_https: "https://pbs.twimg.com/media/video-poster.jpg",
            video_info: {
              variants: [
                {
                  url: "https://video.twimg.com/ext_tw_video/video-one.mp4",
                  content_type: "video/mp4",
                },
              ],
            },
          },
          {
            media_url_https: "https://pbs.twimg.com/media/photo-two.jpg",
          },
        ],
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Casa_NUA/status/2058813617554723315",
      { fetchImpl }
    );

    expect(preview.media).toEqual([
      {
        type: "image",
        imageUrl: "https://pbs.twimg.com/media/photo-one.jpg",
      },
      {
        type: "video",
        videoUrl: "https://video.twimg.com/ext_tw_video/video-one.mp4",
        posterUrl: "https://pbs.twimg.com/media/video-poster.jpg",
      },
      {
        type: "image",
        imageUrl: "https://pbs.twimg.com/media/photo-two.jpg",
      },
    ]);
  });

  it("removes hidden reply prefixes without truncating expanded tweet text", async () => {
    const hiddenPrefix = "@punk6529 ";
    const fullText = `${hiddenPrefix}5/ 6529 Seizing is the NFT that inaugurates The Memes by 6529.\n\nHere sharing a display with @Viva_La_Vandal and @BillyNFTees.`;
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2058813617554723316",
        full_text: fullText,
        display_text_range: [hiddenPrefix.length, fullText.length - 32],
        in_reply_to_screen_name: "Casa_NUA",
        user: {
          name: "CasaNUA.6529",
          screen_name: "Casa_NUA",
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Casa_NUA/status/2058813617554723316",
      { fetchImpl }
    );

    expect(preview).toMatchObject({
      text: "5/ 6529 Seizing is the NFT that inaugurates The Memes by 6529.\n\nHere sharing a display with @Viva_La_Vandal and @BillyNFTees.",
      replyToHandle: "Casa_NUA",
    });
  });

  it("marks unfinished short syndication text with an ellipsis", async () => {
    const hiddenPrefix = "@punk6529 ";
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2058813617554723317",
        text: `${hiddenPrefix}Here sharing a display with @Viva_La_Vandal's Meme Enjoyoor and @BillyNFTees' The Sacrifice of the Memes, two`,
        display_text_range: [hiddenPrefix.length, 126],
        user: {
          name: "CasaNUA.6529",
          screen_name: "Casa_NUA",
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Casa_NUA/status/2058813617554723317",
      { fetchImpl }
    );

    expect(preview.text).toBe(
      "Here sharing a display with @Viva_La_Vandal's Meme Enjoyoor and @BillyNFTees' The Sacrifice of the Memes, two..."
    );
  });

  it("limits long expanded tweet text to a 260 character excerpt", async () => {
    const longText = [
      "5/ 6529 Seizing is the NFT that inaugurates The Memes by 6529, a close-up of @punk6529's Cryptopunk NFT with the words Seize the Memes of Production occupying the pixels on its mouth.",
      "Here sharing a display with @Viva_La_Vandal's Meme Enjoyoor and @BillyNFTees' The Sacrifice of the Memes, two irreverent derivatives of Punk 6529's persona.",
      "Auction proceeds will be shared between artist and Casa NUA.",
    ].join("\n\n");
    const response = {
      ok: true,
      status: 200,
      json: async () => ({
        __typename: "Tweet",
        id_str: "2058813617554723314",
        full_text: longText,
        user: {
          name: "CasaNUA.6529",
          screen_name: "Casa_NUA",
        },
      }),
    };
    const fetchImpl = jest.fn().mockResolvedValueOnce(response);

    const preview = await fetchTweetPreview(
      "https://x.com/Casa_NUA/status/2058813617554723314",
      { fetchImpl }
    );

    expect(preview.text).toMatch(/\.\.\.$/u);
    expect(Array.from(preview.text ?? "").length).toBeLessThanOrEqual(263);
  });

  it.each([
    ["2136459483366957280", "HaY5mUnbQAAkzjY"],
    ["2135755273709187236", "HaO5TWlaIAA2ad4"],
  ])(
    "resolves the GIF on %s after a syndication denial",
    async (tweetId, mediaId) => {
      const url = `https://x.com/artist/status/${tweetId}`;
      const fetchImpl = mockFetchSequence([
        { ok: false, status: 403 },
        {
          ok: true,
          json: async () => ({
            html: `<blockquote><p>Post <a href="https://t.co/attachment">pic.twitter.com/attachment</a></p><a href="${url}">December</a></blockquote>`,
          }),
        },
      ]);
      const posterUrl = `https://pbs.twimg.com/tweet_video_thumb/${mediaId}?format=webp&name=large`;
      const videoUrl = `https://video.twimg.com/tweet_video/${mediaId}.mp4`;
      mockFetchPublicUrl.mockResolvedValueOnce(
        createPageResponse(`
      <link rel="preload" href="${posterUrl.replaceAll("&", "&amp;")}" as="image">
      <meta property="og:url" content="${url}">
      <meta content="https://jf.x.com/images/media-preview/${tweetId}" property="og:image">`)
      );

      const preview = await fetchTweetPreview(url, { fetchImpl });
      expect(preview).toMatchObject({
        tweetId,
        text: "Post",
        mediaLink: "https://t.co/attachment",
        mediaVideoUrl: videoUrl,
        mediaPosterUrl: posterUrl,
        media: [{ type: "video", isAnimatedGif: true, videoUrl, posterUrl }],
      });
      expect(fetchImpl).toHaveBeenCalledTimes(2);
      expect(mockFetchPublicUrl).toHaveBeenCalledTimes(1);
    }
  );

  it("fills missing media without replacing partial syndication text or using a quote's image", async () => {
    const fetchImpl = mockFetchSequence([
      {
        ok: true,
        json: async () => ({
          __typename: "Tweet",
          text: "Original text",
          favorite_count: 7,
          entities: { media: [{ url: "https://t.co/media" }] },
          quoted_tweet: {
            photos: [{ url: "https://pbs.twimg.com/media/quoted.jpg" }],
          },
        }),
      },
    ]);
    mockFetchPublicUrl.mockResolvedValueOnce(
      createPageResponse(`
      <meta property="og:image" content="https://jf.x.com/images/media-preview/333">
      <link rel="preload" as="image" href="https://pbs.twimg.com/tweet_video_thumb/HaY5mUnbQAAkzjY?format=webp&amp;name=large">`)
    );
    const preview = await fetchTweetPreview("https://x.com/artist/status/333", {
      fetchImpl,
    });
    expect(preview).toMatchObject({
      text: "Original text",
      favoriteCount: 7,
      mediaVideoUrl: "https://video.twimg.com/tweet_video/HaY5mUnbQAAkzjY.mp4",
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(mockFetchPublicUrl).toHaveBeenCalledTimes(1);
  });

  it("keeps the explicit syndication GIF variant ahead of any inferred URL", async () => {
    const videoUrl = "https://video.twimg.com/tweet_video/original.mp4?tag=1";
    const posterUrl =
      "https://pbs.twimg.com/tweet_video_thumb/HaO5TWlaIAA2ad4.jpg";
    const fetchImpl = mockFetchSequence([
      {
        ok: true,
        json: async () => ({
          __typename: "Tweet",
          mediaDetails: [
            {
              type: "animated_gif",
              media_url_https: posterUrl,
              video_info: {
                variants: [{ url: videoUrl, content_type: "video/mp4" }],
              },
            },
          ],
        }),
      },
    ]);
    const preview = await fetchTweetPreview("https://x.com/artist/status/334", {
      fetchImpl,
    });
    expect(preview.media).toEqual([
      { type: "video", isAnimatedGif: true, videoUrl, posterUrl },
    ]);
    expect(mockFetchPublicUrl).not.toHaveBeenCalled();
  });

  it("uses a single syndication GIF thumbnail without making a page request", async () => {
    const posterUrl =
      "https://pbs.twimg.com/tweet_video_thumb/HaO5TWlaIAA2ad4.jpg";
    const fetchImpl = mockFetchSequence([
      {
        ok: true,
        json: async () => ({
          __typename: "Tweet",
          mediaDetails: [{ type: "animated_gif", media_url_https: posterUrl }],
        }),
      },
    ]);
    const preview = await fetchTweetPreview("https://x.com/artist/status/335", {
      fetchImpl,
    });
    expect(preview.media).toEqual([
      {
        type: "video",
        isAnimatedGif: true,
        videoUrl: "https://video.twimg.com/tweet_video/HaO5TWlaIAA2ad4.mp4",
        posterUrl,
      },
    ]);
    expect(mockFetchPublicUrl).not.toHaveBeenCalled();
  });

  it("reads the tweet page image metadata when syndication has no media", async () => {
    const fetchImpl = mockFetchSequence(createOEmbedFallbackResponses());
    mockFetchPublicUrl.mockResolvedValueOnce(
      createPageResponse(
        '<html><head><meta content="https://pbs.twimg.com/media/page.jpg" property="og:image"></head><body><div><div></div></div></body></html>'
      )
    );

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554410",
      { fetchImpl }
    );

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(mockFetchPublicUrl).toHaveBeenCalledWith(
      "https://x.com/Mayudropsphotos/status/2057513333985554410",
      expect.anything(),
      expect.objectContaining({
        policy: { allowedHostSuffixes: ["twitter.com", "x.com"] },
      })
    );
    expect(preview).toMatchObject({
      text: "Post text",
      mediaImageUrl: "https://pbs.twimg.com/media/page.jpg",
    });
  });

  it("skips tweet page image metadata from oversized pages", async () => {
    const fetchImpl = mockFetchSequence(createOEmbedFallbackResponses());
    mockFetchPublicUrl.mockResolvedValueOnce(
      createPageResponse(
        '<meta property="og:image" content="https://pbs.twimg.com/media/page.jpg">',
        { "content-length": `${3 * 1024 * 1024}` }
      )
    );

    const preview = await fetchTweetPreview(
      "https://x.com/Mayudropsphotos/status/2057513333985554411",
      { fetchImpl }
    );

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(preview.text).toBe("Post text");
    expect(preview.mediaImageUrl).toBeUndefined();
  });

  it("stores a canonical tweet URL instead of the caller's link text", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(createSyndicationResponse());

    const preview = await fetchTweetPreview(
      "https://mobile.twitter.com/SomeoneElse/status/2057513333985554499?s=20&ref=x#frag",
      { fetchImpl }
    );

    expect(preview.url).toBe(
      "https://x.com/Mayudropsphotos/status/2057513333985554499"
    );
  });

  it("sends oEmbed and the tweet page a URL rebuilt from the parsed tweet", async () => {
    const fetchImpl = mockFetchSequence(createOEmbedFallbackResponses());
    mockFetchPublicUrl.mockResolvedValueOnce(
      createPageResponse("<html></html>")
    );

    await fetchTweetPreview(
      "https://twitter.com/#!/Mayudropsphotos/status/2057513333985554412?s=20",
      { fetchImpl }
    );

    const oembedEndpoint = fetchImpl.mock.calls[1]?.[0] as URL | undefined;
    expect(oembedEndpoint?.searchParams.get("url")).toBe(
      "https://x.com/Mayudropsphotos/status/2057513333985554412"
    );
    expect(mockFetchPublicUrl.mock.calls[0]?.[0]).toBe(
      "https://x.com/Mayudropsphotos/status/2057513333985554412"
    );
  });

  it("fetches an http tweet link through the canonical https URL", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(createSyndicationResponse());

    const preview = await fetchTweetPreview(
      "http://twitter.com/Someone/status/2057513333985554414",
      { fetchImpl }
    );

    expect(preview.url).toBe(
      "https://x.com/Mayudropsphotos/status/2057513333985554414"
    );
  });

  it.each([
    "ftp://x.com/user/status/2057513333985554413",
    "https://x.com:8443/user/status/2057513333985554413",
  ])("rejects %s without any upstream request", async (url) => {
    const fetchImpl = jest.fn();

    await expect(fetchTweetPreview(url, { fetchImpl })).rejects.toThrow(
      "Invalid Twitter/X status URL."
    );
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(mockFetchPublicUrl).not.toHaveBeenCalled();
  });
});
