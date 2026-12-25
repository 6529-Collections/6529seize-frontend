import type { Hex } from "viem";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  type JoinStart,
  MAX_WAITING_PER_IDENTITY,
  MAX_WAITING_PER_WALLET,
} from "@/lib/chain-identity/controlChanges";
import type { JoinReadiness } from "@/lib/chain-identity/joins";
import { shortHex } from "./chainIdentityUi";
import type { IdentityNames } from "./joinRelayOutcome";

/** The identity's handle, or its short id as it reads in a sentence. */
export function identityNames(
  locale: SupportedLocale,
  principal: Hex | null,
  handle: string | null | undefined
): IdentityNames {
  if (handle) {
    return { start: handle, mid: handle };
  }
  const id = principal ? shortHex(principal) : "";
  return {
    start: t(locale, "chainIdentity.requests.noHandleStart", { id }),
    mid: t(locale, "chainIdentity.requests.noHandle", { id }),
  };
}

/** A join the asking wallet can't start now, under the identity control
 * rule: the chain refuses a wallet that isn't senior (0x2116 NOT_SENIOR)
 * and one past the limits on waiting changes (0x2117 CHANGE_LIMIT). */
export const startRefused = (start: JoinStart | null): boolean =>
  start?.kind === "tooNew" ||
  start?.kind === "walletLimit" ||
  start?.kind === "identityLimit";

export function startBlockedText(
  locale: SupportedLocale,
  start: JoinStart | null,
  names: IdentityNames
): string | null {
  if (start?.kind === "tooNew") {
    return t(locale, "chainIdentity.requests.requesterTooNew", {
      identity: names.mid,
    });
  }
  if (start?.kind === "walletLimit") {
    return t(locale, "chainIdentity.requests.requesterWalletLimit", {
      identity: names.mid,
      count: MAX_WAITING_PER_WALLET,
    });
  }
  if (start?.kind === "identityLimit") {
    return t(locale, "chainIdentity.requests.requesterIdentityLimit", {
      identity: names.start,
      count: MAX_WAITING_PER_IDENTITY,
    });
  }
  return null;
}

/** Why the request can't be signed here, or null when it can. */
export function blockedReason(
  locale: SupportedLocale,
  input: {
    readonly checked: boolean;
    readonly expired: boolean;
    readonly stranger: boolean;
    readonly readiness: JoinReadiness | null | undefined;
    readonly names: IdentityNames;
  }
): string | null {
  const { readiness } = input;
  if (!input.checked) {
    return t(locale, "chainIdentity.requests.notJoin");
  }
  if (input.expired) {
    return t(locale, "chainIdentity.requests.expired");
  }
  if (input.stranger) {
    return t(locale, "chainIdentity.requests.notFromIdentity", {
      identity: input.names.mid,
    });
  }
  if (readiness?.kind === "bound") {
    return t(locale, "chainIdentity.requests.bound");
  }
  if (readiness?.kind === "waiting") {
    return t(locale, "chainIdentity.requests.waiting", {
      left: formatUtcDateTime(locale, readiness.leftMs),
      until: formatUtcDateTime(locale, readiness.untilMs),
    });
  }
  return null;
}
