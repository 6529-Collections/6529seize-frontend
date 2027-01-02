import { isChunkLoadError } from "@/components/providers/walletChunkRecovery";
import type { SupportedLocale } from "@/i18n/locales";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import { ChainRelayError } from "@/lib/chain-identity/relay";
import { formatFake6529 } from "./chainAmount";

/**
 * The 6529 Network's refusals in plain words. The chain names each refusal
 * (its result names, e.g. `0x2702 OVER_RATING_BUDGET`); a name without a
 * sentence here is shown with the general one.
 */
const KNOWN_NAMES = new Set([
  "ADDRESS_BOUND",
  "BAD_SIGNATURE",
  "BAD_WALLET_SIGNATURE",
  "CATEGORY_NOT_FOUND",
  "CHANGE_LIMIT",
  "CLUSTER_BOUND",
  "CREATE_THEN_CLAIM",
  "DELEGATION_ABSENT",
  "EXPIRED",
  "EXPIRED_AT_EXECUTION",
  "FEE_ALLOWANCE_SPENT",
  "FEE_UNCOVERED",
  "FEE_UNCOVERED_KEY",
  "FEE_UNCOVERED_LIMIT",
  "GRANT_LIMIT",
  "GRANT_INACTIVE",
  "GRANT_NOT_LIVE",
  "HANDLE_CLAIM_WAIT",
  "HANDLE_RESERVED",
  "HANDLE_TAKEN",
  "HANDLE_TDH_LOW",
  "HANDLE_TOO_SHORT",
  "IDENTITY_FEE_SHORT",
  "IDENTITY_FULL",
  "IDENTITY_HELD",
  "IDENTITY_LOADING",
  "IMPORT_RUNNING",
  "INSUFFICIENT_BALANCE",
  "KEY_NOT_BOUND",
  "KEY_REVOKED",
  "LAST_WALLET",
  "MEMPOOL_TTL",
  "MERGED",
  "NO_CHANGE",
  "NO_RATER_IDENTITY",
  "NO_TARGET_IDENTITY",
  "NO_WALLET",
  "NOT_YET_VALID",
  "OP_NOT_GRANTED",
  "PENDING_CAP",
  "PRINCIPAL_RECONCILING",
  "NONCE",
  "NONCE_WINDOW",
  "NOT_DELEGATOR",
  "NOT_IN_BLOCK",
  "NOT_IN_IDENTITY",
  "NOT_SENIOR",
  "NOT_SIGNED_IN",
  "OTHER_IDENTITY_WALLET",
  "OVER_GRANT_BUDGET",
  "OVER_RATING_BUDGET",
  "PRINCIPAL_INACTIVE",
  "PROXY_ACTIVE",
  "RATING_LIMIT",
  "REDUCTION_UNDER_WAY",
  "REJOIN_WAIT",
  "REMOVE_NOT_SELF",
  "REPLACEMENT_UNDERPRICED",
  "SELF_RATING",
  "SESSION_KEY_LIMIT",
  "SIGNER_THRESHOLD",
  "STALE_VERSION",
  "TARGET_INACTIVE",
  "TDH_NOT_APPLIED",
  "UNCONFIRMED",
  "UNDERPRICED",
  "VALIDITY_TOO_LONG",
  "WORK_EXHAUSTED",
  "WRONG_WALLET",
  "WRONG_NETWORK",
]);

/** Names that mean the payer had too little $fake6529. */
const FEE_NAMES = new Set([
  "FEE_UNCOVERED",
  "IDENTITY_FEE_SHORT",
  "INSUFFICIENT_BALANCE",
]);

/** "0x2101 ADDRESS_BOUND, detail 1", as the gateway and the relay word it. */
const NAMED_CODE = /\b0x[0-9a-fA-F]{4} ([A-Z][A-Z0-9_]+)\b/;
const DETAIL = /\b0x[0-9a-fA-F]{4} [A-Z][A-Z0-9_]+, detail (\d+)\b/;

/**
 * FEE_UNCOVERED's three causes, by its detail: header field n is detail
 * `(0x100 + n) << 16`. Field 13 (maxFee): the fee limit signed is below the
 * fee now; field 5 (authRef): the browser key's fee budget is spent; 0: the
 * payer's balance is short.
 */
const FEE_LIMIT_DETAIL = (0x100 + 13) * 0x10000;
const FEE_KEY_DETAIL = (0x100 + 5) * 0x10000;

// A provider can wrap a Ledger verification failure in a generic 4001.
const LEDGER_MISMATCH =
  /^(?:Details: )?Ledger: The signature doesn['’]?t match the right address\.?$/m;

export function ledgerMismatchMessage(
  locale: SupportedLocale,
  error: unknown
): string | null {
  let current = error;
  for (let depth = 0; depth < 5; depth += 1) {
    if (
      typeof current !== "object" ||
      current === null ||
      current instanceof ChainOperationError ||
      current instanceof ChainGatewayError ||
      current instanceof ChainRelayError
    ) {
      return null;
    }
    const { message, details, cause } = current as {
      message?: unknown;
      details?: unknown;
      cause?: unknown;
    };
    if (
      (typeof message === "string" && LEDGER_MISMATCH.test(message)) ||
      (typeof details === "string" && LEDGER_MISMATCH.test(details))
    ) {
      return t(locale, "chainIdentity.error.ledgerMismatch");
    }
    current = cause;
  }
  return null;
}

const USER_REJECTION = /user (rejected|denied)/i;

const isUserRejection = (error: unknown): boolean => {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const { name, code, message } = error as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };
  return (
    name === "UserRejectedRequestError" ||
    code === 4001 ||
    (typeof message === "string" && USER_REJECTION.test(message))
  );
};

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : "";

const statusOf = (error: unknown): number | null => {
  if (error instanceof ChainGatewayError) {
    return error.status;
  }
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
};

/** The chain's name for the refusal, when the error carries one. */
export function chainRefusalName(error: unknown): string | null {
  if (error instanceof ChainOperationError && error.resultName) {
    return error.resultName;
  }
  return NAMED_CODE.exec(messageOf(error))?.[1] ?? null;
}

const refusalDetail = (error: unknown): number | null => {
  const match = DETAIL.exec(messageOf(error));
  return match?.[1] === undefined ? null : Number(match[1]);
};

/** Why the chain wouldn't take the fee: FEE_UNCOVERED's three causes. */
export function feeRefusalCause(
  error: unknown
): "limit" | "key" | "balance" | null {
  if (chainRefusalName(error) !== "FEE_UNCOVERED") {
    return null;
  }
  const detail = refusalDetail(error);
  if (detail === FEE_LIMIT_DETAIL) {
    return "limit";
  }
  return detail === FEE_KEY_DETAIL ? "key" : "balance";
}

/** FEE_UNCOVERED split by its cause; other names as they are. */
const refusalKey = (error: unknown, name: string): string => {
  if (name !== "FEE_UNCOVERED") {
    return name;
  }
  const detail = refusalDetail(error);
  if (detail === FEE_LIMIT_DETAIL) {
    return "FEE_UNCOVERED_LIMIT";
  }
  if (detail === FEE_KEY_DETAIL) {
    return "FEE_UNCOVERED_KEY";
  }
  return name;
};

/** FIELD_RULE on field 2: the handle in IDENTITY_CREATE's body. */
const CREATE_HANDLE_DETAIL = 2 * 0x10000;

/**
 * Whether an IDENTITY_CREATE draft was refused for carrying a handle, which
 * the chain refuses from its eighth rule version: create first, claim after.
 */
export const isCreateHandleRefusal = (error: unknown): boolean =>
  chainRefusalName(error) === "FIELD_RULE" &&
  refusalDetail(error) === CREATE_HANDLE_DETAIL;

/** Whether the refusal means the payer had too little $fake6529 for the fee. */
export const isFeeShortfall = (error: unknown): boolean => {
  const name = chainRefusalName(error);
  return name !== null && FEE_NAMES.has(refusalKey(error, name));
};

/** 6529.io's relay, not the 6529 Network, answered with an error. */
function relayErrorMessage(
  locale: SupportedLocale,
  error: ChainRelayError
): string {
  const { status } = error;
  if (status === 401) {
    return t(locale, "chainIdentity.error.relaySignIn");
  }
  if (status === 403) {
    return t(locale, "chainIdentity.error.relayNotYours");
  }
  if (status === 400 && error.hold) {
    return t(locale, "chainIdentity.error.relayHoldRefused");
  }
  if (status === 400 || status === 404 || status === 409) {
    return t(locale, "chainIdentity.error.relayClosed");
  }
  if (status === 502) {
    return t(locale, "chainIdentity.error.relayNoNetwork");
  }
  if (status === 0 || status >= 500) {
    return t(locale, "chainIdentity.error.relayDown");
  }
  return t(locale, "chainIdentity.error.generic");
}

/** The sentence for a write held before the 6529 Network took it. */
function notReadyKey(error: ChainOperationError): MessageKey {
  const unsent = error.values["held"] === "before_send";
  if (error.values["cause"] === "unreachable") {
    return unsent
      ? "chainIdentity.error.unreachableUnsent"
      : "chainIdentity.error.unreachable";
  }
  if (error.values["cause"] === "busy") {
    return unsent
      ? "chainIdentity.error.busyUnsent"
      : "chainIdentity.error.busyUnsigned";
  }
  return unsent
    ? "chainIdentity.error.catchingUpUnsent"
    : "chainIdentity.error.catchingUp";
}

/** The reason to show, or null when the person declined in the wallet. */
export function chainErrorMessage(
  locale: SupportedLocale,
  error: unknown
): string | null {
  const ledgerMessage = ledgerMismatchMessage(locale, error);
  if (ledgerMessage !== null) {
    return ledgerMessage;
  }
  if (isUserRejection(error)) {
    return null;
  }
  if (error instanceof ChainRelayError) {
    return relayErrorMessage(locale, error);
  }
  const name = chainRefusalName(error);
  if (name !== null) {
    const key = refusalKey(error, name);
    if (key === "HANDLE_LEVEL_LOW") {
      return t(locale, "chainIdentity.onboarding.lowLevel");
    }
    if (key === "HANDLE_CLAIM_WAIT") {
      return t(locale, "chainIdentity.onboarding.renameWait");
    }
    if (key === "HANDLE_TDH_LOW") {
      return t(locale, "chainIdentity.onboarding.tdhRefused");
    }
    const values =
      error instanceof ChainOperationError ? error.values : undefined;
    return KNOWN_NAMES.has(key)
      ? t(locale, `chainIdentity.error.${key}` as MessageKey, values)
      : t(locale, "chainIdentity.error.refused", { name });
  }
  const byStatus = gatewayStatusMessage(locale, statusOf(error));
  if (byStatus !== null) {
    return byStatus;
  }
  if (error instanceof ChainOperationError) {
    return siteRefusalMessage(locale, error);
  }
  // A write loads parts of its code with its first use. After a deploy since
  // the page opened, or with the network down, such a part doesn't load, and
  // only a fresh page load fetches it again.
  if (isChunkLoadError(error)) {
    return t(locale, "chainIdentity.error.pageNotLoaded");
  }
  return t(locale, "chainIdentity.error.generic");
}

/** The gateway's own answers that aren't the chain's refusals. */
function gatewayStatusMessage(
  locale: SupportedLocale,
  status: number | null
): string | null {
  if (status === 413) {
    return t(locale, "chainIdentity.error.tooLarge");
  }
  if (status === 0) {
    return t(locale, "chainIdentity.error.noGateway");
  }
  if (status === 429) {
    return t(locale, "chainIdentity.error.rateLimited");
  }
  if (status !== null && status >= 500) {
    return t(locale, "chainIdentity.error.busy");
  }
  return null;
}

/** This site's own refusals, from the copy file where it has a sentence. */
function siteRefusalMessage(
  locale: SupportedLocale,
  error: ChainOperationError
): string {
  if (error.reason === "draft_mismatch") {
    return t(locale, "chainIdentity.error.draftMismatch");
  }
  if (error.reason === "timeout") {
    return t(locale, "chainIdentity.error.notFinalYet");
  }
  if (error.reason === "not_ready") {
    return t(locale, notReadyKey(error));
  }
  const maxFee = error.values["maxFee"];
  if (error.reason === "fee_above_cap" && maxFee !== undefined) {
    return t(locale, "chainIdentity.error.sessionFeeCap", {
      amount: formatFake6529(locale, BigInt(maxFee), true),
    });
  }
  // These messages are this site's own, already in plain words.
  return error.message;
}

/**
 * What the page says after a change didn't go through: the reason, and
 * whether the fee was still paid (a change the chain ran and failed). A
 * refusal in a block the node says isn't final gets the reason alone: it
 * may not stand, and its fee isn't certain until that block is final.
 */
export function chainFailureText(
  locale: SupportedLocale,
  error: unknown
): string {
  const reason = chainErrorMessage(locale, error);
  if (reason === null) {
    return t(locale, "chainIdentity.action.declined");
  }
  // Sent or kept, not refused, or held before anything was signed: the
  // reason says where it stands.
  if (
    error instanceof ChainOperationError &&
    (error.reason === "timeout" ||
      error.reason === "stated" ||
      error.reason === "not_ready")
  ) {
    return reason;
  }
  if (isRefusedNotFinal(error)) {
    return reason;
  }
  // 6529.io didn't answer: it may already hold the signature or have sent it.
  if (
    error instanceof ChainRelayError &&
    (error.status === 0 || error.status >= 500)
  ) {
    return reason;
  }
  return error instanceof ChainOperationError && error.reason === "failed"
    ? t(locale, "chainIdentity.action.failedCharged", { reason })
    : t(locale, "chainIdentity.action.failed", { reason });
}

export function withFeeHint(locale: SupportedLocale, reason: string): string {
  return t(locale, "chainIdentity.fee.shortWithHint", {
    reason,
    walletsTab: t(locale, "chainIdentity.wallets.heading"),
    getAction: t(locale, "chainIdentity.fees.drip"),
  });
}

/**
 * A REP or NIC change on a profile page that the 6529 Network path didn't
 * complete, in plain words for the toast: never the generic sanitized text,
 * which reads any "network" or "wallet" error as a connection problem.
 */
export function chainRatingFailureText(
  locale: SupportedLocale,
  error: unknown
): string {
  const text = chainFailureText(locale, error);
  return isFeeShortfall(error) ? withFeeHint(locale, text) : text;
}

/** Refusals no retry can fix: the rater or the profile has no identity yet. */
const NO_IDENTITY_NAMES = new Set(["NO_RATER_IDENTITY", "NO_TARGET_IDENTITY"]);

/**
 * Why a REP or NIC form can't offer a rating on the 6529 Network, when
 * trying again won't help; null for anything a retry may fix.
 */
export function chainRatingBlockedText(
  locale: SupportedLocale,
  error: unknown
): string | null {
  const name = chainRefusalName(error);
  return name !== null && NO_IDENTITY_NAMES.has(name)
    ? t(locale, `chainIdentity.error.${name}` as MessageKey)
    : null;
}

/** Missing inclusion is not a refusal. Keep both timeout paths out of the
 * form's error state, including when the sender checks by saving again. */
export function pendingRatingToast(locale: SupportedLocale, error: unknown) {
  if (
    !(error instanceof ChainOperationError) ||
    error.reason !== "timeout" ||
    (error.resultName !== "NOT_IN_BLOCK" &&
      error.resultName !== "UNCONFIRMED" &&
      error.resultName !== "RATING_PENDING")
  )
    return null;
  return {
    type: "info" as const,
    title: t(locale, "chainIdentity.waves.decision.stage.waiting"),
    description:
      error.resultName === "RATING_PENDING"
        ? t(locale, "chainIdentity.error.REPLACEMENT_UNDERPRICED")
        : chainRatingFailureText(locale, error),
  };
}
