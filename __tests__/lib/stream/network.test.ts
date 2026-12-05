/**
 * @jest-environment node
 */
import { hexToString, toFunctionSelector, type Address, type Hex } from "viem";

import {
  compareSetting,
  describeScheduledCall,
  governedFunctions,
  openOperations,
  R10_GOVERNANCE_TABLE,
  slotKey,
} from "@/lib/stream/network";

const mockClient = { readContract: jest.fn(), call: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/client", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const STREAM: Address = "0x697bF4f9B1894d9769Dd5A1c160F22fcFb62A5FC";
const EDITIONS: Address = "0x1a7095F554a75D94247f2d6FA2AB3bbE15c9C24B";
const ROLES = [
  { name: "NETWORK", executionDelay: 0 },
  { name: "PARAMETER_SETTER", executionDelay: 86_400 },
];

const id = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

function scheduled(operationId: Hex, nonce: number) {
  return { operationId, nonce, schedule: 1_000, caller: STREAM, target: STREAM, data: "0x" as Hex };
}

describe("governedFunctions", () => {
  it("derives selectors and waits, and skips contracts with no address", () => {
    const out = governedFunctions(
      [
        ["Stream6529", "setContractURI(string)", "PARAMETER_SETTER"],
        ["Stream6529", "removeModule(bytes32)", "NETWORK", "at once"],
        ["Missing", "pause()", "NETWORK"],
      ],
      { Stream6529: STREAM },
      ROLES
    );
    expect(out).toEqual([
      { contract: "Stream6529", address: STREAM, signature: "setContractURI(string)", selector: "0x938e3d7b", role: "PARAMETER_SETTER", delay: 86_400, note: undefined },
      { contract: "Stream6529", address: STREAM, signature: "removeModule(bytes32)", selector: "0x4114509b", role: "NETWORK", delay: 0, note: "at once" },
    ]);
  });

  it("keeps the SDK's sepolia-r10 table: 113 functions, every role known", () => {
    const roles = new Set(R10_GOVERNANCE_TABLE.roles.map((role) => role.name));
    expect(R10_GOVERNANCE_TABLE.functions).toHaveLength(113);
    for (const [, , role] of R10_GOVERNANCE_TABLE.functions) expect(roles.has(role)).toBe(true);
    // The full function signature, built from the shared tuple constants, must parse into a selector.
    const relicense = R10_GOVERNANCE_TABLE.functions.find(([contract, signature]) => contract === "WorkRules" && signature.startsWith("relicense("));
    expect(relicense && toFunctionSelector(relicense[1])).toMatch(/^0x[0-9a-f]{8}$/);
  });
});

describe("describeScheduledCall", () => {
  const table = governedFunctions(
    [
      ["Stream6529", "setContractURI(string)", "PARAMETER_SETTER"],
      ["StreamEditions6529", "setContractURI(string)", "PARAMETER_SETTER"],
    ],
    { Stream6529: STREAM, StreamEditions6529: EDITIONS },
    ROLES
  );

  it("names the contract and function by target and selector", () => {
    expect(describeScheduledCall(table, EDITIONS, `0x938e3d7b${"00".repeat(64)}`)).toBe("StreamEditions6529.setContractURI(string)");
    expect(describeScheduledCall(table, STREAM.toLowerCase() as Address, "0x938E3D7B")).toBe("Stream6529.setContractURI(string)");
  });

  it("answers null for an unknown target or selector", () => {
    expect(describeScheduledCall(table, STREAM, "0xdeadbeef")).toBeNull();
    expect(describeScheduledCall(table, "0x0000000000000000000000000000000000000001", "0x938e3d7b")).toBeNull();
  });
});

describe("openOperations", () => {
  it("keeps the latest scheduling of each operation that was not executed or canceled", () => {
    const open = openOperations(
      [scheduled(id(1), 1), scheduled(id(2), 1), scheduled(id(3), 1), scheduled(id(3), 2)],
      [
        { operationId: id(1), nonce: 1 },
        { operationId: id(3), nonce: 1 },
      ]
    );
    expect(open.map((operation) => [operation.operationId, operation.nonce])).toEqual([
      [id(2), 1],
      [id(3), 2],
    ]);
  });

  it("drops an operation whose latest nonce was closed", () => {
    expect(openOperations([scheduled(id(4), 1), scheduled(id(4), 2)], [{ operationId: id(4), nonce: 2 }])).toEqual([]);
  });
});

describe("compareSetting", () => {
  it("flags a value that differs from genesis, or one that could not be read", () => {
    expect(compareSetting(604_800n, "604800")).toEqual({ atGenesis: 604_800n, changed: false });
    expect(compareSetting(0n, "604800")).toEqual({ atGenesis: 604_800n, changed: true });
    expect(compareSetting(null, "604800")).toEqual({ atGenesis: 604_800n, changed: true });
  });
});

describe("slotKey", () => {
  it("is the slot name left-aligned in 32 bytes", () => {
    const key = slotKey("RENDERER");
    expect(key).toHaveLength(66);
    expect(hexToString(key, { size: 32 })).toBe("RENDERER");
    expect(key.startsWith("0x52454e4445524552")).toBe(true);
  });
});
