import {
  acquiredCount,
  aggregateInstitutions,
  collectionArtistCount,
  collectionArtists,
  groupByPath,
  homeCounts,
  isSelectionOnly,
  latestDecisions,
  moreWorksHref,
  normalizeName,
  orderArtists,
  pathThumbnails,
  pickHeroWork,
  votedAcquisitionCount,
  weiToEther,
  workStage,
} from "@/app/museum/network/_home/homeModel";
import type {
  CatalogueCounts,
  CatalogueDecision,
  CatalogueEssay,
} from "@/lib/museum/catalogue/types";
import { acquisition, artist, decision, work } from "./fixture";

const compare = (left: string, right: string) => left.localeCompare(right);

describe("pickHeroWork", () => {
  it("takes the first preferred work that has an image", () => {
    const works = [
      work("a", { title: "CENTURY #31", artists: ["Casey Reas"] }),
      work("b", { title: "Chromie Squiggle #6529", artists: ["Snowfro"] }),
      work("c", { title: "Untitled", artists: ["Sebastião Salgado"] }),
      work("d", {
        title: "Untitled (Brief Encounter)",
        artists: ["Gregory Crewdson"],
        image: null,
      }),
    ];
    // Crewdson has no image, so Salgado (matched without the accent) leads.
    expect(pickHeroWork({ works })?.id).toBe("c");
  });

  it("matches CENTURY #31 only by Casey Reas", () => {
    const works = [
      work("x", { title: "CENTURY #31", artists: ["Someone Else"] }),
      work("y", { title: "century #31", artists: ["Casey Reas"] }),
    ];
    expect(pickHeroWork({ works })?.id).toBe("y");
  });

  it("falls back to the first work in the Collection with an image", () => {
    const works = [
      work("coming", { status: "coming" }),
      work("noImage", { image: null }),
      work("held"),
    ];
    expect(pickHeroWork({ works })?.id).toBe("held");
  });

  it("returns null when no work qualifies", () => {
    expect(pickHeroWork({ works: [work("n", { image: null })] })).toBeNull();
    expect(pickHeroWork({ works: [] })).toBeNull();
  });
});

describe("normalizeName", () => {
  it("drops accents, case and extra spaces", () => {
    expect(normalizeName("  Vera   Molnár ")).toBe("vera molnar");
  });
});

describe("orderArtists", () => {
  it("leads with the named people in order, then people A to Z, then organizations", () => {
    const artists = [
      artist("Zed Artist"),
      artist("XCOPY"),
      artist("Casey Reas"),
      artist("Anna Ridler"),
      artist("Gregory Crewdson"),
      artist("Magnum Photos", [], { isOrganization: true }),
      artist("Art Studio", [], { isOrganization: true }),
    ];
    const { leading, rest } = orderArtists(artists, compare);
    expect(leading.map((entry) => entry.name)).toEqual([
      "Gregory Crewdson",
      "Casey Reas",
      "XCOPY",
    ]);
    expect(rest.map((entry) => entry.name)).toEqual([
      "Anna Ridler",
      "Zed Artist",
      "Art Studio",
      "Magnum Photos",
    ]);
  });
});

describe("collectionArtists", () => {
  it("keeps artists with a work in the Collection or coming", () => {
    const held = artist("Casey Reas");
    const coming = artist("Coming Artist", [], {
      works: [work("c", { status: "coming" })],
    });
    const picked = artist("Open Call Artist", [], {
      works: [work("p", { status: null })],
    });
    const studyOnly = artist("Study Only", [], { works: [] });
    expect(
      collectionArtists([held, coming, picked, studyOnly]).map(
        (entry) => entry.name
      )
    ).toEqual(["Casey Reas", "Coming Artist"]);
  });
});

describe("aggregateInstitutions", () => {
  it("counts distinct institutions, the most widely shared first", () => {
    const reas = artist("Casey Reas", [
      "MoMA: Process 18",
      "MoMA: Process 6",
      "LACMA",
      "Whitney",
    ]);
    const molnar = artist("Vera Molnár", ["MoMA", "Centre Pompidou", " "]);
    const soth = artist("Alec Soth", ["moma", "Whitney"]);
    const institutions = aggregateInstitutions([reas, molnar, soth], compare);
    expect(institutions.map((entry) => entry.name)).toEqual([
      "MoMA",
      "Whitney",
      "Centre Pompidou",
      "LACMA",
    ]);
    const moma = institutions[0];
    expect(moma?.artists.map((entry) => entry.artist.name)).toEqual([
      "Alec Soth",
      "Casey Reas",
      "Vera Molnár",
    ]);
    // Each artist keeps the works the sources cite there.
    expect(moma?.artists[1]?.holdings.map((entry) => entry.work)).toEqual([
      "Process 18",
      "Process 6",
    ]);
    expect(moma?.artists[2]?.holdings[0]?.work).toBeNull();
  });

  it("is empty when no artist records public collections", () => {
    expect(aggregateInstitutions([artist("A"), artist("B")], compare)).toEqual(
      []
    );
  });
});

describe("groupByPath", () => {
  it("returns four groups in drawing order, works once each", () => {
    const shared = work("shared");
    const groups = groupByPath([
      acquisition("one", "gift", [work("w1"), shared]),
      acquisition("two", "communityPurchase", [work("w2")]),
      acquisition("three", "gift", [shared, work("w3")]),
      acquisition("none", null, [work("w4")]),
    ]);
    expect(groups.map((group) => group.path)).toEqual([
      "gift",
      "communityPurchase",
      "memeCardFunding",
      "openCall",
    ]);
    expect(groups[0]?.acquisitions.map((entry) => entry.slug)).toEqual([
      "one",
      "three",
    ]);
    expect(groups[0]?.works.map((entry) => entry.id)).toEqual([
      "w1",
      "shared",
      "w3",
    ]);
    expect(groups[2]?.acquisitions).toEqual([]);
    expect(groups[3]?.works).toEqual([]);
  });
});

describe("path stages", () => {
  it("puts only works in the Collection at the Collection stage", () => {
    expect(workStage(work("held"))).toBe("collection");
    expect(workStage(work("coming", { status: "coming" }))).toBe("acquisition");
    expect(workStage(work("picked", { status: null }))).toBe("acquisition");
  });

  it("treats a path whose acquisitions have no status as selections", () => {
    expect(
      isSelectionOnly([acquisition("keys", "openCall", [], { status: null })])
    ).toBe(true);
    expect(
      isSelectionOnly([
        acquisition("keys", "openCall", [], { status: null }),
        acquisition("held", "openCall", []),
      ])
    ).toBe(false);
    expect(isSelectionOnly([])).toBe(false);
  });

  it("sends +N to the Collection filter that shows exactly those works", () => {
    const held = work("held");
    expect(moreWorksHref([acquisition("reas", "gift", [held])], [held])).toBe(
      "/museum/network/collection?acquisition=reas"
    );
    const reas = work("reas-1", { artists: ["Casey Reas"] });
    const molnar = work("molnar-1", { artists: ["Vera Molnar"] });
    const gifts = [
      acquisition("molnar", "gift", [molnar]),
      acquisition("reas", "gift", [reas, work("reas-2")]),
    ];
    expect(moreWorksHref(gifts, [reas])).toBe(
      "/museum/network/collection?acquisition=reas"
    );
  });

  it("falls back to an artist filter, then to the largest acquisition", () => {
    const first = work("a", { artists: ["Casey Reas"] });
    const second = work("b", { artists: ["Casey Reas"] });
    const other = work("c", { artists: ["Vera Molnar"] });
    const gifts = [
      acquisition("one", "gift", [first]),
      acquisition("two", "gift", [second, other]),
    ];
    expect(moreWorksHref(gifts, [first, second])).toBe(
      "/museum/network/collection?artist=casey-reas"
    );
    expect(moreWorksHref(gifts, [first, other])).toBe(
      "/museum/network/acquisitions/two"
    );
  });

  it("sends an open call's selection to its acquisition page", () => {
    const picked = work("picked", { status: null });
    expect(
      moreWorksHref(
        [
          acquisition("keys-and-gates", "openCall", [picked], {
            status: null,
          }),
        ],
        [picked]
      )
    ).toBe("/museum/network/acquisitions/keys-and-gates");
    expect(moreWorksHref([], [])).toBe("/museum/network/acquisitions");
  });
});

describe("votedAcquisitionCount", () => {
  it("counts acquisitions that rest on a decision of the 6529 Network", () => {
    const vote: CatalogueDecision = {
      ...decision("1276093"),
      decidedBy: "network",
    };
    const acceptance: CatalogueDecision = {
      ...decision("gaa-01"),
      decidedBy: "museum",
    };
    const decisions = new Map(
      [vote, acceptance].map((entry) => [entry.href, entry])
    );
    expect(
      votedAcquisitionCount(
        [
          acquisition("voted", "gift", [], { decisions: [acceptance, vote] }),
          acquisition("accepted", "gift", [], { decisions: [acceptance] }),
          acquisition("none", "gift", []),
        ],
        decisions
      )
    ).toBe(1);
  });
});

describe("pathThumbnails", () => {
  it("shows works with images up to the cap and counts the rest", () => {
    const works = [work("a"), work("b", { image: null }), work("c"), work("d")];
    const { shown, more } = pathThumbnails(works, 2);
    expect(shown.map((entry) => entry.id)).toEqual(["a", "c"]);
    expect(more).toBe(2);
  });
});

describe("weiToEther", () => {
  it("writes whole and fractional ether without trailing zeros", () => {
    expect(weiToEther("1000000000000000000")).toBe("1");
    expect(weiToEther("1500000000000000000")).toBe("1.5");
    expect(weiToEther("12345000000000000000000")).toBe("12345");
    expect(weiToEther("0")).toBe("0");
  });

  it("rounds half up at the last shown decimal", () => {
    expect(weiToEther("1234567500000000000")).toBe("1.234568");
    expect(weiToEther("1234567400000000000")).toBe("1.234567");
    expect(weiToEther("1999999990000000000", 4)).toBe("2");
  });

  it("writes a tiny amount in full rather than as zero", () => {
    expect(weiToEther("1")).toBe("0.000000000000000001");
  });

  it("returns null for missing or malformed values", () => {
    expect(weiToEther(null)).toBeNull();
    expect(weiToEther("1.5")).toBeNull();
    expect(weiToEther("-1")).toBeNull();
    expect(weiToEther("")).toBeNull();
  });
});

describe("latestDecisions", () => {
  it("puts the newest first and undated decisions last", () => {
    const decisions = [
      decision("old", { date: "2026-01-02" }),
      decision("undated"),
      decision("new", { date: "2026-11-20" }),
      decision("mid", { date: "2026-06-01T12:00:00Z" }),
    ];
    expect(latestDecisions(decisions, 3).map((entry) => entry.id)).toEqual([
      "new",
      "mid",
      "old",
    ]);
    expect(latestDecisions(decisions, 10).at(-1)?.id).toBe("undated");
  });
});

describe("homeCounts", () => {
  const counts: CatalogueCounts = {
    works: 29,
    worksInCollection: 13,
    worksComing: 0,
    artists: 23,
    acquisitions: 4,
    decisions: 0,
    texts: 186,
    records: 589,
  };
  const reas = artist("Casey Reas", [], { works: [work("w1")] });
  const picked = artist("Open Call Artist", [], {
    works: [work("w2", { status: null })],
  });
  const coming = artist("Coming Artist", [], {
    works: [work("w3", { status: "coming" })],
  });
  const magnum = artist("Magnum Photos", [], {
    isOrganization: true,
    works: [work("w4")],
  });
  const essays = [{}, {}] as unknown as CatalogueEssay[];

  it("counts only people with a work in the Collection as artists", () => {
    expect(collectionArtistCount([reas, picked, coming, magnum])).toBe(1);
  });

  const acquisitions = [
    acquisition("reas", "gift", []),
    acquisition("molnar", "gift", [], { status: "coming" }),
    acquisition("keys-and-gates", "openCall", [], { status: null }),
  ];

  it("counts only acquisitions with a status", () => {
    expect(acquiredCount(acquisitions)).toBe(2);
  });

  it("keeps only the figures above zero, each counting its own page", () => {
    expect(
      homeCounts({
        counts,
        artists: [reas, picked, coming, magnum],
        acquisitions,
        essays,
      })
    ).toEqual([
      { key: "worksInCollection", value: 13 },
      { key: "artists", value: 1 },
      { key: "acquisitions", value: 2 },
      { key: "essays", value: 2 },
    ]);
    expect(
      homeCounts({
        counts: { ...counts, worksComing: 3 },
        artists: [],
        acquisitions: [],
        essays: [],
      })
    ).toEqual([
      { key: "worksInCollection", value: 13 },
      { key: "worksComing", value: 3 },
    ]);
  });
});
