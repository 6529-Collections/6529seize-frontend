import { act, render, screen, within } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages } from "@/i18n/messages";
import AboutTextPage, {
  generateMetadata,
} from "@/app/museum/network/about/[slug]/page";
import MuseumAboutPage from "@/app/museum/network/about/page";
import MuseumStandardsPage from "@/app/museum/network/about/standards/page";
import {
  aboutTextDescription,
  howTheMuseumWorks,
  standardsAreGrouped,
  standardsGroups,
} from "@/app/museum/network/about/aboutTexts";
import {
  linkedPages,
  linkPage,
} from "@/app/museum/network/about/aboutStatement";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type {
  Catalogue,
  CatalogueAboutText,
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
  recordType: "PRV_DOCUMENT",
  kind: "report",
  versionCount: 1,
  version: 1,
  sequence: 1,
  releaseId: null,
  digest: null,
  cid: null,
  transactionHash: null,
  blockNumber: null,
};

function aboutText(
  slug: string,
  title: string,
  documentClass: CatalogueAboutText["documentClass"]
): CatalogueAboutText {
  return {
    slug,
    href: `/museum/network/about/${slug}`,
    title,
    documentClass,
    text: {
      title,
      markdown: `# ${title}\n\nThe Museum keeps every record on chain. More follows.\n\n## Scope\n\nThe scope.`,
      kind: "report",
      published: "2026-11-29T14:00:00Z",
      path: `docs/${slug}.md`,
      proof,
    },
    proof,
  } as CatalogueAboutText;
}

const aboutTexts = [
  aboutText("open-museum", "The Open Museum", "institutionalStatement"),
  aboutText("bagit", "BagIt", "museumStandard"),
  aboutText(
    "founding-and-operating-principles",
    "Founding and Operating Principles",
    "foundingNote"
  ),
  aboutText("caip-19", "CAIP-19", "museumStandard"),
];

const SOURCE = {
  source: "fixture",
  chainId: 11155111,
  registryAddress: null,
  blockNumber: null,
  blockTimestamp: null,
  records: 4,
  verified: 4,
  releases: 3,
  openReleases: [],
  loadedAt: "2026-11-29T00:00:00Z",
  custodyAccount: null,
};

const COUNTS = {
  works: 0,
  worksInCollection: 0,
  worksComing: 0,
  artists: 0,
  acquisitions: 0,
  decisions: 0,
  texts: 4,
  records: 4,
};

/** A made-up registry address. */
const REGISTRY = "0x00000000000000000000000000000000000000a1";

function catalogue(
  texts: readonly CatalogueAboutText[],
  overrides: Readonly<Record<string, unknown>> = {}
): Catalogue {
  return {
    source: SOURCE,
    counts: COUNTS,
    artists: [],
    acquisitions: [],
    policies: [],
    aboutTexts: texts,
    aboutTextBySlug: (slug: string) =>
      texts.find((item) => item.slug === slug) ?? null,
    hrefForPath: () => null,
    hrefForSourceFile: () => null,
    ...overrides,
  } as unknown as Catalogue;
}

function ready(
  texts: readonly CatalogueAboutText[] = aboutTexts,
  overrides: Readonly<Record<string, unknown>> = {}
) {
  jest.mocked(getCatalogue).mockResolvedValue({
    status: "ready",
    catalogue: catalogue(texts, overrides),
  });
}

/** Each link's words and address, in page order. */
function linksIn(element: HTMLElement): [string | null, string | null][] {
  return within(element)
    .getAllByRole("link")
    .map((link): [string | null, string | null] => [
      link.textContent,
      link.getAttribute("href"),
    ]);
}

beforeEach(() => ready());

describe("About texts", () => {
  it("gives one line per kind of text, the standards on a page of their own", () => {
    expect(
      howTheMuseumWorks({ aboutTexts, policies: [] }).map((group) => [
        group.key,
        group.links.map((link) => link.href),
      ])
    ).toEqual([
      [
        "foundingNote",
        ["/museum/network/about/founding-and-operating-principles"],
      ],
      ["statements", ["/museum/network/about/open-museum"]],
      ["standards", ["/museum/network/about/standards"]],
      ["questions", ["/museum/network/faq"]],
    ]);
    const groups = standardsGroups(aboutTexts);
    expect(
      groups.map((group) => [group.key, group.links.map((link) => link.label)])
    ).toEqual([["museumStandard", ["BagIt", "CAIP-19"]]]);
    expect(standardsAreGrouped(groups)).toBe(false);
  });

  it("keeps the Questions line when the records hold no text", () => {
    expect(
      howTheMuseumWorks({ aboutTexts: [], policies: [] }).map((group) => [
        group.key,
        group.links.map((link) => [
          render(link.label).container.textContent,
          link.href,
        ]),
      ])
    ).toEqual([["questions", [["All questions", "/museum/network/faq"]]]]);
  });

  it("keeps one Standards line when the records hold only a report", () => {
    expect(
      howTheMuseumWorks({
        aboutTexts: [aboutText("gift-report", "A gift report", "report")],
        policies: [],
      }).map((group) => [group.key, group.links.map((link) => link.href)])
    ).toEqual([
      ["standards", ["/museum/network/about/standards"]],
      ["questions", ["/museum/network/faq"]],
    ]);
  });

  it("describes a text from its opening, in at most 160 characters", () => {
    const description = aboutTextDescription(aboutTexts[0]!);
    expect(description).toBe(
      "The Open Museum, published by the 6529 Network Museum. The Museum keeps every record on chain."
    );
    expect(description.length).toBeLessThanOrEqual(160);
  });
});

describe("Links a statement section gives", () => {
  it("compares links by the page they open, 6529.io addresses by their path", () => {
    expect(
      linkPage("https://6529.io/museum/network/essays#essays-guides")
    ).toBe("/museum/network/essays");
    expect(linkPage("https://www.6529.io/museum/network/")).toBe(
      "/museum/network"
    );
    expect(linkPage("/museum/network#museum-home-provenance")).toBe(
      "/museum/network"
    );
    expect(linkPage("/museum/network/collection?coming=1")).toBe(
      "/museum/network/collection"
    );
    expect(linkPage("https://6529.io")).toBe("/");
    expect(linkPage("https://sepolia.etherscan.io/address/0xab")).toBe(
      "https://sepolia.etherscan.io/address/0xab"
    );
    expect([
      ...linkedPages(
        [
          "A [Wave](https://6529.io/waves/x) and <https://6529.io/museum/network/collection>.",
          "",
          "[home]: /museum/network#top",
        ].join("\n")
      ),
    ]).toEqual(["/waves/x", "/museum/network/collection", "/museum/network"]);
  });
});

describe("About text page", () => {
  it("shows the text under About, with its contents and its record", async () => {
    render(
      await AboutTextPage({ params: Promise.resolve({ slug: "open-museum" }) })
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "The Open Museum" })
    ).toBeInTheDocument();
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(trail)
        .getAllByRole("link")
        .map((link) => link.textContent)
    ).toEqual(["6529 Network Museum", "About"]);
    expect(trail).toHaveTextContent("The Open Museum");
    expect(
      screen.getByText("The Museum keeps every record on chain. More follows.")
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Scope" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Record" })).toBeInTheDocument();
    expect(screen.queryByText("Essay")).toBeNull();
  });

  it("titles the page by the text, with its own address", async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "bagit" }),
    });
    expect(String(metadata.title)).toContain("BagIt");
    expect(metadata.description).toContain(
      "BagIt, published by the 6529 Network Museum. The Museum keeps every record on chain."
    );
    expect(metadata.alternates?.canonical).toContain(
      "/museum/network/about/bagit"
    );
  });

  it("answers an unknown text with not found", async () => {
    await expect(
      AboutTextPage({ params: Promise.resolve({ slug: "missing" }) })
    ).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("says the registry could not be read, and keeps the page out of search", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    render(
      await AboutTextPage({ params: Promise.resolve({ slug: "open-museum" }) })
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Try again");
    const metadata = await generateMetadata({
      params: Promise.resolve({ slug: "open-museum" }),
    });
    expect(metadata.robots).toMatchObject({ index: false });
  });
});

describe("About page", () => {
  it("opens on the idea, then the invitation, then the practical layer", async () => {
    render(await MuseumAboutPage());
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "The museum of the network",
      })
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Art of the network",
      "The museum of the network",
      "Chosen by the network",
      "Paid for by the network",
      "Held for the network, forever",
      "Kept on the network",
      "Any front door",
      "The Collection today",
      "How works come in",
      "Take part",
      "Using the images",
      "Check it yourself",
      "How the Museum works",
      "Corrections and contact",
    ]);
    const quote = screen.getByText(/most democratic one/u).closest("figure");
    expect(quote).toHaveTextContent("punk6529");
    // The draft's words are not the About statement, so no line names it.
    expect(screen.queryByText(/From the About statement/u)).toBeNull();
  });

  it("gives the draft the additions of 7 December in their places", async () => {
    render(await MuseumAboutPage());
    const paragraphOf = (text: RegExp) =>
      screen.getByText(text, { selector: "p" });
    const order = (before: RegExp, after: RegExp) =>
      expect(
        paragraphOf(before).compareDocumentPosition(paragraphOf(after)) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    order(
      /website it depends on\.$/u,
      /most impactful decentralized art museum/u
    );
    order(/decides by TDH/u, /should be accountable to the network/u);
    order(
      /transparent cultural machine/u,
      /The works are held at the Museum's own address/u
    );
    order(
      /no member owns a share of the Collection\.$/u,
      /accessions one way/u
    );
    order(/accessions one way/u, /^The Louvre is the museum of France\./u);
    order(/make their meaning legible/u, /The Museum is not a website\./u);
  });

  it("names what each count counts and links it to its page", async () => {
    render(await MuseumAboutPage());
    const today = sectionOf("The Collection today");
    expect(today).toHaveTextContent(
      "0 works in the Collection and 0 coming, by 0 artists. 0 acquisitions and 0 decisions on record."
    );
    // With nothing coming, there is nothing to define.
    expect(today).not.toHaveTextContent("A work is coming");
    expect(linksIn(today)).toEqual([
      ["0 works in the Collection", "/museum/network/collection"],
      ["0 coming", "/museum/network/collection?coming=1"],
      ["0 artists", "/museum/network/artists"],
      ["0 acquisitions", "/museum/network/acquisitions"],
      ["0 decisions", "/museum/network/decisions"],
    ]);
  });

  it("links where to take part and where to check, leaving out what the records lack", async () => {
    render(await MuseumAboutPage());
    const takePart = sectionOf("Take part");
    const wave = within(takePart).getByRole("link", {
      name: "The 6529 Network Museum Wave",
    });
    expect(wave).toHaveAttribute(
      "href",
      "/waves/5f207393-5418-4a75-8738-e40edb44a94d"
    );
    expect(
      within(takePart).getByRole("link", { name: "The Collection" })
    ).toHaveAttribute("href", "/museum/network/collection");
    // The rights guides follow "Using the images", which names them.
    expect(
      within(takePart).queryByRole("link", { name: "The rights guides" })
    ).toBeNull();
    expect(
      within(sectionOf("Using the images")).getByRole("link", {
        name: "The rights guides",
      })
    ).toHaveAttribute("href", "/museum/network/essays#essays-guides");
    // No policy is on record, so there is no Policies section to open.
    expect(
      within(takePart).queryByRole("link", { name: "The Museum's policies" })
    ).toBeNull();

    // No registry address is on record, so only Verify is linked.
    const check = sectionOf("Check it yourself");
    expect(linksIn(check)).toEqual([
      ["Verify on the home page", "/museum/network#museum-home-provenance"],
    ]);
    // The toolkit's script has no address to link, so the line leaves it out.
    expect(check).not.toHaveTextContent(
      "The verify-release script in the 6529 Provenance toolkit"
    );
  });

  it("says what coming means, links the policies and the registry, and sets the policies one per line", async () => {
    ready(aboutTexts, {
      source: { ...SOURCE, registryAddress: REGISTRY },
      counts: { ...COUNTS, worksInCollection: 3, worksComing: 2 },
      policies: [
        { title: "Gifts Policy", href: "/museum/network/policies/gifts" },
        {
          title: "Collecting Scope",
          href: "/museum/network/policies/collecting-scope",
        },
      ],
    });
    render(await MuseumAboutPage());
    expect(sectionOf("The Collection today")).toHaveTextContent(
      "3 works in the Collection and 2 coming, by 0 artists. 0 acquisitions and 0 decisions on record. A work is coming to the Collection when a decision has approved it and the Museum has not yet accessioned it."
    );

    expect(
      within(sectionOf("Take part")).getByRole("link", {
        name: "The Museum's policies",
      })
    ).toHaveAttribute("href", "/museum/network/decisions#policies");

    expect(linksIn(sectionOf("Check it yourself"))).toEqual([
      ["Verify on the home page", "/museum/network#museum-home-provenance"],
      [
        "The registry contract on Etherscan",
        `https://etherscan.io/address/${REGISTRY}`,
      ],
    ]);
    // The registry is on Ethereum mainnet: no test-network sentence.
    expect(sectionOf("Kept on the network")).not.toHaveTextContent(
      "test network"
    );
    expect(document.body).not.toHaveTextContent("Sepolia");

    // Two or more titles of one kind are a list of their own, one per line.
    const policiesLine = within(sectionOf("How the Museum works"))
      .getAllByRole("listitem")
      .find((item) => item.textContent?.startsWith("Policies."));
    const titles = within(policiesLine as HTMLElement).getByRole("list");
    expect(linksIn(titles)).toEqual([
      ["Collecting Scope", "/museum/network/policies/collecting-scope"],
      ["Gifts Policy", "/museum/network/policies/gifts"],
    ]);
    // No link on the page goes to GitHub: compare each link's host.
    const onGithub = (href: string | null) => {
      if (href === null) return false;
      const host = new URL(href, "https://6529.io").hostname;
      return host === "github.com" || host.endsWith(".github.com");
    };
    expect(
      screen
        .getAllByRole("link")
        .filter((link) => onGithub(link.getAttribute("href")))
    ).toEqual([]);
  });

  it("links each kind of text under How the Museum works", async () => {
    render(await MuseumAboutPage());
    const heading = screen.getByRole("heading", {
      level: 2,
      name: "How the Museum works",
    });
    const section = heading.closest("section") as HTMLElement;
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
    ).toEqual([
      "/museum/network/about/founding-and-operating-principles",
      "/museum/network/about/open-museum",
      "/museum/network/about/standards",
      "/museum/network/faq",
    ]);
    expect(section).toHaveTextContent("Founding note.");
    expect(section).toHaveTextContent("Standards.");
    expect(section).toHaveTextContent(
      "Questions. How works come in, and how the records are kept on Ethereum and IPFS, where anyone can check them. All questions"
    );
  });

  it("says the signers could not be read when the records name no Safe", async () => {
    render(await MuseumAboutPage());
    expect(
      screen.getByText("The signers could not be read from Ethereum.")
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Try again" })).toHaveAttribute(
      "href",
      "/museum/network/about"
    );
  });

  it("keeps only the Questions line when the records file no text under About", async () => {
    ready([]);
    render(await MuseumAboutPage());
    const section = screen
      .getByRole("heading", { level: 2, name: "How the Museum works" })
      .closest("section") as HTMLElement;
    expect(
      within(section)
        .getAllByRole("listitem")
        .map((item) => item.textContent?.replaceAll(/\s+/gu, " ").trim())
    ).toEqual([
      "Questions. How works come in, and how the records are kept on Ethereum and IPFS, where anyone can check them. All questions",
    ]);
    expect(
      within(section).getByRole("link", { name: "All questions" })
    ).toHaveAttribute("href", "/museum/network/faq");
    expect(
      screen.getByRole("heading", { level: 2, name: "Corrections and contact" })
    ).toBeInTheDocument();
  });

  it("keeps the Questions line when the registry could not be read", async () => {
    jest
      .mocked(getCatalogue)
      .mockResolvedValue({ status: "unavailable", errorCode: "rpc" });
    render(await MuseumAboutPage());
    const section = screen
      .getByRole("heading", { level: 2, name: "How the Museum works" })
      .closest("section") as HTMLElement;
    expect(
      within(section).getByRole("link", { name: "All questions" })
    ).toHaveAttribute("href", "/museum/network/faq");
  });
});

/** A made-up About statement with the headings the page places its live parts by. */
const STATEMENT = [
  "# The museum of the network",
  "",
  "Opening words of the statement.",
  "",
  "Closing line of the opening.",
  "",
  "## Art of the network",
  "",
  "Statement words on art.",
  "",
  "## Held for the network, forever",
  "",
  "Statement words on custody.",
  "",
  "## Any front door",
  "",
  "Statement words on doors.",
  "",
  "> Statement invitation, with its own words.",
  ">",
  "> Test Signer",
  "",
  "---",
  "",
  "## How works come in",
  "",
  "- **Gift.** Statement words on gifts.",
  "",
  "## Take part",
  "",
  "- **Vote.** Statement words on voting in the [6529 Network Museum Wave](https://6529.io/waves/5f207393-5418-4a75-8738-e40edb44a94d).",
  "",
  "## Using the images",
  "",
  "Statement words on images. The [rights guides](https://6529.io/museum/network/essays#essays-guides) explain the rest.",
  "",
  "## Check it yourself",
  "",
  "Statement words on checking.",
  "",
  "## How the Museum works",
  "",
  "- **Founding note.** Statement words on the founding note.",
  "- **Statements.** Statement words on statements.",
  "- **Standards.** Statement words on standards.",
  "",
  "## Corrections and contact",
  "",
  "Statement words on corrections.",
  "",
].join("\n");

function statement(markdown: string = STATEMENT): CatalogueAboutText {
  const text = aboutText(
    "the-museum-of-the-network",
    "The museum of the network",
    "institutionalStatement"
  );
  return { ...text, text: { ...text.text, markdown } };
}

function sectionOf(name: string): HTMLElement {
  return screen
    .getByRole("heading", { level: 2, name })
    .closest("section") as HTMLElement;
}

describe("About page from the About statement", () => {
  it("shows the statement's words, with the live parts where the draft has them", async () => {
    ready([...aboutTexts, statement()]);
    render(await MuseumAboutPage());
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "The museum of the network",
      })
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "Art of the network",
      "Held for the network, forever",
      "Any front door",
      "The Collection today",
      "How works come in",
      "Take part",
      "Using the images",
      "Check it yourself",
      "How the Museum works",
      "Corrections and contact",
    ]);
    const header = screen.getByRole("banner");
    expect(header).toHaveTextContent("Opening words of the statement.");
    expect(header).toHaveTextContent("Closing line of the opening.");
    expect(screen.queryByText(/The list below reads its signers/u)).toBeNull();

    // The signers box follows the words of the section on custody.
    const held = sectionOf("Held for the network, forever");
    const words = within(held).getByText("Statement words on custody.");
    const box = within(held).getByText(
      "The signers could not be read from Ethereum."
    );
    expect(
      words.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // The closing quote is the pull quote, signed, and out of its section.
    const quote = screen
      .getByText("Statement invitation, with its own words.")
      .closest("figure") as HTMLElement;
    expect(quote.querySelector("figcaption")).toHaveTextContent("Test Signer");
    expect(sectionOf("Any front door")).not.toHaveTextContent(
      "Statement invitation"
    );

    expect(sectionOf("The Collection today")).toHaveTextContent(
      "0 works in the Collection and 0 coming, by 0 artists. 0 acquisitions and 0 decisions on record."
    );
    expect(sectionOf("How works come in")).toHaveTextContent(
      "Gift. Statement words on gifts."
    );

    // A line of links follows the statement's words in Take part, Using
    // the images and Check it yourself, without the pages they link.
    const takePart = sectionOf("Take part");
    expect(takePart).toHaveTextContent(
      "Vote. Statement words on voting in the 6529 Network Museum Wave."
    );
    expect(
      within(takePart).getByRole("link", { name: "6529 Network Museum Wave" })
    ).toBeInTheDocument();
    expect(
      within(takePart).queryByRole("link", {
        name: "The 6529 Network Museum Wave",
      })
    ).toBeNull();
    expect(
      within(takePart).getByRole("link", { name: "The Collection" })
    ).toHaveAttribute("href", "/museum/network/collection");
    // The words link the rights guides, so no line follows them.
    const images = sectionOf("Using the images");
    expect(
      within(images).getByRole("link", { name: "rights guides" })
    ).toBeInTheDocument();
    expect(
      within(images).queryByRole("link", { name: "The rights guides" })
    ).toBeNull();
    const check = sectionOf("Check it yourself");
    expect(check).toHaveTextContent("Statement words on checking.");
    expect(
      within(check).getByRole("link", { name: "Verify on the home page" })
    ).toHaveAttribute("href", "/museum/network#museum-home-provenance");
    expect(
      within(sectionOf("How works come in")).queryByRole("link")
    ).toBeNull();
  });

  it("dates the statement and links to the current registry note before the original lead", async () => {
    await loadLocaleMessages("de-DE");
    ready([...aboutTexts, statement()]);
    render(await MuseumAboutPage());
    const header = within(screen.getByRole("banner"));
    const date = header.getByRole("time");
    expect(date).toBeVisible();
    expect(date).toHaveAttribute("datetime", "2026-11-29T14:00:00Z");
    expect(date).toHaveTextContent("29 November 2026");
    const note = header.getByText(
      /keeps its catalogue in a registry on Ethereum/u
    );
    expect(note).toBeVisible();
    expect(
      note.compareDocumentPosition(
        header.getByText("Opening words of the statement.")
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    try {
      act(() => saveLanguagePreference("de-DE"));
      expect(date).toHaveTextContent("29. November 2026");
      expect(
        header.getByRole("link", { name: "Fragen zum Museum" })
      ).toHaveAttribute("href", "/museum/network/faq");
      expect(note).toHaveTextContent("in einem Register auf Ethereum");
      expect(header.getByText("Opening words of the statement.")).toBeVisible();
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  it("keeps an undated statement without inventing a publication date", async () => {
    const source = statement();
    ready([
      ...aboutTexts,
      { ...source, text: { ...source.text, published: null } },
    ]);
    render(await MuseumAboutPage());
    expect(within(screen.getByRole("banner")).queryByRole("time")).toBeNull();
    expect(screen.getByText(/From the About statement/u)).toBeVisible();
  });

  it("names the statement, its date and its record before the rule", async () => {
    ready([...aboutTexts, statement()]);
    render(await MuseumAboutPage());
    const source = screen.getByText(/From the About statement/u);
    expect(source).toHaveTextContent(
      "From the About statement “The museum of the network”, 29 November 2026, on 6529 Provenance."
    );
    expect(within(source).getByRole("link")).toHaveAttribute(
      "href",
      "/museum/network/about/the-museum-of-the-network"
    );
    expect(source.closest("section")).toBeNull();
    // After the quote, before the practical layer.
    const quote = screen
      .getByText("Statement invitation, with its own words.")
      .closest("figure") as HTMLElement;
    const today = sectionOf("The Collection today");
    expect(
      quote.compareDocumentPosition(source) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      source.compareDocumentPosition(today) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("follows each line of How the Museum works with its links, and leaves the statement itself out", async () => {
    ready([...aboutTexts, statement()]);
    render(await MuseumAboutPage());
    const section = sectionOf("How the Museum works");
    expect(
      within(section)
        .getAllByRole("listitem")
        .map((item) => item.textContent?.replaceAll(/\s+/gu, " ").trim())
    ).toEqual([
      "Founding note. Statement words on the founding note. Founding and Operating Principles",
      "Statements. Statement words on statements. The Open Museum",
      "Standards. Statement words on standards. All standards",
      // The statement names no Questions line, so the page adds its own.
      "Questions. How works come in, and how the records are kept on Ethereum and IPFS, where anyone can check them. All questions",
    ]);
    expect(
      within(section)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
    ).toEqual([
      "/museum/network/about/founding-and-operating-principles",
      "/museum/network/about/open-museum",
      "/museum/network/about/standards",
      "/museum/network/faq",
    ]);
  });

  it("switches generated link labels without translating the original statement or text titles", async () => {
    await loadLocaleMessages("fr-FR");
    ready([...aboutTexts, statement()]);
    render(await MuseumAboutPage());
    const section = sectionOf("How the Museum works");
    try {
      act(() => saveLanguagePreference("fr-FR"));
      expect(section).toHaveTextContent("Statement words on standards.");
      expect(
        within(section)
          .getByText("Statement words on standards.")
          .closest("[lang]")
      ).toHaveAttribute("lang", "en-US");
      expect(
        within(section).getByRole("link", { name: "The Open Museum" })
      ).toBeVisible();
      expect(
        within(section).getByRole("link", { name: "Toutes les normes" })
      ).toHaveAttribute("href", "/museum/network/about/standards");
      expect(
        within(section).getByRole("link", { name: "Toutes les questions" })
      ).toHaveAttribute("href", "/museum/network/faq");
    } finally {
      act(() => saveLanguagePreference(null));
    }
  });

  // The section on custody under either heading the statement has used:
  // "Held for the network, forever", then "Held for the network".
  it.each(["Held for the network, forever", "Held for the network"])(
    "puts the signers box after the words of the section on custody headed %s",
    async (heading) => {
      ready([
        ...aboutTexts,
        statement(
          STATEMENT.replace("## Held for the network, forever", `## ${heading}`)
        ),
      ]);
      render(await MuseumAboutPage());
      expect(
        screen.queryByRole("heading", {
          level: 2,
          name: "Paid for by the network",
        })
      ).toBeNull();
      const held = sectionOf(heading);
      const words = within(held).getByText("Statement words on custody.");
      const box = within(held).getByText(
        "The signers could not be read from Ethereum."
      );
      expect(
        words.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  );

  it("keeps the draft when the statement lacks the section on custody", async () => {
    ready([
      ...aboutTexts,
      statement(
        STATEMENT.replace(
          "## Held for the network, forever",
          "## Another heading"
        )
      ),
    ]);
    render(await MuseumAboutPage());
    expect(
      screen.getByRole("heading", { level: 2, name: "Paid for by the network" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Statement words on custody.")).toBeNull();
    expect(
      screen.getByText(/most democratic one/u).closest("figure")
    ).not.toBeNull();
  });
});

describe("Standards page", () => {
  it("lists the standards A to Z under About", async () => {
    render(await MuseumStandardsPage());
    expect(
      screen.getByRole("heading", { level: 1, name: "Standards" })
    ).toBeInTheDocument();
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(trail).toHaveTextContent("About");
    expect(
      screen
        .getAllByRole("link")
        .filter((link) => link.closest("nav") === null)
        .map((link) => link.getAttribute("href"))
    ).toEqual(["/museum/network/about/bagit", "/museum/network/about/caip-19"]);
    // Before the records class any text as adopted or as a report: one
    // list, with no group headings.
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  });

  it("groups the standards under headings once the records class them", async () => {
    ready([
      ...aboutTexts.filter((text) => text.documentClass !== "museumStandard"),
      aboutText("premis", "PREMIS", "adoptedStandard"),
      aboutText("bagit", "BagIt", "adoptedStandard"),
      aboutText(
        "overview",
        "How the Museum knows and cares for art",
        "museumStandard"
      ),
      aboutText("gift-report", "A gift in the Museum's records", "report"),
    ]);
    render(await MuseumStandardsPage());
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual(["Adopted standards", "Written by the Museum", "Reports"]);
    const hrefsIn = (name: string) =>
      within(
        screen
          .getByRole("heading", { level: 2, name })
          .closest("section") as HTMLElement
      )
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
    expect(hrefsIn("Adopted standards")).toEqual([
      "/museum/network/about/bagit",
      "/museum/network/about/premis",
    ]);
    expect(hrefsIn("Written by the Museum")).toEqual([
      "/museum/network/about/overview",
    ]);
    expect(hrefsIn("Reports")).toEqual(["/museum/network/about/gift-report"]);
    expect(
      screen.getByText(
        "Each report measures the records of one acquisition against the adopted standards."
      )
    ).toBeInTheDocument();
  });

  it("leaves out a group with no text", async () => {
    ready([
      aboutText("bagit", "BagIt", "adoptedStandard"),
      aboutText(
        "overview",
        "How the Museum knows and cares for art",
        "museumStandard"
      ),
    ]);
    render(await MuseumStandardsPage());
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual(["Adopted standards", "Written by the Museum"]);
  });
});
