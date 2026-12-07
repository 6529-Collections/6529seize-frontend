import { ChainOperationError } from "@/lib/chain-identity/operation";
import { docBytes, docCid } from "@/lib/chain-waves/docs";
import {
  editWaveDocument,
  readWaveDocument,
} from "@/lib/chain-waves/waveDocument";

// The shape of an imported wave's document on the 6529 Network (live
// Casa NUA document, description shortened).
const DOC = {
  admin_drop_deletion_enabled: false,
  chat: {
    enabled: true,
    links_disabled: false,
    replies: { collapsed: false, open: false },
  },
  created_at: 1762189160595,
  description: [{ content: "Gm everyone!", media: [] }],
  description_drop_id: "855d891a-ea04-4731-a503-c40711b1c78c",
  kind: "wave",
  legacy_id: "3412d63f-2fb2-4dbe-a2de-b0eeb34e302b",
  name: "Casa NUA - Domínio PúbliCC0",
  parent_wave: null,
  picture: "https://example.com/logo.gif",
  serial_no: 4593,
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

  it("drops slow mode from the document when it is turned off", () => {
    const withSlowMode = editWaveDocument(DOC, { slowModeCooldownMs: 5000 });
    expect(withSlowMode).not.toBeNull();
    const next = editWaveDocument(withSlowMode!, { slowModeCooldownMs: null });
    expect(next?.["chat"]).toEqual(DOC.chat);
  });

  it("renames the wave, within 6529.io's 1 to 250 characters", () => {
    expect(editWaveDocument(DOC, { name: "Casa NUA" })?.["name"]).toBe(
      "Casa NUA"
    );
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

  it("refuses a slow mode that isn't a positive whole number of ms", () => {
    expect(() => editWaveDocument(DOC, { slowModeCooldownMs: -1 })).toThrow(
      ChainOperationError
    );
    expect(() => editWaveDocument(DOC, { slowModeCooldownMs: 1.5 })).toThrow(
      ChainOperationError
    );
  });
});
