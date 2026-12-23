import { act, render, screen, within } from "@testing-library/react";
import tallies from "@/__tests__/fixtures/museum-release3/wave-vote-tallies.json";
import DecisionPage from "@/app/museum/network/decisions/[id]/page";
import DecisionsPage from "@/app/museum/network/decisions/page";
import { MuseumLanguage } from "@/components/museum/catalogue/MuseumLanguage";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import { tallyOf } from "@/lib/museum/catalogue/observations";
import type { Rec } from "@/lib/museum/catalogue/recordFields";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueDecision,
  CataloguePolicy,
  CatalogueTally,
} from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("next/navigation", () => ({
  notFound: jest.fn(() => {
    throw new Error("NEXT_NOT_FOUND");
  }),
}));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));

const proof = {
  subjectId: "0x01",
  recordType: null,
  kind: null,
  versionCount: 1,
  version: 1,
  sequence: 1,
  releaseId: null,
  digest: null,
  cid: null,
  transactionHash: null,
  blockNumber: null,
};

function decision(overrides: Partial<CatalogueDecision>): CatalogueDecision {
  return {
    id: "1",
    href: "/museum/network/decisions/1",
    title: "Casey Reas gift",
    titled: true,
    type: "giftAcceptance",
    outcome: "adopted",
    museumActed: true,
    date: "2026-11-18",
    voters: 45,
    wave: { label: "1", href: "https://6529.io/waves/abc" },
    statement: null,
    summary: null,
    works: [],
    text: {
      title: "Proposal",
      markdown: "# Proposal\n\nAccept seven works by Casey Reas.",
      kind: null,
      published: null,
      proof,
    },
    acquisitions: [
      {
        label: "seven works by Casey Reas",
        href: "/museum/network/acquisitions/casey-reas",
      },
    ],
    policies: [],
    tally: null,
    proof,
    ...overrides,
  } as unknown as CatalogueDecision;
}

/** A vote tally of the 6 December 2026 read-back, as the catalogue gives it. */
function tally(localId: string): CatalogueTally {
  const payload = (tallies as Record<string, unknown>[]).find(
    (item) =>
      (item["subject"] as Record<string, unknown>)["local_id"] === localId
  );
  if (payload === undefined) throw new Error(localId);
  const record = {
    profile: {
      recordType: "PRV_OBSERVATION",
      kind: "api_status",
      localId,
      about: [],
      body: payload["body"],
    },
  } as unknown as Rec;
  const read = tallyOf(record);
  if (read === null) throw new Error(`${localId} does not parse`);
  return { ...read.vote, proof } as unknown as CatalogueTally;
}

function work(id: string, title: string) {
  return {
    id,
    href: `/museum/network/works/${id}`,
    title,
    artists: [
      { label: "Casey Reas", href: "/museum/network/artists/casey-reas" },
    ],
    date: "2026",
    status: "inCollection",
    image: null,
    pathFact: null,
    creditLine: null,
    copyright: null,
  };
}

const decisions = [
  decision({ decidedBy: "network" }),
  decision({
    id: "3",
    href: "/museum/network/decisions/3",
    title: "Casey Reas gift",
    decidedBy: "museum",
    outcome: null,
    date: "2026-08-01",
    voters: null,
    wave: null,
    text: null,
  }),
  decision({
    id: "2",
    href: "/museum/network/decisions/2",
    title: "Collecting policy",
    type: "policyAdoption",
    outcome: "notAdopted",
    date: "2026-10-01",
    voters: 1,
    acquisitions: [],
  }),
];

const policies = [
  {
    slug: "collecting",
    href: "/museum/network/policies/collecting",
    title: "Collecting policy",
  },
] as unknown as CataloguePolicy[];

function catalogue(): Catalogue {
  return {
    source: {
      source: "fixture",
      chainId: 11155111,
      registryAddress: null,
      blockNumber: null,
      blockTimestamp: null,
      records: 2,
      verified: 2,
      releases: 1,
      openReleases: [],
      loadedAt: "2026-11-29T00:00:00Z",
      custodyAccount: null,
    },
    decisions,
    policies,
    acquisitions: [
      {
        href: "/museum/network/acquisitions/casey-reas",
        works: [work("w-1", "Process 18"), work("w-2", "Process 19")],
      },
    ],
    decisionById: (id: string) =>
      decisions.find((item) => item.id === id) ?? null,
    standardsFor: () => null,
  } as unknown as Catalogue;
}

beforeEach(() => {
  jest
    .mocked(getCatalogue)
    .mockResolvedValue({ status: "ready", catalogue: catalogue() });
});

describe("decision page", () => {
  it("keeps the English statement and proposal under translated section headings", async () => {
    await loadLocaleMessages("de-DE");
    const original = decision({ decidedBy: "network" });
    const item = {
      ...original,
      statement: "We accept this gift.\n\nThe works will stay together.",
      text: {
        ...original.text!,
        markdown:
          "# Proposal\n\n## A gift for the collection\n\nAccept all seven works.",
      },
    };
    jest.mocked(getCatalogue).mockResolvedValueOnce({
      status: "ready",
      catalogue: { ...catalogue(), decisionById: () => item },
    });
    render(
      <MuseumLanguage className="museum">
        {await DecisionPage({ params: Promise.resolve({ id: "1" }) })}
      </MuseumLanguage>
    );
    try {
      act(() => saveLanguagePreference("de-DE"));
      for (const name of ["Die Entscheidung", "Vorschlag"]) {
        expect(
          screen.getByRole("heading", { name }).closest("[lang]")
        ).toHaveAttribute("lang", "de-DE");
      }
      for (const text of [
        "We accept this gift.",
        "The works will stay together.",
        "A gift for the collection",
        "Accept all seven works.",
      ]) {
        expect(screen.getByText(text).closest("[lang]")).toHaveAttribute(
          "lang",
          "en-US"
        );
      }
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("adapts linked subjects and punctuation to the translated word order", async () => {
    await loadLocaleMessages("de-DE");
    const subjects = [
      { label: "Centuries", href: "/museum/network/acquisitions/centuries" },
      { label: "Take the Key!", href: "/museum/network/acquisitions/key" },
    ];
    const approval = decision({
      type: "approval",
      decidedBy: "museum",
      acquisitions: subjects,
    });
    jest.mocked(getCatalogue).mockResolvedValueOnce({
      status: "ready",
      catalogue: { ...catalogue(), decisionById: () => approval },
    });
    act(() => saveLanguagePreference("en-US"));
    try {
      render(await DecisionPage({ params: Promise.resolve({ id: "1" }) }));
      const lead = screen.getByText(/the Museum approved/u);
      const english =
        "On 18 November 2026 the Museum approved Centuries and Take the Key!";
      expect(lead.textContent).toBe(english);
      act(() => saveLanguagePreference("de-DE"));
      expect(lead.textContent).toBe(
        "Am 18. November 2026 hat das Museum Centuries und Take the Key! genehmigt."
      );
      for (const { label, href } of subjects) {
        expect(within(lead).getByRole("link", { name: label })).toHaveAttribute(
          "href",
          href
        );
      }
      act(() => saveLanguagePreference("en-US"));
      expect(lead.textContent).toBe(english);
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("opens on what was decided, by whom and when", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "1" }) }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Casey Reas gift" })
    ).toBeInTheDocument();
    expect(screen.getByText("Gift vote")).toBeInTheDocument();
    const lead = screen.getByText(/the 6529 Network voted for the gift of/u);
    expect(lead.textContent).toBe(
      "On 18 November 2026 the 6529 Network voted for the gift of seven works by Casey Reas."
    );
    expect(
      within(lead).getByRole("link", { name: "seven works by Casey Reas" })
    ).toHaveAttribute("href", "/museum/network/acquisitions/casey-reas");
    expect(screen.getByText("45 voters")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "The vote in the Wave" })
    ).toHaveAttribute("href", "https://6529.io/waves/abc");
    expect(
      screen.getByRole("heading", { name: "Proposal" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Accept seven works by Casey Reas.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Record" })).toBeInTheDocument();
    expect(screen.queryByText(/View Wave publication/u)).toBeNull();
    expect(screen.getByRole("heading", { name: "Voting" })).toBeInTheDocument();
  });

  it("shows the works the decision concerns, from its acquisitions", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "1" }) }));
    const works = screen.getByRole("heading", { level: 2, name: "Works" });
    const section = works.closest("section");
    expect(section).not.toBeNull();
    expect(
      within(section as HTMLElement).getAllByRole("heading", { level: 3 })
    ).toHaveLength(2);
  });

  it("names the Museum, not a vote, for a decision the Museum made", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "3" }) }));
    const lead = screen.getByText(/the Museum accepted the gift of/u);
    expect(lead.textContent).toBe(
      "On 1 August 2026 the Museum accepted the gift of seven works by Casey Reas."
    );
    expect(screen.getByText("Gift acceptance")).toBeInTheDocument();
    expect(screen.queryByText(/voted/u)).toBeNull();
    expect(screen.queryByText(/voters?$/u)).toBeNull();
    expect(screen.queryByRole("heading", { name: "Voting" })).toBeNull();
  });

  it("answers an unknown decision with not found", async () => {
    await expect(
      DecisionPage({ params: Promise.resolve({ id: "missing" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("says the registry could not be read, without a decision", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    render(await DecisionPage({ params: Promise.resolve({ id: "1" }) }));
    expect(screen.getByRole("alert")).toHaveTextContent("Try again");
  });
});

describe("the vote, voter by voter", () => {
  const maxPain = tally("6529NM-GOV-1336667.TALLY-01");
  const keysAndGates = tally("6529NM-AP-01-OUT-001.TALLY-01");
  const voted = (id: string, vote: CatalogueTally) =>
    decision({
      id,
      href: `/museum/network/decisions/${id}`,
      decidedBy: "network",
      type: "approval",
      tally: vote,
    });
  /** A vote set back to 0 before the time lock began. */
  const withdrawn = (profileId: string, handle: string) => ({
    profileId,
    handle,
    wallet: null,
    direction: "withdrawn" as const,
    counted: 0,
    cast: 0,
    lastVotedAt: "2026-07-04T22:38:29.000Z",
  });
  const extra = [
    voted("1336667", maxPain),
    voted("ap-01-out-001", keysAndGates),
    voted("1052714", tally("6529NM-GOV-1052714.TALLY-01")),
    // 1052437's figures: a vote against, and a list 3,546,361 TDH above
    // the Wave's own total.
    voted("1052437", {
      ...maxPain,
      tdhFor: 89_341_833,
      tdhAgainst: 144_997,
      storedTotal: 85_650_475,
      listMinusStored: 3_546_361,
      votes: [
        {
          profileId: "g",
          handle: "gpebbles",
          wallet: null,
          direction: "for",
          counted: 19_597_870,
          cast: 19_597_870,
          lastVotedAt: "2026-06-02T16:41:05.000Z",
        },
        {
          profileId: "u",
          handle: "___",
          wallet: null,
          direction: "against",
          counted: 144_997,
          cast: 420_000,
          lastVotedAt: "2026-06-04T03:33:12.000Z",
        },
      ],
    }),
    // Ten votes set back to 0, beside a late vote that counted 0.
    voted("ap-01-out-008", {
      ...keysAndGates,
      votes: [
        ...keysAndGates.votes,
        ...Array.from({ length: 10 }, (_, index) =>
          withdrawn(`w-${index}`, `withdrew${index}`)
        ),
      ],
    }),
    voted("wallets", {
      ...maxPain,
      listMinusStored: 0,
      votes: [
        {
          profileId: "a",
          handle: null,
          wallet: "0x43b0bd27d5016e969193412933387b0dd4cf3e0a",
          direction: "for",
          counted: 5,
          cast: 5,
          lastVotedAt: "2026-08-26T08:11:13.000Z",
        },
        {
          ...withdrawn("b", "GelatoGenesis"),
          lastVotedAt: "2026-06-02T14:02:03.000Z",
        },
      ],
    }),
  ];

  beforeEach(() => {
    const all = [...decisions, ...extra];
    jest.mocked(getCatalogue).mockResolvedValue({
      status: "ready",
      catalogue: {
        ...catalogue(),
        decisions: all,
        decisionById: (id: string) =>
          all.find((item) => item.id === id) ?? null,
      } as unknown as Catalogue,
    });
  });

  async function voteSection(id: string): Promise<HTMLElement> {
    render(await DecisionPage({ params: Promise.resolve({ id }) }));
    const heading = screen.getByRole("heading", {
      level: 2,
      name: "How the 6529 Network voted",
    });
    return heading.closest("section") as HTMLElement;
  }

  /** Each labelled figure list in the section, label to value. */
  function factLists(section: HTMLElement): Record<string, string>[] {
    return Array.from(section.querySelectorAll("dl")).map((list) =>
      Object.fromEntries(
        Array.from(list.querySelectorAll("dt")).map((term) => [
          term.textContent,
          term.nextElementSibling?.textContent ?? "",
        ])
      )
    );
  }

  function cells(row: HTMLElement): string[] {
    // `hidden`: a row may sit in a closed disclosure.
    return within(row)
      .getAllByRole("cell", { hidden: true })
      .map((cell) => cell.textContent ?? "");
  }

  const RULE =
    "The Wave adopts a proposal when the TDH for it, less the TDH against it, reaches 69,000,000 and stays at or above that for twenty-four hours.";
  const TIME_LOCK =
    "The Wave counts each vote as its average over the twenty-four hours before the decision, so a vote set late counts only in part.";
  const CAST_NOTE =
    "Where the TDH counted differs from the vote as the voter last set it, the row also shows that last vote, marked “cast”.";
  const STORED =
    "The Wave's own total is the final vote it recorded when it decided. It keeps that total apart from the list of votes and gives no breakdown of it.";

  it("leads with the close date and the TDH each way, then the rule and every vote", async () => {
    const section = await voteSection("1336667");
    const [headline, details, totals] = factLists(section);
    expect(headline).toEqual({
      Decided: "27 August 2026",
      For: "97,358,432 TDH",
      Against: "0 TDH",
    });
    expect(details).toEqual({ Proposed: "24 August 2026", Voters: "25" });
    // The close date and the totals are set larger than the rest, each
    // label on its value's baseline.
    const [prominent, secondary] = Array.from(section.querySelectorAll("dl"));
    expect(prominent?.querySelector("dd")).toHaveClass("tw-text-lg");
    expect(secondary?.querySelector("dd")).toHaveClass("tw-text-sm");
    expect(prominent?.querySelector("div")).toHaveClass("tw-items-baseline");
    expect(within(section).getByText(RULE)).toBeInTheDocument();
    // Rows here carry a cast line, so the time-lock note says what it is.
    expect(
      within(section).getByText(`${TIME_LOCK} ${CAST_NOTE}`)
    ).toBeInTheDocument();
    expect(totals).toEqual({
      "Net of the listed votes": "97,358,432 TDH",
      "The Wave's own total": "97,358,417 TDH",
      Difference: "15 TDH",
    });
    expect(within(section).getByText(STORED)).toBeInTheDocument();
    expect(
      within(section).getByText(
        "Voter names are as 6529.io showed them on 6 December 2026."
      )
    ).toBeInTheDocument();
    expect(within(section).queryByText(/counted 0 TDH/u)).toBeNull();

    const table = within(section).getByRole("table", {
      name: "Votes, largest first",
    });
    expect(table).toHaveClass("tw-table-fixed");
    // The last vote time is a column from a tablet's width, and a line
    // under the voter's name below it.
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((cell) => cell.textContent)
    ).toEqual([
      "VoterLast vote (UTC)",
      "Vote",
      "TDH counted",
      "Last vote (UTC)",
    ]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(25);
    expect(rows[0]).toHaveClass(
      "tw-flex",
      "tw-flex-wrap",
      "@[19rem]/votes:tw-table-row"
    );
    expect(table.querySelector("colgroup")).toHaveClass(
      "tw-hidden",
      "@[19rem]/votes:tw-table-column-group"
    );
    const ruskin = within(rows[0]!).getByRole("rowheader");
    expect(
      within(ruskin).getByRole("link", { name: "Ruskin" })
    ).toHaveAttribute("href", "/Ruskin");
    expect(
      within(ruskin).getByText("26 August 2026, 08:11").parentElement
    ).toHaveClass("@[32rem]/votes:tw-hidden");
    expect(cells(rows[0]!)).toEqual([
      "For",
      "26,040,927",
      "26 August 2026, 08:11",
    ]);
    expect(within(rows[0]!).getAllByRole("cell").at(-1)).toHaveClass(
      "tw-hidden",
      "@[32rem]/votes:tw-table-cell"
    );
    // A vote set late counts in part; what was cast shows under the count.
    const late = within(table)
      .getByRole("link", { name: "SunRunner" })
      .closest("tr") as HTMLElement;
    expect(cells(late)).toEqual([
      "For",
      "526,707cast 4,195,555",
      "27 August 2026, 15:50",
    ]);
    // The cast value stays on its own line and can reflow within the
    // TDH column. At doubled text fixed rem widths left no room for names.
    expect(within(late).getByText("cast 4,195,555")).toHaveClass(
      "tw-block",
      "tw-whitespace-normal"
    );
    const columns = table.querySelectorAll("col");
    expect(columns[1]).toHaveClass("tw-w-[28%]", "@[32rem]/votes:tw-w-[20%]");
    expect(columns[2]).toHaveClass("tw-w-[38%]", "@[32rem]/votes:tw-w-[26%]");
    expect(columns[3]).toHaveClass(
      "tw-hidden",
      "@[32rem]/votes:tw-table-column",
      "@[32rem]/votes:tw-w-[30%]"
    );
    // 25 votes: nothing folds away.
    expect(section.querySelector("details")).toBeNull();
  });

  it("gives the net, the Wave's own total and the difference as figures", async () => {
    const section = await voteSection("1052437");
    expect(factLists(section)[2]).toEqual({
      "Net of the listed votes": "89,196,836 TDH",
      "The Wave's own total": "85,650,475 TDH",
      Difference: "3,546,361 TDH",
    });
    expect(within(section).getByText(STORED)).toBeInTheDocument();
    const against = within(section)
      .getByRole("link", { name: "___" })
      .closest("tr") as HTMLElement;
    expect(cells(against)).toEqual([
      "Against",
      "144,997cast 420,000",
      "4 June 2026, 03:33",
    ]);
  });

  it("folds the votes after the first 25 into one table, a late vote of 0 TDH among them", async () => {
    const section = await voteSection("ap-01-out-001");
    expect(factLists(section)[1]).toMatchObject({ Voters: "62" });
    // A ranking Wave has no threshold to state.
    expect(within(section).queryByText(/adopts a proposal/u)).toBeNull();
    expect(
      within(section).getByText(
        "One vote counted 0 TDH because, averaged over the twenty-four hours before the decision, it came to less than one whole TDH. The Wave leaves that voter out of its count of voters."
      )
    ).toBeInTheDocument();
    expect(factLists(section)[2]).toEqual({
      "Net of the listed votes": "18,739,373 TDH",
      "The Wave's own total": "18,739,379 TDH",
      Difference: "6 TDH",
    });
    const first = within(section).getByRole("table", {
      name: "Votes, largest first",
    });
    expect(within(first).getAllByRole("row")).toHaveLength(26);

    const more = section.querySelector("details") as HTMLElement;
    expect(more).not.toHaveAttribute("open");
    const summary = more.querySelector("summary") as HTMLElement;
    // Styled as the page's Show button; the label follows the state.
    expect(summary).toHaveClass("tw-rounded-md", "tw-border");
    expect(within(summary).getByText("Show 38 more votes")).toHaveClass(
      "group-open:tw-hidden"
    );
    expect(within(summary).getByText("Show fewer votes")).toHaveClass(
      "tw-hidden",
      "group-open:tw-inline"
    );
    const rest = within(more).getByRole("table", {
      name: "More votes, largest first",
      hidden: true,
    });
    // One header row on screen: the later rows share the first table's
    // columns, and their own header is for assistive technology only.
    expect(rest).toHaveClass("tw-table-fixed");
    expect(rest.querySelector("thead")).toHaveClass("tw-sr-only");
    expect(first.querySelector("thead")).not.toHaveClass("tw-sr-only");
    const columns = (table: HTMLElement) =>
      Array.from(table.querySelectorAll("col")).map((col) => col.className);
    expect(columns(rest)).toEqual(columns(first));
    // The site's empty ::before and ::after would become anonymous cells, and
    // so empty columns under the fixed layout: both tables turn them off on
    // the table, its sections and every row.
    for (const table of [first, rest]) {
      const parts = [
        table,
        ...Array.from(table.querySelectorAll("thead, tbody, tr")),
      ];
      for (const part of parts) {
        expect(part).toHaveClass(
          "before:tw-content-none",
          "after:tw-content-none"
        );
      }
    }
    const rows = within(rest).getAllByRole("row", { hidden: true }).slice(1);
    expect(rows).toHaveLength(38);
    const zero = within(rest)
      .getByRole("link", { name: "GelatoGenesis", hidden: true })
      .closest("tr") as HTMLElement;
    expect(zero).toBe(rows.at(-1));
    expect(cells(zero)).toEqual(["For", "0cast 1", "8 July 2026, 14:17"]);
  });

  it("names the withdrawn votes, how many, and what their date means", async () => {
    const section = await voteSection("ap-01-out-008");
    expect(
      within(section).getByText(
        "Ten voters withdrew their votes, setting them back to 0 before the last twenty-four hours of the vote. Their rows show 0 TDH and the time each was set back to 0, and the Wave leaves them out of its count of voters."
      )
    ).toBeInTheDocument();
    // The late vote of 0 TDH is still explained apart from them.
    expect(
      within(section).getByText(/^One vote counted 0 TDH/u)
    ).toBeInTheDocument();
    expect(within(section).getByText("Show 48 more votes")).toBeInTheDocument();
  });

  it("says voting was open, gives the rule and the read date once, and counts nothing", async () => {
    const section = await voteSection("1052714");
    const [headline, details] = factLists(section);
    expect(headline).toEqual({
      For: "11,837,051 TDH",
      Against: "9,029,269 TDH",
    });
    expect(details).toEqual({ Proposed: "2 June 2026", Voters: "20" });
    expect(
      within(section).getByText(
        "Voting was open when the Museum read these votes on 6 December 2026; each figure, and each voter's name, is as it stood then."
      )
    ).toBeInTheDocument();
    expect(
      within(section).getByText(
        "The Wave adopts a proposal when the TDH for it, less the TDH against it, reaches 69,000,000 and stays at or above that for twenty-four hours. When the Museum read the votes, the proposal stood at 2,807,782 TDH."
      )
    ).toBeInTheDocument();
    expect(section.textContent).not.toMatch(/counted|before the decision/u);
    // The notes give the read date once (a vote set that day is dated too).
    const notes = Array.from(
      section.querySelectorAll("p"),
      (note) => note.textContent
    ).join(" ");
    expect(notes.match(/6 December 2026/gu)).toHaveLength(1);
    // The list and the Wave's own total agree.
    expect(within(section).queryByText("The Wave's own total")).toBeNull();
    const table = within(section).getByRole("table", {
      name: "Votes, largest first",
    });
    expect(within(table).getAllByRole("columnheader")[2]).toHaveTextContent(
      /^TDH$/u
    );
    const david = within(section)
      .getByRole("link", { name: "david" })
      .closest("tr") as HTMLElement;
    expect(cells(david)[0]).toBe("Against");
  });

  it("names a voter without a handle by wallet, and one withdrawn vote", async () => {
    const section = await voteSection("wallets");
    const wallet = within(section).getByRole("link", {
      name: "0x43b0bd27d5016e969193412933387b0dd4cf3e0a",
    });
    expect(wallet).toHaveAttribute(
      "href",
      "/0x43b0bd27d5016e969193412933387b0dd4cf3e0a"
    );
    expect(
      within(section).getByText(
        "One voter withdrew a vote, setting it back to 0 before the last twenty-four hours of the vote. The row shows 0 TDH and when the vote was set back to 0, and the Wave leaves that voter out of its count of voters."
      )
    ).toBeInTheDocument();
    const row = within(section)
      .getByRole("link", { name: "GelatoGenesis" })
      .closest("tr") as HTMLElement;
    expect(cells(row)).toEqual(["Withdrawn", "0", "2 June 2026, 14:02"]);
    expect(within(section).queryByText("The Wave's own total")).toBeNull();
  });

  it("has no vote section when no record gives the votes", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "1" }) }));
    expect(
      screen.queryByRole("heading", { name: "How the 6529 Network voted" })
    ).toBeNull();
  });
});

describe("decisions index", () => {
  it("lists decisions newest first with outcome, date, voters and type", async () => {
    render(await DecisionsPage({ searchParams: Promise.resolve({}) }));
    const list = screen.getByRole("list", { name: "3 decisions" });
    const rows = within(list).getAllByRole("listitem");
    expect(
      rows.map((row) => within(row).getByRole("link").textContent)
    ).toEqual([
      "Gift vote: Casey Reas gift",
      "Policy adoption: Collecting policy",
      "Gift acceptance: Casey Reas gift",
    ]);
    expect(rows[1]).toHaveTextContent("1 voter");
    // The name gives the type and the line under it the date, each once.
    expect(rows[1]?.textContent?.match(/Policy adoption/gu)).toHaveLength(1);
    expect(rows[1]?.textContent?.match(/1 October 2026/gu)).toHaveLength(1);
    expect(rows[1]?.querySelector("time")).toHaveTextContent("1 October 2026");
    expect(rows[2]).not.toHaveTextContent(/voter/u);
    expect(
      screen.getByRole("heading", { name: "Policies" })
    ).toBeInTheDocument();
  });

  it("filters by the address and offers a way back to all", async () => {
    render(
      await DecisionsPage({
        searchParams: Promise.resolve({ outcome: "not-adopted" }),
      })
    );
    const list = screen.getByRole("list", { name: "1 decision" });
    expect(within(list).getByRole("link").textContent).toBe(
      "Policy adoption: Collecting policy"
    );
    expect(screen.getByRole("link", { name: "All decisions" })).toHaveAttribute(
      "href",
      "/museum/network/decisions"
    );
    expect(screen.getByLabelText("Outcome")).toHaveValue("not-adopted");
  });
});

describe("corrections and decisions nothing titles", () => {
  const correction = (
    id: string,
    date: string,
    statement: string,
    summary: string | null = null
  ) =>
    decision({
      id,
      href: `/museum/network/decisions/${id}`,
      title: "Casey Reas gift",
      type: "correction",
      decidedBy: "museum",
      // A correction takes no outcome word, as the Museum's acceptances don't.
      outcome: null,
      date,
      voters: null,
      wave: null,
      text: null,
      statement,
      summary,
    });
  const extra = [
    correction(
      "c-1",
      "2026-12-03T23:00:00Z",
      "The field now carries the hash of the file's bytes."
    ),
    correction(
      "c-2",
      "2026-11-29T16:03:36Z",
      "The deed is added to each work's title record.",
      "Each work's title record now names the deed."
    ),
    decision({
      id: "1052156",
      href: "/museum/network/decisions/1052156",
      title: "1052156",
      titled: false,
      type: "governance",
      decidedBy: "network",
      date: "2026-06-05T05:25:15Z",
      voters: 21,
      acquisitions: [],
      text: null,
      statement:
        "On 5 June 2026 the 6529 Network voted to bring Art Blocks collections within the Collection's scope. Each gift still goes through the Museum's usual checks.",
    }),
    // Titled by its record (a release's on-chain label).
    decision({
      id: "1052148",
      href: "/museum/network/decisions/1052148",
      title: "Preapproval of gifts of Autoglyphs",
      ownTitle: true,
      type: "governance",
      decidedBy: "network",
      date: "2026-06-05T02:10:15Z",
      voters: 25,
      acquisitions: [],
      text: null,
      statement:
        "On 5 June 2026 the 6529 Network voted to bring Autoglyphs within the Collection's scope.",
    }),
  ];

  beforeEach(() => {
    const all = [...decisions, ...extra];
    jest.mocked(getCatalogue).mockResolvedValue({
      status: "ready",
      catalogue: {
        ...catalogue(),
        decisions: all,
        decisionById: (id: string) =>
          all.find((item) => item.id === id) ?? null,
      } as unknown as Catalogue,
    });
  });

  it("shows a correction as the Museum's act, in its own words, with no outcome word", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "c-1" }) }));
    expect(screen.getByText("Correction")).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Outcome and vote" })
    ).toBeNull();
    expect(
      screen.getByText(/the Museum corrected the records of/u).textContent
    ).toBe(
      "On 3 December 2026 the Museum corrected the records of seven works by Casey Reas."
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "The decision" })
    ).toBeInTheDocument();
    expect(
      screen.getByText("The field now carries the hash of the file's bytes.")
    ).toBeInTheDocument();
  });

  it("heads a decision with the title its record gives it", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "1052148" }) }));
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Preapproval of gifts of Autoglyphs",
      })
    ).toBeInTheDocument();
    expect(screen.getByText("Governance")).toBeInTheDocument();
  });

  it("names a decision nothing titles by its date, never its identifier", async () => {
    render(await DecisionPage({ params: Promise.resolve({ id: "1052156" }) }));
    expect(
      screen.getByRole("heading", { level: 1, name: "Decision of 5 June 2026" })
    ).toBeInTheDocument();
    expect(screen.queryByText(/1052156/u)).toBeNull();
  });

  it("leads a row with the summary its record gives, not its statement", async () => {
    render(await DecisionsPage({ searchParams: Promise.resolve({}) }));
    const rows = screen
      .getAllByRole("link", { name: "Correction: Casey Reas gift" })
      .map((link) => link.closest("li") as HTMLElement);
    expect(rows[1]).toHaveTextContent(
      "Each work's title record now names the deed."
    );
    expect(rows[1]).not.toHaveTextContent(
      "The deed is added to each work's title record."
    );
    expect(rows[0]).toHaveTextContent(
      "The field now carries the hash of the file's bytes."
    );
    for (const row of rows) {
      expect(row.querySelector("p")).toHaveAttribute("lang", "en-US");
    }
  });

  it("tells same-named decisions apart by their dates and says what an untitled one decided", async () => {
    render(await DecisionsPage({ searchParams: Promise.resolve({}) }));
    const list = screen.getByRole("list", { name: "7 decisions" });
    const names = within(list)
      .getAllByRole("listitem")
      .map((row) => within(row).getByRole("link").textContent);
    expect(names).toContain("Decision of 5 June 2026");
    // Two corrections of one acquisition share a name; the date under each
    // tells them apart, and neither name repeats it.
    const corrections = within(list)
      .getAllByRole("link", { name: "Correction: Casey Reas gift" })
      .map((link) => link.closest("li") as HTMLElement);
    expect(
      corrections.map((row) => row.querySelector("time")?.textContent)
    ).toEqual(["3 December 2026", "29 November 2026"]);
    // A title the record gives itself stands alone; the row names the kind.
    const own = within(list)
      .getByRole("link", { name: "Preapproval of gifts of Autoglyphs" })
      .closest("li") as HTMLElement;
    expect(own).toHaveTextContent("Governance");
    // Its title says what was decided, so the row adds no summary.
    expect(own).not.toHaveTextContent("voted to bring Autoglyphs");
    const untitled = within(list)
      .getByRole("link", { name: "Decision of 5 June 2026" })
      .closest("li") as HTMLElement;
    expect(untitled).toHaveTextContent(
      "On 5 June 2026 the 6529 Network voted to bring Art Blocks collections within the Collection's scope."
    );
    // Its name holds the date, so the line under it does not repeat it.
    expect(untitled.querySelector("time")).toBeNull();
    expect(untitled).toHaveTextContent("Governance");
    const [corrected] = corrections;
    expect(corrected).toHaveTextContent(
      "The field now carries the hash of the file's bytes."
    );
    // "Correction" opens the name and is not repeated as the row's type.
    expect(corrected?.textContent?.match(/Correction/gu)).toHaveLength(1);
    // The Outcome filter offers only the model's three words.
    const outcome = screen.getByLabelText("Outcome");
    expect(
      within(outcome)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual(["All outcomes", "Adopted", "Not adopted"]);
  });
});
