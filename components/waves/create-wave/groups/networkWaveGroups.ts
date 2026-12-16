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

export function isNetworkWaveGroup(group: ApiGroupDetails): boolean {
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

// Drafts and inherited subwave permissions can bypass the picker. Check
// their current site scope before giving any ID to the public gateway.
export async function networkGroupsAvailable({
  groups,
  chat,
}: CreateWaveConfig): Promise<boolean> {
  const ids = new Set([
    groups.canView,
    chat.enabled ? groups.canChat : null,
    groups.admin,
  ]);
  ids.delete(null);
  const checks = await Promise.all(
    Array.from(ids, async (id) => {
      if (!id) return false;
      const group = await fetchGroupById(id, { cache: "no-store" });
      return group.id === id && isNetworkWaveGroup(group);
    })
  );
  return checks.every(Boolean);
}
