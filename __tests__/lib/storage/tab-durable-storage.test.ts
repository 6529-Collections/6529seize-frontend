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

  it("without adopt, a wipe brings back this tab's own write, not a newer value it only read", () => {
    writeTabDurable("k", "v1");
    localStorage.setItem("k", "v2");
    expect(readTabDurable("k")).toBe("v2");
    localStorage.clear();
    expect(readTabDurable("k")).toBe("v1");
  });

  it("with adopt, keeps the newest value it read through a wipe", () => {
    writeTabDurable("k", "v1");
    localStorage.setItem("k", "v2");
    expect(readTabDurable("k", { adopt: true })).toBe("v2");
    localStorage.clear();
    expect(readTabDurable("k", { adopt: true })).toBe("v2");
    expect(localStorage.getItem("k")).toBe("v2");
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

  it("drops the older shared copy when the localStorage write fails, so this tab's newer one is read", () => {
    writeTabDurable("k", "old");
    const setItem = Storage.prototype.setItem;
    jest
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (this === localStorage) throw new DOMException("full", "QuotaExceededError");
        setItem.call(this, key, value);
      });
    expect(writeTabDurable("k", "new")).toBe(true);
    expect(localStorage.getItem("k")).toBeNull();
    jest.restoreAllMocks();
    expect(readTabDurable("k")).toBe("new");
    expect(localStorage.getItem("k")).toBe("new");
  });

  it("with reconcile, reads and writes back what the callback makes of both copies", () => {
    writeTabDurable("k", "mine");
    localStorage.setItem("k", "theirs");
    const reconcile = (own: string, shared: string) =>
      own === "mine" ? `${shared}+${own}` : null;
    expect(readTabDurable("k", { adopt: true, reconcile })).toBe("theirs+mine");
    expect(localStorage.getItem("k")).toBe("theirs+mine");
    expect(sessionStorage.getItem("k")).toBe("theirs+mine");
    localStorage.setItem("k", "later");
    expect(readTabDurable("k", { adopt: true, reconcile })).toBe("later");
    expect(localStorage.getItem("k")).toBe("later");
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
