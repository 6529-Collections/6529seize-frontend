import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  HomeArtists,
  HomeDecisions,
  HomeFigures,
  HomePaths,
} from "@/app/museum/network/_home/HomeSections";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type { CatalogueCounts } from "@/lib/museum/catalogue/types";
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
          },
        }
      ),
    ],
  });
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
    fireEvent.click(screen.getByRole("button", { name: /^Community purchase/u }));
    const facts = screen.getByRole("region", { name: "Community purchase" });
    expect(within(facts).getByText("1.5 ETH")).toBeInTheDocument();
    expect(within(facts).getByText("1.25 ETH")).toBeInTheDocument();
    expect(within(facts).getByText("12")).toBeInTheDocument();
    expect(within(facts).getByText("1 voter")).toBeInTheDocument();
  });

  it("gives an untravelled path its definition and nothing invented", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    const openCall = screen.getByRole("button", { name: /^Open call/u });
    fireEvent.click(openCall);
    expect(openCall).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /^Gift/u })
    ).toHaveAttribute("aria-pressed", "false");
    const facts = screen.getByRole("region", { name: "Open call" });
    const definition = t(locale, "museum.catalogue.home.definition.openCall");
    expect(within(facts).getByText(definition)).toBeInTheDocument();
    expect(within(facts).queryByRole("listitem")).toBeNull();
    expect(
      screen.queryByRole("list", { name: "Works on the Open call path" })
    ).toBeNull();
    expect(
      screen.getByText(`Open call: ${definition}`, { selector: "[aria-live]" })
    ).toBeInTheDocument();
  });

  it("lights a work's route and links the work", () => {
    render(<HomePaths catalogue={pathsCatalogue()} />);
    const works = screen.getByRole("list", {
      name: "Works on the Community purchase path",
    });
    const thumbnail = within(works).getByRole("button", {
      name: "Casey Reas, CENTURY #31",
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
    expect(screen.getByRole("link", { name: /All decisions/u })).toHaveAttribute(
      "href",
      "/museum/network/decisions"
    );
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
    render(<HomeFigures counts={counts} />);
    expect(screen.getByText("Works in the Collection")).toBeInTheDocument();
    expect(screen.queryByText("Works coming")).toBeNull();
    expect(screen.getByText("186")).toBeInTheDocument();
  });
});
