/**
 * @jest-environment node
 */
import { getAddress } from "viem";
import { dynamic, GET } from "@/app/provenance/registries.v1.json/route";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import {
  legacyRegistries,
  registryPins,
} from "@/lib/provenance-core/config/registries";
import { initialFromSearchParams } from "@/lib/provenance-site/explorerParams";
import { INDEPENDENT_REGISTRIES } from "@/lib/provenance-site/knownRegistries";

interface Entry {
  chainId: number;
  network: string;
  testnet: boolean;
  registry: string;
  name: string;
  operator: { kind: string; name: string; url: string };
  explorerUrl: string;
  blockExplorerUrl: string;
}

interface Directory {
  schemaVersion: number;
  contract: string;
  notice: string;
  registries: Entry[];
  testnets: Entry[];
  verification: {
    specificationUrl: string;
    toolkitUrl: string;
    steps: string[];
    limits: string;
  };
}

async function directory(): Promise<Directory> {
  return GET().json();
}

describe("GET /provenance/registries.v1.json", () => {
  it("supports a plain cross-origin GET and emits a stable public snapshot", async () => {
    const response = GET();
    expect(dynamic).toBe("force-static");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/u);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.has("access-control-allow-credentials")).toBe(
      false
    );
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=0, must-revalidate"
    );
    expect(response.headers.has("set-cookie")).toBe(false);
    expect(await response.text()).toBe(await GET().text());
  });

  it("limits production discovery to the three approved Ethereum contracts with separate operators", async () => {
    const feed = await directory();
    expect(feed.schemaVersion).toBe(1);
    expect(feed.contract).toBe("ProvenanceRegistry");
    expect(feed.registries).toHaveLength(3);
    expect(feed.registries).toMatchObject([
      {
        chainId: 1,
        network: "Ethereum",
        testnet: false,
        registry: ONCHAIN_MUSEUM_SOURCE.registry,
        operator: {
          kind: "6529",
          name: "6529 Network Museum",
          url: "https://6529.io/museum/network",
        },
      },
      {
        chainId: 1,
        network: "Ethereum",
        testnet: false,
        registry: "0xAB5Db80B65b25eC637B7641Dc4050FB0323F1E62",
        operator: {
          kind: "independent",
          name: "AB5D",
          url: "https://ab5d.xyz/about/who/",
        },
      },
      {
        chainId: 1,
        network: "Ethereum",
        testnet: false,
        name: "BD5D · BrainDrops archive",
        registry: "0x924cc72E06A8C7F445E76e10ea2FB59A42012Cf6",
        operator: {
          kind: "independent",
          name: "BD5D",
          url: "https://bd5d.xyz/about/who/",
        },
      },
    ]);
    expect(INDEPENDENT_REGISTRIES).toMatchObject(
      feed.registries.slice(1).map(({ chainId, registry, operator }) => ({
        chainId,
        registry,
        operatorName: operator.name,
        operatorUrl: operator.url,
      }))
    );
    expect(feed.notice).toContain("does not imply endorsement");
  });

  it("keeps every historical Sepolia pin in the testnet collection only", async () => {
    const { testnets } = await directory();
    const tests = [...registryPins, ...legacyRegistries].filter(
      ({ chainId }) => chainId === 11155111
    );
    expect(testnets).toHaveLength(5);
    expect(testnets.map((item) => item.registry)).toEqual(
      tests.map((item) => getAddress(item.registry))
    );
    for (const item of testnets) {
      expect(item).toMatchObject({
        chainId: 11155111,
        network: "Sepolia",
        testnet: true,
        operator: { kind: "6529" },
      });
    }
  });

  it("round-trips unique chain and address pairs without supplying an RPC or wallet", async () => {
    const { registries, testnets } = await directory();
    const entries = [...registries, ...testnets];
    const ids = entries.map(
      ({ chainId, registry }) => `${chainId}:${registry.toLowerCase()}`
    );
    expect(new Set(ids).size).toBe(entries.length);
    for (const entry of entries) {
      const { chainId, registry, explorerUrl, blockExplorerUrl, testnet } =
        entry;
      expect(getAddress(registry)).toBe(registry);
      expect(entry.name.trim()).not.toBe("");
      expect(entry.name).not.toMatch(/^provenance\./u);
      expect(Object.keys(entry).sort()).toEqual([
        "blockExplorerUrl",
        "chainId",
        "explorerUrl",
        "name",
        "network",
        "operator",
        "registry",
        "testnet",
      ]);
      const explorer = new URL(explorerUrl);
      expect(explorer.origin + explorer.pathname).toBe(
        "https://6529.io/provenance/explore"
      );
      expect([...explorer.searchParams.keys()].sort()).toEqual([
        "chain",
        "registry",
      ]);
      expect(
        initialFromSearchParams(Object.fromEntries(explorer.searchParams))
      ).toMatchObject({ chainId, registry, linkRpcUrl: null, invalid: [] });
      expect(blockExplorerUrl).toBe(
        `https://${testnet ? "sepolia." : ""}etherscan.io/address/${registry}`
      );
    }
  });

  it("explains how to verify records independently and what a match means", async () => {
    const { verification } = await directory();
    expect(verification.specificationUrl).toMatch(/docs\/specification\.md$/u);
    expect(verification.toolkitUrl).toBe(
      "https://github.com/6529-Collections/6529-provenance-app"
    );
    expect(verification.steps).toEqual([
      expect.stringContaining("eth_chainId"),
      expect.stringContaining("finalized block"),
      expect.stringContaining("canonicalization"),
    ]);
    expect(verification.limits).toContain("cannot establish the truth");
  });
});
