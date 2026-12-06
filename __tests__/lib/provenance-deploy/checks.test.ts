/**
 * @jest-environment node
 */
import {
  ContractFunctionExecutionError,
  ContractFunctionZeroDataError,
  encodeAbiParameters,
  keccak256,
  type Address,
  type PublicClient,
} from "viem";

// "0x6001" stands for the release's runtime code, whose hash test bytes cannot reproduce.
jest.mock("@/lib/provenance-deploy/build", () => {
  const actual = jest.requireActual("@/lib/provenance-deploy/build");
  const { keccak256: hash } = jest.requireActual("viem");
  return {
    ...actual,
    REGISTRY_RELEASE: {
      ...actual.REGISTRY_RELEASE,
      runtimeCodeHash: hash("0x6001"),
    },
  };
});
import {
  checkDeployment,
  checkNetwork,
  checksAgree,
  estimateDeployment,
  inspectOwner,
  inspectTarget,
  isMissingFunction,
  WrongChainError,
} from "@/lib/provenance-deploy/checks";
import { CREATE2_DEPLOYER } from "@/lib/provenance-deploy/create2";

const OWNER: Address = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";
const OTHER: Address = "0xd4957eFe0D658A945D33e2D285D7ef103C3669de";
const REGISTRY: Address = "0xD21b24aE64D82685B0752db11Fe6af473999A55C";
const ZERO: Address = "0x0000000000000000000000000000000000000000";

// The proxy's code whose hash Deploy.s.sol pins.
const DEPLOYER_CODE =
  "0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3";

function missing(functionName: string) {
  return new ContractFunctionExecutionError(
    new ContractFunctionZeroDataError({ functionName }),
    { abi: [], functionName }
  );
}

interface Fake {
  chainId?: number;
  code?: Record<string, `0x${string}` | undefined>;
  reads?: Record<string, unknown>;
}

/** A client that answers from tables: code by address, reads by "address.function(arg)". */
function fakeClient(fake: Fake): PublicClient {
  const reads = fake.reads ?? {};
  return {
    getChainId: async () => fake.chainId ?? 11155111,
    getBlockNumber: async () => 100n,
    getCode: async ({ address }: { address: Address }) =>
      fake.code?.[address.toLowerCase()],
    readContract: async ({
      address,
      functionName,
      args,
    }: {
      address: Address;
      functionName: string;
      args?: readonly unknown[];
    }) => {
      const key = `${address.toLowerCase()}.${functionName}${args === undefined ? "" : `(${String(args[0])})`}`;
      if (!(key in reads)) throw missing(functionName);
      const value = reads[key];
      if (value instanceof Error) throw value;
      return value;
    },
    estimateGas: async () => 1_000_000n,
    estimateFeesPerGas: async () => ({ maxFeePerGas: 2_000_000_000n }),
    getGasPrice: async () => 1n,
    getBalance: async () => 10n ** 16n,
  } as unknown as PublicClient;
}

const lower = (a: string) => a.toLowerCase();

describe("checkNetwork", () => {
  it("passes a chain whose deployment proxy has the canonical code", async () => {
    const check = await checkNetwork(
      fakeClient({ code: { [lower(CREATE2_DEPLOYER)]: DEPLOYER_CODE } }),
      11155111
    );
    expect(check.deployerReady).toBe(true);
    expect(check.deployerCodeHash).toBe(keccak256(DEPLOYER_CODE));
  });

  it("stops on a chain without the proxy", async () => {
    const check = await checkNetwork(fakeClient({}), 11155111);
    expect(check.deployerReady).toBe(false);
  });

  it("throws WrongChainError when the endpoint serves another chain", async () => {
    await expect(
      checkNetwork(fakeClient({ chainId: 1 }), 11155111)
    ).rejects.toEqual(new WrongChainError(11155111, 1));
  });
});

describe("inspectOwner", () => {
  it("reads a plain wallet as an account without code", async () => {
    await expect(inspectOwner(fakeClient({}), OWNER)).resolves.toEqual({
      kind: "wallet",
      address: OWNER,
    });
  });

  it("reads a Safe's signers, threshold and version", async () => {
    const owner = await inspectOwner(
      fakeClient({
        code: { [lower(OWNER)]: "0x6001" },
        reads: {
          [`${lower(OWNER)}.getOwners`]: [OWNER, OTHER],
          [`${lower(OWNER)}.getThreshold`]: 2n,
          [`${lower(OWNER)}.VERSION`]: "1.4.1",
        },
      }),
      OWNER
    );
    expect(owner).toEqual({
      kind: "safe",
      address: OWNER,
      owners: [OWNER, OTHER],
      threshold: 2,
      version: "1.4.1",
    });
  });

  it("reads an EIP-7702 delegation as a plain wallet", async () => {
    const delegated = `0xef0100${"ab".repeat(20)}` as const;
    await expect(
      inspectOwner(
        fakeClient({
          code: { [lower(OWNER)]: delegated },
          reads: {
            [`${lower(OWNER)}.getOwners`]: [OWNER],
            [`${lower(OWNER)}.getThreshold`]: 1n,
          },
        }),
        OWNER
      )
    ).resolves.toEqual({ kind: "wallet", address: OWNER });
  });

  it("reads other code as a contract", async () => {
    await expect(
      inspectOwner(fakeClient({ code: { [lower(OWNER)]: "0x6001" } }), OWNER)
    ).resolves.toEqual({ kind: "contract", address: OWNER });
  });

  it("does not turn a transport failure into an answer", async () => {
    const client = fakeClient({
      code: { [lower(OWNER)]: "0x6001" },
      reads: {
        [`${lower(OWNER)}.getOwners`]: new Error("fetch failed"),
        [`${lower(OWNER)}.getThreshold`]: 2n,
      },
    });
    await expect(inspectOwner(client, OWNER)).rejects.toThrow("fetch failed");
  });

  it("tells a missing function from other errors", () => {
    expect(isMissingFunction(missing("getOwners"))).toBe(true);
    expect(isMissingFunction(new Error("fetch failed"))).toBe(false);
  });
});

const RELEASE_CODE = "0x6001" as const;
const registryReads = (owner: Address, pending: Address = ZERO) => ({
  [`${lower(REGISTRY)}.owner`]: owner,
  [`${lower(REGISTRY)}.pendingOwner`]: pending,
  [`${lower(REGISTRY)}.supportsInterface(0x01ffc9a7)`]: true,
  [`${lower(REGISTRY)}.supportsInterface(0xbaf53c64)`]: true,
  [`${lower(REGISTRY)}.supportsInterface(0xffffffff)`]: false,
});

describe("inspectTarget", () => {
  it("finds an empty address", async () => {
    await expect(
      inspectTarget(fakeClient({}), REGISTRY, OWNER)
    ).resolves.toEqual({
      kind: "empty",
    });
  });

  it("finds this release with this owner already deployed", async () => {
    const target = await inspectTarget(
      fakeClient({
        code: { [lower(REGISTRY)]: RELEASE_CODE },
        reads: registryReads(OWNER),
      }),
      REGISTRY,
      OWNER
    );
    expect(target).toEqual({ kind: "deployed" });
  });

  it("reports this release with another owner as taken", async () => {
    const target = await inspectTarget(
      fakeClient({
        code: { [lower(REGISTRY)]: RELEASE_CODE },
        reads: registryReads(OTHER),
      }),
      REGISTRY,
      OWNER
    );
    expect(target).toEqual({
      kind: "taken",
      codeHash: keccak256(RELEASE_CODE),
      owner: OTHER,
    });
  });

  it("reports other code as taken", async () => {
    const target = await inspectTarget(
      fakeClient({ code: { [lower(REGISTRY)]: "0x6002" } }),
      REGISTRY,
      OWNER
    );
    expect(target).toEqual({
      kind: "taken",
      codeHash: keccak256("0x6002"),
      owner: null,
    });
  });
});

describe("checkDeployment", () => {
  it("passes the release's code, owner, no pending owner and interfaces", async () => {
    const check = await checkDeployment(
      fakeClient({
        code: { [lower(REGISTRY)]: RELEASE_CODE },
        reads: registryReads(OWNER),
      }),
      REGISTRY,
      OWNER,
      100n
    );
    expect(check).toMatchObject({
      codeMatches: true,
      ownerMatches: true,
      noPendingOwner: true,
      interfacesMatch: true,
      ok: true,
    });
  });

  it("fails a pending ownership transfer", async () => {
    const check = await checkDeployment(
      fakeClient({
        code: { [lower(REGISTRY)]: RELEASE_CODE },
        reads: registryReads(OWNER, OTHER),
      }),
      REGISTRY,
      OWNER,
      100n
    );
    expect(check.noPendingOwner).toBe(false);
    expect(check.ok).toBe(false);
  });

  it("fails when the code is not the release's", async () => {
    const check = await checkDeployment(
      fakeClient({ code: { [lower(REGISTRY)]: "0x6002" } }),
      REGISTRY,
      OWNER,
      100n
    );
    expect(check.codeMatches).toBe(false);
    expect(check.ok).toBe(false);
  });

  it("agrees only with an identical reading", () => {
    const a = {
      blockNumber: 1n,
      codeHash: keccak256(RELEASE_CODE),
      codeMatches: true,
      owner: OWNER,
      ownerMatches: true,
      pendingOwner: ZERO,
      noPendingOwner: true,
      interfacesMatch: true,
      ok: true,
    };
    expect(
      checksAgree(a, { ...a, owner: OWNER.toLowerCase() as Address })
    ).toBe(true);
    expect(
      checksAgree(a, { ...a, owner: OTHER, ownerMatches: false, ok: false })
    ).toBe(false);
    expect(checksAgree(a, { ...a, blockNumber: 2n })).toBe(false);
  });
});

describe("estimateDeployment", () => {
  it("adds 10% to the estimate and checks the balance against the maximum fee", async () => {
    const cost = await estimateDeployment(fakeClient({}), OWNER, "0x00");
    expect(cost.gas).toBe(1_000_000n);
    expect(cost.gasLimit).toBe(1_100_000n);
    expect(cost.maxCost).toBe(1_100_000n * 2_000_000_000n);
    expect(cost.enough).toBe(true);
  });
});

it("encodes the owner as the constructor's one word", () => {
  expect(encodeAbiParameters([{ type: "address" }], [OWNER]).length).toBe(66);
});
