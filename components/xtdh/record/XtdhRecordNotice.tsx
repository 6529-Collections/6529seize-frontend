"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/auth/authContext";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiXTdhGrantsPage } from "@/generated/models/ApiXTdhGrantsPage";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import { amIUser } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/xtdh-record";
import { commonApiFetch } from "@/services/api/common-api";

import XtdhRecordDownload from "./XtdhRecordDownload";

async function hasXtdhRecord(identity: string): Promise<boolean> {
  const stats = await commonApiFetch<ApiXTdhStats>({
    endpoint: `xtdh/stats/${encodeURIComponent(identity)}`,
  });
  if (
    [
      stats.xtdh,
      stats.generated_total,
      stats.outgoing_total,
      stats.incoming_total,
      stats.outgoing_collections_count,
      stats.outgoing_tokens_count,
    ].some((value) => Number.isFinite(value) && value > 0)
  ) {
    return true;
  }
  // A grant can end before its first daily calculation.
  const grants = await commonApiFetch<ApiXTdhGrantsPage>({
    endpoint: "xtdh/grants",
    params: { grantor: identity, page: "1", page_size: "1" },
  });
  return grants.count > 0;
}

export default function XtdhRecordNotice({
  profile,
  className = "",
}: {
  readonly profile: ApiIdentity;
  readonly className?: string;
}) {
  const locale = useBrowserLocale();
  const hasHydrated = useHasHydrated();
  const { address } = useSeizeConnectContext();
  const { connectedProfile, activeProfileProxy } = useAuth();

  const isMyProfile =
    hasHydrated &&
    !activeProfileProxy &&
    amIUser({
      profile,
      address,
      connectedHandle: connectedProfile?.handle ?? undefined,
    });
  const primaryAddress = connectedProfile?.primary_wallet ?? address ?? "";
  const identity = connectedProfile?.handle ?? (primaryAddress || null);

  const { data: hasRecord, isError } = useQuery({
    queryKey: [
      QueryKey.IDENTITY_TDH_STATS,
      identity?.toLowerCase(),
      "hasXtdhRecord",
    ],
    queryFn: () => hasXtdhRecord(identity ?? ""),
    enabled: isMyProfile && identity !== null,
    staleTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // isError too: a failed refetch keeps the last stats, and once xTDH reads
  // stop answering the download would fail.
  if (!isMyProfile || identity === null || isError || !hasRecord) {
    return null;
  }

  return (
    <section
      aria-label={t(locale, "xtdh.record.label")}
      data-testid="xtdh-record-notice"
      className={`tailwind-scope tw-grid tw-grid-cols-1 tw-items-center tw-gap-x-6 tw-gap-y-3 tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-px-4 tw-py-3 sm:tw-grid-cols-[minmax(0,1fr)_auto] ${className}`.trim()}
    >
      <div className="tw-min-w-0 [overflow-wrap:anywhere]">
        <p className="tw-m-0 tw-text-sm tw-font-medium tw-text-iron-200">
          {t(locale, "xtdh.record.text")}
        </p>
        <p className="tw-m-0 tw-mt-0.5 tw-text-[13px] tw-leading-[18px] tw-text-iron-400">
          {t(locale, "xtdh.record.detail")}
        </p>
      </div>
      <XtdhRecordDownload identity={identity} primaryAddress={primaryAddress} />
    </section>
  );
}
