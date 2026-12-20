import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import type { AppGrantTypedData } from "@/lib/device-signing/app-grant-request";
import { parseAppGrantMessage } from "@/lib/device-signing/app-grant";
import { isRecognizedAppGrantOrigin } from "@/lib/device-signing/grant-origins";
import type { AppGrantFields } from "@/lib/device-signing/app-grant";
import { SIGNING_EXPIRY_MARGIN_MS } from "@/lib/device-signing/device-key-store";
export function postingMessage(message: AppGrantTypedData["message"]) {
  return JSON.stringify(message, (_key, value: unknown) =>
    typeof value === "bigint" ? Number(value) : value
  );
}

export function parsePostingGrant(text: string) {
  const parsed = parseAppGrantMessage(text);
  if (
    parsed?.fields.version !== 2 ||
    parsed.fields.mls !== null ||
    parsed.fields.expiresAtSeconds !==
      Math.floor(parsed.fields.issuedAtSeconds / 60) * 60 + 86400 ||
    parsed.fields.scopes.length !== 1 ||
    parsed.fields.scopes[0] !== "post" ||
    !isRecognizedAppGrantOrigin(parsed.fields.origin) ||
    postingMessage(parsed.message) !== text
  )
    return null;
  return parsed;
}

export function matchesGrant(
  grant: ApiDeviceGrant,
  fields: AppGrantFields,
  id: string
) {
  return (
    grant.id === id &&
    grant.wallet === fields.wallet &&
    grant.key_type === "ed25519" &&
    grant.device_key === fields.deviceKeyHex &&
    grant.domain === fields.origin &&
    grant.scopes.length === 1 &&
    grant.scopes[0] === "post" &&
    grant.revoked_at === null &&
    grant.issued_at === fields.issuedAtSeconds * 1000 &&
    grant.expires_at === fields.expiresAtSeconds * 1000 &&
    grant.expires_at > Date.now() + SIGNING_EXPIRY_MARGIN_MS &&
    Number.isSafeInteger(grant.created_at) &&
    grant.created_at > 0 &&
    grant.created_at < grant.expires_at
  );
}
