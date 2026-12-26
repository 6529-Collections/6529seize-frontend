/**
 * @jest-environment node
 */
import { registryPins } from "@/lib/provenance-core/config/registries";
import { ONCHAIN_MUSEUM_SOURCE } from "@/lib/museum/onchain/constants";
import {
  DEFAULT_EXPLORER_CHAIN_ID,
  DEFAULT_EXPLORER_REGISTRY,
  explorerQuery,
  initialFromSearchParams,
  sameUrl,
} from "@/lib/provenance-site/explorerParams";

const SEPOLIA_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const MAINNET_RPC = "https://ethereum-rpc.publicnode.com";
const BETA3 = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const BASE_RPC = "https://base-rpc.publicnode.com";
const BETA1 = "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03";

describe("explorer link parameters", () => {
  it("opens the Museum's mainnet registry when the link names nothing", () => {
    expect(DEFAULT_EXPLORER_CHAIN_ID).toBe(1);
    expect(DEFAULT_EXPLORER_REGISTRY).toBe(
      "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707"
    );
    // The default is the toolkit's first pin and the registry the Museum's pages read.
    expect(registryPins[0]).toMatchObject({
      chainId: DEFAULT_EXPLORER_CHAIN_ID,
      registry: DEFAULT_EXPLORER_REGISTRY,
    });
    expect(ONCHAIN_MUSEUM_SOURCE).toMatchObject({
      chainId: DEFAULT_EXPLORER_CHAIN_ID,
      registry: DEFAULT_EXPLORER_REGISTRY,
    });
    expect(initialFromSearchParams({})).toEqual({
      chainId: 1,
      registry: DEFAULT_EXPLORER_REGISTRY,
      rpcUrl: MAINNET_RPC,
      linkRpcUrl: null,
      subject: null,
      invalid: [],
    });
  });

  it("reads a named network through its preset and only offers the link's endpoint", () => {
    // A link that would show the Museum's Sepolia test registry through a host of its choosing.
    expect(
      initialFromSearchParams({
        chain: "11155111",
        registry: BETA3,
        rpc: "https://rpc.example.org/sepolia",
      })
    ).toEqual({
      chainId: 11155111,
      registry: BETA3,
      rpcUrl: SEPOLIA_RPC,
      linkRpcUrl: "https://rpc.example.org/sepolia",
      subject: null,
      invalid: [],
    });
    expect(
      initialFromSearchParams({
        chain: "8453",
        registry: BETA1,
        rpc: "https://base.example.org/rpc",
      })
    ).toMatchObject({
      chainId: 8453,
      registry: BETA1,
      rpcUrl: BASE_RPC,
      linkRpcUrl: "https://base.example.org/rpc",
    });
  });

  it("offers nothing when the link names the preset endpoint", () => {
    expect(
      initialFromSearchParams({ chain: "11155111", rpc: `${SEPOLIA_RPC}/` })
        .linkRpcUrl
    ).toBeNull();
  });

  it("takes a preset network's endpoint when the link gives none", () => {
    expect(initialFromSearchParams({ chain: "1" })).toMatchObject({
      rpcUrl: "https://ethereum-rpc.publicnode.com",
      linkRpcUrl: null,
    });
  });

  it("never reads on arrival on a network without a preset", () => {
    expect(initialFromSearchParams({ chain: "7777777" })).toMatchObject({
      chainId: 7777777,
      rpcUrl: null,
      linkRpcUrl: null,
      invalid: [],
    });
    // The link's endpoint only fills the field; the visitor presses the button to read.
    expect(
      initialFromSearchParams({
        chain: "7777777",
        rpc: "https://rpc.example.org",
      })
    ).toMatchObject({
      chainId: 7777777,
      rpcUrl: null,
      linkRpcUrl: "https://rpc.example.org/",
    });
  });

  it("falls back to the defaults for values it cannot read, and names them", () => {
    const initial = initialFromSearchParams({
      chain: "sepolia",
      registry: "0x1234",
      rpc: "http://rpc.example.org",
      subject: "0x1234",
    });
    expect(initial).toEqual({
      chainId: 1,
      registry: DEFAULT_EXPLORER_REGISTRY,
      rpcUrl: MAINNET_RPC,
      linkRpcUrl: null,
      subject: null,
      invalid: ["chain", "registry", "rpc", "subject"],
    });
  });

  it("refuses an endpoint with a password and an address with a bad checksum", () => {
    const initial = initialFromSearchParams({
      registry: "0xd21B24aE64D82685B0752db11Fe6af473999A55C",
      rpc: "https://user:secret@rpc.example.org",
    });
    expect(initial.invalid).toEqual(["registry", "rpc"]);
    expect(initial.linkRpcUrl).toBeNull();
  });

  it("takes the first value of a repeated parameter", () => {
    expect(
      initialFromSearchParams({ registry: [BETA1, "0x00"] }).registry
    ).toBe(BETA1);
  });

  it("leaves the endpoint out of links on named networks", () => {
    expect(
      explorerQuery({
        chainId: 11155111,
        rpcUrl: SEPOLIA_RPC,
        registry: BETA1,
      })
    ).toBe(`?chain=11155111&registry=${BETA1}`);
    expect(
      explorerQuery({
        chainId: 11155111,
        rpcUrl: "https://rpc.example.org/",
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

  it("reads and normalizes a valid subject query parameter", () => {
    const upper = `0x${"AB".repeat(32)}`;
    const lower = `0x${"ab".repeat(32)}`;
    expect(
      initialFromSearchParams({
        chain: "1",
        registry: BETA1,
        subject: ` ${upper} `,
      })
    ).toMatchObject({
      chainId: 1,
      registry: BETA1,
      subject: lower,
      invalid: [],
    });
  });

  it("includes subject in links only when present", () => {
    const subject = `0x${"cd".repeat(32)}` as const;
    expect(
      explorerQuery({
        chainId: 1,
        rpcUrl: MAINNET_RPC,
        registry: BETA1,
        subject,
      })
    ).toBe(`?chain=1&registry=${BETA1}&subject=${subject}`);
    expect(
      explorerQuery({
        chainId: 1,
        rpcUrl: MAINNET_RPC,
        registry: BETA1,
        subject: null,
      })
    ).toBe(`?chain=1&registry=${BETA1}`);
  });
});
