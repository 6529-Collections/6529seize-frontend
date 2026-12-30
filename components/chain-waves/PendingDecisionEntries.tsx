"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  ProcessIncomingDropType,
  type ProcessIncomingDropFn,
} from "@/contexts/wave/hooks/useWaveRealtimeUpdater.helpers";
import { fetchDropV2ById } from "@/services/api/wave-drops-v2-api";
import {
  useMyStreamActions,
  useMyStreamWaveMessages,
} from "@/contexts/wave/MyStreamContext";
import { useWaveMayHaveCompetitionEntries } from "@/hooks/competitions/useWaveMayHaveCompetitionEntries";
import { useWaveDiscoveryViewer } from "@/hooks/useWaveDiscoveryViewer";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate, formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import { commonApiFetch } from "@/services/api/common-api";
import type { ApiWavePendingEntries as PendingSnapshot } from "@/generated/models/ApiWavePendingEntries";
import {
  pendingEntries,
  type ListedEntry,
} from "@/lib/chain-waves/pendingEntries";
import { isFirstPartyMediaOrigin } from "@/lib/media/first-party-media";

interface Props {
  readonly waveId: string;
  readonly competitionId?: string;
  readonly listed?: readonly ListedEntry[];
  readonly chat?: boolean;
  readonly empty?: ReactNode;
}

function imageFor(url: string | null) {
  if (!url || !URL.canParse(url)) return null;
  const parsed = new URL(url);
  return parsed.protocol === "https:" &&
    !parsed.username &&
    !parsed.password &&
    !parsed.port &&
    isFirstPartyMediaOrigin(parsed.origin)
    ? parsed.href
    : null;
}

export function PendingWaveChatEntries({
  waveId,
}: {
  readonly waveId: string;
}) {
  const feed = useMyStreamWaveMessages(waveId);
  if (!useWaveMayHaveCompetitionEntries(waveId)) return null;
  return (
    <PendingDecisionEntries waveId={waveId} listed={feed?.drops ?? []} chat />
  );
}

function syncListedEntries({
  waveId,
  snapshot,
  listed,
  processIncomingDrop,
  before,
  active,
}: {
  readonly waveId: string;
  readonly snapshot: PendingSnapshot;
  readonly listed: readonly ListedEntry[];
  readonly processIncomingDrop: ProcessIncomingDropFn;
  readonly before: ReadonlySet<string>;
  readonly active: Map<string, AbortController>;
}) {
  const current = new Set(
    pendingEntries(snapshot, waveId).map((row) => row.chain_id.toLowerCase())
  );
  const posted = new Set(
    listed.flatMap((row) => [row.id.toLowerCase(), row.chain_id?.toLowerCase()])
  );
  for (const [id, controller] of active) {
    if (posted.has(id) || current.has(id)) {
      controller.abort();
      active.delete(id);
    }
  }
  for (const id of before) {
    if (current.has(id) || posted.has(id) || active.has(id)) continue;
    const controller = new AbortController();
    active.set(id, controller);
    void fetchDropV2ById(id, controller.signal)
      .then(async (drop) => {
        if (
          controller.signal.aborted ||
          drop.wave.id !== waveId ||
          drop.id.toLowerCase() !== id ||
          (drop.chain_id !== null && drop.chain_id.toLowerCase() !== id)
        )
          return;
        await processIncomingDrop(drop, ProcessIncomingDropType.DROP_INSERT, {
          canonicalDrop: drop,
        });
      })
      .catch(() => undefined)
      .finally(() => {
        if (active.get(id) === controller) active.delete(id);
      });
  }

  return current;
}

// An entry can disappear because of a replacement block or because the
// normal feed can now serve it. Only an authorized, matching site read may
// fill a gap left by a delayed WebSocket. A missing drop is never invented.
function ReconcileChat({
  waveId,
  snapshot,
  listed,
}: {
  readonly waveId: string;
  readonly snapshot: PendingSnapshot;
  readonly listed: readonly ListedEntry[];
}) {
  const { processIncomingDrop } = useMyStreamActions();
  const previous = useRef(new Set<string>());
  const requests = useRef(new Map<string, AbortController>());
  useEffect(() => {
    const active = requests.current;
    return () => {
      active.forEach((request) => request.abort());
      active.clear();
    };
  }, []);
  useEffect(() => {
    previous.current = syncListedEntries({
      waveId,
      snapshot,
      listed,
      processIncomingDrop,
      before: previous.current,
      active: requests.current,
    });
  }, [waveId, snapshot, listed, processIncomingDrop]);
  return null;
}

export default function PendingDecisionEntries({
  waveId,
  competitionId,
  listed,
  chat,
  empty = null,
}: Props) {
  const viewer = useWaveDiscoveryViewer();
  const active = useChainWavesActive() && viewer.enabled;
  const locale = useBrowserLocale();
  const query = useQuery({
    queryKey: [
      QueryKey.DROPS,
      { waveId, context: "network-pending-entries", viewer: viewer.key },
    ],
    queryFn: ({ signal }) =>
      commonApiFetch<PendingSnapshot>({
        endpoint: `v2/waves/${encodeURIComponent(waveId)}/pending-entries`,
        signal,
        cache: "no-store",
        errorMode: "structured",
      }),
    enabled: active,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    meta: { sitePreview: true },
    // Moderation can remove a preview even when the head does not move.
    refetchInterval: ({ state }) => {
      const entries = state.status === "success" ? state.data?.data : undefined;
      return Array.isArray(entries) && entries.length > 0 ? 10_000 : false;
    },
    refetchIntervalInBackground: false,
  });
  // No stale data after an access change, including a rejected refresh.
  if (!active || !query.isSuccess || query.isPlaceholderData) return empty;
  const rows = pendingEntries(query.data, waveId, competitionId, listed);
  const reconcile =
    chat && listed ? (
      <ReconcileChat
        key={JSON.stringify([waveId, viewer.key])}
        waveId={waveId}
        snapshot={query.data}
        listed={listed}
      />
    ) : null;
  const label = t(locale, "chainIdentity.waves.entries.pending", {
    count: formatInteger(locale, rows.length),
  });
  return (
    <>
      {reconcile}
      {rows.length === 0 ? (
        empty
      ) : (
        <section
          aria-label={label}
          tabIndex={0}
          className="tw-mx-2 tw-my-2 tw-max-h-64 tw-shrink-0 tw-space-y-2 tw-overflow-y-auto tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-3 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-iron-200"
        >
          <h3 className="tw-m-0 tw-text-sm tw-font-semibold tw-text-iron-300">
            {label}
          </h3>
          {rows.map((row) => {
            const src = imageFor(row.image_url);
            const date = new Date(row.created_at);
            return (
              <article
                key={row.chain_id.toLowerCase()}
                className="tw-flex tw-min-w-0 tw-items-start tw-gap-3"
              >
                {src && (
                  <Image
                    src={src}
                    unoptimized
                    width={72}
                    height={72}
                    className="tw-size-[72px] tw-shrink-0 tw-rounded-lg tw-object-contain"
                    alt={
                      row.title
                        ? ""
                        : t(locale, "chainIdentity.waves.entries.image")
                    }
                  />
                )}
                <div className="tw-min-w-0 tw-break-words">
                  <p className="tw-m-0 tw-text-xs tw-text-iron-400">
                    {row.author_handle && (
                      <bdi className="tw-mr-2 tw-font-semibold tw-text-iron-200">
                        {row.author_handle}
                      </bdi>
                    )}
                    <time dateTime={date.toISOString()}>
                      {formatDate(locale, date, {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </time>
                  </p>
                  {query.fetchStatus !== "paused" &&
                    Number.isSafeInteger(row.rating) &&
                    Number.isSafeInteger(row.real_time_rating) && (
                      <p className="tw-m-0 tw-mt-1 tw-text-xs tw-tabular-nums tw-text-iron-200">
                        {t(locale, "chainIdentity.waves.entries.weights", {
                          score: formatInteger(locale, row.rating),
                          weight: formatInteger(locale, row.real_time_rating),
                          block: formatInteger(locale, query.data.height),
                        })}
                      </p>
                    )}
                  {row.title && (
                    <p className="tw-m-0 tw-mt-1 tw-text-sm tw-font-semibold tw-text-iron-50">
                      {row.title}
                    </p>
                  )}
                  {row.text && (
                    <p className="tw-m-0 tw-mt-1 tw-whitespace-pre-wrap tw-text-sm tw-text-iron-200">
                      {row.text}
                    </p>
                  )}
                  {!row.title && !row.text && !src && (
                    <span className="tw-text-sm tw-text-iron-300">
                      {t(locale, "chainIdentity.waves.entries.review")}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}
