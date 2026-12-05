import { ApiNotificationCause } from "@/generated/models/ApiNotificationCause";
import {
  isGroupedReactionsItem,
  type NotificationCause,
  type NotificationDisplayItem,
} from "@/types/feed.types";

const purchasingCauses: NotificationCause[] = [
  ApiNotificationCause.SubscriptionCoverage,
];

export function getExcludedNotificationCauses(
  hideNftPurchasing: boolean
): NotificationCause[] | null {
  return hideNftPurchasing ? purchasingCauses : null;
}

export function getVisibleNotificationCauses(
  causes: NotificationCause[] | undefined,
  hideNftPurchasing: boolean
): NotificationCause[] | null {
  if (!hideNftPurchasing) return causes && causes.length > 0 ? causes : null;
  const allowed = (causes ?? []).filter(
    (cause) => cause !== ApiNotificationCause.SubscriptionCoverage
  );
  // Leave All unfiltered and use cause_exclude for coverage. Enumerating the
  // current cause enum here would also exclude future server-added causes.
  return allowed.length > 0 ? allowed : null;
}

type WaveDmFlags = {
  readonly is_direct_message?: boolean | null;
  readonly is_dm_wave?: boolean | null;
} | null;

const isDirectMessageWave = (wave: WaveDmFlags | undefined): boolean =>
  wave?.is_direct_message ?? wave?.is_dm_wave ?? false;

/** A notification about a DM: its wave, or any drop it shows, is a DM. */
export function isDirectMessageNotification(
  item: NotificationDisplayItem
): boolean {
  if (isGroupedReactionsItem(item)) {
    return isDirectMessageWave(item.drop.wave);
  }
  if ("related_wave" in item && isDirectMessageWave(item.related_wave)) {
    return true;
  }
  return (
    "related_drops" in item &&
    Array.isArray(item.related_drops) &&
    item.related_drops.some((drop) => isDirectMessageWave(drop.wave))
  );
}

/**
 * Whether a notification may be listed. Once unencrypted DMs are closed
 * (`legacyDmsClosed`), nothing about one is listed: no message from it and
 * no record of who started it.
 */
export function isNotificationVisible(
  item: NotificationDisplayItem,
  hideNftPurchasing: boolean,
  legacyDmsClosed = false
): boolean {
  if (legacyDmsClosed && isDirectMessageNotification(item)) {
    return false;
  }
  return (
    !hideNftPurchasing ||
    isGroupedReactionsItem(item) ||
    item.cause !== ApiNotificationCause.SubscriptionCoverage
  );
}
