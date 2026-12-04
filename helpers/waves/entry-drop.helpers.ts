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
