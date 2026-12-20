import type { SignAppGrant } from "@/components/auth/authAppSignedMessagesGrant";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import {
  buildAppGrantTypedData,
  computeAppGrantId,
  recoverAppGrantSigner,
} from "@/lib/device-signing/app-grant";
import { appGrantToRequest } from "@/lib/device-signing/app-grant-request";
import { SIGNING_EXPIRY_MARGIN_MS } from "@/lib/device-signing/device-key-store";
import { generateDeviceKeyPair } from "@/lib/device-signing/ed25519";
import {
  linkPeerDevice,
  lookupPeerDevice,
  registerPeerDevice,
  withdrawPeerDevice,
} from "@/services/api/wave-peer";
import {
  consentState,
  linkedPeer,
  peerDeviceScope,
  peerPaused,
  readPeerDevice,
  rememberChoice,
  retirePeerDevice,
  savePeerDevice,
  type PeerDevice,
} from "./public-device";
import {
  matchesGrant,
  parsePostingGrant,
  postingMessage,
} from "./public-grant";
import { publicReference } from "./public-reference";
import type { PublicIdentity, PeerSession, PublicView } from "./public-scope";

const MAX_SECONDS = 24 * 60 * 60;
const LABEL = "6529 public peer Posts";

export interface PeerAction {
  readonly owner: PeerSession;
  readonly view: PublicView;
  readonly ownLinkPrincipal?: string;
  readonly permitted?: () => boolean;
  readonly signal: AbortSignal;
}

export function isCurrentAction({
  owner,
  view,
  signal,
  permitted,
}: PeerAction) {
  const route = owner.route;
  return (
    !signal.aborted &&
    (!permitted || permitted()) &&
    owner.current() &&
    route.network === view.network &&
    route.networkId === view.networkId &&
    route.legacyId === view.legacyId &&
    route.waveId === view.waveId &&
    route.policyHash === view.policyHash &&
    view.current()
  );
}

async function verifiedRequest(
  device: PeerDevice,
  viewer: PublicIdentity,
  origin: string
) {
  const parsed = parsePostingGrant(device.message);
  if (!parsed) return null;
  const { fields, message } = parsed;
  const key = device.keyPair.privateKey;
  if (
    device.address !== viewer.address ||
    device.ownProfileId !== viewer.profileId ||
    fields.deviceKeyHex !== device.publicKeyHex ||
    fields.wallet !== viewer.address ||
    fields.origin !== origin ||
    fields.expiresAtSeconds - fields.issuedAtSeconds > MAX_SECONDS ||
    fields.issuedAtSeconds * 1000 > Date.now() ||
    fields.expiresAtSeconds * 1000 <= Date.now() + SIGNING_EXPIRY_MARGIN_MS ||
    key.type !== "private" ||
    key.extractable ||
    key.algorithm.name !== "Ed25519" ||
    !/^0x[0-9a-f]{130}$/.test(device.signature) ||
    (await recoverAppGrantSigner(message, device.signature)) !== viewer.address
  )
    return null;
  return { fields, id: computeAppGrantId(message) };
}

function canReuseGrant(grant: ApiDeviceGrant | null) {
  // A device awaiting registration has a signature but no grant yet.
  if (grant === null) return true;
  return grant.revoked_at === null;
}

async function prepareDevice(action: PeerAction, sign: SignAppGrant) {
  const { owner } = action;
  const { route, viewer, origin } = owner;
  const saved = await readPeerDevice(route, viewer);
  if (!isCurrentAction(action)) return null;
  const consent = consentState(saved);
  if (consent === "withdrawing") return null;
  if (saved && consent !== "withdrawn" && canReuseGrant(saved.grant)) {
    const parsed = parsePostingGrant(saved.message);
    if (!parsed) return null;
    if (parsed.fields.expiresAtSeconds * 1000 > Date.now()) return saved;
  }
  const keys = await generateDeviceKeyPair();
  if (!isCurrentAction(action)) return null;
  const issuedAtSeconds = Math.floor(Date.now() / 1000);
  const typed = buildAppGrantTypedData({
    version: 2,
    wallet: viewer.address,
    deviceKeyHex: keys.publicKeyHex,
    scopes: ["post"],
    mls: null,
    origin,
    issuedAtSeconds,
    expiresAtSeconds: Math.floor(issuedAtSeconds / 60) * 60 + MAX_SECONDS,
  });
  const message = postingMessage(typed.message);
  const result = await sign(typed);
  if ("userRejected" in result) return null;
  if (!("signature" in result) || !isCurrentAction(action)) return null;
  return {
    ...keys,
    ownProfileId: viewer.profileId,
    address: viewer.address,
    grant: null,
    lastSeq: 0,
    message,
    signature: result.signature.toLowerCase(),
  };
}

function matchesDevice(device: PeerDevice, grant: ApiDeviceGrant) {
  const own = device.grant;
  return (
    !!own &&
    grant.id === own.id &&
    grant.created_at === own.created_at &&
    grant.device_label === own.device_label &&
    grant.device_label === LABEL &&
    grant.revoked_at === null &&
    own.revoked_at === null &&
    (grant.last_used_at === null ||
      (grant.last_used_at >= own.created_at &&
        grant.last_used_at <= Date.now()))
  );
}

async function registerDevice(action: PeerAction, sign: SignAppGrant) {
  const { owner, signal } = action;
  const { route, viewer, origin } = owner;
  const device = await prepareDevice(action, sign);
  if (!device || !isCurrentAction(action)) return null;
  const check = await verifiedRequest(device, viewer, origin);
  if (!check || !isCurrentAction(action) || peerPaused(check.id)) return null;
  if (device.grant)
    return matchesGrant(device.grant, check.fields, check.id)
      ? device.grant
      : null;
  await savePeerDevice(route, viewer, device);
  if (!isCurrentAction(action)) return null;
  const body = appGrantToRequest(check.fields, device.signature, LABEL);
  const grant = await registerPeerDevice(owner, body, signal);
  if (
    !isCurrentAction(action) ||
    !matchesGrant(grant, check.fields, check.id) ||
    grant.device_label !== LABEL
  )
    return null;
  await savePeerDevice(route, viewer, { ...device, grant });
  return isCurrentAction(action) ? grant : null;
}

async function referenceFor(
  action: PeerAction,
  device: PeerDevice,
  grant: ApiDeviceGrant,
  createdAtMs: number,
  notBeforeMs: number
) {
  const { view, owner } = action;
  const principal =
    device.consent?.state === "linking"
      ? action.ownLinkPrincipal
      : view.resolvePrincipal(owner.viewer.address);
  const opening = device.consent?.opening;
  if (
    !opening ||
    !principal ||
    grant.created_at !== createdAtMs ||
    grant.issued_at > notBeforeMs ||
    grant.expires_at <= notBeforeMs ||
    notBeforeMs > Date.now()
  )
    return null;
  const ref = await publicReference(
    view,
    principal,
    { ...grant, wallet_signature: device.signature },
    { opening, createdAtMs, notBeforeMs }
  );
  if (!isCurrentAction(action) || peerPaused(grant.id)) return null;
  const currentPrincipal =
    device.consent.state === "linking"
      ? action.ownLinkPrincipal
      : view.resolvePrincipal(owner.viewer.address);
  return currentPrincipal === principal ? ref : null;
}

async function linkDevice(action: PeerAction, grant: ApiDeviceGrant) {
  const { owner, signal } = action;
  const { route, viewer } = owner;
  const current = () => isCurrentAction(action) && !peerPaused(grant.id);
  if (
    !(await rememberChoice(route, viewer, grant.id, "linking", current)) ||
    !current()
  )
    return false;
  const device = await readPeerDevice(route, viewer);
  if (
    !device?.consent?.opening ||
    !current() ||
    consentState(device) !== "linking" ||
    !matchesDevice(device, grant)
  )
    return false;
  const answer = await linkPeerDevice(
    owner,
    grant.id,
    device.consent.opening,
    signal
  );
  if (!answer || !current()) return false;
  const ref = await referenceFor(
    action,
    device,
    grant,
    answer.createdAtMs,
    answer.notBeforeMs
  );
  if (ref !== answer.ref || !current()) return false;
  return rememberChoice(route, viewer, grant.id, "linked", current, answer);
}

export async function joinPeer(action: PeerAction, sign: SignAppGrant) {
  const { route, viewer } = action.owner;
  const name = "6529-peer-enroll:" + peerDeviceScope(route, viewer);
  return navigator.locks.request(name, { ifAvailable: true }, async (lock) => {
    if (!lock || !isCurrentAction(action)) return false;
    const grant = await registerDevice(action, sign);
    return (
      !!grant && isCurrentAction(action) && (await linkDevice(action, grant))
    );
  });
}

export async function verifyMembership(
  action: PeerAction,
  device: PeerDevice,
  onInactive?: () => void
) {
  const { owner, view, signal } = action;
  const { grant, consent } = device;
  const saved = consent?.accepted;
  if (
    !grant ||
    !saved ||
    !linkedPeer(device, grant.id) ||
    !isCurrentAction(action)
  )
    return false;
  const local = await verifiedRequest(device, owner.viewer, owner.origin);
  if (
    !local ||
    !matchesGrant(grant, local.fields, local.id) ||
    !isCurrentAction(action)
  )
    return false;
  const remote = await lookupPeerDevice(owner, grant.id, signal);
  if (!remote || !isCurrentAction(action)) return false;
  if (remote.grant.revoked_at !== null) {
    if (
      remote.grant.device_key === device.publicKeyHex &&
      remote.grant.created_at === grant.created_at &&
      remote.grant.revoked_at >= grant.created_at &&
      remote.grant.revoked_at <= Date.now()
    )
      await retirePeerDevice(
        owner.route,
        owner.viewer,
        grant.id,
        remote.grant.revoked_at
      );
    return false;
  }
  if (
    !matchesDevice(device, remote.grant) ||
    !matchesGrant(remote.grant, local.fields, local.id)
  )
    return false;
  if (!remote.active) {
    // A signed roster alone cannot explain why a device is missing. The
    // authenticated lookup must also confirm this exact grant is inactive.
    if (
      onInactive &&
      saved.createdAtMs === grant.created_at &&
      saved.notBeforeMs >= saved.createdAtMs &&
      saved.notBeforeMs <= view.observedAtMs &&
      !view.includes(saved.ref) &&
      isCurrentAction(action)
    )
      onInactive();
    return false;
  }
  if (
    remote.ref !== saved.ref ||
    remote.createdAtMs !== saved.createdAtMs ||
    remote.notBeforeMs !== saved.notBeforeMs ||
    saved.notBeforeMs > view.observedAtMs ||
    !isCurrentAction(action)
  )
    return false;
  const ref = await referenceFor(
    action,
    device,
    grant,
    saved.createdAtMs,
    saved.notBeforeMs
  );
  return ref === saved.ref && isCurrentAction(action) && view.includes(ref);
}

export async function leavePeer(
  owner: PeerSession,
  id: string,
  signal: AbortSignal
) {
  const { route, viewer } = owner;
  const current = () => !signal.aborted && owner.current();
  const stopped = await rememberChoice(
    route,
    viewer,
    id,
    "withdrawing",
    current
  );
  if (!stopped || !current()) return false;
  const confirmed = await withdrawPeerDevice(owner, id, signal);
  if (!confirmed || !current()) return false;
  return rememberChoice(route, viewer, id, "withdrawn", current);
}
