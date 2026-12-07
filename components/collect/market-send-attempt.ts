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

/** Only the wallet's explicit EIP-1193 user rejection proves no send occurred. */
/** 6529 Desktop's details of a forwarded transaction's failure, if any. */
function forwardingFailure(
  error: unknown
): { readonly code?: unknown; readonly transactionHash?: unknown } | null {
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
 * 6529 Desktop's answers that mean the browser wallet sent nothing: the
 * browser page's own decline or wrong account, and refusals before the
 * browser was asked at all.
 */
const FORWARDING_NOT_SENT: ReadonlySet<unknown> = new Set([
  "rejected",
  "wrong-account",
  "refused",
  "invalid",
  "unsupported",
  "not-signed-in",
  "busy",
  "wrong-chain",
]);

export function isMarketSendRejected(error: unknown): boolean {
  // Through 6529 Desktop a request cancelled or expired in the app (or one
  // that failed after the browser page had it) may still be sent from the
  // browser, so its outcome stays unknown.
  const forwarded = forwardingFailure(error);
  if (forwarded !== null) return FORWARDING_NOT_SENT.has(forwarded.code);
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
  const hash = forwardingFailure(error)?.transactionHash;
  return typeof hash === "string" &&
    isHex(hash, { strict: true }) &&
    hash.length === 66
    ? hash
    : undefined;
}
