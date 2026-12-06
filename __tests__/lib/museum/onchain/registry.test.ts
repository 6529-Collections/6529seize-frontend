/**
 * @jest-environment node
 */
// The registry read refuses a contract that is not the registry the Museum names: other code,
// another owner, or an interface it does not answer. The pinned code hash is replaced by the hash
// of a stand-in bytecode, so the fake client below can pass or fail each pin.
import {
  keccak256,
  zeroAddress,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import {
  ERC165_INTERFACE_ID,
  ONCHAIN_MUSEUM_NETWORK,
  ONCHAIN_MUSEUM_SOURCE,
} from "@/lib/museum/onchain/constants";
import {
  readRegistrySnapshot,
  RegistryTrustError,
  registrySuccessor,
  registryTrustFailure,
} from "@/lib/museum/onchain/registry";

const CODE: Hex = "0x60806040";

jest.mock("@/lib/museum/onchain/constants", () => {
  const actual = jest.requireActual("@/lib/museum/onchain/constants");
  const { keccak256: hash } = jest.requireActual("viem");
  return {
    ...actual,
    ONCHAIN_MUSEUM_SOURCE: {
      ...actual.ONCHAIN_MUSEUM_SOURCE,
      build: {
        ...actual.ONCHAIN_MUSEUM_SOURCE.build,
        runtimeCodeHash: hash("0x60806040"),
      },
    },
  };
});

interface Answers {
  readonly chainId?: number;
  readonly code?: Hex;
  readonly owner?: Address;
  readonly registryInterface?: boolean;
  readonly frozen?: boolean;
  readonly successor?: Address;
}

type Call = { functionName: string; args?: readonly unknown[] };

/** A client for an empty registry that answers each pin as `answers` says. */
function fakeClient(answers: Answers = {}) {
  const calls: string[] = [];
  const answer = ({ functionName, args }: Call): unknown => {
    calls.push(functionName);
    switch (functionName) {
      case "supportsInterface":
        if (args?.[0] === ONCHAIN_MUSEUM_SOURCE.build.interfaceId) {
          return answers.registryInterface ?? true;
        }
        return args?.[0] === ERC165_INTERFACE_ID;
      case "owner":
        return answers.owner ?? ONCHAIN_MUSEUM_SOURCE.owner;
      case "frozen":
        return answers.frozen ?? false;
      case "successor":
        return answers.successor ?? zeroAddress;
      case "subjects":
        return [];
      default:
        return 0n;
    }
  };
  const client = {
    getBlock: async () => ({ number: 100n, timestamp: 1_800_000_000n }),
    getChainId: async () => answers.chainId ?? ONCHAIN_MUSEUM_SOURCE.chainId,
    getCode: async () => answers.code ?? CODE,
    multicall: async ({ contracts }: { contracts: readonly Call[] }) =>
      contracts.map((call) => ({ status: "success", result: answer(call) })),
  };
  return { client: client as unknown as PublicClient, calls };
}

async function failureOf(answers: Answers) {
  const { client, calls } = fakeClient(answers);
  const error: unknown = await readRegistrySnapshot(client).catch(
    (caught: unknown) => caught
  );
  return { error, calls };
}

const OTHER: Address = "0x1111111111111111111111111111111111111111";

describe("readRegistrySnapshot", () => {
  it("reads the registry the Museum names on the configured network", async () => {
    expect(ONCHAIN_MUSEUM_SOURCE.chainId).toBe(ONCHAIN_MUSEUM_NETWORK.chain.id);
    const { client } = fakeClient();
    const snapshot = await readRegistrySnapshot(client);
    expect(snapshot.checks).toMatchObject({
      codeHash: keccak256(CODE),
      codeHashMatches: true,
      supportsRegistryInterface: true,
      erc165Conforms: true,
      ownerMatches: true,
      frozen: false,
    });
    expect(snapshot.subjects).toEqual([]);
  });

  it("reads nothing more from a contract that runs other code", async () => {
    const { error, calls } = await failureOf({ code: "0x6001" });
    expect(error).toBeInstanceOf(RegistryTrustError);
    expect((error as RegistryTrustError).failure).toBe("code");
    expect((error as Error).message).toBe("registry_wrong_code");
    expect(calls).toEqual([]);
  });

  it("treats an address with no code as other code", async () => {
    const { error } = await failureOf({ code: "0x" });
    expect((error as RegistryTrustError).failure).toBe("code");
  });

  it("refuses a contract that does not answer the registry interface", async () => {
    const { error, calls } = await failureOf({ registryInterface: false });
    expect((error as RegistryTrustError).failure).toBe("interface");
    expect(calls).not.toContain("subjects");
  });

  it("refuses a registry with another owner, before reading any subject", async () => {
    const { error, calls } = await failureOf({ owner: OTHER });
    expect((error as RegistryTrustError).failure).toBe("owner");
    expect((error as Error).message).toBe("registry_wrong_owner");
    expect(calls).not.toContain("subjects");
  });

  it("keeps the wrong-chain error a read failure", async () => {
    const { error } = await failureOf({ chainId: 1 });
    expect(error).not.toBeInstanceOf(RegistryTrustError);
    expect((error as Error).message).toBe("registry_wrong_chain");
  });

  it("reads a frozen registry and gives the successor its owner named", async () => {
    const { client } = fakeClient({ frozen: true, successor: OTHER });
    const snapshot = await readRegistrySnapshot(client);
    expect(registrySuccessor(snapshot.checks)).toBe(OTHER);
  });
});

describe("registryTrustFailure and registrySuccessor", () => {
  const pass = {
    codeHashMatches: true,
    supportsRegistryInterface: true,
    erc165Conforms: true,
    ownerMatches: true,
  };

  it("names the first pin that fails, in reading order", () => {
    expect(registryTrustFailure(pass)).toBeNull();
    expect(
      registryTrustFailure({
        ...pass,
        codeHashMatches: false,
        ownerMatches: false,
      })
    ).toBe("code");
    expect(registryTrustFailure({ ...pass, erc165Conforms: false })).toBe(
      "interface"
    );
    expect(registryTrustFailure({ ...pass, ownerMatches: false })).toBe(
      "owner"
    );
  });

  it("gives a successor only for a frozen registry that names one", () => {
    expect(registrySuccessor({ frozen: true, successor: OTHER })).toBe(OTHER);
    expect(
      registrySuccessor({ frozen: true, successor: zeroAddress })
    ).toBeNull();
    expect(registrySuccessor({ frozen: false, successor: OTHER })).toBeNull();
  });
});
