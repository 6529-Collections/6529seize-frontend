import type { ApiMemesLatest } from "@/generated/models/ApiMemesLatest";

// Fetches read the JSON timestamps without running the generated Date deserializer.
export type MemesLatestResponse = Omit<
  ApiMemesLatest,
  "created_at" | "mint_date"
> & {
  readonly created_at: string | null;
  readonly mint_date: string | null;
};

export type LatestMeme = MemesLatestResponse & { readonly id: number };

export function hasLatestMemeId(
  nft: MemesLatestResponse | null | undefined
): nft is LatestMeme {
  // The left join may return a card whose extended row is still missing.
  return typeof nft?.id === "number";
}
