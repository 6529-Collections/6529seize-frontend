import { addresses as r12Generated } from "@/lib/stream/generated/r12/addresses";
import { allStreamInstances, chosenInstance, DEFAULT_STREAM_INSTANCE, isInstanceName } from "@/lib/stream/instances";

describe("the r12 instance", () => {
  const lower = (values: readonly unknown[]) =>
    new Set(values.filter((value): value is string => typeof value === "string").map((value) => value.toLowerCase()));
  const instances = allStreamInstances();
  const r12 = instances.find((instance) => instance.name === "r12");

  it("is the default", () => {
    expect(DEFAULT_STREAM_INSTANCE).toBe("r12");
    expect(r12?.sdk.name).toBe("sepolia-r12");
  });

  // The relay's targets are each instance's addresses (lib/stream-server/rpcProxy.ts instanceTargets).
  // generated/r12/addresses.ts is written from the r12 record and the flows file's open gate.
  it("holds exactly its generated addresses, key by key, and none of another instance's", () => {
    const byKey = (addresses: object) =>
      Object.fromEntries(
        Object.entries(addresses)
          .filter((entry): entry is [string, string] => typeof entry[1] === "string")
          .map(([key, address]) => [key, address.toLowerCase()])
      );
    expect(byKey(r12?.addresses ?? {})).toEqual(byKey(r12Generated));
    const own = lower(Object.values(r12Generated));
    expect(own.size).toBe(Object.keys(r12Generated).length);
    for (const other of instances) {
      if (other.name === "r12") continue;
      const shared = [...lower(Object.values(other.addresses))].filter((address) => own.has(address));
      expect(shared).toEqual([]);
    }
  });
});

describe("isInstanceName", () => {
  it("knows only the configured instances", () => {
    expect(isInstanceName("r12")).toBe(true);
    expect(isInstanceName("r11")).toBe(true);
    expect(isInstanceName("r10")).toBe(true);
    expect(isInstanceName("r9")).toBe(true);
    expect(isInstanceName("r8")).toBe(false);
    expect(isInstanceName("r7")).toBe(false);
    expect(isInstanceName(null)).toBe(false);
  });
});

describe("chosenInstance", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.localStorage.clear();
  });
  it("defaults to r12", () => {
    expect(chosenInstance()).toBe("r12");
  });
  it("reads a stored older instance", () => {
    window.localStorage.setItem("stream-sepolia-instance", "r9");
    expect(chosenInstance()).toBe("r9");
    window.localStorage.setItem("stream-sepolia-instance", "r11");
    expect(chosenInstance()).toBe("r11");
  });
  it("ignores an unknown stored value", () => {
    window.localStorage.setItem("stream-sepolia-instance", "<script>");
    expect(chosenInstance()).toBe("r12");
  });
  it("falls back when storage throws", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(chosenInstance()).toBe("r12");
  });
});
