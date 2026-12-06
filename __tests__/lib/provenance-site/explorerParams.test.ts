/**
 * @jest-environment node
 */
import { registryPins } from "@/lib/provenance-core/config/registries";
import {
  DEFAULT_EXPLORER_CHAIN_ID,
  DEFAULT_EXPLORER_REGISTRY,
  explorerQuery,
  initialFromSearchParams,
  sameUrl,
} from "@/lib/provenance-site/explorerParams";

const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const BETA1 = "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03";

describe("explorer link parameters", () => {
  it("opens the Museum's Sepolia registry when the link names nothing", () => {
    expect(DEFAULT_EXPLORER_CHAIN_ID).toBe(11155111);
    expect(DEFAULT_EXPLORER_REGISTRY).toBe(
      "0xD21b24aE64D82685B0752db11Fe6af473999A55C"
    );
    // The default is the toolkit's first pin, the registry the Museum's pages read.
    expect(registryPins[0]?.registry).toBe(DEFAULT_EXPLORER_REGISTRY);
    expect(initialFromSearchParams({})).toEqual({
      chainId: 11155111,
      rpcUrl: SEPOLIA_RPC,
      registry: DEFAULT_EXPLORER_REGISTRY,
      invalid: [],
    });
  });

  it("reads a chain, a registry and an endpoint from the link", () => {
    expect(
      initialFromSearchParams({
        chain: "8453",
        registry: BETA1,
        rpc: "https://base.example.org/rpc",
      })
    ).toEqual({
      chainId: 8453,
      rpcUrl: "https://base.example.org/rpc",
      registry: BETA1,
      invalid: [],
    });
  });

  it("takes a preset network's endpoint when the link gives none", () => {
    expect(initialFromSearchParams({ chain: "1" }).rpcUrl).toBe(
      "https://ethereum-rpc.publicnode.com"
    );
  });

  it("waits for an endpoint on a network without a preset", () => {
    const initial = initialFromSearchParams({ chain: "7777777" });
    expect(initial.chainId).toBe(7777777);
    expect(initial.rpcUrl).toBeNull();
    expect(initial.invalid).toEqual([]);
  });

  it("falls back to the defaults for values it cannot read, and names them", () => {
    const initial = initialFromSearchParams({
      chain: "sepolia",
      registry: "0x1234",
      rpc: "http://rpc.example.org",
    });
    expect(initial).toEqual({
      chainId: 11155111,
      rpcUrl: SEPOLIA_RPC,
      registry: DEFAULT_EXPLORER_REGISTRY,
      invalid: ["chain", "registry", "rpc"],
    });
  });

  it("refuses an endpoint with a password and an address with a bad checksum", () => {
    const initial = initialFromSearchParams({
      registry: "0xd21B24aE64D82685B0752db11Fe6af473999A55C",
      rpc: "https://user:secret@rpc.example.org",
    });
    expect(initial.invalid).toEqual(["registry", "rpc"]);
  });

  it("takes the first value of a repeated parameter", () => {
    expect(
      initialFromSearchParams({ registry: [BETA1, "0x00"] }).registry
    ).toBe(BETA1);
  });

  it("writes a short link, with the endpoint only when it is not the preset", () => {
    expect(
      explorerQuery({
        chainId: 11155111,
        rpcUrl: `${SEPOLIA_RPC}/`,
        registry: BETA1,
      })
    ).toBe(`?chain=11155111&registry=${BETA1}`);
    expect(
      explorerQuery({
        chainId: 7777777,
        rpcUrl: "https://rpc.example.org/",
        registry: BETA1,
      })
    ).toBe(
      `?chain=7777777&registry=${BETA1}&rpc=${encodeURIComponent("https://rpc.example.org/")}`
    );
  });

  it("compares endpoint URLs after parsing them", () => {
    expect(sameUrl(SEPOLIA_RPC, `${SEPOLIA_RPC}/`)).toBe(true);
    expect(sameUrl(SEPOLIA_RPC, "not a url")).toBe(false);
  });
});
