import type { ApiDeviceGrantProof } from "@/generated/models/ApiDeviceGrantProof";
import { computeAppGrantId } from "@/lib/device-signing/app-grant";
import {
  DeviceEventKind,
  INTERIM_EVENT_KIND_VERSION,
  ED25519_KEY_TYPE,
} from "@/lib/device-signing/interim-event";
import { verifyDropSignedEvents } from "@/lib/device-signing/verify-signed-events";
import { z } from "zod";
import { parsePostingGrant } from "./public-grant";
import { OPENING_TAG, parseOpening, publicReference } from "./public-reference";
import { isSiteId, type PublicRoute, type PublicView } from "./public-scope";

export interface PublicPost {
  readonly id: string;
  readonly author: string;
  readonly text: string;
  readonly claimedAt: number;
}

const word = /^0x[0-9a-f]{64}$/;
const routeKey = "6529.p2p.public.v1";

// The signed body already contains the site Wave ID. The strict network
// label and fixed-width words cannot contain the field separator.
export function publicRouteEntry(route: PublicRoute) {
  return {
    data_key: routeKey,
    data_value: [
      route.network,
      route.networkId,
      route.waveId,
      route.policyHash,
    ].join("|"),
  };
}

const hash = z.string().regex(word);
const wallet = z.string().regex(/^0x[0-9a-f]{40}$/);
const uint = z.number().int().nonnegative().refine(Number.isSafeInteger);
const eventSchema = z
  .object({
    id: hash,
    kind: z.literal(DeviceEventKind.POST),
    kind_version: z.literal(INTERIM_EVENT_KIND_VERSION),
    wave: z.string().refine(isSiteId),
    author: wallet,
    key_type: z.literal(ED25519_KEY_TYPE),
    device_key: hash,
    auth_ref: hash,
    seq: uint.positive(),
    anchor: z.literal(0),
    claimed_time: uint.positive(),
    refs: z.tuple([]),
    body: z.string().min(1).max(16384),
    body_hash: hash,
    body_size: uint.max(16384),
    signature: z.string().regex(/^0x[0-9a-f]{128}$/),
  })
  .strict();

const grantSchema = z
  .object({
    id: hash,
    message: z.string().min(1).max(16384),
    wallet_signature: z.string().regex(/^0x[0-9a-f]{130}$/),
    chain_id: z.literal(1),
    wallet,
    device_key: hash,
    scopes: z.tuple([z.literal("post")]),
    domain: z.string().min(1).max(128),
    expires_at: uint.positive(),
    revoked_at: z.null(),
  })
  .strict();
const pair = z.object({ event: eventSchema, grant: grantSchema }).strict();
export type PublicPacket = z.infer<typeof pair>;
export const parsePublicPacket = (raw: unknown) => pair.parse(raw);

export function isValidPublicText(text: string) {
  return (
    text.length <= 2048 &&
    text.trim().length > 0 &&
    !text.includes("\0") &&
    !/[\uD800-\uDFFF]/u.test(text) &&
    new TextEncoder().encode(text).length <= 2048
  );
}
const part = z
  .object({
    content: z.string().min(1).max(2048),
    media: z.tuple([]),
    quoted_drop: z.null(),
  })
  .strict();
const body = z
  .object({
    wave_id: z.string().refine(isSiteId),
    title: z.null(),
    drop_type: z.literal("CHAT"),
    parts: z.tuple([part]),
    mentioned_users: z.tuple([]),
    referenced_nfts: z.tuple([]),
    metadata: z.tuple([
      z
        .object({
          data_key: z.literal(routeKey),
          data_value: z.string().min(1).max(320),
        })
        .strict(),
      z
        .object({
          data_key: z.literal(OPENING_TAG),
          data_value: z.string().min(70).max(100),
        })
        .strict(),
    ]),
    signature: z.null(),
  })
  .strict();

type WireGrant = PublicPacket["grant"];

function validProof(grant: WireGrant, view: PublicView) {
  const parsed = parsePostingGrant(grant.message);
  if (!parsed) return null;
  const { fields, message } = parsed;
  if (
    grant.domain !== fields.origin ||
    (grant.domain !== view.network && grant.domain !== "6529 Desktop") ||
    grant.wallet !== fields.wallet ||
    grant.device_key !== fields.deviceKeyHex ||
    grant.expires_at !== fields.expiresAtSeconds * 1000 ||
    computeAppGrantId(message) !== grant.id
  )
    return null;
  return fields;
}

async function resolvePublisher(
  view: PublicView,
  packet: PublicPacket,
  encoded: string,
  now: number
) {
  const { event, grant } = packet;
  if (
    event.auth_ref !== grant.id ||
    event.author !== grant.wallet ||
    event.device_key !== grant.device_key ||
    event.claimed_time > now ||
    grant.expires_at <= now
  )
    return null;
  const fields = validProof(grant, view);
  const opening = parseOpening(encoded);
  if (
    !fields ||
    fields.issuedAtSeconds * 1000 > opening.notBeforeMs ||
    opening.notBeforeMs > event.claimed_time ||
    opening.notBeforeMs > view.observedAtMs
  )
    return null;
  const principal = view.resolvePrincipal(event.author);
  if (!principal) return null;
  const reference = await publicReference(view, principal, grant, opening);
  if (!view.current() || !view.includes(reference)) return null;
  const proof: ApiDeviceGrantProof = {
    ...grant,
    key_type: "ed25519",
    issued_at: fields.issuedAtSeconds * 1000,
    created_at: opening.createdAtMs,
    device_label: "",
    last_used_at: null,
  };
  return { principal, reference, proof };
}

export async function readPublicPost(
  view: PublicView,
  raw: unknown,
  now: () => number = Date.now
): Promise<PublicPost | null> {
  try {
    const start = now();
    if (!view.current()) return null;
    const { event, grant } = parsePublicPacket(raw);
    if (event.wave !== view.legacyId) return null;
    const content = body.parse(JSON.parse(event.body));
    const text = content.parts[0].content;
    if (
      content.wave_id !== view.legacyId ||
      content.metadata[0].data_value !== publicRouteEntry(view).data_value ||
      !isValidPublicText(text)
    )
      return null;
    const authorProof = await resolvePublisher(
      view,
      { event, grant },
      content.metadata[1].data_value,
      start
    );
    if (!authorProof || !view.current()) return null;
    const { id, author, claimed_time: claimedAt } = event;
    const verdict = await verifyDropSignedEvents(
      {
        drop_id: id,
        current_event_id: id,
        events: [{ ...event, created_at: claimedAt }],
        grants: [authorProof.proof],
      },
      {
        expected: {
          dropId: id,
          waveId: view.legacyId,
          authorWallets: [author],
        },
      }
    );
    const end = now();
    if (
      verdict.status !== "signed" ||
      !verdict.currentContentSigned ||
      verdict.signature.walletSignature !== "verified" ||
      verdict.signature.eventId !== id ||
      end < start ||
      grant.expires_at <= end ||
      !view.current() ||
      view.resolvePrincipal(author) !== authorProof.principal ||
      !view.includes(authorProof.reference)
    )
      return null;
    return Object.freeze({ id, author, claimedAt, text });
  } catch {
    return null;
  }
}
