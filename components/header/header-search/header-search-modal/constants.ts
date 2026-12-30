import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { NFTSearchResult } from "../HeaderSearchModalItem";

export enum STATE {
  INITIAL = "INITIAL",
  LOADING = "LOADING",
  ERROR = "ERROR",
  NO_RESULTS = "NO_RESULTS",
  SUCCESS = "SUCCESS",
}

export enum CATEGORY {
  ALL = "ALL",
  PROFILES = "PROFILES",
  NFTS = "NFTS",
  WAVES = "WAVES",
  PAGES = "PAGES",
  MESSAGES = "MESSAGES",
}

export type FilterableCategory = Exclude<
  CATEGORY,
  CATEGORY.ALL | CATEGORY.MESSAGES
>;

export const FILTERABLE_CATEGORIES: FilterableCategory[] = [
  CATEGORY.PAGES,
  CATEGORY.NFTS,
  CATEGORY.PROFILES,
  CATEGORY.WAVES,
];

export const isFilterableCategory = (
  category: CATEGORY
): category is FilterableCategory =>
  category !== CATEGORY.ALL && category !== CATEGORY.MESSAGES;

export const CATEGORY_PREVIEW_LIMIT = 3;

export const MIN_SEARCH_LENGTH = 3;
export const NFT_SEARCH_MIN_LENGTH = 3;
export const HEADER_SEARCH_RESULTS_PANEL_ID = "header-search-results-panel";
export const HEADER_SEARCH_RESULTS_LISTBOX_ID = "header-search-results-listbox";
export const EMPTY_PROFILE_RESULTS: CommunityMemberMinimal[] = [];
export const EMPTY_NFT_RESULTS: NFTSearchResult[] = [];
