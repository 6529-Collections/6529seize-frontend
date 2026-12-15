import type { Hex } from "viem";
import type { Config } from "wagmi";

import {
  chainGateway,
  type ChainDraft,
  type ChainDraftRequest,
} from "@/lib/chain-identity/gateway";
import {
  draftAskingNonce,
  keepDraftFacts,
  submitSigned,
} from "@/lib/chain-identity/operation";
import { walletSigner } from "@/lib/chain-identity/signers";

import { refuseBeforeDraft } from "./askRefusal";
import {
  checkedDraft,
  NOT_YET_PROBLEM,
  type CheckedDraft,
} from "./checkedDraft";
import { assertChecked, notYet } from "./checkedRegistry";
import type { DraftAsk, DraftCheckContext } from "./draftAsk";
import type { Cover } from "./reads";
import { notOpenYet, SIGNED_OPS } from "./signedOps";

/**
 * The path a transfer or a claim takes, as the 6529 validator app's takes
 * it: a probe draft for the fee the page shows before Sign; at Sign a new
 * draft, checked whole against what the page asked and showed; the wallet
 * signs the page's own frozen copy; the gateway gets it. Nothing is sent
 * before the wallet signs.
 */

/** What the page shows for the fee, from a draft of the same change. */
interface DraftFee {
  /** The fee at the head's fees for the work it may use: "about". */
  readonly about: bigint;
  /** The limit the wallet signs: "at most". */
  readonly most: bigint;
  readonly maxWork: bigint;
}

const whole = (value: unknown): bigint | null =>
  typeof value === "string" && /^\d{1,39}$/.test(value) ? BigInt(value) : null;

export function draftFee(draft: ChainDraft): DraftFee | null {
  const about = whole(draft.fee.worst);
  const most = whole(draft.fee.maxFee);
  const maxWork = whole(draft.fee.maxWork);
  return about === null || most === null || maxWork === null
    ? null
    : { about, most, maxWork };
}

/** Whether the draft says this allowance pays its fee. */
function sponsorPays(draft: ChainDraft, cover: Cover): boolean {
  const payer = draft.feePayer as
    | { readonly kind?: unknown; readonly allowanceId?: unknown }
    | null
    | undefined;
  return (
    payer?.kind === "sponsor" &&
    typeof payer.allowanceId === "string" &&
    payer.allowanceId.toLowerCase() === cover.allowanceId
  );
}

/** The case of a variant body `ask`'s form is, for its draft request. */
const variantOf = (ask: DraftAsk): { readonly variantCase?: number } => {
  const { variantCase } = SIGNED_OPS[ask.opType].codec;
  return variantCase === undefined ? {} : { variantCase };
};

/**
 * The draft request for `ask`, named as the chain names its operation: a
 * form of a variant body by the operation's name, with its case where the
 * form is one (signedOps.ts). Entry 0's member key and the request's own
 * lists of signers go as the ask gives them: a list left out is left out,
 * since the node lists the signers itself where the chain lets it. Only
 * an ask `refuseBeforeDraft` lets through is sent.
 */
export const draftRequest = (ask: DraftAsk): ChainDraftRequest =>
  ({
    opType: SIGNED_OPS[ask.opType].codec.name,
    opVersion: ask.opVersion,
    ...variantOf(ask),
    principal: ask.principal,
    keyType: 1,
    signer: ask.signer,
    nonceLane: ask.nonceLane,
    body: ask.body,
    ...(ask.feeMode === 1 ? { feeMode: 1, sponsorRef: ask.sponsorRef } : {}),
    ...(ask.nonce === undefined ? {} : { nonce: ask.nonce }),
    ...(ask.member === undefined ? {} : { member: ask.member }),
    ...(ask.cosigners === undefined ? {} : { cosigners: ask.cosigners }),
    ...(ask.mergeSources === undefined
      ? {}
      : { mergeSources: ask.mergeSources }),
  }) as ChainDraftRequest;

export type Drafter = (
  request: ChainDraftRequest,
  signal?: AbortSignal
) => Promise<ChainDraft>;

/** A fee quote: the figures and, where one is tried, whether the sponsorship pays. */
export interface Quote extends DraftFee {
  readonly cover: Cover | null;
}

/**
 * The probe: drafts `ask` with the sponsorship when there is one, and
 * only says it pays when the draft says so; a refused sponsorship falls
 * back to the wallet's own fee. Refusals of the change itself are thrown,
 * and an ask the page won't sign is refused before it is drafted.
 */
export async function quote(
  makeAsk: (cover: Cover | null) => DraftAsk,
  cover: Cover | null,
  signal?: AbortSignal,
  draft: Drafter = chainGateway.draft
): Promise<Quote> {
  // Each ask is refused on its own before any draft, the sponsored one
  // outside the fallback below, so the fallback can't swallow its refusal.
  const ownAsk = makeAsk(null);
  refuseBeforeDraft(ownAsk);
  if (cover !== null) {
    const coveredAsk = makeAsk(cover);
    refuseBeforeDraft(coveredAsk);
    try {
      const sponsored = await draft(draftRequest(coveredAsk), signal);
      const fee = draftFee(sponsored);
      if (fee !== null && sponsorPays(sponsored, cover)) {
        return { ...fee, cover };
      }
    } catch (error) {
      if (signal?.aborted === true) {
        throw error;
      }
      // A sponsorship that doesn't take this change: the wallet pays.
    }
  }
  const own = await draft(draftRequest(ownAsk), signal);
  const fee = draftFee(own);
  if (fee === null) {
    throw new Error("The draft carried no fee.");
  }
  return { ...fee, cover: null };
}

/**
 * Drafts `ask` again at Sign and checks it whole. Unless the ask keeps a
 * nonce, the draft asks for the one after this browser's last write from the
 * wallet, as the site's other writes do (`draftAskingNonce`). An ask the
 * page won't sign is refused before it is drafted, and so is an operation
 * the chain opens at a later rule version than `ctx` has, in words that say
 * the 6529 Network doesn't take it yet (`notYet`).
 */
export async function draftChecked(
  ask: DraftAsk,
  ctx: DraftCheckContext,
  signal?: AbortSignal,
  draft: Drafter = chainGateway.draft
): Promise<CheckedDraft> {
  refuseBeforeDraft(ask);
  if (notOpenYet(ask.opType, ctx.ruleVersion)) {
    throw notYet(NOT_YET_PROBLEM);
  }
  const { draft: made, asked } = await draftAskingNonce(
    draftRequest(ask),
    draft,
    signal
  );
  const checked = checkedDraft(
    made,
    asked.nonce === undefined ? ask : { ...ask, nonce: asked.nonce },
    ctx
  );
  // The wallet signs the checked copy, and the submit checks its nonce.
  keepDraftFacts(made, checked.draft);
  return checked;
}

/**
 * The wallet signs the page's checked copy and the gateway gets it; a
 * draft checkedDraft didn't return is refused before the wallet opens. The
 * record is kept before the submit so a page closed while it sends still
 * finds the transaction. Its nonce is kept for the next write from the
 * wallet (`submitSigned`).
 */
export async function signAndSubmit(
  config: Config,
  wallet: Hex,
  checked: CheckedDraft,
  beforeSubmit: (checked: CheckedDraft) => void,
  signal?: AbortSignal
): Promise<Hex> {
  assertChecked(checked);
  const sig = await walletSigner(config, wallet).sign(checked.draft);
  beforeSubmit(checked);
  await submitSigned(checked.draft, [{ role: 0, keyType: 1, sig }], signal);
  return checked.txId;
}
