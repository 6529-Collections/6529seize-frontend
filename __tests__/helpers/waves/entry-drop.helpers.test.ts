import { ApiDropType } from "@/generated/models/ApiDropType";
import { isEntryDrop } from "@/helpers/waves/entry-drop.helpers";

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
