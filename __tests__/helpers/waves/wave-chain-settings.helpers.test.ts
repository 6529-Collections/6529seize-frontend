import { waveDocumentEditOf } from "@/helpers/waves/wave-chain-settings.helpers";

describe("waveDocumentEditOf", () => {
  it("maps chat settings and admin post deletion to document fields", () => {
    expect(
      waveDocumentEditOf({
        admin_drop_deletion_enabled: true,
        chat: {
          links_disabled: true,
          slow_mode_cooldown_ms: null,
          replies: { open: true, collapsed: false },
        },
      })
    ).toEqual({
      adminDropDeletionEnabled: true,
      linksDisabled: true,
      slowModeCooldownMs: null,
      repliesOpen: true,
      repliesCollapsed: false,
    });
  });

  it.each([
    ["chat on or off", { chat: { enabled: false } }],
    ["the chat group", { chat: { scope: { group_id: "g" } } }],
    ["the view group", { visibility: { scope: { group_id: "g" } } }],
    ["the admin group", { admin_group: { group_id: "g" } }],
    ["the name", { name: "New name" }],
  ])("is null for %s, which isn't sent to the 6529 Network yet", (_n, body) => {
    expect(waveDocumentEditOf(body as never)).toBeNull();
  });
});
