import {
  getArtworkCaption,
  getArtworkExportUrl,
  type ArtworkShareDetails,
} from "@/components/artwork-share/artworkShare";
import {
  GRADIENT_CONTRACT,
  MEMES_CONTRACT,
  NEXTGEN_CONTRACT,
} from "@/constants/constants";

const artwork = (
  overrides: Partial<ArtworkShareDetails>
): ArtworkShareDetails => ({
  kind: "memes",
  tokenId: 7,
  title: "Meme #7",
  artist: "Artist",
  collection: "The Memes",
  ...overrides,
});

describe("getArtworkCaption", () => {
  it.each(["ar", "fa-IR", "he-IL", "ur-PK"] as const)(
    "isolates artist and collection separately in %s",
    (locale) => {
      const caption = getArtworkCaption(artwork({ artist: "6529er" }), locale);
      expect(caption).toContain("\u20686529er\u2069 · \u2068The Memes\u2069");
      expect(caption.split("\n")[2]).toBe("https://6529.io/the-memes/7");
      expect(getArtworkCaption(artwork({ artist: " " }), locale)).not.toContain(
        "\u2068"
      );
    }
  );

  it("leaves the English caption unchanged", () => {
    expect(getArtworkCaption(artwork({}), "en-US")).toContain(
      "by Artist · The Memes"
    );
  });
});

describe("getArtworkExportUrl", () => {
  it.each([
    ["memes", MEMES_CONTRACT, 7],
    ["gradient", GRADIENT_CONTRACT, 12],
    ["nextgen", NEXTGEN_CONTRACT, 10000000042],
  ] as const)(
    "identifies %s artwork by contract and token ID only",
    (kind, contract, tokenId) => {
      const url = new URL(
        getArtworkExportUrl(
          artwork({
            kind,
            tokenId,
            title: "Injected title",
            artist: "Injected artist",
            collection: "Injected collection",
          }),
          "story"
        )
      );

      expect(url.pathname).toBe(`/api/og-metadata/nfts/${contract}/${tokenId}`);
      expect([...url.searchParams.entries()]).toEqual([["format", "story"]]);
    }
  );
});
