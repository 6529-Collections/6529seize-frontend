import { render, screen } from "@testing-library/react";
import EthereumArtwork from "@/components/nft-image/EthereumArtwork";

jest.mock("@/components/nft-image/EthereumArtworkReader", () => {
  throw new Error("Viewer chunk unavailable");
});

it("keeps other cards mounted and restores the poster if the viewer cannot load", async () => {
  const request = {
    contract: "0x" + "1".repeat(40),
    token: "1",
    field: "image" as const,
    uri: "onchain:image/jpeg",
  };
  render(
    <>
      <span>Sibling</span>
      <EthereumArtwork
        request={request}
        label="First"
        fallback={<span>Poster</span>}
      />
      <EthereumArtwork
        request={{ ...request, token: "2" }}
        label="Second"
        fallback={null}
      />
    </>
  );
  expect(await screen.findByText("Preview unavailable")).toBeVisible();
  expect(screen.getByText("Poster")).toBeVisible();
  expect(screen.getByText("Sibling")).toBeVisible();
});
