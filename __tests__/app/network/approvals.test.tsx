import ApprovalsPage, { generateMetadata } from "@/app/network/approvals/page";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { renderToString } from "react-dom/server";
import { render, screen, within } from "@testing-library/react";

// The page reads the constant at render, so each test picks its state.
let mockRepoUrl: string | null = null;
jest.mock("@/app/network/approvals/approvalsRepo", () => ({
  get APPROVALS_REPO_URL() {
    return mockRepoUrl;
  },
}));

jest.mock("@/components/about/AboutContentsDropdown", () => ({
  AboutContentsDropdown: () => <div data-testid="contents-dropdown" />,
}));

const REPO_URL = "https://github.com/example-org/example-approvals";
const SEPOLIA_SOURCE_URL = `${REPO_URL}/tree/39f0cddef103be7d30fa92982cfefbcb76d502d1`;
const ADDRESS = "0x9636A7BD8Fa653d9CB1A718B7CccEeb97215603e";
const CODE_HASH =
  "0xe0bc0d94e4ca9c5759bde20769e2f010fdf3577258b778dd1d5c69d89657dcff";
const SEPOLIA_URL = `https://eth-sepolia.blockscout.com/address/${ADDRESS}`;
const WAVE_HREF = "/waves/3c1072f4-4f74-4657-8ad2-c7acf3c9c36d";
const WAVE_LINK = "Ministry of Validation wave";
const NEW_TAB = "(opens in a new tab)";

const FIRST_SECTION = "Why it is needed";
const STATUS_SECTION = "Where it stands";
const FEEDBACK_SECTION = "Questions and feedback";
const REVIEW_SECTION = "Help review it";
const FACTS_SECTION = "Technical facts";
const LIMITS_SECTION = "What the contract can and cannot do";
const OPENING_SECTIONS = [
  FIRST_SECTION,
  "Planned uses for a Safe",
  LIMITS_SECTION,
  STATUS_SECTION,
];
const STEP_TITLES = [
  "The owners agree",
  "The Safe records its approval on Ethereum",
  "Someone submits proof",
  "The network checks the action",
];
const NOT_LIVE_LABEL = "Not live yet";
const REVIEWS_LINE =
  "Reviewers who wrote none of the code reviewed the first version six times and this version once. It has had no external audit.";
const SOURCE_NOT_PUBLIC = "The source is not public yet.";
const SOURCE_PUBLIC =
  "The public repository includes the code and tests. It contains six full review reports and only a summary of one other completed review.";

const STATES: ReadonlyArray<{
  readonly name: string;
  readonly repoUrl: string | null;
  readonly sections: readonly string[];
}> = [
  {
    name: "while the source is not public",
    repoUrl: null,
    sections: [...OPENING_SECTIONS, FEEDBACK_SECTION, FACTS_SECTION],
  },
  {
    name: "once the source is public",
    repoUrl: REPO_URL,
    sections: [...OPENING_SECTIONS, REVIEW_SECTION, FACTS_SECTION],
  },
];

function linkTargets(): Array<string | null> {
  return screen.getAllByRole("link").map((link) => link.getAttribute("href"));
}

function expectNewTabLink(text: string, href: string) {
  const link = screen.getByRole("link", { name: `${text} ${NEW_TAB}` });
  expect(link).toHaveAttribute("href", href);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
}

function expectWaveLinkIn(section: HTMLElement) {
  const link = within(section).getByRole("link", { name: WAVE_LINK });
  expect(link).toHaveAttribute("href", WAVE_HREF);
  expect(link).not.toHaveAttribute("target");
}

describe("ApprovalsPage", () => {
  afterEach(() => {
    mockRepoUrl = null;
  });

  for (const { name, repoUrl, sections } of STATES) {
    describe(name, () => {
      beforeEach(() => {
        mockRepoUrl = repoUrl;
      });

      it("has one page heading and a labelled region for each section", () => {
        render(<ApprovalsPage />);

        expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
        expect(
          screen.getByRole("heading", { level: 1, name: "6529 Approvals" })
        ).toBeInTheDocument();
        expect(
          screen.getByText("How a Safe will sign on the 6529 Network.")
        ).toBeInTheDocument();

        expect(
          screen
            .getAllByRole("heading", { level: 2 })
            .map((heading) => heading.textContent)
        ).toEqual(sections);
        for (const title of sections) {
          expect(screen.getByRole("region", { name: title })).toContainElement(
            screen.getByRole("heading", { level: 2, name: title })
          );
        }
      });

      it("opens with the four steps of an approval, as an ordered list", () => {
        render(<ApprovalsPage />);

        const flow = screen.getByRole("list", {
          name: "How an approval travels",
        });
        expect(flow.tagName).toBe("OL");
        const steps = within(flow).getAllByRole("listitem");
        expect(steps).toHaveLength(STEP_TITLES.length);
        STEP_TITLES.forEach((title, index) => {
          expect(steps[index]).toHaveTextContent(title);
        });
        expect(steps[2]).toHaveTextContent(
          "anyone with an eligible key wallet can send proof to the 6529 Network"
        );
        expect(steps[2]).toHaveTextContent("The sender pays the network fee.");
        expect(steps[3]).toHaveTextContent(
          "The action still has to meet the network's rules."
        );

        // Steps 3 and 4 are not live, and each says so in words inside its card.
        expect(
          steps.map((step) => within(step).queryByText(NOT_LIVE_LABEL) !== null)
        ).toEqual([false, false, true, true]);

        // One icon for each step and an arrow after each step but the last,
        // all decorative.
        const graphics = flow.querySelectorAll("svg");
        expect(graphics).toHaveLength(STEP_TITLES.length * 2 - 1);
        for (const graphic of graphics) {
          expect(graphic).toHaveAttribute("aria-hidden", "true");
        }

        const firstSection = screen.getByRole("heading", {
          level: 2,
          name: FIRST_SECTION,
        });
        expect(
          flow.compareDocumentPosition(firstSection) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      });

      it("says that the 6529 Network does not yet accept approval proofs", () => {
        render(<ApprovalsPage />);

        expect(
          screen.getByText(
            "For now, steps 1 and 2 work only on Sepolia, an Ethereum test network. Steps 3 and 4 are not live yet. The 6529 Network does not yet accept approval proofs."
          )
        ).toBeInTheDocument();

        const status = screen.getByRole("region", { name: STATUS_SECTION });
        expect(status).toHaveTextContent("As of December 29, 2026:");
        expect(status).toHaveTextContent("It is not on Ethereum mainnet.");
        expect(status).toHaveTextContent(
          "The 6529 Network has yet to enable it."
        );
      });

      it("distinguishes the first proposal from later rules and separate approval types", () => {
        render(<ApprovalsPage />);

        const uses = screen.getByRole("region", {
          name: "Planned uses for a Safe",
        });
        expect(uses).toHaveTextContent(
          "The 6529 Network has yet to enable approvals."
        );
        expect(uses).toHaveTextContent(
          "A Safe can batch several calls in one Ethereum transaction."
        );
        expect(uses).toHaveTextContent(
          "The first proposal covered five actions."
        );
        expect(uses).toHaveTextContent(
          "revoke a delegation it made or renounce one it received"
        );
        expect(uses).toHaveTextContent(
          "Rule version 19 adds more actions, including naming a delegate."
        );
        expect(uses).toHaveTextContent(
          "Direct approval of keys to validate with the Safe's own TDH needs separate support."
        );
        expect(uses).toHaveTextContent(
          "Direct approval of a vote with the Safe's own TDH also needs separate support."
        );
      });

      it("explains the limits of caller identification and the effect on funds", () => {
        render(<ApprovalsPage />);

        const limits = screen.getByRole("region", { name: LIMITS_SECTION });
        expect(limits).toHaveTextContent(
          "It cannot move funds on Ethereum or access your tokens."
        );
        expect(limits).toHaveTextContent(
          "An approval can authorize a transfer on the 6529 Network."
        );
        expect(limits).toHaveTextContent(
          "If a contract in your identity forwards calls for anyone, anyone can approve in its name and act for that identity."
        );
        expect(
          screen.getByRole("region", { name: FACTS_SECTION })
        ).toHaveTextContent(
          "Those facts alone cannot prove the caller is a Safe."
        );
      });

      it("says who reviewed the contract, and that it has had no audit", () => {
        render(<ApprovalsPage />);

        const status = screen.getByRole("region", { name: STATUS_SECTION });
        expect(within(status).getByText(REVIEWS_LINE)).toBeInTheDocument();
      });

      it("says identity, and never profile", () => {
        render(<ApprovalsPage />);

        const article = screen.getByRole("article");
        expect(article).toHaveTextContent(
          "If your Safe was consolidated with your other wallets on 6529.io when identities moved to the 6529 Network, on November 30, 2026, it is part of your identity there."
        );
        expect(article).not.toHaveTextContent(/profile/i);
      });

      it("lists six limits, with who can approve third and the permanent record last", () => {
        render(<ApprovalsPage />);

        const limits = within(
          screen.getByRole("region", { name: LIMITS_SECTION })
        )
          .getAllByRole("listitem")
          .map((limit) => limit.textContent);
        expect(limits).toHaveLength(6);
        expect(limits[2]).toBe(
          "Whoever can make your Safe act can approve anything for it: enough of its owners, a module they added, or whoever set the Safe up. An approval does not expire on its own."
        );
        expect(limits[5]).toBe(
          "A record cannot be erased or changed, by anyone. Check what an approval says before the Safe signs it."
        );
      });

      it("opens the contract on Sepolia in a new tab, without an opener", () => {
        render(<ApprovalsPage />);

        expectNewTabLink("View the contract on Sepolia", SEPOLIA_URL);
      });

      it("lists the contract on Sepolia in a table with header cells", () => {
        render(<ApprovalsPage />);

        const table = within(
          screen.getByRole("region", { name: FACTS_SECTION })
        ).getByRole("table", { name: "The contract on Sepolia" });
        expect(
          within(table)
            .getAllByRole("columnheader")
            .map((cell) => cell.textContent)
        ).toEqual(["Item", "Value"]);
        expect(
          within(table)
            .getAllByRole("rowheader")
            .map((cell) => cell.textContent)
        ).toEqual([
          "Network",
          "Address",
          "Code hash",
          "Deployed",
          "Compiler",
          "License",
        ]);
        expect(
          within(table)
            .getAllByRole("cell")
            .map((cell) => cell.textContent)
        ).toEqual([
          "Sepolia",
          ADDRESS,
          CODE_HASH,
          "December 10, 2026, block 12,310,538",
          "Solidity 0.8.37",
          "MIT",
        ]);
      });

      it("lets the long hex values wrap on a narrow screen", () => {
        render(<ApprovalsPage />);

        const table = screen.getByRole("table", {
          name: "The contract on Sepolia",
        });
        expect(table).toHaveClass("tw-table-fixed", "tw-w-full");
        // Without these two, the site's empty row pseudo-elements become two
        // more columns and squeeze the values.
        expect(table).toHaveClass(
          "[&_:is(thead,tbody,tr)::before]:tw-content-none",
          "[&_:is(thead,tbody,tr)::after]:tw-content-none"
        );
        for (const value of [ADDRESS, CODE_HASH]) {
          const code = within(table).getByText(value);
          expect(code.tagName).toBe("CODE");
          expect(code).toHaveClass("tw-break-all");
        }
      });
    });
  }

  it("preserves the UK calendar dates through hydration", () => {
    const page = (
      <RouteLanguageContext.Provider value="en-GB">
        <ApprovalsPage />
      </RouteLanguageContext.Provider>
    );
    const container = document.createElement("div");
    container.innerHTML = renderToString(page);
    expect(container).toHaveTextContent("on 30 November 2026, it is part");
    expect(container).toHaveTextContent("on Sepolia since 30 November 2026");
    expect(container).toHaveTextContent("As of 29 December 2026:");
    expect(container).toHaveTextContent("10 December 2026, block 12,310,538");
    render(page, { container, hydrate: true });
    expect(container).toHaveTextContent("on 30 November 2026, it is part");
    expect(container).toHaveTextContent("on Sepolia since 30 November 2026");
    expect(container).toHaveTextContent("As of 29 December 2026:");
    expect(container).toHaveTextContent("10 December 2026, block 12,310,538");
  });

  describe("while the source is not public", () => {
    it("says so, and shows no link to GitHub", () => {
      render(<ApprovalsPage />);

      const status = screen.getByRole("region", { name: STATUS_SECTION });
      expect(status).toHaveTextContent(SOURCE_NOT_PUBLIC);
      expect(status).not.toHaveTextContent(SOURCE_PUBLIC);

      expect(linkTargets()).toEqual([SEPOLIA_URL, WAVE_HREF]);
      expect(screen.getByRole("article")).not.toHaveTextContent(/github/i);
    });

    it("asks for questions and feedback in the wave, in place of the review section", () => {
      render(<ApprovalsPage />);

      const feedback = screen.getByRole("region", { name: FEEDBACK_SECTION });
      expect(feedback).toHaveTextContent(
        "Post in the Ministry of Validation wave."
      );
      expectWaveLinkIn(feedback);

      expect(
        screen.queryByRole("heading", { name: REVIEW_SECTION })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Where to send what you find" })
      ).not.toBeInTheDocument();
    });
  });

  describe("once the source is public", () => {
    beforeEach(() => {
      mockRepoUrl = REPO_URL;
    });

    it("builds every GitHub link from the repository address", () => {
      render(<ApprovalsPage />);

      expect(linkTargets()).toEqual([
        SEPOLIA_URL,
        SEPOLIA_SOURCE_URL,
        `${REPO_URL}/blob/main/STUDY.md`,
        `${REPO_URL}/blob/main/REVIEWING.md`,
        `${REPO_URL}/blob/main/TESTING.md`,
        WAVE_HREF,
        `${REPO_URL}/issues`,
        `${REPO_URL}/blob/main/SECURITY.md`,
      ]);
    });

    it("links to the public source for the deployed Sepolia build", () => {
      render(<ApprovalsPage />);

      const status = screen.getByRole("region", { name: STATUS_SECTION });
      expect(status).toHaveTextContent(SOURCE_PUBLIC);
      expect(status).not.toHaveTextContent(SOURCE_NOT_PUBLIC);
      expectNewTabLink("Read them on GitHub", SEPOLIA_SOURCE_URL);
    });

    it("shows the review section, in place of the feedback section", () => {
      render(<ApprovalsPage />);

      const review = screen.getByRole("region", { name: REVIEW_SECTION });
      expect(review).toHaveTextContent(
        "The time to find a flaw is now, before Ethereum mainnet."
      );
      expect(review).toHaveTextContent("how to prove an approval");
      expectNewTabLink(
        "Read the study guide",
        `${REPO_URL}/blob/main/STUDY.md`
      );
      expectNewTabLink("Review the code", `${REPO_URL}/blob/main/REVIEWING.md`);
      expectNewTabLink(
        "Test it on Sepolia",
        `${REPO_URL}/blob/main/TESTING.md`
      );

      expect(review).toContainElement(
        screen.getByRole("heading", {
          level: 3,
          name: "Where to send what you find",
        })
      );
      expectWaveLinkIn(review);
      expectNewTabLink("open an issue on GitHub", `${REPO_URL}/issues`);
      expectNewTabLink("security policy", `${REPO_URL}/blob/main/SECURITY.md`);

      expect(
        screen.queryByRole("heading", { name: FEEDBACK_SECTION })
      ).not.toBeInTheDocument();
    });
  });

  it("ships with the source link on, to the public repository", () => {
    // Reads the real module, not the mock above. This expectation changes in
    // the same commit that changes the URL.
    const actual = jest.requireActual<
      typeof import("@/app/network/approvals/approvalsRepo")
    >("@/app/network/approvals/approvalsRepo");

    expect(actual.APPROVALS_REPO_URL).toBe(
      "https://github.com/6529-Collections/6529-approvals"
    );
  });

  it("uses its own title, description and canonical path in its metadata", () => {
    const metadata = generateMetadata();

    expect(metadata.title).toBe("6529 Approvals");
    expect(metadata.description).toContain(
      "How a Safe records an approval on Ethereum and how someone submits proof to the 6529 Network. Not live yet."
    );
    expect(JSON.stringify(metadata)).toContain("/network/approvals");
  });
});
