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
 * it, and re-reads the page after each move (`onMove`).
 */
export default function ChainFollowedStatus({
  txId,
  onMove,
}: {
  readonly txId: Hex;
  readonly onMove: () => void;
}) {
  const [state, setState] = useState<ChainActionState>({
    kind: "done",
    final: false,
  });
  const onMoveRef = useRef(onMove);
  useEffect(() => {
    onMoveRef.current = onMove;
  }, [onMove]);

  useEffect(() => {
    let closed = false;
    let stop: (() => void) | undefined;
    const key = txId.toLowerCase();
    setState({ kind: "done", final: false });
    const follow = async () => {
      const [{ writeOutcome }, { subscribeInBlock }] = await Promise.all([
        import("@/lib/chain-waves/followWrite"),
        import("@/lib/chain-waves/inBlockWatch"),
      ]);
      if (closed) {
        return;
      }
      stop = subscribeInBlock((record) => {
        if (record.txId.toLowerCase() === key && !closed) {
          setState(stateOf(record));
          onMoveRef.current();
        }
      });
      // Final when it returned, or once final with no move said here.
      if ((await writeOutcome(txId)) === "final" && !closed) {
        setState({ kind: "done", final: true });
      }
    };
    follow().catch(() => undefined);
    return () => {
      closed = true;
      stop?.();
    };
  }, [txId]);

  return <ChainActionStatus state={state} onConfirm={noop} onCancel={noop} />;
}
