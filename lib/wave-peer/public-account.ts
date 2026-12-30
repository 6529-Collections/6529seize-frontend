import { jwtDecode } from "jwt-decode";
import {
  getE2eeGrantOrigin,
  detectE2eePlatform,
} from "@/components/e2ee/e2eePlatform";
import { isDesktopShell } from "@/helpers/desktop-shell";
import { getAuthJwt, isAuthJwtUsable } from "@/services/auth/auth.utils";
import {
  getApiBase,
  PUBLIC_PRODUCTION_API_BASE,
} from "@/services/api/api-endpoints";
import { postPeerRequest } from "@/services/api/common-api";
import { isDevAuthEnabled } from "@/config/devAuth";
import { isDirectPeerSession, subscribePeerAccount } from "./public-session";
import {
  isSiteId,
  type PublicIdentity,
  type PeerSession,
  type PublicRoute,
} from "./public-scope";

export function deviceAudience(network: string) {
  if (
    typeof window === "undefined" ||
    !globalThis.isSecureContext ||
    isDevAuthEnabled()
  )
    return null;
  const api = getApiBase();
  const platform = detectE2eePlatform();
  if (network !== "6529.io" || api !== PUBLIC_PRODUCTION_API_BASE) return null;
  if (platform === "phone") return null;
  const actual = window.location.origin;
  if (platform === "desktop") {
    if (!isDesktopShell() || actual !== "http://localhost:6529") return null;
  } else if (actual !== "https://" + network) return null;
  return getE2eeGrantOrigin(platform);
}

export interface PeerAccount extends PeerSession {
  readonly until: number;
  readonly signal: AbortSignal;
  readonly close: () => void;
  readonly background?:
    | Readonly<{
        watch(onLoss: () => void): () => void;
        reopen(): PeerAccount | null;
      }>
    | undefined;
}

function pageVisibility() {
  try {
    return document.visibilityState;
  } catch {
    return null;
  }
}

export function openPeerAccount(
  route: PublicRoute,
  viewer: PublicIdentity
): PeerAccount | null {
  const api = getApiBase();
  const origin = deviceAudience(route.network);
  const token = getAuthJwt();
  if (
    !origin ||
    !token ||
    !isSiteId(viewer.profileId) ||
    !isAuthJwtUsable(token) ||
    !isDirectPeerSession(viewer) ||
    pageVisibility() !== "visible"
  )
    return null;
  const { exp } = jwtDecode<{ exp: number }>(token);
  const until = exp * 1000;
  if (!Number.isSafeInteger(until) || until <= Date.now()) return null;
  let hidden = false;
  const stop = new AbortController();
  function close() {
    if (stop.signal.aborted) return;
    stop.abort();
    window.removeEventListener("pagehide", close);
  }

  function sameLogin() {
    try {
      return (
        getAuthJwt() === token &&
        Date.now() < until &&
        getApiBase() === api &&
        deviceAudience(route.network) === origin &&
        isDirectPeerSession(viewer)
      );
    } catch {
      return false;
    }
  }
  function current() {
    return (
      !stop.signal.aborted && pageVisibility() === "visible" && sameLogin()
    );
  }

  // A hidden page loses its owner immediately. An explicit check can create
  // a different owner only for this same login, with visibility restored.
  const background = Object.freeze({
    watch(onLoss: () => void) {
      function discard() {
        hidden = false;
        onLoss();
      }
      const unsubscribe = subscribePeerAccount(() => {
        if (!sameLogin() || !pageVisibility()) discard();
      });
      window.addEventListener("pagehide", discard, { once: true });
      return () => {
        unsubscribe();
        window.removeEventListener("pagehide", discard);
      };
    },
    reopen() {
      if (!hidden || pageVisibility() !== "visible" || !sameLogin())
        return null;
      hidden = false;
      try {
        return openPeerAccount(route, viewer);
      } catch {
        return null;
      }
    },
  });
  const detach = subscribePeerAccount(() => {
    if (current()) return;
    hidden = pageVisibility() === "hidden" && sameLogin();
    close();
  });
  if (stop.signal.aborted) {
    detach();
    return null;
  }
  stop.signal.addEventListener("abort", detach, { once: true });
  window.addEventListener("pagehide", close);
  if (!current()) {
    close();
    return null;
  }
  return Object.freeze({
    route,
    viewer,
    origin,
    until,
    signal: stop.signal,
    current,
    close,
    get background() {
      return hidden ? background : undefined;
    },
    async request(operation, body, signal) {
      if (!current() || signal.aborted) return null;
      const active = AbortSignal.any([
        stop.signal,
        signal,
        AbortSignal.timeout(8500),
      ]);
      const result = await postPeerRequest({
        operation,
        token,
        api,
        body,
        signal: active,
      });
      return !active.aborted && current() ? result : null;
    },
  } satisfies PeerAccount);
}
