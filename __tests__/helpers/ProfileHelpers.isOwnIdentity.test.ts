import { isOwnIdentity } from "@/helpers/ProfileHelpers";

const PAGE = { handle: "Alice", consolidation_key: "0xa1-0xa2" };

describe("isOwnIdentity", () => {
  it("matches the same consolidation key", () => {
    expect(
      isOwnIdentity({ handle: "other", consolidation_key: "0xa1-0xa2" }, PAGE)
    ).toBe(true);
  });

  it("matches the same handle in any case", () => {
    expect(
      isOwnIdentity({ handle: "alice", consolidation_key: "0xb1" }, PAGE)
    ).toBe(true);
  });

  it("doesn't match another identity, a missing session or empty fields", () => {
    expect(
      isOwnIdentity({ handle: "bob", consolidation_key: "0xb1" }, PAGE)
    ).toBe(false);
    expect(isOwnIdentity(null, PAGE)).toBe(false);
    expect(isOwnIdentity(undefined, PAGE)).toBe(false);
    expect(
      isOwnIdentity(
        { handle: null, consolidation_key: "" },
        { handle: null, consolidation_key: "" }
      )
    ).toBe(false);
  });
});
