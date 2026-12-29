"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/auth/authContext";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import IdentityMoveCallout from "@/components/identity-move/IdentityMoveCallout";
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
    <IdentityMoveCallout
      label={t(locale, "xtdh.record.label")}
      text={t(locale, "xtdh.record.text")}
      detail={t(locale, "xtdh.record.detail")}
      testId="xtdh-record-notice"
      className={className}
    >
      <XtdhRecordDownload identity={identity} primaryAddress={primaryAddress} />
    </IdentityMoveCallout>
  );
}
