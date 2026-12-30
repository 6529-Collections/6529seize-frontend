/**
 * @jest-environment node
 */
// The registry read refuses a contract that is not the registry the Museum names: other code,
// another owner, or an interface it does not answer. The pinned code hash is replaced by the hash
// of a stand-in bytecode, so the fake client below can pass or fail each pin. The fake answers
// `subjects`, `subject`, `current` and `latest` for a list of subject IDs, and makes `current`
// fail the way viem reports a revert or a transport failure.
import {
  ContractFunctionExecutionError,
  ContractFunctionRevertedError,
  encodeErrorResult,
  HttpRequestError,
  keccak256,
  pad,
  parseAbi,
  toHex,
  zeroAddress,
  zeroHash,
  type Address,
  type Hex,
  type PublicClient,
} from "viem";
import { PROVENANCE_REGISTRY_READ_ABI } from "@/lib/museum/onchain/abi";
import {
  ERC165_INTERFACE_ID,
  ERC165_INVALID_INTERFACE_ID,
  ONCHAIN_MUSEUM_NETWORK,
  ONCHAIN_MUSEUM_SOURCE,
} from "@/lib/museum/onchain/constants";
import {
  readRegistrySnapshot,
  registryFreeze,
  RegistryTrustError,
  registrySuccessor,
  registryTrustFailure,
} from "@/lib/museum/onchain/registry";

const CODE: Hex = "0x60806040";
const BLOCK_HASH: Hex = `0x${"ab".repeat(32)}`;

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

/** The errors the registry's `current` reverts with. */
const CURRENT_ERRORS = parseAbi([
  "error UnknownSubject(bytes32 subjectId)",
  "error SubjectIsDeleted(bytes32 subjectId)",
  "error NoCurrentVersion(bytes32 subjectId)",
]);

/** How `current` fails for a subject. */
type CurrentFailure =
  | "SubjectIsDeleted"
  | "NoCurrentVersion"
  | "UnknownSubject"
  | "otherSubject"
  | "transport";

interface Answers {
  readonly chainId?: number;
  readonly code?: Hex;
  readonly owner?: Address;
  readonly registryInterface?: boolean;
  /** The answer to `supportsInterface(0x01ffc9a7)`. */
  readonly erc165?: boolean;
  /** The answer to `supportsInterface(0xffffffff)`. */
  readonly erc165Invalid?: boolean;
  readonly frozen?: boolean;
  readonly successor?: Address;
  readonly subjectIds?: readonly Hex[];
  /** A page that holds one ID fewer than the count leaves for it. */
  readonly shortPage?: boolean;
  readonly currentFails?: Readonly<Record<Hex, CurrentFailure>>;
}

type Call = { functionName: string; args?: readonly unknown[] };

function subjectIdsOf(count: number): Hex[] {
  return Array.from({ length: count }, (_, index) =>
    pad(toHex(index + 1), { size: 32 })
  );
}

function versionOf(subjectId: Hex, version: number, deleted: boolean) {
  return {
    version,
    sequence: version,
    releaseId: 1,
    schemaId: zeroHash,
    contentHash: {
      algorithm: 1,
      digest: zeroHash,
      canonicalizationId: zeroHash,
    },
    effectiveAt: 0n,
    publishedAt: 0,
    publisher: zeroAddress,
    deleted,
    deletionId: deleted ? 1 : 0,
    cid: "0x",
    arweaveId: zeroHash,
    label: subjectId,
  };
}

/** A failed `current`, as viem's multicall reports it. */
function currentFailure(failure: CurrentFailure, subjectId: Hex): Error {
  if (failure === "transport") {
    return new HttpRequestError({
      url: "https://rpc.test",
      details: "fetch failed",
    });
  }
  const data = encodeErrorResult({
    abi: CURRENT_ERRORS,
    errorName: failure === "otherSubject" ? "SubjectIsDeleted" : failure,
    args: [failure === "otherSubject" ? pad("0x99", { size: 32 }) : subjectId],
  });
  return new ContractFunctionExecutionError(
    new ContractFunctionRevertedError({
      abi: PROVENANCE_REGISTRY_READ_ABI,
      data,
      functionName: "current",
    }),
    {
      abi: PROVENANCE_REGISTRY_READ_ABI,
      args: [subjectId],
      contractAddress: ONCHAIN_MUSEUM_SOURCE.registry,
      functionName: "current",
    }
  );
}

/** A client for a registry that answers each pin as `answers` says. */
function fakeClient(answers: Answers = {}) {
  const subjectIds = answers.subjectIds ?? subjectIdsOf(3);
  const calls: string[] = [];
  /** The calls of each `eth_call` that reads a page of subject IDs. */
  const pageBatches: Call[][] = [];
  const supports = (id: unknown): boolean => {
    if (id === ONCHAIN_MUSEUM_SOURCE.build.interfaceId) {
      return answers.registryInterface ?? true;
    }
    if (id === ERC165_INTERFACE_ID) return answers.erc165 ?? true;
    if (id === ERC165_INVALID_INTERFACE_ID) {
      return answers.erc165Invalid ?? false;
    }
    return false;
  };
  const page = (args: readonly unknown[] = []): Hex[] => {
    const offset = Number(args[0]);
    const ids = subjectIds.slice(offset, offset + Number(args[1]));
    return answers.shortPage === true ? ids.slice(1) : ids;
  };
  const answer = ({ functionName, args }: Call) => {
    calls.push(functionName);
    const subjectId = args?.[0] as Hex;
    const ok = (result: unknown) => ({ status: "success", result });
    switch (functionName) {
      case "supportsInterface":
        return ok(supports(args?.[0]));
      case "owner":
        return ok(answers.owner ?? ONCHAIN_MUSEUM_SOURCE.owner);
      case "frozen":
        return ok(answers.frozen ?? false);
      case "successor":
        return ok(answers.successor ?? zeroAddress);
      case "subjectCount":
        return ok(BigInt(subjectIds.length));
      case "subjects":
        return ok(page(args));
      case "subject":
        return ok({
          recordType: zeroHash,
          versionCount: 2,
          firstSequence: 1,
          deleted: false,
          liveVersionCount: 1,
          deletionId: 0,
        });
      case "current": {
        const failure = answers.currentFails?.[subjectId];
        return failure === undefined
          ? ok(versionOf(subjectId, 1, false))
          : {
              status: "failure",
              error: currentFailure(failure, subjectId),
              result: undefined,
            };
      }
      case "latest":
        return ok(versionOf(subjectId, 2, true));
      default:
        return ok(0n);
    }
  };
  const client = {
    getBlock: async () => ({
      number: 100n,
      hash: BLOCK_HASH,
      timestamp: 1_800_000_000n,
    }),
    getChainId: async () => answers.chainId ?? ONCHAIN_MUSEUM_SOURCE.chainId,
    getCode: async () => answers.code ?? CODE,
    multicall: async ({ contracts }: { contracts: readonly Call[] }) => {
      if (contracts.some((call) => call.functionName === "subjects")) {
        pageBatches.push([...contracts]);
      }
      return contracts.map(answer);
    },
  };
  return { client: client as unknown as PublicClient, calls, pageBatches };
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
    const { client, calls } = fakeClient();
    const snapshot = await readRegistrySnapshot(client);
    expect(snapshot.checks).toMatchObject({
      codeHash: keccak256(CODE),
      codeHashMatches: true,
      supportsRegistryInterface: true,
      erc165Conforms: true,
      ownerMatches: true,
      frozen: false,
    });
    expect(snapshot.subjects.map((subject) => subject.version.version)).toEqual(
      [1, 1, 1]
    );
    expect(calls).toContain("subjects");
    expect(calls).not.toContain("latest");
  });

  it("names the block it read by number and hash", async () => {
    const { client } = fakeClient();
    const snapshot = await readRegistrySnapshot(client);
    expect(snapshot.blockNumber).toBe(100);
    expect(snapshot.blockHash).toBe(BLOCK_HASH);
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

  it.each([
    ["denies ERC-165 itself", { erc165: false }],
    ["claims the invalid interface ID", { erc165Invalid: true }],
  ] as const)(
    "refuses a contract whose ERC-165 answer %s, before reading any subject",
    async (_case, answers) => {
      const { error, calls } = await failureOf(answers);
      expect(error).toBeInstanceOf(RegistryTrustError);
      expect((error as RegistryTrustError).failure).toBe("interface");
      expect((error as Error).message).toBe("registry_wrong_interface");
      expect(calls).not.toContain("subjects");
    }
  );

  it("refuses a registry with another owner, before reading any subject", async () => {
    const { error, calls } = await failureOf({ owner: OTHER });
    expect((error as RegistryTrustError).failure).toBe("owner");
    expect((error as Error).message).toBe("registry_wrong_owner");
    expect(calls).not.toContain("subjects");
  });

  it("keeps the wrong-chain error a read failure", async () => {
    // Sepolia: any chain but the one the Museum's registry is on.
    const { error } = await failureOf({ chainId: 11155111 });
    expect(error).not.toBeInstanceOf(RegistryTrustError);
    expect((error as Error).message).toBe("registry_wrong_chain");
  });

  it("reads a frozen registry and gives the successor its owner named", async () => {
    const { client } = fakeClient({ frozen: true, successor: OTHER });
    const snapshot = await readRegistrySnapshot(client);
    expect(registrySuccessor(snapshot.checks)).toBe(OTHER);
  });

  it("reads subject IDs 1,000 to a call, each page in its own eth_call", async () => {
    const subjectIds = subjectIdsOf(2_500);
    const { client, pageBatches } = fakeClient({ subjectIds });
    const snapshot = await readRegistrySnapshot(client);
    expect(pageBatches.map((batch) => batch.map((call) => call.args))).toEqual([
      [[0n, 1_000n]],
      [[1_000n, 1_000n]],
      [[2_000n, 1_000n]],
    ]);
    expect(snapshot.subjects.map((subject) => subject.subjectId)).toEqual(
      subjectIds
    );
  });

  it("fails the read when a page holds fewer IDs than the count leaves for it", async () => {
    const { error } = await failureOf({ shortPage: true });
    expect(error).not.toBeInstanceOf(RegistryTrustError);
    expect((error as Error).message).toBe("registry_read_failed:subjects");
  });

  it("reads `latest` for a subject whose `current` reverts for want of a live version", async () => {
    const [deleted, emptied, live] = subjectIdsOf(3) as [Hex, Hex, Hex];
    const { client, calls } = fakeClient({
      currentFails: {
        [deleted]: "SubjectIsDeleted",
        [emptied]: "NoCurrentVersion",
      },
    });
    const snapshot = await readRegistrySnapshot(client);
    const versions = Object.fromEntries(
      snapshot.subjects.map((subject) => [
        subject.subjectId,
        subject.version.version,
      ])
    );
    expect(versions).toEqual({ [deleted]: 2, [emptied]: 2, [live]: 1 });
    expect(calls.filter((name) => name === "latest")).toHaveLength(2);
  });

  it.each([
    ["reverts with UnknownSubject", "UnknownSubject"],
    ["reverts for another subject", "otherSubject"],
    ["fails in transport", "transport"],
  ] as const)(
    "fails the read when `current` %s, and reads no `latest`",
    async (_case, failure) => {
      const [subjectId] = subjectIdsOf(1) as [Hex];
      const { error, calls } = await failureOf({
        currentFails: { [subjectId]: failure },
      });
      expect(error).not.toBeInstanceOf(RegistryTrustError);
      expect((error as Error).message).toBe("registry_read_failed:current");
      expect(calls).not.toContain("latest");
    }
  );
});

describe("registryTrustFailure, registrySuccessor and registryFreeze", () => {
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

  it("gives a freeze for every frozen registry, with or without a successor", () => {
    expect(registryFreeze({ frozen: true, successor: OTHER })).toEqual({
      successor: OTHER,
    });
    expect(registryFreeze({ frozen: true, successor: zeroAddress })).toEqual({
      successor: null,
    });
    expect(registryFreeze({ frozen: false, successor: OTHER })).toBeNull();
  });
});
