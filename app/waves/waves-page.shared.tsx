import {
  QueryClient,
  dehydrate,
  HydrationBoundary,
} from "@tanstack/react-query";
import { Suspense, cache } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

import {
  getAppMetadata,
  getLargeSocialCardMetadata,
} from "@/components/providers/metadata";
import { toMetadataExcerpt } from "@/helpers/metadataText";
import WavesPageClient, { type WavesPublicPreview } from "./page.client";
import { fetchPublicWaveFeed } from "./public-wave-feed.server";
import { fetchPublicWaveDrop } from "./public-wave-drop.server";
import { fetchServerWaveFeedSeed } from "./wave-feed-seed.server";
import WaveServerFeedSeed, {
  WaveServerFeedSeedGate,
} from "@/components/waves/WaveServerFeedSeed";
import { getAppCommonHeaders } from "@/helpers/server.app.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { fetchWaveDropsPageV2 } from "@/services/api/wave-drops-page-v2-api";
import { getWaveQueryKey } from "@/services/api/wave-query";
import { SERVER_WAVE_FEED_SEED_REQUEST_LIMIT } from "@/contexts/wave/server-wave-feed-seed";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ApiOgMetadata } from "@/generated/models/ApiOgMetadata";
import type { ApiOgMetadataProfile } from "@/generated/models/ApiOgMetadataProfile";
import { ApiDropMainType } from "@/generated/models/ApiDropMainType";
import { formatAddress } from "@/helpers/Helpers";
import { isPublicNonDirectMessageWave } from "@/helpers/waves/wave.helpers";
import { withDescriptionReactionCounts } from "@/helpers/waves/wave-description-reactions.helpers";
import { isChainId } from "@/helpers/chain-id.helpers";
import ChainWaveIdRedirect from "@/components/waves/ChainWaveIdRedirect";
import { DEFAULT_LOCALE, resolveExplicitLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  getWaveRedirectRoute,
  type RouteSearchParams,
} from "@/helpers/navigation.helpers";
import JsonLdScript from "@/lib/structured-data/json-ld";
import {
  buildWavePageJsonLd,
  buildWavesIndexPageJsonLd,
} from "@/lib/structured-data/waves";
import {
  getServerRouteAuthCohort,
  SERVER_ROUTE_SPAN_NAMES,
  traceServerRouteData,
} from "@/utils/monitoring/serverRouteTelemetry";

export type WavesSearchParams = RouteSearchParams;

type WaveRequestContext = {
  readonly waveId: string | null;
  readonly wave: ApiWave | null;
  readonly headers: Record<string, string>;
};

type WaveFetchResult =
  | { readonly ok: true; readonly wave: ApiWave | null }
  | { readonly ok: false; readonly error: unknown };

type WaveRequestContextResult = {
  readonly context: WaveRequestContext;
  readonly fetchResult: WaveFetchResult;
};

export const getFirstSearchParamValue = (
  searchParams: WavesSearchParams,
  key: string
): string | null => {
  const value = searchParams[key];
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return typeof value === "string" ? value : null;
};

const getStructuredDataDropParam = (
  searchParams: WavesSearchParams
): { key: "serialNo" | "drop"; value: string } | null => {
  const serialNo = getFirstSearchParamValue(searchParams, "serialNo")?.trim();
  if (serialNo) {
    return { key: "serialNo", value: serialNo };
  }

  const drop = getFirstSearchParamValue(searchParams, "drop")?.trim();
  if (drop) {
    return { key: "drop", value: drop };
  }

  return null;
};

const getDropMetadataId = (searchParams: WavesSearchParams): string | null =>
  getStructuredDataDropParam(searchParams)?.value ?? null;

const buildWaveStructuredDataPath = ({
  waveId,
  searchParams,
}: {
  readonly waveId: string | null;
  readonly searchParams: WavesSearchParams;
}): string => {
  if (waveId === null) {
    return "/waves";
  }

  const params = new URLSearchParams();
  const dropParam = getStructuredDataDropParam(searchParams);

  if (dropParam) {
    params.set(dropParam.key, dropParam.value);
  }

  const queryString = params.toString();
  const path = `/waves/${encodeURIComponent(waveId)}`;
  return queryString ? `${path}?${queryString}` : path;
};

const fetchWaveCached = cache(
  async (
    waveId: string | null,
    headersKey: string
  ): Promise<WaveFetchResult> => {
    if (waveId === null) {
      return { ok: true, wave: null };
    }
    let headers: Record<string, string> = {};
    try {
      headers = headersKey
        ? (JSON.parse(headersKey) as Record<string, string>)
        : {};
    } catch {
      headers = {};
    }
    try {
      return {
        ok: true,
        wave: withDescriptionReactionCounts(
          await commonApiFetch<ApiWave>({
            endpoint: `waves/${waveId}`,
            headers,
          })
        ),
      };
    } catch (error) {
      console.warn("Failed to fetch wave", { waveId, error });
      return { ok: false, error };
    }
  }
);

const fetchDropOgMetadataCached = cache(
  async (dropId: string, headersKey: string): Promise<ApiOgMetadata | null> => {
    const normalizedDropId = dropId.trim();
    const encodedDropId = encodeURIComponent(normalizedDropId);
    let headers: Record<string, string> = {};
    try {
      headers = headersKey
        ? (JSON.parse(headersKey) as Record<string, string>)
        : {};
    } catch {
      headers = {};
    }
    try {
      return await commonApiFetch<ApiOgMetadata>({
        endpoint: `og-metadata/drops/${encodedDropId}`,
        headers,
      });
    } catch (error) {
      console.warn("Failed to fetch drop OG metadata", {
        dropId: normalizedDropId,
        error,
      });
      return null;
    }
  }
);

export const isApiWaveDirectMessage = (wave: ApiWave): boolean =>
  wave.chat?.scope?.group?.is_direct_message === true;

async function fetchWaveContextResult(
  waveId: string | null,
  providedHeaders?: Record<string, string>
): Promise<WaveRequestContextResult> {
  const headers = providedHeaders ?? (await getAppCommonHeaders());
  const headersKey = JSON.stringify(headers);
  const fetchResult = await fetchWaveCached(waveId, headersKey);

  return {
    context: {
      waveId,
      wave: fetchResult.ok ? fetchResult.wave : null,
      headers,
    },
    fetchResult,
  };
}

export async function fetchWaveContext(
  waveId: string | null,
  providedHeaders?: Record<string, string>
): Promise<WaveRequestContext> {
  const result = await fetchWaveContextResult(waveId, providedHeaders);
  return result.context;
}

export async function renderWavesPageContent({
  waveId,
  searchParams,
  routeContext = "waves",
  includePublicPreview = true,
  includeServerFeedSeed = true,
}: {
  waveId: string | null;
  searchParams: WavesSearchParams;
  routeContext?: "waves" | "messages" | undefined;
  readonly includePublicPreview?: boolean;
  readonly includeServerFeedSeed?: boolean;
}) {
  if (waveId === null) {
    return traceServerRouteData(
      {
        name: SERVER_ROUTE_SPAN_NAMES.wavesIndexDataPath,
        routeFamily: "/waves",
        dataPath: "none",
        apiRequestCount: 0,
      },
      () => (
        <>
          <JsonLdScript data={buildWavesIndexPageJsonLd()} />
          <Suspense fallback={null}>
            <WavesPageClient />
          </Suspense>
        </>
      )
    );
  }

  const headers = await getAppCommonHeaders();
  let context: WaveRequestContext;
  try {
    context = await traceServerRouteData(
      {
        name: SERVER_ROUTE_SPAN_NAMES.wavesMetadataFetch,
        routeFamily: "/waves/[wave]",
        dataPath: "wave_metadata",
        apiRequestCount: 1,
        authCohort: getServerRouteAuthCohort(headers),
      },
      async () => {
        const result = await fetchWaveContextResult(waveId, headers);
        if (!result.fetchResult.ok) {
          throw result.fetchResult.error;
        }
        return result.context;
      }
    );
  } catch {
    context = { waveId, wave: null, headers };
  }
  const queryClient = new QueryClient();

  if (context.waveId && context.wave) {
    const redirectRoute = getWaveRedirectRoute({
      requestedWaveId: context.waveId,
      waveId: context.wave.id,
      isDirectMessage: isApiWaveDirectMessage(context.wave),
      routeContext,
      searchParams,
    });
    if (redirectRoute) {
      redirect(redirectRoute);
    }

    queryClient.setQueryData(getWaveQueryKey(context.waveId), context.wave);
  }

  const initialFeedRouteFamily =
    routeContext === "messages" ? "/messages/[wave]" : "/waves/[wave]";
  const selectedDrop = getStructuredDataDropParam(searchParams);
  const canPreviewPublicWave =
    includePublicPreview &&
    routeContext === "waves" &&
    context.waveId !== null &&
    context.wave !== null &&
    isPublicNonDirectMessageWave(context.wave);
  const needsFeedSeed =
    includeServerFeedSeed && context.waveId !== null && context.wave !== null;
  const needsPublicFeed = canPreviewPublicWave && !selectedDrop;
  // Signed out, the chat's first page and the public preview are the same
  // messages, so read them once. A signed-in reader's page can hold messages
  // that are not public, so the preview keeps its own anonymous read.
  const signedOutPage =
    needsFeedSeed &&
    needsPublicFeed &&
    context.waveId &&
    getServerRouteAuthCohort(context.headers) === "anonymous"
      ? fetchWaveDropsPageV2({
          waveId: context.waveId,
          limit: SERVER_WAVE_FEED_SEED_REQUEST_LIMIT,
          headers: context.headers,
        })
      : undefined;
  const initialFeedPromise =
    needsFeedSeed && context.waveId
      ? fetchServerWaveFeedSeed({
          headers: context.headers,
          routeFamily: initialFeedRouteFamily,
          waveId: context.waveId,
          ...(signedOutPage ? { page: signedOutPage } : {}),
        })
      : null;
  const publicFeedPromise =
    needsPublicFeed && context.waveId
      ? fetchPublicWaveFeed(context.waveId, signedOutPage)
      : null;
  const publicDropPromise =
    canPreviewPublicWave && context.waveId && selectedDrop
      ? fetchPublicWaveDrop(context.waveId, selectedDrop)
      : null;

  const dropMetadataId = getDropMetadataId(searchParams)?.trim();
  const dropMetadata =
    context.wave && dropMetadataId
      ? await fetchDropOgMetadataCached(
          dropMetadataId,
          JSON.stringify(context.headers)
        )
      : null;
  const publicFeed = publicFeedPromise ? await publicFeedPromise : null;
  const publicDrop = publicDropPromise ? await publicDropPromise : null;
  let publicPreview: WavesPublicPreview | null = null;
  if (publicDrop) {
    publicPreview = {
      drop: publicDrop,
      locale: resolveExplicitLocale({
        get: (key) => getFirstSearchParamValue(searchParams, key),
      }),
    };
  } else if (publicFeed?.ok && publicFeed.items.length > 0) {
    publicPreview = { feed: publicFeed };
  }
  const wavesPageClient = (
    <WavesPageClient
      publicPreview={publicPreview}
      waveName={context.wave?.name}
    />
  );

  return (
    <>
      <JsonLdScript
        data={
          context.wave
            ? buildWavePageJsonLd({
                wave: context.wave,
                path: buildWaveStructuredDataPath({
                  waveId: context.waveId,
                  searchParams,
                }),
                dropMetadata,
              })
            : buildWavesIndexPageJsonLd()
        }
      />
      <HydrationBoundary state={dehydrate(queryClient)}>
        {context.waveId && !context.wave && isChainId(context.waveId) ? (
          <ChainWaveIdRedirect chainId={context.waveId} />
        ) : null}
        {initialFeedPromise && context.waveId && context.wave ? (
          <WaveServerFeedSeedGate waveId={context.waveId}>
            <Suspense fallback={null}>
              <WaveServerFeedSeed
                promise={initialFeedPromise}
                wave={context.wave}
                waveId={context.waveId}
              />
            </Suspense>
            <Suspense fallback={null}>{wavesPageClient}</Suspense>
          </WaveServerFeedSeedGate>
        ) : (
          <Suspense fallback={null}>{wavesPageClient}</Suspense>
        )}
      </HydrationBoundary>
    </>
  );
}

export async function buildWavesMetadata(
  waveId: string | null,
  searchParams: WavesSearchParams = {}
): Promise<Metadata> {
  if (waveId === null) {
    return getAppMetadata(
      {
        title: "Waves | Brain",
        description: "Browse and explore waves",
      },
      { canonicalPath: "/waves" }
    );
  }

  const shortUuid =
    waveId.length > 12 ? `${waveId.slice(0, 8)}...${waveId.slice(-4)}` : waveId;
  const metadataHeaders = await getAppCommonHeaders();
  const metadataHeadersKey = JSON.stringify(metadataHeaders);
  const waveResult = await fetchWaveCached(waveId, metadataHeadersKey);
  const wave = waveResult.ok ? waveResult.wave : null;

  if (wave === null) {
    return getAppMetadata(
      {
        title: `Wave ${shortUuid} | Waves`,
        description: "Browse and explore waves",
      },
      { robots: { index: false, follow: true } }
    );
  }

  const isIndexableWave = isPublicNonDirectMessageWave(wave);
  // A link can name the wave by its chain id; the page redirects it to the
  // wave's own id, which is the canonical URL.
  const canonicalPath = buildWaveStructuredDataPath({
    waveId: wave.id,
    searchParams,
  });
  const metadataOptions = {
    canonicalPath,
    robots: { index: isIndexableWave, follow: true },
  };

  const waveName =
    typeof wave.name === "string" && wave.name.trim().length > 0
      ? wave.name.trim()
      : `Wave ${shortUuid}`;
  const descriptionDrop = wave.description_drop as
    | {
        readonly parts?:
          | ReadonlyArray<{ readonly content?: string | null }>
          | undefined;
      }
    | undefined;
  const description = isIndexableWave
    ? (toMetadataExcerpt(descriptionDrop?.parts?.[0]?.content) ??
      t(DEFAULT_LOCALE, "waves.pageMetadata.publicDescription", { waveName }))
    : t(DEFAULT_LOCALE, "waves.pageMetadata.privateDescription");

  const dropMetadataId = getDropMetadataId(searchParams)?.trim();
  if (dropMetadataId) {
    const dropMetadata = await fetchDropOgMetadataCached(
      dropMetadataId,
      metadataHeadersKey
    );
    const dropPageMetadata = buildDropPageMetadata({
      dropId: dropMetadataId,
      metadata: dropMetadata,
      waveName,
    });

    if (dropPageMetadata) {
      return getAppMetadata(dropPageMetadata, metadataOptions);
    }
  }

  return getAppMetadata(
    getLargeSocialCardMetadata({
      title: t(DEFAULT_LOCALE, "waves.pageMetadata.title", { waveName }),
      description,
      ogImage: `/api/og-metadata/waves/${encodeURIComponent(wave.id)}`,
      ogImageAlt: t(DEFAULT_LOCALE, "waves.pageMetadata.ogImageAlt", {
        waveName,
      }),
    }),
    metadataOptions
  );
}

const getDropAuthorDisplay = (
  author: ApiOgMetadataProfile | undefined
): string => {
  const handle = author?.handle?.trim();
  if (handle) {
    return `@${handle.replace(/^@/, "")}`;
  }

  const address = author?.primary_address?.trim();
  return address ? formatAddress(address) : "Unknown";
};

const getDropTitle = (
  value: string | null | undefined,
  fallback: string
): string => {
  const normalized = value?.trim();
  return normalized && normalized.length > 0 ? normalized : fallback;
};

const buildDropPageMetadata = ({
  dropId,
  metadata,
  waveName,
}: {
  readonly dropId: string;
  readonly metadata: ApiOgMetadata | null;
  readonly waveName: string;
}) => {
  const drop = metadata?.drop;
  const author = getDropAuthorDisplay(metadata?.author);

  if (!drop) {
    return null;
  }

  const ogImage = `/api/og-metadata/drops/${encodeURIComponent(dropId)}`;

  if (drop.drop_type === ApiDropMainType.Submission) {
    const title = getDropTitle(drop.title, `Drop #${drop.serial_no}`);
    return getLargeSocialCardMetadata({
      title: `${title} by ${author}`,
      description: `${waveName} | Waves`,
      ogImage,
      ogImageAlt: `${title} drop social card`,
    });
  }

  if (drop.drop_type === ApiDropMainType.Chat) {
    return getLargeSocialCardMetadata({
      title: `${author} in ${waveName}`,
      description: "Waves",
      ogImage,
      ogImageAlt: `${author} drop in ${waveName} social card`,
    });
  }

  return null;
};
