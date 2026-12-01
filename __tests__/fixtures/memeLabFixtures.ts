import { MEMELAB_CONTRACT } from "@/constants/constants";
import {
  type ApiMemeLab,
  ApiMemeLabTokenTypeEnum,
} from "@/generated/models/ApiMemeLab";
import type { ApiMemeLabMarketData } from "@/generated/models/ApiMemeLabMarketData";
import type { ApiMemeLabStats } from "@/generated/models/ApiMemeLabStats";

export function memeLabCard(
  overrides: Omit<Partial<ApiMemeLab>, "media"> & {
    media?: Partial<ApiMemeLab["media"]>;
  } = {}
): ApiMemeLab {
  const { media, ...fields } = overrides;
  return {
    id: 1,
    name: "Test NFT",
    contract: MEMELAB_CONTRACT,
    description: "Test Description",
    collection: "Meme Lab",
    artist: "Test Artist",
    artist_seize_handle: "testartist",
    token_type: ApiMemeLabTokenTypeEnum.Erc1155,
    uri: null,
    supply: 100,
    mint_price: 0,
    mint_date: Date.UTC(2023, 0, 1),
    created_at: Date.UTC(2023, 0, 1),
    meme_references: [],
    media: {
      icon: null,
      thumbnail: null,
      scaled: null,
      image: null,
      animation: null,
      compressed_animation: null,
      ...media,
    },
    ...fields,
  };
}

export function memeLabMarketData(
  overrides: Partial<ApiMemeLabMarketData> = {}
): ApiMemeLabMarketData {
  return {
    floor_price: 0,
    floor_price_from: null,
    market_cap: 0,
    highest_offer: 0,
    highest_offer_from: null,
    total_volume_last_24_hours: 0,
    total_volume_last_7_days: 0,
    total_volume_last_1_month: 0,
    total_volume: 0,
    has_distribution: false,
    ...overrides,
  };
}

export function memeLabStats(
  overrides: Partial<ApiMemeLabStats> = {}
): ApiMemeLabStats {
  return {
    computed_at: Date.UTC(2023, 0, 1),
    metadata_collection: "Test Collection",
    website: null,
    collection_size: 50,
    edition_size: 100,
    edition_size_rank: 1,
    burnt: 0,
    edition_size_not_burnt: 100,
    edition_size_not_burnt_rank: 1,
    edition_size_cleaned: 100,
    edition_size_cleaned_rank: 1,
    museum_holdings: 0,
    museum_holdings_rank: 1,
    research_holdings: null,
    research_holdings_rank: null,
    edition_size_ex_research: null,
    edition_size_ex_research_rank: null,
    edition_size_ex_museum_and_research: null,
    edition_size_ex_museum_and_research_rank: null,
    hodlers: 10,
    hodlers_rank: 1,
    percent_unique: 0.1,
    percent_unique_rank: 1,
    percent_unique_not_burnt: 0.1,
    percent_unique_not_burnt_rank: 1,
    percent_unique_cleaned: 0.1,
    percent_unique_cleaned_rank: 1,
    ...overrides,
  };
}
