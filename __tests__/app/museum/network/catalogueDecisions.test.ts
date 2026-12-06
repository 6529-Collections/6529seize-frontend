import {
  decisionKindName,
  decisionName,
  decisionNameShowsKind,
  decisionTitle,
} from "@/components/museum/catalogue/decisionName";
import { statusWord } from "@/components/museum/catalogue/StatusLabel";
import {
  decisionDescription,
  decisionLead,
  decisionLeadText,
  decisionTypeWord,
  votersText,
} from "@/app/museum/network/decisions/decisionLead";
import {
  decisionFilterOptions,
  filterDecisions,
  filterParamValue,
  parseDecisionFilters,
  sortDecisionsNewestFirst,
  visibleFilters,
} from "@/app/museum/network/decisions/decisionList";
import type {
  CatalogueDecision,
  CatalogueLink,
} from "@/lib/museum/catalogue/types";

function decision(
  overrides: Partial<CatalogueDecision> & Pick<CatalogueDecision, "id">
): CatalogueDecision {
  return {
    href: `/museum/network/decisions/${overrides.id}`,
    title: `Decision ${overrides.id}`,
    titled: true,
    type: "giftAcceptance",
    outcome: "adopted",
    museumActed: true,
    date: "2026-11-18",
    voters: 45,
    wave: null,
    statement: null,
    summary: null,
    works: [],
    text: null,
    acquisitions: [],
    policies: [],
    ...overrides,
  } as unknown as CatalogueDecision;
}

const casey: CatalogueLink = {
  label: "Seven works by Casey Reas",
  href: "/museum/network/acquisitions/casey-reas",
};
const magnum: CatalogueLink = {
  label: "Magnum Photos 75",
  href: "/museum/network/acquisitions/magnum",
};
const collecting: CatalogueLink = {
  label: "the collecting policy",
  href: "/museum/network/policies/collecting",
};

describe("decision list", () => {
  const decisions = [
    decision({ id: "1", date: "2026-03-01", title: "B", type: "purchase" }),
    decision({ id: "2", date: null, title: "Undated", outcome: null }),
    decision({ id: "3", date: "2026-11-18", title: "Newest", outcome: "open" }),
    decision({
      id: "4",
      date: "2026-03-01",
      title: "A",
      outcome: "notAdopted",
    }),
  ];

  it("sorts newest first, ties by title, undated last", () => {
    expect(sortDecisionsNewestFirst(decisions).map((item) => item.id)).toEqual([
      "3",
      "4",
      "1",
      "2",
    ]);
  });

  it("offers only the types and outcomes the decisions have, in order", () => {
    expect(decisionFilterOptions(decisions)).toEqual({
      types: ["giftAcceptance", "purchase"],
      outcomes: ["adopted", "notAdopted", "open"],
    });
  });

  it("hides a filter with fewer than two options", () => {
    expect(
      visibleFilters({ types: ["purchase"], outcomes: ["adopted", "open"] })
    ).toEqual({ type: false, outcome: true });
  });

  it("writes values for the address in kebab case", () => {
    expect(filterParamValue("giftAcceptance")).toBe("gift-acceptance");
    expect(filterParamValue("notAdopted")).toBe("not-adopted");
    expect(filterParamValue("open")).toBe("open");
  });

  it("reads known filters from the address and ignores the rest", () => {
    const options = decisionFilterOptions(decisions);
    expect(
      parseDecisionFilters(
        { type: "purchase", outcome: "not-adopted" },
        options
      )
    ).toEqual({ type: "purchase", outcome: "notAdopted" });
    expect(
      parseDecisionFilters({ type: ["gift-acceptance", "purchase"] }, options)
    ).toEqual({ type: "giftAcceptance", outcome: null });
    expect(
      parseDecisionFilters({ type: "governance", outcome: "won" }, options)
    ).toEqual({ type: null, outcome: null });
  });

  it("ignores a value for a hidden filter", () => {
    expect(
      parseDecisionFilters(
        { type: "purchase" },
        { types: ["purchase"], outcomes: ["adopted", "open"] }
      )
    ).toEqual({ type: null, outcome: null });
  });

  it("offers a gift vote of the Network apart from the Museum's gift acceptance", () => {
    const gifts = [
      decision({ id: "5", decidedBy: "network", type: "giftAcceptance" }),
      decision({ id: "6", decidedBy: "museum", type: "giftAcceptance" }),
      decision({ id: "7", decidedBy: "network", type: "purchase" }),
    ];
    const options = decisionFilterOptions(gifts);
    expect(options.types).toEqual(["giftVote", "giftAcceptance", "purchase"]);
    expect(filterParamValue("giftVote")).toBe("gift-vote");
    expect(decisionTypeWord("giftVote")).toBe("Gift vote");
    expect(decisionTypeWord("giftAcceptance")).toBe("Gift acceptance");
    const vote = parseDecisionFilters({ type: "gift-vote" }, options);
    expect(vote).toEqual({ type: "giftVote", outcome: null });
    expect(filterDecisions(gifts, vote).map((item) => item.id)).toEqual(["5"]);
    expect(
      filterDecisions(gifts, { type: "giftAcceptance", outcome: null }).map(
        (item) => item.id
      )
    ).toEqual(["6"]);
  });

  it("keeps decisions that match every filter", () => {
    expect(
      filterDecisions(decisions, { type: "giftAcceptance", outcome: null }).map(
        (item) => item.id
      )
    ).toEqual(["2", "3", "4"]);
    expect(
      filterDecisions(decisions, {
        type: "giftAcceptance",
        outcome: "notAdopted",
      }).map((item) => item.id)
    ).toEqual(["4"]);
    expect(
      filterDecisions(decisions, { type: null, outcome: null })
    ).toHaveLength(4);
  });
});

describe("decision lead", () => {
  it("says what the Network voted to do, when, with links as data", () => {
    const lead = decisionLead(decision({ id: "1", acquisitions: [casey] }));
    expect(lead).toEqual({
      frame: "museum.catalogue.decisions.lead.adoptedDate",
      action: "museum.catalogue.decisions.action.giftAcceptance",
      date: "2026-11-18",
      subjects: [casey],
    });
    expect(decisionLeadText(lead!)).toBe(
      "On 18 November 2026 the 6529 Network voted for the gift of Seven works by Casey Reas."
    );
  });

  it.each([
    ["purchase", "voted to buy Seven works by Casey Reas."],
    ["selection", "voted to select Seven works by Casey Reas."],
    ["accession", "voted to accession Seven works by Casey Reas."],
    ["grantAward", "voted to award a grant for Seven works by Casey Reas."],
    ["approval", "voted to approve Seven works by Casey Reas."],
  ] as const)("uses its own verb for %s", (type, ending) => {
    const lead = decisionLead(
      decision({ id: "1", type, acquisitions: [casey] })
    );
    expect(decisionLeadText(lead!)).toBe(
      `On 18 November 2026 the 6529 Network ${ending}`
    );
  });

  it("names the policy for a policy adoption", () => {
    const lead = decisionLead(
      decision({
        id: "1",
        type: "policyAdoption",
        acquisitions: [casey],
        policies: [collecting],
      })
    );
    expect(lead?.subjects).toEqual([collecting]);
    expect(decisionLeadText(lead!)).toBe(
      "On 18 November 2026 the 6529 Network voted to adopt the collecting policy."
    );
  });

  it("lists several acquisitions in the locale's list form", () => {
    const lead = decisionLead(
      decision({ id: "1", acquisitions: [casey, magnum] })
    );
    expect(decisionLeadText(lead!)).toBe(
      "On 18 November 2026 the 6529 Network voted for the gift of Seven works by Casey Reas and Magnum Photos 75."
    );
  });

  it("drops the date when the records give none", () => {
    const lead = decisionLead(
      decision({ id: "1", date: null, acquisitions: [casey] })
    );
    expect(lead?.date).toBeNull();
    expect(decisionLeadText(lead!)).toBe(
      "The 6529 Network voted for the gift of Seven works by Casey Reas."
    );
  });

  it("says a proposal was not adopted, or is still open", () => {
    expect(
      decisionLeadText(
        decisionLead(
          decision({ id: "1", outcome: "notAdopted", acquisitions: [casey] })
        )!
      )
    ).toBe(
      "On 18 November 2026 the 6529 Network voted on a proposal for the gift of Seven works by Casey Reas and did not adopt it."
    );
    const open = decisionLead(
      decision({ id: "1", outcome: "open", acquisitions: [casey] })
    );
    expect(open?.date).toBeNull();
    expect(decisionLeadText(open!)).toBe(
      "The 6529 Network is voting on a proposal for the gift of Seven works by Casey Reas."
    );
  });

  it("claims no outcome when none is recorded", () => {
    expect(
      decisionLeadText(
        decisionLead(
          decision({ id: "1", outcome: null, acquisitions: [casey] })
        )!
      )
    ).toBe(
      "On 18 November 2026 the 6529 Network voted on a proposal for the gift of Seven works by Casey Reas."
    );
  });

  it("falls back to the proposal when nothing is linked", () => {
    expect(decisionLeadText(decisionLead(decision({ id: "1" }))!)).toBe(
      "On 18 November 2026 the 6529 Network voted to adopt the proposal."
    );
    expect(
      decisionLeadText(
        decisionLead(
          decision({ id: "1", type: "governance", acquisitions: [casey] })
        )!
      )
    ).toBe("On 18 November 2026 the 6529 Network voted to adopt the proposal.");
    expect(
      decisionLeadText(
        decisionLead(decision({ id: "1", outcome: "notAdopted", date: null }))!
      )
    ).toBe("The 6529 Network voted on the proposal and did not adopt it.");
  });

  it("says nothing when neither outcome nor date is recorded", () => {
    expect(
      decisionLead(decision({ id: "1", outcome: null, date: null }))
    ).toBeNull();
  });

  it("names the Museum's act, or only that it recorded a decision it did not adopt", () => {
    const museum = (outcome: CatalogueDecision["outcome"]) =>
      decisionLead(
        decision({
          id: "9",
          decidedBy: "museum",
          outcome,
          acquisitions: [casey],
        })
      );
    expect(decisionLeadText(museum("adopted")!)).toBe(
      "On 18 November 2026 the Museum accepted the gift of Seven works by Casey Reas."
    );
    expect(decisionLeadText(museum(null)!)).toBe(
      "On 18 November 2026 the Museum accepted the gift of Seven works by Casey Reas."
    );
    expect(decisionLeadText(museum("notAdopted")!)).toBe(
      "On 18 November 2026 the Museum declined Seven works by Casey Reas."
    );
    expect(decisionLeadText(museum("open")!)).toBe(
      "On 18 November 2026 the Museum took up Seven works by Casey Reas and has not yet decided."
    );
    // An outcome word the site doesn't know takes no status word and no act.
    const unknown = decisionLead(
      decision({
        id: "10",
        decidedBy: "museum",
        outcome: null,
        museumActed: false,
        acquisitions: [casey],
      })
    );
    expect(decisionLeadText(unknown!)).toBe(
      "On 18 November 2026 the Museum recorded a decision on Seven works by Casey Reas."
    );
  });

  it("names a correction the Museum made, as an act", () => {
    const lead = decisionLead(
      decision({
        id: "11",
        type: "correction",
        decidedBy: "museum",
        outcome: null,
        museumActed: true,
        date: "2026-12-03",
        acquisitions: [casey],
      })
    );
    expect(decisionLeadText(lead!)).toBe(
      "On 3 December 2026 the Museum corrected the records of Seven works by Casey Reas."
    );
  });

  it("names the work a selection selected", () => {
    const work = {
      label: "Take the Key!",
      href: "/museum/network/works/6529NM-W-0008",
    };
    const lead = decisionLead(
      decision({
        id: "12",
        type: "selection",
        works: [work],
        acquisitions: [casey],
      })
    );
    expect(lead?.subjects).toEqual([work]);
    // The title's own stop ends the sentence: never "Take the Key!.".
    expect(decisionLeadText(lead!)).toBe(
      "On 18 November 2026 the 6529 Network voted to select Take the Key!"
    );
  });
});

describe("decision names", () => {
  it("names a decision that nothing titles by its date, never its identifier", () => {
    const untitled = decision({
      id: "1052156",
      title: "1052156",
      titled: false,
      type: "governance",
      date: "2026-06-05T05:25:15Z",
    });
    expect(decisionTitle(untitled)).toBe("Decision of 5 June 2026");
    expect(decisionName(untitled)).toBe("Decision of 5 June 2026");
    expect(decisionTitle({ ...untitled, date: null })).toBe("Undated decision");
  });

  it("names a correction by its kind", () => {
    expect(
      decisionName(
        decision({
          id: "13",
          type: "correction",
          title: "The System in Seven States",
        })
      )
    ).toBe("Correction: The System in Seven States");
    expect(decisionTypeWord("correction")).toBe("Correction");
  });

  it("names an amendment by its kind", () => {
    expect(
      decisionName(
        decision({
          id: "14",
          type: "amendment",
          title: "A Gift of Themes and Variations #210",
        })
      )
    ).toBe("Amendment: A Gift of Themes and Variations #210");
    expect(decisionTypeWord("amendment")).toBe("Amendment");
  });

  it("shows a title the decision's record gives itself as is, the kind only where a sentence needs it", () => {
    const titled = decision({
      id: "1276093",
      title:
        "Gift of Conflict at Its Edges, five photographs from Magnum Photos 75",
      ownTitle: true,
      decidedBy: "network",
    });
    expect(decisionName(titled)).toBe(
      "Gift of Conflict at Its Edges, five photographs from Magnum Photos 75"
    );
    expect(decisionKindName(titled)).toBe(
      "Gift vote: Gift of Conflict at Its Edges, five photographs from Magnum Photos 75"
    );
    // A title taken from the acquisition keeps the kind in front.
    expect(
      decisionName(
        decision({
          id: "1",
          title: "Conflict at Its Edges",
          decidedBy: "network",
        })
      )
    ).toBe("Gift vote: Conflict at Its Edges");
  });

  it("puts the kind in place of a title's own 'Decision:', never after it", () => {
    const pepe = decision({
      id: "6529nm-2026-008-approval",
      type: "approval",
      title: "Decision: Permanent Pepe",
    });
    expect(decisionName(pepe)).toBe("Approval: Permanent Pepe");
    expect(decisionKindName(pepe)).toBe("Approval: Permanent Pepe");
    // Governance has no word of its own, so the title stays whole.
    expect(
      decisionName(
        decision({
          id: "g",
          type: "governance",
          title: "Decision: Permanent Pepe",
        })
      )
    ).toBe("Decision: Permanent Pepe");
  });

  it("says whether a name already gives the decision's kind", () => {
    expect(
      decisionNameShowsKind(
        decision({
          id: "a",
          type: "accession",
          title: "The Assembly Collection",
        })
      )
    ).toBe(true);
    expect(
      decisionNameShowsKind(
        decision({
          id: "v",
          title: "Conflict at Its Edges",
          decidedBy: "network",
        })
      )
    ).toBe(true);
    // A title the record gives itself, and a governance title, carry no kind.
    expect(
      decisionNameShowsKind(
        decision({
          id: "o",
          type: "governance",
          title: "Preapproval of gifts of Grifters by XCOPY",
          ownTitle: true,
        })
      )
    ).toBe(false);
    expect(
      decisionNameShowsKind(
        decision({
          id: "u",
          type: "governance",
          title: "u",
          titled: false,
          date: "2026-06-05",
        })
      )
    ).toBe(false);
  });

  it("offers only the model's three outcome words", () => {
    expect(
      decisionFilterOptions([
        decision({ id: "a", outcome: "adopted" }),
        decision({ id: "b", outcome: "notAdopted" }),
        decision({ id: "c", outcome: "open" }),
        decision({ id: "d", type: "correction", outcome: null }),
      ]).outcomes.map(statusWord)
    ).toEqual(["Adopted", "Not adopted", "Open"]);
  });
});

describe("decision facts", () => {
  it("counts voters, singular for one, nothing when unrecorded", () => {
    expect(votersText(45)).toBe("45 voters");
    expect(votersText(1)).toBe("1 voter");
    expect(votersText(1200)).toBe("1,200 voters");
    expect(votersText(null)).toBeNull();
  });

  it("names types in plain English", () => {
    expect(decisionTypeWord("giftAcceptance")).toBe("Gift acceptance");
    expect(decisionTypeWord("policyAdoption")).toBe("Policy adoption");
  });

  it("writes a description of at most 160 characters, with no stock tail", () => {
    for (const item of [
      decision({ id: "1", acquisitions: [casey] }),
      decision({ id: "2", outcome: null, date: null, title: "Short" }),
      decision({
        id: "3",
        acquisitions: [casey, magnum, { label: "x".repeat(120), href: "/x" }],
      }),
    ]) {
      const description = decisionDescription(item);
      expect(description.length).toBeLessThanOrEqual(160);
      expect(description).not.toMatch(/Provenance registry/u);
    }
  });

  it("fills out the lead with the voters when the record gives them", () => {
    const description = decisionDescription(
      decision({ id: "4", acquisitions: [casey], voters: 45 })
    );
    expect(description).toMatch(/45 voters took part\.$/u);
    expect(description.length).toBeLessThanOrEqual(160);
  });
});
