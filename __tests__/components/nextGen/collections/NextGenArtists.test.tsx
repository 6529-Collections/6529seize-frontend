// @ts-nocheck
import { render, screen, waitFor } from "@testing-library/react";
import React from "react";
import NextGenArtists from "@/components/nextGen/collections/NextGenArtists";
import { fetchUrl } from "@/services/6529api";

jest.mock("@/services/6529api", () => ({ fetchUrl: jest.fn() }));

const MockArtist = jest.fn((props: any) => <div data-testid="artist" />);
jest.mock(
  "@/components/nextGen/collections/collectionParts/NextGenCollectionArtist",
  () => ({
    __esModule: true,
    // @ts-ignore
    default: (props: any) => MockArtist(props),
  })
);

describe("NextGenArtists", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fetches collections and groups by artist", async () => {
    (fetchUrl as jest.Mock).mockResolvedValue({
      data: [
        { id: 1, artist_address: "0xa", artist: "A" },
        { id: 2, artist_address: "0xa", artist: "A" },
        { id: 3, artist_address: "0xb", artist: "B" },
      ],
    });

    render(<NextGenArtists />);

    await waitFor(() => expect(MockArtist).toHaveBeenCalledTimes(2));

    expect(MockArtist).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        collection: expect.objectContaining({ id: 1 }),
        link_collections: [
          expect.objectContaining({ id: 1 }),
          expect.objectContaining({ id: 2 }),
        ],
      })
    );
    expect(MockArtist).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        collection: expect.objectContaining({ id: 3 }),
        link_collections: [expect.objectContaining({ id: 3 })],
      })
    );
  });

  it("shows an error instead of an empty result when loading fails", async () => {
    (fetchUrl as jest.Mock).mockRejectedValue(new Error("offline"));

    render(<NextGenArtists />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to load artists"
    );
    expect(screen.queryByText("No artists found")).not.toBeInTheDocument();
  });

  it("renders each artist whose collection has no artist address", async () => {
    const first = { id: 1, artist_address: null, artist: "A" };
    const second = { id: 2, artist_address: null, artist: "B" };
    (fetchUrl as jest.Mock).mockResolvedValue({ data: [first, second] });

    render(<NextGenArtists />);

    expect(await screen.findAllByTestId("artist")).toHaveLength(2);
    expect(MockArtist).toHaveBeenNthCalledWith(1, {
      collection: first,
      link_collections: [first],
    });
    expect(MockArtist).toHaveBeenNthCalledWith(2, {
      collection: second,
      link_collections: [second],
    });
  });
});
