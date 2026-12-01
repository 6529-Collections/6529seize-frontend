import type { ApiNextgenCollection } from "@/generated/models/ApiNextgenCollection";
import type { ApiNextgenCollectionLog } from "@/generated/models/ApiNextgenCollectionLog";
import type { ApiNextgenCollectionToken } from "@/generated/models/ApiNextgenCollectionToken";
import type { ApiNextgenCollectionTrait } from "@/generated/models/ApiNextgenCollectionTrait";
import type { ApiNextgenToken } from "@/generated/models/ApiNextgenToken";
import type { ApiNextgenTokenData } from "@/generated/models/ApiNextgenTokenData";
import type { ApiNextgenTokenTrait } from "@/generated/models/ApiNextgenTokenTrait";
import type { ApiNextgenTraitSet } from "@/generated/models/ApiNextgenTraitSet";

export type NextGenCollection = ApiNextgenCollection;
export type NextGenToken = ApiNextgenToken;
export type NextGenLog = ApiNextgenCollectionLog;
export type NextGenTrait = ApiNextgenTokenTrait;
export type TraitValues = ApiNextgenCollectionTrait;
export type NextgenTraitSet = ApiNextgenTraitSet;

// Image and slideshow views also accept collection rows without a linked token ID.
export type NextGenArtworkToken = ApiNextgenTokenData &
  Pick<ApiNextgenCollectionToken, "id"> &
  Partial<
    Pick<
      ApiNextgenCollectionToken,
      | "normalised_handle"
      | "level"
      | "last_sale_value"
      | "last_sale_date"
      | "max_sale_value"
      | "max_sale_date"
    >
  >;

export interface TraitValuePair {
  trait: string;
  value: string;
}
