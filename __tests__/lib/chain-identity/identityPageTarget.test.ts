import { identityPagePath } from "@/lib/chain-identity/identityPageTarget";

describe("identityPagePath", () => {
  it("opens the Identity tab without a fragment", () => {
    expect(identityPagePath("tester_one", "")).toBe("/tester_one");
    expect(identityPagePath("tester_one", "#")).toBe("/tester_one");
  });

  it("puts each old section on the tab that holds it now, fragment kept", () => {
    expect(identityPagePath("tester_one", "#chain-identity-handle")).toBe(
      "/tester_one#chain-identity-handle"
    );
    expect(identityPagePath("tester_one", "#chain-identity-profile")).toBe(
      "/tester_one#chain-identity-profile"
    );
    expect(identityPagePath("tester_one", "#chain-identity-rating")).toBe(
      "/tester_one#chain-identity-rating"
    );
    expect(identityPagePath("tester_one", "#chain-identity-summary")).toBe(
      "/tester_one/wallets#chain-identity-summary"
    );
    expect(identityPagePath("tester_one", "#chain-identity-fees")).toBe(
      "/tester_one/wallets#chain-identity-fees"
    );
    expect(identityPagePath("tester_one", "#chain-identity-wallets")).toBe(
      "/tester_one/wallets#chain-identity-wallets"
    );
    expect(identityPagePath("tester_one", "#chain-identity-session")).toBe(
      "/tester_one/control#chain-identity-session"
    );
    expect(identityPagePath("tester_one", "#chain-identity-delegations")).toBe(
      "/tester_one/control#chain-identity-delegations"
    );
  });

  it("accepts the fragment with or without its #", () => {
    expect(identityPagePath("tester_one", "chain-identity-fees")).toBe(
      "/tester_one/wallets#chain-identity-fees"
    );
  });

  it("opens the Identity tab for a fragment of a part that stays, or none it knows", () => {
    expect(identityPagePath("tester_one", "#chain-identity-create")).toBe(
      "/tester_one"
    );
    expect(identityPagePath("tester_one", "#toString")).toBe("/tester_one");
    expect(identityPagePath("tester_one", "#__proto__")).toBe("/tester_one");
  });

  it("lowercases and escapes the handle", () => {
    expect(identityPagePath("Tester_One", "")).toBe("/tester_one");
    expect(identityPagePath("a/b", "")).toBe("/a%2Fb");
  });
});
