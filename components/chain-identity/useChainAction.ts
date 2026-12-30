"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import {
  draftFeePayer,
  type ChainDraftPayer,
} from "@/lib/chain-identity/feePayer";
import { isFinalStatus } from "@/lib/chain-identity/chainTx";
import type { ChainDraft, ChainTxStatus } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  submitAndAwait,
  type ChainSigner,
} from "@/lib/chain-identity/operation";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

/** Who pays the fee: the identity's balance or the signing wallet's. */
export type ChainFeePayer = "identity" | "wallet";

export type ChainActionState =
  | { readonly kind: "idle" }
  | { readonly kind: "preparing" }
  | {
      readonly kind: "confirm";
      readonly maxFee: bigint;
      readonly payer: ChainFeePayer;
      /** Who the draft says pays, when the gateway says. */
      readonly draftPayer: ChainDraftPayer | null;
      readonly keyType: 1 | 2;
      /**
       * The draft the person confirms: what the check before signing shows
       * of it (what it does, the fee, what the wallet will show).
       */
      readonly draft: ChainDraft;
    }
  | { readonly kind: "signingDocument" }
  | { readonly kind: "signing" }
  | { readonly kind: "sending" }
  | { readonly kind: "held" }
  /**
   * A block holds the change with its result OK: done. `final` once that
   * block is final; until then the page says it is final in a few minutes.
   */
  | { readonly kind: "done"; readonly final: boolean }
  /**
   * The block that held the change wasn't kept. `lapsed`: its time to go
   * into another block has passed, and 6529.io can't tell whether a final
   * block took it after all; otherwise it waits for a later block.
   */
  | { readonly kind: "unkept"; readonly lapsed: boolean }
  /**
   * Followed no more before it ended, after a block not final refused it:
   * 6529.io can't tell whether a later block took it after all.
   */
  | { readonly kind: "unfollowed" }
  | { readonly kind: "failed"; readonly error: unknown };

/** How a change a block took ended, for the work that waits for it. */
type ChainActionOutcome = "final" | "failed";

interface PreparedChainAction {
  readonly draft: ChainDraft;
  readonly signer: ChainSigner;
  readonly payer: ChainFeePayer;
  /**
   * What happens with the signature. Default: submit it alone and wait
   * until a block holds the change. A join holds the first signature
   * instead (and resolves with nothing), or relays the last one and
   * resolves with the status that put it in a block.
   */
  readonly submit?: (
    draft: ChainDraft,
    signature: Hex
  ) => Promise<ChainTxStatus | void>;
  /** Runs once a block holds the change, before the action reads as done. */
  readonly afterIncluded?: (draft: ChainDraft) => Promise<void> | void;
  /**
   * Runs in the background once the change's block is final ("final"), or
   * once a final block refused it ("failed"), after the action read as
   * done; also after the page has moved on. It doesn't run for a change
   * that stops being followed without an end (its block not kept and its
   * time passed), nor for one this browser couldn't follow.
   */
  readonly afterFinal?: (
    draft: ChainDraft,
    outcome: ChainActionOutcome
  ) => Promise<void> | void;
  /** The signature was held for another wallet's: the action ends "held". */
  readonly held?: boolean;
}

const isStatus = (value: unknown): value is ChainTxStatus =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Partial<ChainTxStatus>).status === "string";

/**
 * The status of a refusal in a block the node says isn't final, when
 * `error` carries one: the refusal may not stand. A page that words the
 * refusal its own way ("stated") keeps the status beside its words.
 */
function refusedNotFinalStatus(error: unknown): ChainTxStatus | null {
  const status =
    error instanceof ChainOperationError ? error.context.status : undefined;
  return status?.status === "failed" && status.final === false ? status : null;
}

/** A refusal read from a followed record, as the page words a refusal. */
const refusalOf = (record: InBlockRecord, final: boolean) =>
  new ChainOperationError(
    "failed",
    `The 6529 Network refused this change: ${
      record.resultName ?? "an unknown reason"
    }.`,
    record.resultName,
    {},
    final ? {} : { status: { status: "failed", final: false } }
  );

/**
 * Whether a change in this state may still go in: in a block not final,
 * waiting for another block, or refused in a block not final. Sending it
 * again then could make a second one.
 */
export const mayStillGoIn = (state: ChainActionState): boolean =>
  (state.kind === "done" && !state.final) ||
  (state.kind === "unkept" && !state.lapsed) ||
  (state.kind === "failed" && refusedNotFinalStatus(state.error) !== null);

/**
 * Where a change stands once it is followed no more without an end while it
 * may still go in (`last`: the last move heard, null when none came after a
 * refusal in a block not final). Its block not kept: still that, now past
 * waiting. A refusal not final: only that it isn't followed any more. The
 * page can't tell either way, so it asks for a reload, and offers the
 * change again.
 */
export const followedNoMore = (
  last: ChainActionState | null
): ChainActionState =>
  last?.kind === "unkept"
    ? { kind: "unkept", lapsed: true }
    : { kind: "unfollowed" };

/** What the action shows for where a followed change stands now. */
export function stateOf(record: InBlockRecord): ChainActionState {
  switch (record.phase) {
    case "in_block":
      // A refusal in a block not final isn't done, nor certain yet.
      return record.resultName === null
        ? { kind: "done", final: false }
        : { kind: "failed", error: refusalOf(record, false) };
    case "final":
      return { kind: "done", final: true };
    case "failed":
      return { kind: "failed", error: refusalOf(record, true) };
    case "waiting":
      return { kind: "unkept", lapsed: false };
    case "lapsed":
      return { kind: "unkept", lapsed: true };
  }
}

/** What following a change needs of the hook that sent it. */
interface FollowContext {
  /** Whether the page is still on the step that sent the change. */
  readonly onStep: () => boolean;
  readonly mounted: () => boolean;
  readonly update: (next: ChainActionState) => void;
  /** Keeps how to stop hearing moves; null stops hearing them now. */
  readonly setStop: (stop: (() => void) | null) => void;
  readonly onDone: (draft: ChainDraft, final: boolean) => void;
  readonly onMove: () => void;
  /** The wallet the site's notices tell of each move. */
  readonly wallet: Hex | null;
}

/**
 * Follows a change a block took (or refused in a block not final) until
 * its block is final: the page shows each move while it is still on the
 * step that sent it and re-reads its data, and `afterFinal` runs at the
 * end whatever the page does. `done`: the page already said it is done. A
 * refusal in a block not final that doesn't stand (a block takes the
 * change after all) is done from then: `afterIncluded` and `onDone` run at
 * that point. Best effort: the change is in.
 */
async function followAction(
  action: PreparedChainAction,
  status: ChainTxStatus,
  done: boolean,
  context: FollowContext
): Promise<void> {
  const txId = action.draft.txId.toLowerCase();
  let said = done;
  // The last move heard, and whether the change came as a refusal in a
  // block not final with no move since.
  const seen: { last: ChainActionState | null; refusedOnWay: boolean } = {
    last: null,
    refusedOnWay: !done,
  };
  const sayDone = async (final: boolean) => {
    if (said) {
      return;
    }
    said = true;
    await action.afterIncluded?.(action.draft);
    if (context.mounted() && context.onStep()) {
      context.onDone(action.draft, final);
    }
  };
  try {
    const [{ followWrite, writeOutcome }, { subscribeInBlock }] =
      await Promise.all([
        import("@/lib/chain-waves/followWrite"),
        import("@/lib/chain-waves/inBlockWatch"),
      ]);
    if (context.mounted() && context.onStep()) {
      context.setStop(
        subscribeInBlock((record) => {
          if (record.txId.toLowerCase() !== txId || !context.onStep()) {
            return;
          }
          const next = stateOf(record);
          seen.last = next;
          seen.refusedOnWay = false;
          context.update(next);
          if (next.kind === "done") {
            sayDone(next.final).catch(() => undefined);
          }
          // What the page read at inclusion may no longer stand.
          context.onMove();
        })
      );
    }
    // Named "Your change" in the site's notices, for its wallet.
    await followWrite(action.draft, status, {
      wallet: context.wallet,
      write: null,
    });
    const outcome = await writeOutcome(action.draft.txId);
    if (context.onStep()) {
      context.setStop(null);
      // Final when it returned: no move said so.
      if (outcome === "final") {
        context.update({ kind: "done", final: true });
      }
      // Followed no more without an end while it may still go in (its
      // block not kept, or a refusal not final): the page can't tell where
      // it stands, so it asks for a reload, and offers the change again.
      const { last } = seen;
      const unsettled =
        seen.refusedOnWay ||
        (last !== null &&
          ((last.kind === "unkept" && !last.lapsed) ||
            (last.kind === "failed" &&
              refusedNotFinalStatus(last.error) !== null)));
      if (outcome === null && unsettled) {
        context.update(followedNoMore(last));
      }
    }
    if (outcome === "final") {
      await sayDone(true);
    }
    if (outcome === "final" || outcome === "failed") {
      await action.afterFinal?.(action.draft, outcome);
    }
  } catch (error) {
    console.warn(
      `A change a block holds isn't followed until final (${txId}): ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
}

/**
 * What a section shows of its action once it handed the change to the
 * page (`handedOff`): nothing after the change is in, since the page shows
 * where it stands; every step before as usual.
 */
export const shownBeforeHandOff = (
  state: ChainActionState,
  handedOff: boolean
): ChainActionState =>
  handedOff &&
  (state.kind === "done" ||
    state.kind === "unkept" ||
    state.kind === "unfollowed" ||
    state.kind === "failed")
    ? { kind: "idle" }
    : state;

/**
 * One change on the 6529 Network, step by step: prepare (draft and check),
 * show the fee, sign, wait until a block holds it. The transaction is never
 * signed before the person has seen its fee and confirmed. A profile save
 * also has its document signed while it is prepared, right after the
 * person clicks save; `prepare` reports that step so the page can say so.
 *
 * The change reads as done once a block holds it with its result OK, with
 * a note that it is final in a few minutes, as wallets show a transaction.
 * The pages read the 6529 Network at its head, which has the change from
 * then on. Only what needs the final block waits for it, in the background:
 * the note's move to plain done, and `afterFinal`. The change is followed
 * in this browser until then (inBlockWatch.ts), so the page says so when
 * its block isn't kept, and re-reads its data on each move (`onMove`).
 * With `wallet`, the site's notices tell that wallet of each move once the
 * page is gone. A refusal is never done; one in a block the node says
 * isn't final carries no fee sentence until that block is final.
 *
 * `onDone` gets the change's draft once it is done, and whether its block
 * is final already.
 */
export function useChainAction(
  onDone?: (draft: ChainDraft, final: boolean) => void,
  options: {
    /** Re-reads the page's data after each move of a followed change. */
    readonly onMove?: (() => void) | undefined;
    /** The wallet the changes are signed for. */
    readonly wallet?: Hex | null | undefined;
  } = {}
) {
  const [state, setState] = useState<ChainActionState>({ kind: "idle" });
  const prepared = useRef<PreparedChainAction | null>(null);
  const mounted = useRef(true);
  const onDoneRef = useRef(onDone);
  const onMoveRef = useRef(options.onMove);
  const walletRef = useRef(options.wallet);
  /** Counts the person's steps: a change followed shows only while its own. */
  const step = useRef(0);
  const stopFollowing = useRef<(() => void) | null>(null);

  useEffect(() => {
    onDoneRef.current = onDone;
    onMoveRef.current = options.onMove;
    walletRef.current = options.wallet;
  }, [onDone, options.onMove, options.wallet]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      stopFollowing.current?.();
      stopFollowing.current = null;
    };
  }, []);

  const update = useCallback((next: ChainActionState) => {
    if (mounted.current) {
      setState(next);
    }
  }, []);

  /** A new step: what an earlier change's follower says shows no more. */
  const nextStep = useCallback(() => {
    step.current += 1;
    stopFollowing.current?.();
    stopFollowing.current = null;
  }, []);

  /** Follows a change a block took: see `followAction`. */
  const follow = useCallback(
    (action: PreparedChainAction, status: ChainTxStatus, done: boolean) => {
      const mine = step.current;
      void followAction(action, status, done, {
        onStep: () => step.current === mine,
        mounted: () => mounted.current,
        update,
        setStop: (stop) => {
          // Null stops hearing the moves now.
          if (stop === null) {
            stopFollowing.current?.();
          }
          stopFollowing.current = stop;
        },
        onDone: (draft, final) => onDoneRef.current?.(draft, final),
        onMove: () => onMoveRef.current?.(),
        wallet: walletRef.current ?? null,
      });
    },
    [update]
  );

  const prepare = useCallback(
    /** `make` gives null when there turns out to be nothing to sign. */
    async (
      make: (progress: {
        readonly walletPrompt: () => void;
        readonly preparing: () => void;
      }) => Promise<PreparedChainAction | null>
    ) => {
      nextStep();
      prepared.current = null;
      update({ kind: "preparing" });
      try {
        const action = await make({
          walletPrompt: () => update({ kind: "signingDocument" }),
          preparing: () => update({ kind: "preparing" }),
        });
        if (action === null) {
          update({ kind: "idle" });
          return;
        }
        prepared.current = action;
        update({
          kind: "confirm",
          maxFee: BigInt(action.draft.fee.maxFee),
          payer: action.payer,
          draftPayer: draftFeePayer(action.draft),
          keyType: action.signer.keyType,
          draft: action.draft,
        });
      } catch (error) {
        update({ kind: "failed", error });
      }
    },
    [nextStep, update]
  );

  const confirm = useCallback(async () => {
    const action = prepared.current;
    if (!action) {
      return;
    }
    nextStep();
    prepared.current = null;
    update({ kind: "signing" });
    try {
      const sig = await action.signer.sign(action.draft);
      update({ kind: "sending" });
      // Done once a block holds it: see the comment above the hook.
      const status = action.submit
        ? await action.submit(action.draft, sig)
        : await submitAndAwait(
            action.draft,
            [{ role: 0, keyType: action.signer.keyType, sig }],
            undefined,
            "included"
          );
      await action.afterIncluded?.(action.draft);
      const final = isStatus(status) && isFinalStatus(status);
      update(action.held === true ? { kind: "held" } : { kind: "done", final });
      onDoneRef.current?.(action.draft, final);
      if (action.held !== true && isStatus(status)) {
        follow(action, status, true);
      }
    } catch (error) {
      update({ kind: "failed", error });
      // Followed until its block is final: the refusal may not stand.
      const refused = refusedNotFinalStatus(error);
      if (refused !== null) {
        follow(action, refused, false);
      }
    }
  }, [follow, nextStep, update]);

  const cancel = useCallback(() => {
    nextStep();
    prepared.current = null;
    update({ kind: "idle" });
  }, [nextStep, update]);

  // Busy too while a sent change may still go in: its block wasn't kept and
  // it waits for another, or a block not final refused it. Sending it again
  // then could make a second one.
  const busy =
    state.kind === "preparing" ||
    state.kind === "signingDocument" ||
    state.kind === "signing" ||
    state.kind === "sending" ||
    (state.kind === "unkept" && !state.lapsed) ||
    (state.kind === "failed" && refusedNotFinalStatus(state.error) !== null);

  return { state, prepare, confirm, cancel, busy } as const;
}
