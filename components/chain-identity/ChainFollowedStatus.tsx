"use client";

import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import ChainActionStatus from "./ChainActionStatus";
import { stateOf, type ChainActionState } from "./useChainAction";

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
}: {
  readonly txId: Hex;
  /** Its block was final already when the page heard of it. */
  readonly final?: boolean | undefined;
  readonly onMove: () => void;
}) {
  const [state, setState] = useState<ChainActionState>({
    kind: "done",
    final,
  });
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    const live = { open: true };
    // Read through a call: the page can leave while a read is awaited.
    const isOpen = () => live.open;
    let stop: (() => void) | undefined;
    const key = txId.toLowerCase();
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
          setState(stateOf(record));
          onMoveRef.current();
        }
      });
      // Final when it returned, or once final with no move said here.
      const outcome = await writeOutcome(txId);
      if (outcome === "final" && isOpen()) {
        setState({ kind: "done", final: true });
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
