import type { ApiMemesSeason } from "@/generated/models/ApiMemesSeason";

export type MemeSeason = Omit<ApiMemesSeason, "created_at">;

// The API sends created_at as an ISO timestamp in its JSON response.
export type MemeSeasonResponse = MemeSeason & {
  readonly created_at: string;
};
