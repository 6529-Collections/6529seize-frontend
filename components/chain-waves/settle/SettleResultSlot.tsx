"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense } from "react";
import { apiChainId } from "@/lib/chain-waves/entryGateway";
import { chainIdOf, LegacyObjectKind } from "@/lib/chain-waves/ids";
import {
  dueSettlements,
  type ChainSettlement,
  type SettleScope,
} from "@/lib/chain-waves/settlement";
import { DUE_LINE_NO_FEE, PANEL_NOT_LOADED } from "./settleCopy";
import { loadSettlePanel } from "./loadSettlePanel";

interface ApiRecord {
  readonly id: string;
  readonly chain_id?: string | null | undefined;
}

export interface SettleResultSlotProps {
  /** The 6529.io wave whose due results show here. */
  readonly wave: ApiRecord;
  /** On one decision's page, its competition: only its result shows. */
  readonly competition?: ApiRecord | null | undefined;
  /** Under a refusal that already says the result is due: the button only. */
  readonly compact?: boolean | undefined;
}

/** At most one read a minute while the panel is on screen, and on focus. */
const REFRESH_MS = 60_000;
const FOCUS_STALE_MS = 15_000;

function SettlePanelUnavailable({
  compact = false,
}: {
  readonly compact?: boolean | undefined;
}) {
  if (compact) {
    return (
      <p role="status" className="tw-m-0 tw-text-xs tw-text-iron-400">
        {PANEL_NOT_LOADED}
      </p>
    );
  }
  return (
    <div
      role="status"
      className="tw-rounded-xl tw-border tw-border-solid tw-border-iron-800 tw-bg-iron-950 tw-p-4 tw-text-sm tw-text-iron-300"
    >
      <p className="tw-m-0">{DUE_LINE_NO_FEE}</p>
      <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-400">
        {PANEL_NOT_LOADED}
      </p>
    </div>
  );
}

const SettleResultPanel = lazy(() =>
  loadSettlePanel().catch(() => ({ default: SettlePanelUnavailable }))
);

function scopeOf({ wave, competition }: SettleResultSlotProps): SettleScope | null {
  const waveId = apiChainId(wave) ?? chainIdOf(wave.id, LegacyObjectKind.WAVE);
  if (competition) {
    const decisionId =
      apiChainId(competition) ??
      chainIdOf(competition.id, LegacyObjectKind.DECISION);
    return decisionId === null ? null : { decisionId, waveId };
  }
  return waveId === null ? null : { decisionId: null, waveId };
}

const keyOf = (row: ChainSettlement): string => row.decisionId.toLowerCase();

/** The results due now, and every one found due while this check ran. */
interface DueRows {
  readonly due: readonly ChainSettlement[];
  readonly seen: readonly ChainSettlement[];
}

/**
 * The due results in one scope. Each one found gets the settle panel,
 * loaded only then. A panel stays once found, so what its settle ended
 * with still shows when the result is no longer due.
 */
function DueResults({
  scope,
  waveId,
  compact,
}: {
  readonly scope: SettleScope;
  readonly waveId: string;
  readonly compact: boolean;
}) {
  const client = useQueryClient();
  const queryKey = ["chain-settle", "due", scope];
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }): Promise<DueRows> => {
      const due = await dueSettlements(scope, signal);
      const seen = new Map(
        (client.getQueryData<DueRows>(queryKey)?.seen ?? []).map((row) => [
          keyOf(row),
          row,
        ])
      );
      for (const row of due) {
        seen.set(keyOf(row), row);
      }
      return { due, seen: [...seen.values()] };
    },
    refetchInterval: REFRESH_MS,
    refetchOnWindowFocus: true,
    staleTime: FOCUS_STALE_MS,
    retry: 1,
  });
  const seen = query.data?.seen ?? [];
  if (seen.length === 0) {
    return null;
  }
  const due = new Set((query.data?.due ?? []).map(keyOf));
  const { refetch } = query;
  return (
    <Suspense fallback={null}>
      <div className="tw-mt-2 tw-space-y-3">
        {seen.map((row) => (
          <SettleResultPanel
            key={keyOf(row)}
            row={row}
            due={due.has(keyOf(row))}
            waveId={waveId}
            compact={compact}
            onRefresh={() => void refetch()}
          />
        ))}
      </div>
    </Suspense>
  );
}

/**
 * The cheap check of whether a decision of the wave, or the one decision
 * shown, has a due result to settle. Nothing is checked for a wave or a
 * decision with no id on the 6529 Network.
 */
export default function SettleResultSlot(props: SettleResultSlotProps) {
  const scope = scopeOf(props);
  if (scope === null) {
    return null;
  }
  return (
    <DueResults
      key={`${scope.waveId ?? ""}:${scope.decisionId ?? ""}`}
      scope={scope}
      waveId={props.wave.id}
      compact={props.compact === true}
    />
  );
}
