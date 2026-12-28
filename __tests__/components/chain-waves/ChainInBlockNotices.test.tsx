import type { Hex } from "viem";
import { inBlockNotice } from "@/components/chain-waves/inBlockNotice";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const record = (
  phase: InBlockRecord["phase"],
  extra: Partial<InBlockRecord> = {}
): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "SubmissionCreate",
  expiresAt: Date.UTC(2026, 11, 4, 18, 30),
  height: 100,
  block: null,
  phase,
  resultName: null,
  seenAt: 0,
  misses: 2,
  lapses: 0,
  scope: null,
  amount: null,
  wallet: null,
  ...extra,
});

const BEFORE = Date.UTC(2026, 11, 4, 18, 0);
const AFTER = Date.UTC(2026, 11, 4, 19, 0);

describe("what the sender is told as a write a block took moves on", () => {
  it("reports expiry without saying a never-included rating lost a block", () => {
    const pending = record("lapsed", {
      primaryType: "RatingSet",
      height: 0,
      write: null,
      scope: "rating:a",
    });
    expect(inBlockNotice("en-US", pending, "waiting", AFTER)).toMatchObject({
      type: "warning",
      description:
        "The change expired before the 6529 Network took it. Try again.",
    });
  });

  it("names the write, and waits for a block until its expiry, then without the time", async () => {
    const before = await inBlockNotice(
      "en-US",
      record("waiting"),
      "in_block",
      BEFORE
    );
    expect(before).toMatchObject({
      type: "warning",
      title: "Your entry: Waiting for a block",
    });
    expect(String(before?.description)).toMatch(
      /^The block it was in wasn't kept\. It can still go into a later block until .+\.$/
    );
    expect(
      await inBlockNotice(
        "en-US",
        record("waiting", { primaryType: "VoteSet" }),
        "in_block",
        AFTER
      )
    ).toEqual({
      type: "warning",
      title: "Your vote: Waiting for a block",
      description: "The block it was in wasn't kept.",
    });
  });

  it("asks the sender to check the wave before sending again once its time passed", async () => {
    expect(
      await inBlockNotice(
        "en-US",
        record("lapsed", { primaryType: "PollBallotSet" }),
        "waiting",
        AFTER
      )
    ).toEqual({
      type: "warning",
      title: "Your poll answer",
      description:
        "The block it was in wasn't kept. Check whether it appears in the wave before you send it again.",
    });
  });

  it("says done again when a later block takes it", async () => {
    expect(
      await inBlockNotice("en-US", record("in_block"), "waiting", BEFORE)
    ).toEqual({
      type: "success",
      title: "Your entry: Done",
      description: "Final in a few minutes.",
    });
    expect(
      await inBlockNotice("en-US", record("in_block"), "in_block", BEFORE)
    ).toBeNull();
  });

  it("says done when it goes final straight from waiting, and nothing when it was done", async () => {
    expect(
      await inBlockNotice(
        "en-US",
        record("final", { primaryType: "RatingSet" }),
        "waiting",
        BEFORE
      )
    ).toEqual({ type: "success", title: "Your wave REP: Done" });
    expect(
      await inBlockNotice("en-US", record("final"), "in_block", BEFORE)
    ).toBeNull();
  });

  it("says done when a refusal in a block not final didn't stand", async () => {
    // A later block took it OK: done, with the note until final.
    expect(
      await inBlockNotice(
        "en-US",
        record("in_block", { primaryType: "VoteSet" }),
        "in_block",
        BEFORE,
        true
      )
    ).toEqual({
      type: "success",
      title: "Your vote: Done",
      description: "Final in a few minutes.",
    });
    // Final straight from the refusal: done.
    expect(
      await inBlockNotice(
        "en-US",
        record("final", { primaryType: "VoteSet" }),
        "in_block",
        BEFORE,
        true
      )
    ).toEqual({ type: "success", title: "Your vote: Done" });
  });

  it("says nothing when a block not final refuses it, from waiting or from done", async () => {
    const refused = record("in_block", {
      primaryType: "VoteSet",
      resultName: "STALE_VERSION",
    });
    // Back from a block not kept, into a block that refused it: not done.
    expect(await inBlockNotice("en-US", refused, "waiting", BEFORE)).toBeNull();
    // Done, then a block not final refused it: not done, nor yet failed.
    expect(
      await inBlockNotice("en-US", refused, "in_block", BEFORE)
    ).toBeNull();
    // Refused again after a refusal: still nothing.
    expect(
      await inBlockNotice("en-US", refused, "in_block", BEFORE, true)
    ).toBeNull();
  });

  it("says a refusal with the fee charged, in the write's own words", async () => {
    const notice = await inBlockNotice(
      "en-US",
      record("failed", { resultName: "ENTRY_LIMIT" }),
      "waiting",
      BEFORE
    );
    expect(notice).toMatchObject({
      type: "error",
      title: "Your entry: Failed",
    });
    expect(String(notice?.description)).toContain(
      "You already have as many entries in this decision as it allows."
    );
  });

  it("names a settings change, and words its refusal as settings do", async () => {
    const notice = await inBlockNotice(
      "en-US",
      record("failed", {
        primaryType: "WavePolicyReplace",
        resultName: "NOT_AUTHORIZED_FOR_OBJECT",
      }),
      "waiting",
      BEFORE
    );
    expect(notice).toMatchObject({
      type: "error",
      title: "Your settings change: Failed",
    });
    expect(String(notice?.description)).toContain(
      "The 6529 Network didn't take this change from you."
    );
    expect(
      await inBlockNotice(
        "en-US",
        record("final", { primaryType: "WavePolicyReplace" }),
        "waiting",
        BEFORE
      )
    ).toEqual({ type: "success", title: "Your settings change: Done" });
  });

  it("names a disqualification, and gives its refusals in its own words", async () => {
    const disqualify = { primaryType: "ModerationDecide" } as const;
    expect(
      await inBlockNotice(
        "en-US",
        record("waiting", disqualify),
        "in_block",
        AFTER
      )
    ).toMatchObject({ title: "Your disqualification: Waiting for a block" });
    const notActive = await inBlockNotice(
      "en-US",
      record("failed", { ...disqualify, resultName: "ENTRY_NOT_ACTIVE" }),
      "in_block",
      AFTER
    );
    expect(notActive).toMatchObject({
      type: "error",
      title: "Your disqualification: Failed",
    });
    expect(String(notActive?.description)).toContain(
      "This entry is no longer in the running, so it can't be disqualified."
    );
    expect(String(notActive?.description)).not.toContain("takes votes");
    const notModerator = await inBlockNotice(
      "en-US",
      record("failed", {
        ...disqualify,
        resultName: "NOT_AUTHORIZED_FOR_OBJECT",
      }),
      "in_block",
      AFTER
    );
    expect(String(notModerator?.description)).toContain(
      "Only a wave manager or moderator can disqualify an entry here."
    );
  });

  it("names a new poll, and gives its refusals in a poll's own words", async () => {
    const poll = { primaryType: "PollCreate" } as const;
    expect(
      await inBlockNotice("en-US", record("final", poll), "waiting", BEFORE)
    ).toEqual({ type: "success", title: "Your poll: Done" });
    for (const [resultName, sentence] of [
      [
        "POLL_LIMIT",
        "This wave already has 16 open polls. Wait for one to close.",
      ],
      ["NOT_FOUND", "This wave isn't on the 6529 Network."],
      ["WAVE_CLOSED", "This wave is closed, so it can't take new polls."],
      [
        "NOT_AUTHORIZED_FOR_OBJECT",
        "Only the wave's creator and admins can make polls here.",
      ],
      [
        "STALE_VERSION",
        "The daily TDH update ran while you were signing, so the poll wasn't made. Send it again.",
      ],
    ] as const) {
      const notice = await inBlockNotice(
        "en-US",
        record("failed", { ...poll, resultName }),
        "in_block",
        AFTER
      );
      expect(notice).toMatchObject({
        type: "error",
        title: "Your poll: Failed",
      });
      expect(String(notice?.description)).toContain(sentence);
    }
  });

  it("names a count of a result, and gives its refusals in the count's words", async () => {
    const count = { primaryType: "SettlementRequest" } as const;
    expect(
      await inBlockNotice("en-US", record("waiting", count), "in_block", AFTER)
    ).toMatchObject({ title: "Your result count: Waiting for a block" });
    const late = await inBlockNotice(
      "en-US",
      record("failed", { ...count, resultName: "RESULT_NOT_DUE" }),
      "in_block",
      AFTER
    );
    expect(late).toMatchObject({
      type: "error",
      title: "Your result count: Failed",
    });
    expect(String(late?.description)).toContain(
      "Someone else counted this result first."
    );
    const closed = await inBlockNotice(
      "en-US",
      record("failed", { ...count, resultName: "DECISION_NOT_OPEN" }),
      "in_block",
      AFTER
    );
    // An archived decision whose waiting result someone else closed is
    // refused this way too.
    expect(String(closed?.description)).toContain(
      "This decision has no result waiting any more. It was counted or closed before your count arrived."
    );
    expect(
      await inBlockNotice("en-US", record("final", count), "waiting", BEFORE)
    ).toEqual({ type: "success", title: "Your result count: Done" });
  });

  it("names an identity change or a REP or NIC rating as a change, in identity words", async () => {
    // A REP or NIC rating shares RatingSet with wave REP; it names itself.
    const named = { primaryType: "RatingSet", write: null } as const;
    expect(
      await inBlockNotice("en-US", record("waiting", named), "in_block", AFTER)
    ).toEqual({
      type: "warning",
      title: "Your change: Waiting for a block",
      description: "The block it was in wasn't kept.",
    });
    expect(
      await inBlockNotice("en-US", record("lapsed", named), "waiting", AFTER)
    ).toEqual({
      type: "warning",
      title: "Your change",
      description:
        "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again.",
    });
    expect(
      await inBlockNotice(
        "en-US",
        record("failed", { ...named, resultName: "STALE_VERSION" }),
        "in_block",
        AFTER
      )
    ).toEqual({
      type: "error",
      title: "Your change: Failed",
      description:
        "The change didn't go through, and its fee was still charged. This changed since the page loaded. Reload and try again.",
    });
    // Without a name of its own, RatingSet is wave REP.
    expect(
      await inBlockNotice(
        "en-US",
        record("waiting", { primaryType: "RatingSet" }),
        "in_block",
        AFTER
      )
    ).toMatchObject({ title: "Your wave REP: Waiting for a block" });
  });

  it("names a write it doesn't know as a change", async () => {
    expect(
      await inBlockNotice(
        "en-US",
        record("lapsed", { primaryType: "Other" }),
        "waiting",
        AFTER
      )
    ).toMatchObject({ title: "Your change" });
  });
});

describe("a decision's pause, resume or archive", () => {
  const CHARGED =
    "The change didn't go through, and its fee was still charged.";

  it("names a pause, and words a final refusal in the decision admin sentences", async () => {
    expect(
      await inBlockNotice(
        "en-US",
        record("failed", {
          primaryType: "WavePauseSet",
          resultName: "PAUSE_LIMIT",
        }),
        "in_block",
        AFTER
      )
    ).toEqual({
      type: "error",
      title: "Your pause: Failed",
      description: `${CHARGED} This decision has as many pauses as the 6529 Network allows.`,
    });
  });

  it("names a resume or an archive as a decision change", async () => {
    expect(
      await inBlockNotice(
        "en-US",
        record("failed", {
          primaryType: "DecisionArchive",
          resultName: "DESIGNATED",
        }),
        "in_block",
        AFTER
      )
    ).toEqual({
      type: "error",
      title: "Your decision change: Failed",
      description: `${CHARGED} This decision is the wave's designated decision, so it can't be archived.`,
    });
    expect(
      await inBlockNotice(
        "en-US",
        record("waiting", { primaryType: "WavePauseRemove" }),
        "in_block",
        AFTER
      )
    ).toMatchObject({ title: "Your decision change: Waiting for a block" });
  });
});
