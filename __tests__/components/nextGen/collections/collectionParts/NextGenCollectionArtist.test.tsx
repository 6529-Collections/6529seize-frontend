import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import NextGenCollectionArtist from "@/components/nextGen/collections/collectionParts/NextGenCollectionArtist";
import { formatNameForUrl } from "@/components/nextGen/nextgen_helpers";
import { STATEMENT_TYPE } from "@/helpers/Types";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

jest.mock("next/image", () => ({
  __esModule: true,
  default: (p: any) => <img {...p} />,
}));
jest.mock("@/hooks/useIdentity", () => ({ useIdentity: jest.fn() }));
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));

const { useIdentity } = require("@/hooks/useIdentity");
const { commonApiFetch } = require("@/services/api/common-api");

const collection = {
  id: 1,
  name: "Cool Collection",
  artist: "Artist",
  artist_address: "0x1",
} as any;

const PICTURE = "https://d3lqz0a4bldqgf.cloudfront.net/pfp/user/avatar.png";
const CID = EXAMPLE_PICTURE_CID;

const linked = [
  { id: 2, name: "Another" },
  { id: 3, name: "More" },
] as any[];

beforeEach(() => {
  (useIdentity as jest.Mock).mockReturnValue({
    profile: { pfp: PICTURE, handle: "alice" },
  });
  (commonApiFetch as jest.Mock).mockResolvedValue([
    { statement_type: STATEMENT_TYPE.BIO, statement_value: "bio text" },
  ]);
});

describe("NextGenCollectionArtist", () => {
  it("renders profile info and bio", async () => {
    render(
      <NextGenCollectionArtist
        collection={collection}
        link_collections={linked}
      />
    );

    expect(screen.getByRole("img")).toHaveAttribute("src", PICTURE);
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Artist"
    );
    expect(screen.getByRole("link", { name: "@alice" })).toHaveAttribute(
      "href",
      "/alice"
    );

    await waitFor(() => expect(commonApiFetch).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.queryByText("bio text")).toBeInTheDocument()
    );

    expect(screen.getByRole("link", { name: "Another" })).toHaveAttribute(
      "href",
      `/nextgen/collection/${formatNameForUrl("Another")}`
    );
    expect(screen.getByRole("link", { name: "More" })).toHaveAttribute(
      "href",
      `/nextgen/collection/${formatNameForUrl("More")}`
    );
  });

  it("clears the previous biography while a new artist loads", async () => {
    const pendingBio = new Promise(() => {});
    const { rerender } = render(
      <NextGenCollectionArtist collection={collection} />
    );

    expect(await screen.findByText("bio text")).toBeInTheDocument();

    (commonApiFetch as jest.Mock).mockReturnValueOnce(pendingBio);
    rerender(
      <NextGenCollectionArtist
        collection={{
          ...collection,
          artist: "Next Artist",
          artist_address: "0x2",
        }}
      />
    );

    await waitFor(() => {
      expect(screen.queryByText("bio text")).not.toBeInTheDocument();
    });
    expect(commonApiFetch).toHaveBeenLastCalledWith({
      endpoint: "profiles/0x2/cic/statements",
    });
  });

  it("loads an ipfs:// picture through the media resolver", async () => {
    (useIdentity as jest.Mock).mockReturnValue({
      profile: { pfp: `ipfs://${CID}`, handle: "alice" },
    });
    render(<NextGenCollectionArtist collection={collection} />);

    expect(screen.getByRole("img")).toHaveAttribute(
      "src",
      `https://media.6529.io/ipfs/${CID}`
    );
    expect(await screen.findByText("bio text")).toBeInTheDocument();
  });

  it("shows a picture stored as a path on this site", async () => {
    (useIdentity as jest.Mock).mockReturnValue({
      profile: { pfp: "/avatar.png", handle: "alice" },
    });
    render(<NextGenCollectionArtist collection={collection} />);

    expect(screen.getByRole("img")).toHaveAttribute("src", "/avatar.png");
    expect(await screen.findByText("bio text")).toBeInTheDocument();
  });

  it("leaves the picture out when it can't show it", async () => {
    (useIdentity as jest.Mock).mockReturnValue({
      profile: { pfp: "ipfs://not-a-cid", handle: "alice" },
    });
    render(<NextGenCollectionArtist collection={collection} />);

    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(await screen.findByText("bio text")).toBeInTheDocument();
  });
});
