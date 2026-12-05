import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import { ApiDropType } from "@/generated/models/ApiDropType";
import {
  isEntryDrop,
  isEntryKnownOutOfRunning,
} from "@/helpers/waves/entry-drop.helpers";

describe("isEntryDrop", () => {
  it("takes entry and winner types as entries", () => {
    expect(isEntryDrop({ drop_type: ApiDropType.Participatory })).toBe(true);
    expect(isEntryDrop({ drop_type: ApiDropType.Winner })).toBe(true);
  });

  it("takes a chat-typed drop with an entry reference as an entry", () => {
    expect(
      isEntryDrop({
        drop_type: ApiDropType.Chat,
        competition_entry: { competition_id: "c1", entry_id: "e1" },
      })
    ).toBe(true);
  });

  it("keeps a chat post, and an incomplete reference, as chat", () => {
    expect(isEntryDrop({ drop_type: ApiDropType.Chat })).toBe(false);
    expect(
      isEntryDrop({ drop_type: ApiDropType.Chat, competition_entry: null })
    ).toBe(false);
    expect(
      isEntryDrop({
        drop_type: ApiDropType.Chat,
        competition_entry: { competition_id: "", entry_id: "e1" },
      })
    ).toBe(false);
    expect(
      isEntryDrop({
        drop_type: ApiDropType.Chat,
        competition_entry: { competition_id: "c1", entry_id: "" },
      })
    ).toBe(false);
  });
});

describe("isEntryKnownOutOfRunning", () => {
  const withStatus = (status: ApiCompetitionEntryStatus, dropId = "d1") => ({
    id: "d1",
    competition_context: { data: { entry: { drop_id: dropId, status } } },
  });

  it("keeps an active entry in the running", () => {
    expect(
      isEntryKnownOutOfRunning(withStatus(ApiCompetitionEntryStatus.Active))
    ).toBe(false);
  });

  it("takes any status but active out of the running", () => {
    expect(
      isEntryKnownOutOfRunning(withStatus(ApiCompetitionEntryStatus.Winner))
    ).toBe(true);
    expect(
      isEntryKnownOutOfRunning(withStatus(ApiCompetitionEntryStatus.Withdrawn))
    ).toBe(true);
    // A status this build doesn't know yet also hides the withdrawal.
    expect(
      isEntryKnownOutOfRunning(
        withStatus("PAUSED" as unknown as ApiCompetitionEntryStatus)
      )
    ).toBe(true);
  });

  it("ignores a loaded entry that belongs to another drop or is missing", () => {
    expect(
      isEntryKnownOutOfRunning(
        withStatus(ApiCompetitionEntryStatus.Winner, "another-drop")
      )
    ).toBe(false);
    expect(isEntryKnownOutOfRunning({ id: "d1" })).toBe(false);
    expect(
      isEntryKnownOutOfRunning({
        id: "d1",
        competition_context: { data: { entry: null } },
      })
    ).toBe(false);
  });
});
