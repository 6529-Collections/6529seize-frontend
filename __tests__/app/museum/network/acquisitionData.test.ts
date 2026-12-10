import {
  acquisitionDescription,
  acquisitionJsonLd,
  datedStep,
  formatEthExact,
  formatEthFromWei,
  fundingTotalWei,
  groupedSteps,
  groupLinks,
  hasFunding,
  orderedSteps,
  paymentsOf,
  shortArtistList,
  sortNewestFirst,
  selectedWorksNote,
  shownDate,
  sourceLabel,
  stepGroupCount,
  thumbnailWorks,
  unpaidWorks,
  yearOf,
} from "@/app/museum/network/acquisitions/_components/acquisitionData";
import { DESCRIPTION_MAX } from "@/app/museum/network/artists/_components/artistData";
import {
  collectionEntryFromSteps,
  collectionEntryOf,
} from "@/lib/museum/catalogue/acquisitions";
import type {
  CatalogueAcquisition,
  CatalogueWork,
  Funding,
  PathStep,
} from "@/lib/museum/catalogue/types";

const locale = "en-US";

function acquisition(
  title: string,
  overrides: Partial<CatalogueAcquisition> = {}
): CatalogueAcquisition {
  const slug = title.toLowerCase().replaceAll(/\s+/gu, "-");
  return {
    slug,
    href: `/museum/network/acquisitions/${slug}`,
    title,
    accessionNumber: null,
    status: null,
    path: null,
    source: null,
    decisions: [],
    steps: [],
    funding: null,
    works: [],
    artists: [],
    texts: [],
    records: [],
    date: null,
    entry: null,
    ...overrides,
  } as unknown as CatalogueAcquisition;
}

function work(
  id: string,
  overrides: Partial<CatalogueWork> = {}
): CatalogueWork {
  return {
    id,
    href: `/museum/network/works/${id}`,
    title: `Work ${id}`,
    artists: [],
    date: null,
    image: null,
    liveView: null,
    playable: null,
    ...overrides,
  } as unknown as CatalogueWork;
}

function step(
  name: PathStep["step"],
  date: string | null = null,
  overrides: Partial<PathStep> = {}
): PathStep {
  return {
    step: name,
    date,
    evidence: null,
    transactionHash: null,
    work: null,
    amountWei: null,
    ...overrides,
  };
}

const HALF_ETH = "500000000000000000";

describe("the ledger of how the works came", () => {
  const selected = (id: string) =>
    step("authorized", "2026-07-09T12:00:00Z", {
      evidence: {
        label: "Keys and Gates",
        href: `/museum/network/decisions/${id}`,
      },
      work: { label: `Work ${id}`, href: `/museum/network/works/${id}` },
    });
  /** A payment for a work; `at` is null for one the record gives no date. */
  const paid = (id: string, at: PathStep["date"]) =>
    step("paid", at, {
      work: { label: `Work ${id}`, href: `/museum/network/works/${id}` },
      amountWei: HALF_ETH,
    });
  const steps = [
    step("voted", "2026-05-06T16:00:00Z"),
    selected("a"),
    selected("b"),
    selected("c"),
    paid("a", "2026-09-16T23:54:47Z"),
    paid("b", "2026-09-16T23:59:23Z"),
  ];

  it("groups the steps of one kind on one day", () => {
    const groups = groupedSteps(steps);
    expect(groups.map((group) => [group.step, group.steps.length])).toEqual([
      ["voted", 1],
      ["authorized", 3],
      ["paid", 2],
    ]);
    expect(
      groupedSteps([
        paid("a", "2026-09-16T10:00:00Z"),
        paid("b", "2026-09-17T10:00:00Z"),
      ])
    ).toHaveLength(2);
    // A step of another kind between two payments of one day leaves the
    // payments one row, at the first payment's place.
    expect(
      groupedSteps([
        paid("a", "2026-09-16T10:00:00Z"),
        step("received", "2026-09-16T12:00:00Z"),
        paid("b", "2026-09-16T23:59:23Z"),
      ]).map((group) => [group.step, group.steps.length])
    ).toEqual([
      ["paid", 2],
      ["received", 1],
    ]);
  });

  it("counts the payments, their total and the amount of each", () => {
    expect(paymentsOf(steps)).toEqual({
      count: 2,
      totalWei: "1000000000000000000",
      eachWei: HALF_ETH,
    });
    expect(
      paymentsOf([paid("a", null), step("paid", null, { amountWei: "1" })])
        .eachWei
    ).toBeNull();
    expect(paymentsOf([])).toEqual({ count: 0, totalWei: null, eachWei: null });
  });

  it("names the selected works of an open call that no payment names", () => {
    const works = ["a", "b", "c"].map((id) => work(id));
    expect(
      unpaidWorks(acquisition("Call", { path: "openCall", steps, works })).map(
        (item) => item.id
      )
    ).toEqual(["c"]);
    // No payment recorded at all, or not an open call: nothing to single out.
    expect(
      unpaidWorks(
        acquisition("Call", {
          path: "openCall",
          steps: steps.slice(0, 4),
          works,
        })
      )
    ).toEqual([]);
    expect(
      unpaidWorks(acquisition("Gift", { path: "gift", steps, works }))
    ).toEqual([]);
  });

  it("counts a payment that names several works as paying for each", () => {
    const works = ["a", "b", "c"].map((id) => work(id));
    const link = (id: string) => ({
      label: `Work ${id}`,
      href: `/museum/network/works/${id}`,
    });
    // One payment names works a and b, so neither is listed as unpaid.
    const shared = [
      ...steps.slice(0, 4),
      step("paid", "2026-09-16T23:54:47Z", {
        works: [link("a"), link("b")],
        amountWei: HALF_ETH,
      }),
    ];
    expect(
      unpaidWorks(
        acquisition("Call", { path: "openCall", steps: shared, works })
      ).map((item) => item.id)
    ).toEqual(["c"]);
  });

  it("follows the payment records: a newly recorded payment clears its work", () => {
    const works = ["a", "b", "c"].map((id) => work(id));
    const settled = [...steps, paid("c", "2026-12-10T10:00:00Z")];
    expect(
      unpaidWorks(
        acquisition("Call", { path: "openCall", steps: settled, works })
      )
    ).toEqual([]);
    expect(paymentsOf(settled)).toEqual({
      count: 3,
      totalWei: "1500000000000000000",
      eachWei: HALF_ETH,
    });
  });

  it("counts a group of steps, never a single one", () => {
    const [voted, selections, payments] = groupedSteps(steps);
    expect(stepGroupCount(locale, voted!)).toBeNull();
    expect(stepGroupCount(locale, selections!)).toBe("3 works selected");
    expect(stepGroupCount(locale, payments!)).toBe("2 payments of 0.5 ETH");
    // One payment keeps the single-row form: its amount, not "1 payments".
    const [one] = groupedSteps([paid("a", "2026-09-16T23:54:47Z")]);
    expect(one?.steps).toHaveLength(1);
    expect(stepGroupCount(locale, one!)).toBe("0.5 ETH");
    // One selection, or one payment with no recorded amount: no count at all.
    expect(
      stepGroupCount(locale, { step: "authorized", steps: [selected("a")] })
    ).toBeNull();
    expect(
      stepGroupCount(locale, { step: "paid", steps: [step("paid", null)] })
    ).toBeNull();
    // Payments of different amounts are counted, not priced.
    expect(
      stepGroupCount(locale, {
        step: "paid",
        steps: [paid("a", null), step("paid", null, { amountWei: "1" })],
      })
    ).toBe("2 payments");
  });

  it("counts every transfer of a day, and links them only when each names one work", () => {
    const link = (id: string) => ({
      label: id,
      href: `/museum/network/works/${id}`,
    });
    // One transaction moved three works; another moved one. Linking only the
    // second would read as the day's whole list, so the count stands alone.
    const [mixed] = groupedSteps([
      step("received", "2026-11-29T10:17:11Z", {
        works: [link("w1"), link("w2"), link("w3")],
      }),
      step("received", "2026-11-29T10:20:00Z", { work: link("w4") }),
    ]);
    expect(stepGroupCount(locale, mixed!)).toBe("2 transfers to the Museum");
    expect(groupLinks(mixed!)).toEqual([]);
    // Each transfer of the day names its one work: every one is linked.
    const [single] = groupedSteps([
      step("received", "2026-08-12T09:00:00Z", { work: link("w5") }),
      step("received", "2026-08-12T09:05:00Z", { work: link("w6") }),
    ]);
    expect(stepGroupCount(locale, single!)).toBe("2 transfers to the Museum");
    expect(groupLinks(single!)).toEqual([link("w5"), link("w6")]);
  });

  it("links each selection's record under its work, and a step's record when it names no single work", () => {
    const [voted, selections] = groupedSteps(steps);
    // A selection of one work links its decision, named for the work.
    expect(groupLinks(selections!)).toEqual(
      ["a", "b", "c"].map((id) => ({
        label: `Work ${id}`,
        href: `/museum/network/decisions/${id}`,
      }))
    );
    // A vote with no record has no link.
    expect(groupLinks(voted!)).toEqual([]);
    // A vote, acceptance or accession links its decision.
    const decision = (id: string) => ({
      label: `Decision ${id}`,
      href: `/museum/network/decisions/${id}`,
    });
    const [accessions] = groupedSteps([
      step("accessioned", "2026-08-02T10:00:00Z", { evidence: decision("x") }),
      step("accessioned", "2026-08-02T11:00:00Z", { evidence: decision("y") }),
    ]);
    expect(groupLinks(accessions!)).toEqual([decision("x"), decision("y")]);
    // A selection that names several works has no single work, but its
    // record is its link, so the day keeps every link.
    const [mixed] = groupedSteps([
      selected("a"),
      step("authorized", "2026-07-09T12:00:00Z", {
        evidence: decision("d"),
        works: [
          { label: "Work d", href: "/museum/network/works/d" },
          { label: "Work e", href: "/museum/network/works/e" },
        ],
      }),
    ]);
    expect(groupLinks(mixed!)).toEqual([
      { label: "Work a", href: "/museum/network/decisions/a" },
      decision("d"),
    ]);
  });

  it("gives a payment's amount in full, as the Funding section does", () => {
    // Lot .004's price, as its record gives it: 0.4589999999 ETH, not 0.459.
    const price = "458999999900000000";
    expect(
      stepGroupCount(locale, {
        step: "paid",
        steps: [step("paid", null, { amountWei: price })],
      })
    ).toBe("0.4589999999 ETH");
    expect(
      stepGroupCount(locale, {
        step: "paid",
        steps: [
          step("paid", null, { amountWei: price }),
          step("paid", null, { amountWei: price }),
        ],
      })
    ).toBe("2 payments of 0.4589999999 ETH");
  });

  it("dates an acquisition by its accession, else its last step", () => {
    expect(datedStep(steps)).toBe("paid");
    expect(datedStep([...steps, step("accessioned", "2026-01-01")])).toBe(
      "accessioned"
    );
    expect(datedStep([])).toBeNull();
  });

  it("labels the last step's date by that step when the accession has none", () => {
    // The catalogue then dates the acquisition by its last step's date.
    expect(datedStep([step("accessioned"), ...steps])).toBe("paid");
  });

  it("labels a dated accession's date by it when later steps follow", () => {
    // The accession comes after the selections and before the payments.
    const accessioned = step("accessioned", "2026-08-01T00:00:00Z");
    expect(
      datedStep([...steps.slice(0, 4), accessioned, ...steps.slice(4)])
    ).toBe("accessioned");
  });

  it("labels by the last step when only a later accession has a date", () => {
    // The catalogue takes the first accession's date, and that one has none,
    // so it dates the acquisition by its last step.
    expect(
      datedStep([
        ...steps.slice(0, 4),
        step("accessioned"),
        step("accessioned", "2026-08-01T00:00:00Z"),
        ...steps.slice(4),
      ])
    ).toBe("paid");
  });

  it("shortens a long list of artists to its first names", () => {
    expect(shortArtistList(locale, ["A", "B", "C", "D"])).toBe(
      "A, B, C, and D"
    );
    expect(shortArtistList(locale, ["A", "B", "C", "D", "E", "F"])).toBe(
      "A, B, C, and 3 more"
    );
  });
});

describe("sortNewestFirst", () => {
  it("puts the newest first, undated last, and breaks ties by accession number", () => {
    const sorted = sortNewestFirst(locale, [
      acquisition("Old", { date: "2025-01-10" }),
      acquisition("Undated"),
      acquisition("Same day one", {
        date: "2026-03-01",
        accessionNumber: "6529NM.2026.001",
      }),
      acquisition("Same day two", {
        date: "2026-03-01",
        accessionNumber: "6529NM.2026.002",
      }),
      acquisition("Newest", { date: "2026-11-28T12:00:00Z" }),
    ]);
    expect(sorted.map((item) => item.title)).toEqual([
      "Newest",
      "Same day two",
      "Same day one",
      "Old",
      "Undated",
    ]);
  });
});

describe("the date an acquisition's card shows", () => {
  it("reads the records' entry: the day it was received, or the day it was decided", () => {
    expect(
      collectionEntryOf({
        collection_entry: {
          status: "entered",
          entered_on: "2026-10-19",
          as_of: "2026-12-07",
        },
      })
    ).toEqual({ kind: "entered", date: "2026-10-19" });
    expect(
      collectionEntryOf({
        collection_entry: { status: "not_entered", decided_on: "2026-07-09" },
      })
    ).toEqual({ kind: "decided", date: "2026-07-09" });
  });

  it("reads nothing from an absent or malformed entry", () => {
    for (const profile of [
      {},
      { collection_entry: null },
      { collection_entry: "entered" },
      { collection_entry: { status: "entered" } },
      { collection_entry: { status: "entered", entered_on: "19 October" } },
      { collection_entry: { status: "entered", entered_on: "2026-02-30" } },
      { collection_entry: { status: "entered", entered_on: 20261019 } },
      { collection_entry: { status: "not_entered", entered_on: "2026-07-09" } },
      { collection_entry: { status: "pending", entered_on: "2026-07-09" } },
    ]) {
      expect(collectionEntryOf(profile)).toBeNull();
    }
  });

  it("takes a lot in the Collection's last receipt, not its accession", () => {
    expect(
      collectionEntryFromSteps("inCollection", [
        step("received", "2026-10-18T09:00:00Z"),
        step("received", "2026-10-19T15:03:59Z"),
        step("accessioned", "2026-11-29T14:00:00Z"),
      ])
    ).toEqual({ kind: "entered", date: "2026-10-19" });
    expect(
      collectionEntryFromSteps("inCollection", [
        step("accessioned", "2026-11-29T14:00:00Z"),
      ])
    ).toBeNull();
  });

  it("takes a lot coming's first decision: the vote, else the acceptance, else a selection", () => {
    expect(
      collectionEntryFromSteps("coming", [
        step("authorized", "2026-07-01T12:00:00Z"),
        step("voted", "2026-07-20T12:00:00Z"),
        step("voted", "2026-07-09T23:00:00Z"),
        step("paid", "2026-09-16T23:54:47Z"),
      ])
    ).toEqual({ kind: "decided", date: "2026-07-09" });
    expect(
      collectionEntryFromSteps("proposed", [
        step("authorized", "2026-07-01"),
        step("accepted", "2026-07-03"),
      ])
    ).toEqual({ kind: "decided", date: "2026-07-03" });
    expect(
      collectionEntryFromSteps("coming", [step("authorized", null)])
    ).toBeNull();
    expect(
      collectionEntryFromSteps(null, [step("voted", "2026-07-09")])
    ).toBeNull();
  });

  it("shows the entry's date, else the acquisition's own, and sorts by it", () => {
    const entered = acquisition("Entered", {
      date: "2026-11-29T14:00:00Z",
      entry: { kind: "entered", date: "2026-10-19" },
    });
    const decided = acquisition("Decided", {
      date: "2026-09-16T23:59:23Z",
      entry: { kind: "decided", date: "2026-07-09" },
    });
    const plain = acquisition("Plain", { date: "2026-08-01" });
    expect(shownDate(entered)).toBe("2026-10-19");
    expect(shownDate(plain)).toBe("2026-08-01");
    expect(
      sortNewestFirst(locale, [decided, plain, entered]).map(
        (item) => item.title
      )
    ).toEqual(["Entered", "Plain", "Decided"]);
  });
});

describe("orderedSteps", () => {
  const kinds = (steps: readonly PathStep[]) => steps.map((item) => item.step);

  it("orders steps by date", () => {
    const steps = orderedSteps([
      step("accessioned", "2026-04-01"),
      step("proposed", "2026-01-01"),
      step("authorized", "2026-02-01"),
      step("received", "2026-03-01"),
    ]);
    expect(kinds(steps)).toEqual([
      "proposed",
      "authorized",
      "received",
      "accessioned",
    ]);
  });

  it("orders the steps of lot 6529NM.2026.006, Chromie Squiggle #6529, by their dates", () => {
    // The registry's dates for the lot, in the order the page used to list
    // them: by kind. The token was minted five years before the vote, and
    // reached the Museum 70 minutes before the payment.
    const groups = groupedSteps([
      step("voted", "2026-09-16T16:00:00.000Z"),
      step("accepted", "2026-11-29T15:00:00Z"),
      step("paid", "2026-10-19T15:03:59Z", {
        amountWei: "3010000000000000000",
      }),
      step("minted", "2021-01-15T09:50:07Z"),
      step("received", "2026-10-19T13:54:11Z"),
      step("accessioned", "2026-11-29T15:00:00Z"),
    ]);
    expect(groups.map((group) => [group.step, group.date])).toEqual([
      ["minted", "2021-01-15T09:50:07Z"],
      ["voted", "2026-09-16T16:00:00.000Z"],
      ["received", "2026-10-19T13:54:11Z"],
      ["paid", "2026-10-19T15:03:59Z"],
      ["accepted", "2026-11-29T15:00:00Z"],
      ["accessioned", "2026-11-29T15:00:00Z"],
    ]);
  });

  it("lets the kind decide only between equal dates: one instant, or one day when only the day is known", () => {
    expect(
      kinds(
        orderedSteps([
          step("accessioned", "2026-11-29T15:00:00Z"),
          step("accepted", "2026-11-29T15:00:00Z"),
        ])
      )
    ).toEqual(["accepted", "accessioned"]);
    expect(
      kinds(
        orderedSteps([
          step("received", "2026-10-19"),
          step("paid", "2026-10-19T15:03:59Z"),
        ])
      )
    ).toEqual(["paid", "received"]);
    // A day alone still comes after an earlier day.
    expect(
      kinds(
        orderedSteps([
          step("voted", "2026-10-20"),
          step("received", "2026-10-19T13:54:11Z"),
        ])
      )
    ).toEqual(["received", "voted"]);
  });

  it("gives one order for a day of mixed precision, whatever order the steps arrive in", () => {
    // 19 Oct holds a day-only mint and three instants. The day-only date
    // makes kind decide on that day, and instants decide between the two
    // payments. Pairwise rules sorted these steps differently by input order.
    const day = [
      step("minted", "2026-10-19"),
      step("received", "2026-10-19T01:00:00Z"),
      step("paid", "2026-10-19T23:00:00Z"),
      step("paid", "2026-10-19T05:00:00Z"),
    ];
    const permutations = (items: readonly PathStep[]): PathStep[][] =>
      items.length <= 1
        ? [[...items]]
        : items.flatMap((item, index) =>
            permutations(items.filter((_, other) => other !== index)).map(
              (rest) => [item, ...rest]
            )
          );
    for (const input of permutations(day)) {
      expect(orderedSteps(input).map((item) => [item.step, item.date])).toEqual(
        [
          ["paid", "2026-10-19T05:00:00Z"],
          ["paid", "2026-10-19T23:00:00Z"],
          ["minted", "2026-10-19"],
          ["received", "2026-10-19T01:00:00Z"],
        ]
      );
    }
  });

  it("puts the steps the records give no date after the dated ones, in kind order", () => {
    expect(
      kinds(
        orderedSteps([
          step("voted", null),
          step("accessioned", "2026-11-29T15:00:00Z"),
          step("minted", null),
          step("paid", "2026-10-19T15:03:59Z"),
        ])
      )
    ).toEqual(["paid", "accessioned", "voted", "minted"]);
  });
});

describe("formatEthFromWei", () => {
  it("formats whole and fractional amounts", () => {
    expect(formatEthFromWei(locale, "1000000000000000000")).toBe("1");
    expect(formatEthFromWei(locale, "1250000000000000000")).toBe("1.25");
    expect(formatEthFromWei(locale, "12345000000000000000000")).toBe("12,345");
    expect(formatEthFromWei(locale, "0")).toBe("0");
  });

  it("rounds to four places, half up", () => {
    expect(formatEthFromWei(locale, "1234567000000000000")).toBe("1.2346");
    expect(formatEthFromWei(locale, "999999000000000000")).toBe("1");
  });

  it("shows a tiny amount in full rather than as zero", () => {
    expect(formatEthFromWei(locale, "1000")).toBe("0.000000000000001");
  });

  it("returns null for anything that is not whole wei", () => {
    expect(formatEthFromWei(locale, null)).toBeNull();
    expect(formatEthFromWei(locale, "1.5")).toBeNull();
    expect(formatEthFromWei(locale, "-1")).toBeNull();
    expect(formatEthFromWei(locale, "")).toBeNull();
  });
});

const emptyFunding: Funding = {
  contributors: null,
  totalWei: null,
  priceWei: null,
  funders: [],
  fundedWei: null,
  memeCard: null,
};

describe("hasFunding", () => {
  const empty = emptyFunding;

  it("is false for no record or an empty one", () => {
    expect(hasFunding(null)).toBe(false);
    expect(hasFunding(empty)).toBe(false);
  });

  it("is true when any fact is recorded", () => {
    expect(hasFunding({ ...empty, contributors: 12 })).toBe(true);
    expect(
      hasFunding({
        ...empty,
        funders: [{ label: "A", href: "/a", amountWei: null }],
      })
    ).toBe(true);
    expect(
      hasFunding({
        ...empty,
        funders: [{ label: "Donor", href: null, amountWei: HALF_ETH }],
      })
    ).toBe(true);
    // Ether paid in by payers whose records are not available.
    expect(hasFunding({ ...empty, fundedWei: HALF_ETH })).toBe(true);
  });
});

describe("fundingTotalWei", () => {
  // Lot 6529NM.2026.006, Chromie Squiggle #6529: the Meme Card proceeds,
  // the donor's 0.5 ETH gift, and a price of 3.01 ETH.
  const squiggle: Funding = {
    ...emptyFunding,
    totalWei: "2513665000000000000",
    priceWei: "3010000000000000000",
    funders: [{ label: "Donor", href: null, amountWei: HALF_ETH }],
    fundedWei: "3013665000000000000",
  };

  it("totals the proceeds and the funders' transfers, in full", () => {
    const total = fundingTotalWei(squiggle);
    expect(total).toBe("3013665000000000000");
    expect(formatEthExact(locale, total)).toBe("3.013665");
    expect(formatEthExact(locale, squiggle.totalWei)).toBe("2.513665");
    expect(formatEthExact(locale, squiggle.priceWei)).toBe("3.01");
  });

  it("gives no total for a single amount, which its own row shows", () => {
    expect(
      fundingTotalWei({
        ...squiggle,
        funders: [{ label: "Donor", href: null, amountWei: null }],
        fundedWei: "2513665000000000000",
      })
    ).toBeNull();
    expect(fundingTotalWei(emptyFunding)).toBeNull();
  });

  it("totals a transfer that names two funders, which gives neither an amount", () => {
    expect(
      fundingTotalWei({
        ...emptyFunding,
        funders: [
          { label: "Donor", href: null, amountWei: null },
          { label: "Second donor", href: null, amountWei: null },
        ],
        fundedWei: HALF_ETH,
      })
    ).toBe(HALF_ETH);
    expect(
      fundingTotalWei({
        ...squiggle,
        funders: [{ label: "Donor", href: null, amountWei: null }],
      })
    ).toBe("3013665000000000000");
  });
});

describe("small helpers", () => {
  it("reads the year from a date", () => {
    expect(yearOf("2026-03-04")).toBe("2026");
    expect(yearOf("2026-03-04T10:00:00Z")).toBe("2026");
    expect(yearOf(null)).toBeNull();
    expect(yearOf("March")).toBeNull();
  });

  it("names the source by the path", () => {
    expect(sourceLabel(locale, "gift")).toBe("Donor");
    expect(sourceLabel(locale, "communityPurchase")).toBe("Seller");
    expect(sourceLabel(locale, null)).toBe("Source");
  });

  it("keeps a generative work without a still when it has a live frame", () => {
    const works = [
      work("still", {
        image: { key: "k" } as unknown as CatalogueWork["image"],
      }),
      work("live", { liveView: "https://generator.artblocks.io/0x1/1" }),
      // An Art Blocks token whose source is its generator page.
      work("played", {
        playable: {
          kind: "html",
          src: "https://generator.artblocks.io/0x1/2",
          mediaType: "text/html",
        },
      }),
      // A work read from the Museum's retained copies plays on its page only.
      work("retained", {
        playable: {
          kind: "html",
          src: "https://gateway.pinata.cloud/ipfs/bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi/index.html",
          mediaType: "text/html",
        },
      }),
      work("none"),
    ];
    expect(thumbnailWorks(works).map((item) => item.id)).toEqual([
      "still",
      "live",
      "played",
    ]);
  });

  it("keeps up to four works that have an image", () => {
    const image = { key: "k" } as unknown as CatalogueWork["image"];
    const works = ["1", "2", "3", "4", "5", "6"].map((id) =>
      work(id, { image: id === "2" ? null : image })
    );
    expect(thumbnailWorks(works).map((item) => item.id)).toEqual([
      "1",
      "3",
      "4",
      "5",
    ]);
  });
});

describe("acquisitionDescription", () => {
  it("states the path, works, artists, year and accession number", () => {
    const description = acquisitionDescription(
      locale,
      acquisition("The System in Seven States", {
        path: "gift",
        accessionNumber: "6529NM.2026.001",
        date: "2026-03-04",
        works: [work("1"), work("2"), work("3")],
        artists: [{ label: "Casey Reas", href: "/a" }],
      })
    );
    expect(description).toBe(
      "The System in Seven States: a gift of 3 works by Casey Reas to the 6529 Network Museum in 2026. Accession number 6529NM.2026.001."
    );
  });

  it("uses the singular for one work", () => {
    const description = acquisitionDescription(
      locale,
      acquisition("A Gift", {
        path: "communityPurchase",
        works: [work("1")],
        artists: [{ label: "Anna Ridler", href: "/a" }],
      })
    );
    expect(description).toContain(
      "A Gift: a community purchase of one work by Anna Ridler for the 6529 Network Museum."
    );
  });

  it("names a Meme Card purchase as the other purchases are named", () => {
    const description = acquisitionDescription(
      locale,
      acquisition("Squiggle", {
        path: "memeCardFunding",
        date: "2026-11-29",
        works: [work("1")],
        artists: [{ label: "Snowfro", href: "/a" }],
      })
    );
    expect(description).toBe(
      "Squiggle: a Meme Card purchase of one work by Snowfro for the 6529 Network Museum in 2026."
    );
  });

  it("shortens a long list of artists to stay within 160 characters", () => {
    const artists = [
      "Alpha Artist",
      "Beta Artist",
      "Gamma Artist",
      "Delta Artist",
      "Epsilon Artist",
      "Zeta Artist",
    ].map((label) => ({ label, href: `/${label}` }));
    const description = acquisitionDescription(
      locale,
      acquisition("The Assembly", {
        path: "openCall",
        accessionNumber: "6529NM.2026.005",
        date: "2026-11-01",
        works: [work("1"), work("2")],
        artists,
      })
    );
    expect(description.length).toBeLessThanOrEqual(DESCRIPTION_MAX);
    expect(description).toContain("and others");
  });
});

describe("acquisitionJsonLd", () => {
  it("is a Collection with its identifier and works", () => {
    const data = acquisitionJsonLd(
      acquisition("The System in Seven States", {
        accessionNumber: "6529NM.2026.001",
        works: [work("1")],
      })
    );
    expect(data).toMatchObject({
      "@type": "Collection",
      name: "The System in Seven States",
      identifier: "6529NM.2026.001",
    });
    expect(data["hasPart"]).toHaveLength(1);
  });

  it("leaves out what the records do not establish", () => {
    const data = acquisitionJsonLd(acquisition("Untitled"));
    expect(data).not.toHaveProperty("identifier");
    expect(data).not.toHaveProperty("hasPart");
  });
});

describe("selectedWorksNote", () => {
  it("counts only works whose records state they were selected, as facts", () => {
    const selected = (id: string) =>
      work(id, { status: null, selectedUnminted: true });
    const submitted = work("s", { status: null, selectedUnminted: false });
    const selections = acquisition("Keys and Gates", {
      status: null,
      path: "openCall",
      works: [selected("1"), selected("2"), submitted],
    });
    expect(selectedWorksNote(locale, selections)).toBe(
      "2 works selected, not yet minted or accessioned"
    );
    expect(
      selectedWorksNote(locale, { ...selections, works: [selected("1")] })
    ).toBe("1 work selected, not yet minted or accessioned");
    // A submission no record calls selected is never counted as one.
    expect(
      selectedWorksNote(locale, { ...selections, works: [submitted] })
    ).toBeNull();
    expect(
      selectedWorksNote(locale, { ...selections, status: "coming" })
    ).toBeNull();
    expect(selectedWorksNote(locale, { ...selections, works: [] })).toBeNull();
  });
});
