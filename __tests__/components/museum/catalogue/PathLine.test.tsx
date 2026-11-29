import { render, screen } from "@testing-library/react";
import { PathLine, pathLineText } from "@/components/museum/catalogue/PathLine";

describe("pathLineText", () => {
  it("names a gift and how many voters accepted it", () => {
    expect(pathLineText({ path: "gift", voters: 45, contributors: null })).toBe(
      "Gift, accepted by 45 voters"
    );
    expect(pathLineText({ path: "gift", voters: 1, contributors: null })).toBe(
      "Gift, accepted by one voter"
    );
    expect(pathLineText({ path: "gift", voters: 1234, contributors: 9 })).toBe(
      "Gift, accepted by 1,234 voters"
    );
  });

  it("says only Gift when the vote count is not recorded", () => {
    expect(pathLineText({ path: "gift", voters: null, contributors: 3 })).toBe(
      "Gift"
    );
  });

  it("counts the collectors of a community purchase", () => {
    expect(
      pathLineText({ path: "communityPurchase", voters: 99, contributors: 12 })
    ).toBe("Funded by 12 collectors");
    expect(
      pathLineText({ path: "communityPurchase", voters: null, contributors: 1 })
    ).toBe("Funded by one collector");
    expect(
      pathLineText({ path: "communityPurchase", voters: 5, contributors: null })
    ).toBe("Community purchase");
  });

  it("has one fixed line for Meme Card funding and open calls", () => {
    expect(
      pathLineText({ path: "memeCardFunding", voters: 4, contributors: 4 })
    ).toBe("Funded by a Meme Card");
    expect(
      pathLineText({ path: "openCall", voters: null, contributors: null })
    ).toBe("Chosen in an open call");
  });

  it("renders the line", () => {
    render(
      <PathLine fact={{ path: "gift", voters: 45, contributors: null }} />
    );
    expect(screen.getByText("Gift, accepted by 45 voters")).toBeInTheDocument();
  });
});
