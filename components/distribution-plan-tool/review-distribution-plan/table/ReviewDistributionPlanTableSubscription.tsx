"use client";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/distribution-plan-actions";
import { ApiDropForgeJobStatusEnum as JobStatus } from "@/generated/models/ApiDropForgeJob";
import { useContext, useState } from "react";
import type { AllowlistDescription } from "@/components/allowlist-tool/allowlist-tool.types";
import { AuthContext } from "@/components/auth/Auth";
import Button from "@/components/utils/button/Button";
import DropActionTooltip from "@/components/waves/drops/DropActionTooltip";
import { DistributionPlanToolContext } from "@/components/distribution-plan-tool/DistributionPlanToolContext";
import { MEMES_CONTRACT } from "@/constants/constants";
import { useSeizeSettings } from "@/contexts/SeizeSettingsContext";
import { buildCsv } from "@/helpers/csv-export.helpers";
import { commonApiFetch } from "@/services/api/common-api";
import { useEmmaPreparationMode } from "@/hooks/useEmmaPreparationMode";
import { ApiDropForgePreparationModeEnum as PreparationMode } from "@/generated/models/ApiDropForgePreparation";
import { useDropForgeProcess } from "@/hooks/useDropForgeProcess";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import { getToastErrorDetails } from "@/helpers/toast.helpers";
import {
  forgeProcessInputsMatch,
  getForgePhaseIds,
} from "@/services/api/drop-forge-process-inputs";
import { forgeList } from "@/services/api/drop-forge-api";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { PUBLIC_SUBSCRIPTIONS_PHASE_ID } from "./constants";
import {
  ReviewDistributionPlanTableItemType,
  type ReviewDistributionPlanTableItem,
} from "./ReviewDistributionPlanTable.types";
import { isSubscriptionsAdmin } from "./ReviewDistributionPlanTableSubscription.utils";
type SubscriptionLinksProps = Readonly<{
  plan: AllowlistDescription;
  phase: ReviewDistributionPlanTableItem;
}>;

function SubscriptionDownloadButton({
  label,
  downloading,
  onDownload,
}: Readonly<{
  label?: string;
  downloading: boolean;
  onDownload: () => Promise<void>;
}>) {
  const locale = useBrowserLocale();
  const tooltip = t(locale, "dropForge.download");

  return (
    <DropActionTooltip content={tooltip} disabled={downloading}>
      <Button
        variant="action"
        size="xs"
        className="tw-w-8 !tw-px-0"
        loading={downloading}
        hideChildrenWhenLoading
        aria-label={label ?? tooltip}
        onClick={() => void onDownload()}
      >
        <ArrowDownTrayIcon className="tw-size-4" aria-hidden="true" />
      </Button>
    </DropActionTooltip>
  );
}

export function SubscriptionLinks({
  plan,
  phase,
  showManual = false,
}: SubscriptionLinksProps & Readonly<{ showManual?: boolean }>) {
  const { connectedProfile } = useContext(AuthContext);
  const { confirmedTokenId } = useContext(DistributionPlanToolContext);
  const { seizeSettings } = useSeizeSettings();
  const canPrepare =
    isSubscriptionsAdmin(
      connectedProfile,
      seizeSettings.distribution_admin_wallets
    ) && phase.type === ReviewDistributionPlanTableItemType.PHASE;
  const preparation = useEmmaPreparationMode(
    MEMES_CONTRACT,
    confirmedTokenId,
    plan.id,
    canPrepare
  );
  if (
    !canPrepare ||
    !confirmedTokenId ||
    preparation.mode === undefined ||
    (preparation.mode === PreparationMode.Unstarted && !showManual)
  )
    return null;
  return preparation.mode === PreparationMode.Background ? (
    <PreparedSubscriptionLinks plan={plan} phase={phase} />
  ) : (
    <ManualSubscriptionLinks
      plan={plan}
      phase={phase}
      tokenId={confirmedTokenId}
      onDownload={preparation.refresh}
    />
  );
}

function PreparedSubscriptionLinks({ plan, phase }: SubscriptionLinksProps) {
  const { setToast } = useContext(AuthContext);
  const { confirmedTokenId, phases } = useContext(DistributionPlanToolContext);
  const locale = useBrowserLocale();
  const operation = useDropForgeProcess(
    MEMES_CONTRACT,
    Number(confirmedTokenId),
    plan.id
  );
  const [downloading, setDownloading] = useState(false);
  const isPublic = phase.phaseId === PUBLIC_SUBSCRIPTIONS_PHASE_ID;
  const phaseIds = getForgePhaseIds(phases);
  const completed =
    operation.data?.status === JobStatus.Completed &&
    forgeProcessInputsMatch(operation.data, phaseIds);
  async function download() {
    const job = operation.data;
    if (
      job?.status !== JobStatus.Completed ||
      !forgeProcessInputsMatch(job, phaseIds) ||
      downloading
    )
      return;
    setDownloading(true);
    try {
      const lists: Array<
        "airdrops" | "airdrops_unconsolidated" | "allowlists"
      > = isPublic
        ? ["airdrops"]
        : ["airdrops", "airdrops_unconsolidated", "allowlists"];
      const savedLists = await Promise.all(
        lists.map(async (list) => ({
          list,
          rows: await forgeList(job.id, isPublic ? "public" : phase.id, list),
        }))
      );
      savedLists.forEach(({ list, rows }) =>
        downloadCsv(phase.name, list, rows)
      );
    } catch (error) {
      setToast({
        type: "error",
        message:
          getToastErrorDetails(error) ?? t(locale, "dropForge.downloadError"),
      });
    } finally {
      setDownloading(false);
    }
  }
  if (!completed) return null;

  return (
    <SubscriptionDownloadButton
      downloading={downloading}
      onDownload={download}
    />
  );
}
interface WalletResult {
  wallet: string;
  amount: number;
}

interface SubscriptionResult {
  airdrops: WalletResult[];
  airdrops_unconsolidated: WalletResult[];
  allowlists: WalletResult[];
}

function ManualSubscriptionLinks({
  plan,
  phase,
  tokenId,
  onDownload,
}: SubscriptionLinksProps &
  Readonly<{
    tokenId: string;
    onDownload: () => Promise<void>;
  }>) {
  const uiLocale = useBrowserLocale();

  const { setToast } = useContext(AuthContext);
  const [downloading, setDownloading] = useState(false);
  const isPublic = phase.phaseId === PUBLIC_SUBSCRIPTIONS_PHASE_ID;
  const label = isPublic
    ? t(uiLocale, "distributionPlanActions.publicSubscriptions")
    : t(uiLocale, "distributionPlanActions.subscriptionLists");
  const contract = MEMES_CONTRACT;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const downloadResponse = await download(
        contract,
        tokenId,
        plan.id,
        isPublic ? "public" : phase.id,
        isPublic ? "public" : phase.name,
        uiLocale
      );
      setToast({
        type: downloadResponse.success ? "success" : "error",
        title: downloadResponse.success
          ? t(uiLocale, "dropForge.downloadReadyStatus")
          : t(uiLocale, "dropForge.downloadSubscriptionsError"),
        description: downloadResponse.success
          ? downloadResponse.message
          : t(uiLocale, "dropForge.pleaseTryAgainDownload"),
        details: downloadResponse.success
          ? undefined
          : downloadResponse.message,
      });
    } catch (error) {
      console.error("Download failed", error);
      setToast({
        type: "error",
        title: t(uiLocale, "dropForge.downloadSubscriptionsError"),
        description: t(uiLocale, "dropForge.pleaseTryAgainDownload"),
        details: getToastErrorDetails(error),
      });
    } finally {
      await onDownload();
      setDownloading(false);
    }
  };

  return (
    <SubscriptionDownloadButton
      label={label}
      downloading={downloading}
      onDownload={handleDownload}
    />
  );
}

const download = async (
  contract: string,
  tokenId: string,
  planId: string,
  phaseId: string,
  phaseName: string,
  locale: SupportedLocale
) => {
  return await commonApiFetch<SubscriptionResult>({
    endpoint: `subscriptions/allowlists/${contract}/${tokenId}/${planId}/${phaseId}`,
  })
    .then((response) => {
      processResults(phaseName, response);
      return {
        success: true,
        message: t(locale, "distributionPlanActions.listsDownloaded"),
      };
    })
    .catch((error) => {
      return {
        success: false,
        message:
          getToastErrorDetails(error) ??
          t(locale, "distributionPlanActions.downloadFailed"),
      };
    });
};

const processResults = (phaseName: string, results: SubscriptionResult) => {
  if (phaseName === "public") {
    downloadCsv(phaseName, "airdrops", results.airdrops);
  } else {
    downloadCsv(phaseName, "airdrops", results.airdrops);
    downloadCsv(
      phaseName,
      "airdrops_unconsolidated",
      results.airdrops_unconsolidated
    );
    downloadCsv(phaseName, "allowlists", results.allowlists);
  }
};

function downloadCsv(
  phase: string,
  list: string,
  rows: Array<{ wallet: string; amount: number }>
) {
  const csv = buildCsv([
    ["address", "value"],
    ...rows.map(({ wallet, amount }) => [wallet, amount]),
  ]);
  const url = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8;" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${phase.replaceAll(" ", "_").toLowerCase()}_${list}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
