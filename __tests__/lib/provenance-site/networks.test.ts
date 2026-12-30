/**
 * @jest-environment node
 */
import { defaultTxServices } from "@/lib/provenance-core/config/chains";
import {
  explorerLink,
  isTestChain,
  NETWORK_PRESETS,
  parseAddress,
  parseChainId,
  parseRpcUrl,
  presetFor,
} from "@/lib/provenance-site/networks";

describe("network presets", () => {
  it("lists test networks first, then the rest in alphabetical order", () => {
    const real = NETWORK_PRESETS.filter((p) => !p.testnet).map((p) => p.name);
    expect(real).toEqual([...real].sort((a, b) => a.localeCompare(b)));
    const firstReal = NETWORK_PRESETS.findIndex((p) => !p.testnet);
    expect(NETWORK_PRESETS.slice(0, firstReal).every((p) => p.testnet)).toBe(
      true
    );
  });

  it("treats as test networks exactly the chains the deploy script does", () => {
    expect(isTestChain(11155111)).toBe(true);
    expect(isTestChain(560048)).toBe(true);
    expect(isTestChain(31337)).toBe(true);
    expect(isTestChain(1)).toBe(false);
    expect(isTestChain(8453)).toBe(false);
  });

  it("marks only test chains as testnets", () => {
    for (const preset of NETWORK_PRESETS)
      expect(preset.testnet).toBe(isTestChain(preset.chainId));
  });

  it("names Safe's current Transaction Service host for each network that has one", () => {
    expect(
      Object.fromEntries(
        NETWORK_PRESETS.map((p) => [p.chainId, p.safeTxService])
      )
    ).toEqual({
      11155111: "https://api.safe.global/tx-service/sep",
      560048: null,
      42161: "https://api.safe.global/tx-service/arb1",
      8453: "https://api.safe.global/tx-service/base",
      1: "https://api.safe.global/tx-service/eth",
      10: "https://api.safe.global/tx-service/oeth",
      137: "https://api.safe.global/tx-service/pol",
    });
    // The earlier hosts answer with a redirect, which the toolkit's proposeToTxService refuses.
    expect(
      NETWORK_PRESETS.filter((p) =>
        p.safeTxService?.includes("safe-transaction-")
      )
    ).toEqual([]);
  });

  it("names the same service as the toolkit on each chain the toolkit names one for", () => {
    const toolkit: Partial<Record<number, string>> = defaultTxServices;
    const shared = NETWORK_PRESETS.filter(
      (p) => toolkit[p.chainId] !== undefined
    );
    expect(shared.map((p) => p.chainId)).toEqual([11155111, 1]);
    expect(shared.map((p) => p.safeTxService)).toEqual(
      shared.map((p) => toolkit[p.chainId])
    );
  });

  it("builds explorer links for named networks only", () => {
    expect(explorerLink(1, "tx", "0xabc")).toBe(
      "https://etherscan.io/tx/0xabc"
    );
    expect(explorerLink(424242, "address", "0xabc")).toBeNull();
    expect(presetFor(137)?.currency).toBe("POL");
  });
});

describe("parsing typed values", () => {
  it("accepts positive whole chain IDs", () => {
    expect(parseChainId(" 8453 ")).toBe(8453);
    expect(parseChainId("0")).toBeNull();
    expect(parseChainId("-1")).toBeNull();
    expect(parseChainId("1.5")).toBeNull();
    expect(parseChainId("99999999999999999")).toBeNull();
  });

  it("accepts https endpoints and local nodes, never credentials", () => {
    expect(parseRpcUrl("https://rpc.example.org/v1")).toBe(
      "https://rpc.example.org/v1"
    );
    expect(parseRpcUrl("http://127.0.0.1:8545")).toBe("http://127.0.0.1:8545/");
    expect(parseRpcUrl("http://rpc.example.org")).toBeNull();
    expect(parseRpcUrl("https://user:secret@rpc.example.org")).toBeNull();
    expect(parseRpcUrl("javascript:alert(1)")).toBeNull();
    expect(parseRpcUrl("not a url")).toBeNull();
  });

  it("accepts addresses with a valid checksum or in one case", () => {
    const address = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
    expect(parseAddress(address)).toBe(address);
    expect(parseAddress(address.toLowerCase())).toBe(address.toLowerCase());
    expect(
      parseAddress("0xD21b24aE64D82685B0752db11Fe6af473999A55c")
    ).toBeNull();
    expect(parseAddress("0x1234")).toBeNull();
  });
});
