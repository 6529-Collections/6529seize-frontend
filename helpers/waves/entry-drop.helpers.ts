import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import type { ApiDropCompetitionEntryReference } from "@/generated/models/ApiDropCompetitionEntryReference";
import { ApiDropType } from "@/generated/models/ApiDropType";

/** What tells a drop is a decision entry: its type, and its entry reference. */
export interface EntryMarkedDrop {
  readonly drop_type: ApiDropType;
  readonly competition_entry?:
    | ApiDropCompetitionEntryReference
    | null
    | undefined;
}

/**
 * Whether a drop is a decision entry. 6529.io's v2 API types an entry made
 * on the 6529 Network as CHAT, with a `competition_entry` reference, until the
 * page reads its decision and retypes it; if that read fails it stays CHAT.
 * Such a drop is an entry all along, for where its delete and edits go and
 * what its controls say.
 */
export function isEntryDrop(drop: EntryMarkedDrop): boolean {
  if (drop.drop_type !== ApiDropType.Chat) {
    return true;
  }
  const reference = drop.competition_entry;
  return (
    typeof reference?.competition_id === "string" &&
    reference.competition_id.length > 0 &&
    typeof reference.entry_id === "string" &&
    reference.entry_id.length > 0
  );
}

/** A drop with the decision lookup the page may have loaded for it. */
interface EntryContextDrop {
  readonly id: string;
  readonly competition_context?:
    | {
        readonly data: {
          readonly entry: {
            readonly drop_id: string;
            readonly status: ApiCompetitionEntryStatus;
          } | null;
        };
      }
    | undefined;
}

/**
 * Whether the decision the page loaded for this drop gives its entry any
 * status but active (withdrawn, disqualified, a winner, or one this build
 * doesn't know). Such an entry can keep its chat type (a winner does when the
 * page can't build its winning place), and the network takes a withdrawal
 * only of an active entry.
 */
export function isEntryKnownOutOfRunning(drop: EntryContextDrop): boolean {
  const entry = drop.competition_context?.data.entry;
  return (
    entry?.drop_id === drop.id &&
    entry.status !== ApiCompetitionEntryStatus.Active
  );
}
