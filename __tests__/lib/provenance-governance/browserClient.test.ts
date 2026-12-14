import { registryPins } from "@/lib/provenance-core/config/registries";
import { pinnedRpcUrl } from "@/lib/provenance-governance/browserClient";

// Not mocked: these are the endpoints the governance page reads the pinned registries through.
describe("pinnedRpcUrl", () => {
  it("reads the Museum's registry on Ethereum mainnet through mainnet's public endpoint", () => {
    expect(registryPins[0]!.chainId).toBe(1);
    expect(pinnedRpcUrl(1)).toBe("https://ethereum-rpc.publicnode.com");
  });

  it("reads the Sepolia test registries through Sepolia's public endpoint", () => {
    expect(pinnedRpcUrl(11155111)).toBe(
      "https://ethereum-sepolia-rpc.publicnode.com"
    );
  });

  it("names no endpoint for a chain the toolkit does not list", () => {
    expect(() => pinnedRpcUrl(100)).toThrow(
      "The toolkit names no endpoint for chain 100."
    );
  });
});
