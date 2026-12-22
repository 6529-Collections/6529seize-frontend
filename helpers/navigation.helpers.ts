export const mainSegment = (url: string): string => {
  const pathname = url.split(/[?#]/)[0];
  const [, first] = pathname!.split("/");
  return first ? `/${first.toLowerCase()}` : "/";
};

export const sameMainPath = (a: string, b: string): boolean =>
  mainSegment(a) === mainSegment(b);

export const getHomeRoute = (): string => "/";

export const getWavesBaseRoute = (_isApp: boolean): string => "/waves";

export const getMessagesBaseRoute = (_isApp: boolean): string => "/messages";

export const getNotificationsRoute = (_isApp: boolean): string =>
  "/notifications";

const MOBILE_BOTTOM_NAV_SCROLL_TARGET_ATTRIBUTE =
  "data-mobile-bottom-nav-scroll-target";
export const MOBILE_BOTTOM_NAV_SCROLL_TARGET_SELECTOR = `[${MOBILE_BOTTOM_NAV_SCROLL_TARGET_ATTRIBUTE}="true"]`;

export const MOBILE_BOTTOM_NAV_DOCK_ATTRIBUTE = "data-mobile-bottom-nav-dock";
export const MOBILE_BOTTOM_NAV_DOCK_SELECTOR = `[${MOBILE_BOTTOM_NAV_DOCK_ATTRIBUTE}="true"]`;

export const MOBILE_BOTTOM_NAV_ROOT_ATTRIBUTE = "data-mobile-bottom-nav-root";
export const MOBILE_BOTTOM_NAV_ROOT_SELECTOR = `[${MOBILE_BOTTOM_NAV_ROOT_ATTRIBUTE}="true"]`;

// BottomNavigation dock transitions use tw-duration-300; this window keeps
// overlay measurements running through the full animation plus settling margin.
export const MOBILE_BOTTOM_NAV_DOCK_MEASUREMENT_WINDOW_MS = 420;

export const usesReverseMobileBottomNavigationScroll = ({
  pathname,
}: {
  pathname: string | null | undefined;
}): boolean => {
  if (!pathname) {
    return false;
  }

  return (
    pathname === "/notifications" || pathname.startsWith("/notifications/")
  );
};

interface SearchParamsLike {
  get: (key: string) => string | null;
}

export type RouteSearchParams = Record<string, string | string[] | undefined>;

const CREATE_SEGMENT = "create";
const NEW_MESSAGE_SEGMENT = "new";
export const NEW_MESSAGE_ROUTE = `/messages/${NEW_MESSAGE_SEGMENT}`;

export const isMessageComposePathname = (
  pathname: string | null | undefined
): boolean =>
  pathname === NEW_MESSAGE_ROUTE ||
  pathname === `${NEW_MESSAGE_ROUTE}/` ||
  pathname === "/messages/create" ||
  pathname === "/messages/create/";

// `/messages/encrypted/...` belongs to end-to-end encrypted chats (D109); it
// must never be read as a plaintext direct-message wave id.
const ENCRYPTED_SEGMENT = "encrypted";
const RESERVED_MESSAGES_SEGMENTS: ReadonlySet<string> = new Set([
  CREATE_SEGMENT,
  NEW_MESSAGE_SEGMENT,
  ENCRYPTED_SEGMENT,
]);
const ENCRYPTED_STATIC_SEGMENTS: ReadonlySet<string> = new Set([
  "new",
  "devices",
]);
const ENCRYPTED_MESSAGES_ROUTE = `/messages/${ENCRYPTED_SEGMENT}`;

export const getEncryptedMessagesRoute = (): string =>
  getMessagesBaseRoute(false);

/** The query a content-free encrypted-message push opens the list with. */
export const ENCRYPTED_MESSAGES_WAKE_PARAM = "wake";

/** Where an encrypted-message push opens (the list, marked as a wake). */
export const getEncryptedMessagesWakeRoute = (): string =>
  `${getEncryptedMessagesRoute()}?${ENCRYPTED_MESSAGES_WAKE_PARAM}=1`;

export const getNewEncryptedChatRoute = (): string =>
  `${ENCRYPTED_MESSAGES_ROUTE}/new`;

/**
 * Devices & security in Preferences: devices, permissions and encrypted
 * backup. The former `/messages/encrypted/devices` page redirects here.
 */
export const getEncryptedDevicesRoute = (): string =>
  "/preferences?tab=security";

const ENCRYPTED_DEVICES_ENTRY = "encrypted-messages";

export const getEncryptedDevicesPhoneHref = (): string =>
  `${getEncryptedDevicesRoute()}&from=${ENCRYPTED_DEVICES_ENTRY}`;

export function isEncryptedDevicesPhoneEntry(
  tab: string | null | undefined,
  from: string | null | undefined
) {
  return tab === "security" && from === ENCRYPTED_DEVICES_ENTRY;
}

export const getEncryptedConversationRoute = (group: string): string =>
  `${ENCRYPTED_MESSAGES_ROUTE}/${encodeURIComponent(group)}`;

/** Group handles are 32 bytes encoded as 0x-prefixed hex. */
export function getEncryptedRouteGroup(group: string | undefined) {
  return group && /^0x[0-9a-f]{64}$/i.test(group) ? group.toLowerCase() : null;
}

export const isEncryptedMessagesPathname = (
  pathname: string | null | undefined
): boolean =>
  pathname === ENCRYPTED_MESSAGES_ROUTE ||
  pathname?.startsWith(`${ENCRYPTED_MESSAGES_ROUTE}/`) === true;

export const isMessagesInboxPathname = (pathname: string): boolean =>
  pathname === getEncryptedMessagesRoute() ||
  pathname === `${getEncryptedMessagesRoute()}/`;

/** These routes can display decrypted chat names, including beside the composer. */
export const canShowEncryptedInbox = (pathname: string): boolean =>
  isMessagesInboxPathname(pathname) ||
  isMessageComposePathname(pathname) ||
  isEncryptedMessagesPathname(pathname);

export const getEncryptedConversationIdFromPathname = (
  pathname: string | null | undefined
): string | null => {
  if (!pathname?.startsWith(`${ENCRYPTED_MESSAGES_ROUTE}/`)) {
    return null;
  }

  const [, messagesSegment, encryptedSegment, groupSegment] =
    pathname.split("/");
  if (
    messagesSegment !== "messages" ||
    encryptedSegment !== ENCRYPTED_SEGMENT ||
    !groupSegment ||
    ENCRYPTED_STATIC_SEGMENTS.has(groupSegment)
  ) {
    return null;
  }

  try {
    return decodeURIComponent(groupSegment);
  } catch {
    return groupSegment;
  }
};

export const getWavePathRoute = (waveId: string): string =>
  `/waves/${encodeURIComponent(waveId)}`;

export const getMessagePathRoute = (waveId: string): string =>
  `/messages/${encodeURIComponent(waveId)}`;

export const getWaveIdFromPathname = (
  pathname: string | null | undefined
): string | null => {
  if (!pathname?.startsWith("/waves/")) {
    return null;
  }

  const [, wavesSegment, waveSegment] = pathname.split("/");
  if (
    wavesSegment !== "waves" ||
    !waveSegment ||
    waveSegment === CREATE_SEGMENT
  ) {
    return null;
  }

  try {
    return decodeURIComponent(waveSegment);
  } catch {
    return waveSegment;
  }
};

export const getMessageIdFromPathname = (
  pathname: string | null | undefined
): string | null => {
  if (!pathname?.startsWith("/messages/")) {
    return null;
  }

  const [, messagesSegment, waveSegment] = pathname.split("/");
  if (
    messagesSegment !== "messages" ||
    !waveSegment ||
    RESERVED_MESSAGES_SEGMENTS.has(waveSegment)
  ) {
    return null;
  }

  try {
    return decodeURIComponent(waveSegment);
  } catch {
    return waveSegment;
  }
};

const isWaveCreatePathname = (pathname: string | null | undefined): boolean => {
  if (!pathname?.startsWith("/waves/")) {
    return false;
  }
  const [, wavesSegment, waveSegment] = pathname.split("/");
  return wavesSegment === "waves" && waveSegment === CREATE_SEGMENT;
};

export const hidesMobileBottomNavigation = ({
  pathname,
}: {
  pathname: string | null | undefined;
}): boolean =>
  // Creation routes own their bottom actions; hide the floating dock so it
  // doesn't overlap those controls.
  isWaveCreatePathname(pathname) ||
  isMessageComposePathname(pathname) ||
  getWaveIdFromPathname(pathname) !== null ||
  getMessageIdFromPathname(pathname) !== null ||
  // An encrypted conversation is a full-height thread with its own composer.
  getEncryptedConversationIdFromPathname(pathname) !== null;

const WAVE_CHAT_ROUTE_ROOTS = [
  "/waves",
  "/messages",
  "/notifications",
  "/my-stream",
] as const;

/**
 * Wave and chat routes render per request: the shell's wave providers read
 * their query (`?wave=`, `?drop=`, `?serialNo=`) during the server render and
 * hydration there. Every other route may prerender without a request.
 */
export const isWaveChatPathname = (
  pathname: string | null | undefined
): boolean =>
  !!pathname &&
  WAVE_CHAT_ROUTE_ROOTS.some(
    (root) => pathname === root || pathname.startsWith(`${root}/`)
  );

export const getActiveWaveIdFromUrl = ({
  pathname,
  searchParams,
}: {
  pathname: string | null | undefined;
  searchParams?: SearchParamsLike | null | undefined;
}): string | null => {
  if (isMessageComposePathname(pathname)) {
    return null;
  }
  const waveIdFromPath = getWaveIdFromPathname(pathname);
  if (waveIdFromPath) {
    return waveIdFromPath;
  }

  const messageIdFromPath = getMessageIdFromPathname(pathname);
  if (messageIdFromPath) {
    return messageIdFromPath;
  }

  const waveIdFromQuery = searchParams?.get("wave");
  return typeof waveIdFromQuery === "string" ? waveIdFromQuery : null;
};

export const getWaveRoute = ({
  waveId,
  serialNo,
  extraParams,
  isDirectMessage,
  isApp: _isApp,
}: {
  waveId: string;
  serialNo?: string | number | undefined;
  extraParams?: Record<string, string | undefined> | undefined;
  isDirectMessage: boolean;
  isApp: boolean;
}): string => {
  const queryEntries: Array<[string, string]> = [];

  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      if (value !== undefined) {
        queryEntries.push([key, value]);
      }
    }
  }

  const base = isDirectMessage
    ? getMessagePathRoute(waveId)
    : getWavePathRoute(waveId);

  if (serialNo !== undefined) {
    queryEntries.push(["serialNo", `${serialNo}`]);
  }

  if (queryEntries.length === 0) {
    return base;
  }

  const query = queryEntries
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(value)}`
    )
    .join("&");

  return `${base}?${query}`;
};

/** Appends a page's search params to `path`, leaving out `omittedKeys`. */
export const withRouteSearchParams = (
  path: string,
  searchParams: RouteSearchParams,
  omittedKeys: readonly string[] = []
): string => {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(searchParams)) {
    if (omittedKeys.includes(key) || value === undefined) {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, item);
      }
      continue;
    }

    params.set(key, value);
  }

  const queryString = params.toString();
  return queryString ? `${path}?${queryString}` : path;
};

export const getWaveRouteWithSearchParams = ({
  waveId,
  searchParams,
  isDirectMessage,
}: {
  waveId: string;
  searchParams: RouteSearchParams;
  isDirectMessage: boolean;
}): string => {
  const path = isDirectMessage
    ? getMessagePathRoute(waveId)
    : getWavePathRoute(waveId);
  return withRouteSearchParams(path, searchParams, ["wave"]);
};

/**
 * The route a loaded wave belongs on, or null when the request is already
 * there. A link can name the wave by its chain id instead of its own id, or
 * open a DM under `/waves` or a wave under `/messages`. Pages redirect before
 * they seed the query cache, which is keyed by the wave's own id.
 */
export const getWaveRedirectRoute = ({
  requestedWaveId,
  waveId,
  isDirectMessage,
  routeContext,
  searchParams,
}: {
  readonly requestedWaveId: string;
  readonly waveId: string;
  readonly isDirectMessage: boolean;
  readonly routeContext: "waves" | "messages";
  readonly searchParams: RouteSearchParams;
}): string | null => {
  const isOnRoute =
    waveId === requestedWaveId &&
    isDirectMessage === (routeContext === "messages");
  return isOnRoute
    ? null
    : getWaveRouteWithSearchParams({ waveId, searchParams, isDirectMessage });
};

export const getWaveHomeRoute = ({
  isDirectMessage,
  isApp,
}: {
  isDirectMessage: boolean;
  isApp: boolean;
}): string => {
  return isDirectMessage
    ? getMessagesBaseRoute(isApp)
    : getWavesBaseRoute(isApp);
};

export const navigateToDirectMessage = ({
  waveId,
  router,
  isApp,
}: {
  waveId: string;
  router: { push: (url: string) => void; replace: (url: string) => void };
  isApp: boolean;
}): void => {
  const href = getWaveRoute({
    waveId,
    isDirectMessage: true,
    isApp,
  });
  if (isApp) {
    router.replace(href);
  } else {
    router.push(href);
  }
};
