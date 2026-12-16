import { createContext, useContext } from "react";
import type { ApiGroupDetails } from "@/generated/models/ApiGroupDetails";
import { chainGroupIdOf } from "@/lib/chain-waves/groupIds";
import { isChainId } from "@/lib/chain-waves/ids";
import { fetchGroupById } from "@/services/api/groups-api";
import type { CreateWaveConfig } from "@/types/waves.types";

// Only the Network creation wizard uses saved groups exclusively. Existing
// waves and decisions retain their own group editors.
export const NetworkWavePicker = createContext(false);
export const useNetworkWavePicker = () => useContext(NetworkWavePicker);

// A group copied at the move can still describe its original site NFT
// criteria while the Network holds only a list. No current response proves
// a live transfer-aware check, even for the four in-scope collections.
const holderCollections = new Set<string>([
  "MEMES",
  "GRADIENTS",
  "MEMELAB",
  "NEXTGEN",
]);
const unavailable = "waves.create.groups.networkUnavailable";

export function holderIssue(group: ApiGroupDetails) {
  const requirements = group.group?.owns_nfts;
  if (!Array.isArray(requirements)) return unavailable;
  if (!requirements.length) return null;
  return requirements.every((item) => holderCollections.has(item?.name))
    ? "waves.create.groups.holderUnavailable"
    : "waves.create.groups.holderUnsupported";
}

function matchesNetworkGroup(group: ApiGroupDetails): boolean {
  const { id, chain_id: chainId } = group;
  if (
    typeof id !== "string" ||
    !id.trim() ||
    typeof chainId !== "string" ||
    !isChainId(chainId) ||
    /^0x0+$/i.test(chainId)
  )
    return false;
  // Older mirrors can flag a native group as site-only because it was made
  // after the import. Only its exact native ID can disambiguate that case.
  const native = id.toLowerCase() === chainId.toLowerCase();
  return (
    (group.stays_on_site === false ||
      (native && group.stays_on_site === true)) &&
    group.visible === true &&
    group.is_private === false &&
    !group.is_direct_message &&
    chainGroupIdOf(id) === chainId.toLowerCase()
  );
}

export function isNetworkWaveGroup(group: ApiGroupDetails): boolean {
  return matchesNetworkGroup(group) && holderIssue(group) === null;
}

// Drafts and inherited subwave permissions can bypass the picker. Check
// their current site scope before giving any ID to the public gateway.
export async function networkGroupIssue({ groups, chat }: CreateWaveConfig) {
  const ids = new Set([
    groups.canView,
    chat.enabled ? groups.canChat : null,
    groups.admin,
  ]);
  ids.delete(null);
  const checks = await Promise.all(
    Array.from(ids, async (id) => {
      if (!id) return unavailable;
      const group = await fetchGroupById(id, { cache: "no-store" });
      if (group.id !== id) return unavailable;
      return (
        holderIssue(group) ?? (matchesNetworkGroup(group) ? null : unavailable)
      );
    })
  );
  return checks.find((issue) => issue !== null) ?? null;
}
