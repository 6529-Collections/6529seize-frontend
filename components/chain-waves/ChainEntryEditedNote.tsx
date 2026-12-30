"use client";

import { useQuery } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { resetVoteCredit } from "@/lib/chain-waves/entryEdit";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import { editedVoterNote, entryEditWords } from "./chainEntryEditWords";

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
  const votes = useQuery({
    queryKey: [QueryKey.DROP, "chain-voter-votes", decisionId, viewer],
    queryFn: ({ signal }) =>
      wavesGateway.getVoterVotes(decisionId, viewer as Hex, signal),
    enabled: viewer !== null,
    staleTime: 15_000,
    retry: false,
  });
  const words = entryEditWords(locale);
  const voterNote = editedVoterNote(
    locale,
    resetVoteCredit(votes.data?.votes ?? [], edited)
  );
  return (
    <div className="tw-mt-6 tw-flex tw-flex-col tw-gap-2 tw-border-x-0 tw-border-b-0 tw-border-t tw-border-solid tw-border-iron-800 tw-pt-6">
      <span className="tw-inline-flex tw-w-fit tw-items-center tw-rounded-md tw-bg-iron-800 tw-px-2 tw-py-0.5 tw-text-xs tw-font-semibold tw-text-iron-200">
        {words.edited}
      </span>
      <p className="tw-m-0 tw-text-sm tw-text-iron-300">{words.editedNote}</p>
      {voterNote !== null && (
        <p role="status" className="tw-m-0 tw-text-sm tw-text-iron-200">
          {voterNote}
        </p>
      )}
    </div>
  );
}
