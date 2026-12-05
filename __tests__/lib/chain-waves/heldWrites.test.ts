import type { Hex } from "viem";
import { heldEntryIn, pendingVotes } from "@/lib/chain-waves/heldWrites";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const record = (extra: Partial<InBlockRecord>): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "SubmissionCreate",
  expiresAt: 2_000,
  height: 100,
  block: null,
  phase: "in_block",
  resultName: null,
  scope: "wave-1",
  amount: null,
  seenAt: 1_000,
  misses: 0,
  lapses: 0,
  ...extra,
});

describe("the entry a wave holds back", () => {
  it("is the newest entry there whose block isn't final", () => {
    const older = record({ seenAt: 1_000 });
    const newer = record({ seenAt: 2_000, phase: "waiting" });
    expect(heldEntryIn([older, newer], "wave-1")).toBe(newer);
  });

  it("is none for a refusal in a block not final: nothing says it is done", () => {
    expect(
      heldEntryIn([record({ resultName: "ENTRY_LIMIT" })], "wave-1")
    ).toBeNull();
  });

  it("is none in another wave, for another write, or with no wave", () => {
    expect(heldEntryIn([record({ scope: "wave-2" })], "wave-1")).toBeNull();
    expect(
      heldEntryIn([record({ primaryType: "VoteSet" })], "wave-1")
    ).toBeNull();
    expect(heldEntryIn([record({})], null)).toBeNull();
  });
});

describe("the viewer's votes to show over 6529.io's lists", () => {
  const vote = (extra: Partial<InBlockRecord>) =>
    record({ primaryType: "VoteSet", scope: "drop-1", amount: 5, ...extra });

  it("shows each vote followed, the newest on a drop winning", () => {
    expect(
      pendingVotes(
        [vote({ seenAt: 1_000 }), vote({ seenAt: 2_000, amount: 9 })],
        [],
        0
      )
    ).toEqual(new Map([["drop-1", 9]]));
  });

  it("keeps a final vote until its time, behind a newer one", () => {
    const recent = [{ dropId: "drop-1", amount: 3, seenAt: 500, until: 10 }];
    expect(pendingVotes([], recent, 5)).toEqual(new Map([["drop-1", 3]]));
    expect(pendingVotes([], recent, 10)).toEqual(new Map());
    expect(pendingVotes([vote({ seenAt: 600 })], recent, 5)).toEqual(
      new Map([["drop-1", 5]])
    );
  });

  it("leaves out a vote refused in a block not final", () => {
    expect(pendingVotes([vote({ resultName: "OVER_CREDIT" })], [], 0)).toEqual(
      new Map()
    );
  });

  it("leaves out votes with no drop or amount, and settled ones", () => {
    expect(
      pendingVotes(
        [
          vote({ scope: null }),
          vote({ amount: null }),
          vote({ phase: "final" }),
        ],
        [],
        0
      )
    ).toEqual(new Map());
  });
});
