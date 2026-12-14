import { Suspense } from "react";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import CompetitionRoute from "@/components/competitions/CompetitionRoute";
import ChainWaveIdRedirect from "@/components/waves/ChainWaveIdRedirect";
import { getAppMetadata } from "@/components/providers/metadata";
import { getCompetitionRoute } from "@/helpers/competition.helpers";
import type { RouteSearchParams } from "@/helpers/navigation.helpers";
import { redirectChainWaveIdToCanonical } from "@/app/waves/wave-chain-id-redirect.server";

export const metadata = getAppMetadata(
  { title: t(DEFAULT_LOCALE, "competitions.metaTitle") },
  { robots: { index: false, follow: true } }
);
export default async function CompetitionPage({
  params,
  searchParams,
}: {
  readonly params: Promise<{ wave: string; decision: string }>;
  readonly searchParams: Promise<RouteSearchParams>;
}) {
  const [{ wave, decision }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams,
  ]);
  const chainIdUnresolved = await redirectChainWaveIdToCanonical({
    waveId: wave,
    searchParams: resolvedSearchParams,
    buildPath: (waveId) => getCompetitionRoute(waveId, decision),
  });

  return (
    <>
      {chainIdUnresolved ? <ChainWaveIdRedirect chainId={wave} /> : null}
      <Suspense fallback={null}>
        <CompetitionRoute />
      </Suspense>
    </>
  );
}
