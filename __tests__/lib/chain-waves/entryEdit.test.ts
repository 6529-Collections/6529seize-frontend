import type { Hex } from "viem";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiCreateDropRequest } from "@/generated/models/ApiCreateDropRequest";
import {
  EDIT_WINDOW_MS,
  SUBMISSION_EDIT_RULE_VERSION,
  canEditEntry,
  chainTakesEdits,
  editExpiresAt,
  editMinutesLeft,
  editRefusalOf,
  isEditWindowOpen,
  keptEntryParts,
  withKeptMedia,
  withUntouchedWords,
  wordsSent,
  type EntryEditGate,
} from "@/lib/chain-waves/entryEdit";
import type { ChainDecision, ChainEntry } from "@/lib/chain-waves/gateway";
import { DECISION, ENTRY, VOTER } from "./wavesDraftFixture";

// A validator release that runs SUBMISSION_EDIT, unless a test says not.
let mockEditsOnChain = true;
jest.mock("@/lib/chain-waves/entryEditRelease", () => ({
  get SUBMISSION_EDIT_ON_CHAIN() {
    return mockEditsOnChain;
  },
}));

beforeEach(() => {
  mockEditsOnChain = true;
});

const CREATED_MS = 1_796_400_000_000;
const OTHER: Hex = `0x${"22".repeat(32)}`;

// A field set to undefined stands for one the gateway left out.
const entry = (
  overrides: { [K in keyof ChainEntry]?: ChainEntry[K] | undefined } = {}
): ChainEntry =>
  ({
    entryId: ENTRY,
    decisionId: DECISION,
    author: VOTER,
    version: 1,
    origin: "native",
    status: "active",
    createdMs: CREATED_MS,
    ...overrides,
  }) as ChainEntry;

const decision = (overrides: Record<string, unknown> = {}): ChainDecision =>
  ({
    decisionId: DECISION,
    status: "published",
    due: false,
    config: { participationStart: "0", participationEnd: "0" },
    ...overrides,
  }) as never;

const gate = (overrides: Partial<EntryEditGate> = {}): EntryEditGate => ({
  ruleVersion: 17,
  viewer: VOTER,
  entry: entry(),
  decision: decision(),
  nowMs: CREATED_MS + 60_000,
  ...overrides,
});

describe("the Edit action's gate", () => {
  it("offers Edit to the author of a native, active entry in an open decision from rule version 17", () => {
    expect(SUBMISSION_EDIT_RULE_VERSION).toBe(17);
    expect(canEditEntry(gate())).toBe(true);
    expect(canEditEntry(gate({ ruleVersion: 18 }))).toBe(true);
  });

  it("offers no Edit at rule version 16 or 15, nor while the rule version is unknown", () => {
    // Rule version 16 adds nothing: the chain specification moved
    // "Submission edits" to rule version 17, so 16 refuses an edit as 15
    // does.
    expect(canEditEntry(gate({ ruleVersion: 16 }))).toBe(false);
    expect(canEditEntry(gate({ ruleVersion: 15 }))).toBe(false);
    expect(canEditEntry(gate({ ruleVersion: 7 }))).toBe(false);
    expect(canEditEntry(gate({ ruleVersion: null }))).toBe(false);
  });

  it("offers no Edit at rule version 17 or later until a validator release runs SUBMISSION_EDIT", () => {
    mockEditsOnChain = false;
    expect(chainTakesEdits(17)).toBe(false);
    expect(chainTakesEdits(18)).toBe(false);
    expect(canEditEntry(gate())).toBe(false);
    expect(editRefusalOf(gate({ ruleVersion: 18 }))).toBe("UNKNOWN_VERSION");

    mockEditsOnChain = true;
    expect(chainTakesEdits(16)).toBe(false);
    expect(chainTakesEdits(17)).toBe(true);
    expect(chainTakesEdits(null)).toBe(false);
  });

  it("ships with entry edits off: no validator release runs SUBMISSION_EDIT yet", () => {
    const release = jest.requireActual<
      typeof import("@/lib/chain-waves/entryEditRelease")
    >("@/lib/chain-waves/entryEditRelease");
    expect(release.SUBMISSION_EDIT_ON_CHAIN).toBe(false);
  });

  it("offers no Edit to anyone but the author, nor with no identity", () => {
    expect(canEditEntry(gate({ viewer: OTHER }))).toBe(false);
    expect(canEditEntry(gate({ viewer: null }))).toBe(false);
    expect(
      canEditEntry(
        gate({ viewer: VOTER.toUpperCase().replace("0X", "0x") as Hex })
      )
    ).toBe(true);
  });

  it("offers no Edit on an imported entry, one out of the running, or an unread one", () => {
    expect(canEditEntry(gate({ entry: entry({ origin: "legacy" }) }))).toBe(
      false
    );
    expect(canEditEntry(gate({ entry: entry({ origin: undefined }) }))).toBe(
      false
    );
    for (const status of [
      "winner",
      "withdrawn",
      "disqualified",
      "edited",
    ] as const) {
      expect(canEditEntry(gate({ entry: entry({ status }) }))).toBe(false);
    }
    expect(canEditEntry(gate({ entry: null }))).toBe(false);
  });

  it("offers no Edit unless the decision is published, not counting, and taking entries", () => {
    expect(
      canEditEntry(gate({ decision: decision({ status: "ended" }) }))
    ).toBe(false);
    expect(canEditEntry(gate({ decision: decision({ due: true }) }))).toBe(
      false
    );
    expect(
      canEditEntry(
        gate({
          decision: decision({
            config: {
              participationStart: "0",
              participationEnd: String(CREATED_MS + 30_000),
            },
          }),
        })
      )
    ).toBe(false);
    expect(
      canEditEntry(gate({ decision: decision({ decisionId: OTHER }) }))
    ).toBe(false);
    expect(canEditEntry(gate({ decision: null }))).toBe(false);
  });
});

describe("the 15-minute window, from the entry's first submission", () => {
  it("is 900,000 ms: open at createdMs + 899,999, closed at createdMs + 900,000", () => {
    expect(EDIT_WINDOW_MS).toBe(900_000);
    expect(isEditWindowOpen(CREATED_MS, CREATED_MS + 899_999)).toBe(true);
    expect(isEditWindowOpen(CREATED_MS, CREATED_MS + 900_000)).toBe(false);
    // An edit's expiresAt is the window's end exactly: the first instant
    // the chain refuses, never later.
    expect(editExpiresAt(CREATED_MS)).toBe(CREATED_MS + 900_000);
    expect(isEditWindowOpen(CREATED_MS, editExpiresAt(CREATED_MS)!)).toBe(
      false
    );
    expect(canEditEntry(gate({ nowMs: CREATED_MS + 899_999 }))).toBe(true);
    expect(canEditEntry(gate({ nowMs: CREATED_MS + 900_000 }))).toBe(false);
    expect(canEditEntry(gate({ nowMs: CREATED_MS + 3_600_000 }))).toBe(false);
  });

  it("is closed for an entry with no first submission time", () => {
    expect(isEditWindowOpen(undefined, CREATED_MS)).toBe(false);
    expect(isEditWindowOpen(0, 1)).toBe(false);
    expect(canEditEntry(gate({ entry: entry({ createdMs: undefined }) }))).toBe(
      false
    );
  });

  it("counts whole minutes left, rounded up, and none once closed", () => {
    expect(editMinutesLeft(CREATED_MS, CREATED_MS)).toBe(15);
    expect(editMinutesLeft(CREATED_MS, CREATED_MS + 1)).toBe(15);
    expect(editMinutesLeft(CREATED_MS, CREATED_MS + 6 * 60_000)).toBe(9);
    expect(editMinutesLeft(CREATED_MS, CREATED_MS + 899_999)).toBe(1);
    expect(editMinutesLeft(CREATED_MS, CREATED_MS + 900_000)).toBe(0);
  });

  it("caps an edit's expiresAt at the window's end", () => {
    expect(editExpiresAt(CREATED_MS)).toBe(CREATED_MS + 900_000);
    expect(editExpiresAt(undefined)).toBeNull();
  });
});

describe("editRefusalOf", () => {
  it("names the chain's refusal, in the order its handler checks", () => {
    expect(editRefusalOf(gate())).toBeNull();
    expect(editRefusalOf(gate({ ruleVersion: 16 }))).toBe("UNKNOWN_VERSION");
    expect(editRefusalOf(gate({ entry: null }))).toBe("NOT_FOUND");
    expect(editRefusalOf(gate({ viewer: OTHER }))).toBe(
      "NOT_AUTHORIZED_FOR_OBJECT"
    );
    expect(editRefusalOf(gate({ entry: entry({ status: "edited" }) }))).toBe(
      "ENTRY_NOT_ACTIVE"
    );
    expect(editRefusalOf(gate({ decision: decision({ due: true }) }))).toBe(
      "RESULT_PENDING"
    );
    expect(editRefusalOf(gate({ entry: entry({ origin: "legacy" }) }))).toBe(
      "EDIT_WINDOW_CLOSED"
    );
    expect(editRefusalOf(gate({ nowMs: CREATED_MS + 900_000 }))).toBe(
      "EDIT_WINDOW_CLOSED"
    );
  });

  it("offers no edit within a minute of a counted decision's result time", () => {
    const now = CREATED_MS + 60_000;
    const counted = (nextResultTime: number, config = { firstResult: "1" }) =>
      decision({
        kind: "rank",
        nextResultTime,
        config: { participationStart: "0", participationEnd: "0", ...config },
      });
    expect(
      editRefusalOf(gate({ decision: counted(now + 59_999), nowMs: now }))
    ).toBe("RESULT_PENDING");
    expect(
      editRefusalOf(gate({ decision: counted(now + 60_000), nowMs: now }))
    ).toBe("RESULT_PENDING");
    expect(
      editRefusalOf(gate({ decision: counted(now + 60_001), nowMs: now }))
    ).toBeNull();
    // A decision that counts no result has no such time.
    expect(
      editRefusalOf(
        gate({
          decision: counted(now + 1_000, { firstResult: "0" }),
          nowMs: now,
        })
      )
    ).toBeNull();
    expect(
      editRefusalOf(
        gate({
          decision: decision({ kind: "approve", nextResultTime: now + 1_000 }),
          nowMs: now,
        })
      )
    ).toBeNull();
  });
});

describe("an edit keeps the entry's media unless it is replaced", () => {
  const drop = {
    parts: [
      {
        part_id: 1,
        content: "Old words",
        media: [
          {
            url: "https://example.org/a.png",
            mime_type: "image/png",
            media_upload_id: "upload-1",
            width: 10,
          },
        ],
        // 6529.io lists no attached file for an entry on the 6529 Network.
        attachments: [],
      },
    ],
  } as unknown as ApiDrop;
  // The latest version's stored content, which has the attached file.
  const latest = {
    parts: [
      {
        content: "Old words",
        media: [{ url: "https://example.org/a.png", mime_type: "image/png" }],
        attachments: [{ attachment_id: "att-1" }],
      },
    ],
  };
  const request = (
    parts: ApiCreateDropRequest["parts"]
  ): ApiCreateDropRequest =>
    ({
      wave_id: "wave-1",
      title: "New title",
      parts,
      referenced_nfts: [],
      mentioned_users: [],
      metadata: [],
      signature: null,
    }) as unknown as ApiCreateDropRequest;

  it("reads each part's media from the drop and its attached files from the latest version's content", () => {
    expect(keptEntryParts(drop, latest)).toEqual([
      {
        media: [
          {
            url: "https://example.org/a.png",
            mime_type: "image/png",
            media_upload_id: "upload-1",
          },
        ],
        attachments: [{ attachment_id: "att-1" }],
      },
    ]);
  });

  it("puts them back in their part, so new words alone leave the media as they stand", () => {
    const kept = withKeptMedia(
      request([{ content: "New words", media: [] }]),
      keptEntryParts(drop, latest)
    );
    expect(kept.title).toBe("New title");
    expect(kept.parts).toEqual([
      {
        content: "New words",
        media: [
          {
            url: "https://example.org/a.png",
            mime_type: "image/png",
            media_upload_id: "upload-1",
          },
        ],
        attachments: [{ attachment_id: "att-1" }],
      },
    ]);
  });

  it("gives a part the edit dropped to the last part, and makes one for an empty edit", () => {
    const twoParts = {
      parts: [
        { media: [], attachments: [] },
        {
          media: [{ url: "https://example.org/b.mp4", mime_type: "video/mp4" }],
          attachments: [],
        },
      ],
    } as unknown as ApiDrop;
    expect(
      withKeptMedia(
        request([{ content: "Only part", media: [] }]),
        keptEntryParts(twoParts, {})
      ).parts[0]?.media
    ).toEqual([{ url: "https://example.org/b.mp4", mime_type: "video/mp4" }]);
    expect(
      withKeptMedia(request([]), keptEntryParts(twoParts, {})).parts
    ).toEqual([
      {
        content: null,
        media: [{ url: "https://example.org/b.mp4", mime_type: "video/mp4" }],
      },
    ]);
  });

  /** An image at a name, as a request names it. */
  const image = (name: string) => ({
    url: `https://example.org/${name}.png`,
    mime_type: "image/png",
  });
  /**
   * A drop with an image in each part, and its stored content with a file
   * in each.
   */
  const partsNamed = (names: readonly string[]) => ({
    drop: {
      parts: names.map((name) => ({ media: [image(name)], attachments: [] })),
    } as unknown as ApiDrop,
    stored: {
      parts: names.map((name) => ({
        attachments: [{ attachment_id: `att-${name}` }],
      })),
    },
  });

  it("gives the parts an edit dropped to its last part in the entry's order, media and attached files alike", () => {
    const { drop: threeParts, stored } = partsNamed(["a", "b", "c"]);
    const [part] = withKeptMedia(
      request([
        {
          content: "Only part",
          media: [image("new")],
          attachments: [{ attachment_id: "att-new" }],
        },
      ]),
      keptEntryParts(threeParts, stored)
    ).parts;
    expect(part?.media).toEqual([
      image("a"),
      image("b"),
      image("c"),
      image("new"),
    ]);
    expect(part?.attachments).toEqual([
      { attachment_id: "att-a" },
      { attachment_id: "att-b" },
      { attachment_id: "att-c" },
      { attachment_id: "att-new" },
    ]);
  });

  it("keeps each part's media and attached files in its own place when the edit has as many parts", () => {
    const { drop: twoParts, stored } = partsNamed(["a", "b"]);
    expect(
      withKeptMedia(
        request([
          { content: "One", media: [image("new")] },
          { content: "Two", media: [] },
        ]),
        keptEntryParts(twoParts, stored)
      ).parts
    ).toEqual([
      {
        content: "One",
        media: [image("a"), image("new")],
        attachments: [{ attachment_id: "att-a" }],
      },
      {
        content: "Two",
        media: [image("b")],
        attachments: [{ attachment_id: "att-b" }],
      },
    ]);
  });

  it("gives the files of a part the drop doesn't have to its last part", () => {
    const twoStoredParts = {
      parts: [
        { attachments: [{ attachment_id: "att-1" }] },
        { attachments: [{ attachment_id: "att-2" }, { name: "no id" }] },
      ],
    };
    expect(keptEntryParts(drop, twoStoredParts)[0]?.attachments).toEqual([
      { attachment_id: "att-1" },
      { attachment_id: "att-2" },
    ]);
  });
});

describe("words an edit left as they were", () => {
  it("puts back the entry's words only in a part that has some, so words added to a part without them go out", () => {
    const drop = {
      parts: [
        { part_id: 1, content: "Entry words  " },
        { part_id: 2, content: null },
        { part_id: 3, content: "   " },
      ],
    } as unknown as ApiDrop;
    // What the editor shows at its start and at Save: the author's words
    // went into the second and third parts in one paste each.
    const words = ["Entry words", "Author's words", "More words"];
    const request = {
      title: null,
      parts: words.map((content) => ({
        content,
        media: [],
        quoted_drop: null,
      })),
      referenced_nfts: [],
      mentioned_users: [],
      metadata: [],
      signature: null,
    } as unknown as ApiCreateDropRequest;
    const sent = withUntouchedWords(request, drop, words, words);
    expect(sent.parts.map((part) => part.content)).toEqual([
      "Entry words  ",
      "Author's words",
      "More words",
    ]);
    // The size limits are checked on the same words.
    expect(wordsSent(drop, words, words)).toEqual([
      "Entry words  ",
      "Author's words",
      "More words",
    ]);
  });

  it("checks a drop's size limits on the entry's own words in a part the author left as it was", () => {
    const drop = {
      parts: [{ part_id: 1, content: "Entry words  " }],
    } as unknown as ApiDrop;
    expect(wordsSent(drop, ["Entry words"], ["Entry words"])).toEqual([
      "Entry words  ",
    ]);
    // A part the author changed sends the editor's words.
    expect(wordsSent(drop, ["Entry words"], ["New words"])).toEqual([
      "New words",
    ]);
    // With no start the request stands as the editor wrote it.
    expect(wordsSent(drop, null, ["Entry words"])).toEqual(["Entry words"]);
  });
});
