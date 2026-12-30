import {
  QueryClient,
  dehydrate,
  HydrationBoundary,
} from "@tanstack/react-query";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getAppMetadata } from "@/components/providers/metadata";
import { MessagesPrivateContent } from "@/components/messages/layout/MessagesLayout";
import ChainWaveIdRedirect from "@/components/waves/ChainWaveIdRedirect";
import { isChainId } from "@/helpers/chain-id.helpers";
import { getWaveRedirectRoute } from "@/helpers/navigation.helpers";
import { getWaveQueryKey } from "@/services/api/wave-query";
import {
  fetchWaveContext,
  isApiWaveDirectMessage,
  type WavesSearchParams,
} from "@/app/waves/waves-page.shared";
import MessagesPageClient from "../page.client";
import WaveServerFeedSeed, {
  WaveServerFeedSeedGate,
} from "@/components/waves/WaveServerFeedSeed";
import { fetchServerWaveFeedSeed } from "@/app/waves/wave-feed-seed.server";
import { isLegacyDmClosed } from "@/components/e2ee/legacy/legacyDmRetention";
import { isE2eeEnabled } from "@/config/e2eeEnv";

export const metadata = getAppMetadata(
  {
    title: "Messages | Brain",
    description: "Direct Messages",
  },
  { robots: { index: false, follow: true } }
);

export default async function MessageWavePage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ wave: string }>;
  readonly searchParams: Promise<WavesSearchParams>;
}) {
  const [{ wave }, resolvedParams] = await Promise.all([params, searchParams]);
  const context = await fetchWaveContext(wave);

  if (context.wave) {
    const redirectRoute = getWaveRedirectRoute({
      requestedWaveId: wave,
      waveId: context.wave.id,
      isDirectMessage: isApiWaveDirectMessage(context.wave),
      routeContext: "messages",
      searchParams: resolvedParams,
    });
    if (redirectRoute) {
      redirect(redirectRoute);
    }
  }

  const queryClient = new QueryClient();
  if (context.wave) {
    queryClient.setQueryData(getWaveQueryKey(wave), context.wave);
  }
  // A closed unencrypted DM's history is deleted: never seed its drops.
  const legacyDmClosed = isE2eeEnabled() && isLegacyDmClosed();
  const initialFeedPromise =
    context.wave && !legacyDmClosed
      ? fetchServerWaveFeedSeed({
          headers: context.headers,
          routeFamily: "/messages/[wave]",
          waveId: wave,
        })
      : null;

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      {!context.wave && isChainId(wave) ? (
        <ChainWaveIdRedirect chainId={wave} />
      ) : null}
      <MessagesPrivateContent>
        {initialFeedPromise && context.wave ? (
          <WaveServerFeedSeedGate waveId={wave}>
            <Suspense fallback={null}>
              <WaveServerFeedSeed
                promise={initialFeedPromise}
                wave={context.wave}
                waveId={wave}
              />
            </Suspense>
            <Suspense fallback={null}>
              <MessagesPageClient />
            </Suspense>
          </WaveServerFeedSeedGate>
        ) : (
          <Suspense fallback={null}>
            <MessagesPageClient />
          </Suspense>
        )}
      </MessagesPrivateContent>
    </HydrationBoundary>
  );
}
