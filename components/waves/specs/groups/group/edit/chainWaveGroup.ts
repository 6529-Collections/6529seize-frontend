import type { ApiCreateGroup } from "@/generated/models/ApiCreateGroup";
import { ApiGroupBeneficiaryGrantMatchMode } from "@/generated/models/ApiGroupBeneficiaryGrantMatchMode";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import type { ApiWave } from "@/generated/models/ApiWave";
import type { ChainGroupReceipt } from "@/lib/chain-waves/groupWriters";
import type { ChainWaveGroupRole } from "@/lib/chain-waves/waveSettings";
import { WaveGroupType } from "../WaveGroup.types";

/**
 * A moved wave's group control on the 6529 Network: which of the wave's
 * groups a change sets, and the group 6529.io's dialog gets back for one
 * made there.
 */

/**
 * The wave's groups a change of `type` sets on the 6529 Network. The read
 * group sets the post group too while both are open to everyone, as
 * 6529.io's own change does (`buildWaveUpdateBody`). Null for the drop and
 * vote groups, which a decision holds.
 */
export function chainRolesOf(
  wave: ApiWave,
  type: WaveGroupType
): ChainWaveGroupRole[] | null {
  switch (type) {
    case WaveGroupType.VIEW:
      return wave.visibility.scope.group === null &&
        wave.chat.scope.group === null
        ? ["read", "post"]
        : ["read"];
    case WaveGroupType.CHAT:
      return ["post"];
    case WaveGroupType.ADMIN:
      return ["admin"];
    case WaveGroupType.DROP:
    case WaveGroupType.VOTE:
      return null;
  }
}

/**
 * The id the writer takes for a group 6529.io lists: its chain id when
 * 6529.io knows it, else 6529.io's own, which the writer derives it from.
 * Null for a group that stays on 6529.io: made after the freeze, private
 * or a direct message's, so not on the 6529 Network.
 */
export function chainGroupRefOf(group: ApiGroupDetails): string | null {
  if (group.stays_on_site) {
    return null;
  }
  return group.chain_id ?? group.id;
}

/**
 * A group the 6529 Network just made, as 6529.io's dialog takes a new
 * group: its chain id, the name and the form. 6529.io lists it under the
 * same id once its mirror has copied the block.
 */
export function chainGroupDetails(
  receipt: ChainGroupReceipt,
  payload: ApiCreateGroup
): ApiGroupDetails {
  const { group } = payload;
  return {
    stays_on_site: false,
    id: receipt.groupId,
    chain_id: receipt.groupId,
    name: payload.name.trim(),
    group: {
      tdh: group.tdh,
      rep: group.rep,
      cic: group.cic,
      level: group.level,
      owns_nfts: group.owns_nfts,
      identity_group_id: null,
      identity_group_identities_count: group.identity_addresses?.length ?? 0,
      excluded_identity_group_id: null,
      excluded_identity_group_identities_count:
        group.excluded_identity_addresses?.length ?? 0,
      is_beneficiary_of_grant_id: null,
      is_beneficiary_of_grant_match_mode:
        ApiGroupBeneficiaryGrantMatchMode.AnyToken,
      is_beneficiary_of_grant: null,
    },
    created_at: Date.now(),
    created_by: null,
    visible: true,
    is_private: false,
  };
}
