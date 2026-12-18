import {
  chainWavesErrorMessage,
  chainWriteDetails,
  chainWriteFailure,
} from "@/components/chain-waves/chainWavesErrorMessage";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";

const CHARGED = "The change didn't go through, and its fee was still charged.";

/** A refusal from a block: the chain ran the write and charged its fee. */
const refused = (name: string) =>
  new ChainOperationError(
    "failed",
    `The 6529 Network refused this change: ${name}.`,
    name
  );

describe("chainWavesErrorMessage", () => {
  it("points only fee balance refusals to Wallets", () => {
    const error = (detail: number) =>
      new ChainGatewayError(
        422,
        "inadmissible",
        `0x0305 FEE_UNCOVERED, detail ${detail}`
      );
    const hint = "Open Wallets on your identity page and choose Get $fake6529.";
    expect(chainWavesErrorMessage("en-US", error(0))).toContain(hint);
    for (const field of [5, 13]) {
      expect(
        chainWavesErrorMessage("en-US", error((0x100 + field) * 0x10000))
      ).not.toContain(hint);
    }
    expect(
      chainWavesErrorMessage("en-US", refused("INSUFFICIENT_BALANCE"))
    ).not.toContain(hint);
    expect(chainWavesErrorMessage("en-US", refused("FEE_UNCOVERED"))).toBe(
      `${CHARGED} Not enough $fake6529 to pay the fee. ${hint}`
    );
  });

  it.each([
    ["OVER_CREDIT", "You don't have enough voting credit for this vote."],
    ["VOTING_CLOSED", "Voting is closed in this decision."],
    [
      "STALE_VERSION",
      "This changed on the 6529 Network since you opened it. Try again.",
    ],
    ["POLL_CLOSED", "This poll is closed."],
    ["DECISION_NOT_OPEN", "This decision isn't open."],
    ["ENTRY_NOT_IN_DECISION", "This entry isn't in this decision."],
  ])(
    "says %s in plain words, and that the fee was charged",
    (name, sentence) => {
      expect(chainWavesErrorMessage("en-US", refused(name))).toBe(
        `${CHARGED} ${sentence}`
      );
    }
  );

  it.each([
    ["an edit", "edit"],
    ["a vote", "vote"],
    ["an entry", "entry"],
    ["a decision", "decision"],
  ] as const)(
    "says the 6529 Network doesn't take %s its rules don't run, whether the node won't draft it or refuses it signed, and charged nothing",
    (_label, write) => {
      const notDrafted = new ChainGatewayError(
        422,
        "not_admitted",
        "rule version 16 doesn't run operation 0x060c version 1"
      );
      const refusedSigned = new ChainGatewayError(
        422,
        "inadmissible",
        "0x0106 UNKNOWN_OP, detail 0"
      );
      for (const refused of [notDrafted, refusedSigned]) {
        expect(chainWavesErrorMessage("en-US", refused, write)).toBe(
          "The 6529 Network doesn't take this change yet."
        );
      }
    }
  );

  it.each([
    ["a vote", "vote"],
    ["a ballot", "ballot"],
    ["a rating", "rating"],
    ["an entry", "entry"],
    ["a withdrawal", "withdrawal"],
    ["an edit", "edit"],
    ["a decision", "decision"],
  ] as const)(
    "says %s held while the connection catches up signed nothing, and charged nothing",
    (_label, write) => {
      expect(
        chainWavesErrorMessage(
          "en-US",
          new ChainOperationError("not_ready", "held"),
          write
        )
      ).toBe(
        "The 6529 Network connection is catching up, so nothing was signed. Try again once it has caught up."
      );
    }
  );

  it("says a stale vote changed when the chain names the vote it replaces, else that the decision changed", () => {
    /** A refusal naming body field `field` (P40: detail `field << 16`). */
    const stale = (field: number, inMessage: boolean) =>
      new ChainOperationError(
        "failed",
        inMessage
          ? `The 6529 Network refused this change: 0x0204 STALE_VERSION, detail ${field * 0x10000}.`
          : "The 6529 Network refused this change: STALE_VERSION.",
        "STALE_VERSION",
        {},
        inMessage
          ? {}
          : {
              status: {
                status: "failed",
                height: 100,
                result: {
                  code: 0x0204,
                  name: "STALE_VERSION",
                  detail: field * 0x10000,
                },
              },
            }
      );
    const vote = `${CHARGED} Your vote changed since this page read it. Try again.`;
    const general = `${CHARGED} This changed on the 6529 Network since you opened it. Try again.`;
    // priorVoteVersion, field 5: the vote changed.
    expect(chainWavesErrorMessage("en-US", stale(5, false))).toBe(vote);
    expect(chainWavesErrorMessage("en-US", stale(5, true))).toBe(vote);
    // expectedConfigVersion, field 2: the decision's settings changed.
    expect(chainWavesErrorMessage("en-US", stale(2, false))).toBe(general);
    expect(chainWavesErrorMessage("en-US", stale(2, true))).toBe(general);
    // Not a vote: as before.
    expect(chainWavesErrorMessage("en-US", stale(5, false), "ballot")).toBe(
      general
    );
  });

  it("says a stale ballot, wave REP change or entry changed since it was opened", () => {
    for (const write of ["ballot", "rating", "entry"] as const) {
      expect(
        chainWavesErrorMessage("en-US", refused("STALE_VERSION"), write)
      ).toBe(
        `${CHARGED} This changed on the 6529 Network since you opened it. Try again.`
      );
    }
  });

  it("says the fee only once the refusing block is final, when the node says", () => {
    const withStatus = (final: boolean | undefined) =>
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: OVER_CREDIT.",
        "OVER_CREDIT",
        {},
        {
          status: {
            status: "failed",
            height: 100,
            ...(final === undefined ? {} : { final }),
          },
        }
      );
    const reason = "You don't have enough voting credit for this vote.";
    // Not final yet: the refusal may not stand, so no fee is named.
    expect(chainWavesErrorMessage("en-US", withStatus(false))).toBe(reason);
    expect(chainWavesErrorMessage("en-US", withStatus(true))).toContain(
      CHARGED
    );
    // A node that doesn't say: as today.
    expect(chainWavesErrorMessage("en-US", withStatus(undefined))).toContain(
      CHARGED
    );
  });

  it("says nothing of a fee for a refusal before anything was sent", () => {
    expect(
      chainWavesErrorMessage(
        "en-US",
        new ChainOperationError(
          "rejected",
          "Voting is closed in this decision."
        )
      )
    ).toBe("Voting is closed in this decision.");
  });

  it.each([
    ["vote", "You can't vote in this decision."],
    ["ballot", "You can't answer this poll."],
    ["rating", "You can't rate this wave."],
  ] as const)("words NOT_ELIGIBLE for a %s", (write, sentence) => {
    expect(
      chainWavesErrorMessage("en-US", refused("NOT_ELIGIBLE"), write)
    ).toBe(`${CHARGED} ${sentence}`);
  });

  it.each([
    ["NOT_ELIGIBLE", "You can't enter this decision."],
    [
      "ENTRY_LIMIT",
      "You already have as many entries in this decision as it allows.",
    ],
    ["ACTIVE_ENTRY_LIMIT", "This decision has as many entries as it can take."],
    ["PARTICIPATION_CLOSED", "This decision isn't taking entries right now."],
    ["DECISION_NOT_OPEN", "This decision isn't taking entries."],
    ["NOT_FOUND", "This decision isn't on the 6529 Network."],
    ["WAVE_CLOSED", "This wave is closed."],
    [
      "RESULT_PENDING",
      "This decision's result hasn't been counted yet, so this can't change until it is.",
    ],
  ])("words %s for an entry", (name, sentence) => {
    expect(chainWavesErrorMessage("en-US", refused(name), "entry")).toBe(
      `${CHARGED} ${sentence}`
    );
  });

  it.each([
    [
      "ENTRY_NOT_ACTIVE",
      "This entry is no longer in the running, so it can't be withdrawn.",
    ],
    ["NOT_AUTHORIZED_FOR_OBJECT", "Only the entry's author can withdraw it."],
    ["NOT_FOUND", "This entry isn't on the 6529 Network."],
  ])("words %s for a withdrawal", (name, sentence) => {
    expect(chainWavesErrorMessage("en-US", refused(name), "withdrawal")).toBe(
      `${CHARGED} ${sentence}`
    );
  });

  it.each([
    [
      "NOT_AUTHORIZED_FOR_OBJECT",
      "Only a wave manager can create or open a decision here.",
    ],
    ["NOT_FOUND", "This wave or decision isn't on the 6529 Network."],
    ["DECISION_LIMIT", "This wave has as many decisions as it can hold."],
    [
      "CATEGORY_NOT_FOUND",
      "This REP category isn't on the 6529 Network yet. Choose one people have rated in.",
    ],
    [
      "TARGET_INACTIVE",
      "The identity whose REP this decision counts isn't on the 6529 Network yet.",
    ],
    [
      "GROUP_NOT_FOUND",
      "A group this decision uses isn't on the 6529 Network yet.",
    ],
    [
      "SCHEDULE_IN_PAST",
      "This draft's first result time has passed, so it can't be opened.",
    ],
    [
      "DECISION_NOT_DRAFT",
      "This draft changed on the 6529 Network since you opened it. Reload the page.",
    ],
    [
      "STALE_VERSION",
      "This changed on the 6529 Network since you opened it. Reload the page.",
    ],
  ])("words %s for a decision", (name, sentence) => {
    expect(chainWavesErrorMessage("en-US", refused(name), "decision")).toBe(
      `${CHARGED} ${sentence}`
    );
  });

  it("keeps a vote's wording for the names entries word their own way", () => {
    expect(chainWavesErrorMessage("en-US", refused("ENTRY_NOT_ACTIVE"))).toBe(
      `${CHARGED} This entry no longer takes votes.`
    );
    expect(chainWavesErrorMessage("en-US", refused("NOT_FOUND"))).toBe(
      `${CHARGED} This isn't on the 6529 Network.`
    );
    expect(chainWavesErrorMessage("en-US", refused("NOT_ELIGIBLE"))).toBe(
      `${CHARGED} You can't vote in this decision.`
    );
  });

  it("reads the name from the gateway's wording when the error carries no name", () => {
    expect(
      chainWavesErrorMessage(
        "en-US",
        new Error("refused: 0x2603 OVER_CREDIT, detail 0")
      )
    ).toBe("You don't have enough voting credit for this vote.");
  });

  it("words other refusals as the identity flows do", () => {
    expect(chainWavesErrorMessage("en-US", refused("SELF_RATING"))).not.toMatch(
      /SELF_RATING/
    );
  });

  it("takes a caller's own words for a refusal it names, and the shared ones for the rest", () => {
    const own = (name: string) =>
      name === "NOT_FOUND" ? "Own words." : undefined;
    expect(
      chainWavesErrorMessage("en-US", refused("NOT_FOUND"), "settings", own)
    ).toBe(`${CHARGED} Own words.`);
    expect(
      chainWavesErrorMessage("en-US", refused("OVER_CREDIT"), "settings", own)
    ).toBe(`${CHARGED} You don't have enough voting credit for this vote.`);
    expect(
      chainWriteFailure(
        "en-US",
        refused("NOT_FOUND"),
        "Please try again.",
        "settings",
        own
      )
    ).toBe(`${CHARGED} Own words.`);
    // Not asked for an error that names no refusal.
    const never = jest.fn();
    chainWavesErrorMessage(
      "en-US",
      new Error("Request failed with status 500"),
      "settings",
      never
    );
    expect(never).not.toHaveBeenCalled();
  });

  it("is null when the wallet prompt was declined", () => {
    expect(
      chainWavesErrorMessage(
        "en-US",
        Object.assign(new Error("User rejected the request."), { code: 4001 })
      )
    ).toBeNull();
  });
});

describe("an entry edit's refusals", () => {
  const WINDOW =
    "The 15 minutes to edit this entry are over, so it can't be edited any more.";

  it.each([
    ["EDIT_WINDOW_CLOSED", WINDOW], // 0x261E
    [
      "NOT_A_PAYMENT", // 0x0432
      "Your wallet's spending rules stopped this change. Edit the entry from a wallet of your identity that has no spending rules.",
    ],
    [
      "STALE_VERSION", // 0x1001
      "This entry changed since you opened it, most likely because another edit went in first. Reload the page to see it.",
    ],
    [
      "ENTRY_NOT_ACTIVE", // 0x2609
      "This entry is no longer in the running, so it can't be edited.",
    ],
    [
      "RESULT_PENDING", // 0x2601, as for an entry
      "This decision's result hasn't been counted yet, so this can't change until it is.",
    ],
    [
      "PARTICIPATION_CLOSED", // 0x2608, as for an entry
      "This decision isn't taking entries right now, so its entries can't be edited.",
    ],
    [
      "NOT_ELIGIBLE", // 0x260A, as for an entry
      "You aren't in the group that can enter this decision, so you can't edit this entry.",
    ],
  ])("words %s for an edit, and that the fee was charged", (name, sentence) => {
    expect(chainWavesErrorMessage("en-US", refused(name), "edit")).toBe(
      `${CHARGED} ${sentence}`
    );
  });

  it("keeps the words of an edit this page refused before signing, which say nothing was signed", () => {
    const stale =
      "This entry changed since you opened it. Nothing was signed. Reload the page to edit its latest version.";
    const soon =
      "This decision is about to count its result, so its entries can't be edited now. Try again in a few minutes.";
    expect(
      chainWavesErrorMessage(
        "en-US",
        new ChainOperationError("rejected", stale, "STALE_VERSION"),
        "edit"
      )
    ).toBe(stale);
    expect(
      chainWavesErrorMessage(
        "en-US",
        new ChainOperationError("rejected", soon, "RESULT_PENDING"),
        "edit"
      )
    ).toBe(soon);
    // The chain's refusal in a block keeps its own words and the fee.
    expect(
      chainWavesErrorMessage("en-US", refused("RESULT_PENDING"), "edit")
    ).toBe(
      `${CHARGED} This decision's result hasn't been counted yet, so this can't change until it is.`
    );
  });

  it("says the window is over in its own words, never the general sentence", () => {
    const general = chainWavesErrorMessage(
      "en-US",
      refused("EDIT_WINDOW_CLOSED"),
      "vote"
    );
    expect(general ?? "").not.toContain(WINDOW);
    // Refused before anything was sent: no fee is mentioned.
    expect(
      chainWavesErrorMessage(
        "en-US",
        new ChainOperationError("rejected", WINDOW, "EDIT_WINDOW_CLOSED"),
        "edit"
      )
    ).toBe(WINDOW);
    expect(
      chainWavesErrorMessage(
        "en-US",
        new Error("refused: 0x261e EDIT_WINDOW_CLOSED, detail 0"),
        "edit"
      )
    ).toBe(WINDOW);
  });
});

describe("chainWriteFailure and chainWriteDetails", () => {
  it("gives the chain's reason and no second line for a write that went there", () => {
    const error = refused("OVER_CREDIT");
    expect(chainWriteFailure("en-US", error, "Please try again.")).toBe(
      `${CHARGED} You don't have enough voting credit for this vote.`
    );
    // 6529.io's sanitizer would read "6529 Network" as a connection error.
    expect(chainWriteDetails(error)).toBeUndefined();
    expect(
      chainWriteDetails(
        new ChainOperationError(
          "rejected",
          "None of this identity's wallets holds TDH, so it has no ballot in this poll."
        )
      )
    ).toBeUndefined();
  });

  it("keeps 6529.io's own wording for a write that didn't go to the chain", () => {
    const error = new Error("Request failed with status 500");
    expect(chainWriteFailure("en-US", error, "Please try again.")).toBe(
      "Please try again."
    );
    expect(chainWriteDetails(error)).not.toBeUndefined();
  });

  it("says 6529.io's refusal because the wave moved once, with no try again", () => {
    // The API's WAVES_ON_CHAIN refusal: final, so retrying can't help.
    const error = new Error(
      "This wave moved to the 6529 Network, so this change is made there now, not through this route."
    );
    expect(
      chainWriteFailure("en-US", error, "Please try again.", "withdrawal")
    ).toBe(
      "This wave moved to the 6529 Network, so this change can't be made on this site."
    );
    expect(chainWriteDetails(error)).toBeUndefined();
  });
});

describe("a decision's pause, resume or archive refusals", () => {
  it.each([
    [
      "0x1002",
      "NOT_FOUND",
      "This decision or its pause isn't on the 6529 Network.",
    ],
    [
      "0x1004",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "Only a wave manager can pause, resume or archive a decision here, and only the wave's controller can archive one that has been published.",
    ],
    [
      "0x1001",
      "STALE_VERSION",
      "This decision changed on the 6529 Network since you opened it. Reload the page.",
    ],
    [
      "0x2606",
      "DECISION_NOT_OPEN",
      "This decision can't take that change now. Reload the page to see where it stands.",
    ],
    [
      "0x2610",
      "PAUSE_IN_PAST",
      "The pause's start time came before a block took it, so it didn't go in. Try again.",
    ],
    ["0x2611", "PAUSE_ENDED", "This pause has already ended."],
    [
      "0x2613",
      "PAUSE_LIMIT",
      "This decision has as many pauses as the 6529 Network allows.",
    ],
    [
      "0x2503",
      "DESIGNATED",
      "This decision is the wave's designated decision, so it can't be archived.",
    ],
  ])(
    "words %s %s in its own sentence, and the fee once a final block refused it",
    (code, name, sentence) => {
      expect(
        chainWavesErrorMessage(
          "en-US",
          new Error(`refused: ${code} ${name}, detail 0`),
          "decisionAdmin"
        )
      ).toBe(sentence);
      expect(
        chainWavesErrorMessage("en-US", refused(name), "decisionAdmin")
      ).toBe(`${CHARGED} ${sentence}`);
    }
  );
});
