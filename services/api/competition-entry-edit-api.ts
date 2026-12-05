import type { ApiCompetitionEntry } from "@/generated/models/ApiCompetitionEntry";
import type { ApiDropCompetitionContext } from "@/generated/models/ApiDropCompetitionContext";
import type { ApiUpdateCompetitionEntryContentRequest } from "@/generated/models/ApiUpdateCompetitionEntryContentRequest";
import { commonApiFetch, commonApiPut } from "@/services/api/common-api";
import {
  checkedDropCompetitionContext,
  competitionEndpoint,
  type CompetitionIdentity,
} from "./competitions-api";

// Requests only the entry edit form makes. They live apart from
// competitions-api, which every page loads, so a page that never edits an
// entry doesn't download them.

/**
 * The same context read at once, outside the background lookup queue: an
 * artist's action (an edit) waits for nothing else.
 */
export async function fetchDropCompetitionContextNow(
  waveId: string,
  dropId: string
) {
  return checkedDropCompetitionContext(
    await commonApiFetch<ApiDropCompetitionContext>({
      endpoint: `v3/waves/${encodeURIComponent(waveId)}/drops/${encodeURIComponent(dropId)}/competition-context`,
      errorMode: "structured",
    }),
    waveId,
    dropId
  );
}

/** The author's edit of an entry's content inside its 15-minute edit window. */
export const updateCompetitionEntryContent = (
  identity: CompetitionIdentity,
  entryId: string,
  body: ApiUpdateCompetitionEntryContentRequest
) =>
  commonApiPut<ApiUpdateCompetitionEntryContentRequest, ApiCompetitionEntry>({
    endpoint: `${competitionEndpoint(identity)}/entries/${encodeURIComponent(entryId)}/content`,
    body,
    errorMode: "structured",
  });
