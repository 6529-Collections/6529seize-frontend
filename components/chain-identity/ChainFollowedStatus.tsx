"use client";

import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import ChainActionStatus from "./ChainActionStatus";
import {
  followedNoMore,
  mayStillGoIn,
  stateOf,
  type ChainActionState,
} from "./useChainAction";

const noop = () => undefined;

/**
 * Where a change a block took stands, shown by the page itself: for
 * creating an identity and joining one, whose own sections go once the
 * identity reads at the head, so their own lines go with them. It follows
 * the change until its block is final ("Done. Final in a few minutes.",
 * then "Done."), says when its block isn't kept or a final block refuses
 * it, and re-reads the page after each move (`onMove`). The page keys it
 * by `txId`, so another change starts it afresh.
 */
export default function ChainFollowedStatus({
  txId,
  final = false,
  onMove,
  onState,
}: {
  readonly txId: Hex;
  /** Its block was final already when the page heard of it. */
  readonly final?: boolean | undefined;
  readonly onMove: () => void;
  /** Hears where the change stands, on each move. */
  readonly onState?: ((state: ChainActionState) => void) | undefined;
}) {
  const [state, setState] = useState<ChainActionState>({
    kind: "done",
    final,
  });
  const onMoveRef = useRef(onMove);
  const onStateRef = useRef(onState);
  useEffect(() => {
    onMoveRef.current = onMove;
    onStateRef.current = onState;
  }, [onMove, onState]);

  useEffect(() => {
    const live = { open: true };
    // Read through a call: the page can leave while a read is awaited.
    const isOpen = () => live.open;
    let stop: (() => void) | undefined;
    const key = txId.toLowerCase();
    // The line and the page hear each move together.
    const last: { state: ChainActionState | null } = { state: null };
    const show = (next: ChainActionState) => {
      last.state = next;
      setState(next);
      onStateRef.current?.(next);
    };
    const follow = async () => {
      const [{ writeOutcome }, { subscribeInBlock }] = await Promise.all([
        import("@/lib/chain-waves/followWrite"),
        import("@/lib/chain-waves/inBlockWatch"),
      ]);
      if (!isOpen()) {
        return;
      }
      stop = subscribeInBlock((record) => {
        if (record.txId.toLowerCase() === key && isOpen()) {
          show(stateOf(record));
          onMoveRef.current();
        }
      });
      // Final when it returned, or once final with no move said here.
      const outcome = await writeOutcome(txId);
      if (outcome === "final" && isOpen()) {
        show({ kind: "done", final: true });
      }
      // Followed no more without an end while it may still go in: the page
      // can't tell, so it asks for a reload and offers create and join again.
      // A change in a block stays done: it may be final already. After a
      // leave, create and join then stay held until the page is reloaded,
      // which fails safe.
      const waiting = last.state;
      if (
        outcome === null &&
        isOpen() &&
        waiting !== null &&
        waiting.kind !== "done" &&
        mayStillGoIn(waiting)
      ) {
        show(followedNoMore(waiting));
      }
    };
    follow().catch(() => undefined);
    return () => {
      live.open = false;
      stop?.();
    };
  }, [txId]);

  return <ChainActionStatus state={state} onConfirm={noop} onCancel={noop} />;
}
