import type { ApiMarketTransaction } from "@/generated/models/ApiMarketTransaction";
import type { ApiMarketBatchTransaction } from "@/generated/models/ApiMarketBatchTransaction";
import { getAddress, isHex, sha256, stringToHex, type Hex } from "viem";

/** Public transaction fingerprint only: never persist signatures or order calldata. */
export interface MarketSendAttempt {
  readonly id: string;
  readonly purpose: "APPROVAL" | "TRANSACTION";
  readonly digest: string;
  readonly snapshotBlock: number;
  readonly walletRequested: boolean;
  readonly expectedRevision: string;
  readonly rejectionReason?: "USER_REJECTED" | "WALLET_NOT_REQUESTED";
}

export function marketTransactionDigest(transaction: {
  readonly chainId: number | undefined;
  readonly from: string;
  readonly to: string;
  readonly value: bigint;
  readonly input: Hex;
}): string {
  if (transaction.chainId !== 1) throw new Error("MARKET_REVIEW_MISMATCH");
  // Match the independently implemented backend reviewed-transaction digest.
  return sha256(
    stringToHex(
      JSON.stringify({
        chain_id: 1,
        from: getAddress(transaction.from).toLowerCase(),
        to: getAddress(transaction.to).toLowerCase(),
        data: transaction.input.toLowerCase(),
        value: transaction.value.toString(),
      })
    )
  ).slice(2);
}

export function createMarketSendAttempt(
  transaction: ApiMarketTransaction | ApiMarketBatchTransaction,
  snapshotBlock: number | undefined,
  expectedRevision = ""
): MarketSendAttempt {
  if (
    snapshotBlock === undefined ||
    !Number.isSafeInteger(snapshotBlock) ||
    snapshotBlock < 0 ||
    !isHex(transaction.data, { strict: true })
  )
    throw new Error("MARKET_REVIEW_MISMATCH");
  return {
    id: crypto.randomUUID(),
    purpose: transaction.purpose.startsWith("APPROVE_")
      ? "APPROVAL"
      : "TRANSACTION",
    digest: marketTransactionDigest({
      chainId: transaction.chain_id,
      from: transaction.sender,
      to: transaction.to,
      value: BigInt(transaction.value),
      input: transaction.data,
    }),
    snapshotBlock,
    walletRequested: false,
    expectedRevision,
  };
}

export function isMarketSendAttempt(
  value: unknown
): value is MarketSendAttempt {
  if (value === null || typeof value !== "object") return false;
  const fields = value as Record<string, unknown>;
  return (
    typeof fields["id"] === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      fields["id"]
    ) &&
    (fields["purpose"] === "APPROVAL" || fields["purpose"] === "TRANSACTION") &&
    typeof fields["digest"] === "string" &&
    /^[0-9a-f]{64}$/.test(fields["digest"]) &&
    typeof fields["snapshotBlock"] === "number" &&
    Number.isSafeInteger(fields["snapshotBlock"]) &&
    fields["snapshotBlock"] >= 0 &&
    typeof fields["walletRequested"] === "boolean" &&
    typeof fields["expectedRevision"] === "string" &&
    [undefined, "USER_REJECTED", "WALLET_NOT_REQUESTED"].includes(
      fields["rejectionReason"] as string | undefined
    )
  );
}

interface ForwardingFailure {
  readonly code?: unknown;
  readonly reason?: unknown;
  readonly transactionHash?: unknown;
}

/** 6529 Desktop's details of a forwarded transaction's failure, if any. */
function forwardingFailure(error: unknown): ForwardingFailure | null {
  let current = error;
  for (let depth = 0; depth < 8; depth++) {
    if (current === null || typeof current !== "object") return null;
    if ("desktopForwarding" in current) {
      const detail = current.desktopForwarding;
      return typeof detail === "object" && detail !== null ? detail : {};
    }
    current = "cause" in current ? current.cause : undefined;
  }
  return null;
}

/**
 * Refusals before the browser page had the request: the app's connector
 * (`app-refused`) or 6529 Desktop before it opened the page. The wallet was
 * never asked.
 */
const NEVER_ASKED_CODES: ReadonlySet<unknown> = new Set([
  "refused",
  "invalid",
  "unsupported",
  "busy",
  "wrong-chain",
]);
const NEVER_ASKED_NOT_SIGNED_IN: ReadonlySet<unknown> = new Set([
  "app-refused",
  "no-session",
  "not-active-address",
]);
/** The page itself said no before any wallet prompt: decline, wrong account, refused view. */
const ANSWERED_IN_BROWSER = "answered-in-browser";

function neverAsked(failure: ForwardingFailure): boolean {
  if (failure.code === "not-signed-in")
    return NEVER_ASKED_NOT_SIGNED_IN.has(failure.reason);
  if (failure.code === "failed") return failure.reason === "browser-not-opened";
  return (
    NEVER_ASKED_CODES.has(failure.code) &&
    failure.reason !== ANSWERED_IN_BROWSER
  );
}

/**
 * Whether a forwarded send's failure proves nothing was sent: a refusal
 * before the browser page had it, or the page's own answer before any
 * wallet prompt could send (its decline, a wrong account, its refused
 * view; the page offers no decline while a transaction's prompt is open or
 * after a wallet error). Cancelled, expired, signed out, failed and
 * unverified stay unknown: the browser may still send.
 */
function forwardedNotSent(failure: ForwardingFailure): boolean {
  if (neverAsked(failure)) return true;
  return (
    failure.reason === ANSWERED_IN_BROWSER &&
    ["rejected", "wrong-account", "refused", "invalid", "unsupported"].includes(
      failure.code as string
    )
  );
}

/** Whether an error is a 6529 Desktop forwarded send's failure. */
export function isForwardedSendFailure(error: unknown): boolean {
  return forwardingFailure(error) !== null;
}

/** Whether a forwarded send was refused before the wallet could be asked (`WALLET_NOT_REQUESTED`). */
export function isForwardedSendNeverAsked(error: unknown): boolean {
  const forwarded = forwardingFailure(error);
  return forwarded !== null && neverAsked(forwarded);
}

/**
 * Only the wallet's explicit EIP-1193 user rejection proves no send
 * occurred; through 6529 Desktop, only the answers `forwardedNotSent`
 * names do.
 */
export function isMarketSendRejected(error: unknown): boolean {
  const forwarded = forwardingFailure(error);
  if (forwarded !== null) return forwardedNotSent(forwarded);
  let current = error;
  for (let depth = 0; depth < 8; depth++) {
    if (current === null || typeof current !== "object") return false;
    if ("code" in current && current.code === 4001) return true;
    current = "cause" in current ? current.cause : undefined;
  }
  return false;
}

/** The hash a browser wallet reported for a forwarded send that 6529 Desktop could not confirm. */
export function forwardedTransactionHash(error: unknown): Hex | undefined {
  const forwarded = forwardingFailure(error);
  // Only a hash 6529 Desktop could not see yet; a mismatch names another
  // transaction, which is shown to the user and never kept as this send's.
  if (forwarded?.code !== "unverified") return undefined;
  const hash = forwarded.transactionHash;
  return typeof hash === "string" &&
    isHex(hash, { strict: true }) &&
    hash.length === 66
    ? hash
    : undefined;
}
