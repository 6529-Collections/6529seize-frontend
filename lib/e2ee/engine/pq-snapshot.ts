import { compareAscii } from "../digests";
import { approvalCode } from "../pq/records";
import type {
  E2eePqKeyChange,
  E2eePqPendingDevice,
  E2eePqState,
} from "../types";
import type { EngineContext } from "./context";
import {
  approvedNow,
  cutoffOf,
  isIgnoredPqKey,
  lower,
  verdictOf,
} from "./pq-pins";
import { localFirstRequestId } from "./pq-first-local";
import { namesNoKey, signerRole } from "./pq-signing";

const UNAVAILABLE_STATE: E2eePqState = {
  available: false,
  enrolmentEnabled: false,
  enrolled: false,
  enrolmentId: null,
  cutoffAt: null,
  checked: false,
  thisDevice: {
    approved: false,
    canApprove: false,
    approvalCode: null,
    needsKeyBinding: false,
    keyConflict: false,
    walletToConnect: null,
  },
  pendingOwnDevices: [],
  unboundOwnDevices: [],
  reauthorization: null,
  signingWaits: false,
  needsAccept: [],
  ownKeyChange: null,
};

const platformOf = (platform: string): E2eePqPendingDevice["platform"] =>
  platform === "desktop" || platform === "phone" ? platform : "web";

/** Other active devices of this profile that `include` picks. */
function ownDevicesWhere(
  ctx: EngineContext,
  include: (deviceKey: string) => boolean
): E2eePqPendingDevice[] {
  const deviceKey = ctx.device?.deviceKey;
  return ctx.ownDevices
    .filter(
      (device) =>
        device.revoked_at === null &&
        lower(device.device_key) !== deviceKey &&
        include(lower(device.device_key))
    )
    .map((device) => ({
      deviceKey: lower(device.device_key),
      label: device.label,
      platform: platformOf(device.platform),
      createdAt: device.created_at,
    }));
}

/** This device's own wallet while another wallet is connected, else null. */
export function walletToConnect(ctx: EngineContext): string | null {
  const own = ctx.device ? lower(ctx.device.grant.wallet) : null;
  return own !== null && own !== lower(ctx.options.wallet) ? own : null;
}

function needsAccept(ctx: EngineContext): E2eePqKeyChange[] {
  const out: E2eePqKeyChange[] = [];
  for (const profileId of ctx.pq.cachedProfiles().sort(compareAscii)) {
    const evaluation = ctx.pq.snapshot(profileId);
    const enrolment = evaluation?.enrolment ?? null;
    const verdict = evaluation ? verdictOf(ctx, evaluation, "") : null;
    if (
      verdict?.kind === "needs-accept" &&
      enrolment !== null &&
      (profileId === ctx.profileId || !isIgnoredPqKey(ctx, profileId))
    ) {
      out.push({
        profileId,
        reason: verdict.reason,
        enrolmentId: lower(enrolment.id),
      });
    }
  }
  return out;
}

function firstEnrolmentState(
  ctx: EngineContext,
  deviceKey: string | null,
  enrolmentId: string | null
) {
  const requestId = enrolmentId === null ? localFirstRequestId(ctx) : undefined;
  return {
    enrolmentEnabled: enrolmentId === null && ctx.pq.enrolmentEnabled,
    firstEnrolment: enrolmentId === null ? ctx.pq.firstEnrolment : null,
    firstWallet: lower(ctx.options.wallet),
    ...(requestId === undefined ? {} : { firstLocalRequestId: requestId }),
    ...(deviceKey === null ? {} : { firstDeviceKey: deviceKey }),
    enrolmentUnavailable: enrolmentId === null && ctx.pq.enrolmentUnavailable,
  };
}

function computePqState(ctx: EngineContext): E2eePqState {
  const server = ctx.pq.server;
  if (server === null || server === undefined) {
    return UNAVAILABLE_STATE;
  }
  // Keep the last known enrolment visible while awaiting a fresh record,
  // but never offer approval controls from a stale or invalidated result.
  const cached = ctx.pq.snapshot(ctx.profileId);
  const own = ctx.pq.isFresh(ctx.profileId) ? cached : null;
  const deviceKey = ctx.device?.deviceKey ?? null;
  const enrolment = cached?.enrolment ?? null;
  const enrolmentId = enrolment
    ? lower(enrolment.id)
    : (server.enrolmentId ??
      ctx.device?.trust?.pqPins?.[ctx.profileId]?.enrolmentId ??
      null);
  const verdict =
    own !== null && deviceKey !== null ? verdictOf(ctx, own, deviceKey) : null;
  const pinned = own !== null && verdict?.kind === "pinned";
  const ownKey = ctx.pq.ownKey;
  const canApprove = pinned && signerRole(ctx, own) === "bound";
  const accepts = needsAccept(ctx);
  return {
    available: true,
    ...firstEnrolmentState(ctx, deviceKey, enrolmentId),
    enrolled: enrolmentId !== null,
    enrolmentId,
    cutoffAt: cutoffOf(ctx, own),
    checked: verdict !== null,
    thisDevice: {
      approved: approvedNow(verdict),
      canApprove,
      approvalCode:
        deviceKey !== null && ownKey !== null && ctx.pq.keyState === "announced"
          ? approvalCode(deviceKey, ownKey.keyHash)
          : null,
      keyConflict: ctx.pq.keyState === "conflict",
      needsKeyBinding:
        ctx.pq.keyState === "announced" &&
        approvedNow(verdict) &&
        own !== null &&
        deviceKey !== null &&
        own.announced.has(deviceKey) &&
        namesNoKey(own, deviceKey),
      walletToConnect: walletToConnect(ctx),
    },
    pendingOwnDevices: pinned
      ? ownDevicesWhere(ctx, (key) => !own.validity.approved.has(key))
      : [],
    unboundOwnDevices: canApprove
      ? ownDevicesWhere(
          ctx,
          (key) =>
            own.validity.approved.has(key) &&
            own.announced.has(key) &&
            namesNoKey(own, key)
        )
      : [],
    reauthorization: ctx.pq.reauthorization
      ? { ...ctx.pq.reauthorization }
      : null,
    signingWaits: ctx.pq.signingWaits,
    needsAccept: accepts,
    ownKeyChange:
      accepts.find((item) => item.profileId === ctx.profileId) ?? null,
  };
}

/**
 * This profile's post-quantum state. The same object is returned until
 * something in it changes (stable for useSyncExternalStore).
 */
export function pqStateOf(ctx: EngineContext): E2eePqState {
  const state = computePqState(ctx);
  const signature = JSON.stringify(state);
  const cached = ctx.pq.stateCache;
  if (cached?.signature === signature) {
    return cached.state;
  }
  ctx.pq.stateCache = { signature, state };
  return state;
}
