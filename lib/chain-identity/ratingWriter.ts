import { keccak256, stringToHex, type Hex } from "viem";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { draftExpiresAt } from "./chainTx";
import {
  ratingPending,
  trackSubmittedRating,
  finishRatingWait,
} from "@/lib/chain-waves/inBlockWatch";
import type { Config } from "wagmi";
import { identityHoldsMoney } from "./feePayer";
import { chainGateway, type ChainDraft, type ChainTxStatus } from "./gateway";
import {
  RATING_MATTER,
  ratingSet,
  type ChainActor,
  type RatingMatter,
} from "./identityOps";
import {
  ChainOperationError,
  draftOperation,
  inNonceTurn,
  submitAndAwait,
  withNonceRedraft,
  type ChainSigner,
} from "./operation";
import {
  notRated,
  readRatingAllowance,
  withinAllowance,
  type ChainRatingTarget,
} from "./ratings";
import { usableSessionKey } from "./session";
import { withinSessionFeeCap } from "./sessionFeeCap";
import { readIdentityBalance, readRating } from "./state";
import { sessionSigner, walletSigner } from "./signers";

/**
 * Writes a REP or NIC rating. The rating writer hook loads this file with
 * the first rating, so the profile pages carry only the reads (ratings.ts).
 */

/**
 * Refuses a rating before any wallet prompt when nothing can pay its fee.
 * While identities hold money, the identity pays: its balance must cover
 * the most the fee can be. After that, the draft names the payer (what is
 * left on the identity, else the signing wallet); a draft that names none
 * says no balance can pay. While the rule version is unknown the chain
 * decides.
 */
async function checkRatingPayer(
  rater: Hex,
  draft: ChainDraft,
  ruleVersion: number | null,
  signal?: AbortSignal
): Promise<void> {
  const holdsMoney = identityHoldsMoney(ruleVersion);
  if (holdsMoney === false && draft.feePayer === null) {
    throw notRated("Not enough $fake6529 to pay the fee.", "FEE_UNCOVERED");
  }
  if (holdsMoney !== true) {
    return;
  }
  const { currencyAsset } = await chainGateway.getOps(signal);
  const balance = await readIdentityBalance(rater, currencyAsset, signal);
  if (balance < BigInt(draft.fee.maxFee)) {
    throw notRated(
      "Your identity doesn't have enough $fake6529 for this rating's fee.",
      "IDENTITY_FEE_SHORT"
    );
  }
}

/**
 * Where a rating is on its way to a block: the wallet is asked (never for
 * this browser's key), it is signed and being sent, then the gateway took it
 * and it waits for a block.
 */
export type ChainRatingStage = "wallet" | "sending" | "waiting";

/** A rating sent, and its status once a block holds it. */
interface RatingSent {
  readonly draft: ChainDraft;
  readonly status: ChainTxStatus;
}

/**
 * The follower of writes a block took, loaded with the first rating sent
 * so the profile pages don't carry it; null when it doesn't load, and the
 * rating isn't followed (it is in all the same).
 */
async function loadFollower() {
  try {
    return await import("@/lib/chain-waves/followWrite");
  } catch {
    return null;
  }
}

/**
 * Sets the connected wallet's identity's REP or NIC rating of `target` to
 * `value`. This browser's session key signs when it has one for the
 * identity and the fee is within its cap; otherwise the wallet signs, and
 * above the cap `onWalletFee` hears the fee first, so the page can say it.
 * Refuses before anything is signed when the rating is the rater's own or
 * goes past its TDH.
 *
 * Resolves once a block holds the rating with its result OK: the rating is
 * done, and its block is final in a few minutes. The next rating's
 * allowance and version are read at the head. Pages refresh now and follow
 * the result through finality. A refusal before finality can still change.
 */
async function writeChainRatingOnce(
  config: Config,
  raterWallet: Hex,
  input: {
    readonly matter: RatingMatter;
    readonly target: ChainRatingTarget;
    readonly category: string | null;
    readonly value: bigint;
    /** Called with the fee before the wallet signs in place of the key. */
    readonly onWalletFee?: ((maxFee: bigint) => void) | undefined;
    /** Hears each step the rating reaches. */
    readonly onStage?: ((stage: ChainRatingStage) => void) | undefined;
    /** The chain's rule version, or null when it couldn't be read. */
    readonly ruleVersion: number | null;
  },
  signal?: AbortSignal
): Promise<void> {
  const allowance = await readRatingAllowance(raterWallet, input, signal);
  if (allowance.rater.toLowerCase() === allowance.target.toLowerCase()) {
    throw notRated("You can't rate your own identity.", "SELF_RATING");
  }
  if (!withinAllowance(allowance, input.value)) {
    throw notRated(
      `That is more ${input.matter} than your TDH lets you give.`,
      "OVER_RATING_BUDGET"
    );
  }
  // One independently versioned rating per rater, target, matter and
  // category. A change of amount also needs the previous write's version.
  const category =
    input.matter === "REP" && input.category
      ? repCategoryId(input.category)
      : (("0x" + "00".repeat(32)) as Hex);
  const scope =
    "rating:" +
    keccak256(
      stringToHex(
        [allowance.rater, allowance.target, input.matter, category]
          .join(":")
          .toLowerCase()
      )
    );
  const ensureAvailable = () => {
    if (ratingPending(scope)) {
      throw new ChainOperationError(
        "timeout",
        "A rating is pending.",
        "RATING_PENDING"
      );
    }
  };
  ensureAvailable();
  // Separate profile NIC from REP so a held nonce in one cannot stall
  // the other. Lane 7 is an everyday rating lane. Settlements can also
  // use 7, but have the zero principal and thus a different nonce namespace.
  const operationFor = (actor: ChainActor) => {
    const operation = ratingSet(allowance.rater, actor, {
      matter: input.matter,
      target: allowance.target,
      category: input.category,
      value: input.value,
      priorVersion: allowance.version,
    });
    if (input.matter === "REP") return operation;
    return { ...operation, request: { ...operation.request, nonceLane: 7 } };
  };
  // Followed with the rater's wallet, so the site's notices tell the rater
  // when its block isn't kept or a final block refuses it, and named as
  // "Your change": its type alone would read as wave REP. 6529.io's REP and
  // NIC refresh waits for its block to be final too.
  const about = { wallet: raterWallet, write: null };
  /** Checks who pays, signs and submits a draft, then waits for its block. */
  const send = async (
    draft: ChainDraft,
    signer: ChainSigner,
    endTurn: () => void,
    beforeSign?: () => void
  ): Promise<RatingSent> => {
    await checkRatingPayer(allowance.rater, draft, input.ruleVersion, signal);
    ensureAvailable();
    const current = await readRating(
      allowance.rater,
      RATING_MATTER[input.matter],
      allowance.target,
      category,
      signal
    );
    if ((current?.updatedHeight ?? 0) !== allowance.version) {
      throw notRated("The rating changed before signing.", "STALE_VERSION");
    }
    ensureAvailable();
    beforeSign?.();
    if (signer.keyType === 1) {
      input.onStage?.("wallet");
    }
    const sig = await signer.sign(draft);
    ensureAvailable();
    input.onStage?.("sending");
    try {
      const status = await submitAndAwait(
        draft,
        [{ role: 0, keyType: signer.keyType, sig }],
        signal,
        "included",
        (accepted, unanswered) => {
          const expiry = draftExpiresAt(draft);
          if ((accepted || unanswered) && expiry !== null) {
            trackSubmittedRating(draft.txId, expiry, scope, raterWallet);
          }
          endTurn();
          if (accepted) {
            input.onStage?.("waiting");
          }
        }
      );
      finishRatingWait(draft.txId, true);
      return { draft, status };
    } catch (error) {
      finishRatingWait(
        draft.txId,
        error instanceof ChainOperationError && error.reason === "failed"
      );
      await (await loadFollower())?.followRefusedNotFinal(error, about);
      throw error;
    }
  };
  // Each draft is made, signed and submitted in turn with the other writes
  // in its nonce namespace (nonceTurn.ts).
  const key = await usableSessionKey(allowance.rater);
  let sent: RatingSent | null = null;
  if (key !== null) {
    const operation = operationFor({
      kind: "session",
      keyId: key.keyId,
      grantId: key.grantId,
    });
    sent = await inNonceTurn(operation.request, async (endTurn) => {
      const draft = await draftOperation(
        operation.request,
        operation.primaryType,
        signal
      );
      // Above the key's cap the wallet signs a draft of its own.
      return withinSessionFeeCap(draft)
        ? send(draft, sessionSigner(key), endTurn)
        : null;
    });
  }
  if (sent === null) {
    const operation = operationFor({ kind: "wallet", address: raterWallet });
    sent = await inNonceTurn(operation.request, async (endTurn) => {
      const draft = await draftOperation(
        operation.request,
        operation.primaryType,
        signal
      );
      return send(
        draft,
        walletSigner(config, raterWallet),
        endTurn,
        key === null
          ? undefined
          : () => input.onWalletFee?.(BigInt(draft.fee.maxFee))
      );
    });
  }
  await (await loadFollower())?.followWrite(sent.draft, sent.status, about);
}

/**
 * Sets a REP or NIC rating (`writeChainRatingOnce`). When the chain refuses
 * the nonce this browser asked for because another device or tab went
 * first, the rating is read, drafted and signed once more.
 */
export function writeChainRating(
  ...args: Parameters<typeof writeChainRatingOnce>
): Promise<void> {
  return withNonceRedraft(() => writeChainRatingOnce(...args));
}
