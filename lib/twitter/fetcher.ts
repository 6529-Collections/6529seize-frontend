import "next/dist/compiled/server-only";

import LruTtlCache from "@/lib/cache/lruTtl";
import { discardResponse } from "@/lib/fetch/fetchDeadline";
import { readLimitedText } from "@/lib/fetch/limitedBody";
import { fetchPublicUrl } from "@/lib/security/urlGuard";
import { parseTwitterOEmbed } from "./parser";
import { extractTweetMedia } from "./meta";
import type { TweetPreview, TwitterOEmbedResponse } from "./types";
import { buildCanonicalTweetUrl, parseTweetUrl } from "./url";
import { getSyndicationToken, parseSyndicationPreview } from "./syndication";

const TWITTER_OEMBED_ENDPOINT = "https://publish.twitter.com/oembed";
const TWITTER_SYNDICATION_ENDPOINT =
  "https://cdn.syndication.twimg.com/tweet-result";
const TWITTER_PREVIEW_CACHE_TTL_MS = 10 * 60 * 1000;
const TWITTER_PREVIEW_CACHE_MAX_ITEMS = 500;
const TWITTER_PREVIEW_FETCH_TIMEOUT_MS = 8000;
const TWITTER_MEDIA_FETCH_TIMEOUT_MS = 5000;
const TWITTER_PAGE_MAX_BYTES = 2 * 1024 * 1024;
const TWITTER_PAGE_MAX_REDIRECTS = 3;
const TWITTER_PAGE_HOST_SUFFIXES = ["twitter.com", "x.com"] as const;

const previewCache = new LruTtlCache<string, Promise<TweetPreview>>({
  max: TWITTER_PREVIEW_CACHE_MAX_ITEMS,
  ttlMs: TWITTER_PREVIEW_CACHE_TTL_MS,
});

type FetchTweetPreviewOptions = {
  readonly fetchImpl?: typeof fetch;
};

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<Response> {
  const controller = new AbortController();
  const timeout = globalThis.setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    return await fetchImpl(input, {
      ...init,
      signal: controller.signal,
    });
  } finally {
    globalThis.clearTimeout(timeout);
  }
}

function assertOEmbedResponse(value: unknown): TwitterOEmbedResponse {
  if (typeof value !== "object" || value === null) {
    throw new TypeError("Invalid Twitter oEmbed response.");
  }

  const record = value as Record<string, unknown>;
  if (typeof record["html"] !== "string") {
    throw new TypeError("Twitter oEmbed response did not include HTML.");
  }

  return {
    ...(typeof record["url"] === "string" ? { url: record["url"] } : {}),
    ...(typeof record["author_name"] === "string"
      ? { author_name: record["author_name"] }
      : {}),
    ...(typeof record["author_url"] === "string"
      ? { author_url: record["author_url"] }
      : {}),
    html: record["html"],
  };
}

async function fetchSyndicationPreview(
  tweetId: string,
  fetchImpl: typeof fetch
): Promise<TweetPreview | undefined> {
  const endpoint = new URL(TWITTER_SYNDICATION_ENDPOINT);
  endpoint.searchParams.set("id", tweetId);
  endpoint.searchParams.set("lang", "en");
  endpoint.searchParams.set("token", getSyndicationToken(tweetId));

  const response = await fetchWithTimeout(
    endpoint,
    { headers: { Accept: "application/json" } },
    TWITTER_PREVIEW_FETCH_TIMEOUT_MS,
    fetchImpl
  );

  if (!response.ok) {
    discardResponse(response);
    return undefined;
  }

  const payload: unknown = await response.json();
  const screenName =
    typeof payload === "object" && payload !== null
      ? (payload as { user?: { screen_name?: unknown } }).user?.screen_name
      : undefined;
  return parseSyndicationPreview(
    payload,
    buildCanonicalTweetUrl(
      tweetId,
      typeof screenName === "string" ? screenName : undefined
    ),
    tweetId
  );
}

// The tweet page is fetched through the public-address guard and may only
// redirect within Twitter/X hosts.
async function fetchTweetPageMedia(
  pageUrl: string,
  preview: TweetPreview
): Promise<TweetPreview> {
  const response = await fetchPublicUrl(
    pageUrl,
    {
      headers: {
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "User-Agent":
          "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)",
      },
    },
    {
      policy: { allowedHostSuffixes: TWITTER_PAGE_HOST_SUFFIXES },
      maxRedirects: TWITTER_PAGE_MAX_REDIRECTS,
      timeoutMs: TWITTER_MEDIA_FETCH_TIMEOUT_MS,
    }
  );

  if (!response.ok) {
    discardResponse(response);
    return preview;
  }

  const media = extractTweetMedia(
    await readLimitedText(response, TWITTER_PAGE_MAX_BYTES),
    preview
  );
  if (!media) return preview;

  return {
    ...preview,
    media: [media],
    ...(media.imageUrl ? { mediaImageUrl: media.imageUrl } : {}),
    ...(media.videoUrl ? { mediaVideoUrl: media.videoUrl } : {}),
    ...(media.posterUrl ? { mediaPosterUrl: media.posterUrl } : {}),
  };
}

function withPageMedia(
  pageUrl: string,
  preview: TweetPreview
): Promise<TweetPreview> {
  // A page failure must leave the author, text and original link intact.
  return fetchTweetPageMedia(pageUrl, preview).catch(() => preview);
}

async function fetchTweetPreviewUncached(
  href: string,
  options: FetchTweetPreviewOptions = {}
): Promise<TweetPreview> {
  const parsed = parseTweetUrl(href);
  if (!parsed) {
    throw new Error("Invalid Twitter/X status URL.");
  }

  // Upstream requests and the cached preview use a URL rebuilt from the
  // parsed tweet, never the caller's link text.
  const canonicalUrl = buildCanonicalTweetUrl(
    parsed.tweetId,
    parsed.authorHandle
  );
  const endpoint = new URL(TWITTER_OEMBED_ENDPOINT);
  endpoint.searchParams.set("url", canonicalUrl);
  endpoint.searchParams.set("omit_script", "true");
  endpoint.searchParams.set("dnt", "true");

  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const syndicationPreview = await fetchSyndicationPreview(
      parsed.tweetId,
      fetchImpl
    );
    if (syndicationPreview) {
      if (
        syndicationPreview.mediaLink &&
        !syndicationPreview.media &&
        !syndicationPreview.article
      ) {
        return withPageMedia(canonicalUrl, syndicationPreview);
      }
      return syndicationPreview;
    }
  } catch {
    // Fall back to oEmbed below.
  }

  const response = await fetchWithTimeout(
    endpoint,
    { headers: { Accept: "application/json" } },
    TWITTER_PREVIEW_FETCH_TIMEOUT_MS,
    fetchImpl
  );

  if (!response.ok) {
    throw new Error(`Twitter oEmbed failed with status ${response.status}.`);
  }

  const oembed = assertOEmbedResponse(await response.json());
  const preview = parseTwitterOEmbed(oembed, canonicalUrl, parsed.tweetId);
  return withPageMedia(canonicalUrl, preview);
}

export function fetchTweetPreview(
  href: string,
  options: FetchTweetPreviewOptions = {}
): Promise<TweetPreview> {
  const parsed = parseTweetUrl(href);
  if (!parsed) {
    return Promise.reject(new Error("Invalid Twitter/X status URL."));
  }

  const cacheKey = `twitter:syndication-v5:${parsed.tweetId}`;
  const cached = previewCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const request = fetchTweetPreviewUncached(href, options).catch(
    (error: unknown) => {
      previewCache.delete(cacheKey);
      throw error;
    }
  );
  previewCache.set(cacheKey, request);

  return request;
}
