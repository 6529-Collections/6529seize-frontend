import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  HomeArtists,
  HomeDecisions,
  HomeFigures,
  HomeHero,
} from "@/app/museum/network/_home/HomeSections";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import type {
  CatalogueCounts,
  CatalogueEssay,
} from "@/lib/museum/catalogue/types";
import { acquisition, artist, catalogue, decision, work } from "./fixture";

const locale = DEFAULT_LOCALE;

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
