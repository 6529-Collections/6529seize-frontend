/**
 * @jest-environment node
 */
import { sepoliaR10 } from "@6529-collections/stream-sdk";
import { hexToString, isAddressEqual, toFunctionSelector, type Address, type Hex } from "viem";

import { getStreamInstance } from "@/lib/stream/instances";
import { compareSetting, describeScheduledCall, openOperations, slotKey } from "@/lib/stream/network";

const mockClient = { readContract: jest.fn(), call: jest.fn(), getBlock: jest.fn() };
jest.mock("@/lib/stream/clientSource", () => ({
  getStreamClient: () => mockClient,
  getStreamLogClient: () => mockClient,
  STREAM_CHAIN: { id: 11_155_111 },
}));

const STREAM: Address = "0x697bF4f9B1894d9769Dd5A1c160F22fcFb62A5FC";
const EDITIONS: Address = "0x1a7095F554a75D94247f2d6FA2AB3bbE15c9C24B";

const id = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

function scheduled(operationId: Hex, nonce: number) {
  return { operationId, nonce, schedule: 1_000, caller: STREAM, target: STREAM, data: "0x" as Hex };
}

describe("the governance table (the SDK's sepolia-r10 table at r11's addresses)", () => {
  const { governance } = getStreamInstance().sdk;

  it("is r10's table with every function and setting moved to the same contract on r11", () => {
    expect(getStreamInstance().name).toBe("r11");
    expect(governance.roles).toBe(sepoliaR10.governance.roles);
    expect(governance.holdersAtGenesis).toBe(sepoliaR10.governance.holdersAtGenesis);
    expect(governance.functions).toHaveLength(sepoliaR10.governance.functions.length);
    expect(governance.settings).toHaveLength(sepoliaR10.governance.settings.length);
    const r10ByAddress = new Map(Object.entries(sepoliaR10.addresses).map(([key, address]) => [address.toLowerCase(), key]));
    governance.functions.forEach((entry, index) => {
      const before = sepoliaR10.governance.functions[index];
      if (!before) throw new Error(`r10's table has no function ${index}`);
      expect({ ...entry, address: undefined }).toEqual({ ...before, address: undefined });
      const key = r10ByAddress.get(before.address.toLowerCase()) as keyof typeof sepoliaR10.addresses;
      expect(isAddressEqual(entry.address, getStreamInstance().addresses[key] as Address)).toBe(true);
    });
  });

  it("has 113 functions, every role known, each selector derived from its signature and each wait its role's delay", () => {
    const delays = new Map(governance.roles.map((role) => [role.name, role.executionDelay]));
    expect(governance.functions).toHaveLength(113);
    for (const entry of governance.functions) {
      expect(delays.has(entry.role)).toBe(true);
      expect(entry.selector).toBe(toFunctionSelector(entry.signature));
      expect(entry.delay).toBe(delays.get(entry.role));
    }
    // A long signature built from tuple types must parse into a selector.
    const relicense = governance.functions.find((entry) => entry.contract === "WorkRules" && entry.signature.startsWith("relicense("));
    expect(relicense && toFunctionSelector(relicense.signature)).toMatch(/^0x[0-9a-f]{8}$/);
  });

  it("places each function at the instance's address for its contract", () => {
    const stream = governance.functions.find((entry) => entry.contract === "Stream6529" && entry.signature === "setContractURI(string)");
    expect(stream).toMatchObject({ selector: "0x938e3d7b", role: "PARAMETER_SETTER", delay: 86_400 });
    expect(stream && isAddressEqual(stream.address, getStreamInstance().addresses.stream)).toBe(true);
  });
});

describe("describeScheduledCall", () => {
  const table = [
    { contract: "Stream6529", address: STREAM, signature: "setContractURI(string)", selector: "0x938e3d7b" },
    { contract: "StreamEditions6529", address: EDITIONS, signature: "setContractURI(string)", selector: "0x938e3d7b" },
  ];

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
