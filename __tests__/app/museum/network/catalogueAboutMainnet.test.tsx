import { render, screen, within } from "@testing-library/react";
import MuseumAboutPage from "@/app/museum/network/about/page";
import { getCatalogue } from "@/lib/museum/catalogue/runtime.server";
import type { Catalogue } from "@/lib/museum/catalogue/types";

jest.mock("next/server", () => ({ connection: jest.fn(async () => {}) }));
jest.mock("@/lib/museum/catalogue/runtime.server", () => ({
  getCatalogue: jest.fn(),
}));
// The About page on a registry configured for Ethereum mainnet.
jest.mock("@/lib/museum/onchain/constants", () => {
  const actual = jest.requireActual("@/lib/museum/onchain/constants");
  const { mainnet } = jest.requireActual("viem/chains");
  return {
    ...actual,
    ONCHAIN_MUSEUM_NETWORK: {
      ...actual.ONCHAIN_MUSEUM_NETWORK,
      chain: mainnet,
      rpcUrl: "https://ethereum-rpc.publicnode.com",
      explorerUrl: "https://etherscan.io",
      explorerName: "Etherscan",
      name: "Ethereum",
      testnet: false,
    },
  };
});

/** A made-up registry address. */
const REGISTRY = "0x00000000000000000000000000000000000000a1";

const catalogue = {
  source: {
    source: "fixture",
    chainId: 1,
    registryAddress: REGISTRY,
    blockNumber: null,
    blockTimestamp: null,
    records: 0,
    verified: 0,
    releases: 1,
    openReleases: [],
    loadedAt: "2026-12-06T00:00:00Z",
    custodyAccount: null,
  },
  counts: {
    works: 0,
    worksInCollection: 0,
    worksComing: 0,
    artists: 0,
    acquisitions: 0,
    decisions: 0,
    texts: 0,
    records: 0,
  },
  artists: [],
  acquisitions: [],
  policies: [],
  aboutTexts: [],
  aboutTextBySlug: () => null,
  hrefForPath: () => null,
  hrefForSourceFile: () => null,
} as unknown as Catalogue;

function sectionOf(name: string): HTMLElement {
  return screen
    .getByRole("heading", { level: 2, name })
    .closest("section") as HTMLElement;
}

beforeEach(() => {
  jest.mocked(getCatalogue).mockResolvedValue({ status: "ready", catalogue });
});

describe("About page on a mainnet registry", () => {
  it("leaves out the test-network sentence and links the registry on Etherscan", async () => {
    render(await MuseumAboutPage());

    const kept = sectionOf("Kept on the network");
    expect(kept).toHaveTextContent("The Museum is not a website.");
    expect(kept).not.toHaveTextContent("test network");
    expect(document.body).not.toHaveTextContent("Sepolia");

    expect(
      within(sectionOf("Check it yourself")).getByRole("link", {
        name: "The registry contract on Etherscan",
      })
    ).toHaveAttribute("href", `https://etherscan.io/address/${REGISTRY}`);
  });
});
