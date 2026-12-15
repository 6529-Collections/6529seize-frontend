"use client";

import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/components/auth/authContext";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import IdentityMoveCallout from "@/components/identity-move/IdentityMoveCallout";
import { QueryKey } from "@/components/react-query-wrapper/ReactQueryWrapper";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ApiXTdhStats } from "@/generated/models/ApiXTdhStats";
import { amIUser } from "@/helpers/Helpers";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/xtdh-record";
import { commonApiFetch } from "@/services/api/common-api";

import XtdhRecordDownload from "./XtdhRecordDownload";

/** Whether an identity has any xTDH to keep a record of. */
function hasXtdhRecord(stats: ApiXTdhStats): boolean {
  return [
    stats.xtdh,
    stats.generated_total,
    stats.outgoing_total,
    stats.incoming_total,
  ].some((value) => Number.isFinite(value) && value > 0);
}

/**
 * On your own identity page: xTDH is being retired, with a button to
 * download your xTDH record. It shows only once your xTDH stats load and hold
 * any xTDH, so it leaves by itself when the xTDH API does.
 */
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

  const { data: stats, isError } = useQuery({
    queryKey: [QueryKey.IDENTITY_TDH_STATS, identity?.toLowerCase()],
    queryFn: () =>
      commonApiFetch<ApiXTdhStats>({
        endpoint: `xtdh/stats/${encodeURIComponent(identity ?? "")}`,
      }),
    enabled: isMyProfile && identity !== null,
    staleTime: 5 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });

  // isError too: a failed refetch keeps the last stats, and once xTDH reads
  // stop answering the download would fail.
  if (
    !isMyProfile ||
    identity === null ||
    isError ||
    !stats ||
    !hasXtdhRecord(stats)
  ) {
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
