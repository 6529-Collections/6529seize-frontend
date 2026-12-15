import type { Hex } from "viem";
import {
  heldDecisionIn,
  heldDecisionOpenIn,
  heldEntryIn,
  pendingVotes,
  setVoteStages,
  subscribeVoteStages,
  voteStagesOf,
} from "@/lib/chain-waves/heldWrites";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

/** The viewer's wallet, as records keep it, and another identity's. */
const ME = "0xaaaa";
const OTHER = "0xbbbb";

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
  wallet: ME,
  seenAt: 1_000,
  misses: 0,
  lapses: 0,
  ...extra,
});

describe("the entry a wave holds back", () => {
  it("is the newest entry there whose block isn't final", () => {
    const older = record({ seenAt: 1_000 });
    const newer = record({ seenAt: 2_000, phase: "waiting" });
    expect(heldEntryIn([older, newer], "wave-1", ME)).toBe(newer);
  });

  it("is the entry again once the block that refused it wasn't kept", () => {
    const waiting = record({ phase: "waiting", resultName: null });
    expect(heldEntryIn([waiting], "wave-1", ME)).toBe(waiting);
  });

  it("is none for a refusal in a block not final: nothing says it is done", () => {
    expect(
      heldEntryIn([record({ resultName: "ENTRY_LIMIT" })], "wave-1", ME)
    ).toBeNull();
  });

  it("is only the viewer's: none for another identity, an unknown signer, or no viewer", () => {
    expect(heldEntryIn([record({})], "wave-1", "0xAAAA")).not.toBeNull();
    expect(heldEntryIn([record({ wallet: OTHER })], "wave-1", ME)).toBeNull();
    expect(heldEntryIn([record({ wallet: null })], "wave-1", ME)).toBeNull();
    expect(heldEntryIn([record({})], "wave-1", null)).toBeNull();
  });

  it("is none in another wave, for another write, or with no wave", () => {
    expect(heldEntryIn([record({ scope: "wave-2" })], "wave-1", ME)).toBeNull();
    expect(
      heldEntryIn([record({ primaryType: "VoteSet" })], "wave-1", ME)
    ).toBeNull();
    expect(heldEntryIn([record({})], null, ME)).toBeNull();
  });
});

describe("the decision a page offers to open, not to make again", () => {
  const decision = (extra: Partial<InBlockRecord>) =>
    record({ primaryType: "DecisionCreate", ...extra });

  it("is the viewer's newest new decision in the wave whose block isn't final", () => {
    const older = decision({ seenAt: 1_000 });
    const newer = decision({ seenAt: 2_000, phase: "waiting" });
    expect(heldDecisionIn([older, newer], "wave-1", ME)).toBe(newer);
  });

  it("is none for an entry, a refusal, another identity, another wave or no viewer", () => {
    expect(heldDecisionIn([record({})], "wave-1", ME)).toBeNull();
    expect(
      heldDecisionIn(
        [decision({ resultName: "NOT_AUTHORIZED_FOR_OBJECT" })],
        "wave-1",
        ME
      )
    ).toBeNull();
    expect(
      heldDecisionIn([decision({ wallet: OTHER })], "wave-1", ME)
    ).toBeNull();
    expect(
      heldDecisionIn([decision({ scope: "wave-2" })], "wave-1", ME)
    ).toBeNull();
    expect(heldDecisionIn([decision({})], "wave-1", null)).toBeNull();
  });

  it("doesn't hold an entry back", () => {
    expect(heldEntryIn([decision({})], "wave-1", ME)).toBeNull();
  });
});

describe("the step 2 a page follows when it opens again", () => {
  const opening = (extra: Partial<InBlockRecord>) =>
    record({ primaryType: "DecisionOpen", ...extra });

  it("is the viewer's newest step 2 in the wave whose block isn't final", () => {
    const older = opening({ seenAt: 1_000 });
    const newer = opening({ seenAt: 2_000 });
    expect(heldDecisionOpenIn([older, newer], "wave-1", ME)).toBe(newer);
  });

  it("is none for a step 1, another identity, another wave or no viewer", () => {
    expect(
      heldDecisionOpenIn(
        [record({ primaryType: "DecisionCreate" })],
        "wave-1",
        ME
      )
    ).toBeNull();
    expect(
      heldDecisionOpenIn([opening({ wallet: OTHER })], "wave-1", ME)
    ).toBeNull();
    expect(
      heldDecisionOpenIn([opening({ scope: "wave-2" })], "wave-1", ME)
    ).toBeNull();
    expect(heldDecisionOpenIn([opening({})], "wave-1", null)).toBeNull();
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
        0,
        ME
      )
    ).toEqual(new Map([["drop-1", 9]]));
  });

  it("keeps a final vote until its time, behind a newer one", () => {
    const recent = [
      { dropId: "drop-1", amount: 3, seenAt: 500, until: 10, wallet: ME },
    ];
    expect(pendingVotes([], recent, 5, ME)).toEqual(new Map([["drop-1", 3]]));
    expect(pendingVotes([], recent, 10, ME)).toEqual(new Map());
    expect(pendingVotes([vote({ seenAt: 600 })], recent, 5, ME)).toEqual(
      new Map([["drop-1", 5]])
    );
  });

  it("shows only the viewer's votes, followed or recent", () => {
    const recent = [
      { dropId: "drop-2", amount: 3, seenAt: 500, until: 10, wallet: OTHER },
      { dropId: "drop-3", amount: 4, seenAt: 500, until: 10, wallet: null },
    ];
    expect(
      pendingVotes(
        [vote({ wallet: OTHER }), vote({ scope: "drop-4", wallet: null })],
        recent,
        5,
        ME
      )
    ).toEqual(new Map());
    expect(pendingVotes([vote({})], [], 5, null)).toEqual(new Map());
    expect(pendingVotes([vote({})], [], 5, "0xAAAA")).toEqual(
      new Map([["drop-1", 5]])
    );
  });

  it("gives each shown vote its stage for its hover detail, and none to a refusal", () => {
    const recent = [
      { dropId: "drop-9", amount: 3, seenAt: 500, until: 10, wallet: ME },
    ];
    expect(
      voteStagesOf(
        [
          vote({}),
          vote({ scope: "drop-2", phase: "waiting" }),
          vote({ scope: "drop-3", resultName: "OVER_CREDIT" }),
          vote({ scope: "drop-4", wallet: OTHER }),
        ],
        recent,
        5,
        ME
      )
    ).toEqual(
      new Map([
        ["drop-9", { stage: "final", amount: 3 }],
        ["drop-1", { stage: "in_block", amount: 5, height: 100 }],
        ["drop-2", { stage: "waiting", amount: 5 }],
      ])
    );
    expect(voteStagesOf([vote({})], [], 5, null)).toEqual(new Map());
  });

  it("leaves out a vote refused in a block not final", () => {
    expect(
      pendingVotes([vote({ resultName: "OVER_CREDIT" })], [], 0, ME)
    ).toEqual(new Map());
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
        0,
        ME
      )
    ).toEqual(new Map());
  });

  it("gives a shown vote the block of the viewer's newest vote, a final one's too", () => {
    expect(
      voteStagesOf(
        [
          vote({ height: 100, seenAt: 1_000 }),
          vote({ amount: 3, height: 106, seenAt: 2_000 }),
          vote({ height: 108, seenAt: 3_000 }),
          // Another identity's later vote doesn't move the viewer's.
          vote({ height: 90, seenAt: 4_000, wallet: OTHER }),
        ],
        [
          {
            dropId: "drop-9",
            amount: 3,
            seenAt: 500,
            until: 10,
            wallet: ME,
            height: 77,
          },
        ],
        5,
        ME
      )
    ).toEqual(
      new Map([
        ["drop-9", { stage: "final", amount: 3, height: 77 }],
        ["drop-1", { stage: "in_block", amount: 5, height: 108 }],
      ])
    );
  });

  it("tells the displays when a shown vote moves to another block", () => {
    const heard = jest.fn();
    const stop = subscribeVoteStages(heard);
    setVoteStages(
      new Map([["drop-1", { stage: "in_block", amount: 5, height: 100 }]])
    );
    setVoteStages(
      new Map([["drop-1", { stage: "in_block", amount: 5, height: 100 }]])
    );
    expect(heard).toHaveBeenCalledTimes(1);
    setVoteStages(
      new Map([["drop-1", { stage: "in_block", amount: 5, height: 101 }]])
    );
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    setVoteStages(new Map());
  });
});
