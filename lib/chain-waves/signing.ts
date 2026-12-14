import type { Hex } from "viem";
import type { Config } from "wagmi";
import {
  ChainGatewayError,
  WRITE_READINESS_TIMEOUT_MS,
  chainGateway,
  type ChainDraft,
  type ChainIdentity,
} from "@/lib/chain-identity/gateway";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  draftOperation,
  inNonceTurn,
  runOperation,
  submitAndAwait,
  type ChainSigner,
  type ChainWait,
} from "@/lib/chain-identity/operation";
import {
  sessionKeyCanSign,
  usableSessionKey,
} from "@/lib/chain-identity/session";
import { withinSessionFeeCap } from "@/lib/chain-identity/sessionFeeCap";
import { sessionSigner, walletSigner } from "@/lib/chain-identity/signers";
import { followRefusedNotFinal, followWrite } from "./followWrite";
import type { InBlockAbout } from "./inBlock";
import type { ChainOperationRequest } from "./ops";

/** Who signs a write: the actor the draft names and the signer it uses. */
export interface ChainSigning {
  readonly actor: ChainActor;
  readonly signer: ChainSigner;
  /**
   * When this browser's session key signs: the wallet, which signs instead
   * when the fee is above the key's cap (`sessionFeeCap`).
   */
  readonly walletInstead?: ChainSigning | undefined;
}

/** A wallet bound to no identity on the 6529 Network: nothing was signed. */
class NoChainIdentityError extends ChainOperationError {
  constructor() {
    super("rejected", "This wallet has no identity on the 6529 Network yet.");
  }
}

/** The identity a wallet is bound to, or a message saying it has none. */
export async function identityOfWallet(
  wallet: Hex,
  signal?: AbortSignal
): Promise<ChainIdentity> {
  const identity = await chainGateway.getIdentityByWallet(wallet, signal);
  if (!identity) {
    throw new NoChainIdentityError();
  }
  return identity;
}

/** Whether a write stopped because the wallet has no identity yet. */
export const isNoChainIdentity = (error: unknown): boolean =>
  error instanceof NoChainIdentityError;

/**
 * The connected wallet signs (every rule version 7 write but votes, ballots
 * and REP). Entries and their withdrawal use it.
 * @api
 */
export const walletSigning = (config: Config, wallet: Hex): ChainSigning => ({
  actor: { kind: "wallet", address: wallet },
  signer: walletSigner(config, wallet),
});

/** This browser's session key when its grant covers `opType`, else the wallet. */
export async function sessionOrWalletSigning(
  config: Config,
  wallet: Hex,
  principalId: Hex,
  opType: number
): Promise<ChainSigning> {
  const key = await usableSessionKey(principalId);
  if (key && sessionKeyCanSign(key, opType)) {
    return {
      actor: { kind: "session", keyId: key.keyId, grantId: key.grantId },
      signer: sessionSigner(key),
      walletInstead: walletSigning(config, wallet),
    };
  }
  return walletSigning(config, wallet);
}

/** The wallet a write is signed for: its own, or the session key's wallet. */
function walletOf(signing: ChainSigning): Hex | null {
  if (signing.actor.kind === "wallet") {
    return signing.actor.address;
  }
  const instead = signing.walletInstead?.actor;
  return instead?.kind === "wallet" ? instead.address : null;
}

/**
 * How long a writer's readiness check stands for runChainWrite's backstop:
 * the seconds from a writer's check to its draft when no wallet prompt
 * comes between them.
 */
const READY_STANDS_MS = 10_000;
/**
 * When the gateway last said it was ready, on the page's steady clock
 * (performance.now), which a change to the computer's clock doesn't move.
 */
let readyAt = Number.NEGATIVE_INFINITY;
/** The readiness reads started, and the latest whose answer counts. */
let readsStarted = 0;
let latestCounted = 0;

/**
 * Holds a write while the gateway says it isn't ready: its head is behind
 * the chain, so its reads are old, a draft would build on old state, and a
 * write could wait minutes for a block or never get one. Each waves writer
 * calls it first, before its own reads, the author's consent and any
 * signature, so a held write has asked the wallet for nothing. A status
 * that can't be read holds the write as well: the gateway's own 503 or 502
 * when no node answers it, no answer within 10 s, or no answer at all.
 * Its sentence says the 6529 Network can't be reached, not that it is
 * catching up, and a 429 says it is busy.
 * `signed`: the write arrives with something the author already signed,
 * such as a drop the composer had signed, or it runs again after the chain
 * refused the nonce of a draft already signed (withNonceRedraft), so the
 * hold says nothing was sent.
 */
export async function assertGatewayReady(
  signal?: AbortSignal,
  options: { readonly signed?: boolean } = {}
): Promise<void> {
  await holdUnlessReady(signal, options.signed === true);
}

async function holdUnlessReady(
  signal: AbortSignal | undefined,
  beforeSend: boolean
): Promise<void> {
  const read = ++readsStarted;
  let ready: boolean | undefined;
  let unread: HeldCause | null = null;
  try {
    ready = (
      await chainGateway.getReadiness(signal, WRITE_READINESS_TIMEOUT_MS)
    )?.ready;
  } catch (error) {
    if (signal?.aborted === true) {
      throw error;
    }
    unread =
      error instanceof ChainGatewayError && error.status === 429
        ? "busy"
        : "unreachable";
  }
  // An answer to an older read that comes after a newer one's answer
  // decides only its own write: the newer answer sets the window.
  const counts = read > latestCounted;
  if (counts) {
    latestCounted = read;
  }
  if (unread !== null || ready === false) {
    if (counts) {
      readyAt = Number.NEGATIVE_INFINITY;
    }
    throw heldError(unread ?? "catching_up", beforeSend);
  }
  if (counts) {
    readyAt = performance.now();
  }
}

/** Why a write was held: the node's own answer, or no usable answer. */
type HeldCause = "catching_up" | "unreachable" | "busy";

const HELD_CAUSE: Readonly<Record<HeldCause, string>> = {
  catching_up: "The 6529 Network connection is catching up",
  unreachable: "The 6529 Network can't be reached right now",
  busy: "The 6529 Network is busy right now",
};

/**
 * The hold's error. Held at the backstop, or after the composer's own
 * signature, a write may carry something the author signed: only the
 * write itself is certainly unsent.
 */
function heldError(cause: HeldCause, beforeSend: boolean): ChainOperationError {
  return new ChainOperationError(
    "not_ready",
    `${HELD_CAUSE[cause]}, so nothing was ${beforeSend ? "sent" : "signed"}.`,
    null,
    {
      ...(beforeSend ? { held: "before_send" } : {}),
      ...(cause === "catching_up" ? {} : { cause }),
    }
  );
}

/**
 * runChainWrite's backstop, for a writer that didn't check first: reads
 * again unless a check passed within READY_STANDS_MS.
 */
async function backstopReady(signal: AbortSignal | undefined): Promise<void> {
  if (performance.now() - readyAt < READY_STANDS_MS) {
    return;
  }
  await holdUnlessReady(signal, true);
}

/**
 * Drafts, checks, signs and sends one write, and waits as `until` says:
 * "included" until a block holds it with its result known (every waves
 * write), or "final". Its writer has checked that the gateway is ready
 * (assertGatewayReady); this checks again unless that check is seconds old
 * (backstopReady). Returns the draft, whose txId names the objects the
 * write creates; a write a block took is followed until its block is final
 * (inBlockWatch.ts). The session key signs only a fee within its cap; above
 * it the wallet signs a draft of its own, and `onWalletFee` hears that
 * draft's fee just before the wallet is asked. `about` says what the
 * write is about on 6529.io, for the pages that show it until final, and
 * the record keeps the wallet it is signed for, whose pages alone show it. A
 * refusal in a block the node says isn't final is followed too, its fee
 * not yet certain, and thrown as before.
 */
export async function runChainWrite(
  build: (actor: ChainActor) => ChainOperationRequest,
  signing: ChainSigning,
  until: ChainWait,
  signal?: AbortSignal,
  onWalletFee?: (maxFee: bigint) => void,
  about: InBlockAbout = {}
): Promise<ChainDraft> {
  await backstopReady(signal);
  const signed: InBlockAbout = { ...about, wallet: walletOf(signing) };
  try {
    return await runChainWriteOnce(build, signing, until, {
      signal,
      onWalletFee,
      about: signed,
    });
  } catch (error) {
    await followRefusedNotFinal(error, signed);
    throw error;
  }
}

/** How one write runs, beside what it is and who signs it. */
interface WriteRun {
  readonly signal: AbortSignal | undefined;
  readonly onWalletFee: ((maxFee: bigint) => void) | undefined;
  readonly about: InBlockAbout;
}

async function runChainWriteOnce(
  build: (actor: ChainActor) => ChainOperationRequest,
  signing: ChainSigning,
  until: ChainWait,
  { signal, onWalletFee, about }: WriteRun
): Promise<ChainDraft> {
  const wallet = signing.walletInstead;
  if (wallet === undefined) {
    const operation = build(signing.actor);
    const { draft, status } = await runOperation(
      operation.request,
      operation.primaryType,
      signing.signer,
      signal,
      until
    );
    return followWrite(draft, status, about);
  }
  const operation = build(signing.actor);
  // In turn with the key's other writes, from the draft to the submit's
  // answer (nonceTurn.ts).
  const sent = await inNonceTurn(operation.request, async (endTurn) => {
    const keyDraft = await draftOperation(
      operation.request,
      operation.primaryType,
      signal
    );
    if (!withinSessionFeeCap(keyDraft)) {
      return null;
    }
    const sig = await signing.signer.sign(keyDraft);
    const status = await submitAndAwait(
      keyDraft,
      [{ role: 0, keyType: signing.signer.keyType, sig }],
      signal,
      until,
      endTurn
    );
    return { keyDraft, status };
  });
  if (sent !== null) {
    return followWrite(sent.keyDraft, sent.status, about);
  }
  const saysFee: ChainSigner = {
    keyType: wallet.signer.keyType,
    sign: (draft) => {
      onWalletFee?.(BigInt(draft.fee.maxFee));
      return wallet.signer.sign(draft);
    },
  };
  return runChainWriteOnce(build, { ...wallet, signer: saysFee }, until, {
    signal,
    onWalletFee: undefined,
    about,
  });
}
