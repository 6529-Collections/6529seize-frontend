import { publicEnv } from "@/config/env";
import { isDesktopApp } from "@/helpers/desktop-shell";
import { getWaveRoute } from "@/helpers/navigation.helpers";
import { Capacitor } from "@capacitor/core";

/**
 * The link to a wave that a person shares or copies.
 *
 * The mobile app and 6529 Desktop get `BASE_ENDPOINT`, the public site their
 * build belongs to. 6529 Desktop serves the site from
 * `http://localhost:<port>`, an address that opens nothing for the person who
 * receives the link. A browser keeps the origin it is on. Server rendering
 * has no origin and gets the route alone.
 */
export function getWaveShareUrl({
  waveId,
  isDirectMessage,
}: {
  readonly waveId: string;
  readonly isDirectMessage: boolean;
}): string {
  const route = getWaveRoute({ waveId, isDirectMessage, isApp: false });

  if (Capacitor.isNativePlatform() || isDesktopApp()) {
    return `${publicEnv.BASE_ENDPOINT}${route}`;
  }

  if (typeof window === "undefined") {
    return route;
  }

  return `${window.location.origin}${route}`;
}
