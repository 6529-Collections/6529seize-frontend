import {
  networkCopy,
  safeCollectingCopy,
} from "@/components/delegation/safe-collecting/networkCopy";

describe("safeCollectingCopy", () => {
  it("uses the 6529 Network message where one exists", () => {
    expect(safeCollectingCopy("en-US", true, "tasks.combine.title")).toBe(
      "Add a wallet to your identity"
    );
  });

  it("keeps the NFTDelegation message without the chain flows", () => {
    expect(safeCollectingCopy("en-US", false, "tasks.combine.title")).toBe(
      "Combine wallets"
    );
  });

  it("falls back to the existing message when no network version exists", () => {
    expect(safeCollectingCopy("en-US", true, "tasks.title")).toBe(
      "Common tasks"
    );
  });
});

describe("networkCopy", () => {
  it("passes params to whichever message it picks", () => {
    expect(
      networkCopy(
        "en-US",
        false,
        "safeCollectingNetwork.missing",
        "safeCollecting.yourSetup.tdh",
        { tdh: "12" }
      )
    ).toBe("12 TDH");
  });
});
