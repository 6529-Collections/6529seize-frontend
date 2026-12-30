import { t } from "@/i18n/messages";
import React from "react";
import { render, screen } from "@testing-library/react";
import { printMemeReferences } from "@/components/rememes/RememePage";

jest.mock("@/components/nft-image/NFTImage", () => () => (
  <div data-testid="nft-image" />
));
jest.mock("@/components/the-memes/ArtistProfileHandle", () => () => (
  <span>Artist</span>
));

const meme = {
  id: 1,
  name: "Meme",
  artist: "Bob",
  contract: "0x1",
} as any;

describe("RememePage helpers", () => {
  it("prints references list", () => {
    const { container } = render(
      printMemeReferences([meme], "path", true, false, "de-DE")
    );
    expect(screen.getByTestId("nft-image")).toBeInTheDocument();
    expect(
      screen.getByRole("link", {
        name: t("de-DE", "rememes.detail.references.card", {
          tokenId: 1,
          name: "Meme",
        }),
      })
    ).toHaveAttribute("href", "/path/1?locale=de-DE");
    expect(container.querySelectorAll("a").length).toBe(1);
  });

  it("preserves an explicitly requested default on shared references", () => {
    render(
      printMemeReferences([meme], "the-memes", true, false, "en-US", {
        locale: "en-US",
        keepDefaultLocale: true,
      })
    );
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/the-memes/1?locale=en-US"
    );
  });

  it("shows loading text when memes not loaded", () => {
    render(printMemeReferences([], "path", false));
    expect(screen.getByText("Fetching references")).toBeInTheDocument();
  });

  it("shows placeholder when no memes found", () => {
    const { container } = render(printMemeReferences([], "path", true));
    expect(screen.getByText("Nothing here yet")).toBeInTheDocument();
    // Ensure no links rendered
    expect(container.querySelectorAll("a").length).toBe(0);
  });
});
