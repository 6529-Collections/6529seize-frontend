import { hashTypedData, type Hex } from "viem";
import { publicEnv } from "@/config/env";
import {
  chainGateway,
  ChainGatewayError,
  type ChainDraft,
  type ChainDraftRequest,
  type ChainSignatureEntry,
  type ChainTxStatus,
  type ChainTypedData,
} from "./gateway";
import {
  forgetSent,
  keepSentFrom,
  rememberSent,
  sentIn,
  takenAfter,
} from "./nonceRecord";
import { inNonceTurn } from "./nonceTurn";
import { pinnedTypes, type PinnedTypes } from "./typedDataTypes";

/**
 * One operation on the 6529 Network: the gateway drafts it, this file checks
 * the draft says what was asked, the wallet or the session key signs it, the
 * gateway relays it, and the result is read back once it is final.
 */

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const SECP256K1_N =
  0xfffffffffffffffffffffffffffffffebaae6dc5c63e1aaa5c56d1d7f6b49ee1n;
const HALF_N = SECP256K1_N >> 1n;
const POLL_MS = 3_000;
const POLL_LIMIT = 60;

export class ChainOperationError extends Error {
  constructor(
    readonly reason:
      | "draft_mismatch"
      | "signer_mismatch"
      | "rejected"
      | "failed"
      | "timeout"
      | "stated"
      | "fee_above_cap",
    message: string,
    /** The chain's result name when it refused the change, e.g. STALE_VERSION. */
    readonly resultName: string | null = null,
    /** Values for the plain sentence the page shows for this error. */
    readonly values: Readonly<Record<string, string>> = {},
    /**
     * For a refusal in a block: the chain's answer (with `final` when the
     * node says whether that block is final) and the draft refused.
     */
    readonly context: {
      readonly status?: ChainTxStatus | undefined;
      readonly draft?: ChainDraft | undefined;
    } = {}
  ) {
    super(message);
    this.name = "ChainOperationError";
  }
}

/** A block refused it, and the node says that block isn't final yet. */
export const isRefusedNotFinal = (error: unknown): boolean =>
  error instanceof ChainOperationError &&
  error.reason === "failed" &&
  error.context.status?.final === false;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isZeroLike = (value: unknown): boolean => {
  if (value === null || value === undefined || value === "" || value === 0) {
    return true;
  }
  if (typeof value === "string") {
    return value === "0" || /^0x0*$/i.test(value);
  }
  if (typeof value === "bigint") {
    return value === 0n;
  }
  return Array.isArray(value) && value.length === 0;
};

const canonical = (value: unknown): string => {
  if (typeof value === "bigint" || typeof value === "number") {
    return BigInt(value).toString();
  }
  if (typeof value === "string") {
    return value.startsWith("0x") ? value.toLowerCase() : value;
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return JSON.stringify(value);
};

/** Whether `actual` carries `expected`: null in `expected` means zero. */
function sameValue(expected: unknown, actual: unknown): boolean {
  if (expected === null || expected === undefined) {
    return isZeroLike(actual);
  }
  if (Array.isArray(expected)) {
    return (
      Array.isArray(actual) &&
      actual.length === expected.length &&
      expected.every((item, index) => sameValue(item, actual[index]))
    );
  }
  if (isRecord(expected)) {
    return (
      isRecord(actual) &&
      Object.entries(expected).every(([name, item]) =>
        sameValue(item, actual[name])
      )
    );
  }
  return canonical(expected) === canonical(actual);
}

const INT_TYPE = /^u?int\d*$/;

/** The typed data's message with every integer as a bigint, as viem hashes it. */
function messageForHashing(
  types: PinnedTypes,
  typeName: string,
  value: unknown
): unknown {
  if (typeName.endsWith("[]")) {
    const item = typeName.slice(0, -2);
    return Array.isArray(value)
      ? value.map((entry) => messageForHashing(types, item, entry))
      : value;
  }
  if (INT_TYPE.test(typeName)) {
    return typeof value === "string" || typeof value === "number"
      ? BigInt(value)
      : value;
  }
  const fields = types[typeName];
  if (fields && isRecord(value)) {
    return Object.fromEntries(
      fields.map(({ name, type }) => [
        name,
        messageForHashing(types, type, value[name]),
      ])
    );
  }
  return value;
}

const typesFor = (primaryType: string): PinnedTypes => {
  const types = pinnedTypes(primaryType);
  if (types === null) {
    throw new ChainOperationError(
      "draft_mismatch",
      "This site doesn't sign that kind of change."
    );
  }
  return types;
};

/**
 * The typed data as viem's signers and hashers take it, with this site's
 * pinned types for the operation: the gateway's own `types` are never used.
 */
export function typedDataForSigning(typedData: ChainTypedData) {
  const types = typesFor(typedData.primaryType);
  return {
    // The salt as lower-case hex: the same bytes and digest whatever case the
    // gateway wrote, and the exact text 6529 Desktop's allow-list pins.
    domain: {
      ...typedData.domain,
      salt: typedData.domain.salt.toLowerCase() as Hex,
    },
    types,
    primaryType: typedData.primaryType,
    message: messageForHashing(
      types,
      typedData.primaryType,
      typedData.message
    ) as Record<string, unknown>,
  };
}

/** The EIP-712 digest of the draft's message under the pinned types. */
export function digestOf(typedData: ChainTypedData): Hex {
  return hashTypedData(typedDataForSigning(typedData));
}

const digestMatches = (draft: ChainDraft): boolean => {
  try {
    return digestOf(draft.typedData) === draft.txId.toLowerCase();
  } catch {
    return false;
  }
};

/** The network the build expects drafts for, when it names one. */
export const expectedNetworkId = (): string | null => {
  const value = publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID?.trim().toLowerCase();
  return value === undefined || value === "" ? null : value;
};

/**
 * Throws unless the draft is the operation that was asked for: its body,
 * principal and key, and a txId equal to the digest of what will be signed.
 */
export function verifyDraft(
  draft: ChainDraft,
  request: ChainDraftRequest,
  primaryType: string
): void {
  const { typedData } = draft;
  const header = isRecord(typedData.message["header"])
    ? typedData.message["header"]
    : {};
  const expectedKeyType = request.keyType ?? 1;
  const walletKeyId =
    request.signer === undefined
      ? null
      : `0x${request.signer.slice(2).toLowerCase().padStart(64, "0")}`;
  const network = expectedNetworkId();
  const checks = [
    typedData.primaryType === primaryType,
    typedData.domain.name === "6529 Network",
    typedData.domain.version === "1",
    network === null || typedData.domain.salt.toLowerCase() === network,
    // The fee shown before signing is the fee the signature allows.
    canonical(header["maxFee"]) === draft.fee.maxFee,
    // The work limit signed is the gateway's (the bound plus its margin),
    // never one this site set or lowered: below it the chain fails the
    // change and still takes the fee.
    canonical(header["maxWork"]) === draft.fee.maxWork,
    // This site never offers a tip. With one, the block could take the whole
    // maxFee; without, what the change doesn't use comes back.
    canonical(header["tipPerRU"] ?? 0) === "0",
    sameValue(request.body, typedData.message["body"]),
    sameValue(request.principal ?? ZERO_WORD, header["principal"]),
    canonical(header["keyType"]) === String(expectedKeyType),
    canonical(header["nonceLane"] ?? 0) === String(request.nonceLane ?? 0),
    // A nonce asked for is the nonce signed.
    request.nonce === undefined || canonical(header["nonce"]) === request.nonce,
    expectedKeyType === 2
      ? sameValue(request.keyId, header["keyId"]) &&
        sameValue(request.authRef, header["authRef"])
      : walletKeyId === null || sameValue(walletKeyId, header["keyId"]),
    digestMatches(draft),
  ];
  if (checks.some((ok) => !ok)) {
    throw new ChainOperationError(
      "draft_mismatch",
      "The gateway's draft doesn't match this change. Nothing was signed."
    );
  }
}

/**
 * A wallet signature as the chain takes it: 65 bytes `r || s || v`, v 27 or
 * 28, s in the lower half of the curve order.
 */
export function normalizeWalletSignature(signature: Hex): Hex {
  const hex = signature.slice(2);
  if (hex.length !== 130) {
    throw new ChainOperationError(
      "rejected",
      "The wallet returned a signature the 6529 Network can't use.",
      "BAD_WALLET_SIGNATURE"
    );
  }
  const r = hex.slice(0, 64);
  let s = BigInt(`0x${hex.slice(64, 128)}`);
  let v = Number.parseInt(hex.slice(128, 130), 16);
  if (v < 27) {
    v += 27;
  }
  if (s > HALF_N) {
    s = SECP256K1_N - s;
    v = v === 27 ? 28 : 27;
  }
  return `0x${r}${s.toString(16).padStart(64, "0")}${v.toString(16)}`;
}

export interface ChainSigner {
  /** keyType 1 (a wallet) or 2 (this browser's session key). */
  readonly keyType: 1 | 2;
  /** Signs the draft; the digest is already checked against its txId. */
  readonly sign: (draft: ChainDraft) => Promise<Hex>;
}

/** The drafts made with a nonce asked for, by the request they asked with. */
const askedNonce = new WeakMap<ChainDraft, ChainDraftRequest>();

/** When each draft was asked for, before its nonce was chosen. */
const draftedAt = new WeakMap<ChainDraft, number>();

/**
 * How long after the gateway took a write a read can still miss it: the
 * read can reach a backend the write hasn't reached yet.
 */
const SEEN_WITHIN_MS = 5_000;

const sleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new ChainOperationError("timeout", "Stopped waiting."));
      },
      { once: true }
    );
  });

/** Where the gateway has a sent transaction. */
type Whereabouts = "block" | "held" | "gone";

/**
 * Whether a block holds the transaction (with any result), the pool holds
 * it, or the gateway knows it nowhere. A 404 is read once more before it
 * counts, since the next read can reach another backend. A read that fails
 * says nothing, so the transaction counts as held.
 */
async function whereabouts(
  txId: Hex,
  signal?: AbortSignal,
  reads = 2
): Promise<Whereabouts> {
  try {
    for (let read = 0; read < reads; read += 1) {
      const status = await chainGateway.getTx(txId, signal);
      if (status !== null) {
        return status.status === "pending" ? "held" : "block";
      }
    }
    return "gone";
  } catch {
    return "held";
  }
}

/**
 * `whereabouts` for a write this browser sent. When the gateway took it
 * less than 5 s ago and the reads find it nowhere, it waits until those 5 s
 * are over and reads once more. That read decides.
 */
async function sentWhereabouts(
  sent: { readonly txId: Hex; readonly sentAt: number | null },
  signal?: AbortSignal
): Promise<Whereabouts> {
  const where = await whereabouts(sent.txId, signal);
  const wait =
    sent.sentAt === null ? 0 : sent.sentAt + SEEN_WITHIN_MS - Date.now();
  if (where !== "gone" || wait <= 0) {
    return where;
  }
  await sleep(wait, signal);
  return whereabouts(sent.txId, signal, 1);
}

/**
 * The nonce to ask for in the request's namespace, from what this browser
 * sent there (nonceRecord.ts), or null to let the gateway pick.
 * - The newest sent transaction is read first. Once a block holds it, the
 *   draft takes the nonce after it, and the older ones are dropped.
 * - While it is held, the older ones are read in turn, down to one a block
 *   holds. The lowest nonce the gateway knows nowhere is a gap the later
 *   ones wait behind: the draft takes that nonce and fills it.
 * - With no gap, the draft takes the nonce after the highest.
 * - When the gateway knows none of them, the record is dropped and the
 *   gateway picks.
 * A write the gateway took less than 5 s ago is read once more when those
 * 5 s are over before it counts as gone (`sentWhereabouts`).
 */
async function nextNonce(
  request: ChainDraftRequest,
  signal?: AbortSignal
): Promise<bigint | null> {
  const sent = sentIn(request);
  const highest = sent[0];
  if (highest === undefined) {
    return null;
  }
  let gap: bigint | null = null;
  let known = false;
  for (const entry of sent) {
    const where = await sentWhereabouts(entry, signal);
    if (where === "gone") {
      gap = entry.nonce;
      continue;
    }
    known = true;
    if (where === "block") {
      keepSentFrom(request, entry.nonce);
      break;
    }
  }
  if (!known) {
    forgetSent(request);
    return null;
  }
  return gap ?? highest.nonce + 1n;
}

/** Drafts a request, as the gateway's /v1/draft does. */
export type ChainDrafter = (
  request: ChainDraftRequest,
  signal?: AbortSignal
) => Promise<ChainDraft>;

/**
 * Drafts `request` with `drafter`, asking for the nonce `nextNonce` gives
 * unless the request names one. Returns the draft and the request it was
 * drafted for.
 */
export async function draftAskingNonce(
  request: ChainDraftRequest,
  drafter: ChainDrafter,
  signal?: AbortSignal
): Promise<{ readonly draft: ChainDraft; readonly asked: ChainDraftRequest }> {
  const startedAt = Date.now();
  const nonce =
    request.nonce === undefined ? await nextNonce(request, signal) : null;
  const asked =
    nonce === null ? request : { ...request, nonce: nonce.toString() };
  const draft = await drafter(asked, signal);
  draftedAt.set(draft, startedAt);
  if (asked.nonce !== undefined) {
    askedNonce.set(draft, asked);
  }
  return { draft, asked };
}

/**
 * Carries what `draftAskingNonce` knows of a draft to a checked copy of it,
 * for a page that signs and submits the copy.
 */
export function keepDraftFacts(original: ChainDraft, copy: ChainDraft): void {
  const asked = askedNonce.get(original);
  if (asked !== undefined) {
    askedNonce.set(copy, asked);
  }
  const at = draftedAt.get(original);
  if (at !== undefined) {
    draftedAt.set(copy, at);
  }
}

/**
 * Drafts and checks an operation, ready for its signatures. While a write
 * this browser sent in the same namespace may still be waiting, the draft
 * takes the nonce after it, or the one it left open (`nextNonce`).
 */
export async function draftOperation(
  request: ChainDraftRequest,
  primaryType: string,
  signal?: AbortSignal
): Promise<ChainDraft> {
  const { draft, asked } = await draftAskingNonce(
    request,
    (ask, aborted) => chainGateway.draft(ask, aborted),
    signal
  );
  verifyDraft(draft, asked, primaryType);
  return draft;
}

/** "0x0301 NONCE": the namespace's next nonce is past the one signed. */
const isNonceGone = (error: unknown): error is ChainGatewayError =>
  error instanceof ChainGatewayError &&
  error.code === "inadmissible" &&
  /\b0x0301\b/i.test(error.message);

/**
 * The chain refused a nonce this browser asked for (0x0301 NONCE), or
 * another write from this browser took the draft's nonce before its submit:
 * another device or tab went first. The writers that read what they change
 * again before they sign draft once more (`withNonceRedraft`). Elsewhere the
 * page says another change went first, and Try again reads it all again.
 * The message is that sentence, for the pages that show a refusal's own
 * words.
 */
export class ChainNonceGoneError extends ChainOperationError {
  constructor(draft: ChainDraft) {
    super(
      "rejected",
      "Another change from this wallet went first. Try again.",
      "NONCE",
      {},
      { draft }
    );
    this.name = "ChainNonceGoneError";
  }
}

/**
 * Runs `write` once more when the chain refused the nonce this browser
 * asked for. Only for a write that reads what it changes again and whose
 * signer does nothing but sign: the second run mustn't build on the first
 * run's reads, or repeat what its signature set off. The record's nonces up
 * to the refused one are gone by then, so the second draft takes the
 * gateway's nonce, or the one after a write still held above it.
 */
export async function withNonceRedraft<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (!(error instanceof ChainNonceGoneError)) {
      throw error;
    }
    return write();
  }
}

/**
 * How long a write waits: until its block is final, or until a block holds
 * it with its result known (votes and ratings, which a later write replaces).
 */
export type ChainWait = "final" | "included";

/**
 * Waits until the operation is final (or, with `until` "included", until a
 * block holds it), and throws when the chain refused it. A read that fails
 * (a network blip, a busy gateway) is tried again: the change may still land.
 */
export async function awaitFinal(
  txId: Hex,
  signal?: AbortSignal,
  limit: number = POLL_LIMIT,
  until: ChainWait = "final"
): Promise<ChainTxStatus> {
  for (let attempt = 0; attempt < limit; attempt += 1) {
    let status: ChainTxStatus | null = null;
    try {
      status = await chainGateway.getTx(txId, signal);
    } catch (error) {
      if (!(error instanceof ChainGatewayError) || signal?.aborted === true) {
        throw error;
      }
    }
    if (status?.status === "failed") {
      const name = status.result?.name ?? "an unknown reason";
      throw new ChainOperationError(
        "failed",
        `The 6529 Network refused this change: ${name}.`,
        status.result?.name ?? null,
        {},
        { status }
      );
    }
    if (
      status?.status === "final" ||
      (until === "included" && status?.status === "in_block")
    ) {
      return status;
    }
    await sleep(POLL_MS, signal);
  }
  if (until === "included") {
    throw new ChainOperationError(
      "timeout",
      "The change was sent but isn't in a block yet. Check again in a few minutes.",
      "NOT_IN_BLOCK"
    );
  }
  throw new ChainOperationError(
    "timeout",
    "The change was sent but isn't final yet. Check again in a few minutes."
  );
}

/** Polls for a change whose submit got no answer, for about half a minute. */
const UNANSWERED_POLLS = 10;

/** Whether a submit that failed may still have reached the gateway. */
const mayHaveArrived = (error: unknown, signal?: AbortSignal): boolean =>
  error instanceof ChainGatewayError &&
  (error.status === 0 || error.status >= 502) &&
  signal?.aborted !== true;

/**
 * Hands signed entries to the gateway. The draft's nonce is kept for the
 * next draft in its namespace once the gateway takes it, or when it may
 * have (no answer). A refusal of a nonce this browser asked for (0x0301)
 * drops the record's nonces up to the refused one. Throws what the gateway
 * threw.
 *
 * A draft whose nonce another write from this browser took after the draft
 * was asked for isn't submitted: the two would contest the nonce and
 * neither would go in. It ends with `ChainNonceGoneError` instead.
 */
export async function submitSigned(
  draft: ChainDraft,
  signatures: readonly ChainSignatureEntry[],
  signal?: AbortSignal
): Promise<void> {
  const since = draftedAt.get(draft);
  if (since !== undefined && takenAfter(draft, since)) {
    throw new ChainNonceGoneError(draft);
  }
  try {
    await chainGateway.submit(draft.unsigned, signatures, signal);
  } catch (error) {
    const asked = askedNonce.get(draft);
    if (mayHaveArrived(error, signal)) {
      // The next draft goes after it until a read says the gateway doesn't
      // know it.
      rememberSent(draft, false);
    } else if (asked?.nonce !== undefined && isNonceGone(error)) {
      // The chain is past the refused nonce. The writes this browser sent
      // above it stay known.
      keepSentFrom(asked, BigInt(asked.nonce) + 1n);
    }
    throw error;
  }
  rememberSent(draft, true);
}

/**
 * Submits signed entries and waits until the change is final, or with
 * `until` "included" until a block holds it. `onSubmitted` hears that the
 * submit has answered, before the wait. When the submit itself gets no
 * answer, the change may still have been taken: the page looks for it
 * before it says anything, and never calls it unsent.
 */
export async function submitAndAwait(
  draft: ChainDraft,
  signatures: readonly ChainSignatureEntry[],
  signal?: AbortSignal,
  until: ChainWait = "final",
  onSubmitted?: () => void
): Promise<ChainTxStatus> {
  let answered = true;
  try {
    await submitSigned(draft, signatures, signal);
  } catch (error) {
    if (!mayHaveArrived(error, signal)) {
      throw askedNonce.has(draft) && isNonceGone(error)
        ? new ChainNonceGoneError(draft)
        : error;
    }
    answered = false;
  } finally {
    onSubmitted?.();
  }
  if (answered) {
    return withDraft(draft, () =>
      awaitFinal(draft.txId, signal, POLL_LIMIT, until)
    );
  }
  try {
    return await withDraft(draft, () =>
      awaitFinal(draft.txId, signal, UNANSWERED_POLLS, until)
    );
  } catch (waited) {
    if (waited instanceof ChainOperationError && waited.reason === "timeout") {
      throw new ChainOperationError(
        "timeout",
        "The 6529 Network may not have the change. Wait a few minutes and check before you try again.",
        "UNCONFIRMED"
      );
    }
    throw waited;
  }
}

/** A refusal from a block, with the draft it refused. */
async function withDraft<T>(
  draft: ChainDraft,
  wait: () => Promise<T>
): Promise<T> {
  try {
    return await wait();
  } catch (error) {
    if (error instanceof ChainOperationError && error.reason === "failed") {
      throw new ChainOperationError(
        error.reason,
        error.message,
        error.resultName,
        error.values,
        { ...error.context, draft }
      );
    }
    throw error;
  }
}

/**
 * The whole path for an operation with one signature: draft, check, sign
 * and submit, in turn with this browser's other writes in its nonce
 * namespace (nonceTurn.ts), then wait until final. Returns the draft (its
 * txId names the objects the operation creates) and the final status.
 */
export async function runOperation(
  request: ChainDraftRequest,
  primaryType: string,
  signer: ChainSigner,
  signal?: AbortSignal,
  until: ChainWait = "final"
): Promise<{ readonly draft: ChainDraft; readonly status: ChainTxStatus }> {
  return inNonceTurn(request, async (endTurn) => {
    const draft = await draftOperation(request, primaryType, signal);
    const sig = await signer.sign(draft);
    const status = await submitAndAwait(
      draft,
      [{ role: 0, keyType: signer.keyType, sig }],
      signal,
      until,
      endTurn
    );
    return { draft, status };
  });
}
