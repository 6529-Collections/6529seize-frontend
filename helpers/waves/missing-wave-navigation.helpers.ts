import { isChainId } from "@/helpers/chain-id.helpers";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import { isCompetitionPathname } from "@/helpers/competition.helpers";
import {
  getActiveWaveIdFromUrl,
  getMessageIdFromPathname,
  getWaveIdFromPathname,
} from "@/helpers/navigation.helpers";

export const getMissingWaveNavigationRoute = (
  waveId: string | null
): URL | null => {
  if (!waveId || typeof window === "undefined") {
    return null;
  }

  // A query retry keeps the callback from request start, even after navigation.
  const route = new URL(window.location.href);
  // A direct link may be ahead of the site listing. Keep it mounted so
  // the authorized revision read can hand over to the ordinary Wave response.
  if (
    route.pathname.startsWith("/waves/") &&
    isChainId(waveId) &&
    isChainWavesEnabled()
  )
    return null;
  const isWaveRoute =
    route.pathname === "/waves" ||
    route.pathname === "/messages" ||
    getWaveIdFromPathname(route.pathname) !== null ||
    getMessageIdFromPathname(route.pathname) !== null;
  if (
    !isWaveRoute ||
    isCompetitionPathname(route.pathname) ||
    getActiveWaveIdFromUrl({
      pathname: route.pathname,
      searchParams: route.searchParams,
    }) !== waveId
  ) {
    return null;
  }

  return route;
};
