import type { ApiAddRememeBadRequest } from "@/generated/models/ApiAddRememeBadRequest";
import type { ApiAddRememeResponse } from "@/generated/models/ApiAddRememeResponse";
import type { ApiRememe } from "@/generated/models/ApiRememe";
import type { ApiRememesPage } from "@/generated/models/ApiRememesPage";
import type { ApiValidateRememeResponse } from "@/generated/models/ApiValidateRememeResponse";

type CamelCase<Key extends string> = Key extends `${infer Head}_${infer Tail}`
  ? `${Head}${Capitalize<CamelCase<Tail>>}`
  : Key;

// The generator uses snake_case. The API forwards Alchemy and OpenSea fields
// in their original camelCase, and the fetch helpers return the raw JSON.
type ProviderJson<T> = T extends (infer Item)[]
  ? ProviderJson<Item>[]
  : T extends object
    ? {
        [Key in keyof T as Key extends string
          ? CamelCase<Key>
          : Key]: ProviderJson<T[Key]>;
      }
    : T;

export type Rememe = Omit<ApiRememe, "contract_opensea_data"> & {
  contract_opensea_data: ProviderJson<ApiRememe["contract_opensea_data"]>;
};

export type RememesPage = Omit<ApiRememesPage, "data"> & { data: Rememe[] };

type RememeBadRequest = ProviderJson<ApiAddRememeBadRequest>;

export type ValidatedRememe = ProviderJson<ApiValidateRememeResponse>;
export type RememeValidationResponse = ValidatedRememe | RememeBadRequest;
export type RememeSubmissionResponse =
  | ProviderJson<ApiAddRememeResponse>
  | RememeBadRequest;
export type RememeTokenResult = Extract<
  RememeValidationResponse,
  { nfts: unknown[] }
>["nfts"][number];

export function getRememeTokenError(token: RememeTokenResult) {
  return "metadataError" in token ? token.metadataError : token.raw?.error;
}
