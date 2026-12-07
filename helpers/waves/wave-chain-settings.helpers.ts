import type { ApiUpdateWaveHubRequest } from "@/generated/models/ApiUpdateWaveHubRequest";
import type { WaveDocumentEdit } from "@/lib/chain-waves/waveDocument";

/**
 * The wave-document edit a 6529.io settings update is on the 6529 Network:
 * the name, chat links, slow mode, replies and admin post deletion live in
 * the wave's document. Null when the update changes anything else (access
 * groups, the chat group, chat on or off, the picture), which this site
 * doesn't change on the 6529 Network yet.
 */
export function waveDocumentEditOf(
  body: ApiUpdateWaveHubRequest
): WaveDocumentEdit | null {
  const {
    name,
    admin_drop_deletion_enabled: adminDropDeletion,
    chat,
    ...rest
  } = body;
  if (Object.keys(rest).length > 0) {
    return null;
  }
  const {
    links_disabled: linksDisabled,
    slow_mode_cooldown_ms: slowMode,
    replies,
    ...chatRest
  } = chat ?? {};
  if (Object.keys(chatRest).length > 0) {
    return null;
  }
  return {
    name,
    adminDropDeletionEnabled: adminDropDeletion,
    linksDisabled,
    slowModeCooldownMs: slowMode,
    repliesOpen: replies?.open,
    repliesCollapsed: replies?.collapsed,
  };
}
