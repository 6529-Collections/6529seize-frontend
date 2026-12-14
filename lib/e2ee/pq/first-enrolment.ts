import { hashTypedData, type Hex } from "viem";
import type {
  ApiE2eePqFirstAction,
  ApiE2eePqFirstNotice,
  ApiE2eePqFirstState,
} from "../api-types";
import { isHex } from "../bytes";
import { PQ_DOMAIN } from "./records";

export const PQ_FIRST_INTENT_PRIMARY_TYPE = "PqFirstEnrolmentIntent";
export const PQ_FIRST_INTENT_TYPES = {
  PqFirstEnrolmentIntent: [
    { name: "action", type: "string" },
    { name: "profile", type: "string" },
    { name: "requestId", type: "bytes32" },
    { name: "deviceKey", type: "bytes32" },
    { name: "rootKeyHash", type: "bytes32" },
    { name: "primaryWallet", type: "address" },
    { name: "backupId", type: "string" },
    { name: "actor", type: "string" },
    { name: "challenge", type: "bytes32" },
  ],
} as const;

const isValue = (x: unknown, size: number): x is Hex =>
  isHex(x, size) && x.toLowerCase() === x && !/^0x0+$/u.test(x);
const isActor = (x: unknown): x is Hex => isValue(x, 20) || isValue(x, 32);

export interface FirstIntent {
  action: "request" | ApiE2eePqFirstAction["action"];
  profile: string;
  requestId: string;
  deviceKey: string;
  rootKeyHash: string;
  primaryWallet: string;
  backupId: string;
  actor: string;
  challenge: string;
}

export function buildFirstIntent(input: FirstIntent) {
  const {
    action,
    profile,
    requestId,
    deviceKey,
    rootKeyHash,
    primaryWallet,
    backupId,
    actor,
    challenge,
  } = input;
  if (
    !["request", "acknowledge", "confirm", "cancel"].includes(action) ||
    !profile ||
    !isValue(requestId, 32) ||
    !isValue(deviceKey, 32) ||
    !isValue(rootKeyHash, 32) ||
    !isValue(primaryWallet, 20) ||
    !isValue(backupId, 16) ||
    !isValue(challenge, 32) ||
    !isActor(actor)
  ) {
    throw new TypeError("Invalid first enrolment intent");
  }
  return {
    domain: PQ_DOMAIN,
    primaryType: PQ_FIRST_INTENT_PRIMARY_TYPE,
    types: PQ_FIRST_INTENT_TYPES,
    message: {
      action,
      profile,
      requestId,
      deviceKey,
      rootKeyHash,
      primaryWallet,
      backupId,
      actor,
      challenge,
    },
  } as const;
}

export const firstIntentDigest = (input: FirstIntent): Hex =>
  hashTypedData(buildFirstIntent(input));

const statuses = new Set([
  "pending",
  "waiting",
  "ready",
  "cancelled",
  "frozen",
  "expired",
  "activated",
]);
const isActorList = (actors: unknown) =>
  Array.isArray(actors) && actors.every(isActor);
export const WAIT_MS = 48 * 60 * 60 * 1000;
export function openFirstNotice(n: ApiE2eePqFirstNotice): boolean {
  return (
    n.status === "pending" || n.status === "waiting" || n.status === "ready"
  );
}

function validWindow(n: ApiE2eePqFirstNotice): boolean {
  if (
    !Number.isSafeInteger(n.created_at) ||
    !Number.isSafeInteger(n.expires_at) ||
    n.created_at <= 0 ||
    n.expires_at <= n.created_at
  )
    return false;
  if (n.status !== "ready" && n.confirm_challenge !== null) return false;
  if (n.status === "pending")
    return n.confirm_after === null && n.acknowledged_by === null;
  if (!openFirstNotice(n) && n.confirm_after === null)
    return n.acknowledged_by === null;
  return (
    n.confirm_after !== null &&
    Number.isSafeInteger(n.confirm_after) &&
    n.confirm_after >= n.created_at + WAIT_MS &&
    isActor(n.acknowledged_by) &&
    n.acknowledged_by !== n.primary_wallet &&
    n.acknowledged_by !== n.device_key &&
    (n.confirm_challenge === null ||
      (isValue(n.confirm_challenge, 32) && n.confirm_challenge !== n.challenge))
  );
}

function validNotice(n: ApiE2eePqFirstNotice): boolean {
  return (
    typeof n === "object" &&
    statuses.has(n.status) &&
    isValue(n.request_id, 32) &&
    isValue(n.device_key, 32) &&
    isValue(n.root_key_hash, 32) &&
    isValue(n.primary_wallet, 20) &&
    isValue(n.expected_backup_id, 16) &&
    isValue(n.challenge, 32) &&
    isActorList(n.eligible_actors) &&
    isActorList(n.cancel_actors) &&
    validWindow(n)
  );
}

/** Network JSON, including 2xx replies from earlier clients, is never a capability by itself. */
export function validFirstState(
  state: Partial<ApiE2eePqFirstState> | null | undefined,
  profile: string
): boolean {
  return (
    state?.version === 1 &&
    state.request !== undefined &&
    state.profile_id === profile &&
    typeof state.enabled === "boolean" &&
    typeof state.has_independent_proof === "boolean" &&
    (state.primary_wallet === null || isValue(state.primary_wallet, 20)) &&
    (state.request === null ||
      (validNotice(state.request) &&
        (!openFirstNotice(state.request) ||
          state.request.primary_wallet === state.primary_wallet)))
  );
}
