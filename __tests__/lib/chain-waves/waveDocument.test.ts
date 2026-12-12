import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, docCid } from "@/lib/chain-waves/docs";
import {
  editWaveDocument,
  readWaveDocument,
} from "@/lib/chain-waves/waveDocument";

// The shape of an imported wave's document on the 6529 Network (made-up
// values).
const DOC = {
  admin_drop_deletion_enabled: false,
  chat: {
    enabled: true,
    links_disabled: false,
    replies: { collapsed: false, open: false },
  },
  created_at: 1760000000000,
  description: [{ content: "Hello, garden.", media: [] }],
  description_drop_id: "6a7b8c9d-0e1f-4a2b-9c3d-4e5f6a7b8c9d",
  kind: "wave",
  legacy_id: "0b1c2d3e-4f50-4a61-8b72-93a4b5c6d7e8",
  name: "Garden Wave - Público",
  parent_wave: null,
  picture: "https://example.com/logo.gif",
  serial_no: 101,
  v: 1,
};

const refusal = (fn: () => unknown): ChainOperationError => {
  try {
    fn();
  } catch (error) {
    if (error instanceof ChainOperationError) {
      return error;
    }
    throw error;
  }
  throw new Error("expected a refusal");
};

describe("readWaveDocument", () => {
  it("reads a wave document whose bytes hash to the wave's CID", () => {
    const bytes = docBytes(DOC);
    expect(readWaveDocument(bytes, docCid(bytes))).toEqual(DOC);
  });

  it("refuses bytes that don't match the CID, before anything is signed", () => {
    const bytes = docBytes(DOC);
    const other = docCid(docBytes({ ...DOC, name: "Other" }));
    expect(refusal(() => readWaveDocument(bytes, other)).reason).toBe(
      "draft_mismatch"
    );
  });

  it("refuses a document that isn't a wave's", () => {
    const bytes = docBytes({ ...DOC, kind: "decision" });
    expect(refusal(() => readWaveDocument(bytes, docCid(bytes))).reason).toBe(
      "rejected"
    );
  });

  it("refuses a document that isn't canonical, so a re-write changes only the edit", () => {
    const bytes = new TextEncoder().encode(`${JSON.stringify(DOC, null, 2)}\n`);
    expect(refusal(() => readWaveDocument(bytes, docCid(bytes))).reason).toBe(
      "rejected"
    );
  });
});

describe("editWaveDocument", () => {
  it("returns null for an edit that changes nothing", () => {
    expect(editWaveDocument(DOC, {})).toBeNull();
    expect(
      editWaveDocument(DOC, {
        adminDropDeletionEnabled: false,
        linksDisabled: false,
        repliesOpen: false,
      })
    ).toBeNull();
  });

  it("turns admin post deletion on and keeps every other field", () => {
    const next = editWaveDocument(DOC, { adminDropDeletionEnabled: true });
    expect(next).toEqual({ ...DOC, admin_drop_deletion_enabled: true });
  });

  it("puts chat settings under chat and replies under chat.replies", () => {
    const next = editWaveDocument(DOC, {
      linksDisabled: true,
      slowModeCooldownMs: 30_000,
      repliesOpen: true,
    });
    expect(next?.["chat"]).toEqual({
      enabled: true,
      links_disabled: true,
      slow_mode_cooldown_ms: 30_000,
      replies: { collapsed: false, open: true },
    });
  });

  it("writes slow mode turned off as null, not as a missing key", () => {
    const withSlowMode = editWaveDocument(DOC, { slowModeCooldownMs: 5000 });
    expect(withSlowMode).not.toBeNull();
    const next = editWaveDocument(withSlowMode!, { slowModeCooldownMs: null });
    expect(next?.["chat"]).toEqual({
      ...DOC.chat,
      slow_mode_cooldown_ms: null,
    });
  });

  it("turns off a slow mode the document doesn't hold, as on an imported wave", () => {
    // 6529.io keeps its own slow mode when the document has none, so off has
    // to be written for 6529.io to turn it off.
    expect(
      editWaveDocument(DOC, { slowModeCooldownMs: null })?.["chat"]
    ).toEqual({ ...DOC.chat, slow_mode_cooldown_ms: null });
  });

  it("keeps a slow mode that is null as it is when slow mode is turned off", () => {
    const doc = { ...DOC, chat: { ...DOC.chat, slow_mode_cooldown_ms: null } };
    expect(editWaveDocument(doc, { slowModeCooldownMs: null })).toBeNull();
    // Turned on, it replaces the null.
    expect(
      editWaveDocument(doc, { slowModeCooldownMs: 5000 })?.["chat"]
    ).toEqual({ ...DOC.chat, slow_mode_cooldown_ms: 5000 });
  });

  describe("a document whose chat holds no settings, or isn't an object", () => {
    const { chat: _chat, ...NO_CHAT } = DOC;

    it.each([
      ["no chat", NO_CHAT],
      ["a chat that is null", { ...NO_CHAT, chat: null }],
      ["a chat that is a list", { ...NO_CHAT, chat: [] }],
      ["an empty chat", { ...NO_CHAT, chat: {} }],
    ])(
      "writes slow mode turned off into a chat, for a document with %s",
      (_name, doc) => {
        expect(editWaveDocument(doc, { slowModeCooldownMs: null })).toEqual({
          ...NO_CHAT,
          chat: { slow_mode_cooldown_ms: null },
        });
      }
    );

    it("writes null when slow mode, a chat's last setting, is turned off", () => {
      const doc = { ...NO_CHAT, chat: { slow_mode_cooldown_ms: 5000 } };
      expect(
        editWaveDocument(doc, { slowModeCooldownMs: null })?.["chat"]
      ).toEqual({ slow_mode_cooldown_ms: null });
    });

    it.each([
      [{ linksDisabled: true }, { links_disabled: true }],
      [{ slowModeCooldownMs: 5000 }, { slow_mode_cooldown_ms: 5000 }],
      [{ repliesOpen: true }, { replies: { open: true } }],
      [{ repliesCollapsed: true }, { replies: { collapsed: true } }],
    ])("adds a chat holding only the setting %j", (edit, chat) => {
      expect(editWaveDocument(NO_CHAT, edit)).toEqual({ ...NO_CHAT, chat });
    });

    it("adds both a setting turned on and slow mode turned off", () => {
      expect(
        editWaveDocument(NO_CHAT, {
          linksDisabled: true,
          slowModeCooldownMs: null,
        })?.["chat"]
      ).toEqual({ links_disabled: true, slow_mode_cooldown_ms: null });
    });
  });

  it("renames the wave, within 6529.io's 1 to 250 characters", () => {
    expect(editWaveDocument(DOC, { name: "Garden" })?.["name"]).toBe("Garden");
    expect(() => editWaveDocument(DOC, { name: "  " })).toThrow(
      ChainOperationError
    );
    expect(() => editWaveDocument(DOC, { name: "x".repeat(251) })).toThrow(
      ChainOperationError
    );
  });

  it("keeps fields this site doesn't know", () => {
    const doc = { ...DOC, metadata: { rules: "Be kind" }, future: [1, 2] };
    const next = editWaveDocument(doc, { adminDropDeletionEnabled: true });
    expect(next?.["metadata"]).toEqual({ rules: "Be kind" });
    expect(next?.["future"]).toEqual([1, 2]);
  });

  it("takes slow mode from 6529.io's floor of one second", () => {
    expect(() => editWaveDocument(DOC, { slowModeCooldownMs: 999 })).toThrow(
      ChainOperationError
    );
    expect(
      editWaveDocument(DOC, { slowModeCooldownMs: 1000 })?.["chat"]
    ).toMatchObject({ slow_mode_cooldown_ms: 1000 });
  });

  it("refuses a slow mode that isn't a positive whole number of ms", () => {
    expect(() => editWaveDocument(DOC, { slowModeCooldownMs: -1 })).toThrow(
      ChainOperationError
    );
    expect(() => editWaveDocument(DOC, { slowModeCooldownMs: 1.5 })).toThrow(
      ChainOperationError
    );
  });
});
