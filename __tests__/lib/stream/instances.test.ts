import { addresses as r13Generated } from "@/lib/stream/generated/r13/addresses";
import {
  allStreamInstances,
  chosenInstance,
  DEFAULT_STREAM_INSTANCE,
  isInstanceName,
  olderInstanceOfToken,
} from "@/lib/stream/instances";

describe("the r13 instance", () => {
  const lower = (values: readonly unknown[]) =>
    new Set(values.filter((value): value is string => typeof value === "string").map((value) => value.toLowerCase()));
  const instances = allStreamInstances();
  const r13 = instances.find((instance) => instance.name === "r13");

  it("is the default", () => {
    expect(DEFAULT_STREAM_INSTANCE).toBe("r13");
    expect(r13?.sdk.name).toBe("sepolia-r13");
  });

  // The relay's targets are each instance's addresses (lib/stream-server/rpcProxy.ts instanceTargets).
  // generated/r13/addresses.ts is written from the r13 record and the flows file's open gate.
  it("holds exactly its generated addresses, key by key, and none of another instance's", () => {
    const byKey = (addresses: object) =>
      Object.fromEntries(
        Object.entries(addresses)
          .filter((entry): entry is [string, string] => typeof entry[1] === "string")
          .map(([key, address]) => [key, address.toLowerCase()])
      );
    expect(byKey(r13?.addresses ?? {})).toEqual(byKey(r13Generated));
    const own = lower(Object.values(r13Generated));
    expect(own.size).toBe(Object.keys(r13Generated).length);
    for (const other of instances) {
      if (other.name === "r13") continue;
      const shared = [...lower(Object.values(other.addresses))].filter((address) => own.has(address));
      expect(shared).toEqual([]);
    }
  });
});

describe("the unclaimed period's 30-day minimum", () => {
  it("is stated for r13 only: earlier directories have no minimum", () => {
    const stated = allStreamInstances()
      .filter((instance) => instance.unclaimedPeriodFloor)
      .map((instance) => instance.name);
    expect(stated).toEqual(["r13"]);
  });
});

describe("olderInstanceOfToken", () => {
  const instances = allStreamInstances();
  const tokensOf = (name: string) => {
    const instance = instances.find((candidate) => candidate.name === name);
    if (!instance) throw new Error(`no instance ${name}`);
    return [instance.addresses.stream, instance.addresses.streamEditions];
  };

  it("names the older instance of a 6529 Stream token or editions token, in any letter case", () => {
    for (const name of ["r12", "r11", "r10", "r9"]) {
      for (const token of tokensOf(name)) {
        expect(olderInstanceOfToken(token)).toBe(name);
        expect(olderInstanceOfToken(token.toLowerCase())).toBe(name);
      }
    }
  });

  it("answers null for the current instance's tokens and for an unknown address", () => {
    for (const token of tokensOf("r13")) expect(olderInstanceOfToken(token)).toBeNull();
    expect(olderInstanceOfToken("0x000000000000000000000000000000000000dEaD")).toBeNull();
    expect(olderInstanceOfToken("not an address")).toBeNull();
  });
});

describe("isInstanceName", () => {
  it("knows only the configured instances", () => {
    expect(isInstanceName("r13")).toBe(true);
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
  it("defaults to r13", () => {
    expect(chosenInstance()).toBe("r13");
  });
  it("reads a stored older instance", () => {
    window.localStorage.setItem("stream-sepolia-instance", "r9");
    expect(chosenInstance()).toBe("r9");
    window.localStorage.setItem("stream-sepolia-instance", "r11");
    expect(chosenInstance()).toBe("r11");
    window.localStorage.setItem("stream-sepolia-instance", "r12");
    expect(chosenInstance()).toBe("r12");
  });
  it("ignores an unknown stored value", () => {
    window.localStorage.setItem("stream-sepolia-instance", "<script>");
    expect(chosenInstance()).toBe("r13");
  });
  it("falls back when storage throws", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(chosenInstance()).toBe("r13");
  });
});
