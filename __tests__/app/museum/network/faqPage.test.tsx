import { render, screen, within } from "@testing-library/react";
import MuseumFaqPage, { metadata } from "@/app/museum/network/faq/page";
import faqMessages from "@/i18n/messages/museumCatalogue.faq.en-US.json";

const REGISTRY = "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707";
const OWNER = "0x10edE0205ce1b09271a269cD562722c513CB1e6F";
const PUBLISHER = "0xf818498eC7067363E44831d3BC3a8560778D4bb1";
const MUSEUM_SAFE = "0xbECfa2bA5a782D11E1a0e821E8F2e30b6684178c";
const MANIFEST = "bafybeia24vcgvvgzfofl7qobout52tq36vd5hbhnvfrfs37raniajbizhy";
const FILE_INDEX =
  "bafybeidvdyo6hx6ddviruvncyygdq26lpxrpbfaobbogvwv4ccstwpeiha";

function sectionOf(name: string): HTMLElement {
  return screen
    .getByRole("heading", { level: 2, name })
    .closest("section") as HTMLElement;
}

describe("Questions page", () => {
  it("is titled Questions, with the approved description", () => {
    expect(metadata.title).toBe("Questions · 6529 Network Museum");
    // The site adds " | <domain>" to every page's description.
    expect(String(metadata.description)).toMatch(
      /^How works enter the 6529 Network Museum, and how its catalogue is kept on Ethereum and IPFS, where anyone can check each record\. \| /u
    );
    expect(metadata.alternates?.canonical).toMatch(/\/museum\/network\/faq$/u);
  });

  it("answers each question under its section, after the trail", () => {
    render(<MuseumFaqPage />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Questions" })
    ).toBeInTheDocument();
    // The trail links the Museum's home; the page itself is its last item.
    const trail = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(
      within(trail)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([["6529 Network Museum", "/museum/network"]]);
    expect(trail).toHaveTextContent("Questions");
    expect(
      screen
        .getAllByRole("heading", { level: 2 })
        .map((heading) => heading.textContent)
    ).toEqual([
      "The Museum",
      "The record",
      "Checking a record",
      "Storage",
      "The contract",
      "Using 6529 Provenance",
      "Addresses",
    ]);
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(19);
    // Every anchor on the page is unique, so each question can be linked.
    const ids = [...document.querySelectorAll("[id]")].map(
      (element) => element.id
    );
    expect(new Set(ids).size).toBe(ids.length);
    // A contents list links each section by its own heading, and adds no words.
    const contents = screen.getByRole("navigation", { name: "Contents" });
    expect(
      within(contents)
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    ).toEqual([
      ["The Museum", "#the-museum"],
      ["The record", "#the-record"],
      ["Checking a record", "#checking-a-record"],
      ["Storage", "#storage"],
      ["The contract", "#the-contract"],
      ["Using 6529 Provenance", "#using-6529-provenance"],
      ["Addresses", "#addresses"],
    ]);
    for (const link of within(contents).getAllByRole("link")) {
      const id = (link.getAttribute("href") ?? "").slice(1);
      expect(document.getElementById(id)?.tagName).toBe("H2");
    }
    expect(
      within(sectionOf("The contract"))
        .getAllByRole("heading", { level: 3 })
        .map((heading) => [heading.id, heading.textContent])
    ).toEqual([["audit", "Has the contract been audited?"]]);
    expect(sectionOf("The Museum")).toHaveTextContent(
      "Gift. An artist or a collector offers works, and the network votes on the gift."
    );
    // Every placeholder is filled.
    expect(document.body.textContent).not.toMatch(/\{\w+\}/u);
  });

  it("uses every string it defines", () => {
    render(<MuseumFaqPage />);
    const shown = document.body.textContent ?? "";
    const unused = Object.entries(faqMessages)
      .filter(([key]) => key !== "museum.catalogue.faq.description")
      .flatMap(([key, text]) =>
        text
          .split(/\{\w+\}/u)
          .filter((part) => part.trim() !== "" && !shown.includes(part.trim()))
          .map((part) => `${key}: ${part}`)
      );
    expect(unused).toEqual([]);
  });

  it("links the Museum's pages, 6529 Provenance and the Museum Wave in the answers", () => {
    render(<MuseumFaqPage />);
    const answers = [
      "The Museum",
      "The record",
      "Checking a record",
      "The contract",
      "Using 6529 Provenance",
    ].flatMap((name) =>
      within(sectionOf(name))
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")])
    );
    expect(answers).toEqual([
      ["6529.io", "/museum/network"],
      ["6529 Provenance", "/provenance"],
      ["four ways", "/museum/network/about"],
      ["rights guides", "/museum/network/essays#essays-guides"],
      [
        "6529 Network Museum Wave",
        "/waves/5f207393-5418-4a75-8738-e40edb44a94d",
      ],
      ["6529 Provenance toolkit", "/provenance"],
      ["Museum's home page", "/museum/network#museum-home-provenance"],
      ["6529 Provenance", "/provenance"],
      ["deploy guide", "/provenance/deploy"],
      ["data profile", "/museum/network/about/standards"],
    ]);
    // Plain words for the Correction issue: no link on the page goes to GitHub.
    expect(
      screen
        .getAllByRole("link")
        .map(
          (link) =>
            new URL(link.getAttribute("href") ?? "", "https://6529.io").hostname
        )
        .filter((host) => host === "github.com" || host.endsWith(".github.com"))
    ).toEqual([]);
    expect(sectionOf("The record")).toHaveTextContent(
      "or open a Correction issue, a public report, in the Museum's project on GitHub."
    );
  });

  it("lists the addresses, each linked to Etherscan or to IPFS", () => {
    render(<MuseumFaqPage />);
    const addresses = sectionOf("Addresses");
    expect(
      within(addresses)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toEqual([
      `Registry, contract v1.0.0: ${REGISTRY}`,
      `Owner of the registry, 6529's Safe: ${OWNER}`,
      `Publisher key: ${PUBLISHER}`,
      `The Museum's Safe, which holds the works: ${MUSEUM_SAFE}`,
      "Deployed: 11 December 2026, in Ethereum block 26,609,074",
      "Release 1: 3,676 records, sealed at 22:39 UTC on 11 December 2026, in block 26,610,016",
      `Release 1 manifest: ${MANIFEST}`,
      `Release 1 file index: ${FILE_INDEX}`,
    ]);
    const hrefs = within(addresses)
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs.slice(0, 6)).toEqual([
      `https://etherscan.io/address/${REGISTRY}`,
      `https://etherscan.io/address/${OWNER}`,
      `https://etherscan.io/address/${PUBLISHER}`,
      `https://etherscan.io/address/${MUSEUM_SAFE}`,
      "https://etherscan.io/block/26609074",
      "https://etherscan.io/block/26610016",
    ]);
    expect(hrefs[6]).toContain(MANIFEST);
    expect(hrefs[7]).toContain(FILE_INDEX);
  });
});
