"use client";
import type { SupportedLocale } from "@/i18n/locales";
import { formatDate, formatInteger, selectPluralCategory } from "@/i18n/format";
import "@/i18n/namespaces/distribution-plan-actions";
import { t } from "@/i18n/messages";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import "@/i18n/namespaces/emma";

import type { DistributionPlanTokenPoolDownload } from "@/components/allowlist-tool/allowlist-tool.types";
import {
  DistributionPlanTokenPoolDownloadStage,
  DistributionPlanTokenPoolDownloadStatus,
} from "@/components/allowlist-tool/allowlist-tool.types";
import AllowlistToolLoader, {
  AllowlistToolLoaderSize,
} from "@/components/allowlist-tool/common/AllowlistToolLoader";
import DistributionPlanTableRowWrapper from "@/components/distribution-plan-tool/common/DistributionPlanTableRowWrapper";
import DistributionPlanDeleteOperationButton from "@/components/distribution-plan-tool/common/DistributionPlanDeleteOperationButton";
import { truncateTextMiddle } from "@/helpers/AllowlistToolHelpers";
import { TOOLTIP_STYLES } from "@/helpers/tooltip.helpers";
import { useState } from "react";
import { Tooltip } from "react-tooltip";
import { useCopyToClipboard } from "react-use";
import type { CreateSnapshotSnapshot } from "../CreateSnapshots";
import CreateSnapshotTableRowDownload from "./CreateSnapshotTableRowDownload";
import CreateSnapshotTableRowRetry from "./CreateSnapshotTableRowRetry";

type CopyableField = "contract" | "blockNo" | "consolidatedBlockNo" | null;
type ExecutionPath = "FAST" | "SLOW";

const truncateMessage = (message: string, max = 110): string =>
  message.length > max ? `${message.slice(0, max - 3)}...` : message;

const getStatusLabel = (
  locale: SupportedLocale,
  download: DistributionPlanTokenPoolDownload | null
): string => {
  if (!download) {
    return t(locale, "distributionPlanActions.starting");
  }
  if (download.status === DistributionPlanTokenPoolDownloadStatus.COMPLETED) {
    return t(locale, "distributionPlanActions.completed");
  }
  if (download.stale) {
    return t(locale, "distributionPlanActions.stalled");
  }
  if (download.rawStatus === DistributionPlanTokenPoolDownloadStatus.FAILED) {
    return t(locale, "distributionPlanActions.failed");
  }
  if (
    download.failureCount > 0 &&
    [
      DistributionPlanTokenPoolDownloadStatus.PENDING,
      DistributionPlanTokenPoolDownloadStatus.CLAIMED,
    ].includes(download.rawStatus)
  ) {
    return t(locale, "distributionPlanActions.retrying");
  }
  if (download.rawStatus === DistributionPlanTokenPoolDownloadStatus.CLAIMED) {
    return t(locale, "common.processing");
  }
  return t(locale, "distributionPlanActions.queued");
};

const getStatusClasses = (
  download: DistributionPlanTokenPoolDownload | null
): string => {
  if (!download) {
    return "tw-bg-primary-400/10 tw-text-primary-300";
  }
  if (download.status === DistributionPlanTokenPoolDownloadStatus.COMPLETED) {
    return "tw-bg-[#EAFAE4]/10 tw-text-success";
  }
  if (
    download.stale ||
    download.rawStatus === DistributionPlanTokenPoolDownloadStatus.FAILED
  ) {
    return "tw-bg-[#312524] tw-text-[#FF6A55]";
  }
  if (download.failureCount > 0) {
    return "tw-bg-[#4C3A19] tw-text-[#F5C66D]";
  }
  return "tw-bg-primary-400/10 tw-text-primary-300";
};

const getStageLabel = (
  locale: SupportedLocale,
  download: DistributionPlanTokenPoolDownload | null
): string => {
  if (!download) {
    return t(locale, "distributionPlanActions.waitingStatus");
  }
  switch (download.stage) {
    case undefined:
      if (
        download.rawStatus === DistributionPlanTokenPoolDownloadStatus.CLAIMED
      ) {
        return t(locale, "distributionPlanActions.processingJob");
      }
      if (
        download.rawStatus === DistributionPlanTokenPoolDownloadStatus.PENDING
      ) {
        return t(locale, "distributionPlanActions.queuedJob");
      }
      return t(locale, "distributionPlanActions.noStage");
    case DistributionPlanTokenPoolDownloadStage.PREPARING:
      return t(locale, "distributionPlanActions.preparingJob");
    case DistributionPlanTokenPoolDownloadStage.REQUEUED:
      return t(locale, "distributionPlanActions.requeuedJob");
    case DistributionPlanTokenPoolDownloadStage.CLAIMED:
      return t(locale, "distributionPlanActions.claimedJob");
    case DistributionPlanTokenPoolDownloadStage.CHECKING_ALCHEMY:
      return t(locale, "distributionPlanActions.checkingArchive");
    case DistributionPlanTokenPoolDownloadStage.INDEXING_SINGLE:
      return t(locale, "distributionPlanActions.indexingSingle");
    case DistributionPlanTokenPoolDownloadStage.INDEXING_BATCH:
      return t(locale, "distributionPlanActions.indexingBatch");
    case DistributionPlanTokenPoolDownloadStage.BUILDING_TOKEN_OWNERS:
      return t(locale, "distributionPlanActions.buildingState");
    case DistributionPlanTokenPoolDownloadStage.PERSISTING_RESULTS:
      return t(locale, "distributionPlanActions.savingResults");
    case DistributionPlanTokenPoolDownloadStage.COMPLETED:
      return t(locale, "distributionPlanActions.snapshotReady");
    case DistributionPlanTokenPoolDownloadStage.FAILED:
      return t(locale, "distributionPlanActions.snapshotFailed");
  }
};

const getProgressNumber = (
  download: DistributionPlanTokenPoolDownload | null,
  key: string
): number | null => {
  if (!download?.progress) {
    return null;
  }
  const value = download.progress[key];
  return typeof value === "number" ? value : null;
};

const getExecutionPath = (
  download: DistributionPlanTokenPoolDownload | null
): ExecutionPath | null => {
  if (!download?.progress) {
    return null;
  }
  const value = download.progress["executionPath"];
  if (value === "FAST" || value === "SLOW") {
    return value;
  }
  return null;
};

const getExecutionPathLabel = (
  locale: SupportedLocale,
  executionPath: ExecutionPath | null
): string | null => {
  if (executionPath === "FAST") {
    return t(locale, "distributionPlanActions.fastPath");
  }
  if (executionPath === "SLOW") {
    return t(locale, "distributionPlanActions.slowPath");
  }
  return null;
};

const getExecutionPathClasses = (
  executionPath: ExecutionPath | null
): string => {
  if (executionPath === "FAST") {
    return "tw-bg-[#203425] tw-text-[#8CE8A4]";
  }
  if (executionPath === "SLOW") {
    return "tw-bg-[#332819] tw-text-[#F5C66D]";
  }
  return "";
};

const getProgressSummary = (
  locale: SupportedLocale,
  download: DistributionPlanTokenPoolDownload | null
): string => {
  if (!download) {
    return t(locale, "distributionPlanActions.waitingJob");
  }
  const currentBlockNo = getProgressNumber(download, "currentBlockNo");
  const targetBlockNo = getProgressNumber(download, "targetBlockNo");
  if (currentBlockNo !== null && targetBlockNo !== null) {
    return t(locale, "distributionPlanActions.blockProgress", {
      current: formatInteger(locale, currentBlockNo),
      target: formatInteger(locale, targetBlockNo),
    });
  }
  if (currentBlockNo !== null) {
    return t(locale, "distributionPlanActions.currentBlock", {
      current: formatInteger(locale, currentBlockNo),
    });
  }
  const latestFetchedBlockNo = getProgressNumber(
    download,
    "latestFetchedBlockNo"
  );
  if (latestFetchedBlockNo !== null && targetBlockNo !== null) {
    return t(locale, "distributionPlanActions.indexedProgress", {
      current: formatInteger(locale, latestFetchedBlockNo),
      target: formatInteger(locale, targetBlockNo),
    });
  }
  const tokenOwnershipsCount = getProgressNumber(
    download,
    "tokenOwnershipsCount"
  );
  if (tokenOwnershipsCount !== null) {
    return t(
      locale,
      selectPluralCategory(locale, tokenOwnershipsCount) === "one"
        ? "distributionPlanActions.preparedTokensOne"
        : "distributionPlanActions.preparedTokensOther",
      { count: formatInteger(locale, tokenOwnershipsCount) }
    );
  }
  const transfersPersisted = getProgressNumber(download, "transfersPersisted");
  if (transfersPersisted !== null) {
    return t(
      locale,
      selectPluralCategory(locale, transfersPersisted) === "one"
        ? "distributionPlanActions.savedTransfersOne"
        : "distributionPlanActions.savedTransfersOther",
      { count: formatInteger(locale, transfersPersisted) }
    );
  }
  const blockNo = getProgressNumber(download, "blockNo");
  if (blockNo !== null) {
    return t(locale, "distributionPlanActions.targetBlock", {
      target: formatInteger(locale, blockNo),
    });
  }
  if (download.status === DistributionPlanTokenPoolDownloadStatus.COMPLETED) {
    return t(locale, "distributionPlanActions.holdersReady");
  }
  if (download.retryable) {
    return t(locale, "distributionPlanActions.retryOrRemove");
  }
  return t(locale, "distributionPlanActions.progressSoon");
};

const getReferenceTime = (
  download: DistributionPlanTokenPoolDownload | null
): number | null =>
  download?.lastHeartbeatAt ??
  download?.updatedAt ??
  download?.claimedAt ??
  download?.createdAt ??
  null;

const getActivitySummary = (
  locale: SupportedLocale,
  download: DistributionPlanTokenPoolDownload | null
): string | null => {
  if (!download) {
    return null;
  }
  const pieces: string[] = [];
  const referenceTime = getReferenceTime(download);
  if (referenceTime !== null) {
    pieces.push(
      t(locale, "distributionPlanActions.updated", {
        time: formatActivityTime(locale, referenceTime),
      })
    );
  }
  if (download.attemptCount > 0) {
    pieces.push(
      t(locale, "distributionPlanActions.attempt", {
        count: formatInteger(locale, download.attemptCount),
      })
    );
  }
  if (download.failureCount > 0) {
    pieces.push(
      t(locale, "distributionPlanActions.failureCount", {
        count: formatInteger(locale, download.failureCount),
      })
    );
  }
  return pieces.length ? pieces.join(" • ") : null;
};

const getCurrentIssue = (
  download: DistributionPlanTokenPoolDownload | null
): string | null => {
  if (!download?.errorReason) {
    return null;
  }
  if (
    download.retryable ||
    download.rawStatus === DistributionPlanTokenPoolDownloadStatus.FAILED
  ) {
    return truncateMessage(download.errorReason);
  }
  return null;
};

const getPreviousFailure = (
  locale: SupportedLocale,
  download: DistributionPlanTokenPoolDownload | null
): string | null => {
  if (
    !download ||
    download.failureCount < 1 ||
    typeof download.lastFailureReason !== "string" ||
    download.lastFailureReason.length === 0
  ) {
    return null;
  }
  const reason = truncateMessage(download.lastFailureReason);
  return download.lastFailureAt === undefined
    ? t(locale, "distributionPlanActions.previousFailure", { reason })
    : t(locale, "distributionPlanActions.previousFailureAt", {
        time: formatActivityTime(locale, download.lastFailureAt),
        reason,
      });
};

const formatActivityTime = (
  locale: SupportedLocale,
  timestamp: number
): string =>
  formatDate(locale, timestamp, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function CopyableValue({
  displayValue,
  label,
  copied,
  onCopy,
}: Readonly<{
  displayValue: string;
  label: string;
  copied: boolean;
  onCopy: () => void;
}>) {
  const locale = useBrowserLocale();
  return (
    <button
      type="button"
      aria-label={t(
        locale,
        copied
          ? "distributionPlanActions.fieldCopied"
          : "distributionPlanActions.copyField",
        { label }
      )}
      onClick={onCopy}
      className="tw-group tw-inline-flex tw-min-h-8 tw-items-center tw-rounded-md tw-border-0 tw-bg-transparent tw-p-0 tw-text-sm tw-font-normal tw-text-iron-300 tw-transition-colors tw-duration-200 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-offset-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-white"
    >
      <span className={copied ? "tw-text-primary-400" : undefined}>
        {displayValue}
      </span>
      <svg
        aria-hidden="true"
        className="tw-ml-2 tw-size-5 tw-text-iron-400 tw-transition-colors tw-duration-200 desktop-hover:group-hover:tw-text-white"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M5 15C4.06812 15 3.60218 15 3.23463 14.8478C2.74458 14.6448 2.35523 14.2554 2.15224 13.7654C2 13.3978 2 12.9319 2 12V5.2C2 4.0799 2 3.51984 2.21799 3.09202C2.40973 2.71569 2.71569 2.40973 3.09202 2.21799C3.51984 2 4.0799 2 5.2 2H12C12.9319 2 13.3978 2 13.7654 2.15224C14.2554 2.35523 14.6448 2.74458 14.8478 3.23463C15 3.60218 15 4.06812 15 5M12.2 22H18.8C19.9201 22 20.4802 22 20.908 21.782C21.2843 21.5903 21.5903 21.2843 21.782 20.908C22 20.4802 22 19.9201 22 18.8V12.2C22 11.0799 22 10.5198 21.782 10.092C21.5903 9.71569 21.2843 9.40973 20.908 9.21799C20.4802 9 19.9201 9 18.8 9H12.2C11.0799 9 10.5198 9 10.092 9.21799C9.71569 9.40973 9.40973 9.71569 9.21799 10.092C9 10.5198 9 11.0799 9 12.2V18.8C9 19.9201 9 20.4802 9.21799 20.908C9.40973 21.2843 9.71569 21.5903 10.092 21.782C10.5198 22 11.0799 22 12.2 22Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}

export default function CreateSnapshotTableRow({
  snapshot,
  refreshDownloads,
}: {
  snapshot: CreateSnapshotSnapshot;
  refreshDownloads: () => Promise<void>;
}) {
  const locale = useBrowserLocale();

  const [_, copyToClipboard] = useCopyToClipboard();
  const download = snapshot.download;
  const [copiedField, setCopiedField] = useState<CopyableField>(null);

  let contractText = "";
  if (copiedField === "contract") {
    contractText = t(locale, "common.copied");
  } else if (snapshot.contract !== null) {
    contractText = truncateTextMiddle(snapshot.contract, 11);
  }
  const blockNo = snapshot.blockNo?.toString() ?? "";
  const blockNoText =
    copiedField === "blockNo" ? t(locale, "common.copied") : blockNo;
  const consolidatedBlockNo = snapshot.consolidateBlockNo?.toString() ?? "";
  const haveConsolidatedBlockNo = consolidatedBlockNo.length > 0;
  const consolidatedBlockNoText =
    copiedField === "consolidatedBlockNo"
      ? t(locale, "common.copied")
      : consolidatedBlockNo;
  const tokenIdsTooltip =
    snapshot.tokenIds ?? t(locale, "distributionPlanActions.allTokens");
  let tokenIdsTruncated = tokenIdsTooltip;
  if (snapshot.tokenIds !== null) {
    tokenIdsTruncated =
      snapshot.tokenIds.length > 20
        ? truncateTextMiddle(snapshot.tokenIds, 20)
        : snapshot.tokenIds;
  }

  const setCopied = (field: Exclude<CopyableField, null>) => {
    setCopiedField(field);
    globalThis.setTimeout(() => {
      setCopiedField((currentField) =>
        currentField === field ? null : currentField
      );
    }, 3000);
  };

  const copyContract = () => {
    if (snapshot.contract === null) {
      return;
    }
    copyToClipboard(snapshot.contract);
    setCopied("contract");
  };

  const copyBlockNumber = () => {
    if (blockNo.length === 0) {
      return;
    }
    copyToClipboard(blockNo);
    setCopied("blockNo");
  };

  const copyConsolidatedBlockNumber = () => {
    if (!haveConsolidatedBlockNo) {
      return;
    }
    copyToClipboard(consolidatedBlockNo);
    setCopied("consolidatedBlockNo");
  };

  const isCompleted =
    download?.status === DistributionPlanTokenPoolDownloadStatus.COMPLETED;
  const showSpinner =
    !download ||
    (!download.stale &&
      [
        DistributionPlanTokenPoolDownloadStatus.PENDING,
        DistributionPlanTokenPoolDownloadStatus.CLAIMED,
      ].includes(download.rawStatus));
  const currentIssue = getCurrentIssue(download);
  const previousFailure = getPreviousFailure(locale, download);
  const activitySummary = getActivitySummary(locale, download);
  const executionPath = getExecutionPath(download);
  const executionPathLabel = getExecutionPathLabel(locale, executionPath);

  return (
    <DistributionPlanTableRowWrapper>
      <td className="tw-whitespace-nowrap tw-py-4 tw-pl-4 tw-pr-3 tw-text-sm tw-font-medium tw-text-white sm:tw-pl-6">
        {snapshot.name}
      </td>
      <td className="tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        <div className="tw-flex tw-min-w-[15rem] tw-flex-col tw-gap-y-1.5">
          <div className="tw-flex tw-items-center tw-gap-x-2">
            {showSpinner && (
              <AllowlistToolLoader size={AllowlistToolLoaderSize.SMALL} />
            )}
            <span
              className={`tw-inline-flex tw-rounded-md tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-medium ${getStatusClasses(
                download
              )}`}
            >
              {getStatusLabel(locale, download)}
            </span>
            {executionPathLabel && (
              <span
                className={`tw-inline-flex tw-rounded-md tw-px-2.5 tw-py-0.5 tw-text-xs tw-font-medium ${getExecutionPathClasses(
                  executionPath
                )}`}
              >
                {executionPathLabel}
              </span>
            )}
          </div>
          <p className="tw-m-0 tw-text-xs tw-text-iron-200">
            {getStageLabel(locale, download)}
          </p>
          <p className="tw-m-0 tw-text-xs tw-text-iron-400">
            {getProgressSummary(locale, download)}
          </p>
          {activitySummary && (
            <p className="tw-m-0 tw-text-xs tw-text-iron-500">
              {activitySummary}
            </p>
          )}
          {previousFailure && (
            <p className="tw-m-0 tw-text-xs tw-text-[#F5C66D]">
              {previousFailure}
            </p>
          )}
          {currentIssue && (
            <p className="tw-m-0 tw-text-xs tw-text-[#fcc5c1]">
              {currentIssue}
            </p>
          )}
        </div>
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4">
        <CopyableValue
          displayValue={contractText}
          label={t(locale, "emma.contractNumberFieldLabel")}
          copied={copiedField === "contract"}
          onCopy={copyContract}
        />
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4">
        <CopyableValue
          displayValue={blockNoText}
          label={t(locale, "emma.blockNumberLabel")}
          copied={copiedField === "blockNo"}
          onCopy={copyBlockNumber}
        />
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        <div className="tw-flex tw-h-full tw-items-center">
          <span>{tokenIdsTruncated}</span>
          <button
            type="button"
            aria-label={t(locale, "emma.showTokenIdsForName", {
              name: `${snapshot.name}`,
            })}
            data-tooltip-id={`token-ids-tooltip-${snapshot.id}`}
            className="tw-ml-1 tw-inline-flex tw-size-8 tw-shrink-0 tw-items-center tw-justify-center tw-rounded-full tw-border-0 tw-bg-transparent tw-p-0 tw-text-iron-500 focus-visible:tw-outline focus-visible:tw-outline-2 focus-visible:tw-outline-primary-400 desktop-hover:hover:tw-text-iron-300"
          >
            <svg
              aria-hidden="true"
              className="tw-size-4"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M12 16V12M12 8H12.01M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
          <Tooltip
            id={`token-ids-tooltip-${snapshot.id}`}
            place="top"
            style={TOOLTIP_STYLES}
          >
            {tokenIdsTooltip}
          </Tooltip>
        </div>
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4">
        {haveConsolidatedBlockNo && (
          <CopyableValue
            displayValue={consolidatedBlockNoText}
            label={t(locale, "emma.consolidationBlockNumberLabel")}
            copied={copiedField === "consolidatedBlockNo"}
            onCopy={copyConsolidatedBlockNumber}
          />
        )}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {snapshot.walletsCount === null || snapshot.walletsCount === undefined
          ? t(locale, "distributionPlanActions.notAvailable")
          : formatInteger(locale, snapshot.walletsCount)}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        {snapshot.tokensCount === null || snapshot.tokensCount === undefined
          ? t(locale, "distributionPlanActions.notAvailable")
          : formatInteger(locale, snapshot.tokensCount)}
      </td>
      <td className="tw-whitespace-nowrap tw-px-3 tw-py-4 tw-text-sm tw-font-normal tw-text-iron-300">
        <div className="tw-flex tw-items-center tw-justify-end tw-gap-x-3">
          {isCompleted && (
            <CreateSnapshotTableRowDownload tokenPoolId={snapshot.id} />
          )}
          {download?.retryable && (
            <CreateSnapshotTableRowRetry
              allowlistId={snapshot.allowlistId}
              tokenPoolId={snapshot.id}
              refreshDownloads={refreshDownloads}
            />
          )}
          <DistributionPlanDeleteOperationButton
            allowlistId={snapshot.allowlistId}
            order={snapshot.order}
          />
        </div>
      </td>
    </DistributionPlanTableRowWrapper>
  );
}
