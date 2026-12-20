import { newOpening, SCOPED_PROJECTION } from "./public-reference";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import type { StoredDeviceKey } from "@/lib/device-signing/device-key-storage";
import { SIGNING_EXPIRY_MARGIN_MS } from "@/lib/device-signing/device-key-store";
import { createStore, get, update } from "@/lib/storage/idb-keyval";
import type { PublicIdentity } from "./public-scope";
import type { PublicRoute } from "./public-scope";

// Never replace the normal signed-message device or its MLS association.
// A lost registration response can be retried with the original signature.
export interface PeerDevice extends StoredDeviceKey {
  readonly consent?: SavedChoice;
  readonly ownProfileId: string;
  readonly message: string;
  readonly signature: string;
}

let devices: ReturnType<typeof createStore> | null = null;
function peerStore() {
  devices ??= createStore("6529-peer-wave-keys-v1", "devices");
  return devices;
}

export function peerDeviceScope(source: PublicRoute, viewer: PublicIdentity) {
  return JSON.stringify([
    source.network,
    source.legacyId,
    source.waveId,
    source.networkId,
    source.policyHash,
    viewer.address,
    viewer.profileId,
  ]);
}

export function readPeerDevice(source: PublicRoute, viewer: PublicIdentity) {
  return get<PeerDevice>(peerDeviceScope(source, viewer), peerStore());
}

// Called under the enrollment lock for this Wave and viewer. Only an
// unregistered record or a new key can be written here. Issued devices
// use an atomic update for all sequence changes.
export function savePeerDevice(
  source: PublicRoute,
  viewer: PublicIdentity,
  device: PeerDevice
) {
  return update<PeerDevice>(
    peerDeviceScope(source, viewer),
    (previous) => {
      if (previous) {
        const prior = consentState(previous);
        if (
          prior === "withdrawing" ||
          (previous.grant &&
            previous.grant.expires_at > Date.now() &&
            previous.grant.revoked_at === null &&
            prior !== "withdrawn") ||
          (previous.publicKeyHex === device.publicKeyHex && previous.grant)
        )
          throw new Error("Unresolved prior enrollment");
      }
      if (device.consent) throw new Error("New key cannot inherit consent");
      return device;
    },
    peerStore()
  );
}

const withdrawn = new Set<string>();
export function revokedPeerGrant(id: string) {
  return withdrawn.has(id);
}

// Remember an authenticated revocation even if a stale grant list arrives in
// another check. A delayed result must never overwrite a replacement key.
export async function retirePeerDevice(
  source: PublicRoute,
  viewer: PublicIdentity,
  id: string,
  revokedAt: number
) {
  withdrawn.add(id);
  await update<PeerDevice>(
    peerDeviceScope(source, viewer),
    (record) => {
      if (!record) throw new Error("Missing public posting device");
      if (record.grant?.id !== id || record.grant.revoked_at !== null)
        return record;
      return { ...record, grant: { ...record.grant, revoked_at: revokedAt } };
    },
    peerStore()
  );
}

interface Allocation {
  readonly record: PeerDevice;
  readonly grant: ApiDeviceGrant;
  readonly seq: number;
}

export async function allocatePeerSequence(
  source: PublicRoute,
  viewer: PublicIdentity,
  grantId: string,
  now: number
): Promise<Allocation | null> {
  let allocation: Allocation | null = null;
  try {
    await update<PeerDevice>(
      peerDeviceScope(source, viewer),
      (record) => {
        const grant = record?.grant;
        if (
          !record ||
          !grant ||
          record.address !== viewer.address ||
          record.ownProfileId !== viewer.profileId ||
          grant.id !== grantId ||
          !linkedPeer(record, grantId) ||
          grant.revoked_at !== null ||
          grant.wallet !== viewer.address ||
          grant.device_key !== record.publicKeyHex ||
          !Number.isSafeInteger(now) ||
          now < grant.issued_at ||
          !Number.isSafeInteger(grant.expires_at) ||
          grant.expires_at <= now + SIGNING_EXPIRY_MARGIN_MS ||
          !Number.isSafeInteger(record.lastSeq) ||
          record.lastSeq < 0
        )
          throw new Error("Unavailable public posting device");
        const seq = Math.max(now, record.lastSeq + 1);
        if (!Number.isSafeInteger(seq) || seq <= 0)
          throw new Error("Invalid posting sequence");
        const next = { ...record, lastSeq: seq };
        allocation = { record: next, grant, seq };
        return next;
      },
      peerStore()
    );
    return allocation;
  } catch {
    return null;
  }
}

// Local status cannot grant access. Its job is to stop an old open tab, a
// late link response or a page reload from undoing a withdrawal. The grant
// itself has separate scope and revocation. Never forge grant.revoked_at.
export const DISCLOSURE = SCOPED_PROJECTION;
export type ConsentState = "linking" | "linked" | "withdrawing" | "withdrawn";
interface SavedChoice {
  readonly grantId: string;
  readonly disclosure: string;
  readonly state: ConsentState;
  readonly opening?: string;
  readonly accepted?: AcceptedConsent;
}

export interface AcceptedConsent {
  readonly createdAtMs: number;
  readonly notBeforeMs: number;
  readonly ref: string;
}
const paused = new Set<string>();
const changes = new EventTarget();
const topic = "6529-peer-device-consent-v1";

function channel() {
  try {
    return new BroadcastChannel(topic);
  } catch {
    return null;
  }
}

export function onPeerWithdrawal(stop: () => void) {
  const signals = channel();
  const invalidate = () => stop();
  changes.addEventListener("change", invalidate);
  signals?.addEventListener("message", invalidate);
  return () => {
    changes.removeEventListener("change", invalidate);
    signals?.close();
  };
}

function blockPeerUse(id: string) {
  paused.add(id);
  changes.dispatchEvent(new Event("change"));
  // A cross-tab message can only pause access. It has no identity, key or
  // permissions. Every send independently checks durable state and the API.
  const signals = channel();
  try {
    signals?.postMessage(1);
  } catch {
    /* rechecked from storage */
  } finally {
    signals?.close();
  }
}

export function peerPaused(id: string) {
  return paused.has(id) || revokedPeerGrant(id);
}

export function consentState(
  record: PeerDevice | undefined
): ConsentState | null {
  const saved = record?.consent;
  if (!saved) return null;
  if (
    saved.grantId !== record.grant?.id ||
    saved.disclosure !== DISCLOSURE ||
    !["linking", "linked", "withdrawing", "withdrawn"].includes(saved.state)
  )
    throw new Error("Unrecognized public device choice");
  return saved.state;
}

export function linkedPeer(record: PeerDevice | undefined, id: string) {
  return (
    record?.grant?.id === id &&
    record.grant.revoked_at === null &&
    !peerPaused(id) &&
    consentState(record) === "linked" &&
    !!record.consent?.opening &&
    !!record.consent.accepted
  );
}

type Decision =
  | [state: Exclude<ConsentState, "linked">, valid: () => boolean]
  | [state: "linked", valid: () => boolean, accepted: AcceptedConsent];

function checkedReceipt(
  grant: ApiDeviceGrant,
  prior: AcceptedConsent | undefined,
  accepted: AcceptedConsent | undefined
): AcceptedConsent {
  if (
    accepted?.createdAtMs !== grant.created_at ||
    accepted.notBeforeMs < grant.issued_at ||
    accepted.notBeforeMs < accepted.createdAtMs ||
    accepted.notBeforeMs > Date.now() ||
    !Number.isSafeInteger(accepted.notBeforeMs) ||
    !/^0x(?!0{64}$)[0-9a-f]{64}$/.test(accepted.ref)
  )
    throw new Error("Invalid enrollment receipt");
  const { createdAtMs, notBeforeMs, ref } = accepted;
  if (
    prior &&
    (prior.createdAtMs !== createdAtMs ||
      prior.notBeforeMs !== notBeforeMs ||
      prior.ref !== ref)
  )
    throw new Error("Conflicting enrollment receipt");
  return { createdAtMs, notBeforeMs, ref };
}

// IndexedDB serializes this check and write with grants and sequence changes.
// A different profile, a new key or a pending withdrawal wins over old work.
export async function rememberChoice(
  source: PublicRoute,
  viewer: PublicIdentity,
  id: string,
  ...decision: Decision
) {
  const [state, valid, accepted] = decision;
  if (!valid()) return false;
  if (state === "withdrawing") blockPeerUse(id);
  try {
    await update<PeerDevice>(
      peerDeviceScope(source, viewer),
      (record) => {
        if (
          !valid() ||
          record?.address !== viewer.address ||
          record.ownProfileId !== viewer.profileId ||
          record.grant?.id !== id ||
          record.grant.wallet !== viewer.address ||
          record.grant.device_key !== record.publicKeyHex
        )
          throw new Error("Changed public device");
        const before = consentState(record);
        if (state === "withdrawing" || state === "withdrawn") {
          if (before === "withdrawn") return record;
          if (state === "withdrawn" && before !== "withdrawing")
            throw new Error("No pending withdrawal");
        } else if (
          peerPaused(id) ||
          record.grant.revoked_at !== null ||
          before === "withdrawing" ||
          before === "withdrawn" ||
          (state === "linked" && before !== "linking" && before !== "linked") ||
          (state === "linking" && before === "linked")
        ) {
          throw new Error("Paused public device");
        }
        const choice = { state, grantId: id, disclosure: DISCLOSURE };
        if (state === "withdrawing" || state === "withdrawn") {
          return { ...record, consent: choice };
        }
        if (state === "linking" && before === null) {
          return { ...record, consent: { ...choice, opening: newOpening() } };
        }
        const opening = record.consent?.opening;
        if (!opening || !/^0x(?!0{64}$)[0-9a-f]{64}$/.test(opening))
          throw new Error("Missing enrollment opening");
        if (state === "linking") return record;
        return {
          ...record,
          consent: {
            ...choice,
            opening,
            accepted: checkedReceipt(
              record.grant,
              record.consent.accepted,
              accepted
            ),
          },
        };
      },
      peerStore()
    );
    return (
      valid() &&
      (state === "withdrawing" || state === "withdrawn" || !peerPaused(id))
    );
  } catch {
    return false;
  }
}
