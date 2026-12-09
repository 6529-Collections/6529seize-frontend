import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  HomeArtists,
  HomeDecisions,
  HomeFigures,
  HomeHero,
  HomePaths,
} from "@/app/museum/network/_home/HomeSections";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueCounts,
  CatalogueEssay,
} from "@/lib/museum/catalogue/types";
import { acquisition, artist, catalogue, decision, work } from "./fixture";

const locale = DEFAULT_LOCALE;

function pathsCatalogue() {
  const giftDecision = decision("12", {
    title: "Accept the gift of The System in Seven States",
    date: "2026-03-14",
    voters: 45,
  });
  const purchaseDecision = decision("15", {
    title: "Buy CENTURY #31",
    voters: 1,
  });
  return catalogue({
    decisions: [giftDecision, purchaseDecision],
    acquisitions: [
      acquisition(
        "the-system-in-seven-states",
        "gift",
        [
          work("w1", {
            title: "State One",
            artists: ["Casey Reas"],
            date: "2021",
          }),
          work("w2", { title: "State Two", artists: ["Casey Reas"] }),
        ],
        { decisions: [giftDecision] }
      ),
      acquisition(
        "century-31",
        "communityPurchase",
        [work("w3", { title: "CENTURY #31", artists: ["Casey Reas"] })],
        {
          decisions: [purchaseDecision],
          funding: {
            contributors: 12,
            totalWei: "1500000000000000000",
            priceWei: "1250000000000000000",
            fundedWei: "1500000000000000000",
          },
        }
      ),
    ],
  });
}

/**
 * Lot 6529NM.2026.006's funding, as the registry gives it: 2.513665 ETH of
 * Meme Card proceeds and a donor's 0.5 ETH from an account with no page.
 */
function memeCardFundingCatalogue(priceWei = "3010000000000000000") {
  return catalogue({
    acquisitions: [
      acquisition(
        "chromie-squiggle-6529",
        "memeCardFunding",
        [work("w4", { title: "Chromie Squiggle #6529", artists: ["Artist"] })],
        {
          funding: {
            totalWei: "2513665000000000000",
            priceWei,
            funders: [
              { label: "Donor", href: null, amountWei: "500000000000000000" },
            ],
            fundedWei: "3013665000000000000",
          },
        }
      ),
    ],
  });
}

/** The value of the fact a home funding card labels `label`. */
function factValue(facts: HTMLElement, label: string): string | null {
  const term = within(facts).getByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent ?? null;
}

describe("HomePaths", () => {
  it("opens on the first travelled path with its facts", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    const paths = screen.getByRole("list", {
      name: t(locale, "museum.catalogue.home.pathsLabel"),
    });
    const gift = within(paths).getByRole("button", { name: /^Gift/u });
    expect(gift).toHaveAttribute("aria-pressed", "true");
    expect(
      within(paths).getByRole("button", { name: /^Open call/u })
    ).toHaveAttribute("aria-pressed", "false");

    const facts = screen.getByRole("region", { name: "Gift" });
    expect(gift).toHaveAttribute("aria-controls", facts.id);
    expect(
      within(facts).getByRole("link", {
        name: "Acquisition the-system-in-seven-states",
      })
    ).toHaveAttribute(
      "href",
      "/museum/network/acquisitions/the-system-in-seven-states"
    );
    expect(within(facts).getByText("45 voters")).toBeInTheDocument();
    expect(within(facts).getByText("14 March 2026")).toBeInTheDocument();
  });

  it("shows funding facts in ether for a community purchase", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    fireEvent.click(
      screen.getByRole("button", { name: /^Community purchase/u })
    );
    const facts = screen.getByRole("region", { name: "Community purchase" });
    expect(within(facts).getByText("1.5 ETH")).toBeInTheDocument();
    expect(within(facts).getByText("1.25 ETH")).toBeInTheDocument();
    expect(within(facts).getByText("12")).toBeInTheDocument();
    expect(within(facts).getByText("1 voter")).toBeInTheDocument();
  });

  it("counts every funder in Raised, the ones without a page included", () => {
    render(<HomePaths catalogue={memeCardFundingCatalogue()} />);
    const facts = screen.getByRole("region", { name: "Meme Card purchase" });
    // The proceeds alone would read 2.513665 ETH.
    expect(factValue(facts, "Raised")).toBe("3.013665 ETH");
    expect(factValue(facts, "Price")).toBe("3.01 ETH");
  });

  it("gives a price in full, as the acquisition's page does", () => {
    // Lot .004's price, as its record gives it: 0.4589999999 ETH, not 0.459.
    render(
      <HomePaths catalogue={memeCardFundingCatalogue("458999999900000000")} />
    );
    const facts = screen.getByRole("region", { name: "Meme Card purchase" });
    expect(factValue(facts, "Price")).toBe("0.4589999999 ETH");
  });

  it("gives an untravelled path its definition and nothing invented", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    const openCall = screen.getByRole("button", { name: /^Open call/u });
    fireEvent.click(openCall);
    expect(openCall).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: /^Gift/u })).toHaveAttribute(
      "aria-pressed",
      "false"
    );
    const facts = screen.getByRole("region", { name: "Open call" });
    const definition = t(locale, "museum.catalogue.home.definition.openCall");
    expect(within(facts).getByText(definition)).toBeInTheDocument();
    expect(within(facts).queryByRole("listitem")).toBeNull();
    expect(
      screen.queryByRole("list", { name: /on the Open call path$/u })
    ).toBeNull();
    expect(
      screen.getByText(`Open call: ${definition}`, { selector: "[aria-live]" })
    ).toBeInTheDocument();
  });

  it("lights a work's route and links the work", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    const works = screen.getByRole("list", {
      name: "Works in the Collection on the Community purchase path",
    });
    const thumbnail = within(works).getByRole("button", {
      name: "Show the route of CENTURY #31 by Casey Reas",
    });
    fireEvent.click(thumbnail);
    expect(thumbnail).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /^Community purchase/u })
    ).toHaveAttribute("aria-pressed", "true");
    const facts = screen.getByRole("region", { name: "Community purchase" });
    expect(
      within(facts).getByRole("link", { name: "Casey Reas, CENTURY #31" })
    ).toHaveAttribute("href", "/museum/network/works/w3");
    expect(
      screen.getByText("Casey Reas, CENTURY #31. Community purchase.", {
        selector: "[aria-live]",
      })
    ).toBeInTheDocument();
  });
});

describe("HomePaths voted line", () => {
  const vote = decision("1276093", { decidedBy: "network" });
  const preapproval = decision("1052156", { decidedBy: "network" });

  /** Four gifts the Network voted on, and `advance` it approved in advance. */
  function giftCatalogue(advance: number) {
    const voted = Array.from({ length: 4 }, (_, index) =>
      acquisition(`voted-${index}`, "gift", [], {
        decisions: [vote],
        networkApproval: "voted",
      })
    );
    const approved = Array.from({ length: advance }, (_, index) =>
      acquisition(`advance-${index}`, "gift", [], {
        decisions: [preapproval],
        networkApproval: "advance",
      })
    );
    return catalogue({
      decisions: [vote, preapproval],
      acquisitions: [...voted, ...approved],
    });
  }

  it("names the gifts voted on and those approved in advance when both are there", () => {
    render(<HomePaths catalogue={giftCatalogue(1)} />);
    const facts = screen.getByRole("region", { name: "Gift" });
    expect(
      within(facts).getByText(
        "The 6529 Network voted on 4 of these 5 acquisitions and approved 1 more in advance."
      )
    ).toBeInTheDocument();
    expect(within(facts).queryByText(/voted on each/u)).toBeNull();
  });

  it("keeps the one line when the Network voted on every gift", () => {
    render(<HomePaths catalogue={giftCatalogue(0)} />);
    const facts = screen.getByRole("region", { name: "Gift" });
    expect(
      within(facts).getByText(
        "The 6529 Network voted on each of these 4 acquisitions."
      )
    ).toBeInTheDocument();
    expect(within(facts).queryByText(/acquisitions and approved/u)).toBeNull();
  });

  it("says approved in advance, not voted on, when that is all the Network did", () => {
    const approved = Array.from({ length: 2 }, (_, index) =>
      acquisition(`advance-${index}`, "gift", [], {
        decisions: [preapproval],
        networkApproval: "advance",
      })
    );
    render(
      <HomePaths
        catalogue={catalogue({
          decisions: [preapproval],
          acquisitions: approved,
        })}
      />
    );
    const facts = screen.getByRole("region", { name: "Gift" });
    expect(
      within(facts).getByText(
        "The 6529 Network approved each of these 2 acquisitions in advance."
      )
    ).toBeInTheDocument();
    expect(within(facts).queryByText(/voted on/u)).toBeNull();
  });
});

describe("HomePaths stages", () => {
  function stagedCatalogue() {
    const picks = Array.from({ length: 10 }, (_, index) =>
      work(`k${index}`, {
        title: `Pick ${index}`,
        artists: ["Open Call Artist"],
        status: null,
      })
    );
    return catalogue({
      acquisitions: [
        acquisition("conflict-at-its-edges", "gift", [
          work("m1", { title: "Border", artists: ["David Seymour"] }),
          work("m2", {
            title: "Arriving",
            artists: ["Eve Arnold"],
            status: "coming",
          }),
        ]),
        acquisition("keys-and-gates", "openCall", picks, { status: null }),
      ],
    });
  }

  it("keeps works not in the Collection at the Acquisition stage", () => {
    render(<HomePaths catalogue={stagedCatalogue()} />);
    const held = screen.getByRole("list", {
      name: "Works in the Collection on the Gift path",
    });
    expect(within(held).getAllByRole("button")).toHaveLength(1);
    const coming = screen.getByRole("list", {
      name: "Works coming on the Gift path",
    });
    expect(
      within(coming).getByRole("button", {
        name: "Show the route of Arriving by Eve Arnold",
      })
    ).toBeInTheDocument();
    expect(coming.parentElement).toHaveTextContent("Coming");

    expect(
      screen.queryByRole("list", {
        name: "Works in the Collection on the Open call path",
      })
    ).toBeNull();
    const selected = screen.getByRole("list", {
      name: "Works selected on the Open call path",
    });
    expect(within(selected).getAllByRole("button")).toHaveLength(8);
  });

  it("counts an open call's picks as selected, not acquired", () => {
    render(<HomePaths catalogue={stagedCatalogue()} />);
    const openCall = screen.getByRole("button", { name: /^Open call/u });
    expect(openCall).toHaveTextContent("10 works selected");
    expect(openCall).not.toHaveTextContent("acquisition");
    fireEvent.click(openCall);
    const facts = screen.getByRole("region", { name: "Open call" });
    expect(
      within(facts).getByRole("link", { name: "10 works selected" })
    ).toHaveAttribute("href", "/museum/network/acquisitions/keys-and-gates");
  });

  it("sends +N for works not in the Collection to their acquisition's page", () => {
    render(<HomePaths catalogue={stagedCatalogue()} />);
    expect(screen.getByRole("link", { name: "2 more works" })).toHaveAttribute(
      "href",
      "/museum/network/acquisitions/keys-and-gates"
    );
  });
});

describe("HomeHero", () => {
  it("carries the credit and copyright lines under the caption", () => {
    render(
      <HomeHero
        works={[
          work("w9", {
            title: "Patrolling the border",
            artists: ["David Seymour"],
            date: "1952",
            creditLine: "Gift of punk6529, 2026",
            copyright: "© David Seymour/Magnum Photos 2022 All Rights Reserved",
          }),
        ]}
      />
    );
    const title = screen.getByRole("link", { name: "Patrolling the border" });
    expect(title).toHaveAttribute("href", "/museum/network/works/w9");
    const caption = title.closest("[aria-live]");
    if (!(caption instanceof HTMLElement)) throw new Error("No caption");
    expect(
      within(caption).getByText(
        "© David Seymour/Magnum Photos 2022 All Rights Reserved"
      )
    ).toBeInTheDocument();
    expect(
      within(caption).getByText("Gift of punk6529, 2026")
    ).toBeInTheDocument();
  });

  it("draws no slideshow when no work qualifies", () => {
    render(<HomeHero works={[]} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "6529 Network Museum" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Works from the Collection" })
    ).toBeNull();
  });
});

describe("HomeArtists", () => {
  it("leads with the named artists and hides the museums line without data", () => {
    render(
      <HomeArtists
        artists={[artist("Anna Ridler"), artist("XCOPY"), artist("Casey Reas")]}
      />
    );
    const names = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((name) => name !== null && !name.startsWith("All artists"));
    expect(names).toEqual(["Casey Reas", "XCOPY", "Anna Ridler"]);
    expect(screen.queryByText(/also represented in/u)).toBeNull();
  });

  it("lists only artists with a work in the Collection or coming", () => {
    render(
      <HomeArtists
        artists={[
          artist("Casey Reas"),
          artist("Coming Artist", [], {
            works: [work("c", { status: "coming" })],
          }),
          artist("Open Call Artist", ["MoMA"], {
            works: [work("p", { status: null })],
          }),
        ]}
      />
    );
    const names = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((name) => name !== null && !name.startsWith("All artists"));
    expect(names).toEqual(["Casey Reas", "Coming Artist"]);
    // Their public collections do not count either.
    expect(screen.queryByText(/also represented in/u)).toBeNull();
    expect(screen.getByRole("link", { name: /All artists/u })).toHaveAttribute(
      "href",
      "/museum/network/artists"
    );
  });

  it("renders nothing when no artist has a work in the Collection or coming", () => {
    const { container } = render(
      <HomeArtists
        artists={[
          artist("Open Call Artist", [], {
            works: [work("p", { status: null })],
          }),
        ]}
      />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("lists organizations after every person, never among the leading names", () => {
    render(
      <HomeArtists
        artists={[
          artist("Magnum Photos", [], { isOrganization: true }),
          artist("Zed Artist"),
          artist("Casey Reas"),
        ]}
      />
    );
    const names = screen
      .getAllByRole("link")
      .map((link) => link.textContent)
      .filter((name) => name !== null && !name.startsWith("All artists"));
    expect(names).toEqual(["Casey Reas", "Zed Artist", "Magnum Photos"]);
  });

  it("lists each institution's artists with the cited works", () => {
    render(
      <HomeArtists
        artists={[
          artist("Casey Reas", ["MoMA: Process 18", "LACMA"]),
          artist("Vera Molnár", ["MoMA: Interruptions"]),
        ]}
      />
    );
    expect(
      screen.getByText(
        "Artists in the Collection are also represented in the public collections of MoMA and LACMA."
      )
    ).toBeInTheDocument();
    const work = screen.getByRole("link", { name: "Process 18" });
    expect(work).toHaveAttribute(
      "href",
      "https://example.org/moma%3A-process-18"
    );
    expect(work.getAttribute("rel")).toContain("noreferrer");
    expect(work.closest("li")).toHaveTextContent("Casey Reas: Process 18");
    // A holding the source does not name a work links the source itself.
    expect(screen.getByRole("link", { name: "source" })).toHaveAttribute(
      "href",
      "https://example.org/lacma"
    );
  });

  it("names the count and three most shared museums", () => {
    render(
      <HomeArtists
        artists={[
          artist("Casey Reas", ["MoMA", "LACMA", "Whitney Museum"]),
          artist("Vera Molnár", ["MoMA", "Centre Pompidou"]),
          artist("Alec Soth", ["MoMA", "Whitney Museum"]),
        ]}
      />
    );
    expect(
      screen.getByText(
        "Artists in the Collection are also represented in 4 public collections, including MoMA, Whitney Museum, and Centre Pompidou."
      )
    ).toBeInTheDocument();
  });
});

describe("HomeDecisions and HomeFigures", () => {
  it("lists the newest decisions with a link to all of them", () => {
    render(
      <HomeDecisions
        decisions={[
          decision("1", { title: "First", date: "2026-01-01", voters: 3 }),
          decision("2", { title: "Second", date: "2026-02-01" }),
        ]}
      />
    );
    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("Second");
    expect(items[1]).toHaveTextContent("3 voters");
    expect(
      screen.getByRole("link", { name: /All decisions/u })
    ).toHaveAttribute("href", "/museum/network/decisions");
  });

  it("renders nothing for no decisions and only figures above zero", () => {
    const { container } = render(<HomeDecisions decisions={[]} />);
    expect(container).toBeEmptyDOMElement();
    const counts: CatalogueCounts = {
      works: 29,
      worksInCollection: 29,
      worksComing: 0,
      artists: 23,
      acquisitions: 4,
      decisions: 4,
      texts: 186,
      records: 589,
    };
    const essays = [{}, {}, {}] as unknown as CatalogueEssay[];
    render(
      <HomeFigures
        catalogue={{
          counts,
          essays,
          artists: [
            artist("Casey Reas", [], { works: [work("w1")] }),
            artist("Open Call Artist", [], {
              works: [work("w2", { status: null })],
            }),
          ],
          acquisitions: [
            acquisition("reas", "gift", [work("w1")]),
            acquisition("keys-and-gates", "openCall", [], { status: null }),
          ],
        }}
      />
    );
    expect(screen.getByText("Works in the Collection")).toBeInTheDocument();
    expect(screen.getByText("Acquisitions").parentElement).toHaveTextContent(
      "1"
    );
    expect(screen.queryByText("Works coming")).toBeNull();
    expect(screen.queryByText("186")).toBeNull();
    const essaysFigure = screen.getByText("Essays").parentElement;
    expect(essaysFigure).toHaveTextContent("3");
    const artistsFigure = screen.getByText("Artists").parentElement;
    expect(artistsFigure).toHaveTextContent("1");
  });
});
