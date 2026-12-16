import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";
import { getBrowserLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import { isChainWavesEnabled } from "@/lib/chain-waves/config";
import {
  getWavesMovePhase,
  getWavesMoveSchedule,
} from "@/lib/waves-move/schedule";
import {
  getIdentityMovePhase,
  getIdentityFreezeAtMs,
  isIdentityEditingPaused,
} from "./schedule";

const READ_METHODS: ReadonlySet<string> = new Set(["GET", "HEAD", "OPTIONS"]);

const RATING_PROXY_ACTIONS: ReadonlySet<string> = new Set([
  ApiProfileProxyActionType.AllocateRep,
  ApiProfileProxyActionType.AllocateCic,
]);

/**
 * Proxy actions that give REP or NIC for the grantor. Ratings move to the
 * 6529 Network, so from the freeze these can't be added; other proxy actions
 * keep working.
 */
export const isRatingProxyAction = (actionType: unknown): boolean =>
  typeof actionType === "string" && RATING_PROXY_ACTIONS.has(actionType);

const readBody = (body: unknown): Record<string, unknown> | undefined => {
  if (typeof body !== "string") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(body);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
};

export function nativeProfileCurationAvailable(): boolean {
  const now = Date.now();
  return (
    getIdentityMovePhase(now, getIdentityFreezeAtMs()) === "moved" &&
    getWavesMovePhase(now, getWavesMoveSchedule()) === "moved" &&
    isChainWavesEnabled()
  );
}

const selectionId = (value: unknown, limit: number): boolean =>
  typeof value === "string" && value.trim().length > 0 && value.length <= limit;

// This is a site display preference. The API checks ownership, public
// visibility, curation membership and the previous selection under lock.
function isNetworkSelection(
  segments: readonly string[],
  method: string,
  body: unknown
): boolean {
  if (
    method.toUpperCase() !== "POST" ||
    segments.length !== 3 ||
    segments[0] !== "profiles" ||
    segments[2] !== "wave"
  )
    return false;
  const payload = readBody(body);
  if (!payload) return false;
  const {
    wave_id: wave,
    profile_curation_id: curation,
    expected_profile_wave_id: priorWave,
    expected_profile_curation_id: priorCuration,
  } = payload;
  return (
    Object.keys(payload).length === 4 &&
    typeof wave === "string" &&
    /^0x[0-9a-f]{64}$/.test(wave) &&
    selectionId(curation, 50) &&
    (priorWave === null || selectionId(priorWave, 100)) &&
    (priorCuration === null || selectionId(priorCuration, 50)) &&
    nativeProfileCurationAvailable()
  );
}

/**
 * The browser's guard is a convenience: the 6529.io API's own freeze decides
 * what is accepted. "Set primary" and "Add wallet" register on NFTDelegation
 * as Ethereum transactions from the wallet, with no 6529.io request to stop
 * here; their controls are hidden instead.
 *
 * Whether a request changes a profile, handle, classification, picture,
 * banner, statement, profile wave, REP or NIC rating, or adds a REP or NIC
 * proxy action. These move to the 6529 Network, and from the freeze the API
 * refuses them (423 IDENTITY_FROZEN): writes under `profiles` except the
 * post-move Network Curation preference handled below, and
 * `ratings`, `bulk-rep`, and `proxies/{id}/actions` with ALLOCATE_REP or
 * ALLOCATE_CIC. `segments` are the path segments after `/api/`.
 */
const isIdentityEdit = (
  segments: readonly string[],
  body: unknown
): boolean => {
  const [root, , leaf] = segments;
  if (root === "profiles") {
    return true;
  }
  if (root === "ratings" || root === "bulk-rep") {
    return segments.length === 1;
  }
  return (
    root === "proxies" &&
    segments.length === 3 &&
    leaf === "actions" &&
    isRatingProxyAction(readBody(body)?.["action_type"])
  );
};

const getApiPathSegments = (url: string): string[] | null => {
  let pathname: string;
  try {
    pathname = new URL(url, "http://localhost").pathname;
  } catch {
    return null;
  }
  const [prefix, ...segments] = pathname.split("/").filter(Boolean);
  return prefix === "api" && segments.length > 0 ? segments : null;
};

class IdentityEditingPausedError extends Error {
  constructor() {
    super(t(getBrowserLocale(), "identityMove.paused"));
    this.name = "IdentityEditingPausedError";
  }
}

/**
 * Throws `IdentityEditingPausedError`, without sending anything, for an edit
 * of identity data while 6529.io's own edits are closed for the move to the
 * 6529 Network. Reads and every other route are sent as before.
 */
export function assertIdentityEditAllowed(request: {
  readonly url: string;
  readonly method: string;
  readonly body?: unknown;
}): void {
  if (READ_METHODS.has(request.method.toUpperCase())) {
    return;
  }
  const segments = getApiPathSegments(request.url);
  if (segments === null || !isIdentityEdit(segments, request.body)) {
    return;
  }
  if (
    isIdentityEditingPaused() &&
    !isNetworkSelection(segments, request.method, request.body)
  ) {
    throw new IdentityEditingPausedError();
  }
}
