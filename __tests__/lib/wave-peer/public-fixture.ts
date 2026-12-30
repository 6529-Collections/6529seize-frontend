import {
  openingEntry,
  publicReference,
} from "@/lib/wave-peer/public-reference";
import type { ApiDeviceGrantProof } from "@/generated/models/ApiDeviceGrantProof";
import {
  APP_GRANT_DOMAIN_V2,
  APP_GRANT_TYPES_V2,
  buildAppGrantTypedData,
  computeAppGrantId,
} from "@/lib/device-signing/app-grant";
import { canonicalizeBody } from "@/lib/device-signing/canonical-json";
import {
  generateDeviceKeyPair,
  signEventId,
} from "@/lib/device-signing/ed25519";
import { computeInterimEventId } from "@/lib/device-signing/interim-event";
import type { PublicView } from "@/lib/wave-peer/public-scope";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

export const clock = 1_800_000_000_000;
export const route = {
  network: "6529.io",
  networkId: "0x" + "17".repeat(32),
  policyHash: "0x" + "b2".repeat(32),
  waveId: "0x" + "42".repeat(32),
  legacyId: "8fe93d73-c2b4-4160-8417-dbe9d5cce669",
};
export const postingProfile = "66cf3475-4f75-404e-b870-938378e61fff";
export const principal = "0x" + "f1".repeat(32);
export const disclosure = Object.freeze({
  opening: "0x" + "cd".repeat(32),
  createdAtMs: clock - 60000,
  notBeforeMs: clock - 60000,
});
export const message = {
  wave_id: route.legacyId,
  title: null,
  drop_type: "CHAT",
  parts: [{ content: "A local test Post", media: [], quoted_drop: null }],
  referenced_nfts: [],
  mentioned_users: [],
  metadata: [
    {
      data_key: "6529.p2p.public.v1",
      data_value: [
        route.network,
        route.networkId,
        route.waveId,
        route.policyHash,
      ].join("|"),
    },
    openingEntry(disclosure),
  ],
  signature: null,
};
// Keep the wallet mock on the exact current DeviceGrant schema. The app
// also decodes older grants, which have a different EIP-712 message type.
export function postingGrant(data: ReturnType<typeof buildAppGrantTypedData>) {
  const { message } = data;
  if (
    data.domain !== APP_GRANT_DOMAIN_V2 ||
    data.types !== APP_GRANT_TYPES_V2 ||
    message.ciphersuites === undefined ||
    message.ciphersuites.length !== 0
  )
    throw Error("Expected a version 2 posting-only device grant");
  return { ...data, types: APP_GRANT_TYPES_V2, message };
}

export async function publicFixture() {
  const account = privateKeyToAccount(generatePrivateKey());
  const wallet = account.address.toLowerCase();
  const { keyPair, publicKeyHex: deviceKey } = await generateDeviceKeyPair();
  const fields = {
    wallet,
    version: 2 as const,
    deviceKeyHex: deviceKey,
    scopes: ["post"],
    mls: null,
    issuedAtSeconds: clock / 1000 - 60,
    expiresAtSeconds: clock / 1000 - 60 + 86400,
    origin: "6529 Desktop",
  };
  const typed = buildAppGrantTypedData(fields);
  const grant = {
    id: computeAppGrantId(typed.message),
    message: JSON.stringify(typed.message, (_, v: unknown) =>
      typeof v === "bigint" ? Number(v) : v
    ),
    wallet_signature: await account.signTypedData(postingGrant(typed)),
    chain_id: 1,
    wallet,
    device_key: deviceKey,
    scopes: fields.scopes,
    domain: fields.origin,
    expires_at: fields.expiresAtSeconds * 1000,
    revoked_at: null,
  };
  const proof: ApiDeviceGrantProof = {
    ...grant,
    key_type: "ed25519",
    device_label: "6529 public peer Posts",
    issued_at: clock - 60000,
    created_at: clock - 60000,
    last_used_at: null,
  };
  const ref = await publicReference(route, principal, proof, disclosure);
  const view: PublicView = Object.freeze({
    ...route,
    observedAtMs: clock,
    current: () => true,
    resolvePrincipal: (actor: string) => (actor === wallet ? principal : null),
    includes: (candidate: string) => candidate === ref,
  });
  async function sign(body: object = message, claimedTime = clock - 1000) {
    const { canonical, bodyHash, bodySize } = canonicalizeBody(body);
    if (!canonical) throw new Error("Missing test Post");
    const id = computeInterimEventId({
      kind: 1,
      kindVersion: 1,
      wave: route.legacyId,
      author: wallet,
      keyType: 2,
      deviceKey,
      authRef: grant.id,
      seq: claimedTime,
      anchor: 0,
      claimedTime,
      refs: [],
      bodyHash,
      bodySize,
    });
    return {
      event: {
        id,
        kind: 1,
        kind_version: 1,
        wave: route.legacyId,
        author: wallet,
        key_type: 2,
        device_key: deviceKey,
        auth_ref: grant.id,
        seq: claimedTime,
        anchor: 0,
        claimed_time: claimedTime,
        refs: [],
        body: canonical,
        body_hash: bodyHash,
        body_size: bodySize,
        signature: await signEventId(keyPair.privateKey, id),
      },
      grant,
    };
  }
  return { view, wallet, sign, ref, proof, keyPair };
}
