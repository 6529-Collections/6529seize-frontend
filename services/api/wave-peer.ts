import { z } from "zod";
import type { ApiRegisterDeviceGrantRequest } from "@/generated/models/ApiRegisterDeviceGrantRequest";
import { isRecognizedAppGrantOrigin } from "@/lib/device-signing/grant-origins";
import { SCOPED_PROJECTION as DISCLOSURE } from "@/lib/wave-peer/public-reference";
import { isSiteId, type PeerSession } from "@/lib/wave-peer/public-scope";

type PublicAssociationKey = z.infer<typeof key>;

const word = z
  .string()
  .regex(/^0x[0-9a-f]{64}$/)
  .refine((value) => !/^0x0+$/.test(value));
const wallet = z
  .string()
  .regex(/^0x[0-9a-f]{40}$/)
  .refine((value) => !/^0x0+$/.test(value));
const instant = z.number().int().positive().refine(Number.isSafeInteger);
const key = z
  .object({
    networkId: word,
    legacyId: z.string().refine(isSiteId),
    waveId: word,
    policyHash: word,
    profileId: z.string().refine(isSiteId),
    wallet,
    grantId: word,
  })
  .strict();

// The generated route uses snake_case. Only this HTTP boundary translates
// names. A receipt with either an extra field or an old alias is invalid.
const wire = z
  .object({
    network_id: key.shape.networkId,
    legacy_id: key.shape.legacyId,
    wave_id: key.shape.waveId,
    policy_hash: key.shape.policyHash,
    profile_id: key.shape.profileId,
    wallet: key.shape.wallet,
    grant_id: key.shape.grantId,
  })
  .strict();

type WireKey = z.infer<typeof wire>;

function toWire(input: PublicAssociationKey): WireKey {
  return {
    network_id: input.networkId,
    legacy_id: input.legacyId,
    wave_id: input.waveId,
    policy_hash: input.policyHash,
    profile_id: input.profileId,
    wallet: input.wallet,
    grant_id: input.grantId,
  };
}

function fromWire(input: WireKey): PublicAssociationKey {
  return {
    networkId: input.network_id,
    legacyId: input.legacy_id,
    waveId: input.wave_id,
    policyHash: input.policy_hash,
    profileId: input.profile_id,
    wallet: input.wallet,
    grantId: input.grant_id,
  };
}

const receipt = wire
  .extend({
    disclosure_version: z.literal(DISCLOSURE),
    created_at_ms: instant,
    not_before_ms: instant,
    ref: word,
  })
  .strict()
  .refine(
    (v) => v.created_at_ms <= v.not_before_ms && v.not_before_ms <= Date.now()
  )
  .transform((v) => ({
    ...fromWire(v),
    createdAtMs: v.created_at_ms,
    notBeforeMs: v.not_before_ms,
    ref: v.ref,
  }));
const withdrawn = wire.transform(fromWire);
const grantSchema = z
  .object({
    id: word,
    wallet,
    device_key: word,
    key_type: z.literal("ed25519"),
    scopes: z.tuple([z.literal("post")]),
    device_label: z.string().max(48),
    domain: z.string().refine(isRecognizedAppGrantOrigin),
    issued_at: instant,
    expires_at: instant,
    created_at: instant,
    revoked_at: instant.nullable(),
    last_used_at: instant.nullable(),
  })
  .strict();
const accountGrant = grantSchema.extend({
  notice_acknowledged: z.boolean().optional(),
});
const lookup = wire
  .extend({
    active: z.boolean(),
    disclosure_version: z.literal(DISCLOSURE).nullable(),
    created_at_ms: instant.nullable(),
    not_before_ms: instant.nullable(),
    ref: word.nullable(),
    grant: grantSchema,
  })
  .strict()
  .refine((v) =>
    v.active
      ? v.disclosure_version === DISCLOSURE &&
        v.ref !== null &&
        v.created_at_ms !== null &&
        v.created_at_ms === v.grant.created_at &&
        v.not_before_ms !== null &&
        v.not_before_ms >= v.created_at_ms &&
        v.not_before_ms >= v.grant.issued_at &&
        v.not_before_ms <= Date.now()
      : v.disclosure_version === null &&
        v.ref === null &&
        v.created_at_ms === null &&
        v.not_before_ms === null
  )
  .transform((value) => ({
    ...fromWire(value),
    active: value.active,
    createdAtMs: value.created_at_ms,
    notBeforeMs: value.not_before_ms,
    ref: value.ref,
    grant: value.grant,
  }));

function matches(expected: PublicAssociationKey, actual: PublicAssociationKey) {
  return key
    .keyof()
    .options.every((field) => actual[field] === expected[field]);
}

function association(owner: PeerSession, grantId: string) {
  const { networkId, legacyId, waveId, policyHash } = owner.route;
  return key.parse({
    networkId,
    legacyId,
    waveId,
    policyHash,
    wallet: owner.viewer.address,
    profileId: owner.viewer.profileId,
    grantId,
  });
}

export async function registerPeerDevice(
  owner: PeerSession,
  body: ApiRegisterDeviceGrantRequest,
  signal: AbortSignal
) {
  const result = accountGrant.parse(
    await owner.request("device-grants", body, signal)
  );
  const { notice_acknowledged: _acknowledged, ...grant } = result;
  return grant;
}

export async function linkPeerDevice(
  owner: PeerSession,
  grantId: string,
  opening: string,
  signal: AbortSignal
) {
  const audience = association(owner, grantId);
  const body = {
    ...toWire(audience),
    disclosure_version: DISCLOSURE,
    opening: word.parse(opening),
  };
  const value = receipt.parse(await owner.request("link", body, signal));
  return matches(audience, value) ? value : null;
}

export async function lookupPeerDevice(
  owner: PeerSession,
  grantId: string,
  signal: AbortSignal
) {
  const audience = association(owner, grantId);
  const result = lookup.parse(
    await owner.request("lookup", toWire(audience), signal)
  );
  if (
    !matches(audience, result) ||
    result.grant.id !== grantId ||
    result.grant.wallet !== audience.wallet
  )
    return null;
  return result;
}

export async function withdrawPeerDevice(
  owner: PeerSession,
  grantId: string,
  signal: AbortSignal
) {
  const audience = association(owner, grantId);
  const result = withdrawn.parse(
    await owner.request("withdraw", toWire(audience), signal)
  );
  return matches(audience, result);
}

const ticket = z.object({ ticket: word }).strict();

export async function requestPeerTicket(
  owner: PeerSession,
  purpose: "read" | "publish",
  challenge: string,
  signal: AbortSignal
) {
  const result = await owner.request(
    "checkpoint",
    { challenge: word.parse(challenge), purpose },
    signal
  );
  return ticket.parse(result).ticket;
}
