import { render, screen } from "@testing-library/react";
import {
  acquisitionLabel,
  PathLine,
  pathLineText,
} from "@/components/museum/catalogue/PathLine";

describe("pathLineText", () => {
  it("names a gift the 6529 Network voted for and how many voters took part", () => {
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteAdopted",
        voters: 45,
        contributors: null,
      })
    ).toBe("Gift, voted for by the 6529 Network; 45 voters took part");
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteAdopted",
        voters: 1,
        contributors: null,
      })
    ).toBe("Gift, voted for by the 6529 Network; 1 voter took part");
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteAdopted",
        voters: 1234,
        contributors: 9,
      })
    ).toBe("Gift, voted for by the 6529 Network; 1,234 voters took part");
  });

  it("names the adopted vote without a count when the count is not recorded", () => {
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteAdopted",
        voters: null,
        contributors: null,
      })
    ).toBe("Gift, voted for by the 6529 Network");
  });

  it("gives no count for a vote that is open or was not adopted", () => {
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteOpen",
        voters: 12,
        contributors: null,
      })
    ).toBe("Offered as a gift and put to a 6529 Network vote");
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "voteNotAdopted",
        voters: 30,
        contributors: null,
      })
    ).toBe("Offered as a gift; the 6529 Network did not adopt it");
  });

  it("names a gift from a collection the 6529 Network approved in advance, with no count", () => {
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "advanceApproval",
        voters: null,
        contributors: null,
      })
    ).toBe("Gift, from a collection the 6529 Network approved in advance");
    // The approval's voters voted on the approval, not on the gift.
    expect(
      pathLineText({
        path: "gift",
        networkDecision: "advanceApproval",
        voters: 21,
        contributors: null,
      })
    ).toBe("Gift, from a collection the 6529 Network approved in advance");
  });

  it("says only Gift when no Network decision is recorded", () => {
    expect(
      pathLineText({
        path: "gift",
        networkDecision: null,
        voters: null,
        contributors: 3,
      })
    ).toBe("Gift");
    expect(
      pathLineText({
        path: "gift",
        networkDecision: null,
        voters: 21,
        contributors: null,
      })
    ).toBe("Gift");
  });

  it("counts the collectors of a community purchase", () => {
    expect(
      pathLineText({
        path: "communityPurchase",
        networkDecision: "voteAdopted",
        voters: 99,
        contributors: 12,
      })
    ).toBe("Funded by 12 collectors");
    expect(
      pathLineText({
        path: "communityPurchase",
        networkDecision: null,
        voters: null,
        contributors: 1,
      })
    ).toBe("Funded by one collector");
    expect(
      pathLineText({
        path: "communityPurchase",
        networkDecision: "voteAdopted",
        voters: 5,
        contributors: null,
      })
    ).toBe("Community purchase");
  });

  it("has one fixed line for a Meme Card purchase and for an open call", () => {
    expect(
      pathLineText({
        path: "memeCardFunding",
        networkDecision: "voteAdopted",
        voters: 4,
        contributors: 4,
      })
    ).toBe("Meme Card purchase");
    expect(
      pathLineText({
        path: "openCall",
        networkDecision: null,
        voters: null,
        contributors: null,
      })
    ).toBe("Chosen in an open call");
  });

  it.each([
    "museum.catalogue.shell.path.memeCardFunding",
    "museum.catalogue.acquisitions.path.memeCardFunding",
    "museum.catalogue.home.loop.way.memeCardFunding",
  ] as const)("names the funding source for %s", (key) => {
    expect(acquisitionLabel("de-DE", key)).toBe("Erlöse aus Meme Cards");
    expect(acquisitionLabel("fr-FR", key)).toBe("Recettes des Meme Cards");
    expect(acquisitionLabel("es-ES", key)).toBe("Ingresos de Meme Card");
    expect(acquisitionLabel("en-US", key)).toBe("Meme Card purchase");
    expect(acquisitionLabel("en-GB", key)).toBe("Meme Card purchase");
  });

  it("renders the line", () => {
    render(
      <PathLine
        fact={{
          path: "gift",
          networkDecision: "voteAdopted",
          voters: 45,
          contributors: null,
        }}
      />
    );
    expect(
      screen.getByText(
        "Gift, voted for by the 6529 Network; 45 voters took part"
      )
    ).toBeInTheDocument();
  });
});
