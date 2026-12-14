/**
 * @jest-environment node
 */
import {
  hashTypedData,
  keccak256,
  stringToBytes,
  type Hex,
  type PublicClient,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { registryPins } from "@/lib/provenance-core/config/registries";
import {
  buildGovernanceSafeTxs,
  GovernanceCheckError,
  SafeTxSignatureError,
} from "@/lib/provenance-core/governance";
import {
  ensureChain,
  isUserRejection,
  signWithWallet,
} from "@/lib/provenance-governance/wallet";

// The registry's runtime code stands in for the v1.0.0 build the Museum registry runs.
jest.mock("@/lib/provenance-core/config/builds", () => {
  const actual = jest.requireActual("@/lib/provenance-core/config/builds");
  const { keccak256 } = jest.requireActual("viem");
  return {
    ...actual,
    buildForCodeHash: (hash: string | undefined) =>
      hash === keccak256("0x6001")
        ? actual.knownBuilds.find(
            (b: { name: string }) => b.name === "v1.0.0"
          )
        : undefined,
  };
});

// A key made for these tests: the package recovers every signature, so the wallet signs for real.
const account = privateKeyToAccount(
  keccak256(stringToBytes("6529.io provenance governance test signer"))
);
const SIGNER = account.address;
// The Museum's Sepolia test registry, as the test Safe stands.
const pin = registryPins.find((p) => p.chainId === 11155111)!;

/** Sepolia as the test Safe and Museum registry stand: owner is the Safe, nonce 19. */
function mockChain(owners: string[] = [SIGNER]): PublicClient {
  return {
    getChainId: async () => 11155111,
    getBlockNumber: async () => 100n,
    getCode: async () => "0x6001",
    readContract: async ({ functionName }: { functionName: string }) => {
      switch (functionName) {
        case "owner":
          return pin.safe;
        case "pendingOwner":
          return "0x0000000000000000000000000000000000000000";
        case "getOwners":
          return owners;
        case "nonce":
          return 19n;
        case "VERSION":
          return "1.4.1";
        default:
          throw new Error(functionName);
      }
    },
  } as unknown as PublicClient;
}

/** Signs eth_signTypedData_v4's JSON typed data with the test key. */
async function signTyped(json: string): Promise<Hex> {
  const typed = JSON.parse(json);
  const { EIP712Domain: _domain, ...types } = typed.types;
  return account.signTypedData({
    domain: typed.domain,
    types,
    primaryType: typed.primaryType,
    message: typed.message,
  });
}

/** A wallet that records requests and signs with the test key, or answers `answer`. */
function mockWallet(
  opts: {
    chain?: number;
    unknownChain?: boolean;
    reject?: boolean;
    answer?: string;
  } = {}
) {
  let chain = opts.chain ?? 1;
  const calls: { method: string; params?: unknown }[] = [];
  return {
    calls,
    provider: {
      request: async ({
        method,
        params,
      }: {
        method: string;
        params?: unknown;
      }) => {
        calls.push({ method, params });
        switch (method) {
          case "eth_chainId":
            return `0x${chain.toString(16)}`;
          case "wallet_switchEthereumChain":
            if (
              opts.unknownChain &&
              !calls.some((c) => c.method === "wallet_addEthereumChain")
            ) {
              throw Object.assign(new Error("Unrecognized chain"), {
                code: 4902,
              });
            }
            chain = 11155111;
            return null;
          case "wallet_addEthereumChain":
            chain = 11155111;
            return null;
          case "eth_signTypedData_v4":
            if (opts.reject)
              throw Object.assign(new Error("User rejected"), { code: 4001 });
            return opts.answer ?? signTyped((params as [string, string])[1]);
          default:
            throw new Error(method);
        }
      },
    },
  };
}

describe("ensureChain", () => {
  it("switches the wallet to Sepolia", async () => {
    const w = mockWallet();
    await ensureChain(w.provider, 11155111);
    expect(w.calls.map((c) => c.method)).toEqual([
      "eth_chainId",
      "wallet_switchEthereumChain",
      "eth_chainId",
    ]);
  });

  it("adds Sepolia when the wallet does not know it", async () => {
    const w = mockWallet({ unknownChain: true });
    await ensureChain(w.provider, 11155111);
    expect(w.calls.map((c) => c.method)).toContain("wallet_addEthereumChain");
  });

  it("does nothing on the right chain", async () => {
    const w = mockWallet({ chain: 11155111 });
    await ensureChain(w.provider, 11155111);
    expect(w.calls).toHaveLength(1);
  });
});

describe("signWithWallet", () => {
  const [g] = buildGovernanceSafeTxs(pin, [{ kind: "freeze" }], 19n);

  it("asks for eth_signTypedData_v4 over the SafeTx whose hash the page shows", async () => {
    const w = mockWallet();
    const signed = await signWithWallet(
      mockChain(),
      w.provider,
      SIGNER,
      pin,
      g!
    );
    expect(signed.check.problems).toEqual([]);
    expect(signed.check.checked.safeTxHash).toBe(g!.hash);
    expect(signed.signature).toBe(await account.sign({ hash: g!.hash }));
    expect(signed.check.decoded.map((c) => c.functionName)).toEqual(["freeze"]);
    const req = w.calls.find((c) => c.method === "eth_signTypedData_v4")!;
    const [signer, json] = req.params as [string, string];
    expect(signer).toBe(SIGNER);
    const typed = JSON.parse(json);
    expect(typed.domain).toEqual({
      chainId: 11155111,
      verifyingContract: pin.safe,
    });
    const { EIP712Domain: _domain, ...types } = typed.types;
    expect(
      hashTypedData({
        domain: typed.domain,
        types,
        primaryType: "SafeTx",
        message: typed.message,
      })
    ).toBe(g!.hash);
  });

  it("reports a declined signature as a rejection", async () => {
    const w = mockWallet({ reject: true });
    const error = await signWithWallet(
      mockChain(),
      w.provider,
      SIGNER,
      pin,
      g!
    ).catch((e: unknown) => e);
    expect(isUserRejection(error)).toBe(true);
  });

  it("refuses an answer that is not the signer's signature of the SafeTx", async () => {
    const other = privateKeyToAccount(
      keccak256(stringToBytes("another test key"))
    );
    const w = mockWallet({ answer: await other.sign({ hash: g!.hash }) });
    const error = await signWithWallet(
      mockChain(),
      w.provider,
      SIGNER,
      pin,
      g!
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SafeTxSignatureError);
  });

  it("sends nothing to sign when the checks find a problem", async () => {
    const w = mockWallet();
    const error = await signWithWallet(
      mockChain(["0x000000000000000000000000000000000000bEEF"]),
      w.provider,
      SIGNER,
      pin,
      g!
    ).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GovernanceCheckError);
    expect((error as GovernanceCheckError).check.signerIsSafeOwner).toBe(false);
    expect(w.calls.map((c) => c.method)).not.toContain("eth_signTypedData_v4");
  });
});
