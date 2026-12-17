"use client";

import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ApiCompletedWaveSiteStateEnum as State } from "@/generated/models/ApiCompletedWave";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { useWaveDiscoveryViewer } from "@/hooks/useWaveDiscoveryViewer";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { readWaveRevision } from "@/lib/chain-waves/completedWave";
import { formatInteger } from "@/i18n/format";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

interface Props {
  readonly waveId: string;
  readonly chainId: string;
  readonly missing?: boolean;
  readonly fallback?: ReactNode;
  readonly refresh: () => Promise<unknown>;
}

export default function CompletedWaveNotice({
  waveId,
  chainId,
  missing = false,
  fallback = null,
  refresh,
}: Props) {
  const viewer = useWaveDiscoveryViewer();
  const active = useChainWavesActive() && viewer.enabled;
  const locale = useBrowserLocale();
  const query = useQuery({
    queryKey: [
      QueryKey.DROP,
      "chain-wave-revision",
      waveId,
      chainId,
      viewer.key,
    ],
    queryFn: ({ signal }) => readWaveRevision(waveId, chainId, signal),
    enabled: active,
    retry: false,
    staleTime: 0,
    gcTime: 0,
    meta: { sitePreview: true },
    // Publication can change without the network producing another block.
    refetchInterval: ({ state }) =>
      state.status === "success" &&
      state.data &&
      state.data.state !== State.Current
        ? 10_000
        : false,
    refetchIntervalInBackground: false,
  });
  const data =
    active && query.isSuccess && !query.isPlaceholderData ? query.data : null;
  const previous = useRef<typeof data>(null);
  useEffect(() => {
    if (!data) return;
    const before = previous.current;
    previous.current = data;
    if (
      data.state === State.Current &&
      (missing ||
        (before &&
          (before.state !== State.Current || before.version !== data.version)))
    ) {
      void refresh();
    }
  }, [data, missing, refresh]);
  const show = data?.state === (missing ? State.Creating : State.Updating);
  const label = missing
    ? "chainIdentity.waves.revision.new"
    : "chainIdentity.waves.revision.changed";
  return (
    <>
      <div
        className={
          show
            ? "tw-mx-2 tw-my-2 tw-break-words tw-rounded-xl tw-border tw-border-solid tw-border-iron-700 tw-bg-iron-950 tw-p-4 tw-text-sm tw-text-iron-200 sm:tw-mx-4"
            : "tw-sr-only"
        }
      >
        <div role="status">
          {show && (
            <>
              {(data.name ?? data.picture) && (
                <div className="tw-mb-2 tw-flex tw-items-center tw-gap-3">
                  {data.picture && (
                    <Image
                      src={data.picture}
                      unoptimized
                      width={44}
                      height={44}
                      className="tw-size-11 tw-shrink-0 tw-rounded-lg tw-object-cover"
                      alt={
                        data.name
                          ? ""
                          : t(locale, "chainIdentity.waves.revision.picture")
                      }
                    />
                  )}
                  {data.name && (
                    <bdi className="tw-min-w-0 tw-break-words tw-font-semibold tw-text-iron-50">
                      {data.name}
                    </bdi>
                  )}
                </div>
              )}
              {t(locale, label, {
                version: formatInteger(locale, data.version),
                height: formatInteger(locale, data.height),
              })}
            </>
          )}
        </div>
        {show && missing && (
          <bdi className="tw-mt-2 tw-block tw-break-all tw-font-mono tw-text-xs">
            {chainId}
          </bdi>
        )}
      </div>
      {!show && fallback}
    </>
  );
}
