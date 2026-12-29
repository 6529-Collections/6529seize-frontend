import * as Sentry from "@sentry/nextjs";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import TwitterPreviewCard from "@/components/waves/TwitterPreviewCard";
import { fetchTwitterPreview } from "@/services/api/twitter-preview-api";
import { renderWithQueryClient as render } from "../../utils/reactQuery";
import { mockDefaultTimeZone } from "../../utils/timeZoneHydration";

jest.mock("@/services/api/twitter-preview-api", () => ({
  fetchTwitterPreview: jest.fn(),
}));
jest.mock("@sentry/nextjs", () => ({
  captureException: jest.fn(),
}));

const mockedFetchTwitterPreview = fetchTwitterPreview as jest.MockedFunction<
  typeof fetchTwitterPreview
>;
const captureExceptionMock = jest.mocked(Sentry.captureException);

function createDeferredPlayRejection(): {
  readonly promise: Promise<void>;
  readonly reject: (reason: unknown) => void;
} {
  let reject!: (reason: unknown) => void;
  const promise = new Promise<void>((_resolve, rejectPromise) => {
    reject = rejectPromise;
  });
  return { promise, reject };
}

describe("TwitterPreviewCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    jest
      .spyOn(HTMLMediaElement.prototype, "load")
      .mockImplementation(() => undefined);
    jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    jest
      .spyOn(HTMLMediaElement.prototype, "pause")
      .mockImplementation(() => undefined);
    mockedFetchTwitterPreview.mockReset();
    Object.assign(navigator, {
      clipboard: {
        writeText: jest.fn().mockResolvedValue(undefined),
      },
    });
  });

  it("names the avatar link even when the author image and name are missing", async () => {
    const href = "https://x.com/artist/status/2049202644879565155";
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: href,
      authorName: "  ",
      authorHandle: "artist",
      authorUrl: "https://x.com/artist",
      text: "An artwork",
    });
    render(<TwitterPreviewCard href={href} tweetId="2049202644879565155" />);
    const card = await screen.findByTestId("twitter-post-preview");
    expect(screen.getByText("artist")).toHaveClass("tw-min-h-6");
    expect(screen.getByText("@artist")).toHaveClass("tw-min-h-6");
    expect(card.querySelector('a[aria-label="artist"]')).toHaveAttribute(
      "href",
      "https://x.com/artist"
    );
  });

  it("renders oEmbed metadata in a tweet-like card", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: "https://x.com/Mayudropsphotos/status/2049202644879565155",
      authorName: "Mayudrops",
      authorUrl: "https://twitter.com/Mayudropsphotos",
      authorHandle: "Mayudropsphotos",
      authorProfileImageUrl: "https://pbs.twimg.com/profile_images/avatar.jpg",
      text: "These jobs won't be here forever.",
      mediaLink: "https://t.co/example",
      mediaImageUrl: "https://pbs.twimg.com/media/example.jpg",
      createdAtIso: "2026-04-28T19:02:00.000Z",
      favoriteCount: 94626,
      conversationCount: 3951,
      retweetCount: 2,
      bookmarkCount: 1,
      viewCount: 137,
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/Mayudropsphotos/status/2049202644879565155"
        tweetId="2049202644879565155"
      />
    );

    expect(screen.getByTestId("twitter-post-skeleton")).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId("twitter-post-preview")).toBeInTheDocument();
    });

    expect(screen.getByText("X")).toBeInTheDocument();
    expect(screen.getByText("Post")).toBeInTheDocument();
    expect(screen.getByText("Mayudrops")).toBeInTheDocument();
    expect(screen.getByText(/@Mayudropsphotos/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Follow" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open post on X" })
    ).toHaveAttribute(
      "href",
      "https://x.com/Mayudropsphotos/status/2049202644879565155"
    );
    expect(
      screen.getByText("These jobs won't be here forever.")
    ).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Mayudrops" })).toHaveAttribute(
      "src",
      "https://pbs.twimg.com/profile_images/avatar.jpg"
    );
    expect(
      screen.getByRole("img", { name: "These jobs won't be here forever." })
    ).toHaveAttribute("src", "https://pbs.twimg.com/media/example.jpg");
    expect(
      screen
        .getByRole("img", { name: "These jobs won't be here forever." })
        .closest("a")
    ).toHaveClass("tw-aspect-video", "tw-min-h-40");
    expect(screen.queryByRole("link", { name: "Like" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Reply" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Repost" })).toBeNull();
    expect(screen.getByText("Views")).toBeInTheDocument();
    expect(screen.getByText("137")).toBeInTheDocument();
    expect(screen.getByText("Likes")).toBeInTheDocument();
    expect(screen.getByText("94.6K")).toBeInTheDocument();
    expect(screen.getByText("Replies")).toBeInTheDocument();
    expect(screen.getByText("3.9K")).toBeInTheDocument();
    expect(screen.getByText("Reposts")).toBeInTheDocument();
    expect(screen.getByText("Bookmarks")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Read 3,951 replies" })
    ).not.toBeInTheDocument();
  });

  // The post was published at 2026-04-28T19:02Z. The card shows that instant in
  // the viewer's zone, so Auckland (UTC+12 in April) is already on the 29th.
  // The patterns use \s because newer ICU puts a narrow no-break space before
  // AM or PM.
  it.each([
    ["UTC", /^7:02\sPM, Apr 28, 2026$/],
    ["America/Los_Angeles", /^12:02\sPM, Apr 28, 2026$/],
    ["Pacific/Auckland", /^7:02\sAM, Apr 29, 2026$/],
  ])(
    "shows the post time in the viewer's zone (%s)",
    async (zone, expected) => {
      mockedFetchTwitterPreview.mockResolvedValue({
        tweetId: "2049202644879565155",
        url: "https://x.com/Mayudropsphotos/status/2049202644879565155",
        authorName: "Mayudrops",
        authorHandle: "Mayudropsphotos",
        text: "These jobs won't be here forever.",
        createdAtIso: "2026-04-28T19:02:00.000Z",
      });
      const restoreTimeZone = mockDefaultTimeZone(zone);
      try {
        render(
          <TwitterPreviewCard
            href="https://x.com/Mayudropsphotos/status/2049202644879565155"
            tweetId="2049202644879565155"
          />
        );

        await waitFor(() => {
          expect(
            screen.getByTestId("twitter-post-preview")
          ).toBeInTheDocument();
        });
        expect(screen.getByText(expected)).toBeInTheDocument();
      } finally {
        restoreTimeZone();
      }
    }
  );

  it("renders canonical X Article metadata instead of the redirect URL", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2081708447628959923",
      url: "https://x.com/intrepid_p/status/2081708447628959923",
      authorName: "Intrepid",
      authorHandle: "intrepid_p",
      article: {
        url: "https://x.com/i/article/2081571498809298944",
        title: "Intrepid Ocean - Season Two",
        previewText:
          "The Intrepid Ocean has taken me through twenty-four countries and territories over four years.",
        coverImageUrl: "https://pbs.twimg.com/media/HOM6eO9asAAiZJi.jpg",
      },
      favoriteCount: 5,
      conversationCount: 1,
    });

    const { container } = render(
      <TwitterPreviewCard
        href="https://x.com/intrepid_p/status/2081708447628959923"
        tweetId="2081708447628959923"
      />
    );

    await screen.findByTestId("twitter-article-preview");

    expect(screen.getByText("Article")).toBeInTheDocument();
    expect(screen.queryByText("Post")).not.toBeInTheDocument();
    expect(screen.getByText("Intrepid Ocean - Season Two")).toBeInTheDocument();
    expect(
      screen.getByText(
        "The Intrepid Ocean has taken me through twenty-four countries and territories over four years."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("https://t.co/DQJw6K0lUm")).toBeNull();
    expect(
      screen.getByRole("link", {
        name: "Read article: Intrepid Ocean - Season Two",
      })
    ).toHaveAttribute("href", "https://x.com/i/article/2081571498809298944");
    expect(
      container.querySelector(
        'img[src="https://pbs.twimg.com/media/HOM6eO9asAAiZJi.jpg"]'
      )
    ).toBeInTheDocument();
  });

  it("deduplicates duplicate tweet preview requests by tweet id", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: "https://x.com/Mayudropsphotos/status/2049202644879565155?s=20",
      authorName: "Mayudrops",
      authorHandle: "Mayudropsphotos",
      text: "Same post",
    });

    render(
      <>
        <TwitterPreviewCard
          href="https://x.com/Mayudropsphotos/status/2049202644879565155?s=20"
          tweetId="2049202644879565155"
        />
        <TwitterPreviewCard
          href="https://twitter.com/Mayudropsphotos/status/2049202644879565155?ref_src=twsrc%5Etfw"
          tweetId="2049202644879565155"
        />
      </>
    );

    await waitFor(() => {
      expect(screen.getAllByTestId("twitter-post-preview")).toHaveLength(2);
    });

    expect(mockedFetchTwitterPreview).toHaveBeenCalledTimes(1);
    expect(mockedFetchTwitterPreview).toHaveBeenCalledWith(
      "https://x.com/Mayudropsphotos/status/2049202644879565155?s=20"
    );
  });

  it("falls back from a silent looping GIF to the thumbnail, then to the original post", async () => {
    const href = "https://x.com/artist/status/43";
    const videoUrl = "https://video.twimg.com/tweet_video/HaY5mUnbQAAkzjY.mp4";
    const posterUrl =
      "https://pbs.twimg.com/tweet_video_thumb/HaY5mUnbQAAkzjY?format=webp&name=large";
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "43",
      url: href,
      text: "Moving art",
      mediaVideoUrl: videoUrl,
      mediaPosterUrl: posterUrl,
      media: [{ type: "video", isAnimatedGif: true, posterUrl, videoUrl }],
    });
    const { queryClient } = render(
      <TwitterPreviewCard href={href} tweetId="43" />
    );
    const card = await screen.findByTestId("twitter-post-preview");
    const link = screen.getByRole("link", { name: "Moving art" });
    const smallPoster = posterUrl.replace("large", "small");
    const poster = screen.getByRole("img", { name: "Moving art" });
    expect(poster).toHaveAttribute("src", smallPoster);
    link.focus();
    const video = screen.getByTestId<HTMLVideoElement>("twitter-gif");
    expect(video).toHaveAttribute("inert");
    expect(video).toHaveAttribute("src", videoUrl);
    expect(video).toHaveAttribute("preload", "none");
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.playsInline).toBe(true);
    expect(video.controls).toBe(false);
    expect(
      screen.getByRole("button", { name: "Play animation" })
    ).toBeInTheDocument();
    fireEvent.playing(video);
    expect(link).toHaveFocus();
    expect(link).toHaveAttribute("href", href);
    expect(
      screen.getByRole("button", { name: "Pause animation" })
    ).toBeInTheDocument();
    fireEvent.pause(video);
    expect(link).toHaveFocus();
    fireEvent.error(video);
    expect(link).toHaveFocus();
    expect(card.querySelector("video")).toBeNull();
    expect(poster).toHaveAttribute("src", smallPoster);
    fireEvent.error(poster);
    expect(poster).toHaveAttribute("src", posterUrl);
    fireEvent.error(poster);
    expect(link).toHaveFocus();
    expect(screen.getByRole("link", { name: "Media on X" })).toHaveAttribute(
      "href",
      href
    );

    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "43",
      url: href,
      text: "Moving art",
      mediaVideoUrl: videoUrl,
      mediaPosterUrl: smallPoster,
      media: [
        {
          type: "video",
          isAnimatedGif: true,
          posterUrl: smallPoster,
          videoUrl,
        },
      ],
    });
    await queryClient.invalidateQueries();
    expect(
      await screen.findByRole("img", { name: "Moving art" })
    ).toHaveAttribute("src", smallPoster);
    expect(screen.getByTestId("twitter-gif")).toHaveAttribute("src", videoUrl);
    fireEvent.error(screen.getByRole("img", { name: "Moving art" }));
    expect(screen.getByRole("link", { name: "Media on X" })).toHaveAttribute(
      "href",
      href
    );
  });

  it("renders playable video media when available", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2057727911914844378",
      url: "https://x.com/elonmusk/status/2057727911914844378",
      authorName: "Elon Musk",
      authorHandle: "elonmusk",
      text: "Humans using Mythos as seen by Mythos",
      mediaImageUrl: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
      mediaVideoUrl: "https://video.twimg.com/tweet_video/1080x1350.mp4",
      mediaVideoHlsUrl: "https://video.twimg.com/tweet_video/playlist.m3u8",
      mediaCaptionsUrl: "https://video.twimg.com/tweet_video/captions.vtt",
      mediaPosterUrl: "https://pbs.twimg.com/tweet_video_thumb/example.jpg",
      mediaVideoVariants: [
        {
          url: "https://video.twimg.com/tweet_video/2160x2700.mp4",
          width: 2160,
          height: 2700,
          quality: 2160,
          bitrate: 25000000,
        },
        {
          url: "https://video.twimg.com/tweet_video/1080x1350.mp4",
          width: 1080,
          height: 1350,
          quality: 1080,
          bitrate: 10368000,
        },
        {
          url: "https://video.twimg.com/tweet_video/720x900.mp4",
          width: 720,
          height: 900,
          quality: 720,
          bitrate: 2176000,
        },
      ],
    });

    const { container } = render(
      <TwitterPreviewCard
        href="https://x.com/elonmusk/status/2057727911914844378"
        tweetId="2057727911914844378"
      />
    );

    await screen.findByTestId("twitter-post-preview");
    const video = container.querySelector("video");

    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "https://video.twimg.com/tweet_video/1080x1350.mp4"
      )
    );
    expect(video).toHaveAttribute(
      "poster",
      "https://pbs.twimg.com/tweet_video_thumb/example.jpg"
    );
    expect(video).toHaveAttribute("controls");
    expect(video).not.toHaveAttribute("autoplay");
    expect(
      screen.queryByRole("button", { name: "Full screen" })
    ).not.toBeInTheDocument();
    expect(container.querySelector("track")).toHaveAttribute(
      "kind",
      "captions"
    );
    expect(container.querySelector("track")).toHaveAttribute(
      "label",
      "Captions"
    );
    expect(container.querySelector("track")).toHaveAttribute("srclang", "und");
    expect(container.querySelector("track")).not.toHaveAttribute("default");

    expect(screen.queryByText("1080p")).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );
    expect(
      screen.getByRole("dialog", { name: "Video quality" })
    ).toBeInTheDocument();
    expect(screen.getByText("Video quality")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: "1080p" })).toHaveAttribute(
        "aria-checked",
        "true"
      )
    );
    expect(screen.getByRole("radio", { name: /Auto/ })).toHaveAttribute(
      "aria-checked",
      "false"
    );
    expect(screen.queryByText("(1080p)")).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "2160p" })).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Close video quality menu" })
    );
    expect(
      screen.queryByRole("dialog", { name: "Video quality" })
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );
    expect(
      screen.getByRole("dialog", { name: "Video quality" })
    ).toBeInTheDocument();
    if (!video) {
      throw new Error("Expected video element to render");
    }
    await userEvent.click(video);
    expect(
      screen.queryByRole("dialog", { name: "Video quality" })
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );
    if (video) {
      Object.defineProperty(video, "currentTime", {
        configurable: true,
        writable: true,
        value: 12,
      });
      Object.defineProperty(video, "duration", {
        configurable: true,
        value: 30,
      });
      Object.defineProperty(video, "readyState", {
        configurable: true,
        value: HTMLMediaElement.HAVE_METADATA,
      });
    }
    await userEvent.click(screen.getByRole("radio", { name: "720p" }));
    await waitFor(() =>
      expect(container.querySelector("video")).toHaveAttribute(
        "src",
        "https://video.twimg.com/tweet_video/720x900.mp4"
      )
    );
    expect(container.querySelector("video")?.currentTime).toBe(12);
  });

  it("ignores deferred playback aborts without hiding other failures", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2057727911914844378",
      url: "https://x.com/elonmusk/status/2057727911914844378",
      authorName: "Elon Musk",
      authorHandle: "elonmusk",
      text: "Humans using Mythos as seen by Mythos",
      mediaVideoUrl: "https://video.twimg.com/tweet_video/1080x1350.mp4",
      mediaVideoHlsUrl: "https://video.twimg.com/tweet_video/playlist.m3u8",
      mediaVideoVariants: [
        {
          url: "https://video.twimg.com/tweet_video/1080x1350.mp4",
          width: 1080,
          height: 1350,
          quality: 1080,
        },
        {
          url: "https://video.twimg.com/tweet_video/720x900.mp4",
          width: 720,
          height: 900,
          quality: 720,
        },
      ],
    });

    const { container } = render(
      <TwitterPreviewCard
        href="https://x.com/elonmusk/status/2057727911914844378"
        tweetId="2057727911914844378"
      />
    );

    await screen.findByTestId("twitter-post-preview");
    const video = container.querySelector("video");
    if (!video) {
      throw new Error("Expected video element to render");
    }
    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "https://video.twimg.com/tweet_video/1080x1350.mp4"
      )
    );

    Object.defineProperties(video, {
      currentTime: { configurable: true, writable: true, value: 12 },
      duration: { configurable: true, value: 30 },
      readyState: {
        configurable: true,
        value: HTMLMediaElement.HAVE_NOTHING,
      },
      paused: { configurable: true, value: false },
      ended: { configurable: true, value: false },
    });

    const play = jest.mocked(HTMLMediaElement.prototype.play);
    play.mockClear();
    const abortedPlayback = createDeferredPlayRejection();
    play.mockReturnValueOnce(abortedPlayback.promise);

    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );
    await userEvent.click(screen.getByRole("radio", { name: "720p" }));
    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "https://video.twimg.com/tweet_video/720x900.mp4"
      )
    );
    expect(play).not.toHaveBeenCalled();

    fireEvent.loadedMetadata(video);
    await waitFor(() => expect(play).toHaveBeenCalledTimes(1));
    expect(video.currentTime).toBe(12);

    abortedPlayback.reject(
      new DOMException("The operation was aborted.", "AbortError")
    );
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(captureExceptionMock).not.toHaveBeenCalled();

    const unsupportedError = new DOMException(
      "The media source is not supported.",
      "NotSupportedError"
    );
    const unsupportedPlayback = createDeferredPlayRejection();
    play.mockReturnValueOnce(unsupportedPlayback.promise);

    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );
    await userEvent.click(screen.getByRole("radio", { name: "1080p" }));
    await waitFor(() =>
      expect(video).toHaveAttribute(
        "src",
        "https://video.twimg.com/tweet_video/1080x1350.mp4"
      )
    );
    fireEvent.loadedMetadata(video);
    await waitFor(() => expect(play).toHaveBeenCalledTimes(2));

    unsupportedPlayback.reject(unsupportedError);
    await waitFor(() =>
      expect(captureExceptionMock).toHaveBeenCalledWith(unsupportedError)
    );
  });

  it("does not render a duplicate manual quality option for HLS-only video", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2057727911914844378",
      url: "https://x.com/elonmusk/status/2057727911914844378",
      authorName: "Elon Musk",
      authorHandle: "elonmusk",
      text: "HLS only",
      mediaVideoUrl: "https://video.twimg.com/tweet_video/playlist.m3u8",
      mediaVideoHlsUrl: "https://video.twimg.com/tweet_video/playlist.m3u8",
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/elonmusk/status/2057727911914844378"
        tweetId="2057727911914844378"
      />
    );

    await screen.findByTestId("twitter-post-preview");

    expect(
      screen.queryByRole("button", { name: "Video quality" })
    ).not.toBeInTheDocument();
  });

  it("labels a single manual video variant when HLS is also available", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2057727911914844378",
      url: "https://x.com/elonmusk/status/2057727911914844378",
      authorName: "Elon Musk",
      authorHandle: "elonmusk",
      text: "Single MP4",
      mediaVideoUrl: "https://video.twimg.com/tweet_video/720x900.mp4",
      mediaVideoHlsUrl: "https://video.twimg.com/tweet_video/playlist.m3u8",
      mediaVideoVariants: [
        {
          url: "https://video.twimg.com/tweet_video/720x900.mp4",
          width: 720,
          height: 900,
          quality: 720,
          bitrate: 2176000,
        },
      ],
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/elonmusk/status/2057727911914844378"
        tweetId="2057727911914844378"
      />
    );

    await screen.findByTestId("twitter-post-preview");
    await userEvent.click(
      screen.getByRole("button", { name: "Video quality" })
    );

    expect(screen.getByRole("radio", { name: "720p" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Option 1" })).toBeNull();
  });

  it("renders the tweet preview card as a native link", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: "https://x.com/Mayudropsphotos/status/2049202644879565155",
      authorName: "Mayudrops",
      authorHandle: "Mayudropsphotos",
      text: "Post text",
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/Mayudropsphotos/status/2049202644879565155"
        tweetId="2049202644879565155"
      />
    );

    await screen.findByTestId("twitter-post-preview");
    expect(
      screen.getByRole("link", { name: "Open post on X" })
    ).toHaveAttribute(
      "href",
      "https://x.com/Mayudropsphotos/status/2049202644879565155"
    );
    expect(
      screen.getAllByRole("link", { name: "Open post on X" })
    ).toHaveLength(1);
    expect(screen.queryByRole("link", { name: "Open X post" })).toBeNull();
  });

  it("renders source fallback and hides empty facts when counts are unavailable", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: "https://x.com/Mayudropsphotos/status/2049202644879565155",
      authorName: "Mayudrops",
      authorHandle: "Mayudropsphotos",
      text: "Post text",
      favoriteCount: 0,
      conversationCount: 0,
      retweetCount: 0,
      bookmarkCount: 0,
      viewCount: 0,
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/Mayudropsphotos/status/2049202644879565155"
        tweetId="2049202644879565155"
      />
    );

    await screen.findByTestId("twitter-post-preview");

    expect(
      screen.getByText("x.com/Mayudropsphotos/status/2049202644879565155")
    ).toBeInTheDocument();
    expect(screen.queryByText("Views")).not.toBeInTheDocument();
    expect(screen.queryByText("Likes")).not.toBeInTheDocument();
    expect(screen.queryByText("Replies")).not.toBeInTheDocument();
    expect(screen.queryByText("Reposts")).not.toBeInTheDocument();
    expect(screen.queryByText("Bookmarks")).not.toBeInTheDocument();
  });

  it("renders multiple media items in a gallery grid", async () => {
    const playMock = jest.mocked(HTMLMediaElement.prototype.play);
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2058813617554723314",
      url: "https://x.com/Casa_NUA/status/2058813617554723314",
      authorName: "CasaNUA.6529",
      authorHandle: "Casa_NUA",
      text: "Gallery tweet",
      media: [
        {
          type: "image",
          imageUrl: "https://pbs.twimg.com/media/photo-one.jpg",
        },
        {
          type: "video",
          videoUrl: "https://video.twimg.com/ext_tw_video/video-one.mp4",
          videoHlsUrl: "https://video.twimg.com/ext_tw_video/video-one.m3u8",
          posterUrl: "https://pbs.twimg.com/media/video-poster.jpg",
          videoVariants: [
            {
              url: "https://video.twimg.com/ext_tw_video/video-one-1080.mp4",
              quality: 1080,
            },
            {
              url: "https://video.twimg.com/ext_tw_video/video-one.mp4",
              quality: 720,
            },
          ],
        },
        {
          type: "image",
          imageUrl: "https://pbs.twimg.com/media/photo-two.jpg",
        },
      ],
    });

    const { container } = render(
      <TwitterPreviewCard
        href="https://x.com/Casa_NUA/status/2058813617554723314"
        tweetId="2058813617554723314"
      />
    );

    await screen.findByTestId("twitter-post-preview");

    expect(screen.getAllByRole("img", { name: "Gallery tweet" })).toHaveLength(
      2
    );
    await userEvent.click(screen.getByRole("button", { name: "Tweet video" }));
    const video = container.querySelector("video");
    expect(video).toHaveAttribute(
      "src",
      "https://video.twimg.com/ext_tw_video/video-one.mp4"
    );
    expect(video).toHaveAttribute("controls");
    expect(video).toHaveAttribute("autoplay");
    expect(video).toHaveProperty("muted", true);
    expect(playMock).toHaveBeenCalled();
    expect(
      screen.queryByRole("button", { name: "Video quality" })
    ).not.toBeInTheDocument();
  });

  it("renders reply context and clickable mention links", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2058813617554723314",
      url: "https://x.com/Casa_NUA/status/2058813617554723314",
      authorName: "CasaNUA.6529",
      authorHandle: "Casa_NUA",
      replyToHandle: "Casa_NUA",
      text: "5/ 6529 Seizing is a close-up of @punk6529.\n\nHere sharing a display with @Viva_La_Vandal and @BillyNFTees.",
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/Casa_NUA/status/2058813617554723314"
        tweetId="2058813617554723314"
      />
    );

    await screen.findByTestId("twitter-post-preview");

    expect(screen.getByText("Replying to")).toBeInTheDocument();
    const casaLinks = screen.getAllByRole("link", { name: "@Casa_NUA" });
    expect(casaLinks).toHaveLength(2);
    for (const casaLink of casaLinks) {
      expect(casaLink).toHaveAttribute("href", "https://x.com/Casa_NUA");
    }
    expect(screen.getByRole("link", { name: "@punk6529" })).toHaveAttribute(
      "href",
      "https://x.com/punk6529"
    );
    expect(
      screen.getByRole("link", { name: "@Viva_La_Vandal" })
    ).toHaveAttribute("href", "https://x.com/Viva_La_Vandal");
    expect(screen.getByRole("link", { name: "@BillyNFTees" })).toHaveAttribute(
      "href",
      "https://x.com/BillyNFTees"
    );
  });

  it("does not link email or mid-word at signs as Twitter handles", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2058813617554723314",
      url: "https://x.com/Casa_NUA/status/2058813617554723314",
      authorName: "CasaNUA.6529",
      authorHandle: "Casa_NUA",
      text: "Email art@example.com and mid@word are not handles, but @punk6529 is.",
    });

    render(
      <TwitterPreviewCard
        href="https://x.com/Casa_NUA/status/2058813617554723314"
        tweetId="2058813617554723314"
      />
    );

    await screen.findByTestId("twitter-post-preview");

    expect(screen.queryByRole("link", { name: "@example" })).toBeNull();
    expect(screen.queryByRole("link", { name: "@word" })).toBeNull();
    expect(screen.getByRole("link", { name: "@punk6529" })).toHaveAttribute(
      "href",
      "https://x.com/punk6529"
    );
  });

  it("does not show old tweet intent actions in the preview card", async () => {
    mockedFetchTwitterPreview.mockResolvedValue({
      tweetId: "2049202644879565155",
      url: "https://x.com/Mayudropsphotos/status/2049202644879565155",
      authorName: "Mayudrops",
      authorHandle: "Mayudropsphotos",
      text: "Post text",
    });

    const href = "https://x.com/Mayudropsphotos/status/2049202644879565155";
    render(<TwitterPreviewCard href={href} tweetId="2049202644879565155" />);

    await screen.findByTestId("twitter-post-preview");
    expect(screen.queryByRole("button", { name: /copy/i })).toBeNull();
    expect(screen.queryByRole("link", { name: "Like" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Reply" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Repost" })).toBeNull();
  });

  it("shows a native fallback card when metadata cannot be fetched", async () => {
    mockedFetchTwitterPreview.mockRejectedValue(new Error("failed"));

    render(
      <TwitterPreviewCard
        href="https://x.com/Mayudropsphotos/status/2057513333985554492"
        tweetId="2057513333985554492"
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("twitter-post-fallback")).toBeInTheDocument();
    });
    expect(screen.getByText("X post preview unavailable")).toBeInTheDocument();
    expect(
      screen.getByText(
        "https://x.com/Mayudropsphotos/status/2057513333985554492"
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open on X" })).toHaveAttribute(
      "href",
      "https://x.com/Mayudropsphotos/status/2057513333985554492"
    );
    expect(screen.getByRole("button", { name: /copy/i })).toHaveTextContent(
      "Copy"
    );
    expect(
      screen.queryByRole("link", { name: /like/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /reply/i })
    ).not.toBeInTheDocument();
  });
});
