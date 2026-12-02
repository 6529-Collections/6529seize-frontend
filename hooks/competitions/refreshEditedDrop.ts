import type { QueryClient } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { invalidateCompetitionAuthors } from "@/services/api/competitions-api";
import { fetchDropMetadataByIdV2 } from "@/services/api/wave-drops-v2-api";
import type { CompetitionEntryEditTarget } from "./useCompetitionEntrySubmit";

const isMetadataView = (queryKey: readonly unknown[]) => {
  const params = queryKey[1];
  return (
    typeof params === "object" &&
    params !== null &&
    "view" in params &&
    params.view === "metadata"
  );
};

/**
 * After an edit: the cached metadata (traits, additional info) becomes the
 * saved drop's, so the next Edit or Resubmit starts from the edited version.
 *
 * It is written only from a complete fetch (a partial fallback is never
 * cached as complete), and never removed: the open edit form observes it,
 * and an empty cache would swap the form for its loading state and drop the
 * success screen. The metadata view is left out of the refetch below: its
 * observers merge the host drop's priority fields, which are still the
 * pre-edit ones until the host refetches, and would undo the edit. The
 * drop's other views refetch.
 */
export async function refreshEditedDrop(
  client: QueryClient,
  waveId: string,
  target: CompetitionEntryEditTarget,
  saved: Pick<ApiDrop, "metadata">
) {
  const metadataKey = [
    QueryKey.DROP,
    { drop_id: target.dropId, view: "metadata" },
  ];
  try {
    client.setQueryData(
      metadataKey,
      await fetchDropMetadataByIdV2({
        dropId: target.dropId,
        priorityMetadata: saved.metadata,
        throwOnError: true,
      })
    );
  } catch {
    // Mark it stale without refetching now; the next mount refetches it
    // once the host drop holds the saved version.
    await client.invalidateQueries({
      queryKey: metadataKey,
      refetchType: "none",
    });
  }
  await Promise.all([
    client.invalidateQueries({
      queryKey: [QueryKey.DROP, { drop_id: target.dropId }],
      predicate: (query) => !isMetadataView(query.queryKey),
    }),
    invalidateCompetitionAuthors(client, waveId),
  ]);
}
