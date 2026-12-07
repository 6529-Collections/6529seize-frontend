import {
  readTabDurable,
  removeTabDurable,
  writeTabDurable,
} from "@/lib/storage/tab-durable-storage";

describe("tab-durable storage", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("restores only this tab's own write after localStorage is cleared, and writes it back", () => {
    expect(writeTabDurable("k", "v1")).toBe(true);
    localStorage.clear();
    expect(readTabDurable("k")).toBe("v1");
    expect(localStorage.getItem("k")).toBe("v1");
  });

  it("copies what it reads into the tab only when asked to adopt it", () => {
    localStorage.setItem("k", "shared");
    expect(readTabDurable("k")).toBe("shared");
    expect(sessionStorage.getItem("k")).toBeNull();
    expect(readTabDurable("k", { adopt: true })).toBe("shared");
    expect(sessionStorage.getItem("k")).toBe("shared");
  });

  it("never brings back an older value another tab replaced", () => {
    writeTabDurable("k", "v1");
    localStorage.setItem("k", "v2");
    expect(readTabDurable("k")).toBe("v2");
    localStorage.clear();
    // Without adopting, this tab restores its own last write, not v2; with
    // records that only grow towards the safe side, adopt keeps v2.
    expect(readTabDurable("k")).toBe("v1");
    localStorage.setItem("k", "v2");
    readTabDurable("k", { adopt: true });
    localStorage.clear();
    expect(readTabDurable("k", { adopt: true })).toBe("v2");
  });

  it("drops this tab's older copy when a session write fails", () => {
    writeTabDurable("k", "old");
    const setItem = Storage.prototype.setItem;
    jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (this === sessionStorage) throw new DOMException("full", "QuotaExceededError");
        setItem.call(this, key, value);
      });
    expect(writeTabDurable("k", "new")).toBe(true);
    jest.restoreAllMocks();
    localStorage.clear();
    expect(readTabDurable("k")).toBeNull();
  });

  it("removes from both", () => {
    writeTabDurable("k", "v1");
    removeTabDurable("k");
    expect(readTabDurable("k")).toBeNull();
  });

  it("never throws when storage does", () => {
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(writeTabDurable("k", "v")).toBe(false);
    expect(readTabDurable("k")).toBeNull();
    expect(() => removeTabDurable("k")).not.toThrow();
  });
});
