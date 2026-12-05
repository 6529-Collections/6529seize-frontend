import type { Hex } from "viem";
import type { Config } from "wagmi";
import {
  chainGateway,
  type ChainDraft,
  type ChainIdentity,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import {
  ChainOperationError,
  isRefusedNotFinal,
  draftOperation,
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

/** The draft's expiresAt (ms), or null when its header gives none. */
function expiresAtOf(draft: ChainDraft): number | null {
  const header = draft.typedData.message["header"];
  const value =
    typeof header === "object" && header !== null
      ? (header as Readonly<Record<string, unknown>>)["expiresAt"]
      : undefined;
  const ms =
    typeof value === "string" || typeof value === "number"
      ? Number(value)
      : Number.NaN;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
}

/**
 * Follows a write a block took until its block is final; resolves once
 * its record is stored. The follower loads with the first such write, so
 * a page's first load doesn't carry it. Following is best effort: the
 * write is in, so nothing here fails it.
 */
async function followed(
  draft: ChainDraft,
  status: ChainTxStatus,
  about: InBlockAbout = {}
): Promise<ChainDraft> {
  try {
    const expiresAt = expiresAtOf(draft);
    if (expiresAt !== null) {
      const { followInBlock } = await import("./inBlockWatch");
      followInBlock(
        draft.txId,
        draft.typedData.primaryType,
        expiresAt,
        status,
        about
      );
    }
  } catch (error) {
    // An unreadable draft or status, a follower that didn't load, or
    // storage that throws: not followed.
    console.warn(
      `A write a block holds isn't followed until final (${String(
        (draft as ChainDraft | undefined)?.txId
      )}): ${error instanceof Error ? error.message : String(error)}`
    );
  }
  return draft;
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
 * Drafts, checks, signs and sends one write, and waits as `until` says:
 * "included" until a block holds it with its result known (every waves
 * write), or "final". Returns the draft, whose txId names the objects the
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
  const signed: InBlockAbout = { ...about, wallet: walletOf(signing) };
  try {
    return await runChainWriteOnce(build, signing, until, {
      signal,
      onWalletFee,
      about: signed,
    });
  } catch (error) {
    if (
      isRefusedNotFinal(error) &&
      error instanceof ChainOperationError &&
      error.context.draft !== undefined &&
      error.context.status !== undefined
    ) {
      await followed(error.context.draft, error.context.status, signed);
    }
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
    return followed(draft, status, about);
  }
  const operation = build(signing.actor);
  const keyDraft = await draftOperation(
    operation.request,
    operation.primaryType,
    signal
  );
  if (withinSessionFeeCap(keyDraft)) {
    const sig = await signing.signer.sign(keyDraft);
    const status = await submitAndAwait(
      keyDraft,
      [{ role: 0, keyType: signing.signer.keyType, sig }],
      signal,
      until
    );
    return followed(keyDraft, status, about);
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
