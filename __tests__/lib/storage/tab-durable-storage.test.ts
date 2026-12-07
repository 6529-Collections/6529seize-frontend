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

  it("reads localStorage first and keeps a copy in the tab", () => {
    localStorage.setItem("k", "shared");
    expect(readTabDurable("k")).toBe("shared");
    expect(sessionStorage.getItem("k")).toBe("shared");
  });

  it("uses the tab's copy after localStorage is cleared and writes it back", () => {
    expect(writeTabDurable("k", "v1")).toBe(true);
    localStorage.clear();
    expect(readTabDurable("k")).toBe("v1");
    expect(localStorage.getItem("k")).toBe("v1");
  });

  it("follows a newer value another tab wrote", () => {
    writeTabDurable("k", "v1");
    localStorage.setItem("k", "v2");
    expect(readTabDurable("k")).toBe("v2");
    localStorage.clear();
    expect(readTabDurable("k")).toBe("v2");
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
