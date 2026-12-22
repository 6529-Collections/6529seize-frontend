import type { CommunityMemberMinimal } from "@/entities/IProfile";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { commonApiFetch } from "@/services/api/common-api";

export const IDENTITY_SEARCH_MIN_LENGTH = 3;
export const IDENTITY_SEARCH_MAX_LENGTH = 100;
const IDENTITY_SEARCH_LIMIT = 10;
// The API reads any 0x and 40 hex characters as a wallet address, whatever
// the letter case.
const WALLET_ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;

type IdentitySearchQuery = {
  readonly search: string;
  readonly limit: string;
  readonly only_profile_owners?: "true";
};

/**
 * The text GET /identities takes as `search`, or null when the API would
 * refuse it for its length.
 */
function toIdentitySearchText(search: string | null | undefined) {
  const text = search?.trim() ?? "";
  return text.length >= IDENTITY_SEARCH_MIN_LENGTH &&
    text.length <= IDENTITY_SEARCH_MAX_LENGTH
    ? text
    : null;
}

function toSearchResult(
  identity: ApiIdentity,
  searchedWallet: string | null
): CommunityMemberMinimal {
  return {
    profile_id: identity.id,
    chain_id: identity.chain_id,
    handle: identity.handle,
    normalised_handle: identity.normalised_handle,
    primary_wallet: identity.primary_wallet,
    // A wallet search shows the identity by its wallets' names, a text
    // search by its handle.
    display:
      searchedWallet === null
        ? (identity.handle ?? (identity.display || identity.primary_wallet))
        : identity.display || searchedWallet,
    tdh: identity.tdh,
    level: identity.level,
    cic_rating: identity.cic,
    wallet: searchedWallet ?? identity.primary_wallet,
    pfp: identity.pfp,
  };
}

/**
 * Finds up to 10 identities for a search box: a full wallet address finds its
 * owner, other text matches handles and ENS names. Text the API would refuse
 * for its length finds nothing and sends no request.
 */
export async function searchIdentities({
  search,
  onlyProfileOwners = false,
  signal,
}: {
  readonly search: string | null | undefined;
  readonly onlyProfileOwners?: boolean | undefined;
  readonly signal?: AbortSignal | undefined;
}): Promise<CommunityMemberMinimal[]> {
  const text = toIdentitySearchText(search);
  if (text === null) {
    return [];
  }
  const identities = await commonApiFetch<ApiIdentity[], IdentitySearchQuery>({
    endpoint: "identities",
    params: {
      search: text,
      limit: String(IDENTITY_SEARCH_LIMIT),
      ...(onlyProfileOwners ? { only_profile_owners: "true" as const } : {}),
    },
    signal,
  });
  const searchedWallet = WALLET_ADDRESS_PATTERN.test(text)
    ? text.toLowerCase()
    : null;
  return identities.map((identity) => toSearchResult(identity, searchedWallet));
}
