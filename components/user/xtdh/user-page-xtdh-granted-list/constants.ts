import type { CommonSelectItem } from "@/components/utils/select/CommonSelect";

import type { GrantedFilterStatus, GrantedFilterStatuses } from "./types";

// DEFAULT_STATUSES represents the canonical "all statuses" sentinel ("ALL" only).
// It is distinct from DEFAULT_FILTER_STATUSES, which reflects the actual UI default.
export const DEFAULT_STATUS: GrantedFilterStatus = "ALL";
const DEFAULT_STATUSES: GrantedFilterStatuses = [DEFAULT_STATUS];

const STATUS_LABELS: Record<GrantedFilterStatus, string> = {
  ALL: "All statuses",
  PENDING: "Pending",
  FAILED: "Failed",
  DISABLED: "Revoked",
  GRANTED: "Granted",
};

const BASE_STATUS_ITEMS = [
  { key: "ALL", label: STATUS_LABELS.ALL, value: "ALL" },
  { key: "PENDING", label: STATUS_LABELS.PENDING, value: "PENDING" },
  { key: "FAILED", label: STATUS_LABELS.FAILED, value: "FAILED" },
  { key: "DISABLED", label: STATUS_LABELS.DISABLED, value: "DISABLED" },
  { key: "GRANTED", label: STATUS_LABELS.GRANTED, value: "GRANTED" },
] as const satisfies ReadonlyArray<CommonSelectItem<GrantedFilterStatus>>;

const STATUS_ORDER = BASE_STATUS_ITEMS.map((item) => item.value);

/**
 * Normalizes user-provided statuses.
 * - "ALL" alone represents the full set of statuses and is preserved
 * - When combined with specific statuses, "ALL" is removed since specifics win
 * - Empty input falls back to DEFAULT_STATUSES (the "ALL" sentinel)
 */
export function normalizeGrantedStatuses(
  statuses: GrantedFilterStatuses
): GrantedFilterStatuses {
  if (!statuses.length) {
    return DEFAULT_STATUSES;
  }

  const orderedStatuses: GrantedFilterStatus[] = [];
  const seen = new Set<GrantedFilterStatus>();

  for (const status of STATUS_ORDER) {
    if (statuses.includes(status) && !seen.has(status)) {
      orderedStatuses.push(status);
      seen.add(status);
    }
  }

  if (orderedStatuses.length === 0) {
    return DEFAULT_STATUSES;
  }

  if (orderedStatuses.length === 1 && orderedStatuses[0] === DEFAULT_STATUS) {
    return DEFAULT_STATUSES;
  }

  return orderedStatuses.filter((status) => status !== DEFAULT_STATUS);
}

// DEFAULT_FILTER_STATUSES expresses the default filter chips (Pending + Granted).
const DEFAULT_FILTER_STATUSES_PRESET: GrantedFilterStatus[] = [
  "PENDING",
  "GRANTED",
];

export const DEFAULT_FILTER_STATUSES: GrantedFilterStatuses =
  normalizeGrantedStatuses(DEFAULT_FILTER_STATUSES_PRESET);

export function serializeNormalizedUserPageXtdhGrantedListStatuses(
  normalizedStatuses: GrantedFilterStatuses
): string | null {
  if (areAllGrantedStatusesNormalized(normalizedStatuses)) {
    return DEFAULT_STATUS;
  }
  return normalizedStatuses.join(",");
}

export function areAllGrantedStatusesNormalized(
  normalizedStatuses: GrantedFilterStatuses
): boolean {
  return (
    normalizedStatuses.length === 1 && normalizedStatuses[0] === DEFAULT_STATUS
  );
}
