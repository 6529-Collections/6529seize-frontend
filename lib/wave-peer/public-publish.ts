import type { ApiDeviceGrantProof } from "@/generated/models/ApiDeviceGrantProof";
import { canonicalizeBody } from "@/lib/device-signing/canonical-json";
import { signEventId } from "@/lib/device-signing/ed25519";
import { SIGNING_EXPIRY_MARGIN_MS } from "@/lib/device-signing/device-key-store";
import {
  computeInterimEventId,
  DeviceEventKind,
  ED25519_KEY_TYPE,
  INTERIM_EVENT_KIND_VERSION,
} from "@/lib/device-signing/interim-event";
import { sha256, stringToBytes } from "viem";
import { requestPeerTicket } from "@/services/api/wave-peer";
import {
  isValidPublicText,
  publicRouteEntry,
  parsePublicPacket,
  readPublicPost,
  type PublicPacket,
} from "./public-packet";
import { openingEntry } from "./public-reference";
import {
  allocatePeerSequence,
  linkedPeer,
  peerPaused,
  readPeerDevice,
  type PeerDevice,
} from "./public-device";
import {
  isCurrentAction,
  verifyMembership,
  type PeerAction,
} from "./public-enrollment";

function wireGrant(proof: ApiDeviceGrantProof) {
  const {
    id,
    wallet,
    device_key,
    chain_id,
    scopes,
    domain,
    message,
    wallet_signature,
    expires_at,
    revoked_at,
  } = proof;
  return {
    id,
    wallet,
    device_key,
    chain_id,
    scopes,
    domain,
    message,
    wallet_signature,
    expires_at,
    revoked_at,
  };
}

async function signPost(
  action: PeerAction,
  record: PeerDevice,
  seq: number,
  text: string,
  permitted: () => boolean
) {
  const { viewer } = action.owner;
  const { view } = action;
  const accepted = record.consent?.accepted;
  const opening = record.consent?.opening;
  if (!record.grant || !accepted || !opening) return null;
  const disclosure = {
    opening,
    createdAtMs: accepted.createdAtMs,
    notBeforeMs: accepted.notBeforeMs,
  };
  const grant: ApiDeviceGrantProof = {
    ...record.grant,
    message: record.message,
    wallet_signature: record.signature,
    chain_id: 1,
  };
  const wave = view.legacyId;
  const { canonical, bodyHash, bodySize } = canonicalizeBody({
    wave_id: wave,
    title: null,
    drop_type: "CHAT",
    parts: [{ content: text, media: [], quoted_drop: null }],
    mentioned_users: [],
    referenced_nfts: [],
    metadata: [publicRouteEntry(view), openingEntry(disclosure)],
    signature: null,
  });
  if (!canonical) return null;
  const claimedTime = Date.now();
  if (claimedTime < accepted.notBeforeMs) return null;
  const kind = DeviceEventKind.POST;
  const kindVersion = INTERIM_EVENT_KIND_VERSION;
  const keyType = ED25519_KEY_TYPE;
  const author = viewer.address;
  const deviceKey = grant.device_key;
  const authRef = grant.id;
  const id = computeInterimEventId({
    kind,
    kindVersion,
    wave,
    author,
    keyType,
    deviceKey,
    authRef,
    seq,
    anchor: 0,
    claimedTime,
    refs: [],
    bodyHash,
    bodySize,
  });
  if (!permitted()) return null;
  const signature = await signEventId(record.keyPair.privateKey, id);
  if (!permitted()) return null;
  return parsePublicPacket({
    event: {
      id,
      kind,
      kind_version: kindVersion,
      wave,
      author,
      key_type: keyType,
      device_key: deviceKey,
      auth_ref: authRef,
      seq,
      anchor: 0,
      claimed_time: claimedTime,
      refs: [],
      body: canonical,
      body_hash: bodyHash,
      body_size: bodySize,
      signature,
    },
    grant: wireGrant(grant),
  });
}

export function publicationBody({ event, grant }: PublicPacket) {
  return JSON.stringify({ t: "PUB", rid: 1, event, grant });
}

export type PostResult = "held" | "uncertain" | "accepted";
export interface PeerSender {
  ready(): boolean;
  submit(
    ticket: string,
    bytes: string,
    eventId: string,
    signal: AbortSignal,
    permitted: () => boolean
  ): Promise<boolean>;
}

function sameSeat(record: PeerDevice | undefined, candidate: PeerDevice) {
  const id = candidate.grant?.id;
  return (
    !!record &&
    !!id &&
    linkedPeer(record, id) &&
    record.signature === candidate.signature &&
    record.message === candidate.message &&
    record.publicKeyHex === candidate.publicKeyHex &&
    record.ownProfileId === candidate.ownProfileId &&
    record.address === candidate.address &&
    record.consent?.opening === candidate.consent?.opening &&
    record.consent?.accepted?.ref === candidate.consent?.accepted?.ref
  );
}

export async function publishPeerPost(
  action: PeerAction,
  sender: PeerSender,
  device: PeerDevice,
  text: string
): Promise<PostResult> {
  const { owner, view, signal } = action;
  const grant = device.grant;
  const ref = device.consent?.accepted?.ref;
  if (!grant || !ref || !isValidPublicText(text)) return "held";
  const permit = () =>
    isCurrentAction(action) &&
    sender.ready() &&
    !peerPaused(grant.id) &&
    view.includes(ref) &&
    Date.now() + SIGNING_EXPIRY_MARGIN_MS < grant.expires_at;
  if (!permit()) return "held";
  const allocation = await allocatePeerSequence(
    owner.route,
    owner.viewer,
    grant.id,
    Date.now()
  );
  if (!allocation || !permit() || !sameSeat(allocation.record, device))
    return "held";
  if (!(await verifyMembership(action, allocation.record)) || !permit())
    return "held";
  const packet = await signPost(
    action,
    allocation.record,
    allocation.seq,
    text,
    permit
  );
  if (!packet || !permit()) return "held";
  const local = await readPublicPost(view, packet);
  if (!local || local.text !== text || !permit()) return "held";
  const bytes = publicationBody(packet);
  const challenge = sha256(stringToBytes(bytes));
  const ticket = await requestPeerTicket(owner, "publish", challenge, signal);
  if (!permit()) return "held";
  const latest = await readPeerDevice(owner.route, owner.viewer);
  if (!sameSeat(latest, allocation.record) || !permit()) return "held";
  try {
    const accepted = await sender.submit(
      ticket,
      bytes,
      local.id,
      signal,
      permit
    );
    return accepted && isCurrentAction(action) ? "accepted" : "uncertain";
  } catch {
    return "uncertain";
  }
}
