import { memeLabCard } from "@/__tests__/fixtures/memeLabFixtures";
import { toMemeLabNft } from "@/services/api/meme-lab-card";

describe("toMemeLabNft", () => {
  it("preserves epoch milliseconds and native references", () => {
    const card = memeLabCard({
      mint_date: 0,
      meme_references: [2, 3],
    });
    const nft = toMemeLabNft(card);

    expect(nft.mint_date?.toISOString()).toBe("1970-01-01T00:00:00.000Z");
    expect(nft.meme_references).toBe(card.meme_references);
  });

  it.each([null, Number.NaN, 9e15])(
    "omits an unavailable mint date (%s)",
    (mint_date) => {
      expect(
        toMemeLabNft(memeLabCard({ mint_date })).mint_date
      ).toBeUndefined();
    }
  );
});
