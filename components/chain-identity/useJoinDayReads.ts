"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  appliesFromMs,
  findChange,
  joinChangeId,
} from "@/lib/chain-identity/controlChanges";
import type {
  ChainControlChange,
  ChainIdentityControl,
  ChainLapsedControlChange,
  ChainWalletMembership,
} from "@/lib/chain-identity/gateway";

/** How often a card reads again once its waiting join's day has come. */
const DUE_POLL_MS = 15_000;
/** How many of those reads at most: 10 minutes. */
const DUE_POLLS = 40;

/**
 * The joining wallet's card once its join waits. A waiting join applies or
 * lapses in the first block from 00:00 UTC on its day. A card left open
 * past then reads the asking identity's control read and this wallet's
 * membership again, every 15 seconds for 10 minutes at most, until a read
 * no longer lists it as waiting. If a read then has this wallet in the
 * identity, the join goes to the page, which shows where it stands. A read
 * that lists it lapsed gives `lapsedJoin`, kept once shown. `gone`: a read
 * listed it waiting, and a later one, from at or past that read's height,
 * lists it neither waiting nor lapsed, without this wallet in the identity.
 * A read from before that height, or one that doesn't say its height, is
 * read again every 15 seconds, and `waitingShown` stays the change the last
 * read that listed it gave. `waited`: a read listed it waiting. Once the
 * action's time to go into another block has passed (`actionLapsed`), the
 * control read is read again, and `gone` waits for a read made after that.
 */
export function useJoinDayReads({
  txId,
  principal,
  wallet,
  control,
  controlReadAt,
  waitingChange,
  walletState,
  nowMs,
  actionLapsed,
  onIncluded,
  onChanged,
}: {
  readonly txId: Hex;
  readonly principal: Hex | null;
  readonly wallet: Hex;
  readonly control: ChainIdentityControl | null | undefined;
  /** When the control read's data was last updated (ms). */
  readonly controlReadAt: number;
  readonly waitingChange: ChainControlChange | null;
  readonly walletState: ChainWalletMembership | null | undefined;
  readonly nowMs: number;
  /** The action's block wasn't kept, and its time to go into another passed. */
  readonly actionLapsed: boolean;
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
  readonly onChanged: () => void;
}): {
  readonly lapsedJoin: ChainLapsedControlChange | null;
  readonly gone: boolean;
  readonly waited: boolean;
  readonly waitingShown: ChainControlChange | null;
} {
  const queryClient = useQueryClient();
  const cameDue =
    waitingChange !== null && appliesFromMs(waitingChange.dueMs) <= nowMs;
  const readPastDue = useRef(false);
  useEffect(() => {
    if (!cameDue) {
      return undefined;
    }
    readPastDue.current = true;
    const readAgain = () => {
      void queryClient.invalidateQueries({
        queryKey: [QueryKey.CHAIN_IDENTITY, "control", principal],
      });
      void queryClient.invalidateQueries({
        queryKey: [QueryKey.CHAIN_IDENTITY, "membership", wallet.toLowerCase()],
      });
    };
    readAgain();
    let polls = 1;
    const timer = setInterval(() => {
      if (polls >= DUE_POLLS) {
        clearInterval(timer);
        return;
      }
      polls += 1;
      readAgain();
    }, DUE_POLL_MS);
    return () => clearInterval(timer);
  }, [cameDue, queryClient, principal, wallet]);
  // It applied: a read past its day has this wallet in the identity.
  const lowerPrincipal = principal?.toLowerCase() ?? null;
  const applied =
    control?.wallets.some(
      (item) => item.wallet.toLowerCase() === wallet.toLowerCase()
    ) === true ||
    (lowerPrincipal !== null &&
      walletState?.principalId?.toLowerCase() === lowerPrincipal);
  useEffect(() => {
    if (!applied || !readPastDue.current || !onIncluded) {
      return;
    }
    readPastDue.current = false;
    onIncluded(txId, true);
    onChanged();
  }, [applied, onIncluded, onChanged, txId]);
  // It lapsed. The chain's reasons are worded for the identity's own
  // wallets ("your identity"), so the joining wallet's card names none.
  const changeId = joinChangeId(txId);
  const lapsedNow = control ? findChange(control.lapsed, changeId) : null;
  // The identity's next change clears a lapsed record: the line stays.
  const [lapsedJoin, setLapsedJoin] = useState(lapsedNow);
  if (lapsedNow !== null && lapsedJoin === null) {
    setLapsedJoin(lapsedNow);
  }
  // A cancel leaves no record, and a lapsed one may be gone already: the
  // card says the join didn't go through, and claims no reason.
  const [waited, setWaited] = useState(false);
  if (waitingChange !== null && !waited) {
    setWaited(true);
  }
  const [lastWaiting, setLastWaiting] = useState(waitingChange);
  if (waitingChange !== null && waitingChange !== lastWaiting) {
    setLastWaiting(waitingChange);
  }
  // The highest read that listed it waiting.
  const readHeight = control?.readHeight ?? null;
  const [waitHeight, setWaitHeight] = useState<number | null>(null);
  if (
    waitingChange !== null &&
    readHeight !== null &&
    (waitHeight === null || readHeight > waitHeight)
  ) {
    setWaitHeight(readHeight);
  }
  const unlisted =
    !applied &&
    lapsedJoin === null &&
    lapsedNow === null &&
    control !== null &&
    control !== undefined &&
    findChange(control.pending, changeId) === null;
  // A read from before that one can't say where the join went, nor can a
  // read that doesn't say where it read, so it is read again, as the
  // identity's card does with a read from before a join's block.
  const readLags =
    unlisted &&
    waitHeight !== null &&
    (readHeight === null || readHeight < waitHeight);
  useEffect(() => {
    if (!readLags) {
      return;
    }
    const timer = setInterval(
      () =>
        void queryClient.invalidateQueries({
          queryKey: [QueryKey.CHAIN_IDENTITY, "control", principal],
        }),
      DUE_POLL_MS
    );
    return () => clearInterval(timer);
  }, [readLags, queryClient, principal]);
  // Its time to go into another block passed: the join may have gone into
  // a later one the card wasn't told of, so only a read made after that
  // can say it went nowhere.
  const [lapsedReadAt, setLapsedReadAt] = useState<number | null>(null);
  if (actionLapsed && lapsedReadAt === null) {
    setLapsedReadAt(controlReadAt);
  }
  if (!actionLapsed && lapsedReadAt !== null) {
    setLapsedReadAt(null);
  }
  useEffect(() => {
    if (!actionLapsed) {
      return;
    }
    void queryClient.invalidateQueries({
      queryKey: [QueryKey.CHAIN_IDENTITY, "control", principal],
    });
  }, [actionLapsed, queryClient, principal]);
  const readSinceLapse =
    !actionLapsed || (lapsedReadAt !== null && controlReadAt > lapsedReadAt);
  const gone = waited && unlisted && !readLags && readSinceLapse;
  return {
    lapsedJoin: lapsedJoin ?? lapsedNow,
    gone,
    waited,
    waitingShown: waitingChange ?? (readLags ? lastWaiting : null),
  };
}
