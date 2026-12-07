import { render, screen, within } from "@testing-library/react";
import DecisionPage from "@/app/museum/network/decisions/[id]/page";
import DecisionsPage from "@/app/museum/network/decisions/page";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueDecision,
  CataloguePolicy,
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
    proof,
    ...overrides,
  } as unknown as CatalogueDecision;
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
