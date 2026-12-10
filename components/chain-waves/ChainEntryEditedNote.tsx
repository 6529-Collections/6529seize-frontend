"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { resetVoteCredit } from "@/lib/chain-waves/entryEdit";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { EDIT_WORDS, editedVoterNote } from "./chainEntryEditWords";

/**
 * "Edited", and to a voter with votes an edit reset, how many. The number
 * is read from the viewer's current Vote records at the head, summed over
 * the versions an edit replaced: a vote a later vote's walk released is
 * gone from them and counts nothing. The credit is free from the edit's
 * block, so the sentence never says a vote was released.
 */
export default function ChainEntryEditedNote({
  decisionId,
  edited,
  viewer,
}: {
  readonly decisionId: Hex;
  /** The versions an edit replaced, e then e' and so on. */
  readonly edited: readonly Hex[];
  readonly viewer: Hex | null;
}) {
  const locale = useBrowserLocale();
  const queryClient = useQueryClient();
  const votesKey = useMemo(
    () => [QueryKey.DROP, "chain-voter-votes", decisionId, viewer],
    [decisionId, viewer]
  );
  const votes = useQuery({
    queryKey: votesKey,
    queryFn: ({ signal }) =>
      wavesGateway.getVoterVotes(decisionId, viewer as Hex, signal),
    enabled: viewer !== null,
    staleTime: 15_000,
    retry: false,
  });
  // A vote from this browser that a block took can release reset votes
  // by its walk, so the number is read again: at the vote's first block,
  // once more when that block is final, and when the block it was read
  // for isn't kept or a block refuses it. A vote that was final already
  // when it returned is heard only in the tab that sent it: notes in
  // other tabs keep the old number until they remount.
  useEffect(() => {
    if (viewer === null) {
      return;
    }
    const live = { open: true };
    const stops: (() => void)[] = [];
    // What each vote was last read again for, by transaction: its phase
    // and its block.
    const readFor = new Map<string, string>();
    // Cancel first: the invalidate would reuse a read still pending with
    // no data, which may answer for the head before the vote.
    const readAgain = async () => {
      await queryClient.cancelQueries({ queryKey: votesKey });
      await queryClient.invalidateQueries({ queryKey: votesKey });
    };
    const readAgainFor = (record: InBlockRecord) => {
      if (record.primaryType !== "VoteSet") {
        return;
      }
      const txId = record.txId.toLowerCase();
      // The block it was read for wasn't kept, or a block refused it: the
      // head may no longer hold its walk. Read once more, and only for a
      // vote read before.
      if (
        record.phase === "waiting" ||
        record.phase === "lapsed" ||
        record.phase === "failed" ||
        record.resultName !== null
      ) {
        if (readFor.delete(txId)) {
          void readAgain();
        }
        return;
      }
      // Here a block holds the vote, not refused: read once for each
      // block, and once more when it is final, since a node behind the
      // block may have answered the first read.
      const block = String(record.block ?? record.height);
      const key = `${record.phase}:${block}`;
      if (readFor.get(txId) === key) {
        return;
      }
      readFor.set(txId, key);
      void readAgain();
    };
    const hear = async () => {
      const watch = await import("@/lib/chain-waves/inBlockWatch");
      if (!live.open) {
        return;
      }
      // Each stop is kept as soon as it exists, so a later subscribe
      // that throws leaves no listener behind.
      stops.push(watch.subscribeInBlock(readAgainFor));
      // A write's first block adds it to the list: no phase moves.
      const readFollowed = () => {
        for (const record of watch.followedInBlock()) {
          if (record.phase === "in_block") {
            readAgainFor(record);
          }
        }
      };
      stops.push(watch.subscribeInBlockChanges(readFollowed));
      stops.push(watch.subscribeFinalAtReturn(readAgainFor));
    };
    hear().catch(() => undefined);
    return () => {
      live.open = false;
      for (const stop of stops) {
        stop();
      }
    };
  }, [queryClient, votesKey, viewer]);
  const voterNote = editedVoterNote(
    locale,
    resetVoteCredit(votes.data?.votes ?? [], edited)
  );
  return (
    <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6">
      <span className="tw-inline-flex tw-w-fit tw-items-center tw-rounded-md tw-bg-iron-800 tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-iron-200">
        {EDIT_WORDS.edited}
      </span>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">
        {EDIT_WORDS.editedNote}
      </p>
      {voterNote !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-200">
          {voterNote}
        </p>
      )}
    </div>
  );
}
