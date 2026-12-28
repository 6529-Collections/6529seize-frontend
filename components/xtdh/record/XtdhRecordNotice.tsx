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
import useCapacitor from "@/hooks/useCapacitor";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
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
  const { isCapacitor } = useCapacitor();
  const mobileViewport = useIsMobileLayoutViewport();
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

  if (isCapacitor || mobileViewport) {
    return (
      <section
        aria-label={t(locale, "xtdh.record.label")}
        data-testid="xtdh-record-notice"
        className={`tailwind-scope tw-rounded-xl tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-p-[13px] tw-text-[13px] tw-leading-[21px] tw-text-iron-400 [overflow-wrap:anywhere] ${className}`}
      >
        <div className="tw-flex tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-font-medium tw-text-iron-50">
          <span>{t(locale, "xtdh.record.text")}</span>
          <XtdhRecordDownload
            identity={identity}
            primaryAddress={primaryAddress}
            compact
          />
        </div>
        <p className="tw-m-0">{t(locale, "xtdh.record.detail")}</p>
      </section>
    );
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
