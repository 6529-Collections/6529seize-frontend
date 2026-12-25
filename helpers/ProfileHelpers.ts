import { ProfileConnectedStatus } from "@/entities/IProfile";
import type { ProfileMinWithoutSubs } from "./ProfileTypes";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { getBannerColorValue } from "@/helpers/profile-banner.helpers";
import { pickValidatorSince } from "@/helpers/validator-badge.helpers";

type ProfileIdentityForOwnership =
  | Pick<ApiIdentity, "normalised_handle" | "wallets">
  | null
  | undefined;

type ComparableProfileIdentity = {
  readonly is_anonymous?: boolean;
  readonly id?: string | null | undefined;
  readonly handle?: string | null | undefined;
  readonly primary_address?: string | null | undefined;
};

type ProfileViewerContext = "self" | "other" | "anonymous";

const normalizeProfileTarget = (
  handleOrWallet: string | null | undefined
): string | null => {
  if (typeof handleOrWallet !== "string") {
    return null;
  }

  const normalizedTarget = handleOrWallet.trim().toLowerCase();
  return normalizedTarget.length > 0 ? normalizedTarget : null;
};

export const isOwnProfileRoute = ({
  connectedProfile,
  handleOrWallet,
}: {
  readonly connectedProfile: ProfileIdentityForOwnership;
  readonly handleOrWallet: string | null | undefined;
}): boolean => {
  const normalizedTarget = normalizeProfileTarget(handleOrWallet);
  if (!connectedProfile || !normalizedTarget) {
    return false;
  }

  if (connectedProfile.normalised_handle?.toLowerCase() === normalizedTarget) {
    return true;
  }

  return (
    connectedProfile.wallets?.some(
      (wallet) => wallet.wallet.toLowerCase() === normalizedTarget
    ) ?? false
  );
};

const lowerOrNull = (value: string | null | undefined): string | null =>
  value ? value.toLowerCase() : null;

/**
 * Whether the signed-in identity is the page's identity: the same
 * consolidation key, or the same handle. The Proxy tab uses this one check
 * for its "you" words and for the older proxies.
 */
export const isOwnIdentity = (
  connectedProfile:
    | Pick<ApiIdentity, "consolidation_key" | "handle">
    | null
    | undefined,
  profile: Pick<ApiIdentity, "consolidation_key" | "handle">
): boolean =>
  !!connectedProfile &&
  ((!!connectedProfile.consolidation_key &&
    connectedProfile.consolidation_key === profile.consolidation_key) ||
    (lowerOrNull(connectedProfile.handle) !== null &&
      lowerOrNull(connectedProfile.handle) === lowerOrNull(profile.handle)));

export const getProfileViewerContext = ({
  connectedProfile,
  handleOrWallet,
}: {
  readonly connectedProfile: ProfileIdentityForOwnership;
  readonly handleOrWallet: string | null | undefined;
}): ProfileViewerContext | null => {
  const normalizedTarget = normalizeProfileTarget(handleOrWallet);
  if (!normalizedTarget) {
    return null;
  }

  if (!connectedProfile) {
    return "anonymous";
  }

  return isOwnProfileRoute({
    connectedProfile,
    handleOrWallet: normalizedTarget,
  })
    ? "self"
    : "other";
};

export const areSameProfileIdentity = ({
  left,
  right,
}: {
  readonly left: ComparableProfileIdentity | null | undefined;
  readonly right: ComparableProfileIdentity | null | undefined;
}): boolean => {
  if (!left || !right) {
    return false;
  }

  const leftId = normalizeProfileTarget(left.id);
  const rightId = normalizeProfileTarget(right.id);
  if (leftId && rightId && leftId === rightId) {
    return true;
  }
  if (left.is_anonymous || right.is_anonymous) return false;

  const leftHandle = normalizeProfileTarget(left.handle);
  const rightHandle = normalizeProfileTarget(right.handle);
  if (leftHandle && rightHandle && leftHandle === rightHandle) {
    return true;
  }

  const leftPrimaryAddress = normalizeProfileTarget(left.primary_address);
  const rightPrimaryAddress = normalizeProfileTarget(right.primary_address);
  return !!(
    leftPrimaryAddress &&
    rightPrimaryAddress &&
    leftPrimaryAddress === rightPrimaryAddress
  );
};

export const getProfileConnectedStatus = ({
  profile,
  isProxy,
}: {
  readonly profile: ApiIdentity | null;
  readonly isProxy: boolean;
}): ProfileConnectedStatus => {
  if (!profile) {
    return ProfileConnectedStatus.NOT_CONNECTED;
  }
  if (isProxy) {
    return ProfileConnectedStatus.PROXY;
  }
  if (!profile.handle) {
    return ProfileConnectedStatus.NO_PROFILE;
  }
  return ProfileConnectedStatus.HAVE_PROFILE;
};

export const profileAndConsolidationsToProfileMin = ({
  profile,
}: {
  readonly profile: ApiIdentity;
}): ProfileMinWithoutSubs | null =>
  profile.id && profile.handle
    ? (() => {
        return {
          id: profile.id,
          chain_id: profile.chain_id ?? null,
          active_main_stage_submission_ids:
            profile.active_main_stage_submission_ids,
          winner_main_stage_drop_ids: profile.winner_main_stage_drop_ids,
          handle: profile.handle,
          pfp: profile.pfp ?? null,
          banner1_color: getBannerColorValue(profile.banner1),
          banner2_color: getBannerColorValue(profile.banner2),
          cic: profile.cic,
          rep: profile.rep,
          tdh: profile.tdh,
          xtdh: profile.xtdh,
          tdh_rate: profile.tdh_rate,
          xtdh_rate: profile.xtdh_rate,
          level: profile.level,
          archived: false,
          primary_address: profile.primary_wallet,
          is_wave_creator: profile.is_wave_creator,
          artist_of_prevote_cards: profile.artist_of_prevote_cards,
          profile_wave_id: profile.profile_wave_id,
          ...pickValidatorSince(profile),
          classification: profile.classification,
          sub_classification: profile.sub_classification,
        };
      })()
    : null;
