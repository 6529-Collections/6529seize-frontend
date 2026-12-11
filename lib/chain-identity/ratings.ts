import type { Hex } from "viem";
import type { Config } from "wagmi";
import { repCategoryId } from "@/lib/chain/codec/ids";
import { identityHoldsMoney } from "./feePayer";
import {
  chainGateway,
  type ChainDraft,
  type ChainIdentity,
  type ChainTxStatus,
} from "./gateway";
import {
  RATING_MATTER,
  ratingSet,
  type ChainActor,
  type RatingMatter,
} from "./identityOps";
import { inNonceTurn } from "./nonceTurn";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
  withNonceRedraft,
  type ChainSigner,
} from "./operation";
import { usableSessionKey } from "./session";
import { withinSessionFeeCap } from "./sessionFeeCap";
import { readIdentityBalance, readRaterSpent, readRating } from "./state";
import { sessionSigner, walletSigner } from "./signers";

/** A 6529.io profile as the chain finds it: by handle, else by its wallets. */
export interface ChainRatingTarget {
  readonly handle?: string | null | undefined;
  readonly wallets?: readonly string[] | undefined;
}

const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;

const isAddress = (value: string): value is Hex =>
  /^0x[0-9a-fA-F]{40}$/.test(value);

const abs = (value: bigint): bigint => (value < 0n ? -value : value);

/**
 * The identity a profile is on the chain: the one holding its handle, as
 * long as it also holds one of the profile's wallets (a handle 6529.io shows
 * may have moved to someone else since), else the identity of its wallets.
 */
export async function findChainIdentity(
  target: ChainRatingTarget,
  signal?: AbortSignal
): Promise<ChainIdentity | null> {
  const wallets = (target.wallets ?? [])
    .filter(isAddress)
    .map((wallet) => wallet.toLowerCase());
  if (target.handle) {
    const byHandle = await chainGateway.getIdentityByHandle(
      target.handle,
      signal
    );
    if (
      byHandle &&
      (wallets.length === 0 ||
        byHandle.wallets.some((wallet) =>
          wallets.includes(wallet.toLowerCase())
        ))
    ) {
      return byHandle;
    }
  }
  for (const wallet of wallets) {
    const byWallet = await chainGateway.getIdentityByWallet(
      wallet as Hex,
      signal
    );
    if (byWallet) {
      return byWallet;
    }
  }
  return null;
}

/** A rater's room to rate one identity in one matter and category. */
interface ChainRatingAllowance {
  readonly rater: Hex;
  readonly target: Hex;
  /** The rater's TDH: the most it can give in this matter. Null: unknown. */
  readonly cap: bigint | null;
  /** What the rater has given in this matter, all targets together. */
  readonly spent: bigint;
  /** What the rater can still give: the cap less what it has given. */
  readonly available: bigint | null;
  /** The rater's current rating of the target here; 0 for none. */
  readonly current: bigint;
  /** The current rating's version, for RATING_SET's priorVersion. */
  readonly version: number;
}

const decimal = (value: string | undefined): bigint | null =>
  value !== undefined && /^\d+$/.test(value) ? BigInt(value) : null;

const notRated = (message: string, resultName: string) =>
  new ChainOperationError("rejected", message, resultName);

/**
 * Reads, at the head, how much the connected wallet's identity can give
 * `target`: its TDH (the identity's `level.tdh`), what it has given in the
 * matter (`RaterBudget.spent`) and its current rating there.
 */
export async function readRatingAllowance(
  raterWallet: Hex,
  input: {
    readonly matter: RatingMatter;
    readonly target: ChainRatingTarget;
    readonly category: string | null;
  },
  signal?: AbortSignal
): Promise<ChainRatingAllowance> {
  const [rater, target] = await Promise.all([
    chainGateway.getIdentityByWallet(raterWallet, signal),
    findChainIdentity(input.target, signal),
  ]);
  if (!rater) {
    throw notRated(
      "This wallet has no identity on the 6529 Network yet. Create one on your identity page.",
      "NO_RATER_IDENTITY"
    );
  }
  if (!target) {
    throw notRated(
      "This profile has no identity on the 6529 Network yet, so it can't be rated there.",
      "NO_TARGET_IDENTITY"
    );
  }
  const matter = RATING_MATTER[input.matter];
  const category =
    input.matter === "REP" && input.category !== null
      ? repCategoryId(input.category)
      : ZERO_WORD;
  const [spent, rating] = await Promise.all([
    readRaterSpent(rater.principalId, matter, signal),
    readRating(rater.principalId, matter, target.principalId, category, signal),
  ]);
  const cap = decimal(rater.level?.tdh);
  let available: bigint | null = null;
  if (cap !== null) {
    available = cap > spent ? cap - spent : 0n;
  }
  return {
    rater: rater.principalId,
    target: target.principalId,
    cap,
    spent,
    available,
    current: rating?.value ?? 0n,
    version: rating?.updatedHeight ?? 0,
  };
}

/**
 * Whether the chain takes `value` as the new rating: what the rater gives
 * after the change stays within its TDH, or the change lowers what it gives.
 */
export function withinAllowance(
  allowance: ChainRatingAllowance,
  value: bigint
): boolean {
  if (allowance.cap === null) {
    return true;
  }
  const after = allowance.spent - abs(allowance.current) + abs(value);
  return after <= allowance.cap || after <= allowance.spent;
}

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
 * allowance and version are read at the head, which has this one. What
 * waits for final is 6529.io's own REP and NIC, whose index reads final
 * blocks: the rating is followed in this browser until then
 * (inBlockWatch.ts), so the pages refresh those once it is final
 * (`scheduleIndexRefresh`). A refusal in a block the node says isn't final
 * is followed too, and thrown with no fee sentence.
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
  const operationFor = (actor: ChainActor) =>
    ratingSet(allowance.rater, actor, {
      matter: input.matter,
      target: allowance.target,
      category: input.category,
      value: input.value,
      priorVersion: allowance.version,
    });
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
    beforeSign?.();
    const sig = await signer.sign(draft);
    try {
      const status = await submitAndAwait(
        draft,
        [{ role: 0, keyType: signer.keyType, sig }],
        signal,
        "included",
        endTurn
      );
      return { draft, status };
    } catch (error) {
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
