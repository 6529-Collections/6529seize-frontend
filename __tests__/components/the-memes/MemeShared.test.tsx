import { withoutLocaleDictionary } from "@/__tests__/utils/withoutLocaleDictionary";
import { t } from "@/i18n/messages";
import {
  getMemeFocusLabel,
  getMemeTabTitle,
  getSharedAppServerSideProps,
  MEME_FOCUS,
} from "@/components/the-memes/MemeShared";
import { MEMELAB_CONTRACT, MEMES_CONTRACT } from "@/constants/constants";
import { fetchUrl } from "@/services/6529api";

jest.mock("@/services/6529api", () => ({ fetchUrl: jest.fn() }));

describe("getMemeTabTitle", () => {
  it("constructs title with id, nft name and focus", () => {
    const nft = { name: "Card" } as any;
    const title = getMemeTabTitle("The Memes", "3", nft, MEME_FOCUS.COLLECTORS);
    expect(title).toBe("Card | The Memes #3 | Collectors");
  });

  it("returns original title when no extras", () => {
    expect(getMemeTabTitle("The Memes")).toBe("The Memes");
  });

  it("uses message-backed focus labels", () => {
    expect(getMemeFocusLabel(MEME_FOCUS.COLLECTORS, "en-GB")).toBe(
      "Collectors"
    );
    expect(
      getMemeTabTitle("The Memes", "3", undefined, MEME_FOCUS.YOUR_TRANSACTIONS)
    ).toBe("The Memes #3 | Your Transactions");
  });

  it("uses English focus labels and normalizes history when the dictionary is unavailable", async () => {
    await withoutLocaleDictionary(() => {
      expect(getMemeFocusLabel(MEME_FOCUS.COLLECTORS, "fr-FR")).toBe(
        "Collectors"
      );
      expect(
        getMemeTabTitle(
          "The Memes",
          "3",
          undefined,
          MEME_FOCUS.HISTORY,
          "fr-FR"
        )
      ).toBe("The Memes #3 | Activity");
    });
  });

  it("normalizes focus aliases before applying localized labels", () => {
    expect(getMemeFocusLabel(MEME_FOCUS.COLLECTORS, "fr-FR")).toBe(
      t("fr-FR", "theMemes.detail.tabs.collectors")
    );
    expect(
      getMemeTabTitle("The Memes", "3", undefined, MEME_FOCUS.HISTORY, "fr-FR")
    ).toBe(`The Memes #3 | ${t("fr-FR", "theMemes.detail.tabs.activity")}`);
    expect(
      getMemeTabTitle("The Memes", "3", undefined, MEME_FOCUS.THE_ART)
    ).toBe("The Memes #3");
    expect(
      getMemeTabTitle("The Memes", "3", undefined, MEME_FOCUS.REFERENCES)
    ).toBe("The Memes #3");
  });
});

describe("getSharedAppServerSideProps", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("builds large branded social metadata for The Memes", async () => {
    (fetchUrl as jest.Mock).mockResolvedValue({
      data: [
        {
          artist: "6529er",
          name: "Seize the Memes",
          thumbnail: "https://cdn.test/seize.png",
        },
      ],
    });

    const metadata = await getSharedAppServerSideProps(
      MEMES_CONTRACT,
      "1",
      MEME_FOCUS.COLLECTORS
    );
    const [image] = metadata.openGraph?.images as {
      alt: string;
      height: number;
      url: string;
      width: number;
    }[];
    const url = new URL(image.url);

    expect(fetchUrl).toHaveBeenCalledWith(
      `https://api.test.6529.io/api/nfts?contract=${MEMES_CONTRACT}&id=1`
    );
    expect(metadata.title).toBe("Seize the Memes | The Memes #1 | Collectors");
    expect(metadata.twitter?.card).toBe("summary_large_image");
    expect(image).toMatchObject({
      alt: "Seize the Memes | The Memes #1 | Collectors social card",
      height: 630,
      width: 1200,
    });
    expect(url.pathname).toBe(`/api/og-metadata/nfts/${MEMES_CONTRACT}/1`);
    // Card text and artwork are resolved from backend data, never the query.
    expect(url.search).toBe("");
    expect(metadata.description).toBe(
      "Seize the Memes · 6529er · The Memes #1 | test.6529.io"
    );
  });

  it("builds Meme Lab social cards without raw media when data is missing", async () => {
    (fetchUrl as jest.Mock).mockResolvedValue({ data: [] });

    const metadata = await getSharedAppServerSideProps(
      MEMELAB_CONTRACT,
      "2",
      MEME_FOCUS.LIVE,
      true
    );
    const [image] = metadata.openGraph?.images as {
      url: string;
    }[];
    const url = new URL(image.url);

    expect(fetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/meme-labs?id=2",
      undefined
    );
    expect(metadata.title).toBe("Meme Lab #2 | Distribution");
    expect(url.pathname).toBe(`/api/og-metadata/nfts/${MEMELAB_CONTRACT}/2`);
    expect(url.search).toBe("");
  });

  it("encodes NFT lookup query parameters", async () => {
    (fetchUrl as jest.Mock).mockResolvedValue({ data: [] });

    await getSharedAppServerSideProps(
      "collection/alpha",
      "token#1",
      MEME_FOCUS.LIVE
    );

    expect(fetchUrl).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/nfts?contract=collection%2Falpha&id=token%231"
    );
  });

  it("falls back to safe metadata when the NFT lookup fails", async () => {
    const warnSpy = jest
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    const error = new Error("upstream unavailable");
    (fetchUrl as jest.Mock).mockRejectedValue(error);

    try {
      const metadata = await getSharedAppServerSideProps(
        MEMES_CONTRACT,
        "491",
        MEME_FOCUS.ACTIVITY
      );
      const [image] = metadata.openGraph?.images as {
        alt: string;
        url: string;
      }[];
      const url = new URL(image.url);

      expect(metadata.title).toBe("The Memes #491 | Activity");
      expect(metadata.description).toBe("The Memes #491 | test.6529.io");
      expect(image.alt).toBe("The Memes #491 | Activity social card");
      expect(url.pathname).toBe(`/api/og-metadata/nfts/${MEMES_CONTRACT}/491`);
      expect(url.search).toBe("");
      expect(warnSpy).toHaveBeenCalledWith(
        "Failed to fetch NFT metadata for social card",
        {
          contract: MEMES_CONTRACT,
          id: "491",
          error,
        }
      );
    } finally {
      warnSpy.mockRestore();
    }
  });

  it("keeps fallback metadata when the NFT row has no usable name", async () => {
    (fetchUrl as jest.Mock).mockResolvedValue({ data: [{}] });

    const metadata = await getSharedAppServerSideProps(
      MEMES_CONTRACT,
      "491",
      MEME_FOCUS.ACTIVITY
    );
    const [image] = metadata.openGraph?.images as {
      url: string;
    }[];
    const url = new URL(image.url);

    expect(metadata.title).toBe("The Memes #491 | Activity");
    expect(url.search).toBe("");
  });
});
