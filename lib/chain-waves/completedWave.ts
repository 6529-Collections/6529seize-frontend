import type { ApiCompletedWave } from "@/generated/models/ApiCompletedWave";
import { ApiCompletedWaveSiteStateEnum as State } from "@/generated/models/ApiCompletedWave";
import { publicEnv } from "@/config/env";
import { isChainId } from "@/helpers/chain-id.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { chainGateway } from "@/lib/chain-identity/gateway";

/** The site verifies publication and access. A gateway lookup alone cannot do so. */
export async function readWaveRevision(
  waveId: string,
  chainId: string,
  signal: AbortSignal
) {
  const revision = await commonApiFetch<ApiCompletedWave | null>({
    endpoint: `v2/waves/${encodeURIComponent(waveId)}/completed`,
    signal,
    cache: "no-store",
  });
  if (
    revision?.wave_id !== waveId ||
    revision.chain_id !== chainId ||
    !isChainId(chainId) ||
    typeof revision.root !== "string" ||
    !isChainId(revision.root) ||
    !Number.isSafeInteger(revision.policy_version) ||
    revision.policy_version < 0 ||
    !Number.isSafeInteger(revision.height) ||
    revision.height < 0 ||
    !Object.values(State).includes(revision.site_state)
  )
    return null;
  // CURRENT only triggers a fresh authorized site read. It never supplies content.
  if (revision.site_state !== State.Current) {
    const status = await chainGateway.getStatus(signal);
    if (
      status?.ready !== true ||
      !status.head?.network ||
      status.head.network.toLowerCase() !==
        publicEnv.NEXT_PUBLIC_CHAIN_NETWORK_ID?.toLowerCase() ||
      status.head.height !== revision.height ||
      status.head.root !== revision.root
    )
      return null;
  }
  return {
    state: revision.site_state,
    version: revision.policy_version,
    height: revision.height,
    root: revision.root,
  };
}
