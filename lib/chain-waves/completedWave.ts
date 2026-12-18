import type { ApiCompletedWave } from "@/generated/models/ApiCompletedWave";
import { ApiCompletedWaveSiteStateEnum as State } from "@/generated/models/ApiCompletedWave";
import { publicEnv } from "@/config/env";
import { isChainId } from "@/helpers/chain-id.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { chainGateway } from "@/lib/chain-identity/gateway";

import { isFirstPartyMediaOrigin } from "@/lib/media/first-party-media";

const UUID = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const WAVE_IMAGE = new RegExp(
  `^/waves/author_(?:${UUID}|0x[a-f0-9]{64})/${UUID}\\.(?:jpg|jpeg|png|gif|webp)$`
);

function clearedPicture(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value)) return null;
  const image = new URL(value);
  return isFirstPartyMediaOrigin(image.origin) &&
    value === image.origin + image.pathname &&
    WAVE_IMAGE.test(image.pathname)
    ? value
    : null;
}

function clearedName(value: unknown) {
  if (
    typeof value !== "string" ||
    [...value].length > 250 ||
    /[\p{Cc}\p{Bidi_Control}]/u.test(value)
  )
    return null;
  return value.trim() || null;
}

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
    errorMode: "structured",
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
    name:
      revision.site_state === State.Current ? null : clearedName(revision.name),
    picture:
      revision.site_state === State.Current
        ? null
        : clearedPicture(revision.picture),
    state: revision.site_state,
    version: revision.policy_version,
    height: revision.height,
    root: revision.root,
  };
}
