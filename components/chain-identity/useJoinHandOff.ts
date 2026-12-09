"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { findChange, joinChangeId } from "@/lib/chain-identity/controlChanges";
import {
  chainGateway,
  type ChainIdentityControl,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import type { RelayOperation } from "@/lib/chain-identity/relay";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

/** How often a hand-off waiting for a read at its block's height reads. */
const HAND_OFF_POLL_MS = 15_000;

/**
 * What the join's last own move means for handing it over: a block took
 * it, its block is final, it may still go in (its block wasn't kept, or a
 * block not final refused it), or it ended (its time to go into another
 * block passed, or a final block refused it).
 */
type JoinMove = "taken" | "final" | "mayGoIn" | "ended";

function joinMoveOf(record: InBlockRecord): JoinMove {
  switch (record.phase) {
    case "in_block":
      return record.resultName === null ? "taken" : "mayGoIn";
    case "final":
      return "final";
    case "waiting":
      return "mayGoIn";
    case "lapsed":
    case "failed":
      return "ended";
  }
}

/**
 * The joining wallet's card hands a join a block took to the page, which
 * shows where it stands from then. A join the identity control rule holds
 * stays on the card, which says the day it joins: the page's own status
 * would call it done. So the card hands it over only when a fresh control
 * read doesn't list it as waiting; with no read, it keeps it.
 * `readControl` reads the asking identity's control read again at the head.
 * A hand-off read from below the one the page has doesn't replace it. The
 * card's own control query isn't checked this way: each of its reads
 * replaces the last.
 *
 * `keepHeight` keeps the height of the join's block from the join's own
 * in-block status, when this card sent it (signing, or Send again). With
 * that height, a read from below it, or one with no height, can't say
 * whether the join waits: the card keeps the join and reads again every 15
 * seconds until a read at or above it comes. The card holds the join only
 * for the height that status gave. It hands the join over as before when
 * the status has no height, or when the gateway serves no control read. It
 * also hands it over as before when a block that wasn't final refused the
 * join and a later block took it. When the join's first block wasn't kept
 * and a later block took it, the card still checks reads against the first
 * block's height. Neither the refusal case nor the first-block case is
 * worse than before.
 *
 * From the first hand-off until the card goes, the card follows the join's
 * own moves. Once the join's block is final, the card hands it over as
 * final. While its block isn't kept, or a block that isn't final refused
 * it, the card keeps it: the join can still go into another block. If the
 * in-block watch stops following the join then, with no end heard, the card
 * reads every 15 seconds until it goes. After signing, the card's action
 * then asks for a reload. After Send again, the card keeps the line it
 * shows then. A join whose time to go into another block passed, or that a
 * final block refused, stays on the card with its own line. After signing,
 * the card's action hears that end. After Send again the action follows
 * nothing, so `joinEnd` gives the card that end for its line, and
 * `blockNotKept` says the join's block wasn't kept, until a block takes
 * it: a block that refuses it doesn't. `heard` is the last move heard, so
 * the card can show the action's own line for a final block or a refusal.
 * When the hand-off's reads overlap, only the latest one's answer counts,
 * and no answer counts once the join was handed over.
 */
export function useJoinHandOff(
  op: RelayOperation,
  onIncluded: ((txId: Hex, final: boolean) => void) | undefined
) {
  const queryClient = useQueryClient();
  const [handedOff, setHandedOffState] = useState(false);
  // The same, for an answer that lands before the card renders again.
  const handedOver = useRef(false);
  const setHandedOff = (value: boolean) => {
    handedOver.current = value;
    setHandedOffState(value);
  };
  const readControl = async (): Promise<ChainIdentityControl | null> => {
    const fresh = await chainGateway.getIdentityControl(op.principal as Hex);
    const key = [QueryKey.CHAIN_IDENTITY, "control", op.principal];
    const shown = queryClient.getQueryData<ChainIdentityControl | null>(key);
    const shownHeight = shown?.readHeight;
    const freshHeight = fresh?.readHeight;
    // A read from below the one the page has, slow to answer, doesn't
    // replace it.
    if (
      typeof shownHeight === "number" &&
      typeof freshHeight === "number" &&
      shownHeight > freshHeight
    ) {
      return fresh;
    }
    queryClient.setQueryData(key, fresh);
    return fresh;
  };
  const joinHeight = useRef<number | null>(null);
  const keepHeight = (relayed: RelayOperation, status: ChainTxStatus) => {
    if (
      relayed.tx_id.toLowerCase() === op.tx_id.toLowerCase() &&
      status.height !== undefined
    ) {
      joinHeight.current = status.height;
    }
  };
  // The join's last own move, heard from the first hand-off on.
  const lastMove = useRef<JoinMove | null>(null);
  // The same move as the watch gave it, for the card's line.
  const [heard, setHeard] = useState<InBlockRecord | null>(null);
  // How the join ended, once a move said: its time passed, or a final
  // block refused it.
  const [joinEnd, setJoinEnd] = useState<"lapsed" | "failed" | null>(null);
  // The join's block wasn't kept, and no block has taken it since.
  const [blockNotKept, setBlockNotKept] = useState(false);
  const [hearing, setHearing] = useState(false);
  // Counts the hand-off's reads: only the latest one's answer acts.
  const handOffReads = useRef(0);
  // A hand-off waiting for a read at or above that height, or for the
  // join's next move: whether the join's block was final.
  const [handOffWaits, setHandOffWaits] = useState<boolean | null>(null);
  const handOff = (final: boolean) => {
    if (!onIncluded) {
      return;
    }
    setHearing(true);
    handOffReads.current += 1;
    const read = handOffReads.current;
    void readControl().then(
      (fresh) => {
        // A later read started, or the join was handed over already: this
        // answer is late, and does nothing.
        if (read !== handOffReads.current || handedOver.current) {
          return;
        }
        const move = lastMove.current;
        // Its time to go into another block passed, or a final block
        // refused it: the card's own lines say where it went.
        if (move === "ended") {
          setHandOffWaits(null);
          return;
        }
        const finalNow = final || move === "final";
        // It may still go into another block: no read can hand it over.
        if (move === "mayGoIn") {
          setHandOffWaits(final);
          return;
        }
        const height = joinHeight.current;
        const readHeight = fresh?.readHeight ?? null;
        if (
          fresh !== null &&
          height !== null &&
          (readHeight === null || readHeight < height)
        ) {
          setHandOffWaits(finalNow);
          return;
        }
        setHandOffWaits(null);
        const waits =
          fresh?.decides === true &&
          findChange(fresh.pending, joinChangeId(op.tx_id)) !== null;
        if (!waits) {
          setHandedOff(true);
          onIncluded(op.tx_id, finalNow);
        }
      },
      () => undefined
    );
  };
  const handOffRef = useRef(handOff);
  useEffect(() => {
    handOffRef.current = handOff;
  });
  useEffect(() => {
    if (handOffWaits === null) {
      return;
    }
    const timer = setInterval(
      () => handOffRef.current(handOffWaits),
      HAND_OFF_POLL_MS
    );
    return () => clearInterval(timer);
  }, [handOffWaits]);
  // The join's own moves, from the first hand-off until the card goes.
  useEffect(() => {
    if (!hearing) {
      return;
    }
    const live = { open: true };
    let stop: (() => void) | undefined;
    const txId = op.tx_id.toLowerCase();
    const hear = async () => {
      const { subscribeInBlock } = await import(
        "@/lib/chain-waves/inBlockWatch"
      );
      if (!live.open) {
        return;
      }
      stop = subscribeInBlock((record) => {
        if (record.txId.toLowerCase() !== txId) {
          return;
        }
        const move = joinMoveOf(record);
        lastMove.current = move;
        setHeard(record);
        if (record.phase === "lapsed" || record.phase === "failed") {
          setJoinEnd(record.phase);
        }
        if (record.phase === "waiting") {
          setBlockNotKept(true);
        } else if (move === "taken" || move === "final") {
          // A block took it. One that refused it didn't.
          setBlockNotKept(false);
        }
        if (move === "ended") {
          setHandOffWaits(null);
        }
      });
    };
    hear().catch(() => undefined);
    return () => {
      live.open = false;
      stop?.();
    };
  }, [hearing, op.tx_id]);
  return {
    handedOff,
    setHandedOff,
    readControl,
    handOff,
    keepHeight,
    joinEnd,
    blockNotKept,
    heard,
  } as const;
}
