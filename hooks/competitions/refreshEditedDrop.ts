import type { QueryClient } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { invalidateCompetitionAuthors } from "@/services/api/competitions-api";
import type { CompetitionEntryEditTarget } from "./useCompetitionEntrySubmit";

/**
 * After an edit: the cached metadata (traits, additional info) becomes the
 * saved drop's, so the next Edit or Resubmit starts from the edited version.
 * It is written, never removed: the open edit form observes it, and an
 * empty cache would swap the form for its loading state and drop the success
 * screen. The drop's other views refetch.
 */
export async function refreshEditedDrop(
  client: QueryClient,
  waveId: string,
  target: CompetitionEntryEditTarget,
  saved: Pick<ApiDrop, "metadata">
) {
  client.setQueryData(
    [QueryKey.DROP, { drop_id: target.dropId, view: "metadata" }],
    saved.metadata
  );
  await Promise.all([
    client.invalidateQueries({
      queryKey: [QueryKey.DROP, { drop_id: target.dropId }],
    }),
    invalidateCompetitionAuthors(client, waveId),
  ]);
}
