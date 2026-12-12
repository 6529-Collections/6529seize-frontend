// The Museum's trust anchors, written out: a one-character change to the chain,
// the registry address, its owner or the build fails here, not only on a live read.
import {
  ONCHAIN_MUSEUM_NETWORK,
  ONCHAIN_MUSEUM_SOURCE,
} from "@/lib/museum/onchain/constants";

describe("ONCHAIN_MUSEUM_SOURCE", () => {
  it("pins the Museum's registry on Ethereum mainnet, its owner and its build", () => {
    expect(ONCHAIN_MUSEUM_NETWORK.chain.id).toBe(1);
    expect(ONCHAIN_MUSEUM_NETWORK.testnet).toBe(false);
    expect(ONCHAIN_MUSEUM_SOURCE).toEqual({
      chainId: 1,
      rpcUrl: "https://ethereum-rpc.publicnode.com",
      registry: "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707",
      owner: "0x10edE0205ce1b09271a269cD562722c513CB1e6F",
      build: {
        tag: "v1.0.0",
        runtimeCodeHash:
          "0x8db79d74b0818f766048928187d7d186a7688f0e1c3494bc6db122830207b958",
        interfaceId: "0xbaf53c64",
      },
      expected: { releases: { min: 1 } },
    });
  });

  it("reads on the server through 6529's RPC and in the browser through a public one", () => {
    expect(ONCHAIN_MUSEUM_NETWORK.serverRpcUrl).toBe("https://rpc1.6529.io");
    expect(ONCHAIN_MUSEUM_NETWORK.rpcUrl).toBe(
      "https://ethereum-rpc.publicnode.com"
    );
    expect(ONCHAIN_MUSEUM_NETWORK.explorerUrl).toBe("https://etherscan.io");
  });
});
