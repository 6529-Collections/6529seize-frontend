import type { ApiMemeLab } from "@/generated/models/ApiMemeLab";
import type { ApiMemeLabPage } from "@/generated/models/ApiMemeLabPage";
import { fetchAllPages, fetchUrl } from "@/services/6529api";
import { apiUrl } from "./api-endpoints";

export const MEME_LABS_ENDPOINT = "meme-labs";

interface MemeLabsQuery {
  readonly id?: number | string;
  readonly collection?: string;
  readonly meme_id?: number | string;
  readonly sort_direction?: "asc" | "desc";
  readonly page?: number;
  readonly page_size?: number;
  readonly include_stats?: boolean;
  readonly include_metadata?: boolean;
  readonly include_market_data?: boolean;
}

function memeLabsUrl(query?: MemeLabsQuery): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== false && value !== undefined) {
      search.set(key, String(value));
    }
  }
  const params = search.toString();
  const path = `/api/${MEME_LABS_ENDPOINT}`;
  return apiUrl(params ? `${path}?${params}` : path);
}

export function fetchMemeLabs(
  query?: MemeLabsQuery,
  init?: RequestInit
): Promise<ApiMemeLabPage> {
  return fetchUrl<ApiMemeLabPage>(memeLabsUrl(query), init);
}

export function fetchAllMemeLabs(
  query?: MemeLabsQuery,
  init?: RequestInit
): Promise<ApiMemeLab[]> {
  return fetchAllPages<ApiMemeLab>(memeLabsUrl(query), init);
}
